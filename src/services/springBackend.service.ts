/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const stripQuotes = (val?: string): string => {
  if (!val) return '';
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
};

const isBlockedHostname = (hostname: string): boolean => {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
    return true;
  }
  const m172 = host.match(/^172\.(\d{1,3})\./);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
    return true;
  }
  return false;
};

const sanitizeMessage = (input: unknown): string => {
  return String(input || 'Spring Boot backend request failed.')
    .replace(/(jdbc:)?postgres(?:ql)?:\/\/[^\s'"`]+/gi, 'postgresql://[redacted]')
    .replace(/\bnpg_[A-Za-z0-9_-]+/g, '[redacted]')
    .replace(/(bearer\s+)[A-Za-z0-9._-]+/gi, '$1[redacted]')
    .replace(/(password|passwd|pwd|secret|token|apikey|api_key)\s*[:=]\s*[^\s,;'"`&]+/gi, '$1=[redacted]')
    .slice(0, 400);
};

interface ResolvedConfig {
  baseUrl: string;
  host: string;
  apiKey: string;
}

const resolveConfig = (): ResolvedConfig | null => {
  const rawUrl = stripQuotes(process.env.SPRING_BACKEND_URL);
  if (!rawUrl) return null;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  const allowLocal = stripQuotes(process.env.ALLOW_LOCAL_SPRING_BACKEND).toLowerCase() === 'true';
  if (parsed.protocol !== 'https:' && !(allowLocal && parsed.protocol === 'http:')) {
    return null;
  }
  if (!allowLocal && isBlockedHostname(parsed.hostname)) {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }

  const baseUrl = `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
  const apiKey = stripQuotes(process.env.SPRING_BACKEND_API_KEY);
  return { baseUrl, host: parsed.host, apiKey };
};

export const isSpringBackendConfigured = (): boolean => {
  return resolveConfig() !== null;
};

export const getSpringBackendInfo = () => {
  const cfg = resolveConfig();
  return {
    configured: cfg !== null,
    hasApiKey: Boolean(cfg?.apiKey),
    host: cfg?.host || 'none',
  };
};

export interface SpringHealthResponse {
  ok: boolean;
  service?: string;
  java?: string;
  database?: string;
  status?: string;
  message?: string;
}

export interface SpringStatsResponse {
  status: string;
  database: string;
  counts: {
    users: number;
    products: number;
    orders: number;
    payments: number;
  };
}

export interface SpringVerifyResponse {
  valid: boolean;
  user?: any;
}

const DEFAULT_TIMEOUT_MS = 22_000;

async function springRequest<T = any>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  options?: { allowStatuses?: number[]; timeoutMs?: number }
): Promise<{ status: number; data: T }> {
  const cfg = resolveConfig();
  if (!cfg) {
    throw new Error('SPRING_BACKEND_URL is not configured or is not a valid HTTPS URL.');
  }

  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${cfg.baseUrl}${cleanPath}`;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (cfg.apiKey) {
    headers.Authorization = `Bearer ${cfg.apiKey}`;
  }
  let payload: string | undefined;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: payload,
      redirect: 'manual',
      signal: controller.signal,
    });

    if (res.status >= 300 && res.status < 400) {
      throw new Error(
        `Spring Boot backend at ${cfg.host} redirected (HTTP ${res.status}). Deploy the updated spring-backend REST API to enable /api/v1 endpoints.`
      );
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const rawText = await res.text();
    const trimmed = rawText.trim();

    let parsed: any = null;
    if (trimmed) {
      if (trimmed.startsWith('{') || trimmed.startsWith('[') || contentType.includes('json')) {
        try {
          parsed = JSON.parse(trimmed);
        } catch {
          parsed = null;
        }
      }
    }

    const allowed = options?.allowStatuses || [];
    if (!res.ok && !allowed.includes(res.status)) {
      if (trimmed.startsWith('<') || contentType.includes('text/html') || (res.status === 404 && !parsed)) {
        throw new Error(
          `Spring Boot backend at ${cfg.host} returned HTTP ${res.status} without JSON. Push the updated spring-backend/ project and redeploy.`
        );
      }
      const errMsg = parsed?.message || parsed?.error || `Spring Boot API error (HTTP ${res.status}).`;
      const err: any = new Error(sanitizeMessage(errMsg));
      err.status = res.status;
      throw err;
    }

    if (trimmed && parsed === null && (trimmed.startsWith('<') || contentType.includes('text/html'))) {
      throw new Error(
        `Spring Boot backend at ${cfg.host} returned HTML instead of JSON. Deploy the updated spring-backend/ REST API.`
      );
    }

    return { status: res.status, data: parsed as T };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(`Spring Boot backend at ${cfg.host} timed out. Try again once the container finishes waking up.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export const SpringBackendService = {
  isConfigured: isSpringBackendConfigured,
  getInfo: getSpringBackendInfo,

  async getHealth(): Promise<SpringHealthResponse> {
    const { data } = await springRequest<SpringHealthResponse>('GET', '/api/v1/health');
    return data;
  },

  async getStats(): Promise<SpringStatsResponse> {
    const { data } = await springRequest<SpringStatsResponse>('GET', '/api/v1/stats');
    return data;
  },

  async registerUser(payload: {
    id?: string;
    name: string;
    email: string;
    password: string;
    role?: string;
    avatar?: string;
    phone?: string;
    addresses?: string;
  }) {
    const { status, data } = await springRequest<any>('POST', '/api/v1/auth/register', payload, {
      allowStatuses: [400, 409],
    });
    return { status, data };
  },

  async verifyCredentials(email: string, password: string): Promise<SpringVerifyResponse> {
    const { data } = await springRequest<SpringVerifyResponse>(
      'POST',
      '/api/v1/auth/verify',
      { email, password },
      { allowStatuses: [401] }
    );
    return data || { valid: false };
  },

  async listUsers(): Promise<any[]> {
    const { data } = await springRequest<any[]>('GET', '/api/v1/users');
    return Array.isArray(data) ? data : [];
  },

  async getUserById(id: string): Promise<any | null> {
    const { status, data } = await springRequest<any>(
      'GET',
      `/api/v1/users/${encodeURIComponent(id)}`,
      undefined,
      { allowStatuses: [404] }
    );
    return status === 404 ? null : data;
  },

  async upsertUser(id: string, payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('PUT', `/api/v1/users/${encodeURIComponent(id)}`, payload);
    return data;
  },

  async updateUserBenefits(
    id: string,
    payload: { totalSpent?: number; loyaltyTier?: string; totalEarnedDelta?: number }
  ): Promise<any | null> {
    const { status, data } = await springRequest<any>(
      'PATCH',
      `/api/v1/users/${encodeURIComponent(id)}/benefits`,
      payload,
      { allowStatuses: [404] }
    );
    return status === 404 ? null : data;
  },

  async deleteUser(id: string): Promise<void> {
    await springRequest('DELETE', `/api/v1/users/${encodeURIComponent(id)}`);
  },

  async listProducts(): Promise<any[]> {
    const { data } = await springRequest<any[]>('GET', '/api/v1/products');
    return Array.isArray(data) ? data : [];
  },

  async upsertProduct(id: string, payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('PUT', `/api/v1/products/${encodeURIComponent(id)}`, payload);
    return data;
  },

  async deleteProduct(id: string): Promise<void> {
    await springRequest('DELETE', `/api/v1/products/${encodeURIComponent(id)}`);
  },

  async listProductMedia(productId?: string): Promise<any[]> {
    const query = productId ? `?productId=${encodeURIComponent(productId)}` : '';
    const { data } = await springRequest<any[]>('GET', `/api/v1/product-media${query}`);
    return Array.isArray(data) ? data : [];
  },

  async upsertProductMedia(id: string, payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('PUT', `/api/v1/product-media/${encodeURIComponent(id)}`, payload);
    return data;
  },

  async deleteProductMedia(id: string): Promise<void> {
    await springRequest('DELETE', `/api/v1/product-media/${encodeURIComponent(id)}`);
  },

  async listOrders(): Promise<any[]> {
    const { data } = await springRequest<any[]>('GET', '/api/v1/orders');
    return Array.isArray(data) ? data : [];
  },

  async upsertOrder(id: string, payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('PUT', `/api/v1/orders/${encodeURIComponent(id)}`, payload);
    return data;
  },

  async deleteOrder(id: string): Promise<void> {
    await springRequest('DELETE', `/api/v1/orders/${encodeURIComponent(id)}`);
  },

  async listPayments(filters?: {
    orderId?: string;
    buyerId?: string;
    sellerId?: string;
    status?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.orderId) params.set('orderId', filters.orderId);
    if (filters?.buyerId) params.set('buyerId', filters.buyerId);
    if (filters?.sellerId) params.set('sellerId', filters.sellerId);
    if (filters?.status) params.set('status', filters.status);
    const qs = params.toString();
    const { data } = await springRequest<any[]>('GET', `/api/v1/payments${qs ? `?${qs}` : ''}`);
    return Array.isArray(data) ? data : [];
  },

  async getPaymentById(id: string): Promise<any | null> {
    const { status, data } = await springRequest<any>(
      'GET',
      `/api/v1/payments/${encodeURIComponent(id)}`,
      undefined,
      { allowStatuses: [404] }
    );
    return status === 404 ? null : data;
  },

  async upsertPayment(id: string, payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('PUT', `/api/v1/payments/${encodeURIComponent(id)}`, payload);
    return data;
  },

  // --- Centralized Shipping & Courier Microservice Endpoints ---

  async checkPincode(payload: {
    pincode: string;
    pickupPincode?: string;
    paymentMethod?: string;
    weightKg?: number;
  }): Promise<any> {
    const { data } = await springRequest<any>('POST', '/api/shipping/check-pincode', payload);
    return data;
  },

  async getServiceability(pincode: string, params?: { pickupPincode?: string; weightKg?: number; paymentMethod?: string }): Promise<any> {
    const qs = new URLSearchParams();
    if (params?.pickupPincode) qs.set('pickupPincode', params.pickupPincode);
    if (params?.weightKg !== undefined) qs.set('weightKg', String(params.weightKg));
    if (params?.paymentMethod) qs.set('paymentMethod', params.paymentMethod);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const { data } = await springRequest<any>('GET', `/api/shipping/serviceability/${encodeURIComponent(pincode)}${suffix}`);
    return data;
  },

  async calculateShipping(payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('POST', '/api/shipping/calculate', payload);
    return data;
  },

  async estimateShipping(params: Record<string, string | number | undefined>): Promise<any> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        qs.set(k, String(v));
      }
    }
    const { data } = await springRequest<any>('GET', `/api/shipping/estimate?${qs.toString()}`);
    return data;
  },

  async getShippingMethods(): Promise<any[]> {
    const { data } = await springRequest<any[]>('GET', '/api/shipping/methods');
    return Array.isArray(data) ? data : [];
  },

  async getShippingWarehouses(): Promise<any[]> {
    const { data } = await springRequest<any[]>('GET', '/api/shipping/warehouses');
    return Array.isArray(data) ? data : [];
  },

  async createShipment(payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('POST', '/api/shipments/create', payload);
    return data;
  },

  async listShipments(orderId?: string): Promise<any[]> {
    const suffix = orderId ? `?orderId=${encodeURIComponent(orderId)}` : '';
    const { data } = await springRequest<any[]>('GET', `/api/shipments${suffix}`);
    return Array.isArray(data) ? data : [];
  },

  async getShipment(shipmentId: string): Promise<any> {
    const { data } = await springRequest<any>('GET', `/api/shipments/${encodeURIComponent(shipmentId)}`);
    return data;
  },

  async getShipmentTracking(shipmentId: string): Promise<any> {
    const { data } = await springRequest<any>('GET', `/api/shipments/${encodeURIComponent(shipmentId)}/tracking`);
    return data;
  },

  async scheduleShipmentPickup(shipmentId: string, pickupWindow?: string): Promise<any> {
    const { data } = await springRequest<any>('POST', `/api/shipments/${encodeURIComponent(shipmentId)}/schedule-pickup`, { pickupWindow });
    return data;
  },

  async cancelShipment(shipmentId: string, reason?: string): Promise<any> {
    const { data } = await springRequest<any>('POST', `/api/shipments/${encodeURIComponent(shipmentId)}/cancel`, { reason });
    return data;
  },

  async recordShipmentNdr(shipmentId: string, payload: { reason: string; action?: string; notes?: string }): Promise<any> {
    const { data } = await springRequest<any>('POST', `/api/shipments/${encodeURIComponent(shipmentId)}/ndr`, payload);
    return data;
  },

  async requestReversePickup(shipmentId: string, payload: { reason: string; pickupPincode?: string; returnWarehouseId?: string }): Promise<any> {
    const { data } = await springRequest<any>('POST', `/api/shipments/${encodeURIComponent(shipmentId)}/reverse-pickup`, payload);
    return data;
  },

  async adminGetShippingAnalytics(): Promise<any> {
    const { data } = await springRequest<any>('GET', '/api/admin/shipping/analytics');
    return data;
  },

  async adminListShippingRates(): Promise<any[]> {
    const { data } = await springRequest<any[]>('GET', '/api/admin/shipping/rates');
    return Array.isArray(data) ? data : [];
  },

  async adminCreateShippingRate(payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('POST', '/api/admin/shipping/rates', payload);
    return data;
  },

  async adminUpdateShippingRate(id: string, payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('PUT', `/api/admin/shipping/rates/${encodeURIComponent(id)}`, payload);
    return data;
  },

  async adminBulkUpdateShippingRates(payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('POST', '/api/admin/shipping/rates/bulk-update', payload);
    return data;
  },

  async adminListShippingZones(): Promise<any[]> {
    const { data } = await springRequest<any[]>('GET', '/api/admin/shipping/zones');
    return Array.isArray(data) ? data : [];
  },

  async adminUpsertShippingZone(payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('POST', '/api/admin/shipping/zones', payload);
    return data;
  },

  async adminListPincodes(): Promise<any[]> {
    const { data } = await springRequest<any[]>('GET', '/api/admin/shipping/pincodes');
    return Array.isArray(data) ? data : [];
  },

  async adminImportPincodes(payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('POST', '/api/admin/shipping/pincodes/import', payload);
    return data;
  },

  async adminListWeightSlabs(): Promise<any[]> {
    const { data } = await springRequest<any[]>('GET', '/api/admin/shipping/weight-slabs');
    return Array.isArray(data) ? data : [];
  },

  async adminCreateWeightSlab(payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('POST', '/api/admin/shipping/weight-slabs', payload);
    return data;
  },

  async adminListShippingRules(): Promise<any[]> {
    const { data } = await springRequest<any[]>('GET', '/api/admin/shipping/rules');
    return Array.isArray(data) ? data : [];
  },

  async adminCreateShippingRule(payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('POST', '/api/admin/shipping/rules', payload);
    return data;
  },

  async adminUpdateShippingRule(id: string, payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('PUT', `/api/admin/shipping/rules/${encodeURIComponent(id)}`, payload);
    return data;
  },

  async adminUpsertWarehouse(payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('POST', '/api/admin/shipping/warehouses', payload);
    return data;
  },

  async adminListCouriers(): Promise<any[]> {
    const { data } = await springRequest<any[]>('GET', '/api/admin/shipping/couriers');
    return Array.isArray(data) ? data : [];
  },

  async adminUpdateCourier(code: string, payload: Record<string, any>): Promise<any> {
    const { data } = await springRequest<any>('PUT', `/api/admin/shipping/couriers/${encodeURIComponent(code)}`, payload);
    return data;
  },

  async adminGetShippingAuditLogs(): Promise<any[]> {
    const { data } = await springRequest<any[]>('GET', '/api/admin/shipping/audit-logs');
    return Array.isArray(data) ? data : [];
  },
};

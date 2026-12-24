/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Address, Order } from '../../types';

export interface EnviaRateQuote {
  carrier: string;
  carrierDescription: string;
  service: string;
  serviceDescription: string;
  totalPrice: number;
  currency: string;
  deliveryEstimate: string;
  days: number;
  serviceId?: number;
  mode: 'live' | 'sandbox';
}

export interface EnviaLabelResult {
  trackingNumber: string;
  carrier: string;
  carrierDescription: string;
  service: string;
  labelUrl: string | null;
  trackUrl: string | null;
  shipmentId: string;
  mode: 'live' | 'sandbox';
  createdAt: string;
}

export interface EnviaTrackingCheckpoint {
  status: string;
  description: string;
  location: string;
  timestamp: string;
}

export interface EnviaTrackingResult {
  trackingNumber: string;
  carrier: string;
  status: string;
  statusCode: number;
  statusDescription: string;
  trackUrl: string | null;
  estimatedDelivery?: string;
  events: EnviaTrackingCheckpoint[];
  mode: 'live' | 'sandbox';
}

interface EnviaEnvConfig {
  apiKey: string | undefined;
  baseUrl: string;
  environment: 'production' | 'sandbox';
}

const CARRIER_META: Record<string, { label: string; baseCost: number; perKg: number; days: string; numDays: number; service: string; serviceDesc: string }> = {
  usps: {
    label: 'USPS',
    baseCost: 5.99,
    perKg: 1.25,
    days: '3-5 Business Days',
    numDays: 4,
    service: 'ground_advantage',
    serviceDesc: 'Standard Postal Delivery (via Envia)',
  },
  ups: {
    label: 'UPS',
    baseCost: 9.99,
    perKg: 1.65,
    days: '2-3 Business Days',
    numDays: 2,
    service: 'ground',
    serviceDesc: 'UPS Ground Express (via Envia)',
  },
  fedex: {
    label: 'FedEx',
    baseCost: 12.50,
    perKg: 2.15,
    days: '1-2 Business Days',
    numDays: 1,
    service: 'priority_overnight',
    serviceDesc: 'FedEx Priority Overnight (via Envia)',
  },
  dhl: {
    label: 'DHL',
    baseCost: 14.95,
    perKg: 2.40,
    days: '1-2 Business Days',
    numDays: 2,
    service: 'express',
    serviceDesc: 'DHL Global Express (via Envia)',
  },
};

function getEnviaConfig(): EnviaEnvConfig {
  const rawKey = process.env.ENVIA_API_KEY?.trim();
  const apiKey = rawKey && !rawKey.startsWith('MY_') ? rawKey : undefined;
  const isProd = (process.env.ENVIA_ENV || '').trim().toLowerCase() === 'production';
  return {
    apiKey,
    environment: isProd ? 'production' : 'sandbox',
    // Strictly pinned to Envia official hosts
    baseUrl: isProd ? 'https://api.envia.com' : 'https://api-test.envia.com',
  };
}

function sanitizeHttpUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function normalizeCountry(country?: string): string {
  const val = (country || 'US').trim().toUpperCase();
  if (val.length === 2) return val;
  if (val.includes('UNITED STATES') || val === 'USA') return 'US';
  if (val.includes('MEXICO') || val === 'MÉXICO') return 'MX';
  if (val.includes('CANADA')) return 'CA';
  if (val.includes('INDIA')) return 'IN';
  if (val.includes('UNITED KINGDOM') || val === 'UK') return 'GB';
  if (val.includes('COLOMBIA')) return 'CO';
  if (val.includes('BRAZIL')) return 'BR';
  return 'US';
}

function normalizeState(state?: string): string {
  const cleaned = (state || 'CA').trim().toUpperCase();
  if (cleaned.length >= 2 && cleaned.length <= 3) return cleaned;
  const map: Record<string, string> = {
    CALIFORNIA: 'CA',
    TEXAS: 'TX',
    'NEW YORK': 'NY',
    FLORIDA: 'FL',
    ILLINOIS: 'IL',
    WASHINGTON: 'WA',
  };
  return map[cleaned] || cleaned.slice(0, 2) || 'CA';
}

export function normalizeEnviaCarrierSlug(carrier?: string): string {
  const c = (carrier || 'usps').trim().toLowerCase();
  if (c.includes('fedex')) return 'fedex';
  if (c.includes('ups')) return 'ups';
  if (c.includes('dhl')) return 'dhl';
  if (c.includes('usps') || c.includes('standard')) return 'usps';
  return 'usps';
}

function getDefaultOrigin(countryCode: string) {
  if (countryCode === 'MX') {
    return {
      name: 'ApexStore Fulfillment Center',
      company: 'ApexStore Logistics',
      email: 'shipping@apexstore.example.com',
      phone: '8112345678',
      street: 'Av. Constitución',
      number: '120',
      district: 'Centro',
      city: 'Monterrey',
      state: 'NL',
      country: 'MX',
      postalCode: '64000',
    };
  }
  return {
    name: process.env.ENVIA_ORIGIN_NAME || 'ApexStore Fulfillment Center',
    company: process.env.ENVIA_ORIGIN_COMPANY || 'ApexStore Logistics',
    email: process.env.ENVIA_ORIGIN_EMAIL || 'shipping@apexstore.example.com',
    phone: process.env.ENVIA_ORIGIN_PHONE || '4155550199',
    street: process.env.ENVIA_ORIGIN_STREET || 'Market Street',
    number: process.env.ENVIA_ORIGIN_NUMBER || '500',
    district: process.env.ENVIA_ORIGIN_DISTRICT || 'SoMa',
    city: process.env.ENVIA_ORIGIN_CITY || 'San Francisco',
    state: process.env.ENVIA_ORIGIN_STATE || 'CA',
    country: process.env.ENVIA_ORIGIN_COUNTRY || 'US',
    postalCode: process.env.ENVIA_ORIGIN_POSTAL_CODE || '94105',
  };
}

function buildDestinationPayload(address?: Partial<Address> & { email?: string }) {
  const country = normalizeCountry(address?.country);
  return {
    name: address?.name?.trim() || 'Customer',
    company: '',
    email: address?.email || 'customer@example.com',
    phone: (address?.phone || '4155550100').replace(/[^\d+]/g, '') || '4155550100',
    street: address?.street?.trim() || '123 Main St',
    number: '1',
    district: address?.city?.trim() || 'Central',
    city: address?.city?.trim() || 'Los Angeles',
    state: normalizeState(address?.state),
    country,
    postalCode: address?.postalCode?.trim() || (country === 'MX' ? '01000' : '90001'),
  };
}

function mapEnviaStatus(code: number, fallbackDesc?: string): { status: string; description: string } {
  switch (code) {
    case 1:
      return { status: 'Label Created', description: fallbackDesc || 'Shipment label generated and awaiting carrier pickup.' };
    case 2:
      return { status: 'In Transit', description: fallbackDesc || 'Parcel picked up by carrier and in transit via Envia network.' };
    case 3:
      return { status: 'Delivered', description: fallbackDesc || 'Shipment delivered to destination address.' };
    case 4:
      return { status: 'Cancelled', description: fallbackDesc || 'Shipment cancelled before dispatch.' };
    case 9:
      return { status: 'Out for Delivery', description: fallbackDesc || 'Courier is out for final delivery today.' };
    default:
      return { status: 'In Progress', description: fallbackDesc || 'Shipment registered with Envia.' };
  }
}

export class EnviaShippingService {
  static isLiveConfigured(): boolean {
    return Boolean(getEnviaConfig().apiKey);
  }

  static async getRates(input: {
    destination?: Partial<Address> & { email?: string };
    weightKg?: number;
    declaredValue?: number;
    currency?: string;
    carriers?: string[];
  }): Promise<{ rates: EnviaRateQuote[]; mode: 'live' | 'sandbox'; environment: 'production' | 'sandbox' }> {
    const config = getEnviaConfig();
    const dest = buildDestinationPayload(input.destination);
    const origin = getDefaultOrigin(dest.country);
    const weight = Math.max(0.2, Number(input.weightKg) || 0.8);
    const currency = (input.currency || (dest.country === 'MX' ? 'MXN' : 'USD')).toUpperCase();
    const carriers = (input.carriers && input.carriers.length > 0
      ? input.carriers.map(normalizeEnviaCarrierSlug)
      : ['usps', 'ups', 'fedex', 'dhl']);

    if (config.apiKey) {
      try {
        const rateRequests = carriers.map(async (carrierSlug) => {
          const res = await fetch(`${config.baseUrl}/ship/rate/`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${config.apiKey}`,
            },
            body: JSON.stringify({
              origin,
              destination: dest,
              packages: [
                {
                  content: 'Ecommerce Merchandise',
                  amount: 1,
                  type: 'box',
                  dimensions: { length: 24, width: 18, height: 12 },
                  weight,
                  insurance: 0,
                  declaredValue: Math.max(10, Number(input.declaredValue) || 50),
                  weightUnit: 'KG',
                  lengthUnit: 'CM',
                },
              ],
              shipment: {
                carrier: carrierSlug,
                type: 1,
              },
              settings: {
                currency,
              },
            }),
          });

          if (!res.ok) {
            return [] as EnviaRateQuote[];
          }

          const json = await res.json();
          const list = Array.isArray(json?.data) ? json.data : [];
          return list.map((item: any): EnviaRateQuote => ({
            carrier: String(item.carrier || carrierSlug).toLowerCase(),
            carrierDescription: item.carrierDescription || CARRIER_META[carrierSlug]?.label || carrierSlug.toUpperCase(),
            service: String(item.service || 'standard'),
            serviceDescription: item.serviceDescription || item.service || 'Envia Carrier Rate',
            totalPrice: Number(item.totalPrice ?? item.basePrice ?? 0),
            currency: String(item.currency || currency),
            deliveryEstimate: item.deliveryEstimate || '2-5 Business Days',
            days: Number(item.deliveryDate?.days || CARRIER_META[carrierSlug]?.numDays || 3),
            serviceId: typeof item.serviceId === 'number' ? item.serviceId : undefined,
            mode: 'live',
          }));
        });

        const nested = await Promise.all(rateRequests);
        const liveRates = nested.flat().filter((r) => r.totalPrice > 0).sort((a, b) => a.totalPrice - b.totalPrice);
        if (liveRates.length > 0) {
          return { rates: liveRates, mode: 'live', environment: config.environment };
        }
      } catch (err: any) {
        console.warn('[EnviaRates] Live Envia API request failed, using Envia sandbox rates:', err?.message || err);
      }
    }

    // Structured Envia multi-carrier sandbox quotes
    const zoneFactor = dest.country !== origin.country ? 1.45 : dest.state !== origin.state ? 1.08 : 1.0;
    const sandboxRates: EnviaRateQuote[] = carriers.map((slug) => {
      const meta = CARRIER_META[slug] || CARRIER_META.usps;
      const computed = parseFloat(((meta.baseCost + weight * meta.perKg) * zoneFactor).toFixed(2));
      return {
        carrier: slug,
        carrierDescription: meta.label,
        service: meta.service,
        serviceDescription: meta.serviceDesc,
        totalPrice: computed,
        currency,
        deliveryEstimate: meta.days,
        days: meta.numDays,
        mode: 'sandbox' as const,
      };
    }).sort((a, b) => a.totalPrice - b.totalPrice);

    return { rates: sandboxRates, mode: 'sandbox', environment: config.environment };
  }

  static async generateLabel(input: {
    order: Order;
    carrier?: string;
    service?: string;
  }): Promise<EnviaLabelResult> {
    const config = getEnviaConfig();
    const carrierSlug = normalizeEnviaCarrierSlug(input.carrier || input.order.shippingCarrier || input.order.trackingCarrier || 'fedex');
    const meta = CARRIER_META[carrierSlug] || CARRIER_META.fedex;
    const serviceSlug = (input.service || input.order.shippingService || meta.service).trim();

    const dest = buildDestinationPayload({
      ...input.order.shippingAddress,
      email: input.order.guestEmail || 'customer@example.com',
    });
    const origin = getDefaultOrigin(dest.country);
    const totalWeight = Math.max(
      0.3,
      (input.order.items || []).reduce((sum, item) => sum + (Number(item.quantity) || 1) * 0.45, 0)
    );

    if (config.apiKey) {
      try {
        const res = await fetch(`${config.baseUrl}/ship/generate/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            origin,
            destination: dest,
            packages: [
              {
                content: (input.order.items?.[0]?.name || 'Order Merchandise').slice(0, 60),
                amount: 1,
                type: 'box',
                dimensions: { length: 24, width: 18, height: 12 },
                weight: totalWeight,
                insurance: 0,
                declaredValue: Math.max(10, Number(input.order.totalAmount) || 50),
                weightUnit: 'KG',
                lengthUnit: 'CM',
              },
            ],
            shipment: {
              carrier: carrierSlug,
              service: serviceSlug,
              type: 1,
            },
            settings: {
              printFormat: 'PDF',
              printSize: 'STOCK_4X6',
              currency: (input.order.currency || 'USD').toUpperCase(),
            },
          }),
        });

        const json = await res.json().catch(() => ({}));
        const labelData = Array.isArray(json?.data) ? json.data[0] : json?.data;
        if (res.ok && labelData?.trackingNumber) {
          return {
            trackingNumber: String(labelData.trackingNumber),
            carrier: meta.label,
            carrierDescription: `${meta.label} (Envia)`,
            service: String(labelData.service || serviceSlug),
            labelUrl: sanitizeHttpUrl(labelData.label),
            trackUrl: sanitizeHttpUrl(labelData.trackUrl) || `https://ship.envia.com/tracking?tracking=${encodeURIComponent(String(labelData.trackingNumber))}`,
            shipmentId: String(labelData.shipmentId || `envia_${Date.now()}`),
            mode: 'live',
            createdAt: new Date().toISOString(),
          };
        }
        console.warn('[EnviaLabel] Live API did not return a label, falling back to Envia sandbox label:', json?.error?.message || res.status);
      } catch (err: any) {
        console.warn('[EnviaLabel] Live API request failed, falling back to Envia sandbox label:', err?.message || err);
      }
    }

    const trackingNumber = `ENV-${meta.label.toUpperCase().slice(0, 3)}-${Math.floor(10000000 + Math.random() * 89999999)}`;
    return {
      trackingNumber,
      carrier: `${meta.label} (Envia)`,
      carrierDescription: `${meta.label} via Envia Sandbox`,
      service: serviceSlug,
      labelUrl: null,
      trackUrl: `https://ship.envia.com/tracking?tracking=${encodeURIComponent(trackingNumber)}`,
      shipmentId: `env_ship_${Math.random().toString(36).substring(2, 10)}`,
      mode: 'sandbox',
      createdAt: new Date().toISOString(),
    };
  }

  static async trackShipment(input: {
    trackingNumber: string;
    order?: Order | null;
  }): Promise<EnviaTrackingResult> {
    const config = getEnviaConfig();
    const trackingNumber = input.trackingNumber.trim();

    if (config.apiKey && trackingNumber && !trackingNumber.startsWith('ENV-') && !trackingNumber.startsWith('TRK-')) {
      try {
        const res = await fetch(`${config.baseUrl}/ship/generaltrack/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            trackingNumbers: [trackingNumber],
          }),
        });

        const json = await res.json().catch(() => ({}));
        const record = Array.isArray(json?.data) ? json.data[0] : json?.data;
        if (res.ok && record) {
          const statusCode = Number(record.statusId || record.status || 2);
          const mapped = mapEnviaStatus(statusCode, record.statusDescription);
          const rawEvents = Array.isArray(record.eventHistory) ? record.eventHistory : [];
          return {
            trackingNumber,
            carrier: String(record.carrierDescription || record.carrier || input.order?.trackingCarrier || 'Envia Carrier'),
            status: mapped.status,
            statusCode,
            statusDescription: mapped.description,
            trackUrl: sanitizeHttpUrl(record.trackUrl) || `https://ship.envia.com/tracking?tracking=${encodeURIComponent(trackingNumber)}`,
            estimatedDelivery: record.estimatedDelivery || undefined,
            events: rawEvents.map((ev: any): EnviaTrackingCheckpoint => ({
              status: String(ev.status || mapped.status),
              description: String(ev.description || ev.event || 'Carrier scan'),
              location: String(ev.location || ev.city || 'Transit Hub'),
              timestamp: String(ev.date || ev.timestamp || new Date().toISOString()),
            })),
            mode: 'live',
          };
        }
      } catch (err: any) {
        console.warn('[EnviaTrack] Live tracking request failed, using order milestones:', err?.message || err);
      }
    }

    const orderStatus = input.order?.orderStatus || 'processing';
    const destCity = input.order?.shippingAddress
      ? `${input.order.shippingAddress.city}, ${input.order.shippingAddress.state}`
      : 'Destination Hub';
    const baseDate = input.order?.createdAt ? new Date(input.order.createdAt) : new Date();
    const statusCode = orderStatus === 'delivered' ? 3 : orderStatus === 'shipped' ? 2 : orderStatus === 'cancelled' ? 4 : 1;
    const mapped = mapEnviaStatus(statusCode);

    const events: EnviaTrackingCheckpoint[] = [
      {
        status: 'Label Created',
        description: 'Electronic shipping information received by Envia Shipping.',
        location: 'San Francisco, CA',
        timestamp: baseDate.toISOString(),
      },
    ];

    if (orderStatus === 'shipped' || orderStatus === 'delivered') {
      events.unshift({
        status: 'In Transit',
        description: `Departed Envia sorting facility via ${input.order?.trackingCarrier || 'Express Carrier'}.`,
        location: 'Regional Hub',
        timestamp: new Date(baseDate.getTime() + 6 * 3600 * 1000).toISOString(),
      });
    }

    if (orderStatus === 'delivered') {
      events.unshift({
        status: 'Delivered',
        description: 'Delivered to recipient address.',
        location: destCity,
        timestamp: new Date(baseDate.getTime() + 36 * 3600 * 1000).toISOString(),
      });
    }

    return {
      trackingNumber,
      carrier: input.order?.trackingCarrier || 'Envia Multi-Carrier',
      status: mapped.status,
      statusCode,
      statusDescription: mapped.description,
      trackUrl: input.order?.shippingTrackUrl || `https://ship.envia.com/tracking?tracking=${encodeURIComponent(trackingNumber)}`,
      events,
      mode: 'sandbox',
    };
  }
}

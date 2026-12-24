import { Capacitor } from '@capacitor/core';

const DEFAULT_NATIVE_API_BASE_URL =
  'https://ais-pre-acb4pxpyecy53cqvimhidz-986049337187.asia-southeast1.run.app';

let interceptorInstalled = false;
let inMemoryAuthToken: string | null = null;
const guestOrderTokens = new Map<string, string>();

export function setInMemoryAuthToken(token: string | null | undefined): void {
  inMemoryAuthToken = token && typeof token === 'string' && token.trim() ? token.trim() : null;
}

export function getInMemoryAuthToken(): string | null {
  return inMemoryAuthToken;
}

export function addGuestOrderToken(orderId: string | null | undefined, token: string | null | undefined): void {
  if (!orderId || !token || typeof token !== 'string' || !token.trim()) return;
  guestOrderTokens.set(orderId, token.trim());
  if (guestOrderTokens.size > 25) {
    const oldest = guestOrderTokens.keys().next().value;
    if (oldest) guestOrderTokens.delete(oldest);
  }
}

export function getGuestOrderTokensHeader(): string {
  return Array.from(guestOrderTokens.values()).join(',');
}

export function getApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configured) {
    return configured;
  }

  try {
    if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
      return DEFAULT_NATIVE_API_BASE_URL;
    }
  } catch {
    // Ignore Capacitor runtime check failures in non-native environments
  }

  return '';
}

export function resolveApiUrl(url: string): string {
  if (!url || !url.startsWith('/api/')) {
    return url;
  }
  const baseUrl = getApiBaseUrl();
  return baseUrl ? `${baseUrl}${url}` : url;
}

function withSecurityHeaders(init?: RequestInit, extraHeaders?: Headers): RequestInit {
  const headers = new Headers(extraHeaders || undefined);
  if (init?.headers) {
    new Headers(init.headers).forEach((v, k) => headers.set(k, v));
  }
  if (inMemoryAuthToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
  }
  const guestTokens = getGuestOrderTokensHeader();
  if (guestTokens && !headers.has('x-order-tokens')) {
    headers.set('x-order-tokens', guestTokens);
  }
  return {
    ...init,
    credentials: init?.credentials || 'same-origin',
    headers,
  };
}

export function installNativeApiInterceptor(): void {
  if (interceptorInstalled || typeof window === 'undefined') {
    return;
  }
  interceptorInstalled = true;

  const baseUrl = getApiBaseUrl();
  const nativeFetch = window.fetch.bind(window);
  const wrappedFetch: typeof window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string') {
      if (input.startsWith('/api/')) {
        return nativeFetch(baseUrl ? `${baseUrl}${input}` : input, withSecurityHeaders(init));
      }
      return nativeFetch(input, init);
    }

    if (input instanceof URL) {
      if (input.origin === window.location.origin && input.pathname.startsWith('/api/')) {
        const target = baseUrl ? `${baseUrl}${input.pathname}${input.search}` : input.toString();
        return nativeFetch(target, withSecurityHeaders(init));
      }
      return nativeFetch(input, init);
    }

    if (typeof Request !== 'undefined' && input instanceof Request) {
      try {
        const parsed = new URL(input.url, window.location.origin);
        if (parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/')) {
          const targetUrl = baseUrl ? `${baseUrl}${parsed.pathname}${parsed.search}` : input.url;
          const rewritten = new Request(targetUrl, input);
          return nativeFetch(rewritten, withSecurityHeaders(init, input.headers));
        }
      } catch {
        // Fall through to default fetch
      }
    }

    return nativeFetch(input, init);
  };

  try {
    window.fetch = wrappedFetch;
  } catch {
    try {
      Object.defineProperty(window, 'fetch', {
        value: wrappedFetch,
        writable: true,
        configurable: true,
      });
    } catch {
      // Ignore if environment locks window.fetch
    }
  }

  if (typeof window.EventSource !== 'undefined') {
    const NativeEventSource = window.EventSource;
    const WrappedEventSource = class extends NativeEventSource {
      constructor(url: string | URL, eventSourceInitDict?: EventSourceInit) {
        const raw = typeof url === 'string' ? url : url.toString();
        let target = raw.startsWith('/api/') && baseUrl ? `${baseUrl}${raw}` : raw;
        if (raw.includes('/api/orders/events-stream')) {
          const sep = target.includes('?') ? '&' : '?';
          const params: string[] = [];
          if (inMemoryAuthToken) {
            params.push(`token=${encodeURIComponent(inMemoryAuthToken)}`);
          }
          const guestTokens = getGuestOrderTokensHeader();
          if (guestTokens) {
            params.push(`orderTokens=${encodeURIComponent(guestTokens)}`);
          }
          if (params.length > 0) {
            target = `${target}${sep}${params.join('&')}`;
          }
        }
        super(target, eventSourceInitDict);
      }
    };
    try {
      window.EventSource = WrappedEventSource;
    } catch {
      // Ignore if read-only
    }
  }
}

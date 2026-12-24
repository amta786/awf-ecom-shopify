/** fetch with timeout, JSON parsing and retry on rate limiting. */
export async function requestJson(
  label: string,
  url: string,
  init: RequestInit = {},
  allow404 = false
): Promise<{ data: any; headers: Headers } | null> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { redirect: 'error', ...init, signal: AbortSignal.timeout(15_000) });
    if (res.status === 429 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      continue;
    }
    if (res.status === 404 && allow404) return null;
    const data: any = await res.json().catch(() => null);
    if (!res.ok || data === null) {
      const detail = data?.message || data?.errors?.[0]?.message || data?.errors?.[0]?.description || '';
      throw new Error(`${label} API error: HTTP ${res.status} ${detail}`.trim());
    }
    return { data, headers: res.headers };
  }
}

export const env = (name: string) => (process.env[name] || '').trim();

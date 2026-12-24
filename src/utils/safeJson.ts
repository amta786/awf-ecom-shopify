/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export async function parseJsonSafe<T>(res: Response, fallback: T): Promise<T> {
  try {
    const text = await res.text();
    const trimmed = text.trim();
    if (!trimmed || trimmed.startsWith('<')) {
      return fallback;
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (
      contentType &&
      !contentType.includes('json') &&
      !trimmed.startsWith('{') &&
      !trimmed.startsWith('[')
    ) {
      return fallback;
    }
    return JSON.parse(trimmed) as T;
  } catch {
    return fallback;
  }
}

export async function parseJsonOrNull<T = any>(res: Response): Promise<T | null> {
  return parseJsonSafe<T | null>(res, null);
}

export function formatHttpStatus(res: Response): string {
  const vercelError = res.headers.get('x-vercel-error')?.trim();
  return vercelError ? `HTTP ${res.status} — ${vercelError}` : `HTTP ${res.status}`;
}

export async function parseJsonOrThrow<T = any>(
  res: Response,
  fallbackMessage = 'Server returned an invalid response'
): Promise<T> {
  const text = await res.text();
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith('<')) {
    throw new Error(`${fallbackMessage} (${formatHttpStatus(res)})`);
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(`${fallbackMessage} (${formatHttpStatus(res)})`);
  }
}

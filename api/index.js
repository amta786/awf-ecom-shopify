import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

globalThis.__APEX_SERVERLESS__ = true;

try {
  const bufferMod = require('buffer');
  if (bufferMod && !bufferMod.SlowBuffer && bufferMod.Buffer) {
    bufferMod.SlowBuffer = bufferMod.Buffer;
  }
} catch {
  // Ignore if buffer module is unavailable or non-writable
}

function sanitizeErrorMessage(input) {
  const raw = String(input || 'Serverless API initialization error');
  return raw
    .replace(/postgres(?:ql)?:\/\/[^\s'"`]+/gi, 'postgresql://[redacted]')
    .replace(/\bnpg_[A-Za-z0-9_-]+/g, '[redacted]')
    .replace(/(password|passwd|pwd|secret|token|apikey|api_key)\s*[:=]\s*[^\s,;'"`&]+/gi, '$1=[redacted]')
    .slice(0, 500);
}

let cachedHandler = null;

function loadHandler() {
  if (cachedHandler) return cachedHandler;
  const mod = require('./_server.cjs');
  const fn =
    typeof mod === 'function'
      ? mod
      : mod && typeof mod.default === 'function'
        ? mod.default
        : null;
  if (!fn) {
    throw new Error('Serverless handler module did not export a request handler function.');
  }
  cachedHandler = fn;
  return cachedHandler;
}

export default async function handler(req, res) {
  try {
    const fn = loadHandler();
    return await fn(req, res);
  } catch (err) {
    console.error('[Vercel Entry] Unhandled serverless error:', err);
    if (res && !res.headersSent && !res.writableEnded) {
      res.statusCode = 500;
      if (typeof res.setHeader === 'function') {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      const message = sanitizeErrorMessage(err && err.message ? err.message : err);
      res.end(
        JSON.stringify({
          error: (err && err.name) || 'ServerlessInvocationError',
          code: (err && err.code) || undefined,
          message,
        })
      );
    }
  }
}

import type { IncomingMessage, ServerResponse } from 'http';
import { createExpressApp } from '../server';

let cachedAppPromise: Promise<any> | null = null;

function sanitizeErrorMessage(input: unknown): string {
  const raw = String(input || 'Serverless API error');
  return raw
    .replace(/postgres(?:ql)?:\/\/[^\s'"`]+/gi, 'postgresql://[redacted]')
    .replace(/\bnpg_[A-Za-z0-9_-]+/g, '[redacted]')
    .replace(/(password|passwd|pwd|secret|token|apikey|api_key)\s*[:=]\s*[^\s,;'"`&]+/gi, '$1=[redacted]')
    .slice(0, 500);
}

function stripVercelHelperOverrides(req: any, res: any) {
  for (const prop of ['query']) {
    if (Object.prototype.hasOwnProperty.call(req, prop)) {
      try {
        delete req[prop];
      } catch {
        // Ignore non-configurable property
      }
    }
  }
  for (const prop of ['status', 'send', 'json', 'redirect']) {
    if (Object.prototype.hasOwnProperty.call(res, prop)) {
      try {
        delete res[prop];
      } catch {
        // Ignore non-configurable property
      }
    }
  }
}

async function getExpressApp() {
  if (!cachedAppPromise) {
    cachedAppPromise = createExpressApp({ attachVite: false })
      .then(({ app }) => app)
      .catch((err) => {
        cachedAppPromise = null;
        throw err;
      });
  }
  return cachedAppPromise;
}

function setReqUrlSafely(req: IncomingMessage & { originalUrl?: string }, nextUrl: string) {
  req.url = nextUrl;
  try {
    Object.defineProperty(req, 'originalUrl', {
      value: nextUrl,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  } catch {
    try {
      req.originalUrl = nextUrl;
    } catch {
      // Ignore if non-configurable getter
    }
  }
}

function normalizeVercelRequestUrl(req: IncomingMessage) {
  try {
    const rawUrl = req.url || '/';
    const parsed = new URL(rawUrl, 'http://localhost');
    const pathSegments = parsed.searchParams
      .getAll('__vercel_path')
      .concat(parsed.searchParams.getAll('slug'))
      .filter((seg) => Boolean(seg) && seg !== '$1' && !seg.startsWith(':'));

    if (parsed.searchParams.has('__vercel_path') || parsed.searchParams.has('slug')) {
      parsed.searchParams.delete('__vercel_path');
      parsed.searchParams.delete('slug');
      const cleanSubpath = pathSegments
        .join('/')
        .replace(/^\/+|\/+$/g, '')
        .replace(/\/+/g, '/');
      const remainingQuery = parsed.searchParams.toString();
      const targetUrl = cleanSubpath
        ? `/api/${cleanSubpath}${remainingQuery ? `?${remainingQuery}` : ''}`
        : `/api${remainingQuery ? `?${remainingQuery}` : ''}`;
      setReqUrlSafely(req, targetUrl);
      return;
    }

    if (parsed.pathname === '/api/index' || parsed.pathname === '/api' || parsed.pathname === '/' || parsed.pathname === '') {
      const headerOriginUrl =
        req.headers['x-vercel-original-url'] ||
        req.headers['x-forwarded-uri'] ||
        req.headers['x-original-url'] ||
        req.headers['x-invoke-path'];
      const headerCandidate = Array.isArray(headerOriginUrl) ? headerOriginUrl[0] : headerOriginUrl;
      if (typeof headerCandidate === 'string' && headerCandidate.startsWith('/api/')) {
        const headerParsed = new URL(headerCandidate, 'http://localhost');
        if (headerParsed.pathname !== '/api/index') {
          const mergedParams = new URLSearchParams(headerParsed.searchParams);
          parsed.searchParams.forEach((v, k) => {
            if (!mergedParams.has(k)) mergedParams.set(k, v);
          });
          const mergedQuery = mergedParams.toString();
          setReqUrlSafely(req, `${headerParsed.pathname}${mergedQuery ? `?${mergedQuery}` : ''}`);
          return;
        }
      }
      setReqUrlSafely(req, `/api${parsed.search || ''}`);
    } else if (parsed.pathname !== '/api' && !parsed.pathname.startsWith('/api/')) {
      setReqUrlSafely(req, `/api${parsed.pathname.startsWith('/') ? '' : '/'}${parsed.pathname}${parsed.search || ''}`);
    }
  } catch {
    // Keep original req.url if URL parsing fails
  }
}

function setReqBodySafely(req: any, value: any) {
  try {
    Object.defineProperty(req, 'body', {
      value,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  } catch {
    try {
      req.body = value;
    } catch {
      // Ignore if non-configurable getter
    }
  }
}

async function handler(req: IncomingMessage & { body?: any; _body?: boolean }, res: ServerResponse) {
  try {
    normalizeVercelRequestUrl(req);
    if (req.url === '/' || req.url === '' || req.url === '/api/index') {
      setReqUrlSafely(req, '/api');
    }

    let rawBody: any = undefined;
    try {
      rawBody = req.body;
    } catch {
      rawBody = undefined;
    }

    // Only bypass Express body-parser when Vercel actually populated a parsed body
    if (rawBody !== undefined && rawBody !== null && rawBody !== '') {
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      const isBinaryUpload =
        contentType.includes('application/octet-stream') ||
        contentType.startsWith('image/') ||
        contentType.startsWith('video/');

      if (isBinaryUpload) {
        if (Buffer.isBuffer(rawBody)) {
          setReqBodySafely(req, rawBody);
        } else if (rawBody instanceof ArrayBuffer) {
          setReqBodySafely(req, Buffer.from(rawBody));
        } else if (ArrayBuffer.isView(rawBody)) {
          setReqBodySafely(req, Buffer.from(rawBody.buffer, rawBody.byteOffset, rawBody.byteLength));
        } else if (typeof rawBody === 'string') {
          setReqBodySafely(req, Buffer.from(rawBody, 'binary'));
        }
      } else if (Buffer.isBuffer(rawBody) && contentType.includes('application/json')) {
        try {
          setReqBodySafely(req, JSON.parse(rawBody.toString('utf-8')));
        } catch {
          // Leave as Buffer if invalid JSON
        }
      } else if (typeof rawBody === 'string') {
        const trimmedBody = rawBody.trim();
        if (trimmedBody.startsWith('{') || trimmedBody.startsWith('[')) {
          try {
            setReqBodySafely(req, JSON.parse(trimmedBody));
          } catch {
            // Leave as-is if not valid JSON
          }
        }
      } else if (typeof rawBody === 'object') {
        setReqBodySafely(req, rawBody);
      }
      req._body = true;
    } else if ((req as any).readableEnded) {
      // Stream already consumed by Vercel runtime with empty body; prevent body-parser from hanging
      setReqBodySafely(req, {});
      req._body = true;
    }

    const app = await getExpressApp();
    stripVercelHelperOverrides(req, res);
    await new Promise<void>((resolve) => {
      if (res.writableEnded) {
        resolve();
        return;
      }
      const done = () => {
        res.removeListener('finish', done);
        res.removeListener('close', done);
        resolve();
      };
      res.once('finish', done);
      res.once('close', done);
      app(req, res);
    });
  } catch (err: any) {
    console.error('[Vercel API Handler] Initialization or request error:', err);
    if (!res.headersSent && !res.writableEnded) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          error: err?.name || 'ServerlessApiError',
          message: sanitizeErrorMessage(err?.message || err),
        })
      );
    }
  }
}

export default handler;


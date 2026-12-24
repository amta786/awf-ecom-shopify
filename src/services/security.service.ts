/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import path from 'path';
import type express from 'express';
import { Order, User } from '../types';

export interface AuthTokenClaims {
  sub: string;
  email: string;
  role: 'customer' | 'seller' | 'admin';
  name: string;
  iat: number;
  exp: number;
}

export interface GuestOrderClaims {
  oid: string;
  email?: string;
  iat: number;
  exp: number;
}

// Runtime CSPRNG key fallback so no literal secret is ever hardcoded in source.
const EPHEMERAL_RUNTIME_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

const getSigningSecret = (): string => {
  const candidates = [
    process.env.SESSION_SECRET,
    process.env.SPRING_BACKEND_API_KEY,
    process.env.PAYMENT_SHARED_SECRET,
    process.env.SHIPPING_ENCRYPTION_KEY,
  ];
  for (const cand of candidates) {
    if (cand && cand.trim().length >= 8 && !/^(MY_|YOUR_|PLACEHOLDER|REPLACE_)/i.test(cand.trim())) {
      return cand.trim();
    }
  }
  return EPHEMERAL_RUNTIME_SIGNING_SECRET;
};

const base64UrlEncode = (input: Buffer | string): string =>
  Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

const base64UrlDecode = (input: string): Buffer => {
  const norm = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = '='.repeat((4 - (norm.length % 4)) % 4);
  return Buffer.from(norm + pad, 'base64');
};

export const SESSION_COOKIE_NAME = 'awf_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 days
const GUEST_ORDER_TTL_SEC = 60 * 60 * 24 * 30; // 30 days

// --- Password Hashing (scrypt + constant-time verification) ---
export function hashPassword(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function isHashedPassword(stored: string | undefined | null): boolean {
  return Boolean(stored && stored.startsWith('scrypt$') && stored.split('$').length === 3);
}

export function verifyPassword(plainPassword: string, storedPassword: string | undefined | null): boolean {
  if (!plainPassword || !storedPassword) return false;
  if (isHashedPassword(storedPassword)) {
    const [, salt, expectedHex] = storedPassword.split('$');
    if (!salt || !expectedHex) return false;
    try {
      const actualBuf = crypto.scryptSync(plainPassword, salt, 64);
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      if (actualBuf.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(actualBuf, expectedBuf);
    } catch {
      return false;
    }
  }

  // Legacy plaintext compatibility with constant-time comparison
  const a = Buffer.from(plainPassword, 'utf8');
  const b = Buffer.from(storedPassword, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// --- HMAC-SHA256 Signed Session & Guest Order Tokens ---
function signPayload(payload: object): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(payload));
  const data = `${header}.${body}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(data).digest();
  return `${data}.${base64UrlEncode(sig)}`;
}

function verifySignedToken<T>(token: string | undefined | null): T | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;
  const [headerB64, bodyB64, sigB64] = parts;
  if (!headerB64 || !bodyB64 || !sigB64) return null;
  const data = `${headerB64}.${bodyB64}`;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(data).digest();
  let providedSig: Buffer;
  try {
    providedSig = base64UrlDecode(sigB64);
  } catch {
    return null;
  }
  if (providedSig.length !== expectedSig.length || !crypto.timingSafeEqual(providedSig, expectedSig)) {
    return null;
  }
  try {
    const claims = JSON.parse(base64UrlDecode(bodyB64).toString('utf8'));
    if (!claims || typeof claims !== 'object') return null;
    if (typeof claims.exp === 'number' && Math.floor(Date.now() / 1000) > claims.exp) {
      return null;
    }
    return claims as T;
  } catch {
    return null;
  }
}

export function signSessionToken(user: Pick<User, 'id' | 'email' | 'role' | 'name'>): string {
  const now = Math.floor(Date.now() / 1000);
  const claims: AuthTokenClaims = {
    sub: user.id,
    email: String(user.email || '').trim().toLowerCase(),
    role: user.role === 'admin' ? 'admin' : user.role === 'seller' ? 'seller' : 'customer',
    name: user.name || 'Customer',
    iat: now,
    exp: now + SESSION_TTL_SEC,
  };
  return signPayload(claims);
}

export function verifySessionToken(token: string | undefined | null): AuthTokenClaims | null {
  const claims = verifySignedToken<AuthTokenClaims>(token);
  if (!claims || !claims.sub || !claims.role) return null;
  return claims;
}

export function signGuestOrderToken(orderId: string, guestEmail?: string): string {
  const now = Math.floor(Date.now() / 1000);
  const claims: GuestOrderClaims = {
    oid: orderId,
    email: guestEmail ? guestEmail.trim().toLowerCase() : undefined,
    iat: now,
    exp: now + GUEST_ORDER_TTL_SEC,
  };
  return signPayload(claims);
}

export function verifyGuestOrderToken(token: string | undefined | null, orderId: string): boolean {
  const claims = verifySignedToken<GuestOrderClaims>(token);
  if (!claims || !claims.oid) return false;
  return claims.oid === orderId;
}

export function extractAllowedGuestOrderIds(req: express.Request): Set<string> {
  const allowed = new Set<string>();
  const single = req.headers['x-order-token'];
  const multi = req.headers['x-order-tokens'];
  const queryTok = typeof req.query?.orderToken === 'string' ? req.query.orderToken : undefined;
  const queryMulti = typeof req.query?.orderTokens === 'string' ? req.query.orderTokens : undefined;
  const rawTokens: string[] = [];
  if (typeof single === 'string' && single.trim()) rawTokens.push(single.trim());
  if (queryTok && queryTok.trim()) rawTokens.push(queryTok.trim());
  for (const multiStr of [multi, queryMulti]) {
    if (typeof multiStr === 'string' && multiStr.trim()) {
      for (const part of multiStr.split(',')) {
        if (part.trim()) rawTokens.push(part.trim());
      }
    }
  }
  for (const tok of rawTokens.slice(0, 30)) {
    const claims = verifySignedToken<GuestOrderClaims>(tok);
    if (claims?.oid) allowed.add(claims.oid);
  }
  return allowed;
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function extractBearerOrCookieToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    const tok = authHeader.slice(7).trim();
    if (tok) return tok;
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }
  return null;
}

export function setAuthSessionCookie(req: express.Request, res: express.Response, token: string): void {
  const isHttps =
    process.env.NODE_ENV === 'production' ||
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '').toLowerCase().includes('https');
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: SESSION_TTL_SEC * 1000,
  });
}

export function clearAuthSessionCookie(req: express.Request, res: express.Response): void {
  const isHttps =
    process.env.NODE_ENV === 'production' ||
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '').toLowerCase().includes('https');
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
  });
}

export function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

// --- PII Protection & Redaction Helpers ---
export function maskPhone(phone?: string | null): string {
  if (!phone) return '';
  const str = String(phone).trim();
  const digits = str.replace(/\D/g, '');
  if (digits.length < 4) return '******';
  return `${'*'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

export function maskEmail(email?: string | null): string {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  if (!local) return `***@${domain}`;
  return `${local.slice(0, 2)}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}

export function sanitizeAddressPII(addr: any, fullAccess: boolean) {
  if (!addr || typeof addr !== 'object') return {};
  if (fullAccess) return addr;
  return {
    id: addr.id || '',
    name: addr.name ? `${String(addr.name).slice(0, 1)}***` : 'Customer',
    street: addr.street ? '[Protected Address]' : '',
    city: addr.city || '',
    state: addr.state || '',
    postalCode: addr.postalCode || '',
    country: addr.country || 'India',
    phone: addr.phone ? maskPhone(addr.phone) : '',
    type: addr.type || 'shipping',
  };
}

export function sanitizeUserForViewer(user: any, viewerId?: string | null, viewerRole?: string | null) {
  if (!user) return null;
  const { password: _pw, ...rest } = user;
  const isSelfOrAdmin = Boolean(viewerRole === 'admin' || (viewerId && viewerId === user.id));
  if (isSelfOrAdmin) {
    return rest;
  }
  return {
    id: rest.id,
    name: rest.name,
    role: rest.role,
    avatar: rest.avatar,
    createdAt: rest.createdAt,
  };
}

export function sanitizeOrderForViewer(
  order: Order,
  options: { viewerId?: string | null; viewerRole?: string | null; isGuestOwner?: boolean; includeFullPii?: boolean }
): Order {
  const isOwner = Boolean(options.isGuestOwner || (options.viewerId && order.userId === options.viewerId));
  const isAdmin = options.viewerRole === 'admin';
  const allowFullPii = Boolean(options.includeFullPii ?? (isOwner || isAdmin));

  if (allowFullPii) {
    return {
      ...order,
      guestEmail: order.guestEmail,
      shippingAddress: order.shippingAddress,
      billingAddress: order.billingAddress,
    };
  }

  // Non-owner summary (e.g. seller analytics or masked view) masks phone, street, email, and deliveryOtp
  return {
    ...order,
    guestEmail: order.guestEmail ? maskEmail(order.guestEmail) : undefined,
    deliveryOtp: undefined,
    shippingAddress: sanitizeAddressPII(order.shippingAddress, false) as any,
    billingAddress: sanitizeAddressPII(order.billingAddress, false) as any,
  };
}

export function redactSensitiveObject(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (/^(sk_|rk_|pk_|whsec_|AIza|AKIA|xox|eyJ)/i.test(value) && value.length > 16) {
      return '[REDACTED_SECRET]';
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactSensitiveObject(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (/(password|secret|apikey|api_key|token|encrypted|credential|authorization|privatekey)/i.test(k)) {
        out[k] = v ? '[REDACTED]' : null;
      } else {
        out[k] = redactSensitiveObject(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

// --- Return Image Upload Validation (Magic Bytes + Size + MIME + Script Check) ---
const ALLOWED_RETURN_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const ALLOWED_RETURN_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const MAX_RETURN_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MIN_RETURN_IMAGE_BYTES = 32;

function detectImageMagicMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function validateReturnImagePayload(input: {
  fileName?: string;
  mimeType?: string;
  dataUrlOrBase64?: string;
}): {
  ok: boolean;
  error?: string;
  buffer?: Buffer;
  contentType?: string;
  safeFileName?: string;
} {
  const rawName = path.basename(String(input.fileName || 'return-proof.jpg').trim());
  const ext = path.extname(rawName).toLowerCase();
  if (ext && !ALLOWED_RETURN_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: `Unsupported file extension "${ext}". Allowed return image formats: JPG, PNG, WebP.`,
    };
  }

  let declaredMime = String(input.mimeType || '').trim().toLowerCase();
  if (declaredMime === 'image/jpg') declaredMime = 'image/jpeg';

  let rawBase64 = String(input.dataUrlOrBase64 || '').trim();
  const dataUriMatch = rawBase64.match(/^data:([^;]+);base64,(.+)$/is);
  if (dataUriMatch) {
    const uriMime = dataUriMatch[1].trim().toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataUriMatch[1].trim().toLowerCase();
    if (!declaredMime) declaredMime = uriMime;
    rawBase64 = dataUriMatch[2].trim();
  }

  if (declaredMime && !ALLOWED_RETURN_MIME_TO_EXT[declaredMime]) {
    return {
      ok: false,
      error: `Blocked image type "${declaredMime}". Only JPEG, PNG, and WebP return proof photos are allowed.`,
    };
  }

  if (!rawBase64) {
    return { ok: false, error: 'Image content is empty.' };
  }

  if (rawBase64.length > Math.ceil((MAX_RETURN_IMAGE_BYTES * 4) / 3) + 128) {
    return { ok: false, error: 'Return image exceeds the 5 MB per-photo size limit.' };
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(rawBase64, 'base64');
  } catch {
    return { ok: false, error: 'Invalid base64 image encoding.' };
  }

  if (buffer.length < MIN_RETURN_IMAGE_BYTES || buffer.length > MAX_RETURN_IMAGE_BYTES) {
    return {
      ok: false,
      error: buffer.length > MAX_RETURN_IMAGE_BYTES
        ? 'Return image exceeds the 5 MB maximum allowed file size.'
        : 'Return image file is too small or corrupted.',
    };
  }

  const detectedMime = detectImageMagicMime(buffer);
  if (!detectedMime) {
    return {
      ok: false,
      error: 'Invalid or spoofed image signature. Upload a valid JPEG, PNG, or WebP photograph.',
    };
  }

  if (declaredMime && declaredMime !== detectedMime) {
    return {
      ok: false,
      error: `Declared MIME type (${declaredMime}) does not match file signature (${detectedMime}).`,
    };
  }

  // Reject embedded active content markers in leading/trailing header chunks
  const headAscii = buffer.subarray(0, Math.min(buffer.length, 4096)).toString('utf8').toLowerCase();
  if (
    headAscii.includes('<script') ||
    headAscii.includes('<?php') ||
    headAscii.includes('<!doctype html') ||
    headAscii.includes('<svg')
  ) {
    return {
      ok: false,
      error: 'Suspicious active payload detected in uploaded return image.',
    };
  }

  const canonicalExt = ALLOWED_RETURN_MIME_TO_EXT[detectedMime] || '.jpg';
  const baseStem = path.basename(rawName, path.extname(rawName)).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'return_proof';
  const safeFileName = `${baseStem}_${crypto.randomBytes(4).toString('hex')}${canonicalExt}`;

  return {
    ok: true,
    buffer,
    contentType: detectedMime,
    safeFileName,
  };
}

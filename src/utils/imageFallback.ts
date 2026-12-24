/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import heroAudioBannerImg from '../assets/images/hero_audio_banner_1796811963633.jpg';
import mechKeyboardImg from '../assets/images/mech_keyboard_product_1796811965567.jpg';
import ancHeadphonesImg from '../assets/images/anc_headphones_product_1796811966098.jpg';
import leatherWalletImg from '../assets/images/leather_wallet_product_1796811967099.jpg';
import faceSerumImg from '../assets/images/face_serum_product_1796811965910.jpg';
import ceramicMugImg from '../assets/images/ceramic_mug_product_1796811965426.jpg';
import { resolveApiUrl } from './apiBase';

export type ImageFallbackKind = 'product' | 'category' | 'avatar' | 'hero';

export interface ImageResolveContext {
  kind?: ImageFallbackKind;
  label?: string;
  category?: string;
}

const AVATAR_COLORS = [
  ['#18181b', '#f59e0b'],
  ['#0f172a', '#38bdf8'],
  ['#1e1b4b', '#a78bfa'],
  ['#064e3b', '#34d399'],
  ['#451a03', '#fbbf24'],
  ['#3b0764', '#e879f9'],
];

export function makeAvatarDataUri(label?: string): string {
  const clean = (label || 'AW').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : clean.slice(0, 2).toUpperCase() || 'AW';

  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  const [bg, accent] = AVATAR_COLORS[hash % AVATAR_COLORS.length];

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120"><rect width="120" height="120" rx="60" fill="${bg}"/><circle cx="60" cy="60" r="56" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-width="3"/><text x="60" y="68" text-anchor="middle" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="40" font-weight="700" fill="#ffffff">${initials}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function makeProductPlaceholderDataUri(label?: string): string {
  const safeLabel = (label || 'AWF Store').replace(/[<>&"']/g, '').slice(0, 28);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f5f5f4"/><stop offset="100%" stop-color="#e7e5e4"/></linearGradient></defs><rect width="600" height="600" fill="url(#g)"/><rect x="220" y="195" width="160" height="140" rx="22" fill="#d6d3d1"/><circle cx="272" cy="242" r="16" fill="#a8a29e"/><path d="M236 318l48-46 34 32 24-22 22 36z" fill="#78716c"/><text x="300" y="388" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="22" font-weight="700" fill="#44403c">${safeLabel}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export const BUNDLED_IMAGES = {
  heroAudio: heroAudioBannerImg,
  mechKeyboard: mechKeyboardImg,
  ancHeadphones: ancHeadphonesImg,
  leatherWallet: leatherWalletImg,
  faceSerum: faceSerumImg,
  ceramicMug: ceramicMugImg,
} as const;

export const FALLBACK_PRODUCT_IMAGE = ancHeadphonesImg;
export const FALLBACK_HERO_IMAGE = heroAudioBannerImg;
export const FALLBACK_AVATAR_IMAGE = makeAvatarDataUri('AW');

export const CATEGORY_IMAGE_MAP: Record<string, string> = {
  electronics: mechKeyboardImg,
  'fashion & apparel': leatherWalletImg,
  fashion: leatherWalletImg,
  'home & living': ceramicMugImg,
  'home-living': ceramicMugImg,
  'beauty & wellness': faceSerumImg,
  beauty: faceSerumImg,
};

// Direct mapping from legacy/external Unsplash photo IDs & local paths to Vite-bundled assets
const UNSPLASH_PHOTO_MAP: Array<[string, string]> = [
  // Keyboards & Electronics
  ['photo-1587829741301-dc798b83add3', mechKeyboardImg],
  ['photo-1618384887929-16ec33fab9ef', mechKeyboardImg],
  ['photo-1498049794561-7780e7231661', mechKeyboardImg],
  ['photo-1527443224154-c4a3942d3acf', mechKeyboardImg],
  // Headphones & Audio
  ['photo-1505740420928-5e560c06d30e', ancHeadphonesImg],
  ['photo-1484704849700-f032a568e944', ancHeadphonesImg],
  ['photo-1546435770-a3e426bf472b', heroAudioBannerImg],
  ['photo-1523275335684-37898b6baf30', ancHeadphonesImg],
  // Fashion & Leather Goods
  ['photo-1627123424574-724758594e93', leatherWalletImg],
  ['photo-1588444839799-aea08566ad26', leatherWalletImg],
  ['photo-1441986300917-64674bd600d8', leatherWalletImg],
  // Beauty & Skincare
  ['photo-1620916566398-39f1143ab7be', faceSerumImg],
  ['photo-1608248597481-496100c8c836', faceSerumImg],
  ['photo-1522335789203-aabd1fc54bc9', faceSerumImg],
  ['photo-1522337360788-8b13dee7a37e', faceSerumImg],
  // Home & Ceramics & Groceries
  ['photo-1514432324607-a09d9b4aefdd', ceramicMugImg],
  ['photo-1517256064527-09c53b2d0c6b', ceramicMugImg],
  ['photo-1513694203232-719a280e022f', ceramicMugImg],
  ['photo-1524758631624-e2822e304c36', ceramicMugImg],
  ['photo-1550583724-b2692b85b150', ceramicMugImg],
  ['photo-1559056199-641a0ac8b55e', ceramicMugImg],
];

const UNSPLASH_AVATAR_IDS = [
  'photo-1472099645785-5658abf4ff4e',
  'photo-1534528741775-53994a69daeb',
  'photo-1494790108377-be9c29b29330',
  'photo-1535713875002-d1d0cf377fde',
  'photo-1570295999919-56ceb5ecca61',
  'photo-1507003211169-0a1dd7228f2d',
  'photo-1500648767791-00dcc994a43e',
  'photo-1539571696357-5a69c17a67c6',
  'photo-1438761681033-6461ffad8d80',
  'photo-1544005313-94ddf0286df2',
  'photo-1618005182384-a83a8bd57fbe',
];

const PUBLIC_IMAGE_PATH_MAP: Record<string, string> = {
  '/images/hero-audio-banner.jpg': heroAudioBannerImg,
  '/images/mech-keyboard.jpg': mechKeyboardImg,
  '/images/anc-headphones.jpg': ancHeadphonesImg,
  '/images/leather-wallet.jpg': leatherWalletImg,
  '/images/face-serum.jpg': faceSerumImg,
  '/images/ceramic-mug.jpg': ceramicMugImg,
};

export function getFallbackImage(context?: ImageResolveContext): string {
  if (context?.kind === 'avatar') {
    return makeAvatarDataUri(context.label);
  }
  if (context?.kind === 'hero') {
    return heroAudioBannerImg;
  }
  if (context?.category) {
    const key = context.category.trim().toLowerCase();
    if (CATEGORY_IMAGE_MAP[key]) {
      return CATEGORY_IMAGE_MAP[key];
    }
  }
  if (context?.label) {
    const lower = context.label.toLowerCase();
    if (lower.includes('keyboard') || lower.includes('type')) return mechKeyboardImg;
    if (lower.includes('headphone') || lower.includes('audio') || lower.includes('sonic')) return ancHeadphonesImg;
    if (lower.includes('wallet') || lower.includes('leather')) return leatherWalletImg;
    if (lower.includes('serum') || lower.includes('vitamin') || lower.includes('skin')) return faceSerumImg;
    if (lower.includes('mug') || lower.includes('ceramic') || lower.includes('coffee')) return ceramicMugImg;
  }
  return FALLBACK_PRODUCT_IMAGE;
}

/**
 * Resolves any catalog, category, hero, or avatar URL into a guaranteed-loadable URL:
 * - Maps legacy Unsplash catalog/avatar URLs (even malformed `...?` ones or stale DB rows)
 *   to Vite-bundled same-origin assets or deterministic inline SVG avatars.
 * - Maps `/images/*.jpg` to Vite-bundled hashed assets for universal static & serverless Vercel support.
 * - Preserves `/api/media/file/...`, `data:`, `blob:`, and custom third-party URLs.
 */
export function resolveImageUrl(url?: string | null, context?: ImageResolveContext): string {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (!trimmed) {
    return getFallbackImage(context);
  }

  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }

  if (PUBLIC_IMAGE_PATH_MAP[trimmed]) {
    return PUBLIC_IMAGE_PATH_MAP[trimmed];
  }

  if (trimmed.includes('images.unsplash.com')) {
    if (context?.kind === 'avatar' || UNSPLASH_AVATAR_IDS.some((id) => trimmed.includes(id))) {
      return makeAvatarDataUri(context?.label);
    }

    if (context?.kind === 'hero' && trimmed.includes('photo-1618384887929-16ec33fab9ef')) {
      return mechKeyboardImg;
    }

    for (const [photoId, bundled] of UNSPLASH_PHOTO_MAP) {
      if (trimmed.includes(photoId)) {
        return bundled;
      }
    }

    // Any other custom Unsplash URL: replace bare trailing `?` with sane crop params
    return trimmed.endsWith('?') ? `${trimmed}w=800&auto=format&fit=crop&q=80` : trimmed;
  }

  if (trimmed.startsWith('/api/')) {
    return resolveApiUrl(trimmed);
  }

  return trimmed;
}

export function resolveProductImages(images?: string[] | null, productName?: string, category?: string): string[] {
  const ctx: ImageResolveContext = { kind: 'product', label: productName, category };
  if (!Array.isArray(images) || images.length === 0) {
    return [getFallbackImage(ctx)];
  }
  const resolved = images
    .map((img) => resolveImageUrl(img, ctx))
    .filter((img): img is string => Boolean(img));
  return resolved.length > 0 ? resolved : [getFallbackImage(ctx)];
}

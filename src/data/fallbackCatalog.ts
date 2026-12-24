/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Product } from '../types';
import { BUNDLED_IMAGES, resolveProductImages } from '../utils/imageFallback';

const CATALOG_CACHE_KEY = 'awf_catalog_cache_v1';

export const FALLBACK_PRODUCTS: Product[] = [
  {
    id: 'prod_anc_headphones',
    name: 'SonicWave Elite ANC Headphones',
    description:
      'Experience professional-grade hybrid active noise cancelling with 40-hour battery life, high-res audio certification, and plush memory foam earcups for ultimate long-session comfort.',
    images: [BUNDLED_IMAGES.ancHeadphones, BUNDLED_IMAGES.heroAudio],
    price: 199.99,
    discount: 15,
    category: 'Electronics',
    brand: 'SonicWave',
    sku: 'SW-ANC-09X',
    stock: 45,
    rating: 4.8,
    reviewsCount: 3,
    tags: ['headphones', 'noise cancelling', 'anc', 'wireless', 'audio'],
    specifications: {
      'Driver Unit': '40mm Dynamic Drivers',
      'Frequency Response': '20Hz - 40kHz',
      Connectivity: 'Bluetooth 5.2 / 3.5mm Jack',
      'Battery Life': 'Up to 40 Hours (ANC On)',
      'Water Resistance': 'IPX4 Splash Resistant',
    },
    variants: [{ name: 'Color', options: ['Matte Black', 'Carbon Gray', 'Nordic Silver'] }],
    shippingInfo: {
      weight: 0.35,
      dimensions: '20 x 18 x 8 cm',
      estimatedDays: '2-4 Business Days',
      returnPolicy: '30-day hassle-free return policy.',
      cost: 0,
    },
    sellerId: 'user_seller',
    createdAt: '2026-07-05T10:00:00.000Z',
  },
  {
    id: 'prod_mech_keyboard',
    name: 'AWFType Pro Mechanical Keyboard',
    description:
      'Hot-swappable mechanical gaming keyboard featuring premium linear red switches, double-shot PBT keycaps, customized acoustic foam padding, and per-key customizable RGB backlighting.',
    images: [BUNDLED_IMAGES.mechKeyboard, BUNDLED_IMAGES.heroAudio],
    price: 129.99,
    discount: 10,
    category: 'Electronics',
    brand: 'AWFType',
    sku: 'AT-MECH-TKL',
    stock: 12,
    rating: 4.6,
    reviewsCount: 2,
    tags: ['keyboard', 'mechanical', 'rgb', 'gaming', 'office'],
    specifications: {
      Layout: 'Tenkeyless (80%)',
      'Switch Type': 'Linear Red (Pre-lubed)',
      Keycaps: 'Double-shot PBT OEM Profile',
      Connection: 'Detachable USB-C',
      Compatibility: 'Windows, macOS, Linux',
    },
    variants: [{ name: 'Switch', options: ['Linear Red', 'Tactile Brown', 'Clicky Blue'] }],
    shippingInfo: {
      weight: 0.95,
      dimensions: '36 x 14 x 4 cm',
      estimatedDays: '3-5 Business Days',
      returnPolicy: '30-day returns accepted in original packaging.',
      cost: 5.99,
    },
    sellerId: 'user_seller',
    createdAt: '2026-07-04T10:00:00.000Z',
  },
  {
    id: 'prod_leather_wallet',
    name: 'Heritage Full-Grain Leather Wallet',
    description:
      'Handcrafted from ethically sourced, vegetable-tanned full-grain leather. Designed to hold up to 10 cards and flat cash, complete with integrated RFID-blocking technology for digital security.',
    images: [BUNDLED_IMAGES.leatherWallet],
    price: 49.99,
    discount: 0,
    category: 'Fashion & Apparel',
    brand: 'Heritage Craft',
    sku: 'HC-WAL-BRN',
    stock: 150,
    rating: 4.9,
    reviewsCount: 1,
    tags: ['wallet', 'leather', 'accessories', 'handmade', 'rfid'],
    specifications: {
      Material: 'Vegetable-Tanned Full-Grain Cowhide Leather',
      Dimensions: '11 x 8.5 x 1.5 cm',
      'Card Slots': '6 Dedicated, 2 Hidden Pockets',
      'RFID Protection': 'Yes, 13.56 MHz shielding',
    },
    variants: [{ name: 'Color', options: ['Tan Brown', 'Classic Black', 'Forest Green'] }],
    shippingInfo: {
      weight: 0.12,
      dimensions: '13 x 10 x 3 cm',
      estimatedDays: '2-5 Business Days',
      returnPolicy: 'Lifetime warranty against stitching failure.',
      cost: 3.5,
    },
    sellerId: 'user_seller',
    createdAt: '2026-07-03T10:00:00.000Z',
  },
  {
    id: 'prod_face_serum',
    name: 'GlowRadiance Hydrating Vitamin C Serum',
    description:
      'Revitalize dull skin with our award-winning, organic 15% Vitamin C serum. Enhanced with botanical Hyaluronic Acid and Vitamin E to brighten skin tone, reduce fine lines, and hydrate deeply.',
    images: [BUNDLED_IMAGES.faceSerum],
    price: 34.99,
    discount: 20,
    category: 'Beauty & Wellness',
    brand: 'GlowRadiance',
    sku: 'GR-VITC-30',
    stock: 85,
    rating: 4.7,
    reviewsCount: 2,
    tags: ['serum', 'skincare', 'vitamin c', 'organic', 'vegan'],
    specifications: {
      Volume: '30ml / 1 fl. oz',
      'Skin Type': 'All Skin Types (Dermatologist Tested)',
      'Key Active': '15% L-Ascorbic Acid (Vitamin C)',
      'Free From': 'Parabens, Sulfates, Artificial Fragrance',
    },
    variants: [],
    shippingInfo: {
      weight: 0.15,
      dimensions: '10 x 4 x 4 cm',
      estimatedDays: '3-6 Business Days',
      returnPolicy: '30-day money-back guarantee, even if opened.',
      cost: 0,
    },
    sellerId: 'user_seller',
    createdAt: '2026-07-02T10:00:00.000Z',
  },
  {
    id: 'prod_ceramic_mug',
    name: 'Artisanal Speckled Ceramic Mug',
    description:
      'Wheel-thrown stoneware coffee cup featuring a custom organic speckled glaze, a satisfyingly thick wide-grip handle, and flat base for premium heat retention during slow mornings.',
    images: [BUNDLED_IMAGES.ceramicMug],
    price: 24.99,
    discount: 5,
    category: 'Home & Living',
    brand: 'Clay & Co',
    sku: 'CC-MUG-SPEC',
    stock: 32,
    rating: 4.5,
    reviewsCount: 1,
    tags: ['mug', 'ceramic', 'handmade', 'coffee', 'kitchenware'],
    specifications: {
      Material: 'High-fire Durable Stoneware Clay',
      Capacity: '380ml / 13 oz',
      Care: 'Dishwasher and Microwave Safe',
      Finish: 'Matte Speckled Exterior, Gloss White Interior',
    },
    variants: [{ name: 'Glaze Pattern', options: ['Speckled Sand', 'Ocean Mist', 'Slate Gray'] }],
    shippingInfo: {
      weight: 0.48,
      dimensions: '12 x 12 x 10 cm',
      estimatedDays: '2-4 Business Days',
      returnPolicy: 'Damaged on arrival items replaced immediately.',
      cost: 4.99,
    },
    sellerId: 'user_seller',
    createdAt: '2026-07-01T10:00:00.000Z',
  },
];

function sanitizeCatalogProduct(p: Product): Product {
  return {
    ...p,
    images: resolveProductImages(p.images, p.name, p.category),
  };
}

export function setCachedCatalogProducts(items: Product[]): void {
  if (!Array.isArray(items) || items.length === 0) return;
  try {
    localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}

export function getCachedCatalogProducts(): Product[] {
  try {
    const raw = localStorage.getItem(CATALOG_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map(sanitizeCatalogProduct);
      }
    }
  } catch {
    // Ignore parse errors
  }
  return FALLBACK_PRODUCTS.map(sanitizeCatalogProduct);
}

export function findFallbackProductById(productId?: string | null): Product | null {
  if (!productId) return null;
  const target = productId.trim().toLowerCase();
  const pool = [...getCachedCatalogProducts(), ...FALLBACK_PRODUCTS];
  const match = pool.find(
    (p) =>
      p.id.toLowerCase() === target ||
      (p.sku && p.sku.toLowerCase() === target)
  );
  return match ? sanitizeCatalogProduct(match) : null;
}

export function filterAndSortFallbackProducts(
  items: Product[],
  options: {
    category?: string | null;
    q?: string | null;
    sortBy?: string | null;
  } = {}
): Product[] {
  const { category, q, sortBy } = options;

  let filtered = items.filter((prod) => {
    if (q) {
      const rawQuery = String(q).trim().toLowerCase();
      if (rawQuery) {
        const searchableText = [
          prod.name,
          prod.description,
          prod.brand,
          prod.category,
          prod.sku,
          ...(Array.isArray(prod.tags) ? prod.tags : []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (!searchableText.includes(rawQuery)) {
          const tokens = rawQuery.split(/\s+/).filter(Boolean);
          const significantTokens = tokens.filter((tok) => tok.length >= 3);
          const tokensToMatch = significantTokens.length > 0 ? significantTokens : tokens;
          const allMatch =
            tokensToMatch.length > 0 && tokensToMatch.every((tok) => searchableText.includes(tok));
          if (!allMatch) return false;
        }
      }
    }

    if (category && String(prod.category || '').toLowerCase() !== String(category).toLowerCase()) {
      return false;
    }

    return true;
  });

  if (sortBy === 'price-low-high') {
    filtered = [...filtered].sort((a, b) => {
      const pA = a.price * (1 - (a.discount || 0) / 100);
      const pB = b.price * (1 - (b.discount || 0) / 100);
      return pA - pB;
    });
  } else if (sortBy === 'price-high-low') {
    filtered = [...filtered].sort((a, b) => {
      const pA = a.price * (1 - (a.discount || 0) / 100);
      const pB = b.price * (1 - (b.discount || 0) / 100);
      return pB - pA;
    });
  } else if (sortBy === 'rating') {
    filtered = [...filtered].sort((a, b) => (b.rating || 0) - (a.rating || 0));
  } else {
    filtered = [...filtered].sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (timeB !== timeA) return timeB - timeA;
      return b.id.localeCompare(a.id);
    });
  }

  return filtered.map(sanitizeCatalogProduct);
}

import type { ChannelApi, ChannelRules, Platform } from './channel';
import { env } from './http';
import { shopifyApi, shopifyConfig } from './shopify';
import { wooApi, wooConfig } from './woocommerce';
import { amazonApi, amazonConfig } from './amazon';
import { flipkartApi, flipkartConfig } from './flipkart';

export interface Channel {
  label: string;
  api: ChannelApi;
  config(): { configured: boolean; account: string };
  rules(): ChannelRules;
}

/** Unset rate: `fallback`. Invalid or zero: null, so prices are never sent by mistake. */
export function priceRate(name: string, fallback: number | null): number | null {
  const raw = env(name);
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

const cents = (n: number) => Math.round(n * 100) / 100;

export const channels: Record<Platform, Channel> = {
  shopify: {
    label: 'Shopify',
    api: shopifyApi,
    config: () => ({ ...shopifyConfig(), account: shopifyConfig().domain }),
    rules: () => ({ priceRate: priceRate('SHOPIFY_PRICE_RATE', 1), roundPrice: cents, compareAt: true, delayedWrites: false }),
  },
  woocommerce: {
    label: 'WooCommerce',
    api: wooApi,
    config: wooConfig,
    rules: () => ({ priceRate: priceRate('WOOCOMMERCE_PRICE_RATE', 1), roundPrice: cents, compareAt: true, delayedWrites: false }),
  },
  // Indian marketplaces: no default rate, so AMTA prices are never sent as rupees unconverted.
  amazon: {
    label: 'Amazon',
    api: amazonApi,
    config: amazonConfig,
    rules: () => ({ priceRate: priceRate('AMAZON_PRICE_RATE', null), roundPrice: cents, compareAt: false, delayedWrites: true }),
  },
  flipkart: {
    label: 'Flipkart',
    api: flipkartApi,
    config: flipkartConfig,
    rules: () => ({ priceRate: priceRate('FLIPKART_PRICE_RATE', null), roundPrice: Math.round, compareAt: false, delayedWrites: true }),
  },
};

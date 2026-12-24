/**
 * Amazon SP-API, Listings Items 2021-08-01. Updates price and seller-fulfilled stock of
 * existing listings. The item id is the seller SKU. Defaults target amazon.in.
 */
import type { ChannelApi, ChannelItem } from './channel';
import { requestJson, env } from './http';

export function amazonConfig() {
  const c = {
    sellerId: env('AMAZON_SELLER_ID'),
    clientId: env('AMAZON_LWA_CLIENT_ID'),
    clientSecret: env('AMAZON_LWA_CLIENT_SECRET'),
    refreshToken: env('AMAZON_REFRESH_TOKEN'),
    marketplaceId: env('AMAZON_MARKETPLACE_ID') || 'A21TJRUUN4KGV',
    endpoint: env('AMAZON_ENDPOINT') || 'https://sellingpartnerapi-eu.amazon.com',
    currency: env('AMAZON_CURRENCY') || 'INR',
  };
  return {
    ...c,
    configured: Boolean(c.sellerId && c.clientId && c.clientSecret && c.refreshToken),
    account: `${c.sellerId}:${c.marketplaceId}`,
  };
}

let token: { key: string; value: string; expiresAt: number } | null = null;

async function accessToken() {
  const c = amazonConfig();
  const key = `${c.clientId}:${c.refreshToken}`;
  if (token?.key === key && token.expiresAt > Date.now()) return token.value;
  const r = await requestJson('Amazon login', 'https://api.amazon.com/auth/o2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: c.refreshToken,
      client_id: c.clientId,
      client_secret: c.clientSecret,
    }),
  });
  token = { key, value: r!.data.access_token, expiresAt: Date.now() + (r!.data.expires_in - 300) * 1000 };
  return token.value;
}

async function call(suffix: string, params: Record<string, string>, method = 'GET', body?: unknown, allow404 = false) {
  const c = amazonConfig();
  const query = new URLSearchParams({ marketplaceIds: c.marketplaceId, ...params });
  return requestJson('Amazon', `${c.endpoint}/listings/2021-08-01/items/${encodeURIComponent(c.sellerId)}${suffix}?${query}`, {
    method,
    headers: { 'x-amz-access-token': await accessToken(), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  }, allow404);
}

const INCLUDED = 'summaries,attributes,fulfillmentAvailability';

type AmazonItem = ChannelItem & { listingType: string };

function toItem(d: any): AmazonItem {
  const { marketplaceId } = amazonConfig();
  const summary = d.summaries?.find((s: any) => s.marketplaceId === marketplaceId) || d.summaries?.[0] || {};
  const offer = d.attributes?.purchasable_offer?.find(
    (o: any) => o.marketplace_id === marketplaceId && (!o.audience || o.audience === 'ALL')
  );
  const own = d.fulfillmentAvailability?.find((f: any) => f.fulfillmentChannelCode === 'DEFAULT');
  return {
    id: d.sku,
    sku: d.sku,
    price: Number(offer?.our_price?.[0]?.schedule?.[0]?.value_with_tax ?? 0),
    compareAtPrice: null,
    title: summary.itemName || d.sku,
    description: d.attributes?.product_description?.[0]?.value || '',
    status: summary.status?.includes('BUYABLE') ? 'ACTIVE' : 'INACTIVE',
    vendor: d.attributes?.brand?.[0]?.value || '',
    productType: summary.productType || '',
    imageUrl: summary.mainImage?.link || null,
    available: own ? Number(own.quantity ?? 0) : null,
    listingType: summary.productType || 'PRODUCT',
  };
}

async function patch(item: ChannelItem, path: string, value: unknown) {
  const r = await call(`/${encodeURIComponent(item.sku)}`, {}, 'PATCH', {
    productType: (item as AmazonItem).listingType,
    // "merge" changes only the fields sent, keeping sale schedules, handling time, etc.
    patches: [{ op: 'merge', path, value: [value] }],
  });
  if (r!.data.status !== 'ACCEPTED') {
    throw new Error(`Amazon rejected the change: ${r!.data.issues?.map((i: any) => i.message).join('; ') || r!.data.status}`);
  }
}

async function getItem(sku: string) {
  const r = await call(`/${encodeURIComponent(sku)}`, { includedData: INCLUDED }, 'GET', undefined, true);
  return r ? toItem(r.data) : null;
}

export const amazonApi: ChannelApi = {
  getItem,
  async findBySku(sku) {
    const item = await getItem(sku);
    return item ? [item] : [];
  },
  async list(cursor) {
    const r = await call('', { includedData: INCLUDED, pageSize: '20', ...(cursor ? { pageToken: cursor } : {}) });
    return { items: (r!.data.items || []).map(toItem), nextCursor: r!.data.pagination?.nextToken || null };
  },
  async updatePrice(item, price) {
    const { marketplaceId, currency } = amazonConfig();
    await patch(item, '/attributes/purchasable_offer', {
      marketplace_id: marketplaceId,
      currency,
      audience: 'ALL',
      our_price: [{ schedule: [{ value_with_tax: price }] }],
    });
  },
  async setAvailable(item, quantity) {
    await patch(item, '/attributes/fulfillment_availability', { fulfillment_channel_code: 'DEFAULT', quantity });
  },
};

/** Minimal Shopify Admin GraphQL client for QuickSync. Server-side only. */
import crypto from 'crypto';

const API_VERSION = () => process.env.SHOPIFY_API_VERSION || '2026-10';

export interface ShopifyVariant {
  id: string;
  sku: string;
  price: number;
  compareAtPrice: number | null;
  productId: string;
  title: string;
  description: string;
  status: string;
  vendor: string;
  productType: string;
  imageUrl: string | null;
  inventoryItemId: string;
  /** null when the item is not stocked at the sync location */
  available: number | null;
}

export interface NewShopifyProduct {
  handle: string;
  title: string;
  description: string;
  vendor: string;
  productType: string;
  sku: string;
  price: number;
  compareAtPrice: number | null;
  quantity: number;
  imageUrls: string[];
}

export interface ShopifyApi {
  findBySku(sku: string): Promise<ShopifyVariant[]>;
  getVariant(id: string): Promise<ShopifyVariant | null>;
  listVariants(cursor?: string): Promise<{ items: ShopifyVariant[]; nextCursor: string | null }>;
  createProduct(p: NewShopifyProduct): Promise<{ variantId: string }>;
  updatePrice(v: ShopifyVariant, price: number, compareAtPrice: number | null): Promise<void>;
  setAvailable(v: ShopifyVariant, quantity: number, expected: number): Promise<void>;
}

export function shopifyConfig() {
  const domain = (process.env.SHOPIFY_STORE_DOMAIN || '').trim().toLowerCase();
  const token = (process.env.SHOPIFY_ACCESS_TOKEN || '').trim();
  const clientId = (process.env.SHOPIFY_CLIENT_ID || '').trim();
  const clientSecret = (process.env.SHOPIFY_CLIENT_SECRET || '').trim();
  const configured =
    /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domain) && Boolean(token || (clientId && clientSecret));
  return { domain, token, clientId, clientSecret, configured };
}

let cachedToken: { key: string; value: string; expiresAt: number } | null = null;

async function accessToken(): Promise<string> {
  const c = shopifyConfig();
  if (c.token) return c.token;
  const key = `${c.domain}:${c.clientId}`;
  if (cachedToken?.key === key && cachedToken.expiresAt > Date.now()) return cachedToken.value;
  const res = await fetch(`https://${c.domain}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: c.clientId,
      client_secret: c.clientSecret,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Shopify authentication failed (HTTP ${res.status})`);
  const data: any = await res.json();
  cachedToken = {
    key,
    value: data.access_token,
    expiresAt: Date.now() + Math.max(0, Number(data.expires_in || 3600) - 300) * 1000,
  };
  return cachedToken.value;
}

async function gql(query: string, variables: Record<string, unknown> = {}): Promise<any> {
  const { domain, configured } = shopifyConfig();
  if (!configured) throw new Error('Shopify is not configured');
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`https://${domain}/admin/api/${API_VERSION()}/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': await accessToken() },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(15_000),
    });
    const body: any = await res.json().catch(() => ({}));
    const throttled =
      res.status === 429 || body.errors?.some?.((e: any) => e.extensions?.code === 'THROTTLED');
    if (throttled && attempt < 3) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      continue;
    }
    if (!res.ok || body.errors) {
      const message = body.errors?.[0]?.message || `HTTP ${res.status}`;
      throw new Error(`Shopify API error: ${message}`);
    }
    return body.data;
  }
}

function assertNoUserErrors(errors: Array<{ message: string }> | undefined) {
  if (errors?.length) throw new Error(`Shopify rejected the change: ${errors.map((e) => e.message).join('; ')}`);
}

let cachedLocation: { domain: string; id: string } | null = null;

async function locationId(): Promise<string> {
  const configured = (process.env.SHOPIFY_LOCATION_ID || '').trim();
  if (configured) {
    return configured.startsWith('gid://') ? configured : `gid://shopify/Location/${configured}`;
  }
  const { domain } = shopifyConfig();
  if (cachedLocation?.domain === domain) return cachedLocation.id;
  const data = await gql(`{ locations(first: 2) { nodes { id } } }`);
  if (data.locations.nodes.length !== 1) {
    throw new Error('Set SHOPIFY_LOCATION_ID: the store does not have exactly one location');
  }
  cachedLocation = { domain, id: data.locations.nodes[0].id };
  return cachedLocation.id;
}

const VARIANT_FIELDS = `
  id sku price compareAtPrice
  product { id title description status vendor productType featuredMedia { preview { image { url } } } }
  inventoryItem { id inventoryLevel(locationId: $locationId) { quantities(names: ["available"]) { quantity } } }
`;

function toVariant(n: any): ShopifyVariant {
  return {
    id: n.id,
    sku: (n.sku || '').trim(),
    price: Number(n.price),
    compareAtPrice: n.compareAtPrice == null ? null : Number(n.compareAtPrice),
    productId: n.product.id,
    title: n.product.title,
    description: n.product.description || '',
    status: n.product.status,
    vendor: n.product.vendor || '',
    productType: n.product.productType || '',
    imageUrl: n.product.featuredMedia?.preview?.image?.url || null,
    inventoryItemId: n.inventoryItem.id,
    available: n.inventoryItem.inventoryLevel?.quantities?.[0]?.quantity ?? null,
  };
}

export const shopifyApi: ShopifyApi = {
  async findBySku(sku) {
    const escaped = sku.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const data = await gql(
      `query($q: String!, $locationId: ID!) { productVariants(first: 10, query: $q) { nodes { ${VARIANT_FIELDS} } } }`,
      { q: `sku:"${escaped}"`, locationId: await locationId() }
    );
    return data.productVariants.nodes.map(toVariant).filter((v: ShopifyVariant) => v.sku === sku);
  },

  async getVariant(id) {
    const data = await gql(
      `query($id: ID!, $locationId: ID!) { productVariant(id: $id) { ${VARIANT_FIELDS} } }`,
      { id, locationId: await locationId() }
    );
    return data.productVariant ? toVariant(data.productVariant) : null;
  },

  async listVariants(cursor) {
    const data = await gql(
      `query($after: String, $locationId: ID!) { productVariants(first: 20, after: $after) {
         nodes { ${VARIANT_FIELDS} } pageInfo { hasNextPage endCursor } } }`,
      { after: cursor || null, locationId: await locationId() }
    );
    const { nodes, pageInfo } = data.productVariants;
    return { items: nodes.map(toVariant), nextCursor: pageInfo.hasNextPage ? pageInfo.endCursor : null };
  },

  async createProduct(p) {
    const data = await gql(
      `mutation($input: ProductSetInput!, $identifier: ProductSetIdentifiers) {
         productSet(synchronous: true, input: $input, identifier: $identifier) {
           product { variants(first: 1) { nodes { id } } } userErrors { message } } }`,
      {
        identifier: { handle: p.handle },
        input: {
          handle: p.handle,
          title: p.title,
          descriptionHtml: p.description.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
          vendor: p.vendor,
          productType: p.productType,
          status: 'DRAFT', // reviewed and published by a human in Shopify admin
          files: p.imageUrls.map((originalSource) => ({ originalSource, contentType: 'IMAGE' })),
          productOptions: [{ name: 'Title', values: [{ name: 'Default Title' }] }],
          variants: [
            {
              optionValues: [{ optionName: 'Title', name: 'Default Title' }],
              price: p.price,
              compareAtPrice: p.compareAtPrice,
              inventoryItem: { sku: p.sku, tracked: true },
              inventoryQuantities: [{ locationId: await locationId(), name: 'available', quantity: p.quantity }],
            },
          ],
        },
      }
    );
    assertNoUserErrors(data.productSet.userErrors);
    return { variantId: data.productSet.product.variants.nodes[0].id };
  },

  async updatePrice(v, price, compareAtPrice) {
    const data = await gql(
      `mutation($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
         productVariantsBulkUpdate(productId: $productId, variants: $variants) { userErrors { message } } }`,
      { productId: v.productId, variants: [{ id: v.id, price, compareAtPrice }] }
    );
    assertNoUserErrors(data.productVariantsBulkUpdate.userErrors);
  },

  async setAvailable(v, quantity, expected) {
    const data = await gql(
      `mutation($input: InventorySetQuantitiesInput!, $key: String!) {
         inventorySetQuantities(input: $input) @idempotent(key: $key) { userErrors { message } } }`,
      {
        key: crypto.randomUUID(),
        input: {
          name: 'available',
          reason: 'correction',
          quantities: [
            {
              inventoryItemId: v.inventoryItemId,
              locationId: await locationId(),
              quantity,
              changeFromQuantity: expected, // compare-and-swap: fails if Shopify changed meanwhile
            },
          ],
        },
      }
    );
    assertNoUserErrors(data.inventorySetQuantities.userErrors);
  },
};

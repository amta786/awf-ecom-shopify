/** WooCommerce REST API v3. Item id is "<productId>" or "<parentId>:<variationId>". */
import type { ChannelApi, ChannelItem } from './channel';
import { requestJson, env } from './http';

export function wooConfig() {
  const url = env('WOOCOMMERCE_URL').replace(/\/+$/, '');
  const key = env('WOOCOMMERCE_CONSUMER_KEY');
  const secret = env('WOOCOMMERCE_CONSUMER_SECRET');
  return { url, key, secret, configured: /^https:\/\//.test(url) && Boolean(key && secret), account: url };
}

async function woo(path: string, method = 'GET', body?: unknown, allow404 = false) {
  const c = wooConfig();
  return requestJson('WooCommerce', `${c.url}/wp-json/wc/v3${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${c.key}:${c.secret}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  }, allow404);
}

const path = (id: string) => {
  const [product, variation] = id.split(':').map(encodeURIComponent);
  return variation ? `/products/${product}/variations/${variation}` : `/products/${product}`;
};

function toItem(p: any): ChannelItem {
  const regular = Number(p.regular_price || p.price || 0);
  const sale = p.sale_price ? Number(p.sale_price) : null;
  return {
    id: p.type === 'variation' && p.parent_id ? `${p.parent_id}:${p.id}` : String(p.id),
    sku: String(p.sku || '').trim(),
    price: sale ?? regular,
    compareAtPrice: sale === null ? null : regular,
    title: p.name || '',
    description: String(p.description || '').replace(/<[^>]+>/g, '').trim(),
    status: p.status === 'publish' && p.type !== 'variable' ? 'ACTIVE' : 'INACTIVE',
    vendor: '',
    productType: p.categories?.[0]?.name || '',
    imageUrl: p.images?.[0]?.src || p.image?.src || null,
    available: p.manage_stock === true ? Number(p.stock_quantity ?? 0) : null,
  };
}

export const wooApi: ChannelApi = {
  async findBySku(sku) {
    const r = await woo(`/products?sku=${encodeURIComponent(sku)}`);
    return r!.data.map(toItem).filter((i: ChannelItem) => i.sku === sku);
  },
  async getItem(id) {
    const r = await woo(path(id), 'GET', undefined, true);
    if (!r) return null;
    const item = toItem(r.data);
    return { ...item, id };
  },
  async list(cursor) {
    const page = Math.max(1, Number(cursor) || 1);
    const r = await woo(`/products?per_page=20&page=${page}&orderby=id&order=asc`);
    const pages = Number(r!.headers.get('x-wp-totalpages') || 1);
    return { items: r!.data.map(toItem), nextCursor: page < pages ? String(page + 1) : null };
  },
  async createProduct(p) {
    const r = await woo('/products', 'POST', {
      name: p.title,
      type: 'simple',
      status: 'draft',
      sku: p.sku,
      description: p.description.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
      regular_price: String(p.compareAtPrice ?? p.price),
      sale_price: p.compareAtPrice === null ? '' : String(p.price),
      manage_stock: true,
      stock_quantity: p.quantity,
      images: p.imageUrls.map((src) => ({ src })),
    });
    return { id: String(r!.data.id) };
  },
  async updatePrice(item, price, compareAtPrice) {
    await woo(path(item.id), 'PUT', {
      regular_price: String(compareAtPrice ?? price),
      sale_price: compareAtPrice === null ? '' : String(price),
    });
  },
  async setAvailable(item, quantity) {
    // No compare-and-swap in WooCommerce: the caller reads just before writing.
    await woo(path(item.id), 'PUT', { stock_quantity: quantity });
  },
};

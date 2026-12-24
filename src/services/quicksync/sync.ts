/**
 * Sync rules:
 *  - AMTA is the master for price and stock.
 *  - A channel's stock is overwritten only if it still equals the quantity QuickSync last saw.
 *    Otherwise (a sale or manual edit on the channel) a conflict is recorded for an admin.
 *  - Import only creates products whose SKU does not exist in AMTA; it never overwrites.
 */
import type { Product } from '../../types';
import type { ChannelApi, ChannelItem, ChannelRules } from './channel';

export interface Mapping { externalId: string; lastQuantity: number | null; updatedAt?: Date }

export interface SyncStore {
  getMapping(productId: string): Promise<Mapping | null>;
  saveMapping(productId: string, externalId: string, lastQuantity: number | null): Promise<void>;
  openConflict(productId: string, sku: string, internal: number, external: number): Promise<void>;
  closeConflict(productId: string): Promise<void>;
}

export interface SyncResult {
  processed: number;
  failed: number;
  changes: string[];
  errors: string[];
}

export const emptyResult = (): SyncResult => ({ processed: 0, failed: 0, changes: [], errors: [] });

const money = (n: number) => Math.round(n * 100) / 100;

export function sellingPrice(p: Pick<Product, 'price' | 'discount'>) {
  const discount = Math.max(0, Math.min(100, Number(p.discount) || 0));
  return {
    price: money(p.price * (1 - discount / 100)),
    compareAtPrice: discount > 0 ? money(p.price) : null,
  };
}

const skuCounts = (products: Product[]) => {
  const counts = new Map<string, number>();
  for (const p of products) {
    const sku = (p.sku || '').trim();
    if (sku) counts.set(sku, (counts.get(sku) || 0) + 1);
  }
  return counts;
};

export async function pushProducts(
  batch: Product[],
  allProducts: Product[],
  api: ChannelApi,
  rules: ChannelRules,
  store: SyncStore,
  dryRun: boolean
): Promise<SyncResult> {
  const result = emptyResult();
  const counts = skuCounts(allProducts);

  for (const p of batch) {
    const sku = (p.sku || '').trim();
    try {
      if (!sku) throw new Error('product has no SKU');
      if ((counts.get(sku) || 0) > 1) throw new Error(`SKU ${sku} is used by more than one AMTA product`);

      const own = sellingPrice(p);
      const rate = rules.priceRate;
      const price = rate === null ? null : rules.roundPrice(own.price * rate);
      const compareAtPrice =
        rules.compareAt && rate !== null && own.compareAtPrice !== null ? rules.roundPrice(own.compareAtPrice * rate) : null;
      const quantity = Math.max(0, Math.round(Number(p.stock) || 0));
      const mapping = await store.getMapping(p.id);

      let variant: ChannelItem | null = mapping ? await api.getItem(mapping.externalId) : null;
      if (!variant) {
        const matches = await api.findBySku(sku);
        if (matches.length > 1) throw new Error(`SKU ${sku} matches several listings`);
        variant = matches[0] || null;
      }

      if (!variant) {
        if (!api.createProduct) {
          result.changes.push(`${sku}: skipped, not listed yet (create it in the seller portal)`);
          continue;
        }
        if (price === null) throw new Error('price rate is not configured');
        result.changes.push(`${sku}: create draft product (price ${price}, stock ${quantity})`);
        if (!dryRun) {
          const created = await api.createProduct({
            handle: `amta-${p.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            title: p.name,
            description: p.description || '',
            vendor: p.brand || '',
            productType: p.category || '',
            sku,
            price,
            compareAtPrice,
            quantity,
            imageUrls: (p.images || []).filter((u) => u.startsWith('https://')).slice(0, 5),
          });
          await store.saveMapping(p.id, created.id, quantity);
        }
        result.processed++;
        continue;
      }

      if (price === null) {
        result.changes.push(`${sku}: price not sent (no price rate configured)`);
      } else if (money(variant.price) !== price || (rules.compareAt && variant.compareAtPrice !== compareAtPrice)) {
        result.changes.push(`${sku}: price ${variant.price} -> ${price}`);
        if (!dryRun) await api.updatePrice(variant, price, compareAtPrice);
      }

      if (variant.available === null) {
        throw new Error(`SKU ${sku}: stock is not managed by you at the sync location, so it was not changed`);
      }
      const baseline = mapping?.externalId === variant.id ? mapping.lastQuantity : null;

      if (variant.available === quantity) {
        if (!dryRun) {
          await store.saveMapping(p.id, variant.id, quantity);
          await store.closeConflict(p.id); // both sides agree again
        }
      } else if (baseline !== null && variant.available === baseline) {
        result.changes.push(`${sku}: stock ${variant.available} -> ${quantity}`);
        if (!dryRun) {
          await api.setAvailable(variant, quantity, variant.available);
          await store.saveMapping(p.id, variant.id, quantity);
        }
      } else if (rules.delayedWrites && mapping?.updatedAt && Date.now() - mapping.updatedAt.getTime() < 30 * 60_000) {
        // Could be our own write still processing. Do nothing now; a real difference shows up later.
        result.changes.push(`${sku}: stock not checked, recently synced (retry after 30 minutes)`);
      } else {
        result.changes.push(`${sku}: CONFLICT stock AMTA ${quantity} vs channel ${variant.available}`);
        if (!dryRun) {
          await store.saveMapping(p.id, variant.id, baseline);
          await store.openConflict(p.id, sku, quantity, variant.available);
        }
      }
      result.processed++;
    } catch (err: any) {
      result.failed++;
      result.errors.push(`${p.name}: ${err?.message || err}`);
    }
  }
  return result;
}

export async function importProducts(
  items: ChannelItem[],
  channel: { label: string; priceRate: number | null },
  allProducts: Product[],
  create: (product: Omit<Product, 'id' | 'createdAt'>) => Promise<Product>,
  store: SyncStore,
  dryRun: boolean
): Promise<SyncResult> {
  const result = emptyResult();
  const known = new Set(skuCounts(allProducts).keys());

  const { label, priceRate } = channel;
  if (priceRate === null) throw new Error(`Set the ${label} price rate before importing, so prices convert correctly`);

  for (const v of items) {
    if (!v.sku || known.has(v.sku) || v.status !== 'ACTIVE') continue;
    known.add(v.sku);
    try {
      const stock = Math.max(0, v.available ?? 0);
      const price = money(v.price / priceRate);
      result.changes.push(`${v.sku}: import "${v.title}" from ${label} (price ${price}, stock ${stock})`);
      if (!dryRun) {
        const created = await create({
          name: v.title,
          description: v.description || `Imported from ${label}.`,
          images: v.imageUrl ? [v.imageUrl] : [],
          price,
          discount: 0,
          category: v.productType || 'Imported',
          brand: v.vendor || 'Unbranded',
          sku: v.sku,
          stock,
          rating: 0,
          reviewsCount: 0,
          tags: [label.toLowerCase()],
          specifications: {},
          variants: [],
          shippingInfo: { weight: 0, dimensions: '', estimatedDays: '', returnPolicy: '', cost: 0 },
          sellerId: 'user_seller',
        });
        await store.saveMapping(created.id, v.id, stock);
      }
      result.processed++;
    } catch (err: any) {
      result.failed++;
      result.errors.push(`${v.sku}: ${err?.message || err}`);
    }
  }
  return result;
}

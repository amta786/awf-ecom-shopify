import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pushProducts, importProducts, sellingPrice, Mapping, SyncStore } from './sync';
import type { ChannelApi, ChannelItem, ChannelRules } from './channel';
import { priceRate } from './registry';
import type { Product } from '../../types';

const rules: ChannelRules = { priceRate: 1, roundPrice: (n) => Math.round(n * 100) / 100, compareAt: true, delayedWrites: false };

const product = (over: Partial<Product> = {}) =>
  ({ id: 'p1', name: 'Mug', sku: 'MUG-1', price: 20, discount: 0, stock: 10, images: [], ...over }) as Product;

const variant = (over: Partial<ChannelItem> = {}) =>
  ({ id: 'v1', sku: 'MUG-1', price: 20, compareAtPrice: null, available: 10, status: 'ACTIVE', title: 'Mug', ...over }) as ChannelItem;

function harness(existing: ChannelItem | null, mapping: Mapping | null = null) {
  const calls: string[] = [];
  const api: ChannelApi = {
    findBySku: async () => (existing ? [existing] : []),
    getItem: async () => existing,
    list: async () => ({ items: [], nextCursor: null }),
    createProduct: async () => { calls.push('create'); return { id: 'v1' }; },
    updatePrice: async () => { calls.push('price'); },
    setAvailable: async (_v, q, expected) => { calls.push(`stock:${expected}->${q}`); },
  };
  const store: SyncStore = {
    getMapping: async () => mapping,
    saveMapping: async (_p, _e, q) => { calls.push(`map:${q}`); },
    closeConflict: async () => {},
    openConflict: async (_p, _s, i, e) => { calls.push(`conflict:${i}/${e}`); },
  };
  return { api, store, calls };
}

const push = (h: ReturnType<typeof harness>, p = product(), dryRun = false) =>
  pushProducts([p], [p], h.api, rules, h.store, dryRun);

test('discount becomes selling price plus compare-at price', () => {
  assert.deepEqual(sellingPrice({ price: 100, discount: 15 }), { price: 85, compareAtPrice: 100 });
});

test('creates a missing product', async () => {
  const h = harness(null);
  await push(h);
  assert.deepEqual(h.calls, ['create', 'map:10']);
});

test('updates stock when Shopify is unchanged since last sync', async () => {
  const h = harness(variant({ available: 10 }), { externalId: 'v1', lastQuantity: 10 });
  await push(h, product({ stock: 7 }));
  assert.deepEqual(h.calls, ['stock:10->7', 'map:7']);
});

test('does not restore units sold on Shopify', async () => {
  const h = harness(variant({ available: 8 }), { externalId: 'v1', lastQuantity: 10 });
  await push(h);
  assert.deepEqual(h.calls, ['map:10', 'conflict:10/8']);
});

test('first link with different stock is a conflict', async () => {
  const h = harness(variant({ available: 3 }));
  await push(h);
  assert.deepEqual(h.calls, ['map:null', 'conflict:10/3']);
});

test('dry run writes nothing', async () => {
  const h = harness(null);
  const r = await push(h, product(), true);
  assert.equal(r.changes.length, 1);
  assert.deepEqual(h.calls, []);
});

test('duplicate AMTA SKUs are refused', async () => {
  const h = harness(null);
  const all = [product(), product({ id: 'p2' })];
  const r = await pushProducts(all, all, h.api, rules, h.store, false);
  assert.equal(r.failed, 2);
  assert.deepEqual(h.calls, []);
});

test('import creates only unknown SKUs', async () => {
  const h = harness(null);
  const created: string[] = [];
  await importProducts(
    [variant(), variant({ id: 'v2', sku: 'NEW-1' })],
    { label: 'Shopify', priceRate: 1 },
    [product()],
    async (d) => { created.push(d.sku); return { ...d, id: 'p9' } as Product; },
    h.store,
    false
  );
  assert.deepEqual(created, ['NEW-1']);
});

test('marketplace without a price rate never sends prices', async () => {
  const h = harness(variant({ price: 999 }), { externalId: 'v1', lastQuantity: 10 });
  await pushProducts([product()], [product()], h.api, { ...rules, priceRate: null }, h.store, false);
  assert.ok(!h.calls.includes('price'));
});

test('price rate converts currency', async () => {
  const h = harness(variant({ price: 20 }), { externalId: 'v1', lastQuantity: 10 });
  const r = await pushProducts([product()], [product()], h.api, { ...rules, priceRate: 80 }, h.store, false);
  assert.ok(r.changes.includes('MUG-1: price 20 -> 1600'));
});

test('unlisted SKU is skipped where listings cannot be created', async () => {
  const h = harness(null);
  delete h.api.createProduct;
  const r = await push(h);
  assert.equal(r.failed, 0);
  assert.deepEqual(h.calls, []);
});

test('delayed channel does not raise a conflict right after a write', async () => {
  const h = harness(variant({ available: 10 }), { externalId: 'v1', lastQuantity: 7, updatedAt: new Date() });
  await pushProducts([product({ stock: 7 })], [product()], h.api, { ...rules, delayedWrites: true }, h.store, false);
  assert.deepEqual(h.calls, []);
});

test('a bad price rate disables prices', () => {
  process.env.TEST_RATE = 'abc';
  assert.equal(priceRate('TEST_RATE', 1), null);
});

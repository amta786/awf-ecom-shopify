/** Mounted at /api/quicksync behind the app's admin-role guard. */
import crypto from 'crypto';
import express from 'express';
import { poolProxy, getActiveDatabaseInfo } from '../../db/index';
import { DatasheetService } from '../datasheet.service';
import type { Product } from '../../types';
import { QUICKSYNC_SCHEMA } from './schema';
import type { Platform } from './channel';
import { channels } from './registry';
import { pushProducts, importProducts, emptyResult, SyncResult, SyncStore } from './sync';

const BATCH = 5; // small enough to finish inside the 30s serverless limit

const query = (sql: string, params: unknown[] = []) => (poolProxy as any).query(sql, params);

let schemaReady: Promise<unknown> | null = null;
function ensureSchema() {
  schemaReady ??= query(QUICKSYNC_SCHEMA).catch((err: unknown) => {
    schemaReady = null;
    throw err;
  });
  return schemaReady;
}

async function connectionId(platform: Platform): Promise<string> {
  const { account } = channels[platform].config();
  const id = `${platform}:${account}`;
  await query(
    `INSERT INTO qs_connections(id, platform, display_name) VALUES($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
    [id, platform, account]
  );
  return id;
}

const isPlatform = (v: string): v is Platform => Object.prototype.hasOwnProperty.call(channels, v);

function makeStore(connection: string): SyncStore {
  return {
    async getMapping(productId) {
      const r = await query(
        'SELECT external_id, last_quantity, updated_at FROM qs_entity_mappings WHERE connection_id=$1 AND internal_id=$2',
        [connection, productId]
      );
      return r.rows[0] ? { externalId: r.rows[0].external_id, lastQuantity: r.rows[0].last_quantity, updatedAt: new Date(r.rows[0].updated_at) } : null;
    },
    async saveMapping(productId, externalId, lastQuantity) {
      await query(
        `INSERT INTO qs_entity_mappings(connection_id, internal_id, external_id, last_quantity)
         VALUES($1,$2,$3,$4)
         ON CONFLICT (connection_id, internal_id)
         DO UPDATE SET external_id=$3, last_quantity=$4, updated_at=now()`,
        [connection, productId, externalId, lastQuantity]
      );
    },
    async closeConflict(productId) {
      await query(
        `UPDATE qs_sync_conflicts SET status='resolved', resolution='values_matched', resolved_at=now()
         WHERE connection_id=$1 AND internal_id=$2 AND status='open'`,
        [connection, productId]
      );
    },
    async openConflict(productId, sku, internal, external) {
      await query(
        `INSERT INTO qs_sync_conflicts(id, connection_id, internal_id, sku, internal_value, external_value)
         VALUES($1,$2,$3,$4,$5,$6)
         ON CONFLICT (connection_id, internal_id) WHERE status = 'open'
         DO UPDATE SET internal_value=$5, external_value=$6`,
        [crypto.randomUUID(), connection, productId, sku, internal, external]
      );
    },
  };
}

async function loadProducts(): Promise<Product[]> {
  await DatasheetService.syncProductsFromPostgreSQLIfNeeded(0, true);
  const { items } = DatasheetService.listRecords('products', undefined, undefined, 1, Number.MAX_SAFE_INTEGER);
  return [...(items as Product[])].sort((a, b) => a.id.localeCompare(b.id));
}

function assertWritten() {
  const status = DatasheetService.getLastWriteStatus();
  if (!status.synced && getActiveDatabaseInfo().isPrimaryConfigured) {
    throw new Error(status.error || 'Database write failed');
  }
}

export function createQuickSyncRouter(onCatalogChange: (action: 'created' | 'stock-updated', id: string) => void) {
  const router = express.Router();

  router.get('/status', (_req, res) => {
    res.json(
      Object.entries(channels).map(([platform, c]) => ({
        platform,
        label: c.label,
        configured: c.config().configured,
        canCreate: Boolean(c.api.createProduct),
        pricesEnabled: c.rules().priceRate !== null,
      }))
    );
  });

  router.use(async (_req, res, next) => {
    // Sync state must be durable; refuse to run without PostgreSQL.
    try {
      await ensureSchema();
      next();
    } catch (err: any) {
      console.error('[QuickSync] schema error:', err?.message || err);
      res.status(503).json({ message: 'QuickSync needs a working PostgreSQL connection.' });
    }
  });

  router.get('/jobs', async (_req, res) => {
    const r = await query('SELECT * FROM qs_sync_jobs ORDER BY created_at DESC LIMIT 20').catch(() => null);
    r ? res.json(r.rows) : res.status(503).json({ message: 'Could not load sync history' });
  });

  /** Runs one batch. The client repeats with `next` until it is null. */
  router.post('/:platform/sync', async (req: any, res) => {
    const platform = req.params.platform;
    if (!isPlatform(platform)) return res.status(404).json({ message: 'Unknown platform' });
    const channel = channels[platform];
    const { direction, cursor, dryRun = true } = req.body || {};
    if (direction !== 'push' && direction !== 'import') {
      return res.status(400).json({ message: 'direction must be "push" or "import"' });
    }
    if (!channel.config().configured) {
      return res.status(409).json({ message: `${channel.label} credentials are not configured on the server.` });
    }
    try {
      const store = makeStore(await connectionId(platform));
      const products = await loadProducts();
      let result: SyncResult = emptyResult();
      let next: string | null = null;

      if (direction === 'push') {
        const offset = Math.max(0, Number(cursor) || 0);
        result = await pushProducts(products.slice(offset, offset + BATCH), products, channel.api, channel.rules(), store, dryRun !== false);
        if (offset + BATCH < products.length) next = String(offset + BATCH);
      } else {
        const page = await channel.api.list(typeof cursor === 'string' ? cursor : undefined);
        result = await importProducts(
          page.items,
          { label: channel.label, priceRate: channel.rules().priceRate },
          products,
          async (data) => {
            const created = (await DatasheetService.createRecordAsync('products', data)) as Product;
            assertWritten();
            onCatalogChange('created', created.id);
            return created;
          },
          store,
          dryRun !== false
        );
        next = page.nextCursor;
      }

      if (dryRun === false) {
        await query(
          `INSERT INTO qs_sync_jobs(id, platform, direction, status, processed_items, failed_items, error_summary, requested_by)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            crypto.randomUUID(),
            platform,
            direction,
            result.failed ? (result.processed ? 'partial' : 'failed') : 'succeeded',
            result.processed,
            result.failed,
            result.errors.join('\n').slice(0, 2000) || null,
            req.authUser?.sub || null,
          ]
        );
      }
      res.json({ ...result, next });
    } catch (err: any) {
      console.error('[QuickSync] sync failed:', err?.message || err);
      res.status(502).json({ message: err?.message || 'Sync failed' });
    }
  });

  router.get('/conflicts', async (_req, res) => {
    const r = await query(
      `SELECT * FROM qs_sync_conflicts WHERE status='open' ORDER BY created_at DESC LIMIT 100`
    ).catch(() => null);
    r ? res.json(r.rows) : res.status(503).json({ message: 'Could not load conflicts' });
  });

  router.post('/conflicts/:id/resolve', async (req: any, res) => {
    const { resolution } = req.body || {};
    if (resolution !== 'keep_internal' && resolution !== 'accept_external') {
      return res.status(400).json({ message: 'Invalid resolution' });
    }
    try {
      const r = await query(`SELECT * FROM qs_sync_conflicts WHERE id=$1 AND status='open'`, [req.params.id]);
      const conflict = r.rows[0];
      if (!conflict) return res.status(404).json({ message: 'Open conflict not found' });

      // Read Shopify again: the number stored with the conflict may be out of date.
      const platform = String(conflict.connection_id).split(':')[0];
      if (!isPlatform(platform)) return res.status(409).json({ message: 'Unknown platform' });
      const mapping = await makeStore(conflict.connection_id).getMapping(conflict.internal_id);
      const live = mapping ? (await channels[platform].api.getItem(mapping.externalId))?.available : null;
      if (live == null) return res.status(409).json({ message: 'Could not read current channel stock' });

      if (resolution === 'accept_external') {
        await DatasheetService.syncProductsFromPostgreSQLIfNeeded(0, true);
        const updated = await DatasheetService.updateRecordAsync('products', conflict.internal_id, {
          stock: Math.max(0, live),
        });
        if (!updated) return res.status(404).json({ message: 'Product no longer exists' });
        assertWritten();
        onCatalogChange('stock-updated', conflict.internal_id);
      }
      // Either way Shopify's value is now "seen". With keep_internal the next push overwrites it.
      await query(
        `UPDATE qs_entity_mappings SET last_quantity=$3, updated_at=now() WHERE connection_id=$1 AND internal_id=$2`,
        [conflict.connection_id, conflict.internal_id, live]
      );
      await query(
        `UPDATE qs_sync_conflicts SET status='resolved', resolution=$2, resolved_by=$3, resolved_at=now() WHERE id=$1`,
        [conflict.id, resolution, req.authUser?.sub || null]
      );
      res.json({ success: true });
    } catch (err: any) {
      console.error('[QuickSync] resolve failed:', err?.message || err);
      res.status(500).json({ message: 'Could not resolve the conflict' });
    }
  });

  return router;
}

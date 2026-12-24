import React, { useCallback, useEffect, useState } from 'react';
import { parseJsonSafe } from '../utils/safeJson';

interface Conflict { id: string; connection_id: string; sku: string; internal_value: number; external_value: number }
interface Job { id: string; platform: string; direction: string; status: string; processed_items: number; failed_items: number; created_at: string }

interface Channel { platform: string; label: string; configured: boolean; canCreate: boolean; pricesEnabled: boolean }

const button = 'px-4 py-2 rounded-lg text-xs font-bold border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 disabled:opacity-50 cursor-pointer';
const card = 'p-5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 space-y-3 text-xs text-neutral-700 dark:text-neutral-300';

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/quicksync${path}`, body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : undefined);
  const data = await parseJsonSafe<any>(res, {});
  if (!res.ok) throw new Error(data?.message || `Request failed (${res.status})`);
  return data as T;
}

export function QuickSyncPanel() {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [platform, setPlatform] = useState('shopify');
  const channel = channels.find((c) => c.platform === platform);
  const label = channel?.label || platform;
  const ready = Boolean(channel?.configured);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [log, setLog] = useState<string[]>([]);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);

  const refresh = useCallback(async () => {
    try {
      setChannels(await api<Channel[]>('/status'));
      setConflicts(await api<Conflict[]>('/conflicts'));
      setJobs(await api<Job[]>('/jobs'));
    } catch (e: any) {
      setMessage(e.message);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const run = async (direction: 'push' | 'import', dryRun: boolean) => {
    if (!dryRun && !window.confirm(direction === 'push'
      ? `Write AMTA prices and stock to ${label}?`
      : `Add new ${label} products to the live AMTA catalog?`)) return;
    setBusy(`${direction}-${dryRun}`);
    setMessage('');
    setLog([]);
    try {
      let cursor: string | null = null;
      let failed = 0;
      do {
        const r: { changes: string[]; errors: string[]; failed: number; next: string | null } =
          await api(`/${platform}/sync`, { direction, dryRun, cursor });
        setLog((prev) => [...prev, ...r.changes, ...r.errors.map((x) => `ERROR ${x}`)]);
        failed += r.failed;
        cursor = r.next;
      } while (cursor);
      setMessage(`${dryRun ? 'Preview' : 'Sync'} finished${failed ? ` with ${failed} error(s)` : ''}.`);
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy('');
      void refresh();
    }
  };

  const resolve = async (id: string, resolution: 'keep_internal' | 'accept_external') => {
    try {
      await api(`/conflicts/${id}/resolve`, { resolution });
      setMessage(resolution === 'keep_internal' ? 'Run the push again to apply AMTA stock.' : 'AMTA stock updated.');
    } catch (e: any) {
      setMessage(e.message);
    }
    void refresh();
  };

  return (
    <div className="space-y-4">
      <div className={card}>
        <h3 className="text-sm font-black text-neutral-900 dark:text-white">QuickSync</h3>
        <div className="flex flex-wrap gap-2">
          {channels.map((c) => (
            <button key={c.platform} type="button" disabled={!!busy} aria-pressed={c.platform === platform}
              className={`${button} ${c.platform === platform ? 'bg-neutral-900 !text-white dark:bg-white dark:!text-neutral-950' : ''}`}
              onClick={() => { setPlatform(c.platform); setLog([]); setMessage(''); }}>
              {c.label}{c.configured ? '' : ' (not set up)'}
            </button>
          ))}
        </div>
        {!ready && <p>Set this platform's variables on the server (see docs/QUICKSYNC.md).</p>}
        {ready && !channel?.pricesEnabled && <p>Prices are off: set the {label} price rate. Only stock is pushed.</p>}
        {(['push', 'import'] as const).map((d) => (
          <div key={d} className="flex flex-wrap items-center gap-2">
            <span className="w-40 font-bold">{d === 'push' ? `AMTA → ${label}` : `${label} → AMTA`}</span>
            <button type="button" className={button} disabled={!ready || !!busy} onClick={() => void run(d, true)}>Preview</button>
            <button type="button" className={button} disabled={!ready || !!busy} onClick={() => void run(d, false)}>
              {busy === `${d}-false` ? 'Syncing…' : d === 'import' ? 'Import new products' : channel?.canCreate ? 'Push products, price, stock' : 'Push price, stock'}
            </button>
          </div>
        ))}
        {message && <p className="font-bold">{message}</p>}
        {log.length > 0 && <pre className="max-h-64 overflow-auto whitespace-pre-wrap font-mono">{log.join('\n')}</pre>}
      </div>

      {conflicts.length > 0 && (
        <div className={card}>
          <h3 className="text-sm font-black">Stock conflicts</h3>
          {conflicts.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-2">
              <span>{c.connection_id.split(':')[0]} {c.sku}: AMTA {c.internal_value}, channel {c.external_value}</span>
              <button type="button" className={button} onClick={() => void resolve(c.id, 'keep_internal')}>Keep AMTA</button>
              <button type="button" className={button} onClick={() => void resolve(c.id, 'accept_external')}>Use channel stock</button>
            </div>
          ))}
        </div>
      )}

      {jobs.length > 0 && (
        <div className={card}>
          <h3 className="text-sm font-black">Recent batches</h3>
          {jobs.map((j) => (
            <p key={j.id}>{new Date(j.created_at).toLocaleString()}: {j.platform}, {j.direction}, {j.status}, {j.processed_items} ok / {j.failed_items} failed</p>
          ))}
        </div>
      )}
    </div>
  );
}

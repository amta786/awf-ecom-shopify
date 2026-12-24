/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Mail,
  Video,
  Download,
  Trash2,
  Clock,
  CheckCircle2,
  Copy,
  ExternalLink,
  Play,
  Loader2,
  Send,
  AlertCircle
} from 'lucide-react';
import { parseJsonOrNull } from '../utils/safeJson';

export interface CallRecordingEmailLog {
  id: string;
  recipientType: 'seller' | 'customer' | 'both';
  recipientEmail: string;
  deliveryMode: 'smtp' | 'resend' | 'preview_outbox';
  sentAt: string;
  message: string;
}

export interface VideoCallRecording {
  id: string;
  callId: string;
  roomName: string;
  productId: string;
  productName: string;
  sellerId: string;
  sellerName: string;
  sellerEmail?: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  recordedByUserId: string;
  recordedByRole: 'seller' | 'customer';
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  durationSec: number;
  retentionHours: number;
  createdAt: string;
  expiresAt: string;
  remainingMs: number;
  videoUrl: string;
  downloadUrl: string;
  shareUrl: string;
  emailLogs: CallRecordingEmailLog[];
}

interface CallRecordingsPanelProps {
  recordings: VideoCallRecording[];
  actorId: string;
  defaultRole?: 'seller' | 'customer';
  defaultEmail?: string;
  dark?: boolean;
  onRecordingUpdated?: (updated: VideoCallRecording) => void;
  onRecordingDeleted?: (deletedId: string) => void;
}

const formatDuration = (sec: number) => {
  const s = Math.max(0, Math.round(sec || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
};

const formatBytes = (bytes: number) => {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const formatRemainingTime = (expiresAt: string) => {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const totalMins = Math.ceil(diffMs / 60000);
  if (totalMins < 60) return `${totalMins}m left`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs}h ${mins}m left` : `${hrs}h left`;
};

export const CallRecordingsPanel: React.FC<CallRecordingsPanelProps> = ({
  recordings,
  actorId,
  defaultRole = 'customer',
  defaultEmail = '',
  dark = false,
  onRecordingUpdated,
  onRecordingDeleted
}) => {
  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(
    recordings.length === 1 ? recordings[0]?.id || null : null
  );
  const [emailingId, setEmailingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [targetTypeMap, setTargetTypeMap] = useState<Record<string, 'customer' | 'seller' | 'both'>>({});
  const [customerEmailMap, setCustomerEmailMap] = useState<Record<string, string>>({});
  const [sellerEmailMap, setSellerEmailMap] = useState<Record<string, string>>({});
  const [emailResultMap, setEmailResultMap] = useState<
    Record<string, { ok: boolean; message: string; mailtoUrl?: string; watchUrl?: string }>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!recordings || recordings.length === 0) {
    return (
      <div
        className={`text-center py-6 px-4 rounded-2xl border ${
          dark
            ? 'bg-neutral-950 border-neutral-800 text-neutral-400'
            : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-500'
        }`}
      >
        <Video className="w-7 h-7 mx-auto mb-2 opacity-50" />
        <p className="text-xs font-bold">No temporary call recordings yet</p>
        <p className="text-[11px] opacity-80 mt-1">
          Start recording during a 1-on-1 video call to save a temporary copy and email it to the seller or customer.
        </p>
      </div>
    );
  }

  const getTargetType = (rec: VideoCallRecording): 'customer' | 'seller' | 'both' => {
    if (targetTypeMap[rec.id]) return targetTypeMap[rec.id];
    return defaultRole === 'seller' ? 'customer' : 'seller';
  };

  const getCustomerEmailValue = (rec: VideoCallRecording) => {
    if (customerEmailMap[rec.id] !== undefined) return customerEmailMap[rec.id];
    return rec.customerEmail || (defaultRole === 'customer' ? defaultEmail : '') || '';
  };

  const getSellerEmailValue = (rec: VideoCallRecording) => {
    if (sellerEmailMap[rec.id] !== undefined) return sellerEmailMap[rec.id];
    return rec.sellerEmail || (defaultRole === 'seller' ? defaultEmail : '') || '';
  };

  const handleSendEmail = async (rec: VideoCallRecording) => {
    const recipientType = getTargetType(rec);
    const custEmail = getCustomerEmailValue(rec).trim();
    const sellEmail = getSellerEmailValue(rec).trim();

    setEmailingId(rec.id);
    setEmailResultMap((prev) => {
      const copy = { ...prev };
      delete copy[rec.id];
      return copy;
    });

    try {
      const res = await fetch(`/api/livekit/recordings/${encodeURIComponent(rec.id)}/send-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorId,
          recipientType,
          recipientEmail: recipientType === 'seller' ? sellEmail : custEmail,
          sellerEmail: sellEmail,
          customerEmail: custEmail
        })
      });
      const data = await parseJsonOrNull<any>(res);
      if (!res.ok) {
        setEmailResultMap((prev) => ({
          ...prev,
          [rec.id]: {
            ok: false,
            message: data?.message || 'Could not send recording email. Please check the email address.'
          }
        }));
        return;
      }

      setEmailResultMap((prev) => ({
        ...prev,
        [rec.id]: {
          ok: true,
          message: data?.message || 'Recording prepared for email delivery.',
          mailtoUrl: data?.mailtoUrl,
          watchUrl: data?.watchUrl
        }
      }));
      if (data?.recording && onRecordingUpdated) {
        onRecordingUpdated(data.recording);
      }
    } catch (err: any) {
      setEmailResultMap((prev) => ({
        ...prev,
        [rec.id]: {
          ok: false,
          message: err?.message || 'Network error while sending recording email.'
        }
      }));
    } finally {
      setEmailingId(null);
    }
  };

  const handleDelete = async (rec: VideoCallRecording) => {
    setDeletingId(rec.id);
    try {
      const res = await fetch(
        `/api/livekit/recordings/${encodeURIComponent(rec.id)}?actorId=${encodeURIComponent(actorId)}`,
        { method: 'DELETE' }
      );
      if (res.ok && onRecordingDeleted) {
        onRecordingDeleted(rec.id);
      }
    } catch {}
    setDeletingId(null);
  };

  const handleCopyShareLink = async (rec: VideoCallRecording, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(rec.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {}
  };

  return (
    <div className="space-y-3">
      {recordings.map((rec) => {
        const targetType = getTargetType(rec);
        const custEmail = getCustomerEmailValue(rec);
        const sellEmail = getSellerEmailValue(rec);
        const result = emailResultMap[rec.id];
        const isExpanded = expandedPlayerId === rec.id;

        return (
          <div
            key={rec.id}
            className={`rounded-2xl border p-3 space-y-3 transition-all ${
              dark
                ? 'bg-neutral-950 border-neutral-800 text-white'
                : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-white shadow-xs'
            }`}
          >
            {/* Header Info */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-bold truncate max-w-[190px]">{rec.productName}</span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/20 text-[9px] font-mono font-bold inline-flex items-center gap-1">
                    <Clock className="w-2.5 h-2.5" />
                    {formatRemainingTime(rec.expiresAt)}
                  </span>
                </div>
                <p className="text-[10px] text-neutral-400 mt-0.5">
                  {rec.sellerName} &amp; {rec.customerName} • {formatDuration(rec.durationSec)} • {formatBytes(rec.fileSizeBytes)}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setExpandedPlayerId(isExpanded ? null : rec.id)}
                  className="px-2 py-1 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-500 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  title="Play temporary video"
                >
                  <Play className="w-3 h-3" />
                  <span>{isExpanded ? 'Hide' : 'Play'}</span>
                </button>
                <a
                  href={rec.downloadUrl}
                  download={rec.fileName}
                  className={`p-1.5 rounded-lg border text-xs transition cursor-pointer ${
                    dark
                      ? 'border-neutral-700 hover:bg-neutral-800 text-neutral-300'
                      : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                  }`}
                  title="Download video file"
                >
                  <Download className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => handleDelete(rec)}
                  disabled={deletingId === rec.id}
                  className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/15 transition cursor-pointer disabled:opacity-50"
                  title="Delete temporary recording"
                >
                  {deletingId === rec.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Inline Video Playback */}
            {isExpanded && (
              <div className="rounded-xl overflow-hidden bg-black border border-neutral-800">
                <video
                  src={rec.videoUrl}
                  controls
                  playsInline
                  className="w-full max-h-52 object-contain bg-black"
                />
              </div>
            )}

            {/* Send Recording to Seller / Customer Email ID */}
            <div
              className={`rounded-xl p-2.5 space-y-2 border ${
                dark
                  ? 'bg-neutral-900/90 border-neutral-800'
                  : 'bg-neutral-50 dark:bg-neutral-950/60 border-neutral-200/80 dark:border-neutral-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 text-emerald-500">
                  <Mail className="w-3 h-3" />
                  Send Video to Mail ID
                </span>
                <span className="text-[9px] text-neutral-400">
                  Auto-deletes {new Date(rec.expiresAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>

              {/* Recipient Mode Buttons */}
              <div className="grid grid-cols-3 gap-1">
                {(['customer', 'seller', 'both'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTargetTypeMap((prev) => ({ ...prev, [rec.id]: mode }))}
                    className={`py-1 px-2 rounded-lg text-[10px] font-bold transition cursor-pointer capitalize ${
                      targetType === mode
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : dark
                        ? 'bg-neutral-800 text-neutral-400 hover:text-white'
                        : 'bg-white dark:bg-neutral-800 text-neutral-500 border border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    {mode === 'customer' ? 'Customer Mail' : mode === 'seller' ? 'Seller Mail' : 'Both'}
                  </button>
                ))}
              </div>

              {/* Email Input(s) */}
              {(targetType === 'customer' || targetType === 'both') && (
                <input
                  type="email"
                  value={custEmail}
                  onChange={(e) => setCustomerEmailMap((prev) => ({ ...prev, [rec.id]: e.target.value }))}
                  placeholder="Customer Mail ID (e.g. customer@email.com)"
                  className={`w-full px-2.5 py-1.5 rounded-lg text-xs border focus:outline-hidden ${
                    dark
                      ? 'bg-neutral-950 border-neutral-700 text-white placeholder-neutral-500 focus:border-emerald-500'
                      : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white placeholder-neutral-400 focus:border-emerald-500'
                  }`}
                />
              )}

              {(targetType === 'seller' || targetType === 'both') && (
                <input
                  type="email"
                  value={sellEmail}
                  onChange={(e) => setSellerEmailMap((prev) => ({ ...prev, [rec.id]: e.target.value }))}
                  placeholder="Seller Mail ID (e.g. seller@email.com)"
                  className={`w-full px-2.5 py-1.5 rounded-lg text-xs border focus:outline-hidden ${
                    dark
                      ? 'bg-neutral-950 border-neutral-700 text-white placeholder-neutral-500 focus:border-emerald-500'
                      : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white placeholder-neutral-400 focus:border-emerald-500'
                  }`}
                />
              )}

              <button
                type="button"
                onClick={() => handleSendEmail(rec)}
                disabled={emailingId === rec.id}
                className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                {emailingId === rec.id ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Sending Video to Mail...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      Send Video to {targetType === 'both' ? 'Seller & Customer' : targetType === 'seller' ? 'Seller Mail' : 'Customer Mail'}
                    </span>
                  </>
                )}
              </button>

              {result && (
                <div
                  className={`p-2 rounded-lg text-[11px] space-y-1.5 border ${
                    result.ok
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      : 'bg-red-500/10 border-red-500/30 text-red-400'
                  }`}
                >
                  <div className="flex items-start gap-1.5">
                    {result.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                    <span className="leading-snug">{result.message}</span>
                  </div>
                  {result.ok && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {result.mailtoUrl && (
                        <a
                          href={result.mailtoUrl}
                          className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] font-bold inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Open Mail App</span>
                        </a>
                      )}
                      {result.watchUrl && (
                        <button
                          type="button"
                          onClick={() => handleCopyShareLink(rec, result.watchUrl!)}
                          className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedId === rec.id ? 'Link Copied!' : 'Copy Temp Video Link'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {rec.emailLogs && rec.emailLogs.length > 0 && (
                <div className="text-[10px] text-neutral-400 pt-0.5 space-y-0.5">
                  {rec.emailLogs.slice(0, 2).map((log) => (
                    <div key={log.id} className="truncate">
                      • {log.deliveryMode === 'preview_outbox' ? 'Prepared' : 'Sent'} ({log.recipientType}):{' '}
                      <span className="font-mono text-neutral-300">{log.recipientEmail}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

import React, { useState, useEffect, useRef } from 'react';
import { Video, PhoneCall, PhoneOff, Check, X, Bell, ShieldCheck, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { LiveKitVideoCallModal } from './LiveKitVideoCallModal';
import { useApp } from '../context/AppContext';
import { parseJsonOrNull, parseJsonSafe } from '../utils/safeJson';
import { normalizeSellerId } from '../utils/seller';

export interface VideoCallSession {
  id: string;
  roomName: string;
  sellerId?: string;
  sellerName?: string;
  customerId?: string;
  customerName?: string;
  productId?: string;
  productName?: string;
  status: 'requested' | 'active' | 'declined' | 'ended';
  createdAt: string;
}

export const IncomingCallNotification: React.FC = () => {
  const { user, currentView } = useApp();
  const [pendingCalls, setPendingCalls] = useState<VideoCallSession[]>([]);
  const [activeCallToAnswer, setActiveCallToAnswer] = useState<VideoCallSession | null>(null);
  const [activeCallProduct, setActiveCallProduct] = useState<any | null>(null);
  const [isLiveKitModalOpen, setIsLiveKitModalOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [dismissedCallIds, setDismissedCallIds] = useState<string[]>([]);

  // Web Audio Ringtone Generator
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ringIntervalRef = useRef<any>(null);

  const startRingtone = () => {
    if (isMuted) return;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const playRingPulse = () => {
        if (!ctx || isMuted) return;
        const now = ctx.currentTime;

        // Dual Tone Ring (440Hz + 480Hz)
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = 'sine';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(440, now);
        osc2.frequency.setValueAtTime(480, now);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.08, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 1.2);
        osc2.stop(now + 1.2);
      };

      playRingPulse();
      if (!ringIntervalRef.current) {
        ringIntervalRef.current = setInterval(playRingPulse, 3000);
      }
    } catch (e) {
      // Audio autoplay policy fallback
    }
  };

  const stopRingtone = () => {
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
  };

  // Poll for incoming call requests targeting ONLY the logged-in seller who added the product
  useEffect(() => {
    if (user?.role !== 'seller' || !user?.id) {
      stopRingtone();
      setPendingCalls([]);
      return;
    }

    let isMounted = true;
    const currentSellerId = normalizeSellerId(user.id);

    const fetchPendingCalls = async () => {
      try {
        const res = await fetch(`/api/livekit/calls?status=requested&sellerId=${encodeURIComponent(currentSellerId)}`);
        if (res.ok) {
          const calls: VideoCallSession[] = await parseJsonSafe<VideoCallSession[]>(res, []);
          if (isMounted) {
            // Only show calls specifically routed to this product's owning seller (never self-calls or other sellers' calls)
            const newPending = calls.filter(c => {
              if (dismissedCallIds.includes(c.id)) return false;
              if (c.customerId && c.customerId === user.id) return false;
              return normalizeSellerId(c.sellerId) === currentSellerId;
            });

            setPendingCalls(prev => {
              const prevJson = JSON.stringify(prev);
              const newJson = JSON.stringify(newPending);
              return prevJson === newJson ? prev : newPending;
            });

            if (newPending.length > 0 && !activeCallToAnswer) {
              startRingtone();
            } else if (newPending.length === 0) {
              stopRingtone();
            }
          }
        }
      } catch (err) {
        // Quiet poll fallback
      }
    };

    fetchPendingCalls();
    const interval = setInterval(fetchPendingCalls, 3000);

    const handleCallHandledElsewhere = (e: Event) => {
      const handledId = (e as CustomEvent)?.detail?.callId;
      if (!handledId) return;
      stopRingtone();
      setDismissedCallIds(prev => prev.includes(handledId) ? prev : [...prev, handledId]);
      setPendingCalls(prev => prev.filter(c => c.id !== handledId));
    };

    window.addEventListener('video-call-handled', handleCallHandledElsewhere);

    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener('video-call-handled', handleCallHandledElsewhere);
      stopRingtone();
    };
  }, [dismissedCallIds, activeCallToAnswer, isMuted, user, currentView]);

  const handleAcceptCall = async (call: VideoCallSession) => {
    if (user?.role !== 'seller' || !user?.id || normalizeSellerId(call.sellerId) !== normalizeSellerId(user.id)) {
      return;
    }
    stopRingtone();
    setActiveCallProduct(null);
    if (call.productId) {
      fetch(`/api/products/${encodeURIComponent(call.productId)}`)
        .then(r => (r.ok ? parseJsonOrNull(r) : null))
        .then(prod => {
          if (prod && prod.id) setActiveCallProduct(prod);
        })
        .catch(() => {});
    }

    try {
      const res = await fetch(`/api/livekit/calls/${call.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'active', actorId: user.id })
      });
      if (!res.ok) {
        return;
      }
    } catch (e) {
      console.warn('Accept call error:', e);
    }

    setActiveCallToAnswer(call);
    setIsLiveKitModalOpen(true);
    setPendingCalls(prev => prev.filter(c => c.id !== call.id));
    setDismissedCallIds(prev => [...prev, call.id]);
  };

  const handleDeclineCall = async (call: VideoCallSession) => {
    if (user?.role !== 'seller' || !user?.id || normalizeSellerId(call.sellerId) !== normalizeSellerId(user.id)) {
      return;
    }
    stopRingtone();
    try {
      await fetch(`/api/livekit/calls/${call.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'declined', actorId: user.id })
      });
    } catch (e) {
      console.warn('Decline call error:', e);
    }

    setPendingCalls(prev => prev.filter(c => c.id !== call.id));
    setDismissedCallIds(prev => [...prev, call.id]);
  };

  if (pendingCalls.length === 0 && !isLiveKitModalOpen) {
    return null;
  }

  const currentCall = pendingCalls[0];

  return (
    <>
      {/* Floating Incoming Call Notification Banner */}
      {currentCall && !isLiveKitModalOpen && (
        <div className="fixed top-20 right-4 z-[9999] max-w-md w-full bg-white dark:bg-neutral-900 border-2 border-emerald-500 rounded-2xl shadow-2xl shadow-emerald-500/20 overflow-hidden p-5 animate-bounce-short space-y-4 ring-4 ring-emerald-500/20">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative p-3.5 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/30">
                <Video className="w-6 h-6 animate-pulse" />
                <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-emerald-400 rounded-full animate-ping border-2 border-white dark:border-neutral-900" />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-mono font-bold uppercase tracking-wider border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                  Customer Live Consultation Request
                </div>
                <h4 className="text-base font-black text-neutral-900 dark:text-neutral-100 mt-1">
                  {currentCall.customerName || 'Valued Customer'}
                </h4>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-1 mt-0.5">
                  Item: <span className="font-semibold text-neutral-800 dark:text-neutral-200">{currentCall.productName}</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsMuted(!isMuted)}
              className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200 transition cursor-pointer"
              title={isMuted ? 'Unmute Ringtone' : 'Mute Ringtone'}
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-amber-500" /> : <Volume2 className="w-4 h-4 text-emerald-500 animate-pulse" />}
            </button>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleAcceptCall(currentCall)}
              className="flex-1 py-3 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs rounded-xl shadow-lg shadow-emerald-600/30 transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer ring-2 ring-emerald-400/50"
            >
              <PhoneCall className="w-4 h-4 text-emerald-100 animate-bounce" />
              <span>📞 Answer & Connect Video Call</span>
            </button>

            <button
              type="button"
              onClick={() => handleDeclineCall(currentCall)}
              className="py-3 px-4 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 font-bold text-xs rounded-xl border border-red-500/30 transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>Decline</span>
            </button>
          </div>
        </div>
      )}

      {/* Seller Video Call Modal when answering */}
      <LiveKitVideoCallModal
        isOpen={isLiveKitModalOpen}
        onClose={() => {
          setIsLiveKitModalOpen(false);
          setActiveCallToAnswer(null);
          setActiveCallProduct(null);
        }}
        product={
          activeCallProduct ||
          (activeCallToAnswer
            ? ({
                id: activeCallToAnswer.productId || '',
                name: activeCallToAnswer.productName || 'Store Item',
                price: 0,
                images: [],
                category: '',
                description: '',
                rating: 5,
                reviewsCount: 0,
                stock: 10
              } as any)
            : null)
        }
        currentUser={user}
        role="seller"
        callId={activeCallToAnswer?.id}
        roomName={activeCallToAnswer?.roomName}
        callTitle={`Live Consultation: ${activeCallToAnswer?.customerName || 'Customer'} • ${activeCallToAnswer?.productName || 'Product Store'}`}
      />
    </>
  );
};

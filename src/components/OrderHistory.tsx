/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { Order, SubscriptionOrder, SubscriptionFrequency } from '../types';
import {
  Package,
  Truck,
  Receipt,
  Calendar,
  CreditCard,
  ChevronRight,
  XCircle,
  Clock,
  Home,
  CheckCircle2,
  RotateCcw,
  Check,
  Bell,
  Sparkles,
  RefreshCw,
  Volume2,
  ArrowUpRight,
  ShoppingBag,
  MapPin,
  KeyRound,
  Copy,
  Pause,
  Play,
  FastForward,
  Upload,
  Image as ImageIcon,
  Trash2,
} from 'lucide-react';
import { parseJsonOrNull, parseJsonSafe } from '../utils/safeJson';
import { getFallbackImage, resolveImageUrl } from '../utils/imageFallback';
import { getCachedOrders } from '../data/fallbackOrders';
import { LiveTrackingMap } from './LiveTrackingMap';

interface OrderProgressBarProps {
  order: Order;
}

export interface OrderStatusToastNotification {
  id: string;
  orderId: string;
  oldStatus: string;
  newStatus: string;
  timestamp: string;
  message: string;
  carrier?: string;
  trackingNumber?: string;
}

export const OrderProgressBar: React.FC<OrderProgressBarProps> = ({ order }) => {
  const { orderStatus, trackingHistory, createdAt } = order;

  // Handle cancelled state
  if (orderStatus === 'cancelled') {
    return (
      <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-2xl p-4 text-xs space-y-2">
        <div className="flex items-center gap-2 text-red-600 dark:text-red-400 font-bold">
          <XCircle className="h-5 w-5 shrink-0" />
          <span className="text-sm">Order Cancelled</span>
        </div>
        <p className="text-red-700 dark:text-red-300/80 text-[11px] leading-relaxed">
          This order was cancelled. Any charged payment has been automatically refunded to your original payment method.
        </p>
      </div>
    );
  }

  // Handle returned state
  if (orderStatus === 'returned') {
    return (
      <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 rounded-2xl p-4 text-xs space-y-2">
        <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-bold">
          <RotateCcw className="h-5 w-5 shrink-0" />
          <span className="text-sm">
            {order.reversePickup ? `Return Pickup Scheduled (${order.reversePickup.reverseAwb})` : 'Item Returned & Processed'}
          </span>
        </div>
        <p className="text-amber-800 dark:text-amber-300/90 text-[11px] leading-relaxed">
          {order.reversePickup
            ? `Courier: ${order.reversePickup.courierCode} · Pickup Slot: ${order.reversePickup.pickupSlot} · Reason: ${order.reversePickup.reason}`
            : 'The return shipment for this order has been received at our distribution center and processed successfully.'}
        </p>
        {order.reversePickup?.returnImages && order.reversePickup.returnImages.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {order.reversePickup.returnImages.map((imgUrl, idx) => (
              <img
                key={idx}
                src={resolveImageUrl(imgUrl, { kind: 'product', label: `Return ${idx + 1}` })}
                alt={`Return proof ${idx + 1}`}
                className="h-12 w-12 rounded-lg object-cover border border-amber-300/70 dark:border-amber-700"
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const steps = [
    {
      id: 'placed',
      label: 'Order Placed',
      description: 'Payment verified',
      icon: CheckCircle2,
    },
    {
      id: 'processing',
      label: 'Processing',
      description: 'Preparing package',
      icon: Package,
    },
    {
      id: 'shipped',
      label: 'Shipped',
      description: 'On the way',
      icon: Truck,
    },
    {
      id: 'delivered',
      label: 'Delivered',
      description: 'Package delivered',
      icon: Home,
    },
  ];

  let activeStepIndex = 1; // default processing
  if (orderStatus === 'processing') activeStepIndex = 1;
  else if (orderStatus === 'shipped') activeStepIndex = 2;
  else if (orderStatus === 'delivered') activeStepIndex = 3;

  const progressPercent = activeStepIndex === 3 ? 100 : (activeStepIndex / (steps.length - 1)) * 100;

  const orderDate = new Date(createdAt);
  const estMin = new Date(orderDate);
  estMin.setDate(estMin.getDate() + 2);
  const estMax = new Date(orderDate);
  estMax.setDate(estMax.getDate() + 5);

  const estimatedDeliveryText = orderStatus === 'delivered'
    ? `Delivered on ${trackingHistory?.find(h => h.status.toLowerCase().includes('delivered')) ? new Date(trackingHistory.find(h => h.status.toLowerCase().includes('delivered')!).date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'recently'}`
    : `Est. Delivery: ${estMin.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} - ${estMax.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;

  return (
    <div className="bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Top Bar with Status Badge & Carrier/Tracking info */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs pb-3 border-b border-neutral-200/60 dark:border-neutral-800">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase font-mono flex items-center gap-1.5 ${
            orderStatus === 'delivered'
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300/50'
              : orderStatus === 'shipped'
              ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 border border-blue-300/50'
              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/50'
          }`}>
            <span className="w-2 h-2 rounded-full bg-current animate-pulse" />
            {orderStatus === 'processing' ? 'Order Processing' : orderStatus === 'shipped' ? 'In Transit' : 'Delivered'}
          </span>
          <span className="text-neutral-500 dark:text-neutral-400 font-semibold text-[11px]">
            {estimatedDeliveryText}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">
          <span className="flex items-center gap-1">
            <Truck className="h-3.5 w-3.5 text-neutral-400" />
            {order.trackingCarrier || 'Standard Shipping'}
          </span>
          <span>•</span>
          <span className="font-bold text-neutral-800 dark:text-neutral-200">
            #{order.trackingNumber || 'UNASSIGNED'}
          </span>
        </div>
      </div>

      {/* Visual Stepper Progress Bar */}
      <div className="relative pt-2 pb-2">
        {/* Background Track Line */}
        <div className="absolute top-6 left-[12.5%] right-[12.5%] h-1 bg-neutral-200 dark:bg-neutral-800 rounded-full" />

        {/* Filled Progress Line */}
        <div
          className="absolute top-6 left-[12.5%] h-1 bg-gradient-to-r from-emerald-500 via-teal-500 to-indigo-600 rounded-full transition-all duration-700 ease-out"
          style={{ width: `calc(${progressPercent}% * 0.75)` }}
        />

        {/* Milestone Steps Grid */}
        <div className="grid grid-cols-4 relative z-10">
          {steps.map((step, idx) => {
            const isCompleted = idx < activeStepIndex || (idx === activeStepIndex && orderStatus === 'delivered');
            const isCurrent = idx === activeStepIndex && orderStatus !== 'delivered';
            const isPending = idx > activeStepIndex;

            const Icon = step.icon;

            let stepDateText = '';
            if (trackingHistory && trackingHistory.length > 0) {
              if (idx === 0) {
                stepDateText = new Date(createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
              } else if (idx === 1 && (orderStatus === 'processing' || orderStatus === 'shipped' || orderStatus === 'delivered')) {
                const procHist = trackingHistory.find(h => h.status.toLowerCase().includes('process') || h.status.toLowerCase().includes('paid') || h.status.toLowerCase().includes('confirm'));
                if (procHist) stepDateText = new Date(procHist.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
              } else if (idx === 2 && (orderStatus === 'shipped' || orderStatus === 'delivered')) {
                const shipHist = trackingHistory.find(h => h.status.toLowerCase().includes('ship') || h.status.toLowerCase().includes('transit'));
                if (shipHist) stepDateText = new Date(shipHist.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
              } else if (idx === 3 && orderStatus === 'delivered') {
                const delivHist = trackingHistory.find(h => h.status.toLowerCase().includes('deliver'));
                if (delivHist) stepDateText = new Date(delivHist.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
              }
            }

            return (
              <div key={step.id} className="flex flex-col items-center text-center group">
                {/* Step Circle Icon */}
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-all duration-300 shadow-xs ${
                    isCompleted
                      ? 'bg-emerald-600 text-white ring-4 ring-emerald-100 dark:ring-emerald-950/60 shadow-emerald-500/20'
                      : isCurrent
                      ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 ring-4 ring-neutral-200 dark:ring-neutral-700 shadow-md scale-105'
                      : 'bg-white dark:bg-neutral-800 text-neutral-300 dark:text-neutral-600 border border-neutral-200 dark:border-neutral-700'
                  }`}
                >
                  {isCompleted ? (
                    <Check className="h-4 w-4 stroke-[3]" />
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                </div>

                {/* Step Labels */}
                <div className="mt-2 space-y-0.5">
                  <span className={`block text-[11px] font-bold leading-tight ${
                    isCompleted || isCurrent
                      ? 'text-neutral-900 dark:text-white'
                      : 'text-neutral-400 dark:text-neutral-500'
                  }`}>
                    {step.label}
                  </span>

                  <span className="block text-[10px] text-neutral-400 dark:text-neutral-500 font-mono">
                    {stepDateText || (isCurrent ? 'In Progress' : isPending ? 'Pending' : step.description)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const OrderHistory: React.FC = () => {
  const { user, formatPrice, setView, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<'orders' | 'subscriptions'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionOrder[]>([]);
  const [subsLoading, setSubsLoading] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [selectedInvoiceOrder, setSelectedInvoiceOrder] = useState<Order | null>(null);
  const [updatedUser, setUpdatedUser] = useState<any>(null);
  const [toasts, setToasts] = useState<OrderStatusToastNotification[]>([]);
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);
  const [simulatingId, setSimulatingId] = useState<string | null>(null);
  const [trackingLookupId, setTrackingLookupId] = useState<string | null>(null);
  const [enviaTrackingByOrder, setEnviaTrackingByOrder] = useState<Record<string, any>>({});
  const [openMapOrderIds, setOpenMapOrderIds] = useState<Record<string, boolean>>({});
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [verifyingOtpId, setVerifyingOtpId] = useState<string | null>(null);
  const [openReturnOrderId, setOpenReturnOrderId] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState<string>('Size / Fit Issue');
  const [returnSlot, setReturnSlot] = useState<string>('Tomorrow 10:00 AM – 1:00 PM');
  const [returnImagesByOrder, setReturnImagesByOrder] = useState<Record<string, string[]>>({});
  const [uploadingReturnImagesId, setUploadingReturnImagesId] = useState<string | null>(null);
  const [returnImageErrorByOrder, setReturnImageErrorByOrder] = useState<Record<string, string>>({});
  const [schedulingReturnId, setSchedulingReturnId] = useState<string | null>(null);
  const [runningSubId, setRunningSubId] = useState<string | null>(null);
  const lastEventTimeRef = useRef<number>(Date.now());

  // Web Audio Chime for live notifications
  const playChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5

      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch (e) {
      // Audio autoplay policy ignored
    }
  };

  const addOrderStatusToast = (toast: Omit<OrderStatusToastNotification, 'id'>) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
    const newToast: OrderStatusToastNotification = { ...toast, id };

    setToasts(prev => [newToast, ...prev].slice(0, 5));
    playChime();

    // Auto-dismiss after 8 seconds
    setTimeout(() => {
      removeToast(id);
    }, 8000);
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const loadCustomerOrders = (silent = false) => {
    if (!silent) setLoading(true);
    const url = user ? `/api/orders?userId=${encodeURIComponent(user.id)}` : '/api/orders';
    fetch(url)
      .then(res => res.ok ? parseJsonSafe<{ items?: Order[] }>(res, { items: [] }) : { items: [] })
      .then(data => {
        const serverItems = Array.isArray(data.items) ? data.items : [];
        const localItems = getCachedOrders(user?.id);
        const mergedMap = new Map<string, Order>();
        for (const item of localItems) {
          mergedMap.set(item.id, item);
        }
        for (const item of serverItems) {
          mergedMap.set(item.id, item);
        }
        const combined = Array.from(mergedMap.values()).sort(
          (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
        setOrders(combined);
        if (!silent) setLoading(false);
      })
      .catch(e => {
        console.warn('Order list fetch notice:', e?.message || e);
        setOrders(getCachedOrders(user?.id));
        if (!silent) setLoading(false);
      });
  };

  const loadSubscriptions = async (silent = false) => {
    if (!silent) setSubsLoading(true);
    try {
      const url = user ? `/api/subscriptions?userId=${encodeURIComponent(user.id)}` : '/api/subscriptions';
      const res = await fetch(url, { cache: 'no-store' });
      const data = res.ok ? await parseJsonSafe<{ items?: SubscriptionOrder[] }>(res, { items: [] }) : { items: [] };
      setSubscriptions(Array.isArray(data.items) ? data.items : []);
    } catch {
      setSubscriptions([]);
    } finally {
      if (!silent) setSubsLoading(false);
    }
  };

  useEffect(() => {
    const onOpenSubs = () => {
      setActiveTab('subscriptions');
      loadSubscriptions();
    };
    window.addEventListener('open-subscriptions-tab', onOpenSubs);
    return () => window.removeEventListener('open-subscriptions-tab', onOpenSubs);
  }, [user?.id]);

  // Setup Real-time SSE Stream & Fallback Polling
  useEffect(() => {
    let cancelled = false;
    loadCustomerOrders();
    loadSubscriptions(true);
    if (user) {
      fetch(`/api/users/${encodeURIComponent(user.id)}`)
        .then(res => res.ok ? parseJsonOrNull(res) : null)
        .then(data => {
          if (!cancelled && data) setUpdatedUser(data);
        })
        .catch(err => {
          if (cancelled) return;
          console.warn('User profile fetch notice:', err?.message || err);
        });
    }

    // 1. SSE Real-Time Connection
    let evtSource: EventSource | null = null;
    try {
      evtSource = new EventSource('/api/orders/events-stream');
      evtSource.onmessage = (e) => {
        try {
          const payload = JSON.parse(e.data);
          if (payload.orderId && payload.newStatus) {
            // Trigger toast feedback
            addOrderStatusToast({
              orderId: payload.orderId,
              oldStatus: payload.oldStatus || 'processing',
              newStatus: payload.newStatus,
              timestamp: payload.timestamp || new Date().toISOString(),
              message: payload.message || `Order #${payload.orderId.slice(-6).toUpperCase()} is now ${payload.newStatus.toUpperCase()}`,
              carrier: payload.carrier,
              trackingNumber: payload.trackingNumber
            });

            // Highlight order card & reload orders list silently
            setHighlightedOrderId(payload.orderId);
            setTimeout(() => setHighlightedOrderId(null), 6000);
            loadCustomerOrders(true);
          }
        } catch (err) {
          // ignore heartbeats
        }
      };
    } catch (e) {
      console.warn('SSE not supported, falling back to polling:', e);
    }

    // 2. Fallback Polling Loop (every 4 seconds)
    const pollInterval = setInterval(async () => {
      try {
        const since = lastEventTimeRef.current;
        const res = await fetch(`/api/orders/status-events?since=${since}${user ? `&userId=${user.id}` : ''}`);
        if (res.ok) {
          const data = await parseJsonOrNull<any>(res);
          if (data?.events && data.events.length > 0) {
            lastEventTimeRef.current = data.serverTime || Date.now();
            data.events.forEach((evt: any) => {
              addOrderStatusToast({
                orderId: evt.orderId,
                oldStatus: evt.oldStatus || 'processing',
                newStatus: evt.newStatus,
                timestamp: evt.timestamp,
                message: evt.message,
                carrier: evt.carrier,
                trackingNumber: evt.trackingNumber
              });
              setHighlightedOrderId(evt.orderId);
              setTimeout(() => setHighlightedOrderId(null), 6000);
            });
            loadCustomerOrders(true);
          }
        }
      } catch (err) {
        // quiet error
      }
    }, 4000);

    return () => {
      cancelled = true;
      if (evtSource) evtSource.close();
      clearInterval(pollInterval);
    };
  }, [user]);

  const handleCancelOrderClick = async (orderId: string) => {
    try {
      const res = await fetch(`/api/orders/${orderId}/cancel`, { method: 'POST' });
      if (res.ok) {
        showToast({ type: 'info', title: 'Order Cancelled', message: 'Order shipment has been cancelled successfully.' });
        loadCustomerOrders(true);
      } else {
        const data = await parseJsonSafe<any>(res, {});
        showToast({ type: 'error', title: 'Cancellation Error', message: data.message || 'Cannot cancel order' });
      }
    } catch (e) {
      console.error(e);
      showToast({ type: 'error', title: 'Error', message: 'Failed to cancel order.' });
    }
  };

  const handleSimulateBackendUpdate = async (orderId: string) => {
    if (user?.role !== 'seller' && user?.role !== 'admin') {
      showToast({
        type: 'warning',
        title: 'Access Restricted',
        message: 'Simulate Update is available only to Seller and Admin accounts.',
      });
      return;
    }
    setSimulatingId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}/simulate-next-status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        // Server will broadcast SSE event, triggering toast & refresh automatically!
      } else {
        const err = await parseJsonSafe<any>(res, {});
        showToast({ type: 'warning', title: 'Status Simulation', message: err.message || 'Failed to simulate status update' });
      }
    } catch (e) {
      console.error(e);
      showToast({ type: 'error', title: 'Error', message: 'Failed to simulate status update.' });
    } finally {
      setTimeout(() => setSimulatingId(null), 600);
    }
  };

  const handleTrackViaEnvia = async (order: Order) => {
    if (!order.trackingNumber) {
      showToast({ type: 'info', title: 'Tracking Unavailable', message: 'A tracking number has not been assigned yet.' });
      return;
    }
    setTrackingLookupId(order.id);
    try {
      const res = await fetch('/api/shipping/envia/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: order.id, trackingNumber: order.trackingNumber }),
      });
      const data = await parseJsonSafe<any>(res, {});
      if (res.ok && data?.tracking) {
        setEnviaTrackingByOrder(prev => ({ ...prev, [order.id]: data.tracking }));
      } else {
        showToast({ type: 'warning', title: 'Envia Tracking', message: data?.message || 'Unable to fetch Envia tracking details' });
      }
    } catch {
      showToast({ type: 'error', title: 'Envia Tracking', message: 'Failed to contact Envia tracking service.' });
    } finally {
      setTrackingLookupId(null);
    }
  };

  const handleVerifyOtp = async (orderId: string) => {
    const code = (otpInputs[orderId] || '').trim();
    if (!/^\d{6}$/.test(code)) {
      showToast({ type: 'warning', title: 'Invalid OTP', message: 'Enter the 6-digit buyer Delivery OTP code.' });
      return;
    }
    setVerifyingOtpId(orderId);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/verify-delivery-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp: code }),
      });
      const data = await parseJsonSafe<any>(res, {});
      if (res.ok && data?.success) {
        showToast({ type: 'success', title: 'Delivery OTP Verified', message: 'Order marked DELIVERED and handoff confirmed.' });
        loadCustomerOrders(true);
      } else {
        showToast({ type: 'error', title: 'OTP Verification Failed', message: data?.message || 'OTP did not match.' });
      }
    } catch {
      showToast({ type: 'error', title: 'Error', message: 'Unable to verify Delivery OTP.' });
    } finally {
      setVerifyingOtpId(null);
    }
  };

  const handleReturnImagesSelect = async (orderId: string, fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setReturnImageErrorByOrder((prev) => ({ ...prev, [orderId]: '' }));
    const existing = returnImagesByOrder[orderId] || [];
    const selected = Array.from(fileList);

    if (existing.length + selected.length > 4) {
      const msg = 'Maximum 4 return proof photos allowed per order.';
      setReturnImageErrorByOrder((prev) => ({ ...prev, [orderId]: msg }));
      showToast({ type: 'warning', title: 'Photo Limit', message: msg });
      return;
    }

    const allowedMimes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
    const maxBytes = 5 * 1024 * 1024;
    for (const f of selected) {
      if (!allowedMimes.has(f.type.toLowerCase())) {
        const msg = `Unsupported file "${f.name}". Only JPG, PNG, and WebP photos are allowed.`;
        setReturnImageErrorByOrder((prev) => ({ ...prev, [orderId]: msg }));
        showToast({ type: 'error', title: 'Invalid Image Format', message: msg });
        return;
      }
      if (f.size > maxBytes) {
        const msg = `"${f.name}" exceeds the 5 MB per-photo limit.`;
        setReturnImageErrorByOrder((prev) => ({ ...prev, [orderId]: msg }));
        showToast({ type: 'error', title: 'File Too Large', message: msg });
        return;
      }
    }

    setUploadingReturnImagesId(orderId);
    try {
      const readDataUrl = (file: File) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
          reader.readAsDataURL(file);
        });

      const payloads = await Promise.all(
        selected.map(async (file) => ({
          fileName: file.name,
          mimeType: file.type,
          dataUrl: await readDataUrl(file),
        }))
      );

      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/return-images`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images: payloads }),
      });
      const data = await parseJsonSafe<{ success?: boolean; images?: string[]; message?: string }>(res, {});
      if (!res.ok || !data?.success || !Array.isArray(data.images)) {
        const msg = data?.message || 'Return image validation failed.';
        setReturnImageErrorByOrder((prev) => ({ ...prev, [orderId]: msg }));
        showToast({ type: 'error', title: 'Upload Rejected', message: msg });
        return;
      }

      setReturnImagesByOrder((prev) => ({
        ...prev,
        [orderId]: [...(prev[orderId] || []), ...data.images!].slice(0, 4),
      }));
      showToast({
        type: 'success',
        title: 'Return Photos Verified',
        message: `${data.images.length} photo(s) validated and attached.`,
      });
    } catch (err: any) {
      const msg = err?.message || 'Failed to upload return photos.';
      setReturnImageErrorByOrder((prev) => ({ ...prev, [orderId]: msg }));
      showToast({ type: 'error', title: 'Upload Error', message: msg });
    } finally {
      setUploadingReturnImagesId(null);
    }
  };

  const handleScheduleAutoReturn = async (order: Order) => {
    setSchedulingReturnId(order.id);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/auto-return-pickup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickupPincode: order.shippingAddress?.postalCode || '110001',
          reason: returnReason,
          pickupSlot: returnSlot,
          returnImages: returnImagesByOrder[order.id] || [],
        }),
      });
      const data = await parseJsonSafe<any>(res, {});
      if (res.ok && data?.success) {
        showToast({
          type: 'success',
          title: 'Auto Return Pickup Scheduled',
          message: `Reverse AWB ${data.reversePickup?.reverseAwb} booked for ${returnSlot}.`,
        });
        setOpenReturnOrderId(null);
        loadCustomerOrders(true);
      } else {
        showToast({ type: 'error', title: 'Return Scheduling Failed', message: data?.message || 'Could not schedule reverse pickup.' });
      }
    } catch {
      showToast({ type: 'error', title: 'Error', message: 'Failed to schedule automatic return pickup.' });
    } finally {
      setSchedulingReturnId(null);
    }
  };

  const handleUpdateSubscription = async (
    subId: string,
    payload: { status?: 'active' | 'paused' | 'cancelled'; frequency?: SubscriptionFrequency; skipNext?: boolean }
  ) => {
    try {
      const res = await fetch(`/api/subscriptions/${encodeURIComponent(subId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await parseJsonSafe<any>(res, {});
      if (res.ok && data?.success) {
        showToast({ type: 'success', title: 'Subscription Updated', message: 'Recurring schedule updated.' });
        loadSubscriptions(true);
      } else {
        showToast({ type: 'error', title: 'Update Failed', message: data?.message || 'Could not update subscription.' });
      }
    } catch {
      showToast({ type: 'error', title: 'Error', message: 'Subscription update failed.' });
    }
  };

  const handleTriggerSubNow = async (subId: string) => {
    setRunningSubId(subId);
    try {
      const res = await fetch(`/api/subscriptions/${encodeURIComponent(subId)}/run-now`, { method: 'POST' });
      const data = await parseJsonSafe<any>(res, {});
      if (res.ok && data?.success) {
        showToast({
          type: 'checkout',
          title: 'Renewal Order Dispatched',
          message: `Order #${data.order?.id?.slice(-6).toUpperCase()} placed with AWB ${data.order?.trackingNumber || 'ASSIGNED'}.`,
        });
        loadSubscriptions(true);
        loadCustomerOrders(true);
        setActiveTab('orders');
      } else {
        showToast({ type: 'error', title: 'Renewal Failed', message: data?.message || 'Could not trigger renewal.' });
      }
    } catch {
      showToast({ type: 'error', title: 'Error', message: 'Failed to trigger subscription renewal.' });
    } finally {
      setRunningSubId(null);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center">
        <div className="h-12 w-12 border-4 border-neutral-900 border-t-transparent dark:border-white rounded-full animate-spin mx-auto mb-4" />
        <p className="text-sm text-neutral-500">Retrieving buyer order records...</p>
      </div>
    );
  }

  return (
    <div className="py-6 max-w-4xl mx-auto px-4" id="order-history-view">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div className="space-y-1">
          <h2 className="text-2xl font-black font-sans tracking-tight text-neutral-900 dark:text-white">
            Shipment Tracking &amp; Subscriptions
          </h2>
          <p className="text-xs text-neutral-500">
            Track live delivery maps, verify delivery OTPs, schedule automatic returns, or manage recurring subscriptions.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-900 p-1 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`px-3.5 py-2 rounded-lg font-bold transition cursor-pointer ${
              activeTab === 'orders'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            Orders ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('subscriptions');
              loadSubscriptions(true);
            }}
            className={`px-3.5 py-2 rounded-lg font-bold transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'subscriptions'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Subscriptions ({subscriptions.length})
          </button>
        </div>
      </div>

      {/* PostgreSQL Loyalty card */}
      {user && updatedUser && (
        <div className="mb-8 p-6 bg-gradient-to-r from-neutral-900 via-neutral-800 to-neutral-950 text-white rounded-3xl shadow-xl border border-neutral-800 relative overflow-hidden" id="loyalty-card">
          {/* Decorative background grid */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-amber-500/10 via-transparent to-transparent pointer-events-none" />
          
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`text-[10px] uppercase font-black font-mono px-2.5 py-1 rounded-full ${
                  updatedUser.loyaltyTier === 'Platinum' ? 'bg-indigo-600 text-white animate-pulse' :
                  updatedUser.loyaltyTier === 'Gold' ? 'bg-amber-500 text-black' :
                  updatedUser.loyaltyTier === 'Silver' ? 'bg-zinc-300 text-black' :
                  'bg-orange-700 text-white'
                }`}>
                  {updatedUser.loyaltyTier || 'Bronze'} Tier Account
                </span>
                <span className="text-[10px] bg-neutral-800 text-neutral-400 font-mono px-2.5 py-1 rounded-full border border-neutral-700">
                  PostgreSQL Verified Ledger
                </span>
              </div>
              <h3 className="text-xl font-bold tracking-tight">
                Welcome back, {updatedUser.name}
              </h3>
              <p className="text-xs text-neutral-400 max-w-md">
                Your purchases are recorded in our secure transaction ledger. Higher loyalty tiers unlock increased cashback rewards on future orders.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 md:gap-8">
              <div className="p-3 bg-neutral-900/50 rounded-2xl border border-neutral-800 text-center sm:text-left">
                <span className="text-[10px] text-neutral-500 uppercase font-black font-mono block">Total Spent</span>
                <span className="text-lg font-mono font-bold text-white">
                  {formatPrice(updatedUser.totalSpent || 0)}
                </span>
              </div>
              <div className="p-3 bg-neutral-900/50 rounded-2xl border border-neutral-800 text-center sm:text-left">
                <span className="text-[10px] text-neutral-500 uppercase font-black font-mono block">Cashback Rate</span>
                <span className="text-lg font-mono font-bold text-amber-400">
                  {updatedUser.loyaltyTier === 'Platinum' ? '15%' :
                   updatedUser.loyaltyTier === 'Gold' ? '10%' :
                   updatedUser.loyaltyTier === 'Silver' ? '5%' : '2%'}
                </span>
              </div>
            </div>
          </div>

          {/* Progress bar to next tier */}
          <div className="mt-6 pt-4 border-t border-neutral-800">
            <div className="flex justify-between items-center text-[10px] font-mono text-neutral-400 mb-2">
              <span>Tier Progression</span>
              <span>
                {updatedUser.totalSpent >= 1500 ? 'Platinum Tier Maxed!' :
                 updatedUser.totalSpent >= 500 ? `Next Tier: Platinum (Spend ${formatPrice(1500 - updatedUser.totalSpent)} more)` :
                 updatedUser.totalSpent >= 100 ? `Next Tier: Gold (Spend ${formatPrice(500 - updatedUser.totalSpent)} more)` :
                 `Next Tier: Silver (Spend ${formatPrice(100 - updatedUser.totalSpent)} more)`}
              </span>
            </div>
            <div className="w-full bg-neutral-900 rounded-full h-2 overflow-hidden border border-neutral-800">
              <div 
                className="bg-gradient-to-r from-amber-500 to-indigo-600 h-full rounded-full transition-all duration-500"
                style={{
                  width: `${
                    updatedUser.totalSpent >= 1500 ? 100 :
                    updatedUser.totalSpent >= 500 ? ((updatedUser.totalSpent - 500) / 1000) * 100 :
                    updatedUser.totalSpent >= 100 ? ((updatedUser.totalSpent - 100) / 400) * 100 :
                    Math.min(100, ((updatedUser.totalSpent || 0) / 100) * 100)
                  }%`
                }}
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === 'subscriptions' ? (
        <div className="space-y-5" id="subscriptions-panel">
          {subsLoading ? (
            <div className="p-8 text-center text-xs text-neutral-500 border border-neutral-200 dark:border-neutral-800 rounded-2xl">
              Loading recurring subscriptions...
            </div>
          ) : subscriptions.length === 0 ? (
            <div className="text-center py-12 px-6 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-600 dark:text-neutral-300">
                <RefreshCw className="h-7 w-7" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-lg font-bold text-neutral-900 dark:text-white">No Active Recurring Subscriptions</h3>
                <p className="text-xs text-neutral-500">
                  Enable &ldquo;Subscribe &amp; Save 5%&rdquo; during checkout to automate weekly, bi-weekly, monthly, or quarterly deliveries.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setView('products')}
                className="px-5 py-2.5 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-bold text-xs rounded-xl cursor-pointer inline-flex items-center gap-1.5"
              >
                <ShoppingBag className="h-4 w-4" />
                Browse Products
              </button>
            </div>
          ) : (
            subscriptions.map((sub) => (
              <div
                key={sub.id}
                className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-neutral-950 dark:text-white">{sub.id}</span>
                      <span className="text-neutral-400">·</span>
                      <span className="font-bold uppercase text-indigo-600 dark:text-indigo-400">{sub.frequency}</span>
                      <span className="text-neutral-400">·</span>
                      <span className={`font-bold uppercase ${sub.status === 'active' ? 'text-emerald-600 dark:text-emerald-400' : sub.status === 'paused' ? 'text-amber-600' : 'text-red-500'}`}>
                        {sub.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-500 font-mono">
                      Next renewal: {new Date(sub.nextRunAt).toLocaleDateString()} · Deliveries completed: {sub.runCount} · {sub.discountPercent}% savings
                    </p>
                  </div>
                  <div className="text-right font-mono font-black text-sm text-neutral-950 dark:text-white tabular-nums">
                    {formatPrice(sub.totalAmount)}
                  </div>
                </div>

                <div className="space-y-2">
                  {sub.items.map((it, idx) => (
                    <div key={idx} className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                        {it.name} × {it.quantity}
                      </span>
                      <span className="font-mono text-neutral-500">{formatPrice(it.price * it.quantity)}</span>
                    </div>
                  ))}
                </div>

                {sub.status !== 'cancelled' && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                    <button
                      type="button"
                      disabled={runningSubId === sub.id}
                      onClick={() => handleTriggerSubNow(sub.id)}
                      className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${runningSubId === sub.id ? 'animate-spin' : ''}`} />
                      {runningSubId === sub.id ? 'Dispatching...' : 'Trigger Renewal Now'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleUpdateSubscription(sub.id, { skipNext: true })}
                      className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FastForward className="h-3.5 w-3.5" />
                      Skip Next
                    </button>

                    <button
                      type="button"
                      onClick={() => handleUpdateSubscription(sub.id, { status: sub.status === 'active' ? 'paused' : 'active' })}
                      className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      {sub.status === 'active' ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {sub.status === 'active' ? 'Pause' : 'Resume'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleUpdateSubscription(sub.id, { status: 'cancelled' })}
                      className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : orders.length === 0 ? (
        <div className="text-center py-12 px-6 bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-3xl shadow-sm space-y-6 max-w-xl mx-auto my-4">
          <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
            <div className="absolute inset-0 bg-gradient-to-tr from-amber-500/20 via-orange-500/10 to-indigo-500/20 rounded-full blur-md animate-pulse" />
            <div className="relative w-16 h-16 rounded-2xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 flex items-center justify-center text-neutral-700 dark:text-neutral-300 shadow-sm">
              <Package className="h-8 w-8 text-neutral-600 dark:text-neutral-300" />
            </div>
          </div>

          <div className="space-y-2 max-w-md mx-auto">
            <h3 className="text-xl font-bold font-sans text-neutral-900 dark:text-white tracking-tight">
              No Order History Found
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              You haven't placed any orders yet. Once you make a purchase, your shipment status, live tracking milestones, carrier details, and downloadable invoices will appear here in real time.
            </p>
          </div>

          {/* Value props list */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-left">
            <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-100 dark:border-neutral-800 text-[11px] space-y-1">
              <span className="font-bold text-neutral-900 dark:text-neutral-200 flex items-center gap-1">
                <Truck className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                Live Tracking
              </span>
              <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                Track carrier shipments and status updates step-by-step.
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-100 dark:border-neutral-800 text-[11px] space-y-1">
              <span className="font-bold text-neutral-900 dark:text-neutral-200 flex items-center gap-1">
                <Receipt className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                Digital Invoices
              </span>
              <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                Instant printable PDF invoices for every order transaction.
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-100 dark:border-neutral-800 text-[11px] space-y-1">
              <span className="font-bold text-neutral-900 dark:text-neutral-200 flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                Loyalty Rewards
              </span>
              <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                Earn tier cashback rewards and progress with every checkout.
              </p>
            </div>
          </div>

          <div className="pt-2">
            <button
              onClick={() => setView('products')}
              className="px-6 py-3 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-neutral-900 font-bold text-xs uppercase font-mono tracking-wider rounded-xl transition duration-300 inline-flex items-center gap-2 cursor-pointer shadow-lg shadow-black/10 hover:scale-[1.02] active:scale-95"
              id="btn-explore-products-orders"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Explore Products</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((ord) => {
            const isCancellable = ord.orderStatus === 'processing';
            const isHighlighted = highlightedOrderId === ord.id;
            const isMapOpen = Boolean(openMapOrderIds[ord.id]);

            return (
              <div
                key={ord.id}
                className={`bg-white dark:bg-neutral-900 border rounded-3xl p-6 shadow-md space-y-6 transition-all duration-500 ${
                  isHighlighted
                    ? 'border-emerald-500 ring-4 ring-emerald-500/20 shadow-emerald-500/10 scale-[1.01]'
                    : 'border-neutral-100 dark:border-neutral-800'
                }`}
                id={`order-block-${ord.id}`}
              >
                {/* Header detail */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-neutral-100 dark:border-neutral-800">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                    <div>
                      <span className="text-neutral-400 font-semibold block">Date Placed</span>
                      <span className="font-sans font-bold text-neutral-800 dark:text-neutral-200">
                        {new Date(ord.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <div>
                      <span className="text-neutral-400 font-semibold block">Order Ref</span>
                      <span className="font-mono font-bold text-neutral-950 dark:text-neutral-100">{ord.id}</span>
                    </div>
                    <div>
                      <span className="text-neutral-400 font-semibold block">Total Amount</span>
                      <span className="font-mono font-black text-neutral-950 dark:text-neutral-100">{formatPrice(ord.totalAmount)}</span>
                    </div>
                    <div>
                      <span className="text-neutral-400 font-semibold block">Payment</span>
                      <span className="font-sans font-bold text-neutral-800 dark:text-neutral-200">
                        {ord.paymentMethod} <span className="uppercase text-[10px] font-mono text-emerald-600 dark:text-emerald-400">({ord.paymentStatus})</span>
                      </span>
                    </div>
                    {ord.transactionId && (
                      <div>
                        <span className="text-neutral-400 font-semibold block">Transaction ID</span>
                        <span className="font-mono font-bold text-neutral-700 dark:text-neutral-300">{ord.transactionId}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setOpenMapOrderIds((prev) => ({ ...prev, [ord.id]: !prev[ord.id] }))}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        isMapOpen
                          ? 'bg-emerald-600 text-white'
                          : 'border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200'
                      }`}
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{isMapOpen ? 'Hide Route Map' : 'Live Route Map'}</span>
                    </button>

                    {ord.trackingNumber && (
                      <button
                        onClick={() => handleTrackViaEnvia(ord)}
                        disabled={trackingLookupId === ord.id}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer disabled:opacity-50"
                      >
                        <Truck className="h-3.5 w-3.5" />
                        <span>{trackingLookupId === ord.id ? 'Tracking...' : 'Track via Envia'}</span>
                      </button>
                    )}

                    {(user?.role === 'seller' || user?.role === 'admin') && (
                      <button
                        onClick={() => handleSimulateBackendUpdate(ord.id)}
                        disabled={simulatingId === ord.id}
                        title="Test live backend order status change trigger"
                        className="px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${simulatingId === ord.id ? 'animate-spin' : ''}`} />
                        <span>Simulate Update</span>
                      </button>
                    )}

                    <button
                      onClick={() => setSelectedInvoiceOrder(ord)}
                      className="flex-1 sm:flex-initial px-3 py-1.5 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      Invoice Slip
                    </button>

                    {ord.orderStatus === 'delivered' && !ord.reversePickup && (
                      <button
                        type="button"
                        onClick={() => setOpenReturnOrderId(openReturnOrderId === ord.id ? null : ord.id)}
                        className="px-3 py-1.5 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Auto Return Pickup
                      </button>
                    )}

                    {isCancellable && (
                      <button
                        onClick={() => handleCancelOrderClick(ord.id)}
                        className="flex-1 sm:flex-initial px-3 py-1.5 border border-red-100 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel Order
                      </button>
                    )}
                  </div>
                </div>

                {/* Visual Order Progress Bar */}
                <OrderProgressBar order={ord} />

                {/* Interactive Live Google Maps Tracking Panel (#14) */}
                {isMapOpen && <LiveTrackingMap order={ord} />}

                {/* Delivery OTP Security Handoff Panel (#16) */}
                {ord.deliveryOtp && ord.orderStatus !== 'cancelled' && (
                  <div className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-800/40 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 font-bold text-neutral-900 dark:text-white">
                        <KeyRound className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Buyer Delivery OTP:</span>
                        <span className="font-mono text-sm font-black tracking-widest text-emerald-700 dark:text-emerald-300 tabular-nums">
                          {ord.deliveryOtp}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(ord.deliveryOtp || '');
                            showToast({ type: 'info', title: 'OTP Copied', message: `Delivery OTP ${ord.deliveryOtp} copied.` });
                          }}
                          className="p-1 rounded hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-500 cursor-pointer"
                          title="Copy OTP"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="text-[11px] text-neutral-500">
                        {ord.deliveryOtpVerified
                          ? `Verified on ${ord.deliveryOtpVerifiedAt ? new Date(ord.deliveryOtpVerifiedAt).toLocaleString() : 'delivery'}`
                          : 'Share this 6-digit PIN with your courier at doorstep handoff to complete verified delivery.'}
                      </p>
                    </div>

                    {!ord.deliveryOtpVerified && ord.orderStatus !== 'delivered' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="text"
                          maxLength={6}
                          value={otpInputs[ord.id] || ''}
                          onChange={(e) => setOtpInputs((prev) => ({ ...prev, [ord.id]: e.target.value.replace(/\D/g, '') }))}
                          placeholder="Enter 6-digit OTP"
                          className="w-36 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono text-xs tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={verifyingOtpId === ord.id}
                          onClick={() => handleVerifyOtp(ord.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                        >
                          {verifyingOtpId === ord.id ? 'Verifying...' : 'Verify Delivery'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Automatic Return Pickup Scheduler Form (#17) */}
                {openReturnOrderId === ord.id && ord.orderStatus === 'delivered' && !ord.reversePickup && (
                  <div className="p-4 rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 space-y-3 text-xs">
                    <h4 className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                      <RotateCcw className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      Schedule Automatic Reverse Pickup (PIN {ord.shippingAddress?.postalCode || '110001'})
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-400 mb-1">Return Reason</label>
                        <select
                          value={returnReason}
                          onChange={(e) => setReturnReason(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
                        >
                          <option value="Size / Fit Issue">Size / Fit Issue</option>
                          <option value="Damaged or Defective Item">Damaged or Defective Item</option>
                          <option value="Wrong Product Delivered">Wrong Product Delivered</option>
                          <option value="Quality Not As Expected">Quality Not As Expected</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-400 mb-1">Doorstep Pickup Slot</label>
                        <select
                          value={returnSlot}
                          onChange={(e) => setReturnSlot(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
                        >
                          <option value="Tomorrow 10:00 AM – 1:00 PM">Tomorrow 10:00 AM – 1:00 PM</option>
                          <option value="Tomorrow 2:00 PM – 6:00 PM">Tomorrow 2:00 PM – 6:00 PM</option>
                          <option value="Day After 10:00 AM – 1:00 PM">Day After 10:00 AM – 1:00 PM</option>
                        </select>
                      </div>
                    </div>
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400 flex items-center gap-1.5">
                          <ImageIcon className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                          Return Proof Photos (Optional · JPG, PNG, WebP · Max 4 photos, 5 MB each)
                        </label>
                        <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-[11px] font-bold cursor-pointer">
                          <Upload className="h-3.5 w-3.5" />
                          {uploadingReturnImagesId === ord.id ? 'Validating...' : 'Upload Photos'}
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                            multiple
                            disabled={uploadingReturnImagesId === ord.id || (returnImagesByOrder[ord.id]?.length || 0) >= 4}
                            onChange={(e) => {
                              handleReturnImagesSelect(ord.id, e.target.files);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>

                      {returnImageErrorByOrder[ord.id] && (
                        <p className="text-[11px] text-red-600 dark:text-red-400 font-medium">
                          {returnImageErrorByOrder[ord.id]}
                        </p>
                      )}

                      {returnImagesByOrder[ord.id] && returnImagesByOrder[ord.id].length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {returnImagesByOrder[ord.id].map((imgUrl, idx) => (
                            <div key={idx} className="relative group">
                              <img
                                src={resolveImageUrl(imgUrl, { kind: 'product', label: `Return ${idx + 1}` })}
                                alt={`Uploaded return proof ${idx + 1}`}
                                className="h-14 w-14 rounded-lg object-cover border border-amber-300 dark:border-amber-700"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setReturnImagesByOrder((prev) => ({
                                    ...prev,
                                    [ord.id]: (prev[ord.id] || []).filter((_, i) => i !== idx),
                                  }))
                                }
                                className="absolute -top-1.5 -right-1.5 p-0.5 rounded-full bg-red-600 text-white shadow cursor-pointer"
                                title="Remove photo"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setOpenReturnOrderId(null)}
                        className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={schedulingReturnId === ord.id || uploadingReturnImagesId === ord.id}
                        onClick={() => handleScheduleAutoReturn(ord)}
                        className="px-4 py-1.5 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-bold text-xs cursor-pointer disabled:opacity-50"
                      >
                        {schedulingReturnId === ord.id ? 'Booking Courier...' : 'Confirm Auto Return Pickup'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Envia Live Tracking Panel */}
                {enviaTrackingByOrder[ord.id] && (
                  <div className="bg-indigo-50/70 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800/60 rounded-2xl p-4 text-xs space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Truck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        <span className="font-bold text-indigo-950 dark:text-indigo-100">
                          Envia Tracking: {enviaTrackingByOrder[ord.id].status}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-mono text-[10px] uppercase">
                          {enviaTrackingByOrder[ord.id].carrier}
                        </span>
                      </div>
                      {enviaTrackingByOrder[ord.id].trackUrl && /^https?:\/\//i.test(enviaTrackingByOrder[ord.id].trackUrl) && (
                        <a
                          href={enviaTrackingByOrder[ord.id].trackUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          Open on Envia
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                    <p className="text-[11px] text-indigo-900/80 dark:text-indigo-200/80">
                      {enviaTrackingByOrder[ord.id].statusDescription}
                    </p>
                    <div className="space-y-1.5 pt-1">
                      {(enviaTrackingByOrder[ord.id].events || []).map((ev: any, idx: number) => (
                        <div key={idx} className="flex items-start justify-between gap-3 text-[11px] border-t border-indigo-200/50 dark:border-indigo-800/40 pt-1.5">
                          <div>
                            <span className="font-bold text-neutral-800 dark:text-neutral-200">{ev.status}</span>
                            <span className="text-neutral-500 dark:text-neutral-400"> — {ev.description}</span>
                          </div>
                          <span className="text-[10px] font-mono text-neutral-400 shrink-0">
                            {ev.location} • {new Date(ev.timestamp).toLocaleDateString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Items detail list */}
                <div className="space-y-3 pt-2">
                  {ord.items.map((item, iIdx) => (
                    <div key={iIdx} className="flex gap-4 text-xs items-center justify-between">
                      <div className="flex gap-3 items-center">
                        <img
                          src={resolveImageUrl(item.image, { kind: 'product', label: item.name })}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const fallback = getFallbackImage({ kind: 'product', label: item.name });
                            if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                          }}
                          className="h-12 w-12 rounded-lg object-cover"
                        />
                        <div>
                          <h4 className="font-bold text-neutral-900 dark:text-neutral-100">{item.name}</h4>
                          {Object.entries(item.variant).map(([k, v]) => (
                            <span key={k} className="inline-block text-[9px] text-neutral-400 font-mono font-bold mr-2">{k}: {v}</span>
                          ))}
                          <span className="block text-[10px] text-neutral-400 mt-0.5">Quantity: {item.quantity}</span>
                        </div>
                      </div>
                      <span className="font-mono font-bold text-neutral-950 dark:text-neutral-100">{formatPrice(item.price * item.quantity)}</span>
                    </div>
                  ))}
                </div>

                {/* Status description tracking history bubbles */}
                <div className="bg-neutral-50 dark:bg-neutral-800/40 p-4 rounded-2xl border border-neutral-100 dark:border-neutral-800/60 text-xs space-y-2">
                  <span className="block font-bold text-neutral-800 dark:text-neutral-200">Logistics Milestones</span>
                  <div className="space-y-2 max-h-[120px] overflow-y-auto">
                    {ord.trackingHistory.map((hist, hIdx) => (
                      <div key={hIdx} className="flex gap-2 items-start text-[11px]">
                        <Clock className="h-3.5 w-3.5 text-neutral-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold text-neutral-700 dark:text-neutral-300">
                            {hist.status} — <span className="font-medium text-neutral-400">{new Date(hist.date).toLocaleString()}</span>
                          </p>
                          <p className="text-neutral-500 mt-0.5">{hist.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* PRINTABLE DIGITAL INVOICE DIALOG SLIP */}
      {selectedInvoiceOrder && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white text-neutral-950 p-8 rounded-2xl w-full max-w-lg shadow-2xl space-y-6 relative border border-neutral-200 font-sans">
            
            {/* Invoice brand logo header */}
            <div className="flex justify-between items-start border-b border-neutral-200 pb-4">
              <div>
                <div className="bg-neutral-950 text-white px-2 py-0.5 rounded font-mono font-bold tracking-widest text-sm w-fit">
                  APEX CRAFT
                </div>
                <p className="text-[10px] text-neutral-400 mt-1 uppercase tracking-wider font-mono font-bold">Tax Invoice Receipt</p>
              </div>
              <div className="text-right text-[11px] text-neutral-500">
                <p className="font-bold">Date: {new Date(selectedInvoiceOrder.createdAt).toLocaleDateString()}</p>
                <p>Order Ref: {selectedInvoiceOrder.id}</p>
                <p>Payment: {selectedInvoiceOrder.paymentMethod} ({selectedInvoiceOrder.paymentStatus.toUpperCase()})</p>
                {selectedInvoiceOrder.transactionId && (
                  <p className="font-mono text-[10px]">Txn: {selectedInvoiceOrder.transactionId}</p>
                )}
              </div>
            </div>

            {/* Address rows */}
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="font-semibold text-neutral-400 block mb-1">Billing Supplier</span>
                <p className="font-bold">AWF Operations Center</p>
                <p className="text-neutral-500">100 Innovation Way, Suite 400</p>
                <p className="text-neutral-500">San Francisco, CA 94107</p>
              </div>
              <div>
                <span className="font-semibold text-neutral-400 block mb-1">Recipient Destination</span>
                <p className="font-bold">{selectedInvoiceOrder.shippingAddress.name}</p>
                <p className="text-neutral-500">{selectedInvoiceOrder.shippingAddress.street}</p>
                <p className="text-neutral-500">{selectedInvoiceOrder.shippingAddress.city}, {selectedInvoiceOrder.shippingAddress.state} {selectedInvoiceOrder.shippingAddress.postalCode}</p>
              </div>
            </div>

            {/* Items summary */}
            <div className="border-t border-neutral-200 pt-4 space-y-2">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-neutral-100 text-neutral-400 font-mono text-[10px] uppercase">
                    <th className="py-2">Item Description</th>
                    <th className="py-2 text-center">Qty</th>
                    <th className="py-2 text-right">Unit Price</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedInvoiceOrder.items.map((item, iIdx) => (
                    <tr key={iIdx} className="border-b border-neutral-100">
                      <td className="py-2">
                        <p className="font-bold">{item.name}</p>
                        {Object.entries(item.variant).map(([k,v]) => (
                          <span key={k} className="text-[9px] text-neutral-400 mr-2 uppercase font-mono">{k}: {v}</span>
                        ))}
                      </td>
                      <td className="py-2 text-center font-mono">{item.quantity}</td>
                      <td className="py-2 text-right font-mono">{formatPrice(item.price)}</td>
                      <td className="py-2 text-right font-mono font-bold">{formatPrice(item.price * item.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Financial breakdown */}
            <div className="border-t border-neutral-200 pt-4 text-xs flex justify-end">
              <div className="w-1/2 space-y-1.5 text-neutral-500">
                {selectedInvoiceOrder.discountAmount > 0 && (
                  <div className="flex justify-between text-red-500 font-semibold">
                    <span>Discount Applied</span>
                    <span className="font-mono">- {formatPrice(selectedInvoiceOrder.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Shipping Cost</span>
                  <span className="font-mono font-bold text-neutral-950">{selectedInvoiceOrder.shippingCost === 0 ? 'FREE' : formatPrice(selectedInvoiceOrder.shippingCost)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Est. Tax (8.5%)</span>
                  <span className="font-mono font-bold text-neutral-950">{formatPrice(selectedInvoiceOrder.taxAmount)}</span>
                </div>
                <div className="border-t border-neutral-200 pt-2 flex justify-between font-black text-neutral-950 text-sm">
                  <span>Authorized Total</span>
                  <span className="font-mono">{formatPrice(selectedInvoiceOrder.totalAmount)}</span>
                </div>
              </div>
            </div>

            {/* Print trigger actions */}
            <div className="flex gap-2 pt-4">
              <button
                onClick={() => window.print()}
                className="flex-1 py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-bold rounded-lg cursor-pointer transition"
              >
                Print PDF Invoice
              </button>
              <button
                onClick={() => setSelectedInvoiceOrder(null)}
                className="flex-1 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-bold rounded-lg cursor-pointer transition"
              >
                Close Slip
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Order Status Toast Notifications Floating Container */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-3 max-w-sm w-full px-4 pointer-events-none" id="order-toast-notifications">
        {toasts.map((toast) => {
          const isDelivered = toast.newStatus === 'delivered';
          const isShipped = toast.newStatus === 'shipped';
          const isCancelled = toast.newStatus === 'cancelled';

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto p-4 rounded-2xl shadow-2xl border backdrop-blur-md transition-all duration-300 transform translate-y-0 flex gap-3 items-start animate-in fade-in slide-in-from-bottom-5 ${
                isDelivered
                  ? 'bg-emerald-950/95 text-emerald-100 border-emerald-500/50 shadow-emerald-950/50'
                  : isShipped
                  ? 'bg-blue-950/95 text-blue-100 border-blue-500/50 shadow-blue-950/50'
                  : isCancelled
                  ? 'bg-red-950/95 text-red-100 border-red-500/50 shadow-red-950/50'
                  : 'bg-neutral-900/95 text-neutral-100 border-amber-500/50 shadow-black/80'
              }`}
            >
              <div className={`p-2 rounded-xl shrink-0 ${
                isDelivered ? 'bg-emerald-500/20 text-emerald-400' :
                isShipped ? 'bg-blue-500/20 text-blue-400' :
                isCancelled ? 'bg-red-500/20 text-red-400' : 'bg-amber-500/20 text-amber-400'
              }`}>
                {isDelivered ? <Home className="h-5 w-5" /> :
                 isShipped ? <Truck className="h-5 w-5" /> :
                 isCancelled ? <XCircle className="h-5 w-5" /> : <Package className="h-5 w-5" />}
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1">
                    <Bell className="h-3 w-3 animate-pulse text-amber-400" />
                    Live Backend Event
                  </span>
                  <span className="text-[10px] opacity-60 font-mono">
                    {new Date(toast.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                </div>

                <p className="text-xs font-bold leading-snug">
                  {toast.message}
                </p>

                <div className="flex items-center gap-2 pt-1 text-[11px]">
                  <span className="opacity-75 font-mono text-[10px]">
                    Ref: #{toast.orderId.slice(-6).toUpperCase()}
                  </span>
                  <span>•</span>
                  <button
                    onClick={() => {
                      const el = document.getElementById(`order-block-${toast.orderId}`);
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    className="text-amber-300 hover:text-amber-200 underline font-bold flex items-center gap-0.5 cursor-pointer"
                  >
                    View Card
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <button
                onClick={() => removeToast(toast.id)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg transition cursor-pointer"
                title="Dismiss"
              >
                <XCircle className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

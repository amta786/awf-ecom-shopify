/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Address, Order } from '../types';

const LOCAL_ORDERS_CACHE_KEY = 'awf_orders_cache_v1';

function loadCachedOrders(): Order[] {
  try {
    const raw = localStorage.getItem(LOCAL_ORDERS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCachedOrders(orders: Order[]): void {
  try {
    localStorage.setItem(LOCAL_ORDERS_CACHE_KEY, JSON.stringify(orders.slice(0, 100)));
  } catch {
    // Ignore storage quota errors
  }
}

export function cacheOrderRecord(order: Order): void {
  if (!order || !order.id) return;
  const list = loadCachedOrders();
  const idx = list.findIndex((o) => o.id === order.id);
  if (idx === -1) {
    list.unshift(order);
  } else {
    list[idx] = { ...list[idx], ...order };
  }
  saveCachedOrders(list);
}

export function getCachedOrders(userId?: string | null): Order[] {
  const list = loadCachedOrders();
  if (!userId) return list;
  return list.filter((o) => o.userId === userId || !o.userId);
}

export function createFallbackPaymentOrder(input: {
  gateway: 'stripe' | 'razorpay' | 'paypal';
  items: any[];
  shippingAddress: Address;
  billingAddress?: Address;
  userId?: string | null;
  guestEmail?: string;
  currency: string;
  couponCode?: string | null;
  shippingCost: number;
  shippingCarrier?: string;
  shippingService?: string;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
}): { orderId: string; paymentOrder: any } {
  const orderId = `orde_loc_${Math.random().toString(36).substring(2, 11)}`;
  const isINR = input.currency === 'INR';
  const rzpAmount = isINR ? (input.totalAmount || 1) : Number(((input.totalAmount || 1) * 83.5).toFixed(2));

  const paymentOrder =
    input.gateway === 'razorpay'
      ? {
          id: `order_mock_${Math.random().toString(36).substring(2, 14)}`,
          amount: rzpAmount,
          currency: 'INR',
          gateway: 'razorpay' as const,
          mode: 'sandbox' as const,
        }
      : input.gateway === 'paypal'
        ? {
            id: `EC-${Math.random().toString(36).substring(2, 16).toUpperCase()}`,
            amount: input.totalAmount,
            currency: input.currency || 'USD',
            gateway: 'paypal' as const,
            mode: 'sandbox' as const,
          }
        : {
            id: `pi_${Math.random().toString(36).substring(2, 15)}`,
            amount: input.totalAmount,
            currency: (input.currency || 'USD').toLowerCase(),
            gateway: 'stripe' as const,
            clientSecret: `pi_secret_${Math.random().toString(36).substring(2, 15)}`,
            mode: 'sandbox' as const,
          };

  const now = new Date().toISOString();
  const order: Order = {
    id: orderId,
    userId: input.userId || null,
    guestEmail: input.guestEmail,
    currency: input.currency || 'USD',
    items: input.items,
    shippingAddress: input.shippingAddress,
    billingAddress: input.billingAddress || input.shippingAddress,
    paymentMethod:
      input.gateway === 'stripe'
        ? 'Stripe Credit Card'
        : input.gateway === 'razorpay'
          ? 'Razorpay UPI/Card'
          : 'PayPal Secure Wallet',
    paymentStatus: 'pending',
    orderStatus: 'processing',
    couponApplied: input.couponCode || null,
    discountAmount: Number(input.discountAmount) || 0,
    taxAmount: Number(input.taxAmount) || 0,
    shippingCost: Number(input.shippingCost) || 0,
    totalAmount: Number(input.totalAmount) || 0,
    stockDeducted: true,
    gatewayOrderId: paymentOrder.id,
    paymentMode: 'sandbox',
    shippingCarrier: input.shippingCarrier,
    shippingService: input.shippingService,
    trackingNumber: null,
    trackingCarrier: input.shippingCarrier || null,
    trackingHistory: [
      {
        status: 'Processing',
        date: now,
        description: 'Order created, item stock reserved and awaiting payment verification.',
      },
    ],
    createdAt: now,
  };

  cacheOrderRecord(order);
  return { orderId, paymentOrder };
}

export function verifyFallbackPayment(input: {
  orderId: string;
  paymentId: string;
  signature: string;
  gateway: 'stripe' | 'razorpay' | 'paypal';
}): {
  success: boolean;
  message: string;
  orderId: string;
  transactionId?: string | null;
  trackingNumber?: string;
  trackingCarrier?: string;
  code?: string;
  stockRestored?: boolean;
} {
  const existing = loadCachedOrders().find((o) => o.id === input.orderId);
  const now = new Date().toISOString();

  if (input.signature === 'sig_fail' || input.signature?.toLowerCase().includes('fail')) {
    if (existing) {
      cacheOrderRecord({
        ...existing,
        paymentStatus: 'failed',
        stockDeducted: false,
        trackingHistory: [
          {
            status: 'Payment Failed',
            date: now,
            description: 'Simulated payment decline triggered. Item stock restored.',
          },
          ...(existing.trackingHistory || []),
        ],
      });
    }
    return {
      success: false,
      code: 'SIMULATED_FAILURE',
      stockRestored: true,
      orderId: input.orderId,
      message: 'Payment signature verification failed. Item stock restored.',
    };
  }

  const carrierSlug = (existing?.shippingCarrier || existing?.trackingCarrier || 'fedex').toUpperCase();
  const carrierCode = carrierSlug.slice(0, 3);
  const carrierLabel = `${carrierSlug === 'USPS' ? 'USPS' : carrierSlug === 'UPS' ? 'UPS' : carrierSlug === 'DHL' ? 'DHL' : 'FedEx'} (Envia)`;
  const trackingNumber = `ENV-${carrierCode}-${Math.floor(10000000 + Math.random() * 89999999)}`;
  const transactionId =
    input.paymentId ||
    (input.gateway === 'razorpay'
      ? `pay_${Math.random().toString(36).substring(2, 14)}`
      : input.gateway === 'paypal'
        ? `PAYID-${Math.random().toString(36).substring(2, 14).toUpperCase()}`
        : `ch_${Math.random().toString(36).substring(2, 12)}`);

  if (existing) {
    cacheOrderRecord({
      ...existing,
      paymentStatus: 'paid',
      transactionId,
      stockDeducted: true,
      trackingCarrier: carrierLabel,
      trackingNumber,
      trackingHistory: [
        {
          status: 'Payment Verified',
          date: now,
          description: `Payment successfully captured. Envia shipment #${trackingNumber} prepared (${carrierLabel}).`,
        },
        ...(existing.trackingHistory || []),
      ],
    });
  }

  return {
    success: true,
    message: 'Payment successfully captured and verified.',
    orderId: input.orderId,
    transactionId,
    trackingNumber,
    trackingCarrier: carrierLabel,
  };
}

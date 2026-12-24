/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { Product, Address, Coupon, CourierSelectionStrategy, SubscriptionFrequency } from '../types';
import {
  MapPin,
  Truck,
  CreditCard,
  Shield,
  CheckCircle,
  Package,
  ArrowRight,
  ArrowLeft,
  Cpu,
  Zap,
  QrCode,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  Info,
  Scale,
  Building2,
  Banknote,
  Search,
  RefreshCw,
  KeyRound,
  Star,
} from 'lucide-react';
import { getAccessToken, googleSignIn, saveOrderToSheet, logoutGoogle } from '../services/googleSheets.service';
import { parseJsonOrNull, parseJsonSafe, formatHttpStatus } from '../utils/safeJson';
import { getFallbackImage, resolveImageUrl } from '../utils/imageFallback';
import { findFallbackProductById } from '../data/fallbackCatalog';
import { cacheOrderRecord } from '../data/fallbackOrders';
import { addGuestOrderToken } from '../utils/apiBase';

const INR_PER_USD = 83.5;

interface PincodeCheckResult {
  success: boolean;
  valid: boolean;
  serviceable: boolean;
  pincode: string;
  serviceStatus: string;
  message: string;
  city?: string;
  district?: string;
  state?: string;
  region?: string;
  zoneCode?: string;
  prepaidAvailable?: boolean;
  codAvailable?: boolean;
  reversePickupAvailable?: boolean;
  estimatedDaysMin?: number;
  estimatedDaysMax?: number;
  estimatedDeliveryDate?: string;
  availableCouriers?: Array<{
    courierCode: string;
    courierName: string;
    codSupported?: boolean;
    estimatedDays?: number;
  }>;
  courierCode?: string;
  courierName?: string;
}

interface CourierQuoteComparison {
  courierCode: string;
  courierName: string;
  serviceable: boolean;
  codSupported: boolean;
  reversePickupSupported: boolean;
  freightCharge: number;
  codCharge: number;
  gstAmount: number;
  totalCharge: number;
  estimatedDays: number;
  estimatedDeliveryDate: string;
  reliabilityScore: number;
  rtoRiskPercent: number;
  combinedScore: number;
  pricingSource: string;
  liveApiRate: boolean;
  selectionBadge?: 'AUTO_SELECTED' | 'BEST_PRICE' | 'FASTEST';
  selectionReason?: string;
}

interface IndianShippingQuote {
  success: boolean;
  calculationId?: string;
  serviceStatus?: string;
  message?: string;
  pickupPincode?: string;
  deliveryPincode?: string;
  zoneCode?: string;
  city?: string;
  district?: string;
  state?: string;
  shippingMethod: string;
  paymentMethod: string;
  selectionStrategy?: CourierSelectionStrategy;
  autoSelectedReason?: string;
  recommendedCourierCode: string;
  recommendedCourierName: string;
  courierQuotes?: CourierQuoteComparison[];
  volumetricDivisor: number;
  totalActualWeightKg: number;
  totalVolumetricWeightKg: number;
  totalChargeableWeightKg: number;
  baseRate: number;
  additionalWeightCharge: number;
  codCharges: number;
  fuelSurcharge: number;
  remoteAreaSurcharge: number;
  otherFees: number;
  freeShippingDiscount: number;
  taxableSubtotal: number;
  gstPercent: number;
  gstAmount: number;
  finalShippingCharge: number;
  freeShippingThreshold: number;
  freeShippingQualified: boolean;
  estimatedDays: number;
  estimatedDeliveryDate?: string;
  liveCourierRatesUsed?: boolean;
  estimatedFallback?: boolean;
  pricingSource?: string;
  warehouseShipments?: Array<{
    warehouseId: string;
    warehouseName: string;
    pickupPincode: string;
    deliveryPincode: string;
    skus: string[];
    actualWeightKg: number;
    volumetricWeightKg: number;
    chargeableWeightKg: number;
    totalCharge: number;
    courierCode: string;
    courierName: string;
    estimatedDeliveryDate?: string;
  }>;
  availableMethods?: Array<{
    methodCode: string;
    methodName: string;
    description: string;
    finalCharge: number;
    estimatedDaysMin: number;
    estimatedDaysMax: number;
    estimatedDeliveryDate?: string;
    freeShippingApplied: boolean;
    available: boolean;
    cutoffLabel?: string;
    deliveryWindowLabel?: string;
    unavailableReason?: string | null;
  }>;
}

export const CheckoutModal: React.FC = () => {
  const {
    cart,
    user,
    currency,
    formatPrice,
    clearCart,
    setView,
    showToast,
    t,
  } = useApp();

  const [step, setStep] = useState<1 | 2 | 3>(1); // 1: Address, 2: Delivery, 3: Payment
  const [products, setProducts] = useState<Record<string, Product>>({});
  const [coupon, setCoupon] = useState<Coupon | null>(null);

  // Address Details Form
  const initialAddr = user?.addresses?.[0];
  const [contactEmail, setContactEmail] = useState<string>(user?.email || '');
  const [deliveryInstructions, setDeliveryInstructions] = useState<string>('');
  const [shippingAddress, setShippingAddress] = useState<Address>({
    id: initialAddr?.id || '',
    name: initialAddr?.name || user?.name || '',
    street: initialAddr?.street || '',
    city: initialAddr?.city || '',
    state: initialAddr?.state || '',
    postalCode: initialAddr?.postalCode || '',
    country: initialAddr?.country || 'India',
    phone: initialAddr?.phone || user?.phone || '',
    type: 'shipping',
  });
  const [sameAsShippingBilling, setSameAsShippingBilling] = useState<boolean>(true);
  const [billingAddress, setBillingAddress] = useState<Address>({
    id: '',
    name: user?.name || '',
    street: '',
    city: '',
    state: '',
    postalCode: '',
    country: initialAddr?.country || 'India',
    phone: user?.phone || '',
    type: 'billing',
  });

  // Indian PIN Code Serviceability & Centralized Shipping State
  const [pincodeChecking, setPincodeChecking] = useState<boolean>(false);
  const [pincodeResult, setPincodeResult] = useState<PincodeCheckResult | null>(null);
  const [pincodeError, setPincodeError] = useState<string | null>(null);
  const [indianShipmentMethod, setIndianShipmentMethod] = useState<string>('STANDARD');
  const [indianPaymentMode, setIndianPaymentMode] = useState<'prepaid' | 'cod'>('prepaid');
  const [selectionStrategy, setSelectionStrategy] = useState<CourierSelectionStrategy>('BALANCED');
  const [preferredCourierCode, setPreferredCourierCode] = useState<string | undefined>(undefined);
  const [indianQuote, setIndianQuote] = useState<IndianShippingQuote | null>(null);
  const [indianQuoteLoading, setIndianQuoteLoading] = useState<boolean>(false);

  // Recurring Subscription Order State (#11)
  const [isSubscription, setIsSubscription] = useState<boolean>(false);
  const [subscriptionFrequency, setSubscriptionFrequency] = useState<SubscriptionFrequency>('monthly');

  // Carrier Config (Envia Shipping for non-Indian addresses)
  const [selectedCarrier, setSelectedCarrier] = useState<string>('usps');
  const [selectedService, setSelectedService] = useState<string>('ground_advantage');
  const [shippingCost, setShippingCost] = useState(5.99);
  const [carrierDays, setCarrierDays] = useState('3-5 Business Days');
  const [enviaRates, setEnviaRates] = useState<any[]>([]);
  const [enviaRatesLoading, setEnviaRatesLoading] = useState(false);

  // Payment Selection
  const [paymentGateway, setPaymentGateway] = useState<'stripe' | 'razorpay' | 'paypal' | 'cod'>('razorpay');
  const [razorpayMethod, setRazorpayMethod] = useState<'qr' | 'upi_id' | 'sdk'>('qr');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [upiId, setUpiId] = useState('');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [showSandboxTestTools, setShowSandboxTestTools] = useState(false);

  // Statuses
  const [loading, setLoading] = useState(false);
  const [verifyingStatus, setVerifyingStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingRetryContext, setPendingRetryContext] = useState<{
    verifyPayload: {
      orderId: string;
      paymentId: string;
      razorpayOrderId?: string;
      signature: string;
      gateway: 'stripe' | 'razorpay' | 'paypal';
    };
    itemsData: any[];
    orderSnapshot?: any;
  } | null>(null);
  const [completedOrder, setCompletedOrder] = useState<any | null>(null);

  // Google Sheets state
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const [isSavingToSheet, setIsSavingToSheet] = useState(false);
  const [saveSheetError, setSaveSheetError] = useState<string | null>(null);
  const [savedSheetId, setSavedSheetId] = useState<string | null>(null);

  // NVIDIA Vultr AI Cart Intelligence State
  const [aiCartAdvice, setAiCartAdvice] = useState<any>(null);
  const [aiCartLoading, setAiCartLoading] = useState(false);

  const cleanPin = shippingAddress.postalCode.trim();
  const isSixDigitIndianPin = /^[1-9][0-9]{5}$/.test(cleanPin);
  const isIndianCheckout = shippingAddress.country.toLowerCase().includes('india') || isSixDigitIndianPin;

  // Fetch NVIDIA Vultr AI Cart Intelligence once product metadata is ready
  useEffect(() => {
    if (cart.length === 0) return;
    let cancelled = false;
    setAiCartLoading(true);

    const itemNames = cart
      .map((i) => {
        const p = products[i.productId];
        return p ? p.name : i.productId;
      })
      .filter(Boolean);

    fetch('/api/vultr-inference/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: `Analyze customer cart during purchase: Items = [${itemNames.join(', ')}]. Provide brief 2-sentence optimization advice on why this combination is great, and suggest 1 complementary accessory to add.`,
      }),
    })
      .then((res) => (res.ok ? parseJsonOrNull(res) : null))
      .then((data) => {
        if (!cancelled && data) setAiCartAdvice(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setAiCartLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [cart]);

  // Check Google connection status on mount
  useEffect(() => {
    getAccessToken().then((token) => {
      setIsGoogleConnected(!!token);
    });
  }, []);

  // Load active metadata
  useEffect(() => {
    if (cart.length === 0) return;
    let cancelled = false;

    const ids: string[] = Array.from(new Set<string>(cart.map((i) => String(i.productId))));
    Promise.all(
      ids.map((id) =>
        fetch(`/api/products/${encodeURIComponent(id)}`, { cache: 'no-store' })
          .then((res) => (res.ok ? parseJsonOrNull<Product>(res) : null))
          .catch(() => null)
          .then((prod) => prod || findFallbackProductById(id))
      )
    )
      .then((prods: (Product | null)[]) => {
        if (cancelled) return;
        const prodMap: Record<string, Product> = {};
        prods.forEach((p) => {
          if (p && p.id) prodMap[p.id] = p;
        });
        setProducts(prodMap);
      })
      .catch((e) => {
        if (!cancelled) console.warn('Failed to load checkout product metadata:', e);
      });

    const cachedCoupon = localStorage.getItem('eco_applied_coupon');
    if (cachedCoupon) {
      try {
        setCoupon(JSON.parse(cachedCoupon));
      } catch {}
    }

    return () => {
      cancelled = true;
    };
  }, [cart]);

  // Financial Summary Breakdown (USD base matching AppContext.formatPrice)
  const subtotal = useMemo(
    () =>
      cart.reduce((sum, item) => {
        const prod = products[item.productId];
        if (!prod) return sum;
        const finalPrice = item.customPrice !== undefined ? item.customPrice : prod.price * (1 - prod.discount / 100);
        return sum + finalPrice * item.quantity;
      }, 0),
    [cart, products]
  );

  let couponDiscount = 0;
  if (coupon) {
    if (coupon.type === 'percentage') {
      couponDiscount = (subtotal * coupon.value) / 100;
    } else if (coupon.type === 'flat') {
      couponDiscount = Math.min(subtotal, coupon.value);
    }
  }
  const subscriptionDiscount = isSubscription ? Number(((subtotal - couponDiscount) * 0.05).toFixed(2)) : 0;
  const discountAmount = Number((couponDiscount + subscriptionDiscount).toFixed(2));

  const taxAmount = (subtotal - discountAmount) * 0.085;
  const finalTotal = subtotal - discountAmount + taxAmount + shippingCost;

  // Build item specs for centralized Indian shipping calculator
  const shippingItemsPayload = useMemo(
    () =>
      cart.map((item) => {
        const prod = products[item.productId];
        const dims = String(prod?.shippingInfo?.dimensions || '20x15x10')
          .split(/[x×]/i)
          .map((v) => parseFloat(v.trim()))
          .filter((n) => !Number.isNaN(n) && n > 0);
        const unitPriceUsd = item.customPrice !== undefined ? item.customPrice : prod ? prod.price * (1 - prod.discount / 100) : 10;
        return {
          productId: item.productId,
          sku: prod?.sku || item.productId,
          category: prod?.category || 'General',
          quantity: Math.max(1, item.quantity),
          weightKg: Math.max(0.1, Number(prod?.shippingInfo?.weight) || 0.8),
          lengthCm: dims[0] || 20,
          widthCm: dims[1] || 15,
          heightCm: dims[2] || 10,
          price: Number((unitPriceUsd * INR_PER_USD).toFixed(2)),
        };
      }),
    [cart, products]
  );

  const handleCheckPincode = useCallback(
    async (pinOverride?: string) => {
      const targetPin = (pinOverride ?? shippingAddress.postalCode).trim();
      setPincodeError(null);
      if (!/^[1-9][0-9]{5}$/.test(targetPin)) {
        setPincodeResult(null);
        setPincodeError('Enter a valid 6-digit Indian PIN code (e.g., 110001, 500001, 400001).');
        return null;
      }

      setPincodeChecking(true);
      try {
        const totalWeightKg = shippingItemsPayload.reduce((acc, i) => acc + i.weightKg * i.quantity, 0) || 1;
        const res = await fetch('/api/shipping/check-pincode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pincode: targetPin,
            paymentMethod: indianPaymentMode,
            weightKg: Number(totalWeightKg.toFixed(2)),
          }),
        });
        const data = await parseJsonSafe<PincodeCheckResult>(res, null as any);
        if (!data) {
          setPincodeError('Unable to check PIN code serviceability right now.');
          return null;
        }
        setPincodeResult(data);
        if (data.valid && data.city && data.state) {
          setShippingAddress((prev) => ({
            ...prev,
            city: data.city || prev.city,
            state: data.state || prev.state,
            country: 'India',
          }));
        }
        if (data.codAvailable === false && indianPaymentMode === 'cod') {
          setIndianPaymentMode('prepaid');
          if (paymentGateway === 'cod') setPaymentGateway('razorpay');
        }
        return data;
      } catch (err: any) {
        setPincodeError(err?.message || 'PIN code validation request failed.');
        return null;
      } finally {
        setPincodeChecking(false);
      }
    },
    [shippingAddress.postalCode, shippingItemsPayload, indianPaymentMode, paymentGateway]
  );

  const calculateIndianShipping = useCallback(
    async (
      pin: string,
      methodCode: string,
      payMode: 'prepaid' | 'cod',
      courierOverride?: string,
      strategyOverride?: CourierSelectionStrategy
    ) => {
      if (!/^[1-9][0-9]{5}$/.test(pin) || cart.length === 0) return;
      setIndianQuoteLoading(true);
      try {
        const subtotalInr = Number((subtotal * INR_PER_USD).toFixed(2));
        const discountInr = Number((discountAmount * INR_PER_USD).toFixed(2));
        const res = await fetch('/api/shipping/calculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deliveryPincode: pin,
            items: shippingItemsPayload,
            orderSubtotal: subtotalInr,
            discountApplied: discountInr,
            paymentMethod: payMode,
            shipmentType: methodCode,
            promoCode: coupon?.code || undefined,
            preferredCourierCode: courierOverride ?? preferredCourierCode,
            selectionStrategy: strategyOverride ?? selectionStrategy,
          }),
        });
        const data = await parseJsonSafe<IndianShippingQuote>(res, null as any);
        if (res.ok && data?.success) {
          setIndianQuote(data);
          setSelectedCarrier(data.recommendedCourierCode || 'SHIPROCKET');
          setSelectedService(data.shippingMethod || methodCode);
          setShippingCost(Number(((data.finalShippingCharge || 0) / INR_PER_USD).toFixed(2)));
          setCarrierDays(
            data.estimatedDeliveryDate
              ? `By ${new Date(data.estimatedDeliveryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} (${data.estimatedDays}d)`
              : `${data.estimatedDays} Days`
          );
          setError(null);
        } else if (data?.message) {
          setError(data.message);
        }
      } catch (err: any) {
        console.warn('Indian shipping calculation notice:', err?.message || err);
      } finally {
        setIndianQuoteLoading(false);
      }
    },
    [cart.length, subtotal, discountAmount, shippingItemsPayload, coupon?.code, preferredCourierCode, selectionStrategy]
  );

  // Recalculate shipping whenever step 2/3 is active, PIN, method, courier, strategy, or Prepaid/COD changes
  useEffect(() => {
    if (cart.length === 0) return;

    if (isSixDigitIndianPin && pincodeResult?.serviceable && pincodeResult.pincode === cleanPin) {
      if (step >= 2) {
        calculateIndianShipping(cleanPin, indianShipmentMethod, indianPaymentMode, preferredCourierCode, selectionStrategy);
      }
      return;
    }

    if (isIndianCheckout) return; // Wait for valid Indian PIN check

    // Non-Indian / Envia Multi-Carrier fallback
    let cancelled = false;
    const weightSum = Math.max(0.4, cart.reduce((sum, item) => sum + item.quantity * 0.45, 0));
    setEnviaRatesLoading(true);

    fetch('/api/shipping/envia/rates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        destination: shippingAddress,
        weightKg: weightSum,
        declaredValue: Math.max(10, subtotal || 50),
        currency: 'USD',
      }),
    })
      .then((res) => (res.ok ? parseJsonOrNull(res) : null))
      .then((data) => {
        if (cancelled || !data) return;
        const rates = Array.isArray(data?.rates) ? data.rates : [];
        setEnviaRates(rates);
        if (rates.length > 0) {
          const active = rates.find((r: any) => r.carrier === selectedCarrier) || rates[0];
          const isFreeEligible = active.carrier === 'usps' && subtotal > 50;
          setSelectedCarrier(active.carrier);
          setSelectedService(active.service);
          setShippingCost(isFreeEligible ? 0 : active.totalPrice);
          setCarrierDays(active.deliveryEstimate);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setEnviaRatesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    step,
    cleanPin,
    isSixDigitIndianPin,
    isIndianCheckout,
    pincodeResult?.pincode,
    pincodeResult?.serviceable,
    indianShipmentMethod,
    indianPaymentMode,
    preferredCourierCode,
    selectionStrategy,
    shippingAddress.state,
    shippingAddress.country,
    cart.length,
    subtotal,
  ]);

  // Synchronize COD selection between Step 2 and Step 3
  const handlePaymentPreferenceChange = (mode: 'prepaid' | 'cod') => {
    if (mode === 'cod' && pincodeResult && !pincodeResult.codAvailable) {
      showToast({
        type: 'warning',
        title: 'COD Unavailable',
        message: `Cash on Delivery is unavailable for PIN ${cleanPin}. Prepaid is available.`,
      });
      return;
    }
    setIndianPaymentMode(mode);
    if (mode === 'cod') {
      setPaymentGateway('cod');
    } else if (paymentGateway === 'cod') {
      setPaymentGateway('razorpay');
    }
  };

  const handleSelectGateway = (gw: 'stripe' | 'razorpay' | 'paypal' | 'cod') => {
    if (gw === 'cod') {
      if (isIndianCheckout && pincodeResult && !pincodeResult.codAvailable) {
        showToast({
          type: 'warning',
          title: 'COD Unavailable',
          message: `Cash on Delivery is unavailable for PIN ${cleanPin}.`,
        });
        return;
      }
      setIndianPaymentMode('cod');
    } else if (isSixDigitIndianPin) {
      setIndianPaymentMode('prepaid');
    }
    setPaymentGateway(gw);
  };

  const handleNextStep = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (step === 1) {
      if (isIndianCheckout) {
        if (!isSixDigitIndianPin) {
          setPincodeError('Please enter a valid 6-digit Indian PIN code and check delivery.');
          return;
        }
        let activeResult = pincodeResult?.pincode === cleanPin ? pincodeResult : null;
        if (!activeResult) {
          activeResult = await handleCheckPincode(cleanPin);
        }
        if (!activeResult || !activeResult.serviceable) {
          setError(activeResult?.message || 'Selected PIN code is not currently serviceable.');
          return;
        }
      }
      if (!sameAsShippingBilling) {
        if (!billingAddress.name || !billingAddress.street || !billingAddress.city || !billingAddress.postalCode) {
          setError('Please complete all required billing address fields.');
          return;
        }
      }
    }

    if (step < 3) {
      setStep((prev) => (prev + 1) as any);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrevStep = () => {
    setError(null);
    if (step > 1) {
      setStep((prev) => (prev - 1) as any);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Load Razorpay SDK Script dynamically if selected
  useEffect(() => {
    if (paymentGateway === 'razorpay' && typeof document !== 'undefined' && !document.getElementById('razorpay-sdk-script')) {
      const script = document.createElement('script');
      script.id = 'razorpay-sdk-script';
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      document.body.appendChild(script);
    }
  }, [paymentGateway]);

  const completeOrderSuccess = async (
    orderId: string,
    verifyData: any,
    itemsData: any[],
    overrides?: { isCod?: boolean; authoritativeTotal?: number; authoritativeShippingCost?: number }
  ) => {
    window.dispatchEvent(new Event('refresh-products'));

    const resolvedOrderId = verifyData?.orderId || orderId;
    const isCod = Boolean(overrides?.isCod || paymentGateway === 'cod');
    const resolvedTotal = overrides?.authoritativeTotal ?? finalTotal;
    const resolvedShipping = overrides?.authoritativeShippingCost ?? shippingCost;
    const effectiveBilling = sameAsShippingBilling ? shippingAddress : billingAddress;

    const paymentLabel = isCod
      ? 'Cash on Delivery (COD)'
      : paymentGateway === 'stripe'
      ? 'Stripe Credit Card'
      : paymentGateway === 'razorpay'
      ? 'Razorpay UPI/Card'
      : 'PayPal Secure Wallet';

    let createdSubscriptionId: string | null = null;
    if (isSubscription) {
      try {
        const subRes = await fetch('/api/subscriptions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: user?.id || null,
            guestEmail: user ? undefined : contactEmail || 'guest.buyer@gmail.com',
            items: itemsData,
            frequency: subscriptionFrequency,
            discountPercent: 5,
            shippingAddress,
            billingAddress: effectiveBilling,
            paymentMethod: paymentLabel,
            shippingCarrier: verifyData.trackingCarrier || selectedCarrier,
            shippingService: selectedService,
            selectionStrategy,
            totalAmount: resolvedTotal,
            currency,
            initialOrderId: resolvedOrderId,
          }),
        });
        const subData = await parseJsonSafe<any>(subRes, null);
        if (subData?.subscription?.id) createdSubscriptionId = subData.subscription.id;
      } catch {}
    }

    const finalOrder = {
      orderId: resolvedOrderId,
      transactionId: verifyData.transactionId || (isCod ? `COD-${resolvedOrderId.slice(-6).toUpperCase()}` : null),
      paymentMethod: paymentLabel,
      trackingNumber: verifyData.trackingNumber,
      trackingCarrier: verifyData.trackingCarrier || selectedCarrier,
      deliveryOtp: verifyData.deliveryOtp || null,
      subscriptionFrequency: isSubscription ? subscriptionFrequency : null,
      subscriptionId: createdSubscriptionId,
      items: itemsData,
      address: shippingAddress,
      billingAddress: effectiveBilling,
      total: resolvedTotal,
      estimatedDeliveryDate: indianQuote?.estimatedDeliveryDate,
      createdAt: new Date().toISOString(),
    };

    cacheOrderRecord({
      id: resolvedOrderId,
      userId: user?.id || null,
      guestEmail: user ? undefined : contactEmail || 'guest.buyer@gmail.com',
      currency,
      items: itemsData,
      shippingAddress,
      billingAddress: effectiveBilling,
      paymentMethod: paymentLabel,
      paymentStatus: isCod ? 'pending' : 'paid',
      orderStatus: 'processing',
      couponApplied: coupon?.code || (isSubscription ? 'SUB-5OFF' : null),
      discountAmount,
      taxAmount,
      shippingCost: resolvedShipping,
      totalAmount: resolvedTotal,
      stockDeducted: true,
      transactionId: finalOrder.transactionId,
      shippingCarrier: selectedCarrier,
      shippingService: selectedService,
      shippingLabelUrl: verifyData.shippingLabelUrl || null,
      shippingTrackUrl: verifyData.shippingTrackUrl || null,
      trackingNumber: verifyData.trackingNumber || null,
      trackingCarrier: verifyData.trackingCarrier || selectedCarrier || null,
      deliveryOtp: verifyData.deliveryOtp || null,
      deliveryOtpVerified: false,
      subscriptionId: createdSubscriptionId,
      courierSelectionStrategy: selectionStrategy,
      trackingHistory: [
        {
          status: isCod ? 'COD Confirmed' : 'Payment Verified',
          date: finalOrder.createdAt,
          description: isCod
            ? `COD order confirmed for PIN ${cleanPin}. Shipment AWB #${verifyData.trackingNumber || 'ASSIGNED'} scheduled.`
            : `Payment captured. Shipment #${verifyData.trackingNumber || 'PENDING'} prepared.`,
        },
      ],
      createdAt: finalOrder.createdAt,
    });

    setPendingRetryContext(null);
    setVerifyingStatus(null);
    setCompletedOrder(finalOrder);
    showToast({
      type: 'checkout',
      title: isCod ? 'COD Order Confirmed!' : 'Order Placed Successfully!',
      message: `Order #${resolvedOrderId.slice(-6).toUpperCase()} (${formatPrice(resolvedTotal)}). AWB: ${verifyData.trackingNumber || 'Processing'}`,
      actionLabel: 'View Orders',
      onAction: () => setView('orders'),
    });

    if (isGoogleConnected) {
      setIsSavingToSheet(true);
      setSaveSheetError(null);
      try {
        const sheetId = await saveOrderToSheet(finalOrder);
        if (sheetId) {
          setSavedSheetId(sheetId);
        } else {
          setSaveSheetError('Could not automatically save to Google Sheets.');
        }
      } catch (sheetsErr: any) {
        const errMsg = sheetsErr.message || 'Failed to save to Google Sheets.';
        setSaveSheetError(errMsg);
        if (errMsg.includes('expired or unauthorized') || errMsg.includes('401') || errMsg.includes('UNAUTHENTICATED')) {
          setIsGoogleConnected(false);
        }
      } finally {
        setIsSavingToSheet(false);
      }
    }

    clearCart();
    localStorage.removeItem('eco_applied_coupon');
  };

  const verifyPaymentWithRetry = async (
    verifyPayload: {
      orderId: string;
      paymentId: string;
      razorpayOrderId?: string;
      signature: string;
      gateway: 'stripe' | 'razorpay' | 'paypal';
    },
    itemsData: any[],
    orderSnapshot?: any
  ): Promise<{ verifyData: any }> => {
    const maxAttempts = 3;
    const gatewayLabel = verifyPayload.gateway.charAt(0).toUpperCase() + verifyPayload.gateway.slice(1);

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const deferStockRestore = attempt < maxAttempts;
      const requestBody = {
        ...verifyPayload,
        attempt,
        maxAttempts,
        deferStockRestore,
        orderSnapshot,
        userSnapshot: user || undefined,
      };

      let verifyRes: Response;
      let data: any = null;

      try {
        verifyRes = await fetch('/api/payments/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
        });
        data = await parseJsonSafe<any>(verifyRes, null);
      } catch (networkErr: any) {
        if (attempt < maxAttempts) {
          setVerifyingStatus(`Connection issue — retrying verification (${attempt + 1}/${maxAttempts})...`);
          await new Promise((resolve) => setTimeout(resolve, attempt * 600));
          continue;
        }
        throw new Error(networkErr?.message || `Unable to reach ${gatewayLabel} payment verification API. Order was not saved.`);
      }

      if (verifyRes.ok && data?.success) {
        if (data?.orderAccessToken) {
          addGuestOrderToken(data.orderId || verifyPayload.orderId, data.orderAccessToken);
        }
        setVerifyingStatus(null);
        return { verifyData: data };
      }

      if (verifyRes.status === 503 && data?.message) {
        const dbErr: any = new Error(data.message);
        dbErr.isDatabaseError = true;
        throw dbErr;
      }

      if (!data || verifyRes.status === 404 || verifyRes.status >= 500) {
        if (attempt < maxAttempts && verifyRes.status >= 500) {
          setVerifyingStatus(`Server busy — retrying verification (${attempt + 1}/${maxAttempts})...`);
          await new Promise((resolve) => setTimeout(resolve, attempt * 600));
          continue;
        }
        throw new Error(data?.message || `Payment verification failed (HTTP ${verifyRes.status}). Order could not be saved.`);
      }

      const isSimulated = data?.code === 'SIMULATED_FAILURE';
      const isRetryable = !isSimulated && data?.retryable !== false;
      const failureMessage = data?.message || `${gatewayLabel} payment signature verification failed`;

      if (isRetryable && attempt < maxAttempts) {
        setVerifyingStatus(`Signature check failed — retrying (${attempt + 1}/${maxAttempts})...`);
        await new Promise((resolve) => setTimeout(resolve, attempt * 600));
        continue;
      }

      if (!isSimulated) {
        setPendingRetryContext({ verifyPayload, itemsData, orderSnapshot });
      } else {
        setPendingRetryContext(null);
      }

      const err: any = new Error(failureMessage);
      err.stockRestored = Boolean(data?.stockRestored);
      throw err;
    }

    throw new Error(`${gatewayLabel} payment signature verification failed`);
  };

  const handleManualRetryVerification = async () => {
    if (!pendingRetryContext || loading) return;
    setError(null);
    setLoading(true);
    setVerifyingStatus('Retrying signature verification...');
    try {
      const { verifyData } = await verifyPaymentWithRetry(
        pendingRetryContext.verifyPayload,
        pendingRetryContext.itemsData,
        pendingRetryContext.orderSnapshot
      );
      await completeOrderSuccess(
        verifyData?.orderId || pendingRetryContext.verifyPayload.orderId,
        verifyData,
        pendingRetryContext.itemsData
      );
    } catch (err: any) {
      setError(err.message || 'Signature verification retry failed.');
      window.dispatchEvent(new Event('refresh-products'));
    } finally {
      setVerifyingStatus(null);
      setLoading(false);
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setVerifyingStatus(null);
    setPendingRetryContext(null);
    setLoading(true);

    const itemsData = cart.map((item) => {
      const prod = products[item.productId];
      const finalPrice = item.customPrice !== undefined ? item.customPrice : prod ? prod.price * (1 - prod.discount / 100) : 0;
      return {
        productId: item.productId,
        name: prod?.name || 'Curated Product',
        price: finalPrice,
        quantity: item.quantity,
        variant: item.variant,
        image: prod?.images[0] || '',
      };
    });

    let createdOrderId: string | null = null;
    let stockAlreadyRestored = false;
    try {
      const effectiveBilling = sameAsShippingBilling ? shippingAddress : billingAddress;
      const checkoutIdempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `pay_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const createPayload = {
        idempotencyKey: checkoutIdempotencyKey,
        gateway: paymentGateway,
        items: itemsData,
        shippingAddress,
        billingAddress: effectiveBilling,
        deliveryInstructions: deliveryInstructions.trim() || undefined,
        pickupPincode: indianQuote?.pickupPincode,
        userId: user?.id || null,
        userSnapshot: user || undefined,
        guestEmail: user ? undefined : contactEmail.trim() || 'guest.buyer@gmail.com',
        currency,
        couponCode: coupon?.code || null,
        subtotal,
        shippingCost,
        shippingCarrier: selectedCarrier,
        shippingService: selectedService,
        selectionStrategy,
        taxAmount,
        discountAmount,
        totalAmount: finalTotal,
      };

      let orderId: string | null = null;
      let paymentOrder: any = null;
      let createResponseData: any = null;
      let lastCreateError: string | null = null;

      for (let createAttempt = 1; createAttempt <= 2; createAttempt++) {
        try {
          const createRes = await fetch('/api/payments/create', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Idempotency-Key': checkoutIdempotencyKey,
            },
            body: JSON.stringify(createPayload),
          });
          const data = await parseJsonSafe<any>(createRes, null);

          if (createRes.ok && data?.orderId && data?.paymentOrder) {
            orderId = data.orderId;
            paymentOrder = data.paymentOrder;
            createResponseData = data;
            if (data.orderAccessToken) {
              addGuestOrderToken(data.orderId, data.orderAccessToken);
            }
            break;
          } else if (
            (createRes.status === 400 || createRes.status === 409 || createRes.status === 422 || createRes.status === 503) &&
            data?.message
          ) {
            const apiErr: any = new Error(data.message);
            apiErr.isFatalApiError = true;
            throw apiErr;
          } else {
            lastCreateError = data?.message || `Checkout API error (${formatHttpStatus(createRes)}).`;
          }
          if (createAttempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 400));
          }
        } catch (createErr: any) {
          if (createErr?.isFatalApiError) throw createErr;
          lastCreateError = createErr?.message || 'Unable to connect to checkout API.';
          if (createAttempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 400));
          }
        }
      }

      if (!orderId || !paymentOrder) {
        throw new Error(lastCreateError || 'Failed to create order.');
      }
      createdOrderId = orderId;

      // Sync authoritative shipping/total returned by backend validation
      if (typeof createResponseData?.authoritativeShippingCost === 'number') {
        setShippingCost(createResponseData.authoritativeShippingCost);
      }

      // Cash on Delivery skips gateway payment verification
      if (paymentGateway === 'cod' || createResponseData?.codConfirmed) {
        await completeOrderSuccess(orderId, createResponseData, itemsData, {
          isCod: true,
          authoritativeTotal: createResponseData?.authoritativeTotal ?? finalTotal,
          authoritativeShippingCost: createResponseData?.authoritativeShippingCost ?? shippingCost,
        });
        return;
      }

      const onlineGateway = paymentGateway as 'stripe' | 'razorpay' | 'paypal';
      const isRazorpayFail = onlineGateway === 'razorpay' && razorpayMethod === 'upi_id' && upiId.toLowerCase().includes('fail');
      const isGeneralFail = simulateFailure || isRazorpayFail;

      const envRzpKey = (import.meta as any).env?.VITE_RAZORPAY_KEY_ID;
      const rzpKey = paymentOrder?.publicKeyId || envRzpKey;
      const isLiveRazorpayOrder =
        paymentOrder?.mode === 'live' || (typeof paymentOrder?.id === 'string' && !paymentOrder.id.startsWith('order_mock_'));

      if (
        onlineGateway === 'razorpay' &&
        razorpayMethod === 'sdk' &&
        rzpKey &&
        isLiveRazorpayOrder &&
        typeof window !== 'undefined' &&
        (window as any).Razorpay &&
        !isGeneralFail
      ) {
        const authoritativeAmountUsd = createResponseData?.authoritativeTotal ?? finalTotal;
        const inrPaise = Math.round(authoritativeAmountUsd * INR_PER_USD * 100);
        await new Promise<void>((resolve, reject) => {
          const options = {
            key: rzpKey,
            amount: inrPaise,
            currency: 'INR',
            name: 'AmtaShop',
            description: `Payment for Order #${orderId}`,
            order_id: paymentOrder.id,
            prefill: {
              name: shippingAddress.name,
              email: contactEmail || user?.email || 'buyer@example.com',
              contact: shippingAddress.phone || '9999999999',
            },
            handler: async (response: any) => {
              try {
                const { verifyData } = await verifyPaymentWithRetry(
                  {
                    orderId: orderId!,
                    paymentId: response.razorpay_payment_id,
                    razorpayOrderId: response.razorpay_order_id || paymentOrder.id,
                    signature: response.razorpay_signature,
                    gateway: 'razorpay',
                  },
                  itemsData,
                  createPayload
                );

                await completeOrderSuccess(verifyData?.orderId || orderId!, verifyData, itemsData, {
                  authoritativeTotal: createResponseData?.authoritativeTotal,
                  authoritativeShippingCost: createResponseData?.authoritativeShippingCost,
                });
                resolve();
              } catch (err: any) {
                if (err?.stockRestored) stockAlreadyRestored = true;
                reject(err);
              }
            },
            modal: {
              ondismiss: () => {
                reject(new Error('Razorpay popup closed. Switch to "Dynamic QR Code" tab for instant sandbox payment.'));
              },
            },
          };

          try {
            const rzp = new (window as any).Razorpay(options);
            rzp.on('payment.failed', (resp: any) => {
              const reason = resp.error?.description || 'Razorpay transaction was declined by issuer.';
              reject(new Error(`Razorpay Payment Failed: ${reason}`));
            });
            rzp.open();
          } catch (e: any) {
            reject(new Error(`Razorpay Modal Error: ${e?.message || 'Authentication failed. Please use Dynamic QR Code tab.'}`));
          }
        });
        return;
      }

      const signature = isGeneralFail ? 'sig_fail' : `sig_mock_${Math.random().toString(36).substring(2, 10)}`;
      const { verifyData } = await verifyPaymentWithRetry(
        {
          orderId,
          paymentId: paymentOrder.id,
          razorpayOrderId: paymentOrder.id,
          gateway: onlineGateway,
          signature,
        },
        itemsData,
        createPayload
      );

      await completeOrderSuccess(verifyData?.orderId || orderId, verifyData, itemsData, {
        authoritativeTotal: createResponseData?.authoritativeTotal,
        authoritativeShippingCost: createResponseData?.authoritativeShippingCost,
      });
    } catch (err: any) {
      if (err?.stockRestored) stockAlreadyRestored = true;
      const errorMsg = err.message || 'Transaction authorization declined.';
      setError(errorMsg);

      if (createdOrderId && !stockAlreadyRestored && !createdOrderId.startsWith('orde_loc_')) {
        try {
          await fetch('/api/payments/fail', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId: createdOrderId, reason: errorMsg }),
          });
        } catch {}
      }
      window.dispatchEvent(new Event('refresh-products'));
    } finally {
      setVerifyingStatus(null);
      setLoading(false);
    }
  };

  if (completedOrder) {
    return (
      <div className="py-12 max-w-2xl mx-auto px-4" id="checkout-success-view">
        <div className="rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-8 text-center space-y-6">
          <div className="mx-auto h-16 w-16 bg-emerald-50 dark:bg-emerald-950/30 rounded-full flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <CheckCircle className="h-9 w-9" />
          </div>

          <div className="space-y-1">
            <h2 className="text-2xl font-black font-sans tracking-tight text-neutral-900 dark:text-white">
              {completedOrder.paymentMethod?.includes('COD')
                ? 'Order Confirmed (Cash on Delivery)'
                : t('checkout.success')}
            </h2>
            <p className="text-xs text-neutral-500">
              Your shipment manifest and invoice details are recorded below.
            </p>
          </div>

          <div className="p-5 bg-neutral-50 dark:bg-neutral-800/40 rounded-2xl border border-neutral-200 dark:border-neutral-800 text-left space-y-3">
            <div className="flex justify-between items-center text-xs">
              <span className="text-neutral-500 font-medium">{t('checkout.order_id')}</span>
              <span className="font-mono font-bold text-neutral-950 dark:text-neutral-100 tabular-nums">{completedOrder.orderId}</span>
            </div>

            {completedOrder.transactionId && (
              <div className="flex justify-between items-center text-xs">
                <span className="text-neutral-500 font-medium">Reference ID</span>
                <span className="font-mono font-bold text-neutral-950 dark:text-neutral-100 tabular-nums">{completedOrder.transactionId}</span>
              </div>
            )}

            <div className="flex justify-between items-center text-xs">
              <span className="text-neutral-500 font-medium">Payment Method</span>
              <span className="font-sans font-bold text-neutral-900 dark:text-neutral-200">{completedOrder.paymentMethod}</span>
            </div>

            <div className="flex justify-between items-center text-xs">
              <span className="text-neutral-500 font-medium">Courier Partner</span>
              <span className="font-sans font-bold text-neutral-900 dark:text-neutral-200">{completedOrder.trackingCarrier}</span>
            </div>

            <div className="flex justify-between items-center text-xs">
              <span className="text-neutral-500 font-medium">AWB / Tracking #</span>
              <span className="font-mono font-bold text-neutral-950 dark:text-neutral-100 tabular-nums">
                {completedOrder.trackingNumber || 'Manifesting'}
              </span>
            </div>

            {completedOrder.deliveryOtp && (
              <div className="flex justify-between items-center text-xs bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 rounded-xl px-3 py-2">
                <span className="text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5" />
                  Buyer Delivery OTP
                </span>
                <span className="font-mono font-black tracking-widest text-sm text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {completedOrder.deliveryOtp}
                </span>
              </div>
            )}

            {completedOrder.subscriptionFrequency && (
              <div className="flex justify-between items-center text-xs text-indigo-700 dark:text-indigo-300 border-b border-neutral-200/70 dark:border-neutral-800 pb-3">
                <span className="font-medium flex items-center gap-1.5">
                  <RefreshCw className="h-3.5 w-3.5" />
                  Recurring Subscription Activated
                </span>
                <span className="font-mono font-bold uppercase">{completedOrder.subscriptionFrequency} · 5% Saved</span>
              </div>
            )}

            <div className="text-xs space-y-1 border-b border-neutral-200/70 dark:border-neutral-800 pb-3">
              <span className="text-neutral-500 font-medium block">{t('checkout.shipping')}</span>
              <p className="font-bold text-neutral-800 dark:text-neutral-200">{completedOrder.address.name}</p>
              <p className="text-neutral-500">
                {completedOrder.address.street}, {completedOrder.address.city}, {completedOrder.address.state}{' '}
                {completedOrder.address.postalCode}, {completedOrder.address.country}
              </p>
            </div>

            <div className="flex justify-between items-baseline text-xs">
              <span className="text-neutral-500 font-medium">Total Payable</span>
              <span className="font-mono font-black text-sm text-neutral-950 dark:text-neutral-100 tabular-nums">
                {formatPrice(completedOrder.total)}
              </span>
            </div>
          </div>

          {/* Google Sheets Sync status */}
          <div className="p-5 bg-neutral-50 dark:bg-neutral-800/40 rounded-2xl border border-neutral-200 dark:border-neutral-800 text-left space-y-3">
            <h4 className="text-xs font-black tracking-wider text-neutral-500 uppercase font-mono flex items-center gap-1.5">
              <Package className="h-4 w-4" />
              Google Sheets Synchronization
            </h4>

            {savedSheetId ? (
              <div className="space-y-2">
                <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 font-semibold">
                  <CheckCircle className="h-4 w-4 shrink-0" />
                  Order successfully backed up to your Google Sheet.
                </p>
                <a
                  href={`https://docs.google.com/spreadsheets/d/${savedSheetId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-neutral-900 dark:text-white font-bold underline hover:opacity-80"
                >
                  Open "AWF Store Orders" Spreadsheet
                  <ArrowRight className="h-3 w-3" />
                </a>
              </div>
            ) : isSavingToSheet ? (
              <p className="text-xs text-neutral-500 animate-pulse">Saving transaction data to Google Sheets...</p>
            ) : isGoogleConnected ? (
              <div className="space-y-3">
                <p className="text-xs text-red-500 font-semibold">
                  {saveSheetError || 'Connected to Google Sheets, but order was not fully exported.'}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      setIsSavingToSheet(true);
                      setSaveSheetError(null);
                      try {
                        const sheetId = await saveOrderToSheet(completedOrder);
                        if (sheetId) setSavedSheetId(sheetId);
                        else setSaveSheetError('Could not save to Google Sheet. Check API scopes.');
                      } catch (err: any) {
                        setSaveSheetError(err.message || 'Failed to save to Google Sheets.');
                      } finally {
                        setIsSavingToSheet(false);
                      }
                    }}
                    className="py-1.5 px-3 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-950 font-bold text-xs rounded-lg cursor-pointer"
                  >
                    Retry Sync
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await logoutGoogle();
                      setIsGoogleConnected(false);
                      setSaveSheetError(null);
                    }}
                    className="py-1.5 px-3 border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 font-bold text-xs rounded-lg cursor-pointer"
                  >
                    Disconnect
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-neutral-500">
                  Connect Google Drive and Sheets to export your order confirmation automatically.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await googleSignIn();
                      if (res) {
                        setIsGoogleConnected(true);
                        setIsSavingToSheet(true);
                        setSaveSheetError(null);
                        const sheetId = await saveOrderToSheet(completedOrder);
                        if (sheetId) setSavedSheetId(sheetId);
                      }
                    } catch (err: any) {
                      setSaveSheetError(err.message || 'Failed to sign in with Google.');
                    } finally {
                      setIsSavingToSheet(false);
                    }
                  }}
                  className="py-2 px-4 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-950 font-bold text-xs rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  Connect to Google Sheets
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={() => setView('orders')}
              className="flex-1 py-3 px-4 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-950 font-bold text-xs rounded-xl transition cursor-pointer"
            >
              My Order Tracker
            </button>
            <button
              onClick={() => setView('home')}
              className="flex-1 py-3 px-4 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-semibold text-xs rounded-xl transition cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  const netSubtotalInr = Math.max(0, (subtotal - discountAmount) * INR_PER_USD);
  const freeThresholdInr = indianQuote?.freeShippingThreshold ?? 999;
  const freeRemainingInr = Math.max(0, freeThresholdInr - netSubtotalInr);

  return (
    <div className="py-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8" id="checkout-view">
      <button
        onClick={() => setView('home')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 mb-6 cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        Return to Catalog
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 items-start">
        {/* Left: Interactive Multi-step Form */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-8">
            {/* Step Indicators */}
            <div className="flex justify-between items-center mb-8 pb-6 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <div
                  className={`h-7 w-7 rounded-full flex items-center justify-center font-bold text-xs tabular-nums ${
                    step >= 1 ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950' : 'bg-neutral-100 text-neutral-400'
                  }`}
                >
                  1
                </div>
                <span className={`text-xs font-bold ${step === 1 ? 'text-neutral-900 dark:text-white' : 'text-neutral-400'}`}>
                  Address &amp; PIN Check
                </span>
              </div>
              <div className="h-px bg-neutral-200 dark:bg-neutral-800 flex-1 mx-3" />
              <div className="flex items-center gap-2">
                <div
                  className={`h-7 w-7 rounded-full flex items-center justify-center font-bold text-xs tabular-nums ${
                    step >= 2 ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950' : 'bg-neutral-100 text-neutral-400'
                  }`}
                >
                  2
                </div>
                <span className={`text-xs font-bold ${step === 2 ? 'text-neutral-900 dark:text-white' : 'text-neutral-400'}`}>
                  Delivery &amp; Rates
                </span>
              </div>
              <div className="h-px bg-neutral-200 dark:bg-neutral-800 flex-1 mx-3" />
              <div className="flex items-center gap-2">
                <div
                  className={`h-7 w-7 rounded-full flex items-center justify-center font-bold text-xs tabular-nums ${
                    step >= 3 ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950' : 'bg-neutral-100 text-neutral-400'
                  }`}
                >
                  3
                </div>
                <span className={`text-xs font-bold ${step === 3 ? 'text-neutral-900 dark:text-white' : 'text-neutral-400'}`}>
                  Payment / COD
                </span>
              </div>
            </div>

            {error && (
              <div className="mb-6 text-xs bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300 p-4 rounded-xl border border-red-200 dark:border-red-900/40 space-y-2.5">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
                {(simulateFailure || (paymentGateway === 'razorpay' && razorpayMethod === 'upi_id' && upiId.toLowerCase().includes('fail'))) && (
                  <div className="pl-6">
                    <button
                      type="button"
                      onClick={() => {
                        setSimulateFailure(false);
                        if (upiId.toLowerCase().includes('fail')) setUpiId('success@razorpay');
                        setError(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      Switch to Normal Payment &amp; Clear Error
                    </button>
                  </div>
                )}
                {pendingRetryContext && (
                  <div className="pl-6">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleManualRetryVerification}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      {loading ? verifyingStatus || 'Retrying verification...' : 'Retry Signature Verification'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* STEP 1: SHIPPING ADDRESS + INDIAN PIN CHECK */}
            {step === 1 && (
              <form onSubmit={handleNextStep} className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black tracking-wider text-neutral-500 uppercase font-mono flex items-center gap-1.5">
                    <MapPin className="h-4 w-4" />
                    {t('checkout.shipping')}
                  </h3>
                  <span className="text-[11px] font-medium text-neutral-500">
                    PIN-verified multi-warehouse fulfillment
                  </span>
                </div>

                {/* Saved Address Selector */}
                {user?.addresses && user.addresses.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[11px] font-semibold text-neutral-500 block">Saved Addresses</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {user.addresses.map((addr) => {
                        const active =
                          shippingAddress.street === addr.street && shippingAddress.postalCode === addr.postalCode;
                        return (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => {
                              setShippingAddress({ ...addr, type: 'shipping' });
                              setPincodeResult(null);
                              if (/^[1-9][0-9]{5}$/.test(addr.postalCode.trim())) {
                                handleCheckPincode(addr.postalCode.trim());
                              }
                            }}
                            className={`text-left p-3 rounded-xl border text-xs transition cursor-pointer ${
                              active
                                ? 'border-neutral-900 dark:border-white bg-neutral-50 dark:bg-neutral-800/60'
                                : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/30'
                            }`}
                          >
                            <p className="font-bold text-neutral-900 dark:text-white">{addr.name}</p>
                            <p className="text-neutral-500 line-clamp-1">{addr.street}</p>
                            <p className="text-[11px] font-mono text-neutral-400">
                              {addr.city}, {addr.state} {addr.postalCode}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={shippingAddress.name}
                      onChange={(e) => setShippingAddress({ ...shippingAddress, name: e.target.value })}
                      placeholder="Aarav Mehta"
                      className="w-full px-3.5 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="buyer@example.com"
                      className="w-full px-3.5 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">Mobile Phone</label>
                    <input
                      type="tel"
                      required
                      value={shippingAddress.phone}
                      onChange={(e) => setShippingAddress({ ...shippingAddress, phone: e.target.value })}
                      placeholder="+91 98765 43210"
                      className="w-full px-3.5 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">Country / Region</label>
                    <select
                      value={shippingAddress.country}
                      onChange={(e) => {
                        setShippingAddress({ ...shippingAddress, country: e.target.value });
                        setPincodeResult(null);
                        setPincodeError(null);
                      }}
                      className="w-full px-3.5 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                    >
                      <option value="India">India (PIN Code Delivery)</option>
                      <option value="United States">United States (Envia Multi-Carrier)</option>
                      <option value="International">International</option>
                    </select>
                  </div>

                  {/* Delivery PIN / Postal Code + Check Delivery Button */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                      {isIndianCheckout ? '6-Digit Delivery PIN Code' : 'Postal / ZIP Code'}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        maxLength={isIndianCheckout ? 6 : 12}
                        value={shippingAddress.postalCode}
                        onChange={(e) => {
                          const val = e.target.value;
                          setShippingAddress({ ...shippingAddress, postalCode: val });
                          if (pincodeResult && pincodeResult.pincode !== val.trim()) {
                            setPincodeResult(null);
                          }
                          setPincodeError(null);
                        }}
                        placeholder={isIndianCheckout ? '110001, 500001, 781001' : '62704'}
                        className="flex-1 px-3.5 py-2 text-sm font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden tabular-nums"
                      />
                      {isIndianCheckout && (
                        <button
                          type="button"
                          onClick={() => handleCheckPincode()}
                          disabled={pincodeChecking}
                          className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-100 text-white dark:text-neutral-950 font-bold text-xs rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          <Search className="h-3.5 w-3.5" />
                          {pincodeChecking ? 'Checking...' : 'Check Delivery'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Live Serviceability Result Panel */}
                {pincodeError && (
                  <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50/70 dark:bg-red-950/20 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{pincodeError}</span>
                  </div>
                )}

                {pincodeResult && (
                  <div
                    className={`p-4 rounded-xl border text-xs space-y-2.5 ${
                      !pincodeResult.serviceable
                        ? 'border-red-200 dark:border-red-900/40 bg-red-50/60 dark:bg-red-950/20'
                        : pincodeResult.serviceStatus === 'COD_UNAVAILABLE'
                        ? 'border-amber-200 dark:border-amber-900/40 bg-amber-50/60 dark:bg-amber-950/20'
                        : 'border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/60 dark:bg-emerald-950/20'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-neutral-900 dark:text-white">
                        {pincodeResult.serviceable ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
                        )}
                        <span>
                          {pincodeResult.serviceStatus === 'DELIVERY_AVAILABLE' && 'Delivery Available'}
                          {pincodeResult.serviceStatus === 'COD_UNAVAILABLE' && 'Prepaid Only (COD Unavailable)'}
                          {pincodeResult.serviceStatus === 'TEMPORARY_DISRUPTION' && 'Temporary Service Disruption'}
                          {pincodeResult.serviceStatus === 'COURIER_UNAVAILABLE' && 'Courier Service Unavailable'}
                          {pincodeResult.serviceStatus === 'DELIVERY_UNAVAILABLE' && 'Delivery Unavailable'}
                        </span>
                      </div>
                      {pincodeResult.estimatedDeliveryDate && pincodeResult.serviceable && (
                        <span className="font-mono text-[11px] font-bold text-neutral-700 dark:text-neutral-300 tabular-nums">
                          Est. Delivery:{' '}
                          {new Date(pincodeResult.estimatedDeliveryDate).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}{' '}
                          ({pincodeResult.estimatedDaysMin}–{pincodeResult.estimatedDaysMax} days)
                        </span>
                      )}
                    </div>

                    <p className="text-neutral-700 dark:text-neutral-300">{pincodeResult.message}</p>

                    {pincodeResult.valid && (
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-neutral-600 dark:text-neutral-400 pt-1 border-t border-neutral-200/60 dark:border-neutral-800/60">
                        <span>
                          Location: <strong className="text-neutral-900 dark:text-neutral-200">{pincodeResult.city}</strong>,{' '}
                          {pincodeResult.district}, {pincodeResult.state} ({pincodeResult.region})
                        </span>
                        <span>·</span>
                        <span>
                          Prepaid: <strong>{pincodeResult.prepaidAvailable ? 'Yes' : 'No'}</strong>
                        </span>
                        <span>·</span>
                        <span>
                          COD: <strong>{pincodeResult.codAvailable ? 'Available' : 'Unavailable'}</strong>
                        </span>
                        <span>·</span>
                        <span>
                          Reverse Pickup: <strong>{pincodeResult.reversePickupAvailable ? 'Supported' : 'No'}</strong>
                        </span>
                      </div>
                    )}

                    {pincodeResult.availableCouriers && pincodeResult.availableCouriers.length > 0 && (
                      <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                        Serviceable Couriers:{' '}
                        <span className="font-semibold text-neutral-900 dark:text-neutral-200">
                          {pincodeResult.availableCouriers.map((c) => c.courierName).join(' · ')}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Street Address / House / Apartment
                  </label>
                  <input
                    type="text"
                    required
                    value={shippingAddress.street}
                    onChange={(e) => setShippingAddress({ ...shippingAddress, street: e.target.value })}
                    placeholder="Flat 402, Lotus Towers, MG Road"
                    className="w-full px-3.5 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">City</label>
                    <input
                      type="text"
                      required
                      value={shippingAddress.city}
                      onChange={(e) => setShippingAddress({ ...shippingAddress, city: e.target.value })}
                      placeholder="New Delhi"
                      className="w-full px-3.5 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">State / Province</label>
                    <input
                      type="text"
                      required
                      value={shippingAddress.state}
                      onChange={(e) => setShippingAddress({ ...shippingAddress, state: e.target.value })}
                      placeholder="Delhi"
                      className="w-full px-3.5 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Delivery Instructions (Optional)
                  </label>
                  <input
                    type="text"
                    value={deliveryInstructions}
                    onChange={(e) => setDeliveryInstructions(e.target.value)}
                    placeholder="Call on arrival, leave with security desk..."
                    className="w-full px-3.5 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                  />
                </div>

                {/* Billing Address Toggle */}
                <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={sameAsShippingBilling}
                      onChange={(e) => setSameAsShippingBilling(e.target.checked)}
                      className="h-4 w-4 rounded border-neutral-300 text-neutral-900"
                    />
                    Billing address is the same as shipping address
                  </label>

                  {!sameAsShippingBilling && (
                    <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-800/30 space-y-3">
                      <h4 className="text-xs font-bold text-neutral-800 dark:text-neutral-200">{t('checkout.billing')}</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={billingAddress.name}
                          onChange={(e) => setBillingAddress({ ...billingAddress, name: e.target.value })}
                          placeholder="Billing Full Name / Company"
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                        />
                        <input
                          type="text"
                          value={billingAddress.postalCode}
                          onChange={(e) => setBillingAddress({ ...billingAddress, postalCode: e.target.value })}
                          placeholder="Billing PIN / Postal Code"
                          className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                        />
                      </div>
                      <input
                        type="text"
                        value={billingAddress.street}
                        onChange={(e) => setBillingAddress({ ...billingAddress, street: e.target.value })}
                        placeholder="Billing Street Address"
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                      />
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={billingAddress.city}
                          onChange={(e) => setBillingAddress({ ...billingAddress, city: e.target.value })}
                          placeholder="Billing City"
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                        />
                        <input
                          type="text"
                          value={billingAddress.state}
                          onChange={(e) => setBillingAddress({ ...billingAddress, state: e.target.value })}
                          placeholder="Billing State"
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full mt-4 py-3 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-950 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  Continue to Delivery Options
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {/* STEP 2: DELIVERY METHODS & CENTRALIZED RATE ENGINE */}
            {step === 2 && (
              <form onSubmit={handleNextStep} className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black tracking-wider text-neutral-500 uppercase font-mono flex items-center gap-1.5">
                    <Truck className="h-4 w-4" />
                    {isSixDigitIndianPin ? 'Delivery Methods & Freight Calculation' : 'Delivery Methods (Envia)'}
                  </h3>
                  {isSixDigitIndianPin && (
                    <span className="text-[11px] font-mono font-bold text-neutral-600 dark:text-neutral-400">
                      PIN {cleanPin} · {pincodeResult?.city}, {pincodeResult?.state}
                    </span>
                  )}
                </div>

                {isSixDigitIndianPin ? (
                  <>
                    {/* Prepaid vs COD Selection to Recalculate Charges */}
                    <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-800/30 space-y-2.5">
                      <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200 block">
                        Payment Type (Affects COD Handling &amp; Free Shipping Eligibility)
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => handlePaymentPreferenceChange('prepaid')}
                          className={`p-3 rounded-xl border text-left text-xs transition cursor-pointer ${
                            indianPaymentMode === 'prepaid'
                              ? 'border-neutral-900 dark:border-white bg-white dark:bg-neutral-900'
                              : 'border-neutral-200 dark:border-neutral-700 hover:bg-white dark:hover:bg-neutral-900/50'
                          }`}
                        >
                          <p className="font-bold text-neutral-900 dark:text-white">Prepaid (UPI / Cards / Wallet)</p>
                          <p className="text-[11px] text-neutral-500 mt-0.5">Zero COD fee · Full prepaid rule discounts</p>
                        </button>
                        <button
                          type="button"
                          disabled={pincodeResult ? !pincodeResult.codAvailable : false}
                          onClick={() => handlePaymentPreferenceChange('cod')}
                          className={`p-3 rounded-xl border text-left text-xs transition ${
                            pincodeResult && !pincodeResult.codAvailable
                              ? 'border-neutral-200 dark:border-neutral-800 opacity-50 cursor-not-allowed'
                              : indianPaymentMode === 'cod'
                              ? 'border-neutral-900 dark:border-white bg-white dark:bg-neutral-900 cursor-pointer'
                              : 'border-neutral-200 dark:border-neutral-700 hover:bg-white dark:hover:bg-neutral-900/50 cursor-pointer'
                          }`}
                        >
                          <p className="font-bold text-neutral-900 dark:text-white">Cash on Delivery (COD)</p>
                          <p className="text-[11px] text-neutral-500 mt-0.5">
                            {pincodeResult && !pincodeResult.codAvailable
                              ? 'Unavailable for this PIN code'
                              : 'Pay cash / UPI on delivery (COD handling fee applies)'}
                          </p>
                        </button>
                      </div>
                    </div>

                    {/* Available Methods (with Same-Day & Next-Day IST cutoffs) */}
                    {indianQuoteLoading && !indianQuote ? (
                      <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
                        Calculating courier rates, volumetric weight, and warehouse routing...
                      </div>
                    ) : indianQuote?.availableMethods ? (
                      <div className="space-y-2.5">
                        {indianQuote.availableMethods.map((method) => {
                          const active = indianShipmentMethod === method.methodCode;
                          const isDisabled = method.available === false;
                          return (
                            <button
                              key={method.methodCode}
                              type="button"
                              disabled={isDisabled}
                              onClick={() => setIndianShipmentMethod(method.methodCode)}
                              className={`w-full text-left p-4 rounded-xl border flex items-center justify-between gap-4 transition ${
                                isDisabled
                                  ? 'border-neutral-200 dark:border-neutral-800 opacity-55 cursor-not-allowed bg-neutral-50/40 dark:bg-neutral-900/30'
                                  : active
                                    ? 'border-neutral-900 bg-neutral-50/70 dark:border-white dark:bg-neutral-800/50 cursor-pointer'
                                    : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/30 cursor-pointer'
                              }`}
                            >
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-bold text-neutral-900 dark:text-white">{method.methodName}</span>
                                  <span className="text-neutral-400">·</span>
                                  <span className="text-[11px] font-mono text-neutral-500">
                                    {indianQuote.recommendedCourierName}
                                  </span>
                                  {method.cutoffLabel && (
                                    <>
                                      <span className="text-neutral-400">·</span>
                                      <span className={`text-[11px] font-medium ${isDisabled ? 'text-red-500' : 'text-amber-700 dark:text-amber-400'}`}>
                                        {method.cutoffLabel}
                                      </span>
                                    </>
                                  )}
                                  {method.freeShippingApplied && (
                                    <>
                                      <span className="text-neutral-400">·</span>
                                      <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                        Free Shipping Rule Applied
                                      </span>
                                    </>
                                  )}
                                </div>
                                <p className="text-[11px] text-neutral-500">
                                  {isDisabled && method.unavailableReason
                                    ? method.unavailableReason
                                    : `${method.deliveryWindowLabel || method.description} · Est. ${
                                        method.estimatedDeliveryDate
                                          ? new Date(method.estimatedDeliveryDate).toLocaleDateString('en-IN', {
                                              day: 'numeric',
                                              month: 'short',
                                            })
                                          : `${method.estimatedDaysMin}–${method.estimatedDaysMax} days`
                                      }`}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="font-mono font-bold text-xs text-neutral-950 dark:text-white tabular-nums block">
                                  {method.finalCharge === 0 ? 'FREE' : `₹${method.finalCharge.toFixed(2)}`}
                                </span>
                                {currency !== 'INR' && method.finalCharge > 0 && (
                                  <span className="font-mono text-[10px] text-neutral-400 tabular-nums">
                                    {formatPrice(method.finalCharge / INR_PER_USD)}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}

                    {/* Real-Time Courier Comparison & Automatic Selection Engine (#12 & #13) */}
                    {indianQuote?.courierQuotes && indianQuote.courierQuotes.length > 0 && (
                      <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-3 bg-neutral-50/40 dark:bg-neutral-900/40">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-bold text-neutral-900 dark:text-white">
                              Live Courier Comparison (PIN {cleanPin})
                            </h4>
                            {indianQuote.autoSelectedReason && (
                              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                                {indianQuote.autoSelectedReason}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg p-1 text-[11px]">
                            {(
                              [
                                { id: 'BALANCED', label: 'Auto Balanced' },
                                { id: 'CHEAPEST', label: 'Cheapest' },
                                { id: 'FASTEST', label: 'Fastest' },
                              ] as Array<{ id: CourierSelectionStrategy; label: string }>
                            ).map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => {
                                  setPreferredCourierCode(undefined);
                                  setSelectionStrategy(st.id);
                                }}
                                className={`px-2 py-1 rounded-md font-semibold transition cursor-pointer ${
                                  selectionStrategy === st.id && !preferredCourierCode
                                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                                }`}
                              >
                                {st.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {indianQuote.courierQuotes.map((cq) => {
                            const isChosen = indianQuote.recommendedCourierCode === cq.courierCode;
                            return (
                              <button
                                key={cq.courierCode}
                                type="button"
                                onClick={() => setPreferredCourierCode(cq.courierCode)}
                                className={`p-3 rounded-xl border text-left text-xs transition cursor-pointer space-y-1.5 ${
                                  isChosen
                                    ? 'border-neutral-900 dark:border-white bg-white dark:bg-neutral-900 shadow-xs'
                                    : 'border-neutral-200 dark:border-neutral-800 hover:bg-white dark:hover:bg-neutral-900/60'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-neutral-900 dark:text-white">{cq.courierName}</span>
                                  <span className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums">
                                    ₹{cq.totalCharge.toFixed(0)}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-neutral-500 tabular-nums">
                                  <span>{cq.estimatedDays === 0 ? 'Same-Day' : `${cq.estimatedDays}d`}</span>
                                  <span>·</span>
                                  <span className="inline-flex items-center gap-0.5">
                                    <Star className="h-3 w-3 text-amber-500 fill-amber-500" />
                                    {cq.reliabilityScore}
                                  </span>
                                  <span>·</span>
                                  <span>{cq.reversePickupSupported ? 'Rev Pickup' : 'No Return'}</span>
                                  {cq.selectionBadge && (
                                    <>
                                      <span>·</span>
                                      <span className="font-bold text-indigo-600 dark:text-indigo-400">
                                        {cq.selectionBadge === 'AUTO_SELECTED'
                                          ? 'Recommended'
                                          : cq.selectionBadge === 'BEST_PRICE'
                                            ? 'Lowest Price'
                                            : 'Fastest'}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Subscribe & Save Recurring Delivery Option (#11) */}
                    <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 space-y-2.5 text-xs">
                      <label className="flex items-start justify-between gap-3 cursor-pointer select-none">
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={isSubscription}
                            onChange={(e) => setIsSubscription(e.target.checked)}
                            className="h-4 w-4 mt-0.5 rounded border-neutral-300 text-neutral-900 cursor-pointer"
                          />
                          <div>
                            <span className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                              <RefreshCw className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                              Subscribe &amp; Save 5% (Automatic Recurring Order)
                            </span>
                            <p className="text-[11px] text-neutral-500 mt-0.5">
                              Automatically re-dispatch this order on your chosen schedule. Pause, skip, or cancel anytime.
                            </p>
                          </div>
                        </div>
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">-5%</span>
                      </label>

                      {isSubscription && (
                        <div className="pl-6 flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400">Cadence:</span>
                          <select
                            value={subscriptionFrequency}
                            onChange={(e) => setSubscriptionFrequency(e.target.value as SubscriptionFrequency)}
                            className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-semibold text-neutral-900 dark:text-white"
                          >
                            <option value="weekly">Weekly (Every 7 days)</option>
                            <option value="biweekly">Bi-Weekly (Every 14 days)</option>
                            <option value="monthly">Monthly (Every 30 days)</option>
                            <option value="quarterly">Quarterly (Every 90 days)</option>
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Volumetric Weight & Multi-Warehouse Breakdown */}
                    {indianQuote && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-2">
                          <h4 className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                            <Scale className="h-3.5 w-3.5 text-neutral-500" />
                            Chargeable Weight &amp; Warehouse Origin
                          </h4>
                          <div className="space-y-1 text-[11px] text-neutral-600 dark:text-neutral-400 tabular-nums">
                            <div className="flex justify-between">
                              <span>Actual Weight</span>
                              <span className="font-mono font-semibold">{indianQuote.totalActualWeightKg} kg</span>
                            </div>
                            <div className="flex justify-between">
                              <span>Volumetric ((L×W×H)/{indianQuote.volumetricDivisor})</span>
                              <span className="font-mono font-semibold">{indianQuote.totalVolumetricWeightKg} kg</span>
                            </div>
                            <div className="flex justify-between text-neutral-900 dark:text-white font-bold border-t border-neutral-200/70 dark:border-neutral-800 pt-1">
                              <span>Billable Chargeable Weight</span>
                              <span className="font-mono">{indianQuote.totalChargeableWeightKg} kg</span>
                            </div>
                          </div>

                          {indianQuote.warehouseShipments && indianQuote.warehouseShipments.length > 0 && (
                            <div className="pt-2 border-t border-neutral-200/70 dark:border-neutral-800 space-y-1">
                              {indianQuote.warehouseShipments.map((wh) => (
                                <div key={wh.warehouseId} className="text-[11px] text-neutral-500 flex items-center gap-1.5">
                                  <Building2 className="h-3.5 w-3.5 shrink-0" />
                                  <span>
                                    Dispatch: <strong className="text-neutral-800 dark:text-neutral-200">{wh.warehouseName}</strong> (PIN{' '}
                                    {wh.pickupPincode} → {wh.deliveryPincode})
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-2">
                          <h4 className="font-bold text-neutral-900 dark:text-white">Shipping Rate Formula</h4>
                          <div className="space-y-1 text-[11px] text-neutral-600 dark:text-neutral-400 tabular-nums">
                            <div className="flex justify-between">
                              <span>Base Freight</span>
                              <span className="font-mono">₹{indianQuote.baseRate.toFixed(2)}</span>
                            </div>
                            {indianQuote.additionalWeightCharge > 0 && (
                              <div className="flex justify-between">
                                <span>Additional Weight Slab</span>
                                <span className="font-mono">₹{indianQuote.additionalWeightCharge.toFixed(2)}</span>
                              </div>
                            )}
                            {indianQuote.codCharges > 0 && (
                              <div className="flex justify-between text-amber-700 dark:text-amber-400 font-semibold">
                                <span>COD Handling Charge</span>
                                <span className="font-mono">₹{indianQuote.codCharges.toFixed(2)}</span>
                              </div>
                            )}
                            {indianQuote.fuelSurcharge > 0 && (
                              <div className="flex justify-between">
                                <span>Fuel Surcharge</span>
                                <span className="font-mono">₹{indianQuote.fuelSurcharge.toFixed(2)}</span>
                              </div>
                            )}
                            {indianQuote.remoteAreaSurcharge > 0 && (
                              <div className="flex justify-between">
                                <span>Remote Area Surcharge</span>
                                <span className="font-mono">₹{indianQuote.remoteAreaSurcharge.toFixed(2)}</span>
                              </div>
                            )}
                            {indianQuote.freeShippingDiscount > 0 && (
                              <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                                <span>Free Shipping Discount</span>
                                <span className="font-mono">- ₹{indianQuote.freeShippingDiscount.toFixed(2)}</span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span>GST ({indianQuote.gstPercent}%)</span>
                              <span className="font-mono">₹{indianQuote.gstAmount.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between font-bold text-neutral-900 dark:text-white border-t border-neutral-200/70 dark:border-neutral-800 pt-1">
                              <span>Final Shipping Charge</span>
                              <span className="font-mono">₹{indianQuote.finalShippingCharge.toFixed(2)}</span>
                            </div>
                          </div>
                          {indianQuote.estimatedFallback && (
                            <p className="text-[10px] text-neutral-400">
                              Rate computed via configured zone/weight rules ({indianQuote.zoneCode} zone).
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-3">
                    {enviaRatesLoading && enviaRates.length === 0 ? (
                      <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
                        Fetching live shipping quotes via Envia...
                      </div>
                    ) : (
                      (enviaRates.length > 0
                        ? enviaRates
                        : [
                            {
                              carrier: 'usps',
                              carrierDescription: 'USPS',
                              service: 'ground_advantage',
                              serviceDescription: 'Standard Postal Delivery (via Envia)',
                              totalPrice: 5.99,
                              deliveryEstimate: '3-5 Business Days',
                            },
                            {
                              carrier: 'ups',
                              carrierDescription: 'UPS',
                              service: 'ground',
                              serviceDescription: 'UPS Ground Express (via Envia)',
                              totalPrice: 9.99,
                              deliveryEstimate: '2-3 Business Days',
                            },
                            {
                              carrier: 'fedex',
                              carrierDescription: 'FedEx',
                              service: 'priority_overnight',
                              serviceDescription: 'FedEx Priority Overnight (via Envia)',
                              totalPrice: 12.5,
                              deliveryEstimate: '1-2 Business Days',
                            },
                          ]
                      ).map((rate) => {
                        const isSelected = selectedCarrier === rate.carrier && selectedService === rate.service;
                        const isFree = rate.carrier === 'usps' && subtotal > 50;
                        const displayCost = isFree ? 0 : rate.totalPrice;
                        return (
                          <button
                            key={`${rate.carrier}-${rate.service}`}
                            type="button"
                            onClick={() => {
                              setSelectedCarrier(rate.carrier);
                              setSelectedService(rate.service);
                              setShippingCost(displayCost);
                              setCarrierDays(rate.deliveryEstimate);
                            }}
                            className={`w-full text-left p-4 rounded-xl border flex items-center justify-between gap-4 transition cursor-pointer ${
                              isSelected
                                ? 'border-neutral-800 bg-neutral-50/50 dark:border-white dark:bg-neutral-800/40'
                                : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/20'
                            }`}
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                                  {rate.serviceDescription || `${rate.carrierDescription} Shipping`}
                                </h4>
                                <span className="text-[10px] font-mono uppercase text-neutral-400">
                                  {rate.carrierDescription}
                                </span>
                              </div>
                              <p className="text-[10px] text-neutral-400 mt-0.5">Estimated timeline: {rate.deliveryEstimate}</p>
                            </div>
                            <span className="text-xs font-mono font-bold text-neutral-900 dark:text-neutral-200 tabular-nums">
                              {isFree ? 'FREE' : formatPrice(displayCost)}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                <div className="flex gap-4 mt-6">
                  <button
                    type="button"
                    onClick={handlePrevStep}
                    className="flex-1 py-3 px-4 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-xl font-bold text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer"
                  >
                    Back to Address
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 px-4 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-950 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    Proceed to Payment
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </form>
            )}

            {/* STEP 3: PAYMENT GATEWAY OR COD CONFIRMATION */}
            {step === 3 && (
              <form onSubmit={handleCheckoutSubmit} className="space-y-6">
                <h3 className="text-sm font-black tracking-wider text-neutral-500 uppercase font-mono flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4" />
                  {t('checkout.payment')}
                </h3>

                {/* Gateway Strategy Choice */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSelectGateway('razorpay')}
                    className={`py-2.5 px-2 text-center rounded-xl border text-xs font-bold transition cursor-pointer ${
                      paymentGateway === 'razorpay'
                        ? 'border-neutral-900 bg-neutral-50 dark:border-white dark:bg-neutral-800/60 text-neutral-950 dark:text-white'
                        : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 text-neutral-500'
                    }`}
                  >
                    Razorpay / UPI
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectGateway('stripe')}
                    className={`py-2.5 px-2 text-center rounded-xl border text-xs font-bold transition cursor-pointer ${
                      paymentGateway === 'stripe'
                        ? 'border-neutral-900 bg-neutral-50 dark:border-white dark:bg-neutral-800/60 text-neutral-950 dark:text-white'
                        : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 text-neutral-500'
                    }`}
                  >
                    Stripe Card
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectGateway('paypal')}
                    className={`py-2.5 px-2 text-center rounded-xl border text-xs font-bold transition cursor-pointer ${
                      paymentGateway === 'paypal'
                        ? 'border-neutral-900 bg-neutral-50 dark:border-white dark:bg-neutral-800/60 text-neutral-950 dark:text-white'
                        : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 text-neutral-500'
                    }`}
                  >
                    PayPal
                  </button>
                  <button
                    type="button"
                    disabled={isIndianCheckout && pincodeResult ? !pincodeResult.codAvailable : !isSixDigitIndianPin}
                    onClick={() => handleSelectGateway('cod')}
                    className={`py-2.5 px-2 text-center rounded-xl border text-xs font-bold transition ${
                      (isIndianCheckout && pincodeResult && !pincodeResult.codAvailable) || !isSixDigitIndianPin
                        ? 'border-neutral-200 dark:border-neutral-800 text-neutral-400 opacity-50 cursor-not-allowed'
                        : paymentGateway === 'cod'
                        ? 'border-neutral-900 bg-neutral-50 dark:border-white dark:bg-neutral-800/60 text-neutral-950 dark:text-white cursor-pointer'
                        : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 text-neutral-500 cursor-pointer'
                    }`}
                  >
                    Cash on Delivery
                  </button>
                </div>

                {paymentGateway === 'cod' && (
                  <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2 text-xs">
                    <div className="flex items-center gap-2 font-bold text-neutral-900 dark:text-white">
                      <Banknote className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      Cash on Delivery Selected (PIN {cleanPin})
                    </div>
                    <p className="text-neutral-600 dark:text-neutral-300">
                      Pay <strong>{formatPrice(finalTotal)}</strong> via Cash or UPI at the time of delivery. Stock will be reserved and an AWB manifest will be generated immediately upon confirmation.
                    </p>
                  </div>
                )}

                {paymentGateway === 'stripe' && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">Credit Card Number</label>
                      <input
                        type="text"
                        required
                        maxLength={19}
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value.replace(/\D/g, '').replace(/(.{4})/g, '$1 ').trim())}
                        placeholder="4111 2222 3333 4444"
                        className="w-full px-4 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">Expiration (MM/YY)</label>
                        <input
                          type="text"
                          required
                          maxLength={5}
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(e.target.value)}
                          placeholder="12/28"
                          className="w-full px-4 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">Security Code (CVV)</label>
                        <input
                          type="password"
                          required
                          maxLength={3}
                          value={cardCvv}
                          onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, ''))}
                          placeholder="321"
                          className="w-full px-4 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {paymentGateway === 'razorpay' && (
                  <div className="space-y-4">
                    <div className="flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl gap-1 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setRazorpayMethod('qr')}
                        className={`flex-1 py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                          razorpayMethod === 'qr'
                            ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white font-bold'
                            : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                        }`}
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        Dynamic QR Code
                      </button>
                      <button
                        type="button"
                        onClick={() => setRazorpayMethod('upi_id')}
                        className={`flex-1 py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                          razorpayMethod === 'upi_id'
                            ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white font-bold'
                            : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                        }`}
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        UPI VPA / ID
                      </button>
                      <button
                        type="button"
                        onClick={() => setRazorpayMethod('sdk')}
                        className={`flex-1 py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                          razorpayMethod === 'sdk'
                            ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white font-bold'
                            : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                        }`}
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        Razorpay Modal
                      </button>
                    </div>

                    <div className="p-3 bg-blue-50/80 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-xl flex items-center justify-between text-xs">
                      <span className="font-semibold text-blue-900 dark:text-blue-200">Razorpay Charge Amount:</span>
                      <span className="font-mono font-bold text-blue-900 dark:text-blue-100 text-sm tabular-nums">
                        ₹{(finalTotal * INR_PER_USD).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} INR
                      </span>
                    </div>

                    {razorpayMethod === 'qr' && (
                      <div className="space-y-3 bg-neutral-50 dark:bg-neutral-800/40 p-4 rounded-xl border border-neutral-200 dark:border-neutral-700">
                        <div className="flex flex-col sm:flex-row items-center gap-4">
                          <div className="flex flex-col items-center bg-white p-3 rounded-xl border border-neutral-200 dark:border-neutral-700 shrink-0">
                            <img
                              src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                                `upi://pay?pa=amtashop@razorpay&pn=AmtaShop&am=${(finalTotal * INR_PER_USD).toFixed(2)}&cu=INR`
                              )}`}
                              alt="UPI QR Code"
                              referrerPolicy="no-referrer"
                              className="w-36 h-36 rounded-lg object-contain"
                            />
                            <div className="flex items-center gap-1 mt-2 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" />
                              Dynamic UPI QR Ready
                            </div>
                          </div>

                          <div className="space-y-2 flex-1 text-left">
                            <h4 className="text-xs font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                              <Smartphone className="h-4 w-4 text-blue-500" />
                              Google Pay, PhonePe, Paytm &amp; CRED
                            </h4>
                            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                              Authorize ₹{(finalTotal * INR_PER_USD).toFixed(2)} INR in test mode using the button below.
                            </p>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer transition"
                        >
                          <Zap className="h-4 w-4" />
                          {loading ? 'Processing Instant QR Payment...' : 'Simulate QR Scan & Complete Payment'}
                        </button>
                      </div>
                    )}

                    {razorpayMethod === 'upi_id' && (
                      <div className="space-y-3 bg-neutral-50 dark:bg-neutral-800/40 p-4 rounded-xl border border-neutral-200 dark:border-neutral-700">
                        <div>
                          <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                            Unified Payment Interface ID (UPI VPA)
                          </label>
                          <input
                            type="text"
                            required
                            value={upiId}
                            onChange={(e) => setUpiId(e.target.value)}
                            placeholder="buyer.name@okhdfcbank"
                            className="w-full px-4 py-2 text-sm bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setUpiId('success@razorpay')}
                            className="px-2.5 py-1 bg-emerald-100 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-[10px] font-mono font-bold rounded-md cursor-pointer"
                          >
                            success@razorpay
                          </button>
                          <button
                            type="button"
                            onClick={() => setUpiId('fail@razorpay')}
                            className="px-2.5 py-1 bg-red-100 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-800 dark:text-red-300 text-[10px] font-mono font-bold rounded-md cursor-pointer"
                          >
                            fail@razorpay
                          </button>
                        </div>
                      </div>
                    )}

                    {razorpayMethod === 'sdk' && (
                      <div className="space-y-3 bg-neutral-50 dark:bg-neutral-800/40 p-4 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs">
                        <p className="text-neutral-600 dark:text-neutral-400">
                          Launches Razorpay JS SDK Checkout window for Cards, NetBanking, Wallets and UPI.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {paymentGateway === 'paypal' && (
                  <div className="rounded-xl bg-neutral-50 dark:bg-neutral-800/40 p-4 border border-neutral-200 dark:border-neutral-800 text-center">
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      Proceeds to PayPal Sandbox authorization for your order.
                    </p>
                  </div>
                )}

                {paymentGateway !== 'cod' && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setShowSandboxTestTools((prev) => !prev)}
                      className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 underline cursor-pointer"
                    >
                      {showSandboxTestTools ? 'Hide Sandbox Test Options' : 'Sandbox Test Options (Optional)'}
                    </button>

                    {(showSandboxTestTools || simulateFailure) && (
                      <div className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200 dark:border-neutral-700 text-xs">
                        <label htmlFor="simulate-failure-toggle" className="flex items-center gap-2 cursor-pointer select-none font-medium">
                          <input
                            type="checkbox"
                            id="simulate-failure-toggle"
                            checked={simulateFailure}
                            onChange={(e) => setSimulateFailure(e.target.checked)}
                            className="h-4 w-4 rounded border-neutral-300 text-neutral-900 cursor-pointer"
                          />
                          Simulate Payment Decline (Test Stock Restoration)
                        </label>
                      </div>
                    )}
                  </div>
                )}

                <div className="bg-neutral-50 dark:bg-neutral-800/40 rounded-xl p-3 border border-neutral-200 dark:border-neutral-800 flex items-center gap-2 text-[10px] text-neutral-500 font-semibold">
                  <Shield className="h-4 w-4 text-neutral-400 shrink-0" />
                  Backend validates PIN code serviceability, courier rates, and final payable amount prior to order confirmation.
                </div>

                <div className="flex gap-4">
                  <button
                    type="button"
                    onClick={handlePrevStep}
                    className="flex-1 py-3 px-4 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-xl font-bold text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer"
                  >
                    Back to Delivery
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 py-3 px-4 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-950 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {loading
                      ? verifyingStatus || 'Processing Order...'
                      : paymentGateway === 'cod'
                      ? `Confirm COD Order (${formatPrice(finalTotal)})`
                      : `Pay ${formatPrice(finalTotal)} (${paymentGateway.toUpperCase()})`}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Right: Checkout Sidebar Order Summary Card */}
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 text-white space-y-3">
            <div className="flex items-center justify-between text-[10px]">
              <span className="flex items-center gap-1.5 font-bold text-emerald-400 uppercase tracking-wider">
                <Cpu className="h-3.5 w-3.5 text-emerald-400" />
                Smart Cart Insights
              </span>
              <span className="font-mono text-emerald-300">Active</span>
            </div>

            {aiCartLoading ? (
              <div className="flex items-center gap-2 text-[11px] text-emerald-300/80 py-1">
                <span className="animate-spin rounded-full h-3 w-3 border-2 border-emerald-400 border-t-transparent" />
                <span>Analyzing cart items...</span>
              </div>
            ) : aiCartAdvice ? (
              <p className="text-neutral-200 text-[11px] leading-relaxed">{aiCartAdvice.reply}</p>
            ) : (
              <p className="text-neutral-400 text-[11px]">
                {freeRemainingInr === 0
                  ? `Your cart qualifies for free standard shipping (threshold ₹${freeThresholdInr} met).`
                  : `Add ₹${freeRemainingInr.toFixed(0)} more (post-discount) to unlock Free Standard Shipping.`}
              </p>
            )}
          </div>

          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 space-y-5">
            <h3 className="text-xs font-black tracking-widest text-neutral-500 uppercase font-mono">Order Summary</h3>

            <div className="space-y-4 max-h-[220px] overflow-y-auto pr-2">
              {cart.map((item, idx) => {
                const prod = products[item.productId];
                if (!prod) return null;
                const finalPrice = item.customPrice !== undefined ? item.customPrice : prod.price * (1 - prod.discount / 100);
                return (
                  <div key={idx} className="flex gap-3 text-xs">
                    <img
                      src={resolveImageUrl(prod.images?.[0], { kind: 'product', label: prod.name, category: prod.category })}
                      alt={prod.name}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const fallback = getFallbackImage({ kind: 'product', label: prod.name, category: prod.category });
                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                      }}
                      className="h-10 w-10 rounded object-cover"
                    />
                    <div className="flex-1">
                      <h4 className="font-bold text-neutral-900 dark:text-neutral-100 line-clamp-1">{prod.name}</h4>
                      <p className="text-[10px] text-neutral-400">Qty: {item.quantity}</p>
                    </div>
                    <span className="font-mono font-bold text-neutral-900 dark:text-neutral-200 tabular-nums">
                      {formatPrice(finalPrice * item.quantity)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-neutral-200 dark:border-neutral-800 pt-4 space-y-2 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-mono font-bold text-neutral-900 dark:text-neutral-200">{formatPrice(subtotal)}</span>
              </div>

              {couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>Promo Discount</span>
                  <span className="font-mono">- {formatPrice(couponDiscount)}</span>
                </div>
              )}

              {subscriptionDiscount > 0 && (
                <div className="flex justify-between text-indigo-600 dark:text-indigo-400 font-semibold">
                  <span>Subscribe &amp; Save (5% · {subscriptionFrequency})</span>
                  <span className="font-mono">- {formatPrice(subscriptionDiscount)}</span>
                </div>
              )}

              <div className="flex justify-between">
                <span>
                  Shipping ({selectedService}
                  {indianPaymentMode === 'cod' && isSixDigitIndianPin ? ' + COD' : ''})
                </span>
                <span className="font-mono font-bold text-neutral-900 dark:text-neutral-200">
                  {shippingCost === 0 ? 'FREE' : formatPrice(shippingCost)}
                </span>
              </div>

              {indianQuote?.codCharges ? (
                <div className="flex justify-between text-[11px] text-amber-700 dark:text-amber-400">
                  <span>Includes COD Fee</span>
                  <span className="font-mono">₹{indianQuote.codCharges.toFixed(2)}</span>
                </div>
              ) : null}

              <div className="flex justify-between">
                <span>Est. Tax</span>
                <span className="font-mono font-bold text-neutral-900 dark:text-neutral-200">{formatPrice(taxAmount)}</span>
              </div>

              <div className="border-t border-neutral-200 dark:border-neutral-800 pt-3 flex justify-between items-baseline">
                <span className="text-sm font-black text-neutral-900 dark:text-white">Total Payable</span>
                <span className="text-lg font-black font-mono text-neutral-900 dark:text-white">{formatPrice(finalTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

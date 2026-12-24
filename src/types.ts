/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Address {
  id: string;
  name: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
  type: 'shipping' | 'billing';
}

export interface User {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: 'customer' | 'seller' | 'admin';
  avatar: string;
  phone?: string;
  addresses: Address[];
  createdAt: string;
}

export interface ProductVariant {
  name: string;
  options: string[];
}

export interface ShippingInfo {
  weight: number;
  dimensions: string;
  estimatedDays: string;
  returnPolicy: string;
  cost: number;
}

export interface ProductMedia {
  id: string;
  productId: string;
  mediaType: 'image' | 'video' | '3d_model';
  fileName: string;
  mediaUrl: string;
  thumbnailUrl?: string;
  displayOrder: number;
  isPrimary: boolean;
  createdAt?: string;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  images: string[];
  price: number;
  discount: number; // percentage
  category: string;
  brand: string;
  sku: string;
  stock: number;
  rating: number;
  reviewsCount: number;
  tags: string[];
  specifications: Record<string, string>;
  variants: ProductVariant[];
  shippingInfo: ShippingInfo;
  sellerId?: string;
  videoUrl?: string;
  createdAt?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  image: string;
  description: string;
}

export interface CartItem {
  productId: string;
  variant: Record<string, string>;
  quantity: number;
  customPrice?: number;
}

export interface Cart {
  userId: string | null;
  items: CartItem[];
}

export interface ReviewReply {
  userName: string;
  comment: string;
  date: string;
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  title: string;
  comment: string;
  date: string;
  verifiedPurchase: boolean;
  likes: number;
  replies: ReviewReply[];
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percentage' | 'flat' | 'bogo' | 'free_shipping';
  value: number;
  minPurchase: number;
  expiryDate: string;
  active: boolean;
  usageLimit: number;
  usageCount: number;
}

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  variant: Record<string, string>;
  image: string;
}

export interface OrderTrackingStep {
  status: string;
  date: string;
  description: string;
  labelUrl?: string;
  trackUrl?: string;
  meta?: Record<string, any>;
}

export type CourierSelectionStrategy = 'BALANCED' | 'CHEAPEST' | 'FASTEST';

export type SubscriptionFrequency = 'weekly' | 'biweekly' | 'monthly' | 'quarterly';

export interface ReversePickupInfo {
  id?: string;
  reverseAwb: string;
  courierCode: string;
  reason: string;
  pickupSlot: string;
  pickupPincode?: string;
  returnWarehouseId?: string;
  returnImages?: string[];
  scheduledAt: string;
  status: string;
}

export interface SubscriptionOrder {
  id: string;
  userId: string | null;
  guestEmail?: string;
  items: OrderItem[];
  frequency: SubscriptionFrequency;
  status: 'active' | 'paused' | 'cancelled';
  discountPercent: number;
  shippingAddress: Address;
  billingAddress: Address;
  paymentMethod: string;
  shippingCarrier?: string;
  shippingService?: string;
  selectionStrategy?: CourierSelectionStrategy;
  totalAmount: number;
  currency: string;
  nextRunAt: string;
  lastRunAt?: string | null;
  runCount: number;
  lastOrderId?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface Order {
  id: string;
  userId: string | null;
  guestEmail?: string;
  currency?: string;
  items: OrderItem[];
  shippingAddress: Address;
  billingAddress: Address;
  paymentMethod: string;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  orderStatus: 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'returned';
  couponApplied: string | null;
  discountAmount: number;
  taxAmount: number;
  shippingCost: number;
  totalAmount: number;
  stockDeducted?: boolean;
  gatewayOrderId?: string;
  paymentMode?: 'live' | 'sandbox';
  transactionId?: string | null;
  shippingCarrier?: string;
  shippingService?: string;
  shippingLabelUrl?: string | null;
  shippingTrackUrl?: string | null;
  enviaShipmentId?: string | null;
  trackingNumber: string | null;
  trackingCarrier: string | null;
  trackingHistory: OrderTrackingStep[];
  deliveryOtp?: string | null;
  deliveryOtpVerified?: boolean;
  deliveryOtpVerifiedAt?: string | null;
  subscriptionId?: string | null;
  courierSelectionStrategy?: CourierSelectionStrategy;
  reversePickup?: ReversePickupInfo | null;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  buyerId: string | null;
  sellerId: string | null;
  amount: number;
  commissionRate: number;
  buyerCashback: number;
  status: 'pending' | 'completed' | 'failed' | 'refunded';
  gateway?: string | null;
  paymentMethod?: string | null;
  gatewayOrderId?: string | null;
  transactionId?: string | null;
  currency?: string;
  paymentMode?: string | null;
  failureReason?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface AnalyticsSummary {
  revenue: number;
  salesCount: number;
  usersCount: number;
  ordersCount: number;
  conversionRate: number;
  recentOrders: Order[];
  topProducts: {
    id: string;
    name: string;
    sales: number;
    revenue: number;
    image: string;
  }[];
  monthlySales: {
    month: string;
    sales: number;
    revenue: number;
  }[];
}

export interface PriceSource {
  sourceName: string;
  url: string;
  price: number;
  matchRating: string;
}

export interface PriceComparisonResult {
  avgWebPrice: number;
  currency: string;
  priceRating: string;
  sources: PriceSource[];
  aiAdvice: string;
  isFallback?: boolean;
}

export interface BargainComment {
  id: string;
  sender: 'customer' | 'seller' | 'system';
  senderName: string;
  text: string;
  timestamp: string;
}

export interface BargainOffer {
  id: string;
  userId: string | null;
  userName: string;
  productId: string;
  productName: string;
  originalPrice: number;
  offeredPrice: number;
  counterPrice?: number;
  status: 'pending' | 'accepted' | 'countered' | 'rejected';
  createdAt: string;
  comments: BargainComment[];
}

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

export type ToastType = 'cart' | 'wishlist' | 'checkout' | 'success' | 'info' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  image?: string;
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
  timestamp?: number;
}



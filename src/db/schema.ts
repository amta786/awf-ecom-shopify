import { relations } from 'drizzle-orm';
import { boolean, integer, pgTable, text, timestamp, doublePrecision } from 'drizzle-orm/pg-core';

// Define the 'users' table
export const users = pgTable('users', {
  id: text('id').primaryKey(), // We use the user's ID/UID directly
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  password: text('password').default('customer123'),
  role: text('role').notNull().default('customer'), // 'customer' | 'seller' | 'admin'
  avatar: text('avatar'),
  phone: text('phone'),
  addresses: text('addresses'), // JSON serialized string of addresses
  totalSpent: doublePrecision('total_spent').default(0).notNull(), // Cumulative purchases
  totalEarned: doublePrecision('total_earned').default(0).notNull(), // Cumulative sales for sellers
  loyaltyTier: text('loyalty_tier').default('Bronze').notNull(), // 'Bronze' | 'Silver' | 'Gold' | 'Platinum'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Define the 'products' table
export const products = pgTable('products', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  images: text('images').notNull(), // JSON serialized string of image URLs
  price: doublePrecision('price').notNull(),
  discount: doublePrecision('discount').default(0).notNull(),
  category: text('category').notNull(),
  brand: text('brand').notNull(),
  sku: text('sku').notNull(),
  stock: integer('stock').notNull(),
  rating: doublePrecision('rating').default(0).notNull(),
  reviewsCount: integer('reviews_count').default(0).notNull(),
  tags: text('tags'), // JSON serialized string of tags
  specifications: text('specifications'), // JSON serialized string
  variants: text('variants'), // JSON serialized string
  shippingInfo: text('shipping_info'), // JSON serialized string
  sellerId: text('seller_id'),
  videoUrl: text('video_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Define the 'product_media' table
export const productMedia = pgTable('product_media', {
  id: text('id').primaryKey(),
  productId: text('product_id').notNull(),
  mediaType: text('media_type').notNull(), // 'image' | 'video' | '3d_model'
  fileName: text('file_name').notNull(),
  mediaUrl: text('media_url').notNull(),
  thumbnailUrl: text('thumbnail_url'),
  displayOrder: integer('display_order').default(0).notNull(),
  isPrimary: boolean('is_primary').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Define the 'orders' table
export const orders = pgTable('orders', {
  id: text('id').primaryKey(),
  userId: text('user_id'), // Reference to users.id (nullable for guest)
  guestEmail: text('guest_email'),
  currency: text('currency').default('USD').notNull(),
  items: text('items').notNull(), // JSON serialized OrderItem[]
  shippingAddress: text('shipping_address').notNull(), // JSON serialized Address
  billingAddress: text('billing_address').notNull(), // JSON serialized Address
  paymentMethod: text('payment_method').notNull(),
  paymentStatus: text('payment_status').notNull(), // 'pending' | 'paid' | 'failed' | 'refunded'
  orderStatus: text('order_status').notNull(), // 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'returned'
  couponApplied: text('coupon_applied'),
  discountAmount: doublePrecision('discount_amount').default(0).notNull(),
  taxAmount: doublePrecision('tax_amount').default(0).notNull(),
  shippingCost: doublePrecision('shipping_cost').default(0).notNull(),
  totalAmount: doublePrecision('total_amount').notNull(),
  stockDeducted: boolean('stock_deducted').default(true).notNull(),
  gatewayOrderId: text('gateway_order_id'),
  paymentMode: text('payment_mode').default('sandbox'),
  transactionId: text('transaction_id'),
  shippingCarrier: text('shipping_carrier'),
  shippingService: text('shipping_service'),
  shippingLabelUrl: text('shipping_label_url'),
  shippingTrackUrl: text('shipping_track_url'),
  enviaShipmentId: text('envia_shipment_id'),
  trackingNumber: text('tracking_number'),
  trackingCarrier: text('tracking_carrier'),
  trackingHistory: text('tracking_history'), // JSON serialized tracking steps
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Define the 'payments' table to satisfy the unique identifier and benefits tracking
export const payments = pgTable('payments', {
  id: text('id').primaryKey(), // Unique transaction identifier
  orderId: text('order_id').notNull(),
  buyerId: text('buyer_id'), // References users.id (buyer)
  sellerId: text('seller_id'), // References users.id (seller of the item)
  amount: doublePrecision('amount').notNull(),
  commissionRate: doublePrecision('commission_rate').default(10).notNull(), // % fee taken from seller
  buyerCashback: doublePrecision('buyer_cashback').default(0).notNull(), // Benefit cashback returned to buyer
  status: text('status').notNull().default('pending'), // 'pending' | 'completed' | 'failed' | 'refunded'
  gateway: text('gateway'),
  paymentMethod: text('payment_method'),
  gatewayOrderId: text('gateway_order_id'),
  transactionId: text('transaction_id'),
  currency: text('currency').default('USD').notNull(),
  paymentMode: text('payment_mode').default('sandbox'),
  failureReason: text('failure_reason'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Define Relationships
export const usersRelations = relations(users, ({ many }) => ({
  orders: many(orders),
  paymentsAsBuyer: many(payments, { relationName: 'buyerPayments' }),
  paymentsAsSeller: many(payments, { relationName: 'sellerPayments' }),
}));

export const productsRelations = relations(products, ({ many }) => ({
  media: many(productMedia),
}));

export const productMediaRelations = relations(productMedia, ({ one }) => ({
  product: one(products, {
    fields: [productMedia.productId],
    references: [products.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
  payments: many(payments),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  order: one(orders, {
    fields: [payments.orderId],
    references: [orders.id],
  }),
  buyer: one(users, {
    fields: [payments.buyerId],
    references: [users.id],
    relationName: 'buyerPayments',
  }),
  seller: one(users, {
    fields: [payments.sellerId],
    references: [users.id],
    relationName: 'sellerPayments',
  }),
}));

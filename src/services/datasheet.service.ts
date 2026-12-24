/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import { Product, Category, User, Order, Coupon, Review, AnalyticsSummary, ProductMedia, PaymentRecord, SubscriptionOrder } from '../types';
import { db, ensureDatabaseSchema, poolProxy, isDatabaseConfigured } from '../db/index';
import { users, products, orders, payments, productMedia } from '../db/schema';
import { eq, sql, desc } from 'drizzle-orm';
import { SpringBackendService, isSpringBackendConfigured } from './springBackend.service';
import { sanitizeOrderForViewer } from './security.service';

const BUNDLED_DB_DIR = path.join(process.cwd(), 'datasheet');
const BUNDLED_DB_FILE = path.join(BUNDLED_DB_DIR, 'db.json');
const TMP_DB_DIR = path.join('/tmp', 'datasheet');
const TMP_DB_FILE = path.join(TMP_DB_DIR, 'db.json');

const isServerlessRuntime = () =>
  Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      (globalThis as any).__APEX_SERVERLESS__
  );

let writableDbDir = isServerlessRuntime() ? TMP_DB_DIR : BUNDLED_DB_DIR;
let writableDbFile = isServerlessRuntime() ? TMP_DB_FILE : BUNDLED_DB_FILE;

// Initial seed data
const initialCategories: Category[] = [
  {
    id: 'cat_electronics',
    name: 'Electronics',
    slug: 'electronics',
    image: '/images/mech-keyboard.jpg',
    description: 'Smartphones, mechanical keyboards, headphones, smartwatches, and other premium gear.'
  },
  {
    id: 'cat_fashion',
    name: 'Fashion & Apparel',
    slug: 'fashion',
    image: '/images/leather-wallet.jpg',
    description: 'High-quality cotton tees, elegant leather wallets, and contemporary styling.'
  },
  {
    id: 'cat_home',
    name: 'Home & Living',
    slug: 'home-living',
    image: '/images/ceramic-mug.jpg',
    description: 'Ceramic mugs, minimalist desk organizers, and essential modern furniture additions.'
  },
  {
    id: 'cat_beauty',
    name: 'Beauty & Wellness',
    slug: 'beauty',
    image: '/images/face-serum.jpg',
    description: 'Organic face serums, skincare essentials, and wellness products for daily routines.'
  }
];

const initialProducts: Product[] = [
  {
    id: 'prod_anc_headphones',
    name: 'SonicWave Elite ANC Headphones',
    description: 'Experience professional-grade hybrid active noise cancelling with 40-hour battery life, high-res audio certification, and plush memory foam earcups for ultimate long-session comfort.',
    images: [
      '/images/anc-headphones.jpg',
      '/images/hero-audio-banner.jpg'
    ],
    price: 199.99,
    discount: 15,
    category: 'Electronics',
    brand: 'SonicWave',
    sku: 'SW-ANC-09X',
    stock: 45,
    rating: 4.8,
    reviewsCount: 3,
    tags: ['headphones', 'noise cancelling', 'anc', 'wireless', 'audio'],
    specifications: {
      'Driver Unit': '40mm Dynamic Drivers',
      'Frequency Response': '20Hz - 40kHz',
      'Connectivity': 'Bluetooth 5.2 / 3.5mm Jack',
      'Battery Life': 'Up to 40 Hours (ANC On)',
      'Water Resistance': 'IPX4 Splash Resistant'
    },
    variants: [
      { name: 'Color', options: ['Matte Black', 'Carbon Gray', 'Nordic Silver'] }
    ],
    shippingInfo: {
      weight: 0.35,
      dimensions: '20 x 18 x 8 cm',
      estimatedDays: '2-4 Business Days',
      returnPolicy: '30-day hassle-free return policy.',
      cost: 0
    },
    sellerId: 'user_seller'
  },
  {
    id: 'prod_mech_keyboard',
    name: 'AWFType Pro Mechanical Keyboard',
    description: 'Hot-swappable mechanical gaming keyboard featuring premium linear red switches, double-shot PBT keycaps, customized acoustic foam padding, and per-key customizable RGB backlighting.',
    images: [
      '/images/mech-keyboard.jpg',
      '/images/hero-audio-banner.jpg'
    ],
    price: 129.99,
    discount: 10,
    category: 'Electronics',
    brand: 'AWFType',
    sku: 'AT-MECH-TKL',
    stock: 12,
    rating: 4.6,
    reviewsCount: 2,
    tags: ['keyboard', 'mechanical', 'rgb', 'gaming', 'office'],
    specifications: {
      'Layout': 'Tenkeyless (80%)',
      'Switch Type': 'Linear Red (Pre-lubed)',
      'Keycaps': 'Double-shot PBT OEM Profile',
      'Connection': 'Detachable USB-C',
      'Compatibility': 'Windows, macOS, Linux'
    },
    variants: [
      { name: 'Switch', options: ['Linear Red', 'Tactile Brown', 'Clicky Blue'] }
    ],
    shippingInfo: {
      weight: 0.95,
      dimensions: '36 x 14 x 4 cm',
      estimatedDays: '3-5 Business Days',
      returnPolicy: '30-day returns accepted in original packaging.',
      cost: 5.99
    },
    sellerId: 'user_seller'
  },
  {
    id: 'prod_leather_wallet',
    name: 'Heritage Full-Grain Leather Wallet',
    description: 'Handcrafted from ethically sourced, vegetable-tanned full-grain leather. Designed to hold up to 10 cards and flat cash, complete with integrated RFID-blocking technology for digital security.',
    images: [
      '/images/leather-wallet.jpg'
    ],
    price: 49.99,
    discount: 0,
    category: 'Fashion & Apparel',
    brand: 'Heritage Craft',
    sku: 'HC-WAL-BRN',
    stock: 150,
    rating: 4.9,
    reviewsCount: 1,
    tags: ['wallet', 'leather', 'accessories', 'handmade', 'rfid'],
    specifications: {
      'Material': 'Vegetable-Tanned Full-Grain Cowhide Leather',
      'Dimensions': '11 x 8.5 x 1.5 cm',
      'Card Slots': '6 Dedicated, 2 Hidden Pockets',
      'RFID Protection': 'Yes, 13.56 MHz shielding'
    },
    variants: [
      { name: 'Color', options: ['Tan Brown', 'Classic Black', 'Forest Green'] }
    ],
    shippingInfo: {
      weight: 0.12,
      dimensions: '13 x 10 x 3 cm',
      estimatedDays: '2-5 Business Days',
      returnPolicy: 'Lifetime warranty against stitching failure.',
      cost: 3.50
    },
    sellerId: 'user_seller'
  },
  {
    id: 'prod_face_serum',
    name: 'GlowRadiance Hydrating Vitamin C Serum',
    description: 'Revitalize dull skin with our award-winning, organic 15% Vitamin C serum. Enhanced with botanical Hyaluronic Acid and Vitamin E to brighten skin tone, reduce fine lines, and hydrate deeply.',
    images: [
      '/images/face-serum.jpg'
    ],
    price: 34.99,
    discount: 20,
    category: 'Beauty & Wellness',
    brand: 'GlowRadiance',
    sku: 'GR-VITC-30',
    stock: 85,
    rating: 4.7,
    reviewsCount: 2,
    tags: ['serum', 'skincare', 'vitamin c', 'organic', 'vegan'],
    specifications: {
      'Volume': '30ml / 1 fl. oz',
      'Skin Type': 'All Skin Types (Dermatologist Tested)',
      'Key Active': '15% L-Ascorbic Acid (Vitamin C)',
      'Free From': 'Parabens, Sulfates, Artificial Fragrance'
    },
    variants: [],
    shippingInfo: {
      weight: 0.15,
      dimensions: '10 x 4 x 4 cm',
      estimatedDays: '3-6 Business Days',
      returnPolicy: '30-day money-back guarantee, even if opened.',
      cost: 0
    },
    sellerId: 'user_seller'
  },
  {
    id: 'prod_ceramic_mug',
    name: 'Artisanal Speckled Ceramic Mug',
    description: 'Wheel-thrown stoneware coffee cup featuring a custom organic speckled glaze, a satisfyingly thick wide-grip handle, and flat base for premium heat retention during slow mornings.',
    images: [
      '/images/ceramic-mug.jpg'
    ],
    price: 24.99,
    discount: 5,
    category: 'Home & Living',
    brand: 'Clay & Co',
    sku: 'CC-MUG-SPEC',
    stock: 32,
    rating: 4.5,
    reviewsCount: 1,
    tags: ['mug', 'ceramic', 'handmade', 'coffee', 'kitchenware'],
    specifications: {
      'Material': 'High-fire Durable Stoneware Clay',
      'Capacity': '380ml / 13 oz',
      'Care': 'Dishwasher and Microwave Safe',
      'Finish': 'Matte Speckled Exterior, Gloss White Interior'
    },
    variants: [
      { name: 'Glaze Pattern', options: ['Speckled Sand', 'Ocean Mist', 'Slate Gray'] }
    ],
    shippingInfo: {
      weight: 0.48,
      dimensions: '12 x 12 x 10 cm',
      estimatedDays: '2-4 Business Days',
      returnPolicy: 'Damaged on arrival items replaced immediately.',
      cost: 4.99
    },
    sellerId: 'user_seller'
  }
];

const initialUsers: User[] = [
  {
    id: 'user_admin',
    name: 'Admin User',
    email: 'admin@ecommerce.com',
    password: 'admin123', // Stored in plain text for simplicity and seed purposes
    role: 'admin',
    avatar: "data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20viewBox%3D'0%200%20120%20120'%3E%3Crect%20width%3D'120'%20height%3D'120'%20rx%3D'60'%20fill%3D'%2318181b'%2F%3E%3Ctext%20x%3D'60'%20y%3D'68'%20text-anchor%3D'middle'%20font-family%3D'sans-serif'%20font-size%3D'40'%20font-weight%3D'700'%20fill%3D'%23fff'%3EAU%3C%2Ftext%3E%3C%2Fsvg%3E",
    phone: '+1 (555) 019-2831',
    addresses: [
      {
        id: 'addr_admin_hq',
        name: 'HQ Operations Office',
        street: '100 Innovation Way, Suite 400',
        city: 'San Francisco',
        state: 'CA',
        postalCode: '94107',
        country: 'United States',
        phone: '+1 (555) 019-2831',
        type: 'shipping'
      }
    ],
    createdAt: new Date().toISOString()
  },
  {
    id: 'user_seller',
    name: 'AWF Merchant Co.',
    email: 'seller@ecommerce.com',
    password: 'seller123',
    role: 'seller',
    avatar: "data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20viewBox%3D'0%200%20120%20120'%3E%3Crect%20width%3D'120'%20height%3D'120'%20rx%3D'60'%20fill%3D'%230f172a'%2F%3E%3Ctext%20x%3D'60'%20y%3D'68'%20text-anchor%3D'middle'%20font-family%3D'sans-serif'%20font-size%3D'40'%20font-weight%3D'700'%20fill%3D'%23fff'%3EAM%3C%2Ftext%3E%3C%2Fsvg%3E",
    phone: '+1 (555) 041-9988',
    addresses: [
      {
        id: 'addr_seller_wh',
        name: 'East Coast Distribution Center',
        street: '450 Logistics Blvd',
        city: 'Newark',
        state: 'NJ',
        postalCode: '07101',
        country: 'United States',
        phone: '+1 (555) 041-9988',
        type: 'shipping'
      }
    ],
    createdAt: new Date().toISOString()
  },
  {
    id: 'user_customer',
    name: 'Jane Doe',
    email: 'customer@ecommerce.com',
    password: 'customer123',
    role: 'customer',
    avatar: "data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20viewBox%3D'0%200%20120%20120'%3E%3Crect%20width%3D'120'%20height%3D'120'%20rx%3D'60'%20fill%3D'%23064e3b'%2F%3E%3Ctext%20x%3D'60'%20y%3D'68'%20text-anchor%3D'middle'%20font-family%3D'sans-serif'%20font-size%3D'40'%20font-weight%3D'700'%20fill%3D'%23fff'%3EJD%3C%2Ftext%3E%3C%2Fsvg%3E",
    phone: '+1 (555) 123-4567',
    addresses: [
      {
        id: 'addr_customer_home',
        name: 'Jane Doe (Home)',
        street: '742 Evergreen Terrace',
        city: 'Springfield',
        state: 'IL',
        postalCode: '62704',
        country: 'United States',
        phone: '+1 (555) 123-4567',
        type: 'shipping'
      }
    ],
    createdAt: new Date().toISOString()
  }
];

const initialCoupons: Coupon[] = [
  {
    id: 'coup_save15',
    code: 'SAVE15',
    type: 'percentage',
    value: 15,
    minPurchase: 50.00,
    expiryDate: '2026-12-31T23:59:59Z',
    active: true,
    usageLimit: 1000,
    usageCount: 24
  },
  {
    id: 'coup_flat10',
    code: 'WELCOME10',
    type: 'flat',
    value: 10.00,
    minPurchase: 30.00,
    expiryDate: '2026-12-31T23:59:59Z',
    active: true,
    usageLimit: 5000,
    usageCount: 142
  },
  {
    id: 'coup_freeship',
    code: 'FREESHIP',
    type: 'free_shipping',
    value: 0,
    minPurchase: 20.00,
    expiryDate: '2026-08-30T23:59:59Z',
    active: true,
    usageLimit: 500,
    usageCount: 88
  }
];

const initialReviews: Review[] = [
  {
    id: 'rev_1',
    productId: 'prod_anc_headphones',
    userId: 'user_customer',
    userName: 'Jane Doe',
    rating: 5,
    title: 'Mind-blowing sound quality!',
    comment: 'The hybrid ANC on these headphones blocks out almost all the office noise and the train hum. Super comfortable even when wearing for 6+ hours. The battery life holds up exactly as advertised!',
    date: '2026-06-20T10:14:22Z',
    verifiedPurchase: true,
    likes: 8,
    replies: [
      {
        userName: 'SonicWave Support',
        comment: 'Thank you for your fantastic feedback, Jane! We are thrilled to hear that the ANC is helping you stay focused and comfortable.',
        date: '2026-06-21T09:00:00Z'
      }
    ]
  },
  {
    id: 'rev_2',
    productId: 'prod_anc_headphones',
    userId: 'user_admin',
    userName: 'Alex Carter',
    rating: 4,
    title: 'Solid build, great audio',
    comment: 'Soundstage is expansive, deep bass but not overwhelming. Highs are crisp. Docked one star because the carrying case is a bit bulky, but the headphones themselves are gorgeous.',
    date: '2026-06-24T14:32:00Z',
    verifiedPurchase: true,
    likes: 3,
    replies: []
  },
  {
    id: 'rev_3',
    productId: 'prod_face_serum',
    userId: 'user_customer',
    userName: 'Jane Doe',
    rating: 5,
    title: 'My skin is literally glowing!',
    comment: 'Been using this daily in my morning routine for two weeks. Dark spots have visibly faded, skin feels intensely hydrated, and it has absolutely zero sticky residue. Highly recommend!',
    date: '2026-07-02T18:11:05Z',
    verifiedPurchase: true,
    likes: 12,
    replies: []
  }
];

const initialOrders: Order[] = [
  {
    id: 'ord_1001',
    userId: 'user_customer',
    items: [
      {
        productId: 'prod_anc_headphones',
        name: 'SonicWave Elite ANC Headphones',
        price: 199.99,
        quantity: 1,
        variant: { 'Color': 'Matte Black' },
        image: '/images/anc-headphones.jpg'
      }
    ],
    shippingAddress: {
      id: 'addr_customer_home',
      name: 'Jane Doe',
      street: '742 Evergreen Terrace',
      city: 'Springfield',
      state: 'IL',
      postalCode: '62704',
      country: 'United States',
      phone: '+1 (555) 123-4567',
      type: 'shipping'
    },
    billingAddress: {
      id: 'addr_customer_home',
      name: 'Jane Doe',
      street: '742 Evergreen Terrace',
      city: 'Springfield',
      state: 'IL',
      postalCode: '62704',
      country: 'United States',
      phone: '+1 (555) 123-4567',
      type: 'billing'
    },
    paymentMethod: 'Stripe Credit Card',
    paymentStatus: 'paid',
    orderStatus: 'delivered',
    couponApplied: 'WELCOME10',
    discountAmount: 10.00,
    taxAmount: 14.25,
    shippingCost: 0,
    totalAmount: 189.99,
    trackingNumber: 'TRK-US-99812A',
    trackingCarrier: 'UPS',
    trackingHistory: [
      { status: 'Delivered', date: '2026-07-01T15:30:00Z', description: 'Package handed directly to resident.' },
      { status: 'Out for Delivery', date: '2026-07-01T08:15:00Z', description: 'Package out for local delivery.' },
      { status: 'In Transit', date: '2026-06-29T22:40:00Z', description: 'Arrived at local hub facility.' },
      { status: 'Processing', date: '2026-06-28T10:00:00Z', description: 'Order paid and preparing for shipment.' }
    ],
    createdAt: '2026-06-28T10:00:00Z'
  }
];

interface DatasheetDb {
  products: Product[];
  categories: Category[];
  users: User[];
  orders: Order[];
  payments: PaymentRecord[];
  coupons: Coupon[];
  reviews: Review[];
  product_media: ProductMedia[];
  subscriptions: SubscriptionOrder[];
}

export class DatasheetService {
  private static db: DatasheetDb | null = null;
  private static hasProductMediaTable: boolean | null = null;
  private static lastProductsSyncAt = 0;
  private static inFlightProductsSync: Promise<void> | null = null;
  private static lastUsersSyncAt = 0;
  private static inFlightUsersSync: Promise<void> | null = null;
  private static lastOrdersSyncAt = 0;
  private static inFlightOrdersSync: Promise<void> | null = null;
  private static pendingProductWrites: Set<Promise<any>> = new Set();
  private static unsyncedProductIds: Set<string> = new Set();
  private static unsyncedUserIds: Set<string> = new Set();
  private static unsyncedOrderIds: Set<string> = new Set();
  private static productWriteEpoch = 0;

  private static safeJsonParse<T>(val: any, fallback: T): T {
    if (val === null || val === undefined) return fallback;
    if (typeof val !== 'string') return val as T;
    const trimmed = val.trim();
    if (!trimmed) return fallback;
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      return fallback;
    }
  }

  private static safeImagesParse(val: any): string[] {
    if (Array.isArray(val)) return val.filter(Boolean).map(String);
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return [];
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.filter(Boolean).map(String);
        if (typeof parsed === 'string' && parsed.trim()) return [parsed.trim()];
      } catch {
        return [trimmed];
      }
    }
    return [];
  }

  private static async checkProductMediaTableExists(): Promise<boolean> {
    if (this.hasProductMediaTable === true) return true;
    try {
      const res = await (poolProxy as any).query("SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'product_media' LIMIT 1");
      const exists = Boolean(res?.rows?.length && res.rows.length > 0);
      if (exists) {
        this.hasProductMediaTable = true;
      }
      return exists;
    } catch {
      return false;
    }
  }

  // Initialize and load database (safe on both writable Node hosts and read-only serverless runtimes)
  private static init() {
    if (this.db) return;

    const createDefaultDb = (): DatasheetDb => ({
      products: [...initialProducts],
      categories: [...initialCategories],
      users: [...initialUsers],
      orders: [...initialOrders],
      payments: [],
      coupons: [...initialCoupons],
      reviews: [...initialReviews],
      product_media: [],
      subscriptions: [],
    });

    const candidateFiles = isServerlessRuntime()
      ? [TMP_DB_FILE, BUNDLED_DB_FILE]
      : [BUNDLED_DB_FILE, TMP_DB_FILE];

    let loadedDb: DatasheetDb | null = null;
    for (const file of candidateFiles) {
      try {
        if (fs.existsSync(file)) {
          const raw = fs.readFileSync(file, 'utf-8');
          const parsed = JSON.parse(raw) as DatasheetDb;
          if (parsed && typeof parsed === 'object') {
            loadedDb = parsed;
            break;
          }
        }
      } catch (e) {
        console.warn(`[DatasheetService] Could not read cache file ${file}:`, e);
      }
    }

    if (loadedDb) {
      if (!Array.isArray(loadedDb.products) || loadedDb.products.length === 0) {
        loadedDb.products = [...initialProducts];
      }
      if (!Array.isArray(loadedDb.categories) || loadedDb.categories.length === 0) {
        loadedDb.categories = [...initialCategories];
      }
      if (!Array.isArray(loadedDb.users) || loadedDb.users.length === 0) {
        loadedDb.users = [...initialUsers];
      }
      if (!Array.isArray(loadedDb.orders)) {
        loadedDb.orders = [...initialOrders];
      }
      if (!Array.isArray(loadedDb.coupons) || loadedDb.coupons.length === 0) {
        loadedDb.coupons = [...initialCoupons];
      }
      if (!Array.isArray(loadedDb.reviews)) {
        loadedDb.reviews = [...initialReviews];
      }
      if (!Array.isArray(loadedDb.product_media)) {
        loadedDb.product_media = [];
      }
      if (!Array.isArray(loadedDb.payments)) {
        loadedDb.payments = [];
      }
      if (!Array.isArray(loadedDb.subscriptions)) {
        loadedDb.subscriptions = [];
      }
      this.db = loadedDb;
    } else {
      this.db = createDefaultDb();
      this.save();
    }
  }

  private static extractOrderLogisticsMeta(trackingHistory: any[], existingOrder?: Partial<Order>) {
    let deliveryOtp = existingOrder?.deliveryOtp ?? null;
    let deliveryOtpVerified = existingOrder?.deliveryOtpVerified ?? false;
    let deliveryOtpVerifiedAt = existingOrder?.deliveryOtpVerifiedAt ?? null;
    let subscriptionId = existingOrder?.subscriptionId ?? null;
    let courierSelectionStrategy = existingOrder?.courierSelectionStrategy;
    let reversePickup = existingOrder?.reversePickup ?? null;

    if (Array.isArray(trackingHistory)) {
      for (let i = trackingHistory.length - 1; i >= 0; i--) {
        const meta = trackingHistory[i]?.meta;
        if (!meta || typeof meta !== 'object') continue;
        if (meta.deliveryOtp) deliveryOtp = meta.deliveryOtp;
        if (typeof meta.deliveryOtpVerified === 'boolean') deliveryOtpVerified = meta.deliveryOtpVerified;
        if (meta.deliveryOtpVerifiedAt) deliveryOtpVerifiedAt = meta.deliveryOtpVerifiedAt;
        if (meta.subscriptionId) subscriptionId = meta.subscriptionId;
        if (meta.courierSelectionStrategy) courierSelectionStrategy = meta.courierSelectionStrategy;
        if (meta.reversePickup) reversePickup = meta.reversePickup;
      }
    }

    return {
      deliveryOtp,
      deliveryOtpVerified,
      deliveryOtpVerifiedAt,
      subscriptionId,
      courierSelectionStrategy,
      reversePickup,
    };
  }

  // Load database from PostgreSQL if available
  private static hasRemotePersistence(): boolean {
    return isSpringBackendConfigured() || isDatabaseConfigured();
  }

  private static toDateOrUndefined(val: any): Date | undefined {
    if (!val) return undefined;
    if (val instanceof Date) return val;
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? undefined : d;
  }

  public static async syncFromPostgreSQL() {
    this.init();
    if (!this.hasRemotePersistence()) {
      console.info('[DatasheetService] PostgreSQL not configured; operating cleanly in local JSON/memory mode.');
      return;
    }
    if (isSpringBackendConfigured()) {
      await Promise.allSettled([
        this.syncUsersFromPostgreSQLIfNeeded(0, true),
        this.syncProductsFromPostgreSQLIfNeeded(0, true),
        this.syncOrdersFromPostgreSQLIfNeeded(0, true),
        this.syncProductMediaFromPostgreSQLIfNeeded(),
        this.listPaymentsFromPostgreSQL(),
      ]);
      return;
    }
    try {
      console.log('[PostgreSQL] Connecting and initializing schema...');
      await ensureDatabaseSchema();
      console.log('[PostgreSQL] Loading records...');
      
      // Load users
      let pgUsersCount = 0;
      try {
        const pgUsers = await db.select({
          id: users.id,
          name: users.name,
          email: users.email,
          password: users.password,
          role: users.role,
          avatar: users.avatar,
          phone: users.phone,
          addresses: users.addresses,
          totalSpent: users.totalSpent,
          totalEarned: users.totalEarned,
          loyaltyTier: users.loyaltyTier,
          createdAt: users.createdAt
        }).from(users);

        pgUsersCount = pgUsers.length;
        if (pgUsers.length > 0) {
          const existingMap = new Map(this.db!.users.map(u => [u.id, u]));
          const loadedPgUsers = pgUsers.map(u => ({
            id: u.id,
            name: u.name,
            email: u.email,
            password:
              u.password ||
              existingMap.get(u.id)?.password ||
              initialUsers.find(initU => initU.email.toLowerCase() === u.email.toLowerCase())?.password ||
              'customer123',
            role: u.role as any,
            avatar: u.avatar || '',
            phone: u.phone || undefined,
            addresses: this.safeJsonParse(u.addresses, []),
            createdAt: u.createdAt ? u.createdAt.toISOString() : new Date().toISOString(),
            totalSpent: u.totalSpent || 0,
            totalEarned: u.totalEarned || 0,
            loyaltyTier: u.loyaltyTier || 'Bronze',
          })) as any[];

          // Merge initial default accounts (admin, seller, customer) if missing from DB
          initialUsers.forEach(initUser => {
            if (!loadedPgUsers.some(u => u.email.toLowerCase() === initUser.email.toLowerCase())) {
              loadedPgUsers.push(initUser);
            }
          });

          this.db!.users = loadedPgUsers;
        }
      } catch (userErr: any) {
        console.warn('[PostgreSQL] Could not load users table directly (using JSON cache):', userErr.message || userErr);
      }

      // Load products safely without overwriting concurrent writes
      if (this.pendingProductWrites.size > 0) {
        await Promise.allSettled(Array.from(this.pendingProductWrites));
      }
      let startupSyncEpoch = this.productWriteEpoch;
      let pgProducts = await db.select().from(products);
      if (this.productWriteEpoch !== startupSyncEpoch) {
        if (this.pendingProductWrites.size > 0) {
          await Promise.allSettled(Array.from(this.pendingProductWrites));
        }
        startupSyncEpoch = this.productWriteEpoch;
        pgProducts = await db.select().from(products);
      }
      if (pgProducts.length > 0 && this.productWriteEpoch === startupSyncEpoch) {
        const mappedStartupProducts = pgProducts.map(p => ({
          id: p.id,
          name: p.name,
          description: p.description,
          images: this.safeImagesParse(p.images),
          price: p.price,
          discount: p.discount,
          category: p.category,
          brand: p.brand,
          sku: p.sku,
          stock: p.stock,
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          tags: this.safeJsonParse(p.tags, []),
          specifications: this.safeJsonParse(p.specifications, {}),
          variants: this.safeJsonParse(p.variants, []),
          shippingInfo: this.safeJsonParse(p.shippingInfo, {}),
          sellerId: p.sellerId || undefined,
          videoUrl: p.videoUrl || undefined,
          createdAt: p.createdAt ? p.createdAt.toISOString() : undefined,
        })) as any[];

        if (this.unsyncedProductIds.size > 0) {
          const pgIdSet = new Set(mappedStartupProducts.map(p => p.id));
          for (const pendingId of this.unsyncedProductIds) {
            if (!pgIdSet.has(pendingId)) {
              const localRec = this.db!.products.find(p => p.id === pendingId);
              if (localRec) {
                mappedStartupProducts.unshift(localRec);
              }
            }
          }
        }

        this.db!.products = mappedStartupProducts;
      }

      // Load orders
      const pgOrders = await db.select().from(orders);
      if (pgOrders.length > 0) {
        const existingOrderMap = new Map(this.db!.orders.map(o => [o.id, o]));
        this.db!.orders = pgOrders.map(o => {
          const parsedHist = this.safeJsonParse(o.trackingHistory, []);
          const metaFields = this.extractOrderLogisticsMeta(parsedHist, existingOrderMap.get(o.id));
          return {
            id: o.id,
            userId: o.userId,
            guestEmail: o.guestEmail || undefined,
            currency: o.currency || 'USD',
            items: this.safeJsonParse(o.items, []),
            shippingAddress: this.safeJsonParse(o.shippingAddress, {} as any),
            billingAddress: this.safeJsonParse(o.billingAddress, {} as any),
            paymentMethod: o.paymentMethod,
            paymentStatus: o.paymentStatus as any,
            orderStatus: o.orderStatus as any,
            couponApplied: o.couponApplied,
            discountAmount: o.discountAmount,
            taxAmount: o.taxAmount,
            shippingCost: o.shippingCost,
            totalAmount: o.totalAmount,
            stockDeducted: o.stockDeducted ?? true,
            gatewayOrderId: o.gatewayOrderId || undefined,
            paymentMode: (o.paymentMode as any) || undefined,
            transactionId: o.transactionId || undefined,
            shippingCarrier: o.shippingCarrier || undefined,
            shippingService: o.shippingService || undefined,
            shippingLabelUrl: o.shippingLabelUrl || null,
            shippingTrackUrl: o.shippingTrackUrl || null,
            enviaShipmentId: o.enviaShipmentId || null,
            trackingNumber: o.trackingNumber,
            trackingCarrier: o.trackingCarrier,
            trackingHistory: parsedHist,
            ...metaFields,
            createdAt: o.createdAt ? o.createdAt.toISOString() : new Date().toISOString(),
          };
        }) as any[];
      }

      // Load payments
      let pgPaymentsCount = 0;
      try {
        const pgPayments = await db.select().from(payments).orderBy(desc(payments.createdAt));
        pgPaymentsCount = pgPayments.length;
        if (pgPayments.length > 0) {
          this.db!.payments = pgPayments.map(p => ({
            id: p.id,
            orderId: p.orderId,
            buyerId: p.buyerId,
            sellerId: p.sellerId,
            amount: p.amount,
            commissionRate: p.commissionRate,
            buyerCashback: p.buyerCashback,
            status: (p.status as any) || 'pending',
            gateway: p.gateway || null,
            paymentMethod: p.paymentMethod || null,
            gatewayOrderId: p.gatewayOrderId || null,
            transactionId: p.transactionId || null,
            currency: p.currency || 'USD',
            paymentMode: p.paymentMode || null,
            failureReason: p.failureReason || null,
            createdAt: p.createdAt ? p.createdAt.toISOString() : new Date().toISOString(),
            updatedAt: p.updatedAt ? p.updatedAt.toISOString() : undefined,
          }));
        }
      } catch (payLoadErr: any) {
        console.warn('[PostgreSQL] Could not load payments table directly:', payLoadErr?.message || payLoadErr);
      }

      // Load product media (if table exists)
      try {
        const hasMedia = await this.checkProductMediaTableExists();
        if (hasMedia) {
          const pgMedia = await db.select().from(productMedia);
          if (pgMedia.length > 0) {
            this.db!.product_media = pgMedia.map(m => ({
              id: m.id,
              productId: m.productId,
              mediaType: m.mediaType as any,
              fileName: m.fileName,
              mediaUrl: m.mediaUrl,
              thumbnailUrl: m.thumbnailUrl || undefined,
              displayOrder: m.displayOrder,
              isPrimary: m.isPrimary,
              createdAt: m.createdAt ? m.createdAt.toISOString() : undefined,
            }));
          }
        }
      } catch (mediaErr) {
        // Table product_media is optional; media is safely preserved in JSON cache
      }

      // If PostgreSQL is missing default/local records (e.g. brand-new database), seed PostgreSQL
      if ((pgProducts.length === 0 || pgUsersCount === 0 || pgOrders.length === 0 || (pgPaymentsCount === 0 && (this.db!.payments?.length || 0) > 0)) && this.db!.products.length > 0) {
        console.log('[PostgreSQL] Database tables are empty or incomplete. Seeding missing records...');
        await this.seedPostgreSQL();
      }

      const now = Date.now();
      this.lastProductsSyncAt = now;
      this.lastUsersSyncAt = now;
      this.lastOrdersSyncAt = now;
      this.save();
      console.log('[PostgreSQL] Load and sync completed successfully!');
    } catch (err) {
      console.error('[PostgreSQL] Sync failed. Operating in cache-only mode:', err);
    }
  }

  private static trackProductWrite<T>(promise: Promise<T>): Promise<T> {
    this.pendingProductWrites.add(promise);
    return promise.finally(() => {
      this.pendingProductWrites.delete(promise);
    });
  }

  public static async syncProductsFromPostgreSQLIfNeeded(maxAgeMs: number = 250, force: boolean = false): Promise<void> {
    this.init();
    if (!this.hasRemotePersistence()) return;
    const age = Date.now() - this.lastProductsSyncAt;
    if (!force && age < maxAgeMs && this.unsyncedProductIds.size === 0) {
      return;
    }
    if (this.inFlightProductsSync) {
      return this.inFlightProductsSync;
    }

    this.inFlightProductsSync = (async () => {
      try {
        if (this.pendingProductWrites.size > 0) {
          await Promise.allSettled(Array.from(this.pendingProductWrites));
        }

        const useSpring = isSpringBackendConfigured();
        if (!useSpring && !this.schemaInitialized) {
          await ensureDatabaseSchema();
          this.schemaInitialized = true;
        }

        // Retry pushing any locally-created/updated products that failed initial PostgreSQL write
        if (this.unsyncedProductIds.size > 0) {
          for (const pendingId of Array.from(this.unsyncedProductIds)) {
            const localRec = this.db!.products.find(p => p.id === pendingId);
            if (localRec) {
              const ok = await this.syncRecordToPostgreSQL('products', 'insert', localRec);
              if (ok) {
                this.unsyncedProductIds.delete(pendingId);
              }
            } else {
              this.unsyncedProductIds.delete(pendingId);
            }
          }
        }

        let syncStartEpoch = this.productWriteEpoch;
        const fetchRows = async () =>
          useSpring
            ? (await SpringBackendService.listProducts()).map(p => ({ ...p, createdAt: this.toDateOrUndefined(p.createdAt) }))
            : await db.select().from(products);
        let pgProducts: any[] = await fetchRows();

        // If a concurrent product write occurred while SELECT was in flight, wait pending writes and re-fetch
        if (this.productWriteEpoch !== syncStartEpoch) {
          if (this.pendingProductWrites.size > 0) {
            await Promise.allSettled(Array.from(this.pendingProductWrites));
          }
          syncStartEpoch = this.productWriteEpoch;
          pgProducts = await fetchRows();
        }

        if (pgProducts.length > 0 && this.productWriteEpoch === syncStartEpoch) {
          const mappedPgProducts = pgProducts.map(p => ({
            id: p.id,
            name: p.name,
            description: p.description,
            images: this.safeImagesParse(p.images),
            price: p.price,
            discount: p.discount,
            category: p.category,
            brand: p.brand,
            sku: p.sku,
            stock: p.stock,
            rating: p.rating,
            reviewsCount: p.reviewsCount,
            tags: this.safeJsonParse(p.tags, []),
            specifications: this.safeJsonParse(p.specifications, {}),
            variants: this.safeJsonParse(p.variants, []),
            shippingInfo: this.safeJsonParse(p.shippingInfo, {}),
            sellerId: p.sellerId || undefined,
            videoUrl: p.videoUrl || undefined,
            createdAt: p.createdAt ? p.createdAt.toISOString() : undefined,
          })) as any[];

          // Preserve any still-unsynced local products so PG sync never drops newly created seller items
          if (this.unsyncedProductIds.size > 0) {
            const pgIdSet = new Set(mappedPgProducts.map(p => p.id));
            for (const pendingId of this.unsyncedProductIds) {
              if (!pgIdSet.has(pendingId)) {
                const localRec = this.db!.products.find(p => p.id === pendingId);
                if (localRec) {
                  mappedPgProducts.unshift(localRec);
                }
              }
            }
          }

          this.db!.products = mappedPgProducts;
          this.save();
        }
        this.lastProductsSyncAt = Date.now();
      } catch (err: any) {
        this.lastProductsSyncAt = Date.now() - maxAgeMs + 5000;
        console.info('[PostgreSQL] On-demand product sync skipped (using cached catalog):', err?.cause?.message || err?.message || err);
      } finally {
        this.inFlightProductsSync = null;
      }
    })();

    return this.inFlightProductsSync;
  }

  public static async syncUsersFromPostgreSQLIfNeeded(maxAgeMs: number = 2000, force: boolean = false): Promise<void> {
    this.init();
    if (!this.hasRemotePersistence()) return;
    const age = Date.now() - this.lastUsersSyncAt;
    if (!force && age < maxAgeMs && this.unsyncedUserIds.size === 0) {
      return;
    }
    if (this.inFlightUsersSync) {
      return this.inFlightUsersSync;
    }

    this.inFlightUsersSync = (async () => {
      try {
        const useSpring = isSpringBackendConfigured();
        if (!useSpring && !this.schemaInitialized) {
          await ensureDatabaseSchema();
          this.schemaInitialized = true;
        }

        if (this.unsyncedUserIds.size > 0) {
          for (const pendingId of Array.from(this.unsyncedUserIds)) {
            const localRec = this.db!.users.find(u => u.id === pendingId);
            if (localRec) {
              await this.syncRecordToPostgreSQL('users', 'insert', localRec);
            } else {
              this.unsyncedUserIds.delete(pendingId);
            }
          }
        }

        const pgUsers: any[] = useSpring
          ? (await SpringBackendService.listUsers()).map(u => ({ ...u, createdAt: this.toDateOrUndefined(u.createdAt) }))
          : await db.select({
              id: users.id,
              name: users.name,
              email: users.email,
              password: users.password,
              role: users.role,
              avatar: users.avatar,
              phone: users.phone,
              addresses: users.addresses,
              totalSpent: users.totalSpent,
              totalEarned: users.totalEarned,
              loyaltyTier: users.loyaltyTier,
              createdAt: users.createdAt
            }).from(users);

        if (pgUsers.length > 0) {
          const existingMap = new Map(this.db!.users.map(u => [u.id, u]));
          const loadedPgUsers = pgUsers.map(u => ({
            id: u.id,
            name: u.name,
            email: u.email,
            password:
              u.password ||
              existingMap.get(u.id)?.password ||
              initialUsers.find(initU => initU.email.toLowerCase() === u.email.toLowerCase())?.password ||
              'customer123',
            role: u.role as any,
            avatar: u.avatar || '',
            phone: u.phone || undefined,
            addresses: this.safeJsonParse(u.addresses, []),
            createdAt: u.createdAt ? u.createdAt.toISOString() : new Date().toISOString(),
            totalSpent: u.totalSpent || 0,
            totalEarned: u.totalEarned || 0,
            loyaltyTier: u.loyaltyTier || 'Bronze',
          })) as any[];

          if (this.unsyncedUserIds.size > 0) {
            for (const pendingId of this.unsyncedUserIds) {
              const localRec = this.db!.users.find(u => u.id === pendingId);
              if (localRec) {
                const idx = loadedPgUsers.findIndex(u => u.id === pendingId);
                if (idx === -1) loadedPgUsers.push(localRec);
                else loadedPgUsers[idx] = localRec;
              }
            }
          }

          initialUsers.forEach(initUser => {
            if (!loadedPgUsers.some(u => u.email.toLowerCase() === initUser.email.toLowerCase())) {
              loadedPgUsers.push(initUser);
            }
          });

          this.db!.users = loadedPgUsers;
          this.save();
        }
        this.lastUsersSyncAt = Date.now();
      } catch (err: any) {
        this.lastUsersSyncAt = Date.now() - maxAgeMs + 5000;
        console.info('[PostgreSQL] On-demand users sync skipped (using cached users):', err?.cause?.message || err?.message || err);
      } finally {
        this.inFlightUsersSync = null;
      }
    })();

    return this.inFlightUsersSync;
  }

  public static async syncOrdersFromPostgreSQLIfNeeded(maxAgeMs: number = 1000, force: boolean = false): Promise<void> {
    this.init();
    if (!this.hasRemotePersistence()) return;
    const age = Date.now() - this.lastOrdersSyncAt;
    if (!force && age < maxAgeMs && this.unsyncedOrderIds.size === 0) {
      return;
    }
    if (this.inFlightOrdersSync) {
      return this.inFlightOrdersSync;
    }

    this.inFlightOrdersSync = (async () => {
      try {
        const useSpring = isSpringBackendConfigured();
        if (!useSpring && !this.schemaInitialized) {
          await ensureDatabaseSchema();
          this.schemaInitialized = true;
        }

        if (this.unsyncedOrderIds.size > 0) {
          for (const pendingId of Array.from(this.unsyncedOrderIds)) {
            const localRec = this.db!.orders.find(o => o.id === pendingId);
            if (localRec) {
              await this.syncRecordToPostgreSQL('orders', 'insert', localRec);
            } else {
              this.unsyncedOrderIds.delete(pendingId);
            }
          }
        }

        const pgOrders: any[] = useSpring
          ? (await SpringBackendService.listOrders()).map(o => ({ ...o, createdAt: this.toDateOrUndefined(o.createdAt) }))
          : await db.select().from(orders);
        if (pgOrders.length > 0) {
          const existingOrderMap = new Map(this.db!.orders.map(o => [o.id, o]));
          const loadedPgOrders = pgOrders.map(o => {
            const parsedHist = this.safeJsonParse(o.trackingHistory, []);
            const metaFields = this.extractOrderLogisticsMeta(parsedHist, existingOrderMap.get(o.id));
            return {
              id: o.id,
              userId: o.userId,
              guestEmail: o.guestEmail || undefined,
              currency: o.currency || 'USD',
              items: this.safeJsonParse(o.items, []),
              shippingAddress: this.safeJsonParse(o.shippingAddress, {} as any),
              billingAddress: this.safeJsonParse(o.billingAddress, {} as any),
              paymentMethod: o.paymentMethod,
              paymentStatus: o.paymentStatus as any,
              orderStatus: o.orderStatus as any,
              couponApplied: o.couponApplied,
              discountAmount: o.discountAmount,
              taxAmount: o.taxAmount,
              shippingCost: o.shippingCost,
              totalAmount: o.totalAmount,
              stockDeducted: o.stockDeducted ?? true,
              gatewayOrderId: o.gatewayOrderId || undefined,
              paymentMode: (o.paymentMode as any) || undefined,
              transactionId: o.transactionId || undefined,
              shippingCarrier: o.shippingCarrier || undefined,
              shippingService: o.shippingService || undefined,
              shippingLabelUrl: o.shippingLabelUrl || null,
              shippingTrackUrl: o.shippingTrackUrl || null,
              enviaShipmentId: o.enviaShipmentId || null,
              trackingNumber: o.trackingNumber,
              trackingCarrier: o.trackingCarrier,
              trackingHistory: parsedHist,
              ...metaFields,
              createdAt: o.createdAt ? o.createdAt.toISOString() : new Date().toISOString(),
            };
          }) as any[];

          if (this.unsyncedOrderIds.size > 0) {
            for (const pendingId of this.unsyncedOrderIds) {
              const localRec = this.db!.orders.find(o => o.id === pendingId);
              if (localRec) {
                const idx = loadedPgOrders.findIndex(o => o.id === pendingId);
                if (idx === -1) loadedPgOrders.unshift(localRec);
                else loadedPgOrders[idx] = localRec;
              }
            }
          }

          this.db!.orders = loadedPgOrders;
          this.save();
        }
        this.lastOrdersSyncAt = Date.now();
      } catch (err: any) {
        this.lastOrdersSyncAt = Date.now() - maxAgeMs + 5000;
        console.info('[PostgreSQL] On-demand orders sync skipped (using cached orders):', err?.cause?.message || err?.message || err);
      } finally {
        this.inFlightOrdersSync = null;
      }
    })();

    return this.inFlightOrdersSync;
  }

  public static async getProductMediaFromPostgreSQL(mediaId: string): Promise<ProductMedia | null> {
    this.init();
    const localRecord = this.getRecord('product_media', mediaId);
    if (localRecord && (localRecord.thumbnailUrl?.startsWith('data:') || localRecord.mediaUrl?.startsWith('data:'))) {
      return localRecord;
    }

    try {
      const hasMedia = await this.checkProductMediaTableExists();
      if (!hasMedia) return localRecord;

      const rows = await db.select().from(productMedia).where(eq(productMedia.id, mediaId)).limit(1);
      if (rows.length > 0) {
        const m = rows[0];
        const hydrated: ProductMedia = {
          id: m.id,
          productId: m.productId,
          mediaType: m.mediaType as any,
          fileName: m.fileName,
          mediaUrl: m.mediaUrl,
          thumbnailUrl: m.thumbnailUrl || undefined,
          displayOrder: m.displayOrder,
          isPrimary: m.isPrimary,
          createdAt: m.createdAt ? m.createdAt.toISOString() : undefined,
        };
        const idx = this.db!.product_media.findIndex(item => item.id === hydrated.id);
        if (idx === -1) {
          this.db!.product_media.push(hydrated);
        } else {
          this.db!.product_media[idx] = hydrated;
        }
        this.save();
        return hydrated;
      }
    } catch (err: any) {
      console.warn('[PostgreSQL] Media lookup notice:', err?.message || err);
    }
    return localRecord;
  }

  public static async syncProductMediaFromPostgreSQLIfNeeded(productId?: string): Promise<void> {
    this.init();
    if (!this.hasRemotePersistence()) return;
    try {
      const useSpring = isSpringBackendConfigured();
      let rows: any[];
      if (useSpring) {
        rows = (await SpringBackendService.listProductMedia(productId)).map(m => ({
          ...m,
          createdAt: this.toDateOrUndefined(m.createdAt),
        }));
      } else {
        if (!this.schemaInitialized) {
          const schemaOk = await ensureDatabaseSchema();
          if (schemaOk) this.schemaInitialized = true;
        }
        const hasMedia = await this.checkProductMediaTableExists();
        if (!hasMedia) return;

        rows = productId
          ? await db.select().from(productMedia).where(eq(productMedia.productId, productId))
          : await db.select().from(productMedia);
      }

      if (rows.length > 0) {
        const mapped = rows.map(m => ({
          id: m.id,
          productId: m.productId,
          mediaType: m.mediaType as any,
          fileName: m.fileName,
          mediaUrl: m.mediaUrl,
          thumbnailUrl: m.thumbnailUrl || undefined,
          displayOrder: m.displayOrder,
          isPrimary: m.isPrimary,
          createdAt: m.createdAt ? m.createdAt.toISOString() : undefined,
        }));
        if (productId) {
          const other = this.db!.product_media.filter(m => m.productId !== productId);
          this.db!.product_media = [...other, ...mapped];
        } else {
          this.db!.product_media = mapped;
        }
        this.save();
      }
    } catch (err: any) {
      console.info('[PostgreSQL] On-demand product_media sync skipped:', err?.cause?.message || err?.message || err);
    }
  }

  private static async seedPostgreSQL() {
    try {
      // Seed users
      for (const u of this.db!.users) {
        await db.insert(users)
          .values({
            id: u.id,
            name: u.name,
            email: u.email,
            password: u.password || 'customer123',
            role: u.role || 'customer',
            avatar: u.avatar,
            phone: u.phone || null,
            addresses: JSON.stringify(u.addresses || []),
            totalSpent: (u as any).totalSpent || 0,
            totalEarned: (u as any).totalEarned || 0,
            loyaltyTier: (u as any).loyaltyTier || 'Bronze',
            createdAt: u.createdAt ? new Date(u.createdAt) : new Date()
          })
          .onConflictDoNothing();
      }

      // Seed products
      for (const p of this.db!.products) {
        await db.insert(products)
          .values({
            id: p.id,
            name: p.name,
            description: p.description,
            images: JSON.stringify(p.images || []),
            price: p.price,
            discount: p.discount || 0,
            category: p.category,
            brand: p.brand,
            sku: p.sku,
            stock: p.stock,
            rating: p.rating || 0,
            reviewsCount: p.reviewsCount || 0,
            tags: JSON.stringify(p.tags || []),
            specifications: JSON.stringify(p.specifications || {}),
            variants: JSON.stringify(p.variants || []),
            shippingInfo: JSON.stringify(p.shippingInfo || {}),
            sellerId: p.sellerId || 'user_seller',
            videoUrl: p.videoUrl || null,
            createdAt: new Date()
          })
          .onConflictDoNothing();
      }

      // Seed orders
      for (const o of this.db!.orders) {
        await db.insert(orders)
          .values({
            id: o.id,
            userId: o.userId,
            guestEmail: o.guestEmail || null,
            currency: o.currency || 'USD',
            items: JSON.stringify(o.items || []),
            shippingAddress: JSON.stringify(o.shippingAddress || {}),
            billingAddress: JSON.stringify(o.billingAddress || {}),
            paymentMethod: o.paymentMethod,
            paymentStatus: o.paymentStatus,
            orderStatus: o.orderStatus,
            couponApplied: o.couponApplied,
            discountAmount: o.discountAmount || 0,
            taxAmount: o.taxAmount || 0,
            shippingCost: o.shippingCost || 0,
            totalAmount: o.totalAmount,
            stockDeducted: o.stockDeducted ?? true,
            gatewayOrderId: o.gatewayOrderId || null,
            paymentMode: o.paymentMode || 'sandbox',
            transactionId: o.transactionId || null,
            shippingCarrier: o.shippingCarrier || null,
            shippingService: o.shippingService || null,
            shippingLabelUrl: o.shippingLabelUrl || null,
            shippingTrackUrl: o.shippingTrackUrl || null,
            enviaShipmentId: o.enviaShipmentId || null,
            trackingNumber: o.trackingNumber,
            trackingCarrier: o.trackingCarrier,
            trackingHistory: JSON.stringify(o.trackingHistory || []),
            createdAt: o.createdAt ? new Date(o.createdAt) : new Date()
          })
          .onConflictDoNothing();
      }

      // Seed payments
      for (const pay of (this.db!.payments || [])) {
        await db.insert(payments)
          .values({
            id: pay.id,
            orderId: pay.orderId,
            buyerId: pay.buyerId || null,
            sellerId: pay.sellerId || null,
            amount: Number(pay.amount) || 0,
            commissionRate: Number(pay.commissionRate) || 10,
            buyerCashback: Number(pay.buyerCashback) || 0,
            status: pay.status || 'pending',
            gateway: pay.gateway || null,
            paymentMethod: pay.paymentMethod || null,
            gatewayOrderId: pay.gatewayOrderId || null,
            transactionId: pay.transactionId || null,
            currency: pay.currency || 'USD',
            paymentMode: pay.paymentMode || 'sandbox',
            failureReason: pay.failureReason || null,
            createdAt: pay.createdAt ? new Date(pay.createdAt) : new Date(),
            updatedAt: pay.updatedAt ? new Date(pay.updatedAt) : new Date(),
          })
          .onConflictDoNothing();
      }
      console.log('[PostgreSQL] Seed successful!');
    } catch (e) {
      console.error('[PostgreSQL] Seeding failed:', e);
    }
  }

  private static schemaInitialized = false;
  private static pgWriteCooldownUntil = 0;
  private static lastWriteNeedsSchemaRetry = false;
  private static lastWriteError: string | null = null;
  private static lastWriteSynced = true;

  public static getLastWriteStatus() {
    return {
      synced: this.lastWriteSynced,
      error: this.lastWriteError,
    };
  }

  private static isSchemaMissingError(err: any): boolean {
    const code = err?.code || err?.cause?.code;
    const msg = String(err?.cause?.message || err?.message || '');
    return code === '42P01' || code === '42703' || msg.includes('does not exist');
  }

  private static async syncRecordToSpringBackend(
    collection: string,
    action: 'insert' | 'update' | 'delete',
    record: any
  ): Promise<boolean> {
    try {
      if (action === 'delete') {
        if (collection === 'users') {
          await SpringBackendService.deleteUser(record.id);
          this.unsyncedUserIds.delete(record.id);
        } else if (collection === 'products') {
          await SpringBackendService.deleteProduct(record.id);
          this.unsyncedProductIds.delete(record.id);
        } else if (collection === 'orders') {
          await SpringBackendService.deleteOrder(record.id);
          if (this.db?.payments) {
            this.db.payments = this.db.payments.filter(p => p.orderId !== record.id);
            this.save();
          }
          this.unsyncedOrderIds.delete(record.id);
        } else if (collection === 'product_media') {
          await SpringBackendService.deleteProductMedia(record.id);
        }
        this.lastWriteSynced = true;
        this.lastWriteError = null;
        return true;
      }

      if (collection === 'users') {
        const u = record;
        const normalizedEmail = String(u.email || `user_${u.id}@marketplace.local`).trim().toLowerCase();
        const payload: Record<string, any> = {
          id: u.id,
          name: u.name || 'User',
          email: normalizedEmail,
          role: u.role || 'customer',
          avatar: u.avatar || null,
          phone: u.phone || null,
          addresses: typeof u.addresses === 'string' ? u.addresses : JSON.stringify(u.addresses || []),
          totalSpent: Number(u.totalSpent) || 0,
          totalEarned: Number(u.totalEarned) || 0,
          loyaltyTier: u.loyaltyTier || 'Bronze',
          createdAt: u.createdAt || new Date().toISOString(),
        };
        if (u.password) {
          payload.password = u.password;
        }
        await SpringBackendService.upsertUser(u.id, payload);
        this.unsyncedUserIds.delete(u.id);
      } else if (collection === 'products') {
        const p = record;
        await SpringBackendService.upsertProduct(p.id, {
          id: p.id,
          name: p.name || 'Unnamed Product',
          description: p.description || 'No description',
          images: JSON.stringify(Array.isArray(p.images) ? p.images : (p.images ? [p.images] : [])),
          price: Number(p.price) || 0,
          discount: Number(p.discount) || 0,
          category: p.category || 'Uncategorized',
          brand: p.brand || 'Generic',
          sku: p.sku || `SKU-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
          stock: Math.round(Number(p.stock)) || 0,
          rating: Number(p.rating) || 0,
          reviewsCount: Math.round(Number(p.reviewsCount || p.reviews_count)) || 0,
          tags: JSON.stringify(Array.isArray(p.tags) ? p.tags : []),
          specifications: JSON.stringify(typeof p.specifications === 'object' && p.specifications ? p.specifications : {}),
          variants: JSON.stringify(Array.isArray(p.variants) ? p.variants : []),
          shippingInfo: JSON.stringify(typeof p.shippingInfo === 'object' && p.shippingInfo ? p.shippingInfo : {}),
          sellerId: p.sellerId || 'user_seller',
          videoUrl: p.videoUrl || null,
          createdAt: p.createdAt || new Date().toISOString(),
        });
        this.unsyncedProductIds.delete(p.id);
      } else if (collection === 'orders') {
        const o = record;
        await SpringBackendService.upsertOrder(o.id, {
          id: o.id,
          userId: o.userId || null,
          guestEmail: o.guestEmail || null,
          currency: o.currency || 'USD',
          items: typeof o.items === 'string' ? o.items : JSON.stringify(o.items || []),
          shippingAddress: typeof o.shippingAddress === 'string' ? o.shippingAddress : JSON.stringify(o.shippingAddress || {}),
          billingAddress: typeof o.billingAddress === 'string' ? o.billingAddress : JSON.stringify(o.billingAddress || {}),
          paymentMethod: o.paymentMethod || 'Credit Card',
          paymentStatus: o.paymentStatus || 'pending',
          orderStatus: o.orderStatus || 'processing',
          couponApplied: o.couponApplied || null,
          discountAmount: Number(o.discountAmount) || 0,
          taxAmount: Number(o.taxAmount) || 0,
          shippingCost: Number(o.shippingCost) || 0,
          totalAmount: Number(o.totalAmount) || 0,
          stockDeducted: o.stockDeducted ?? true,
          gatewayOrderId: o.gatewayOrderId || null,
          paymentMode: o.paymentMode || 'sandbox',
          transactionId: o.transactionId || null,
          shippingCarrier: o.shippingCarrier || null,
          shippingService: o.shippingService || null,
          shippingLabelUrl: o.shippingLabelUrl || null,
          shippingTrackUrl: o.shippingTrackUrl || null,
          enviaShipmentId: o.enviaShipmentId || null,
          trackingNumber: o.trackingNumber || null,
          trackingCarrier: o.trackingCarrier || null,
          trackingHistory: typeof o.trackingHistory === 'string' ? o.trackingHistory : JSON.stringify(o.trackingHistory || []),
          createdAt: o.createdAt || new Date().toISOString(),
        });
        this.unsyncedOrderIds.delete(o.id);
        if (o.paymentStatus === 'paid') {
          await this.processOrderPaymentBenefits(o);
        }
      } else if (collection === 'product_media') {
        const m = record;
        await SpringBackendService.upsertProductMedia(m.id, {
          id: m.id,
          productId: m.productId,
          mediaType: m.mediaType || 'image',
          fileName: m.fileName || 'image.jpg',
          mediaUrl: m.mediaUrl,
          thumbnailUrl: m.thumbnailUrl || null,
          displayOrder: Number(m.displayOrder) || 0,
          isPrimary: Boolean(m.isPrimary),
          createdAt: m.createdAt || new Date().toISOString(),
        });
      }

      this.lastWriteSynced = true;
      this.lastWriteError = null;
      return true;
    } catch (err: any) {
      this.lastWriteSynced = false;
      this.lastWriteError = err?.message || 'Spring Boot backend persistence failed.';
      console.error(`[SpringBackend] Failed to sync ${action} on ${collection}:`, this.lastWriteError);
      return false;
    }
  }

  private static async syncRecordToPostgreSQL(
    collection: string,
    action: 'insert' | 'update' | 'delete',
    record: any,
    options?: { bypassCooldown?: boolean }
  ): Promise<boolean> {
    this.lastWriteNeedsSchemaRetry = false;
    this.lastWriteError = null;
    if (collection === 'subscriptions' || collection === 'coupons' || collection === 'reviews' || collection === 'categories') {
      this.lastWriteSynced = true;
      this.lastWriteError = null;
      return true;
    }
    if (isSpringBackendConfigured()) {
      return this.syncRecordToSpringBackend(collection, action, record);
    }
    if (!isDatabaseConfigured()) {
      this.lastWriteSynced = false;
      this.lastWriteError = 'PostgreSQL database is not configured in runtime environment variables.';
      return false;
    }
    if (!options?.bypassCooldown && Date.now() < this.pgWriteCooldownUntil) {
      this.lastWriteSynced = false;
      this.lastWriteError = 'PostgreSQL write temporarily deferred due to recent connection cooldown.';
      if (action !== 'delete' && record?.id) {
        if (collection === 'products') this.unsyncedProductIds.add(record.id);
        else if (collection === 'users') this.unsyncedUserIds.add(record.id);
        else if (collection === 'orders') this.unsyncedOrderIds.add(record.id);
      }
      return false;
    }
    try {
      if (!this.schemaInitialized) {
        const schemaOk = await ensureDatabaseSchema(Boolean(options?.bypassCooldown));
        if (!schemaOk) {
          this.pgWriteCooldownUntil = Date.now() + 5000;
          this.lastWriteSynced = false;
          this.lastWriteError = 'Failed to initialize PostgreSQL schema or connect to active database.';
          if (action !== 'delete' && record?.id) {
            if (collection === 'products') this.unsyncedProductIds.add(record.id);
            else if (collection === 'users') this.unsyncedUserIds.add(record.id);
            else if (collection === 'orders') this.unsyncedOrderIds.add(record.id);
          }
          return false;
        }
        this.schemaInitialized = true;
        this.hasProductMediaTable = null;
      }

      if (action === 'delete') {
        if (collection === 'users') {
          await db.delete(users).where(eq(users.id, record.id));
          this.unsyncedUserIds.delete(record.id);
        } else if (collection === 'products') {
          await db.delete(products).where(eq(products.id, record.id));
          this.unsyncedProductIds.delete(record.id);
        } else if (collection === 'orders') {
          await db.delete(payments).where(eq(payments.orderId, record.id));
          await db.delete(orders).where(eq(orders.id, record.id));
          if (this.db?.payments) {
            this.db.payments = this.db.payments.filter(p => p.orderId !== record.id);
            this.save();
          }
          this.unsyncedOrderIds.delete(record.id);
        } else if (collection === 'product_media') {
          const hasMedia = await this.checkProductMediaTableExists();
          if (hasMedia) {
            await db.delete(productMedia).where(eq(productMedia.id, record.id));
          }
        }
        this.lastWriteSynced = true;
        this.lastWriteError = null;
        return true;
      }

      if (collection === 'users') {
        const u = record;
        const addrsVal = typeof u.addresses === 'string' ? u.addresses : JSON.stringify(u.addresses || []);
        const normalizedEmail = String(u.email || `user_${u.id}@marketplace.local`).trim().toLowerCase();

        const cleanUser = {
          name: u.name || 'User',
          email: normalizedEmail,
          password: u.password || 'customer123',
          role: u.role || 'customer',
          avatar: u.avatar || "data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20viewBox%3D'0%200%20120%20120'%3E%3Crect%20width%3D'120'%20height%3D'120'%20rx%3D'60'%20fill%3D'%2318181b'%2F%3E%3Ctext%20x%3D'60'%20y%3D'68'%20text-anchor%3D'middle'%20font-family%3D'sans-serif'%20font-size%3D'40'%20font-weight%3D'700'%20fill%3D'%23fff'%3EAW%3C%2Ftext%3E%3C%2Fsvg%3E",
          phone: u.phone || null,
          addresses: addrsVal,
          totalSpent: Number(u.totalSpent) || 0,
          totalEarned: Number(u.totalEarned) || 0,
          loyaltyTier: u.loyaltyTier || 'Bronze'
        };

        try {
          await db.insert(users)
            .values({
              id: u.id,
              ...cleanUser,
              createdAt: u.createdAt ? new Date(u.createdAt) : new Date()
            })
            .onConflictDoUpdate({
              target: users.id,
              set: cleanUser
            });
        } catch (userInsertErr: any) {
          const errCode = userInsertErr?.code || userInsertErr?.cause?.code;
          const errMsg = String(userInsertErr?.cause?.message || userInsertErr?.message || '');
          if (errCode === '23505' || errMsg.includes('users_email_key') || errMsg.includes('duplicate key')) {
            const existingRows = await db
              .select({ id: users.id })
              .from(users)
              .where(sql`LOWER(${users.email}) = ${normalizedEmail}`)
              .limit(1);
            if (existingRows.length > 0) {
              await db
                .update(users)
                .set(cleanUser)
                .where(eq(users.id, existingRows[0].id));
            } else {
              throw userInsertErr;
            }
          } else {
            throw userInsertErr;
          }
        }
        this.unsyncedUserIds.delete(u.id);
      } else if (collection === 'products') {
        const p = record;
        
        // Parse and sanitize product fields for Postgres type-safety
        const imagesVal = Array.isArray(p.images) ? p.images : (p.images ? [p.images] : []);
        const tagsVal = Array.isArray(p.tags) ? p.tags : [];
        const specsVal = typeof p.specifications === 'object' && p.specifications ? p.specifications : {};
        const varsVal = Array.isArray(p.variants) ? p.variants : [];
        const shipVal = typeof p.shippingInfo === 'object' && p.shippingInfo ? p.shippingInfo : {};

        const cleanProduct = {
          name: p.name || 'Unnamed Product',
          description: p.description || 'No description',
          images: JSON.stringify(imagesVal),
          price: Number(p.price) || 0,
          discount: Number(p.discount) || 0,
          category: p.category || 'Uncategorized',
          brand: p.brand || 'Generic',
          sku: p.sku || `SKU-${Math.random().toString(36).substr(2, 5).toUpperCase()}`,
          stock: Math.round(Number(p.stock)) || 0,
          rating: Number(p.rating) || 0,
          reviewsCount: Math.round(Number(p.reviewsCount || p.reviews_count)) || 0,
          tags: JSON.stringify(tagsVal),
          specifications: JSON.stringify(specsVal),
          variants: JSON.stringify(varsVal),
          shippingInfo: JSON.stringify(shipVal),
          sellerId: p.sellerId || 'user_seller',
          videoUrl: p.videoUrl || null
        };

        if (action === 'insert') {
          await db.insert(products)
            .values({
              id: p.id,
              ...cleanProduct,
              createdAt: p.createdAt ? new Date(p.createdAt) : new Date()
            })
            .onConflictDoUpdate({
              target: products.id,
              set: cleanProduct
            });
        } else {
          await db.insert(products)
            .values({
              id: p.id,
              ...cleanProduct,
              createdAt: p.createdAt ? new Date(p.createdAt) : new Date()
            })
            .onConflictDoUpdate({
              target: products.id,
              set: cleanProduct
            });
        }
        this.unsyncedProductIds.delete(p.id);
      } else if (collection === 'orders') {
        const o = record;
        const itemsVal = typeof o.items === 'string' ? o.items : JSON.stringify(o.items || []);
        const shipAddrVal = typeof o.shippingAddress === 'string' ? o.shippingAddress : JSON.stringify(o.shippingAddress || {});
        const billAddrVal = typeof o.billingAddress === 'string' ? o.billingAddress : JSON.stringify(o.billingAddress || {});
        const trackHistVal = typeof o.trackingHistory === 'string' ? o.trackingHistory : JSON.stringify(o.trackingHistory || []);

        const cleanOrder = {
          userId: o.userId || null,
          guestEmail: o.guestEmail || null,
          currency: o.currency || 'USD',
          items: itemsVal,
          shippingAddress: shipAddrVal,
          billingAddress: billAddrVal,
          paymentMethod: o.paymentMethod || 'Credit Card',
          paymentStatus: o.paymentStatus || 'pending',
          orderStatus: o.orderStatus || 'processing',
          couponApplied: o.couponApplied || null,
          discountAmount: Number(o.discountAmount) || 0,
          taxAmount: Number(o.taxAmount) || 0,
          shippingCost: Number(o.shippingCost) || 0,
          totalAmount: Number(o.totalAmount) || 0,
          stockDeducted: o.stockDeducted ?? true,
          gatewayOrderId: o.gatewayOrderId || null,
          paymentMode: o.paymentMode || 'sandbox',
          transactionId: o.transactionId || null,
          shippingCarrier: o.shippingCarrier || null,
          shippingService: o.shippingService || null,
          shippingLabelUrl: o.shippingLabelUrl || null,
          shippingTrackUrl: o.shippingTrackUrl || null,
          enviaShipmentId: o.enviaShipmentId || null,
          trackingNumber: o.trackingNumber || null,
          trackingCarrier: o.trackingCarrier || null,
          trackingHistory: trackHistVal
        };

        await db.insert(orders)
          .values({
            id: o.id,
            ...cleanOrder,
            createdAt: o.createdAt ? new Date(o.createdAt) : new Date()
          })
          .onConflictDoUpdate({
            target: orders.id,
            set: cleanOrder
          });

        this.unsyncedOrderIds.delete(o.id);

        if (o.paymentStatus === 'paid') {
          await this.processOrderPaymentBenefits(o);
        }
      } else if (collection === 'product_media') {
        const hasMedia = await this.checkProductMediaTableExists();
        if (!hasMedia) {
          this.lastWriteSynced = false;
          this.lastWriteError = 'product_media table does not exist in PostgreSQL.';
          return false;
        }

        const m = record;
        const cleanMedia = {
          productId: m.productId,
          mediaType: m.mediaType || 'image',
          fileName: m.fileName || 'image.jpg',
          mediaUrl: m.mediaUrl,
          thumbnailUrl: m.thumbnailUrl || null,
          displayOrder: Number(m.displayOrder) || 0,
          isPrimary: Boolean(m.isPrimary),
        };

        if (action === 'insert') {
          await db.insert(productMedia)
            .values({
              id: m.id,
              ...cleanMedia,
              createdAt: m.createdAt ? new Date(m.createdAt) : new Date()
            })
            .onConflictDoUpdate({
              target: productMedia.id,
              set: cleanMedia
            });
        } else {
          await db.update(productMedia)
            .set(cleanMedia)
            .where(eq(productMedia.id, m.id));
        }
      }
      this.lastWriteSynced = true;
      this.lastWriteError = null;
      return true;
    } catch (e: any) {
      const errDetail = e?.cause?.message || e?.message || String(e);
      this.lastWriteSynced = false;
      this.lastWriteError = errDetail;
      if (action !== 'delete' && record?.id) {
        if (collection === 'products') {
          this.unsyncedProductIds.add(record.id);
        } else if (collection === 'users') {
          this.unsyncedUserIds.add(record.id);
        } else if (collection === 'orders') {
          this.unsyncedOrderIds.add(record.id);
        }
      }
      if (this.isSchemaMissingError(e)) {
        this.lastWriteNeedsSchemaRetry = true;
      } else {
        this.pgWriteCooldownUntil = Date.now() + 5000;
      }
      console.warn(`[PostgreSQL] Deferred sync for ${collection} (${action}, saved locally):`, errDetail);
      return false;
    }
  }

  private static detectGatewayFromMethod(paymentMethod?: string | null): string {
    const lower = (paymentMethod || '').toLowerCase();
    if (lower.includes('razorpay') || lower.includes('upi')) return 'razorpay';
    if (lower.includes('paypal')) return 'paypal';
    if (lower.includes('stripe') || lower.includes('card')) return 'stripe';
    return 'gateway';
  }

  public static async recordOrderPaymentDetailsAsync(
    order: any,
    opts?: {
      gateway?: string;
      transactionId?: string | null;
      failureReason?: string | null;
      statusOverride?: 'pending' | 'completed' | 'failed' | 'refunded';
    }
  ): Promise<PaymentRecord[]> {
    this.init();
    if (!this.db) throw new Error('Database not initialized');
    const useSpring = isSpringBackendConfigured();
    let canWritePg = useSpring || isDatabaseConfigured();
    if (!useSpring && canWritePg && !this.schemaInitialized) {
      const schemaOk = await ensureDatabaseSchema(true);
      if (schemaOk) {
        this.schemaInitialized = true;
      } else {
        canWritePg = false;
      }
    }

    const mappedStatus: 'pending' | 'completed' | 'failed' | 'refunded' =
      opts?.statusOverride ||
      (order.paymentStatus === 'paid'
        ? 'completed'
        : order.paymentStatus === 'failed'
          ? 'failed'
          : order.paymentStatus === 'refunded'
            ? 'refunded'
            : 'pending');

    const buyerId = order.userId || null;
    const orderItems = Array.isArray(order.items) && order.items.length > 0
      ? order.items
      : [{ productId: 'order_total', name: 'Order Payment', price: Number(order.totalAmount) || 0, quantity: 1 }];
    const resolvedGateway = opts?.gateway || this.detectGatewayFromMethod(order.paymentMethod);
    const resolvedTransactionId = opts?.transactionId ?? order.transactionId ?? null;
    const resolvedGatewayOrderId = order.gatewayOrderId || null;
    const resolvedPaymentMethod = order.paymentMethod || 'Credit Card';
    const resolvedCurrency = order.currency || 'USD';
    const resolvedPaymentMode = order.paymentMode || 'sandbox';
    const resolvedFailureReason = opts?.failureReason ?? null;

    const savedRecords: PaymentRecord[] = [];
    const seenProductIds = new Set<string>();
    const now = new Date();

    for (let idx = 0; idx < orderItems.length; idx++) {
      const item = orderItems[idx];
      const prod = this.getRecord('products', item.productId);
      const sellerId = prod?.sellerId || 'user_seller';
      const itemAmount = parseFloat(((Number(item.price) || 0) * (Number(item.quantity) || 1)).toFixed(2));
      const slug = (item.productId || 'item').replace('prod_', '') || 'item';
      const duplicateSuffix = seenProductIds.has(slug) ? `_${idx}` : '';
      seenProductIds.add(slug);
      const uniquePaymentId = `pay_${order.id}_${slug}${duplicateSuffix}`;

      let cashbackRate = 0.02;
      if (buyerId) {
        const buyerMem: any = this.getRecord('users', buyerId);
        const spent = buyerMem?.totalSpent || 0;
        if (spent >= 1500) cashbackRate = 0.15;
        else if (spent >= 500) cashbackRate = 0.10;
        else if (spent >= 100) cashbackRate = 0.05;
      }
      const buyerCashback = parseFloat((itemAmount * cashbackRate).toFixed(2));

      let commissionRate = 10.0;
      if (sellerId) {
        const sellerMem: any = this.getRecord('users', sellerId);
        const earned = sellerMem?.totalEarned || 0;
        if (earned >= 2000) commissionRate = 4.0;
        else if (earned >= 500) commissionRate = 7.0;
      }

      const paymentPayload = {
        id: uniquePaymentId,
        orderId: order.id,
        buyerId,
        sellerId,
        amount: itemAmount,
        commissionRate,
        buyerCashback,
        status: mappedStatus,
        gateway: resolvedGateway,
        paymentMethod: resolvedPaymentMethod,
        gatewayOrderId: resolvedGatewayOrderId,
        transactionId: resolvedTransactionId,
        currency: resolvedCurrency,
        paymentMode: resolvedPaymentMode,
        failureReason: resolvedFailureReason,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      } as PaymentRecord;

      const memIdx = this.db.payments.findIndex(p => p.id === uniquePaymentId);
      if (memIdx === -1) {
        this.db.payments.unshift(paymentPayload);
      } else {
        this.db.payments[memIdx] = {
          ...this.db.payments[memIdx],
          ...paymentPayload,
          createdAt: this.db.payments[memIdx].createdAt || now.toISOString(),
        };
      }
      savedRecords.push(paymentPayload);

      if (canWritePg) {
        const paymentValues = {
          id: uniquePaymentId,
          orderId: order.id,
          buyerId,
          sellerId,
          amount: itemAmount,
          commissionRate,
          buyerCashback,
          status: mappedStatus,
          gateway: resolvedGateway,
          paymentMethod: resolvedPaymentMethod,
          gatewayOrderId: resolvedGatewayOrderId,
          transactionId: resolvedTransactionId,
          currency: resolvedCurrency,
          paymentMode: resolvedPaymentMode,
          failureReason: resolvedFailureReason,
          createdAt: now,
          updatedAt: now,
        };
        const paymentSet = {
          status: mappedStatus,
          amount: itemAmount,
          commissionRate,
          buyerCashback,
          gateway: resolvedGateway,
          paymentMethod: resolvedPaymentMethod,
          gatewayOrderId: resolvedGatewayOrderId,
          transactionId: resolvedTransactionId,
          currency: resolvedCurrency,
          paymentMode: resolvedPaymentMode,
          failureReason: resolvedFailureReason,
          updatedAt: now,
        };
        try {
          if (useSpring) {
            await SpringBackendService.upsertPayment(uniquePaymentId, {
              ...paymentValues,
              createdAt: now.toISOString(),
              updatedAt: now.toISOString(),
            });
          } else {
            await db.insert(payments).values(paymentValues).onConflictDoUpdate({
              target: payments.id,
              set: paymentSet,
            });
          }
          this.lastWriteSynced = true;
          this.lastWriteError = null;
        } catch (err: any) {
          let recovered = false;
          if (!useSpring && this.isSchemaMissingError(err)) {
            this.schemaInitialized = false;
            const ok = await ensureDatabaseSchema(true);
            if (ok) {
              this.schemaInitialized = true;
              try {
                await db.insert(payments).values(paymentValues).onConflictDoUpdate({
                  target: payments.id,
                  set: paymentSet,
                });
                recovered = true;
                this.lastWriteSynced = true;
                this.lastWriteError = null;
              } catch (retryErr: any) {
                err = retryErr;
              }
            }
          }
          if (!recovered) {
            this.pgWriteCooldownUntil = Date.now() + 5000;
            this.lastWriteSynced = false;
            this.lastWriteError = err?.cause?.message || err?.message || String(err);
            canWritePg = false;
            console.info('[PostgreSQL] Payment detail upsert deferred (saved locally):', this.lastWriteError);
          }
        }
      } else {
        this.lastWriteSynced = false;
        this.lastWriteError = 'PostgreSQL database is not configured or schema initialization failed.';
      }
    }

    this.save();
    return savedRecords;
  }

  public static async listPaymentsFromPostgreSQL(filters?: {
    orderId?: string;
    buyerId?: string;
    sellerId?: string;
    status?: string;
  }): Promise<PaymentRecord[]> {
    this.init();
    try {
      const useSpring = isSpringBackendConfigured();
      if (!useSpring && !this.schemaInitialized) {
        await ensureDatabaseSchema();
        this.schemaInitialized = true;
      }
      const rows: any[] = useSpring
        ? (await SpringBackendService.listPayments(filters)).map(p => ({
            ...p,
            createdAt: this.toDateOrUndefined(p.createdAt),
            updatedAt: this.toDateOrUndefined(p.updatedAt),
          }))
        : await db.select().from(payments).orderBy(desc(payments.createdAt));
      const mapped: PaymentRecord[] = rows.map(p => ({
        id: p.id,
        orderId: p.orderId,
        buyerId: p.buyerId,
        sellerId: p.sellerId,
        amount: p.amount,
        commissionRate: p.commissionRate,
        buyerCashback: p.buyerCashback,
        status: (p.status as any) || 'pending',
        gateway: p.gateway || null,
        paymentMethod: p.paymentMethod || null,
        gatewayOrderId: p.gatewayOrderId || null,
        transactionId: p.transactionId || null,
        currency: p.currency || 'USD',
        paymentMode: p.paymentMode || null,
        failureReason: p.failureReason || null,
        createdAt: p.createdAt ? p.createdAt.toISOString() : new Date().toISOString(),
        updatedAt: p.updatedAt ? p.updatedAt.toISOString() : undefined,
      }));
      this.db!.payments = mapped;
      this.save();
      return mapped.filter(p => {
        if (filters?.orderId && p.orderId !== filters.orderId) return false;
        if (filters?.buyerId && p.buyerId !== filters.buyerId) return false;
        if (filters?.sellerId && p.sellerId !== filters.sellerId) return false;
        if (filters?.status && p.status !== filters.status) return false;
        return true;
      });
    } catch (err) {
      console.warn('[PostgreSQL] Falling back to local payments cache:', err);
      return (this.db?.payments || []).filter(p => {
        if (filters?.orderId && p.orderId !== filters.orderId) return false;
        if (filters?.buyerId && p.buyerId !== filters.buyerId) return false;
        if (filters?.sellerId && p.sellerId !== filters.sellerId) return false;
        if (filters?.status && p.status !== filters.status) return false;
        return true;
      });
    }
  }

  private static async processOrderPaymentBenefits(order: any) {
    try {
      const buyerId = order.userId;
      const orderItems = order.items || [];
      const seenProductIds = new Set<string>();
      const resolvedGateway = this.detectGatewayFromMethod(order.paymentMethod);

      for (let idx = 0; idx < orderItems.length; idx++) {
        const item = orderItems[idx];
        const prod = this.getRecord('products', item.productId);
        const sellerId = prod?.sellerId || 'user_seller';
        const itemAmount = parseFloat(((item.price || 0) * (item.quantity || 1)).toFixed(2));
        const slug = (item.productId || 'item').replace('prod_', '') || 'item';
        const duplicateSuffix = seenProductIds.has(slug) ? `_${idx}` : '';
        seenProductIds.add(slug);
        const uniquePaymentId = `pay_${order.id}_${slug}${duplicateSuffix}`;

        // Check if this payment was already marked completed so tracking updates never double-credit balances
        const useSpring = isSpringBackendConfigured();
        let alreadyCompleted = false;
        try {
          if (useSpring) {
            const existingPay = await SpringBackendService.getPaymentById(uniquePaymentId);
            if (existingPay && existingPay.status === 'completed') {
              alreadyCompleted = true;
            }
          } else {
            const existingPay = await db
              .select({ status: payments.status })
              .from(payments)
              .where(eq(payments.id, uniquePaymentId))
              .limit(1);
            if (existingPay.length > 0 && existingPay[0].status === 'completed') {
              alreadyCompleted = true;
            }
          }
        } catch {
          // Ignore lookup error and proceed
        }

        // 1. Calculate Buyer Loyalty Benefits
        let loyaltyTier = 'Bronze';
        let cashbackRate = 0.02;
        let buyerMemoryRecord: any = buyerId ? this.getRecord('users', buyerId) : null;
        let currentSpent = buyerMemoryRecord?.totalSpent || 0;

        if (buyerId) {
          try {
            if (useSpring) {
              const dbBuyer = await SpringBackendService.getUserById(buyerId);
              if (dbBuyer && dbBuyer.totalSpent !== undefined) {
                currentSpent = dbBuyer.totalSpent;
              }
            } else {
              const dbBuyer = await db.select({
                id: users.id,
                totalSpent: users.totalSpent,
                loyaltyTier: users.loyaltyTier
              }).from(users).where(eq(users.id, buyerId)).limit(1);
              if (dbBuyer.length > 0 && dbBuyer[0].totalSpent !== undefined) {
                currentSpent = dbBuyer[0].totalSpent;
              }
            }
          } catch {
            // Fallback to memory record
          }

          if (currentSpent >= 1500) {
            loyaltyTier = 'Platinum';
            cashbackRate = 0.15;
          } else if (currentSpent >= 500) {
            loyaltyTier = 'Gold';
            cashbackRate = 0.10;
          } else if (currentSpent >= 100) {
            loyaltyTier = 'Silver';
            cashbackRate = 0.05;
          }
        }

        const buyerCashback = parseFloat((itemAmount * cashbackRate).toFixed(2));

        // 2. Calculate Seller Commission Discount Benefits
        let commissionRate = 10.0;
        let sellerMemoryRecord: any = sellerId ? this.getRecord('users', sellerId) : null;
        let currentEarned = sellerMemoryRecord?.totalEarned || 0;

        if (sellerId) {
          try {
            if (useSpring) {
              const dbSeller = await SpringBackendService.getUserById(sellerId);
              if (dbSeller && dbSeller.totalEarned !== undefined) {
                currentEarned = dbSeller.totalEarned;
              }
            } else {
              const dbSeller = await db.select({
                id: users.id,
                totalEarned: users.totalEarned
              }).from(users).where(eq(users.id, sellerId)).limit(1);
              if (dbSeller.length > 0 && dbSeller[0].totalEarned !== undefined) {
                currentEarned = dbSeller[0].totalEarned;
              }
            }
          } catch {
            // Fallback to memory record
          }

          if (currentEarned >= 2000) {
            commissionRate = 4.0;
          } else if (currentEarned >= 500) {
            commissionRate = 7.0;
          }
        }

        const commissionAmount = parseFloat((itemAmount * (commissionRate / 100)).toFixed(2));
        const sellerEarnings = parseFloat((itemAmount - commissionAmount).toFixed(2));
        const now = new Date();

        // 3. Upsert Payment record in PostgreSQL with full payment details
        try {
          if (useSpring) {
            await SpringBackendService.upsertPayment(uniquePaymentId, {
              id: uniquePaymentId,
              orderId: order.id,
              buyerId: buyerId || null,
              sellerId,
              amount: itemAmount,
              commissionRate,
              buyerCashback,
              status: 'completed',
              gateway: resolvedGateway,
              paymentMethod: order.paymentMethod || 'Credit Card',
              gatewayOrderId: order.gatewayOrderId || null,
              transactionId: order.transactionId || null,
              currency: order.currency || 'USD',
              paymentMode: order.paymentMode || 'sandbox',
              failureReason: null,
              createdAt: now.toISOString(),
              updatedAt: now.toISOString(),
            });
          } else {
            await db.insert(payments)
              .values({
                id: uniquePaymentId,
                orderId: order.id,
                buyerId: buyerId || null,
                sellerId,
                amount: itemAmount,
                commissionRate,
                buyerCashback,
                status: 'completed',
                gateway: resolvedGateway,
                paymentMethod: order.paymentMethod || 'Credit Card',
                gatewayOrderId: order.gatewayOrderId || null,
                transactionId: order.transactionId || null,
                currency: order.currency || 'USD',
                paymentMode: order.paymentMode || 'sandbox',
                failureReason: null,
                createdAt: now,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: payments.id,
                set: {
                  status: 'completed',
                  amount: itemAmount,
                  commissionRate,
                  buyerCashback,
                  gateway: resolvedGateway,
                  paymentMethod: order.paymentMethod || 'Credit Card',
                  gatewayOrderId: order.gatewayOrderId || null,
                  transactionId: order.transactionId || null,
                  currency: order.currency || 'USD',
                  paymentMode: order.paymentMode || 'sandbox',
                  failureReason: null,
                  updatedAt: now,
                }
              });
          }
        } catch (payErr) {
          console.warn('[Benefits] Payment record insert notice:', payErr);
        }

        if (!this.db!.payments) this.db!.payments = [];
        const memPayIdx = this.db!.payments.findIndex(p => p.id === uniquePaymentId);
        const memPayRec: PaymentRecord = {
          id: uniquePaymentId,
          orderId: order.id,
          buyerId: buyerId || null,
          sellerId,
          amount: itemAmount,
          commissionRate,
          buyerCashback,
          status: 'completed',
          gateway: resolvedGateway,
          paymentMethod: order.paymentMethod || 'Credit Card',
          gatewayOrderId: order.gatewayOrderId || null,
          transactionId: order.transactionId || null,
          currency: order.currency || 'USD',
          paymentMode: order.paymentMode || 'sandbox',
          failureReason: null,
          createdAt: memPayIdx !== -1 ? this.db!.payments[memPayIdx].createdAt : now.toISOString(),
          updatedAt: now.toISOString(),
        };
        if (memPayIdx === -1) this.db!.payments.unshift(memPayRec);
        else this.db!.payments[memPayIdx] = memPayRec;

        if (alreadyCompleted) {
          continue;
        }

        console.log(`[Benefits] Unique Payment ID: ${uniquePaymentId} (Tier: ${loyaltyTier}, Seller Rate: ${commissionRate}%)`);

        // 4. Update Buyer Total Spent and Loyalty Tier
        if (buyerId) {
          const newTotalSpent = parseFloat((currentSpent + itemAmount).toFixed(2));
          let newTier = 'Bronze';
          if (newTotalSpent >= 1500) newTier = 'Platinum';
          else if (newTotalSpent >= 500) newTier = 'Gold';
          else if (newTotalSpent >= 100) newTier = 'Silver';

          const cacheIdx = this.db!.users.findIndex(u => u.id === buyerId);
          if (cacheIdx !== -1) {
            const cached = this.db!.users[cacheIdx] as any;
            cached.totalSpent = newTotalSpent;
            cached.loyaltyTier = newTier;
          }

          try {
            if (useSpring) {
              await SpringBackendService.updateUserBenefits(buyerId, {
                totalSpent: newTotalSpent,
                loyaltyTier: newTier,
              });
            } else {
              await db.update(users)
                .set({
                  totalSpent: newTotalSpent,
                  loyaltyTier: newTier
                })
                .where(eq(users.id, buyerId));
            }
          } catch (buyerUpdErr) {
            console.warn('[Benefits] Buyer total spent update notice:', buyerUpdErr);
          }
        }

        // 5. Update Seller Total Earned
        const cacheSellerIdx = this.db!.users.findIndex(u => u.id === sellerId);
        if (cacheSellerIdx !== -1) {
          const cachedSeller = this.db!.users[cacheSellerIdx] as any;
          cachedSeller.totalEarned = parseFloat(((cachedSeller.totalEarned || 0) + sellerEarnings).toFixed(2));
        }

        try {
          if (useSpring) {
            await SpringBackendService.updateUserBenefits(sellerId, {
              totalEarnedDelta: sellerEarnings,
            });
          } else {
            await db.update(users)
              .set({
                totalEarned: sql`total_earned + ${sellerEarnings}`
              })
              .where(eq(users.id, sellerId));
          }
        } catch (sellerUpdErr) {
          console.warn('[Benefits] Seller total earned update notice:', sellerUpdErr);
        }
      }

      this.save();
    } catch (err) {
      console.error('[Benefits] Error processing benefits:', err);
    }
  }

  private static save() {
    if (!this.db) return;
    const payload = isServerlessRuntime() ? JSON.stringify(this.db) : JSON.stringify(this.db, null, 2);
    try {
      if (!fs.existsSync(writableDbDir)) {
        fs.mkdirSync(writableDbDir, { recursive: true });
      }
      fs.writeFileSync(writableDbFile, payload, 'utf-8');
    } catch {
      if (writableDbDir !== TMP_DB_DIR) {
        writableDbDir = TMP_DB_DIR;
        writableDbFile = TMP_DB_FILE;
        try {
          if (!fs.existsSync(TMP_DB_DIR)) {
            fs.mkdirSync(TMP_DB_DIR, { recursive: true });
          }
          fs.writeFileSync(TMP_DB_FILE, payload, 'utf-8');
        } catch {
          // Operating purely in-memory on restricted filesystems
        }
      }
    }
  }

  public static ensureDefaultProductsPresent() {
    this.init();
    if (!this.db) return;
    if (!Array.isArray(this.db.products) || this.db.products.length === 0) {
      this.db.products = [...initialProducts];
      this.save();
    }
  }

  // --- GENERIC CRUD OPERATIONS ---

  public static listRecords<K extends keyof DatasheetDb>(
    collection: K,
    filters?: (item: DatasheetDb[K][number]) => boolean,
    sort?: (a: DatasheetDb[K][number], b: DatasheetDb[K][number]) => number,
    page: number = 1,
    limit: number = 20
  ): { items: DatasheetDb[K]; total: number; pages: number } {
    this.init();
    if (!this.db) throw new Error('Database not initialized');

    let items = [...this.db[collection]] as any[];

    if (filters) {
      items = items.filter(filters);
    }

    if (sort) {
      items.sort(sort);
    }

    const total = items.length;
    const pages = Math.ceil(total / limit);
    const start = (page - 1) * limit;
    const paginatedItems = items.slice(start, start + limit);

    return {
      items: paginatedItems as any,
      total,
      pages: pages || 1
    };
  }

  public static getRecord<K extends keyof DatasheetDb>(
    collection: K,
    id: string
  ): DatasheetDb[K][number] | null {
    this.init();
    if (!this.db) throw new Error('Database not initialized');

    const item = (this.db[collection] as any[]).find((r) => r.id === id);
    return item || null;
  }

  public static createRecord<K extends keyof DatasheetDb>(
    collection: K,
    data: Omit<DatasheetDb[K][number], 'id' | 'createdAt'> & { id?: string; createdAt?: string }
  ): DatasheetDb[K][number] {
    this.init();
    if (!this.db) throw new Error('Database not initialized');

    const id = data.id || `${collection.slice(0, 4)}_${Math.random().toString(36).substr(2, 9)}`;
    const timestamp = new Date().toISOString();
    
    const record: any = {
      ...data,
      id,
      ...(collection === 'users' || collection === 'orders' || collection === 'products'
        ? { createdAt: data.createdAt || timestamp }
        : {})
    };

    (this.db[collection] as any[]).push(record);
    this.save();

    if (collection === 'products') {
      this.productWriteEpoch++;
      this.unsyncedProductIds.add(record.id);
    } else if (collection === 'users') {
      this.unsyncedUserIds.add(record.id);
    } else if (collection === 'orders') {
      this.unsyncedOrderIds.add(record.id);
    }

    // Asynchronously synchronize to PostgreSQL
    const syncPromise = this.syncRecordToPostgreSQL(collection, 'insert', record).catch(err => {
      console.error('Failed to sync insert to PostgreSQL:', err);
    });
    if (collection === 'products' || collection === 'product_media') {
      this.trackProductWrite(syncPromise);
    }

    return record;
  }

  public static async createRecordAsync<K extends keyof DatasheetDb>(
    collection: K,
    data: Omit<DatasheetDb[K][number], 'id' | 'createdAt'> & { id?: string; createdAt?: string }
  ): Promise<DatasheetDb[K][number]> {
    this.init();
    if (!this.db) throw new Error('Database not initialized');

    const id = data.id || `${collection.slice(0, 4)}_${Math.random().toString(36).substr(2, 9)}`;
    const timestamp = new Date().toISOString();

    const record: any = {
      ...data,
      id,
      ...(collection === 'users' || collection === 'orders' || collection === 'products'
        ? { createdAt: data.createdAt || timestamp }
        : {})
    };

    (this.db[collection] as any[]).push(record);
    this.save();

    if (collection === 'products') {
      this.productWriteEpoch++;
      this.unsyncedProductIds.add(record.id);
    } else if (collection === 'users') {
      this.unsyncedUserIds.add(record.id);
    } else if (collection === 'orders') {
      this.unsyncedOrderIds.add(record.id);
    }

    if (this.hasRemotePersistence()) {
      const syncOp = (async () => {
        let ok = await this.syncRecordToPostgreSQL(collection, 'insert', record, { bypassCooldown: true });
        if (!ok && !isSpringBackendConfigured()) {
          this.schemaInitialized = false;
          const schemaOk = await ensureDatabaseSchema(true);
          if (schemaOk) {
            this.schemaInitialized = true;
            ok = await this.syncRecordToPostgreSQL(collection, 'insert', record, { bypassCooldown: true });
          }
        }
      })();

      if (collection === 'products' || collection === 'product_media') {
        await this.trackProductWrite(syncOp);
      } else {
        await syncOp;
      }
    } else {
      this.lastWriteSynced = false;
      this.lastWriteError = 'PostgreSQL database is not configured in runtime environment variables.';
    }

    if (collection === 'products' && this.lastProductsSyncAt > 0) {
      this.lastProductsSyncAt = Date.now();
    } else if (collection === 'users' && this.lastUsersSyncAt > 0) {
      this.lastUsersSyncAt = Date.now();
    } else if (collection === 'orders' && this.lastOrdersSyncAt > 0) {
      this.lastOrdersSyncAt = Date.now();
    }

    return record;
  }

  public static upsertRecord<K extends keyof DatasheetDb>(
    collection: K,
    data: any
  ): DatasheetDb[K][number] {
    this.init();
    if (!this.db) throw new Error('Database not initialized');
    const id = data.id || `${collection.slice(0, 4)}_${Math.random().toString(36).substring(2, 9)}`;
    const existing = this.getRecord(collection, id);
    if (existing) {
      return this.updateRecord(collection, id, data) || existing;
    } else {
      return this.createRecord(collection, { ...data, id });
    }
  }

  public static async upsertRecordAsync<K extends keyof DatasheetDb>(
    collection: K,
    data: any
  ): Promise<DatasheetDb[K][number]> {
    this.init();
    if (!this.db) throw new Error('Database not initialized');
    const id = data.id || `${collection.slice(0, 4)}_${Math.random().toString(36).substring(2, 9)}`;
    const existing = this.getRecord(collection, id);
    if (existing) {
      return (await this.updateRecordAsync(collection, id, data)) || existing;
    } else {
      return this.createRecordAsync(collection, { ...data, id });
    }
  }

  public static updateRecord<K extends keyof DatasheetDb>(
    collection: K,
    id: string,
    data: Partial<DatasheetDb[K][number]>
  ): DatasheetDb[K][number] | null {
    this.init();
    if (!this.db) throw new Error('Database not initialized');

    const index = (this.db[collection] as any[]).findIndex((r) => r.id === id);
    if (index === -1) return null;

    const existing = this.db[collection][index];
    const updated = {
      ...existing,
      ...data,
      id // Prevent ID overwrite
    };

    (this.db[collection] as any[])[index] = updated;
    this.save();

    if (collection === 'products') {
      this.productWriteEpoch++;
      this.unsyncedProductIds.add(updated.id);
    } else if (collection === 'users') {
      this.unsyncedUserIds.add(updated.id);
    } else if (collection === 'orders') {
      this.unsyncedOrderIds.add(updated.id);
    }

    // Asynchronously synchronize to PostgreSQL
    const syncPromise = this.syncRecordToPostgreSQL(collection, 'update', updated).catch(err => {
      console.error('Failed to sync update to PostgreSQL:', err);
    });
    if (collection === 'products' || collection === 'product_media') {
      this.trackProductWrite(syncPromise);
    }

    return updated;
  }

  public static async updateRecordAsync<K extends keyof DatasheetDb>(
    collection: K,
    id: string,
    data: Partial<DatasheetDb[K][number]>
  ): Promise<DatasheetDb[K][number] | null> {
    this.init();
    if (!this.db) throw new Error('Database not initialized');

    const index = (this.db[collection] as any[]).findIndex((r) => r.id === id);
    if (index === -1) return null;

    const existing = this.db[collection][index];
    const updated = {
      ...existing,
      ...data,
      id
    };

    (this.db[collection] as any[])[index] = updated;
    this.save();

    if (collection === 'products') {
      this.productWriteEpoch++;
      this.unsyncedProductIds.add(updated.id);
    } else if (collection === 'users') {
      this.unsyncedUserIds.add(updated.id);
    } else if (collection === 'orders') {
      this.unsyncedOrderIds.add(updated.id);
    }

    if (this.hasRemotePersistence()) {
      const syncOp = (async () => {
        let ok = await this.syncRecordToPostgreSQL(collection, 'update', updated, { bypassCooldown: true });
        if (!ok && !isSpringBackendConfigured()) {
          this.schemaInitialized = false;
          const schemaOk = await ensureDatabaseSchema(true);
          if (schemaOk) {
            this.schemaInitialized = true;
            await this.syncRecordToPostgreSQL(collection, 'update', updated, { bypassCooldown: true });
          }
        }
      })();

      if (collection === 'products' || collection === 'product_media') {
        await this.trackProductWrite(syncOp);
      } else {
        await syncOp;
      }
    } else {
      this.lastWriteSynced = false;
      this.lastWriteError = 'PostgreSQL database is not configured in runtime environment variables.';
    }

    if (collection === 'products' && this.lastProductsSyncAt > 0) {
      this.lastProductsSyncAt = Date.now();
    } else if (collection === 'users' && this.lastUsersSyncAt > 0) {
      this.lastUsersSyncAt = Date.now();
    } else if (collection === 'orders' && this.lastOrdersSyncAt > 0) {
      this.lastOrdersSyncAt = Date.now();
    }

    return updated;
  }

  public static deleteRecord<K extends keyof DatasheetDb>(
    collection: K,
    id: string
  ): boolean {
    this.init();
    if (!this.db) throw new Error('Database not initialized');

    const index = (this.db[collection] as any[]).findIndex((r) => r.id === id);
    if (index === -1) return false;

    const deletedRecord = (this.db[collection] as any[])[index];
    (this.db[collection] as any[]).splice(index, 1);
    this.save();

    if (collection === 'products') {
      this.productWriteEpoch++;
      this.unsyncedProductIds.delete(id);
    } else if (collection === 'users') {
      this.unsyncedUserIds.delete(id);
    } else if (collection === 'orders') {
      this.unsyncedOrderIds.delete(id);
    }

    // Asynchronously synchronize to PostgreSQL
    const syncPromise = this.syncRecordToPostgreSQL(collection, 'delete', deletedRecord).catch(err => {
      console.error('Failed to sync delete to PostgreSQL:', err);
    });
    if (collection === 'products' || collection === 'product_media') {
      this.trackProductWrite(syncPromise);
    }

    return true;
  }

  public static async deleteRecordAsync<K extends keyof DatasheetDb>(
    collection: K,
    id: string
  ): Promise<boolean> {
    this.init();
    if (!this.db) throw new Error('Database not initialized');

    const index = (this.db[collection] as any[]).findIndex((r) => r.id === id);
    if (index === -1) return false;

    const deletedRecord = (this.db[collection] as any[])[index];
    (this.db[collection] as any[]).splice(index, 1);
    this.save();

    if (collection === 'products') {
      this.productWriteEpoch++;
      this.unsyncedProductIds.delete(id);
    } else if (collection === 'users') {
      this.unsyncedUserIds.delete(id);
    } else if (collection === 'orders') {
      this.unsyncedOrderIds.delete(id);
    }

    if (this.hasRemotePersistence()) {
      const syncOp = (async () => {
        const ok = await this.syncRecordToPostgreSQL(collection, 'delete', deletedRecord, { bypassCooldown: true });
        if (!ok && !isSpringBackendConfigured()) {
          this.schemaInitialized = false;
          const schemaOk = await ensureDatabaseSchema(true);
          if (schemaOk) {
            this.schemaInitialized = true;
            await this.syncRecordToPostgreSQL(collection, 'delete', deletedRecord, { bypassCooldown: true });
          }
        }
      })();

      if (collection === 'products' || collection === 'product_media') {
        await this.trackProductWrite(syncOp);
      } else {
        await syncOp;
      }
    } else {
      this.lastWriteSynced = false;
      this.lastWriteError = 'PostgreSQL database is not configured in runtime environment variables.';
    }

    if (collection === 'products' && this.lastProductsSyncAt > 0) {
      this.lastProductsSyncAt = Date.now();
    } else if (collection === 'users' && this.lastUsersSyncAt > 0) {
      this.lastUsersSyncAt = Date.now();
    } else if (collection === 'orders' && this.lastOrdersSyncAt > 0) {
      this.lastOrdersSyncAt = Date.now();
    }

    return true;
  }

  // --- SPECIALIZED ANALYTICS ---
  public static getAnalyticsSummary(): AnalyticsSummary {
    this.init();
    if (!this.db) throw new Error('Database not initialized');

    const paidOrders = this.db.orders.filter(o => o.paymentStatus === 'paid');
    
    // Revenue
    const revenue = paidOrders.reduce((sum, o) => sum + o.totalAmount, 0);
    const ordersCount = this.db.orders.length;
    const salesCount = paidOrders.length;
    const usersCount = this.db.users.length;
    
    // Conversion rate (mocked based on actual metrics)
    const conversionRate = ordersCount > 0 ? parseFloat(((salesCount / (usersCount * 5)) * 100).toFixed(1)) : 2.4;

    // Recent orders (PII-masked for summary tables)
    const recentOrders = [...this.db.orders]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 5)
      .map((o) => sanitizeOrderForViewer(o, { includeFullPii: false }));

    // Top products
    const productSalesMap = new Map<string, { name: string; sales: number; revenue: number; image: string }>();
    paidOrders.forEach(o => {
      o.items.forEach(item => {
        const existing = productSalesMap.get(item.productId) || {
          name: item.name,
          sales: 0,
          revenue: 0,
          image: item.image
        };
        existing.sales += item.quantity;
        existing.revenue += item.price * item.quantity;
        productSalesMap.set(item.productId, existing);
      });
    });

    const topProducts = Array.from(productSalesMap.entries())
      .map(([id, stats]) => ({
        id,
        name: stats.name,
        sales: stats.sales,
        revenue: parseFloat(stats.revenue.toFixed(2)),
        image: stats.image
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    // Monthly Sales chart representation (last 6 months leading to July 2026)
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'];
    const monthlySales = months.map((month, i) => {
      // Scale orders loosely based on months to look realistic
      const monthOffset = i + 1;
      const sales = Math.round(salesCount * (monthOffset / 4) + (i * 2) + 5);
      const rev = parseFloat((revenue * (monthOffset / 5.5) + (i * 120) + 150).toFixed(2));
      return {
        month,
        sales,
        revenue: rev
      };
    });

    return {
      revenue: parseFloat(revenue.toFixed(2)),
      salesCount,
      usersCount,
      ordersCount,
      conversionRate,
      recentOrders,
      topProducts,
      monthlySales
    };
  }
}

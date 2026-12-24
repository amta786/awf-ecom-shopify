/** Contract every marketplace connector implements. */
export type Platform = 'shopify' | 'woocommerce' | 'amazon' | 'flipkart';

export interface ChannelItem {
  id: string;
  sku: string;
  price: number;
  compareAtPrice: number | null;
  title: string;
  description: string;
  /** 'ACTIVE' items are eligible for import */
  status: string;
  vendor: string;
  productType: string;
  imageUrl: string | null;
  /** null when the seller does not manage this stock (e.g. Amazon FBA) */
  available: number | null;
}

export interface NewProduct {
  handle: string;
  title: string;
  description: string;
  vendor: string;
  productType: string;
  sku: string;
  price: number;
  compareAtPrice: number | null;
  quantity: number;
  imageUrls: string[];
}

export interface ChannelApi {
  findBySku(sku: string): Promise<ChannelItem[]>;
  getItem(id: string): Promise<ChannelItem | null>;
  list(cursor?: string): Promise<{ items: ChannelItem[]; nextCursor: string | null }>;
  /** Absent when the marketplace needs listings to be created in its own seller portal. */
  createProduct?(p: NewProduct): Promise<{ id: string }>;
  updatePrice(item: ChannelItem, price: number, compareAtPrice: number | null): Promise<void>;
  setAvailable(item: ChannelItem, quantity: number, expected: number): Promise<void>;
}

export interface ChannelRules {
  /** AMTA price x rate = channel price. null: currency not configured, so prices are left alone. */
  priceRate: number | null;
  roundPrice(n: number): number;
  /** whether AMTA discounts are sent as a separate "compare at" price */
  compareAt: boolean;
  /** channel applies writes later, so a just-written value can read back stale */
  delayedWrites: boolean;
}

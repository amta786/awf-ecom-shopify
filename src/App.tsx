/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useApp } from './context/AppContext';
import { Product } from './types';
import { parseJsonOrNull } from './utils/safeJson';
import {
  filterAndSortFallbackProducts,
  getCachedCatalogProducts,
  setCachedCatalogProducts,
} from './data/fallbackCatalog';
import { Navbar } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { HeroBanner } from './components/HeroBanner';
import { CategoryBar } from './components/CategoryBar';
import { ProductCard } from './components/ProductCard';
import { ProductDetails } from './components/ProductDetails';
import { CartWishlistPanel } from './components/CartWishlistPanel';
import { CheckoutModal } from './components/CheckoutModal';
import { AdminDashboard } from './components/AdminDashboard';
import { SellerDashboard } from './components/SellerDashboard';
import { OrderHistory } from './components/OrderHistory';
import { InnovationHub } from './components/InnovationHub';
import { ProductComparisonModal } from './components/ProductComparisonModal';
import { CompareFloatingBar } from './components/CompareFloatingBar';
import { IncomingCallNotification } from './components/IncomingCallNotification';
import { ToastContainer } from './components/ToastContainer';
import { OmniVideoModal } from './components/OmniVideoModal';
import { DynamicMetaTagManager } from './components/DynamicMetaTagManager';
import { LegalSupportPages } from './components/LegalSupportPages';
import { VoiceAssistantModal } from './components/VoiceAssistantModal';
import { VIEW_TO_PATH, PolicyView } from './context/AppContext';
import { SlidersHorizontal, Grid, RotateCcw, AlertCircle, ShoppingBag, ShieldCheck, CreditCard, Lock, Heart, ShoppingCart, Tag, RefreshCw, Mic, Sparkles } from 'lucide-react';

export default function App() {
  const {
    user,
    currentView,
    setView,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    theme,
    wishlist,
    t,
    registerCartPanelHandler
  } = useApp();

  // Control Drawer & Modal states
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartPanelTab, setCartPanelTab] = useState<'cart' | 'wishlist'>('cart');
  const [isVeoModalOpen, setIsVeoModalOpen] = useState(false);
  const [isVoiceAssistantOpen, setIsVoiceAssistantOpen] = useState(false);
  const [veoModalPrompt, setVeoModalPrompt] = useState('');
  const [veoModalAspectRatio, setVeoModalAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [veoModalImage, setVeoModalImage] = useState<string>('');
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  useEffect(() => {
    const handleOpenVideo = (e: any) => {
      if (e.detail?.prompt) setVeoModalPrompt(e.detail.prompt);
      if (e.detail?.aspectRatio) setVeoModalAspectRatio(e.detail.aspectRatio);
      if (e.detail?.imageUrl || e.detail?.image) {
        setVeoModalImage(e.detail.imageUrl || e.detail.image);
      } else {
        setVeoModalImage('');
      }
      setIsVeoModalOpen(true);
    };
    window.addEventListener('open-omni-video', handleOpenVideo);
    window.addEventListener('open-veo-video', handleOpenVideo);
    return () => {
      window.removeEventListener('open-omni-video', handleOpenVideo);
      window.removeEventListener('open-veo-video', handleOpenVideo);
    };
  }, []);

  const handleOpenCart = useCallback((tab: 'cart' | 'wishlist' = 'cart') => {
    setCartPanelTab(tab);
    setIsCartOpen(true);
  }, []);

  useEffect(() => {
    registerCartPanelHandler(handleOpenCart);
  }, [registerCartPanelHandler, handleOpenCart]);

  // Products catalogs list states
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortOption, setSortOption] = useState('featured'); // 'featured' | 'price-low-high' | 'price-high-low' | 'rating'
  const latestFetchSeqRef = useRef(0);
  const hasLoadedCatalogRef = useRef(false);

  // Load products based on query, department category, and sort parameters
  const loadProducts = useCallback((isCancelled?: () => boolean, options?: { silent?: boolean; fresh?: boolean }) => {
    const seq = ++latestFetchSeqRef.current;
    const effectiveSort = sortOption === 'wishlist' ? 'featured' : sortOption;
    let url = `/api/products?limit=500&sortBy=${encodeURIComponent(effectiveSort)}`;
    if (options?.silent || options?.fresh) {
      url += '&fresh=1';
    }
    if (selectedCategory) {
      url += `&category=${encodeURIComponent(selectedCategory)}`;
    }
    if (searchQuery) {
      url += `&q=${encodeURIComponent(searchQuery)}`;
    }

    const fetchCatalogWithRetry = async (attempts = 3, delayMs = 600) => {
      for (let i = 0; i < attempts; i++) {
        if (isCancelled?.()) return;
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          const data = await parseJsonOrNull<{ items?: Product[] }>(res);
          if (!data || !Array.isArray(data.items)) {
            throw new Error('Transient non-JSON catalog response');
          }

          let resolvedItems = data.items;
          if (!selectedCategory && !searchQuery) {
            if (resolvedItems.length > 0) {
              setCachedCatalogProducts(resolvedItems);
            } else {
              resolvedItems = filterAndSortFallbackProducts(getCachedCatalogProducts(), {
                sortBy: effectiveSort,
              });
            }
          }

          if (!isCancelled?.() && seq >= latestFetchSeqRef.current) {
            hasLoadedCatalogRef.current = true;
            setProducts(resolvedItems);
            setLoading(false);
          }
          return;
        } catch (err: any) {
          if (isCancelled?.()) return;
          if (i === attempts - 1) {
            console.warn('Could not fetch catalog products after retries, using fallback catalog:', err);
            if (!isCancelled?.() && seq >= latestFetchSeqRef.current) {
              if (!(options?.silent && hasLoadedCatalogRef.current)) {
                const fallbackItems = filterAndSortFallbackProducts(getCachedCatalogProducts(), {
                  category: selectedCategory,
                  q: searchQuery,
                  sortBy: effectiveSort,
                });
                hasLoadedCatalogRef.current = true;
                setProducts(fallbackItems);
              }
              setLoading(false);
            }
          } else {
            await new Promise((r) => setTimeout(r, delayMs * (i + 1)));
          }
        }
      }
    };

    fetchCatalogWithRetry();
  }, [sortOption, selectedCategory, searchQuery]);

  // Reset wishlist-only view when switching user accounts so all seller products remain visible
  useEffect(() => {
    setSortOption((prev) => (prev === 'wishlist' ? 'featured' : prev));
  }, [user?.id]);

  useEffect(() => {
    // Only query on active catalogs view stages
    if (currentView !== 'home' && currentView !== 'products') return;

    let cancelled = false;
    if (!hasLoadedCatalogRef.current) {
      setLoading(true);
    }
    loadProducts(() => cancelled, { fresh: true });
    return () => {
      cancelled = true;
    };
  }, [currentView, loadProducts, user?.id]);

  useEffect(() => {
    const handleRefresh = () => loadProducts(undefined, { silent: true, fresh: true });
    const handleResetFiltersEvent = () => {
      setSelectedCategory(null);
      setSearchQuery('');
      setSortOption('featured');
    };
    window.addEventListener('refresh-products', handleRefresh);
    window.addEventListener('reset-catalog-filters', handleResetFiltersEvent);
    return () => {
      window.removeEventListener('refresh-products', handleRefresh);
      window.removeEventListener('reset-catalog-filters', handleResetFiltersEvent);
    };
  }, [loadProducts, setSelectedCategory, setSearchQuery]);

  // Real-time multi-user catalog synchronization via WebSocket + visibility/focus/interval fallback
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;
    let reconnectAttempt = 0;

    const connectCatalogSocket = () => {
      if (disposed) return;
      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws/catalog`;
        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          const isReconnect = reconnectAttempt > 0;
          reconnectAttempt = 0;
          if (isReconnect) {
            window.dispatchEvent(new Event('refresh-products'));
          }
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data?.type === 'catalog-updated') {
              window.dispatchEvent(new Event('refresh-products'));
            }
          } catch {}
        };

        ws.onclose = () => {
          if (disposed) return;
          reconnectAttempt += 1;
          const delay = Math.min(10000, 1000 * Math.pow(1.5, Math.min(reconnectAttempt, 5)));
          reconnectTimer = setTimeout(connectCatalogSocket, delay);
        };

        ws.onerror = () => {
          try { ws?.close(); } catch {}
        };
      } catch {}
    };

    connectCatalogSocket();

    const handleVisibleRefresh = () => {
      if (document.visibilityState === 'visible') {
        window.dispatchEvent(new Event('refresh-products'));
      }
    };

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === 'eco_catalog_updated_at') {
        window.dispatchEvent(new Event('refresh-products'));
      }
    };

    window.addEventListener('focus', handleVisibleRefresh);
    document.addEventListener('visibilitychange', handleVisibleRefresh);
    window.addEventListener('storage', handleStorageSync);

    const pollInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        window.dispatchEvent(new Event('refresh-products'));
      }
    }, 5000);

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(pollInterval);
      window.removeEventListener('focus', handleVisibleRefresh);
      document.removeEventListener('visibilitychange', handleVisibleRefresh);
      window.removeEventListener('storage', handleStorageSync);
      if (ws) {
        try { ws.close(); } catch {}
      }
    };
  }, []);

  // Set correct dark mode root class
  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Handle wishlist filter toggle on click
  const showOnlyWishlisted = (currentView === 'home' || currentView === 'products') && searchQuery === '' && !selectedCategory && sortOption === 'wishlist';

  // Apply visual listings filtering
  const displayedProducts = showOnlyWishlisted
    ? products.filter(p => wishlist.includes(p.id))
    : products;

  const handleResetFilters = () => {
    setSelectedCategory(null);
    setSearchQuery('');
    setSortOption('featured');
    setView('home');
  };

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50 transition-colors duration-300 font-sans flex flex-col justify-between">
      
      {/* Dynamic SEO Meta Tag & Social Graph Manager */}
      <DynamicMetaTagManager products={products} />

      {/* Upper system announcement bar */}
      <div className="bg-neutral-950 dark:bg-neutral-900 text-white text-[10px] sm:text-xs font-mono font-medium py-2 px-4 text-center tracking-widest flex items-center justify-center gap-2 border-b border-white/5 uppercase">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
        <span>TLS Encrypted Secure Payments</span>
        <span className="hidden md:inline text-neutral-500">|</span>
        <span className="hidden md:inline">Compliant PCI-DSS Payment Gateway Systems</span>
        <span className="hidden md:inline text-neutral-500">|</span>
        <span>Free carrier delivery on orders over $50</span>
      </div>

      {/* Main Global Navigation bar */}
      <Navbar
        onOpenAuth={() => setIsAuthOpen(true)}
        onOpenCart={handleOpenCart}
      />

      {gmpQuotaExceeded && (
        <div
          role="alert"
          className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-300 dark:border-amber-800 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-4"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              You have hit the quota limit for the Google Maps demo key. Live interactive map tiles may temporarily fall back to route coordinates.
            </span>
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold underline text-amber-800 dark:text-amber-300 hover:opacity-80"
            >
              Upgrade / Quota Guide
            </a>
          </div>
          <button
            type="button"
            onClick={() => setGmpQuotaExceeded(false)}
            className="text-xs font-bold px-2 py-0.5 rounded border border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Primary scrollable container stage */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
        
        {/* Router Stage Conditional Switch */}
        {currentView === 'home' || currentView === 'products' ? (
          <div className="space-y-5 animate-fade-in">
            
            {/* Display Hero Banner Slider ONLY on homepage empty searches */}
            {!selectedCategory && !searchQuery && currentView === 'home' && (
              <HeroBanner />
            )}

            {/* Department Categories visual capsule bar */}
            <CategoryBar />

            {/* Main Products catalog listings & tools */}
            <div id="catalog-section" className="space-y-5 pt-3 border-t border-neutral-200/50 dark:border-neutral-800/80 scroll-mt-20">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h3 className="text-lg font-black font-sans tracking-tight text-neutral-900 dark:text-white flex items-center gap-2">
                    <Grid className="h-4 w-4 text-neutral-400" />
                    {searchQuery ? `Search Results for "${searchQuery}"` : selectedCategory ? `${selectedCategory} Department` : `${t('home.featured')} & New Arrivals`}
                  </h3>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    {displayedProducts.length} Premium items ready to dispatch
                  </p>
                </div>

                {/* Catalog sorters / Wishlist filter */}
                <div className="flex items-center gap-3 w-full sm:w-auto overflow-x-auto pb-1">
                  <SlidersHorizontal className="h-4 w-4 text-neutral-400 shrink-0" />
                  
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new Event('refresh-products'))}
                    className="p-1.5 rounded-full border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer shrink-0"
                    title="Refresh Catalog"
                    id="btn-refresh-catalog"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>

                  <button
                    onClick={() => setSortOption(sortOption === 'wishlist' ? 'featured' : 'wishlist')}
                    className={`px-3 py-1 text-xs rounded-full border transition cursor-pointer shrink-0 font-bold ${
                      sortOption === 'wishlist'
                        ? 'bg-neutral-900 border-neutral-900 text-white dark:bg-white dark:border-white dark:text-neutral-950'
                        : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    My Saved Wishlist ({wishlist.length})
                  </button>

                  {sortOption !== 'wishlist' && (
                    <select
                      value={sortOption}
                      onChange={(e) => setSortOption(e.target.value)}
                      className="text-xs px-3 py-1 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-full focus:outline-hidden text-neutral-700 dark:text-neutral-300 font-bold"
                    >
                      <option value="featured">Sort: Featured Collection</option>
                      <option value="newest">Sort: Newest Arrivals</option>
                      <option value="price-low-high">Price: Low to High</option>
                      <option value="price-high-low">Price: High to Low</option>
                      <option value="rating">Rating: High customer score</option>
                    </select>
                  )}
                </div>
              </div>

              {/* Grid or Loading sheets */}
              {loading ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="flex flex-col gap-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 p-4 h-[320px] animate-pulse">
                      <div className="aspect-square bg-neutral-100 dark:bg-neutral-800 rounded-xl" />
                      <div className="h-4 w-2/3 bg-neutral-100 dark:bg-neutral-800 rounded" />
                      <div className="h-4 w-1/3 bg-neutral-100 dark:bg-neutral-800 rounded mt-auto" />
                    </div>
                  ))}
                </div>
              ) : (sortOption === 'wishlist' || showOnlyWishlisted) && displayedProducts.length === 0 ? (
                <div className="text-center py-12 px-6 bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-3xl shadow-xs space-y-6 max-w-lg mx-auto my-4">
                  <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
                    <div className="absolute inset-0 bg-gradient-to-tr from-rose-500/20 via-pink-500/10 to-indigo-500/20 rounded-full blur-md animate-pulse" />
                    <div className="relative w-16 h-16 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-center justify-center text-rose-500 dark:text-rose-400 shadow-xs">
                      <Heart className="h-8 w-8 text-rose-500 dark:text-rose-400 fill-rose-500/20" />
                    </div>
                  </div>

                  <div className="space-y-2 max-w-md mx-auto">
                    <h3 className="text-xl font-bold font-sans text-neutral-900 dark:text-white tracking-tight">
                      Your Saved Wishlist is Empty
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                      You haven't saved any items yet. Browse our catalog and click the heart icon on any product to save it here for quick access later.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-left">
                    <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-100 dark:border-neutral-800 text-[11px] space-y-1">
                      <span className="font-bold text-neutral-900 dark:text-neutral-200 flex items-center gap-1">
                        <Heart className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                        Save Favorites
                      </span>
                      <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                        Bookmark items you like while browsing catalog.
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-100 dark:border-neutral-800 text-[11px] space-y-1">
                      <span className="font-bold text-neutral-900 dark:text-neutral-200 flex items-center gap-1">
                        <Tag className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        Price Tracking
                      </span>
                      <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                        Monitor price drops and special promotions easily.
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-100 dark:border-neutral-800 text-[11px] space-y-1">
                      <span className="font-bold text-neutral-900 dark:text-neutral-200 flex items-center gap-1">
                        <ShoppingCart className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                        Fast Checkout
                      </span>
                      <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                        Transfer saved items directly into your cart in 1-click.
                      </p>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      onClick={handleResetFilters}
                      className="px-6 py-3 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-neutral-950 font-bold text-xs uppercase font-mono tracking-wider rounded-xl transition duration-300 inline-flex items-center gap-2 cursor-pointer shadow-lg shadow-black/10 hover:scale-[1.02] active:scale-95"
                      id="btn-explore-products-wishlist-catalog"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      <span>Explore Products</span>
                    </button>
                  </div>
                </div>
              ) : displayedProducts.length === 0 ? (
                <div className="text-center py-16 bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-3xl space-y-4 max-w-md mx-auto">
                  <div className="h-12 w-12 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-400 mx-auto">
                    <AlertCircle className="h-6 w-6" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-neutral-900 dark:text-white">
                      {searchQuery || selectedCategory ? 'No matching products found' : 'Refreshing Store Catalog'}
                    </h4>
                    <p className="text-xs text-neutral-400 mt-1">
                      {searchQuery || selectedCategory
                        ? 'Try clearing your search or category filter to browse all items.'
                        : 'Click Reset Catalog to restore all featured products.'}
                    </p>
                  </div>
                  <button
                    onClick={handleResetFilters}
                    className="px-4 py-2 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-semibold text-xs rounded-lg inline-flex items-center gap-1.5 hover:bg-neutral-800 transition cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Catalog
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
                  {displayedProducts.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : currentView === 'product-details' ? (
          <ProductDetails />
        ) : currentView === 'checkout' ? (
          <CheckoutModal />
        ) : currentView === 'admin' ? (
          <AdminDashboard />
        ) : currentView === 'seller' ? (
          <SellerDashboard />
        ) : currentView === 'orders' ? (
          <OrderHistory />
        ) : currentView === 'copilot' ? (
          <InnovationHub />
        ) : currentView === 'terms' || currentView === 'privacy' || currentView === 'shipping' || currentView === 'contact' || currentView === 'refunds' ? (
          <LegalSupportPages activeSection={currentView} />
        ) : null}
      </main>

      {/* Global persistent Footer */}
      <footer className="w-full bg-white dark:bg-neutral-900 border-t border-neutral-100 dark:border-neutral-800 py-12 px-4 sm:px-6 lg:px-8 mt-16 transition-colors duration-300">
        <div className="max-w-7xl mx-auto space-y-8 text-neutral-500">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            <div className="md:col-span-5 space-y-2 text-center md:text-left">
              <div className="flex items-center justify-center md:justify-start gap-1">
                <span className="bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950 px-2 py-0.5 rounded font-mono font-black tracking-widest text-xs">
                  AWF STORE
                </span>
                <span className="font-sans font-medium tracking-wider text-[10px] uppercase text-neutral-400">
                  Studio
                </span>
              </div>
              <p className="text-[11px] leading-relaxed max-w-sm mx-auto md:mx-0">
                Artisanal gear engineered for supreme acoustics, visual productivity, and daily workplace wellness. Certified safe.
              </p>
              <p className="text-[11px] text-neutral-400">
                support@awfstore.com · +1 (415) 555-0199 · 500 Market Street, San Francisco, CA 94105
              </p>
            </div>

            {/* Mandatory Legal & Support Navigation */}
            <nav aria-label="Policies and Customer Support" className="md:col-span-7 flex flex-col items-center md:items-end gap-3">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-400">
                Policies &amp; Support
              </span>
              <div className="flex flex-wrap items-center justify-center md:justify-end gap-x-5 gap-y-2 text-xs font-medium">
                {(
                  [
                    { view: 'terms', label: 'Terms and Conditions' },
                    { view: 'privacy', label: 'Privacy Policy' },
                    { view: 'shipping', label: 'Shipping Policy' },
                    { view: 'refunds', label: 'Cancellation and Refunds' },
                    { view: 'contact', label: 'Contact Us' },
                  ] as Array<{ view: PolicyView; label: string }>
                ).map((item) => (
                  <a
                    key={item.view}
                    href={VIEW_TO_PATH[item.view]}
                    id={`footer-link-${item.view}`}
                    onClick={(e) => {
                      e.preventDefault();
                      setView(item.view);
                    }}
                    className={`transition whitespace-nowrap ${
                      currentView === item.view
                        ? 'text-neutral-950 dark:text-white font-bold underline underline-offset-4'
                        : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            </nav>
          </div>

          {/* Secure system badges & Copyright */}
          <div className="pt-6 border-t border-neutral-100 dark:border-neutral-800 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs">
            <div className="flex flex-wrap justify-center gap-4 text-neutral-400">
              <span className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-widest">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                TLS SECURED
              </span>
              <span className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-widest">
                <CreditCard className="h-4 w-4 text-neutral-400" />
                PCI-DSS COMPLIANT
              </span>
              <span className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-widest">
                <Lock className="h-4 w-4 text-neutral-400" />
                SSL GATEWAY
              </span>
            </div>

            <p className="text-[10px] font-mono text-neutral-400">
              © {new Date().getFullYear()} AWF Store Inc. All rights reserved.
            </p>
          </div>
        </div>
      </footer>

      {/* Global Authentication Modal */}
      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
      />

      {/* Global Persistent Slide-out Basket Drawer */}
      <CartWishlistPanel
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        initialTab={cartPanelTab}
      />

      {/* Global Product Comparison Modal */}
      <ProductComparisonModal />

      {/* Global Compare Floating Dock */}
      <CompareFloatingBar />

      {/* Global Real-time Incoming Video Call Notification Listener */}
      <IncomingCallNotification />

      {/* Global OmniRouter Video Studio Modal */}
      <OmniVideoModal
        isOpen={isVeoModalOpen}
        onClose={() => setIsVeoModalOpen(false)}
        initialPrompt={veoModalPrompt}
        initialAspectRatio={veoModalAspectRatio}
        initialImageUrl={veoModalImage}
      />

      {/* Global Voice AI Shopping Assistant Modal */}
      <VoiceAssistantModal
        isOpen={isVoiceAssistantOpen}
        onClose={() => setIsVoiceAssistantOpen(false)}
      />

      {/* Floating Voice AI Concierge Trigger Button */}
      <div className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-2">
        <button
          type="button"
          onClick={() => setIsVoiceAssistantOpen(true)}
          className="group relative flex items-center gap-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white px-4 py-3.5 rounded-2xl shadow-2xl hover:shadow-emerald-500/40 transition-all duration-300 hover:scale-105 cursor-pointer border border-emerald-400/30"
          title="Open Voice Shopping AI"
        >
          <span className="absolute -top-1 -right-1 flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-400"></span>
          </span>
          <div className="w-7 h-7 rounded-xl bg-white/20 flex items-center justify-center text-white">
            <Mic className="h-4 w-4 animate-pulse" />
          </div>
          <div className="text-left hidden sm:block">
            <div className="text-[10px] uppercase font-mono tracking-wider text-emerald-200 font-bold flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              Voice AI Agent
            </div>
            <div className="text-xs font-bold">Search &amp; Buy</div>
          </div>
        </button>
      </div>

      {/* Global Real-time Feedback Toast Overlay */}
      <ToastContainer />
    </div>
  );
}

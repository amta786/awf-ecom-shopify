/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import { parseJsonOrNull, parseJsonSafe } from '../utils/safeJson';
import { getFallbackImage, resolveImageUrl } from '../utils/imageFallback';
import { findFallbackProductById, getCachedCatalogProducts } from '../data/fallbackCatalog';
import { 
  X, 
  ArrowLeftRight, 
  Check, 
  Star, 
  ShoppingBag, 
  SlidersHorizontal, 
  Trash2, 
  Plus, 
  Zap, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles, 
  RefreshCw,
  Search,
  Award,
  ChevronDown,
  Printer
} from 'lucide-react';

export const ProductComparisonModal: React.FC = () => {
  const {
    isCompareOpen,
    setIsCompareOpen,
    compareList,
    toggleCompare,
    clearCompare,
    formatPrice,
    addToCart,
    setView
  } = useApp();

  const [products, setProducts] = useState<Product[]>([]);
  const [allCatalog, setAllCatalog] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [highlightDiffs, setHighlightDiffs] = useState<boolean>(true);
  const [searchPickerOpen, setSearchPickerOpen] = useState<number | null>(null);
  const [pickerFilter, setPickerFilter] = useState<string>('');

  // Fetch product details for all IDs in compareList
  useEffect(() => {
    if (!isCompareOpen) return;
    let cancelled = false;

    const loadComparisonData = (silent = false) => {
      if (cancelled) return;

      // Fetch all catalog for dropdown product swapping
      fetch('/api/products?limit=500&sortBy=newest', { cache: 'no-store' })
        .then(res => res.ok ? parseJsonOrNull<{ items?: Product[] }>(res) : null)
        .then(data => {
          if (!cancelled) {
            const items = Array.isArray(data?.items) && data.items.length > 0
              ? data.items
              : getCachedCatalogProducts();
            setAllCatalog(items);
          }
        })
        .catch(err => {
          if (cancelled) return;
          setAllCatalog(getCachedCatalogProducts());
          console.warn('Compare catalog fetch notice:', err?.message || err);
        });

      if (compareList.length === 0) {
        setProducts([]);
        return;
      }

      if (!silent) setLoading(true);
      Promise.all(
        compareList.map(id =>
          fetch(`/api/products/${encodeURIComponent(id)}`, { cache: 'no-store' })
            .then(res => (res.ok ? parseJsonOrNull<Product>(res) : null))
            .catch(() => null)
            .then(prod => prod || findFallbackProductById(id))
        )
      )
        .then(results => {
          if (!cancelled) {
            setProducts(results.filter((p): p is Product => p !== null));
            setLoading(false);
          }
        })
        .catch(err => {
          if (cancelled) return;
          console.warn('Compare products fetch notice:', err?.message || err);
          if (!cancelled) {
            setProducts(
              compareList
                .map(id => findFallbackProductById(id))
                .filter((p): p is Product => p !== null)
            );
            setLoading(false);
          }
        });
    };

    loadComparisonData(false);
    const handleRefresh = () => loadComparisonData(true);
    window.addEventListener('refresh-products', handleRefresh);

    return () => {
      cancelled = true;
      window.removeEventListener('refresh-products', handleRefresh);
    };
  }, [isCompareOpen, compareList]);

  if (!isCompareOpen) return null;

  // Extract all unique specification keys across all compared products
  const allSpecKeys: string[] = Array.from(
    new Set<string>(
      products.flatMap(p => Object.keys(p.specifications || {}))
    )
  );

  const handleSwapProduct = (index: number, newProductId: string) => {
    if (!newProductId) return;
    const nextList = [...compareList];
    if (index < nextList.length) {
      nextList[index] = newProductId;
    } else {
      nextList.push(newProductId);
    }
    // Update context compareList by replacing
    clearCompare();
    nextList.forEach(id => toggleCompare(id));
    setSearchPickerOpen(null);
    setPickerFilter('');
  };

  const handleAddToCart = (product: Product) => {
    const defaultVariants: Record<string, string> = {};
    if (product.variants && product.variants.length > 0) {
      product.variants.forEach(v => {
        if (v.options && v.options.length > 0) {
          defaultVariants[v.name] = v.options[0];
        }
      });
    }
    addToCart(product.id, defaultVariants, 1);
  };

  // Determine if a spec value differs across compared products
  const isSpecDifferent = (key: string) => {
    if (products.length < 2) return false;
    const firstVal = (products[0].specifications || {})[key] || '';
    return products.some(p => ((p.specifications || {})[key] || '') !== firstVal);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-6xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] my-auto">
        
        {/* Modal Header */}
        <div className="px-6 py-4 bg-neutral-900 text-white dark:bg-neutral-950 dark:border-b dark:border-neutral-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold tracking-tight text-white flex items-center gap-2">
                Side-by-Side Product Comparison
                <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono">
                  {products.length} {products.length === 1 ? 'Product' : 'Products'}
                </span>
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Compare features, technical specifications, pricing, and ratings
              </p>
            </div>
          </div>

          {/* Action Tools */}
          <div className="flex items-center gap-2 sm:gap-3">
            {products.length >= 2 && (
              <button
                type="button"
                onClick={() => setHighlightDiffs(!highlightDiffs)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  highlightDiffs
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                }`}
                title="Highlight row differences in specifications"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Highlight Differences</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrint}
              className="p-2 rounded-lg bg-neutral-800 text-neutral-300 hover:text-white hover:bg-neutral-700 transition cursor-pointer"
              title="Print / Save Comparison"
            >
              <Printer className="w-4 h-4" />
            </button>

            {compareList.length > 0 && (
              <button
                type="button"
                onClick={clearCompare}
                className="p-2 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/30 transition cursor-pointer"
                title="Clear All Products"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsCompareOpen(false)}
              className="p-2 rounded-lg bg-neutral-800 text-neutral-400 hover:text-white hover:bg-neutral-700 transition cursor-pointer"
              id="btn-close-compare-modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6">
          {loading ? (
            <div className="py-20 text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-amber-500 animate-spin mx-auto" />
              <p className="text-xs text-neutral-500 font-medium">Loading specifications comparison matrix...</p>
            </div>
          ) : compareList.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <div className="p-4 rounded-full bg-amber-500/10 text-amber-500 w-16 h-16 mx-auto flex items-center justify-center">
                <ArrowLeftRight className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-neutral-900 dark:text-neutral-100">No products selected for comparison</h4>
                <p className="text-xs text-neutral-500 max-w-md mx-auto">
                  Select two or more products from the catalog or product pages to view their specifications side-by-side.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCompareOpen(false);
                  setView('products');
                }}
                className="px-5 py-2.5 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-semibold text-xs rounded-xl hover:bg-neutral-800 transition cursor-pointer"
              >
                Browse Catalog
              </button>
            </div>
          ) : (
            <>
              {/* Top Products Grid Headers */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[0, 1].map(index => {
                  const product = products[index];

                  if (!product) {
                    return (
                      <div
                        key={`empty-${index}`}
                        className="border-2 border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 flex flex-col items-center justify-center text-center space-y-3 bg-neutral-50/50 dark:bg-neutral-900/50 min-h-[280px]"
                      >
                        <div className="p-3 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-400">
                          <Plus className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                          <h5 className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">
                            Select Product {index + 1}
                          </h5>
                          <p className="text-xs text-neutral-400 max-w-xs">
                            Pick a product from the catalog to compare specifications side-by-side.
                          </p>
                        </div>

                        {/* Search Selector */}
                        <div className="w-full max-w-xs pt-2 relative">
                          <input
                            type="text"
                            placeholder="Search catalog product..."
                            value={searchPickerOpen === index ? pickerFilter : ''}
                            onFocus={() => setSearchPickerOpen(index)}
                            onChange={e => {
                              setSearchPickerOpen(index);
                              setPickerFilter(e.target.value);
                            }}
                            className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                          />
                          {searchPickerOpen === index && (
                            <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-xl max-h-48 overflow-y-auto z-20 divide-y divide-neutral-100 dark:divide-neutral-700/50">
                              {allCatalog
                                .filter(p => !compareList.includes(p.id))
                                .filter(p => p.name.toLowerCase().includes(pickerFilter.toLowerCase()) || p.brand.toLowerCase().includes(pickerFilter.toLowerCase()))
                                .map(p => (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => handleSwapProduct(index, p.id)}
                                    className="w-full p-2.5 text-left flex items-center gap-2.5 hover:bg-neutral-50 dark:hover:bg-neutral-700 transition"
                                  >
                                    <img
                                      src={resolveImageUrl(p.images?.[0], { kind: 'product', label: p.name, category: p.category })}
                                      alt={p.name}
                                      referrerPolicy="no-referrer"
                                      onError={(e) => {
                                        const fallback = getFallbackImage({ kind: 'product', label: p.name, category: p.category });
                                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                                      }}
                                      className="w-8 h-8 rounded object-cover"
                                    />
                                    <div className="truncate text-xs">
                                      <p className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">{p.name}</p>
                                      <p className="text-[10px] text-neutral-500">{p.brand} • {formatPrice(p.price)}</p>
                                    </div>
                                  </button>
                                ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }

                  const finalPrice = product.price * (1 - product.discount / 100);

                  return (
                    <div
                      key={product.id}
                      className="relative border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 bg-neutral-50 dark:bg-neutral-950 flex flex-col justify-between space-y-4"
                    >
                      {/* Product Header Controls */}
                      <div className="flex items-center justify-between gap-2">
                        {/* Swap Product Dropdown */}
                        <div className="relative flex-1">
                          <button
                            type="button"
                            onClick={() => setSearchPickerOpen(searchPickerOpen === index ? null : index)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-300 flex items-center justify-between hover:border-neutral-300 dark:hover:border-neutral-700 transition"
                          >
                            <span className="truncate">Swap Product</span>
                            <ChevronDown className="w-3.5 h-3.5 text-neutral-400 shrink-0 ml-1" />
                          </button>

                          {searchPickerOpen === index && (
                            <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-xl max-h-52 overflow-y-auto z-30 divide-y divide-neutral-100 dark:divide-neutral-700/50 p-1">
                              <input
                                type="text"
                                placeholder="Filter products..."
                                value={pickerFilter}
                                onChange={e => setPickerFilter(e.target.value)}
                                className="w-full p-2 text-xs rounded-lg bg-neutral-100 dark:bg-neutral-900 border-none focus:ring-0 mb-1"
                                autoFocus
                              />
                              {allCatalog
                                .filter(p => p.id !== product.id)
                                .filter(p => p.name.toLowerCase().includes(pickerFilter.toLowerCase()) || p.brand.toLowerCase().includes(pickerFilter.toLowerCase()))
                                .map(p => (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => handleSwapProduct(index, p.id)}
                                    className="w-full p-2 text-left flex items-center gap-2 hover:bg-neutral-100 dark:hover:bg-neutral-700 rounded-lg transition"
                                  >
                                    <img
                                      src={resolveImageUrl(p.images?.[0], { kind: 'product', label: p.name, category: p.category })}
                                      alt={p.name}
                                      referrerPolicy="no-referrer"
                                      onError={(e) => {
                                        const fallback = getFallbackImage({ kind: 'product', label: p.name, category: p.category });
                                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                                      }}
                                      className="w-7 h-7 rounded object-cover"
                                    />
                                    <div className="truncate text-xs">
                                      <p className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">{p.name}</p>
                                      <p className="text-[10px] text-neutral-400">{formatPrice(p.price)}</p>
                                    </div>
                                  </button>
                                ))}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleCompare(product.id)}
                          className="p-1.5 rounded-lg bg-neutral-200 dark:bg-neutral-800 text-neutral-500 hover:text-red-500 hover:bg-red-500/10 transition cursor-pointer"
                          title="Remove from comparison"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Image & Title Card */}
                      <div className="flex gap-4 items-center">
                        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-2 shrink-0 flex items-center justify-center overflow-hidden">
                          <img
                            src={resolveImageUrl(product.images?.[0], { kind: 'product', label: product.name, category: product.category })}
                            alt={product.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const fallback = getFallbackImage({ kind: 'product', label: product.name, category: product.category });
                              if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                            }}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>

                        <div className="space-y-1.5 flex-1 min-w-0">
                          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                            {product.brand}
                          </span>
                          <h4
                            onClick={() => {
                              setIsCompareOpen(false);
                              setView('product-details', product.id);
                            }}
                            className="text-sm sm:text-base font-bold text-neutral-900 dark:text-neutral-100 line-clamp-2 hover:underline cursor-pointer"
                          >
                            {product.name}
                          </h4>

                          {/* Price & Rating */}
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <span className="text-base font-bold font-mono text-neutral-900 dark:text-white">
                              {formatPrice(finalPrice)}
                            </span>
                            {product.discount > 0 && (
                              <span className="text-xs text-neutral-400 line-through font-mono">
                                {formatPrice(product.price)}
                              </span>
                            )}
                            {product.discount > 0 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-500/10 text-red-500">
                                {product.discount}% OFF
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 text-xs">
                            <div className="flex text-yellow-400">
                              <Star className="w-3.5 h-3.5 fill-current" />
                            </div>
                            <span className="font-bold text-neutral-800 dark:text-neutral-200">{product.rating.toFixed(1)}</span>
                            <span className="text-neutral-400 text-[11px]">({product.reviewsCount} reviews)</span>
                          </div>
                        </div>
                      </div>

                      {/* Stock & Action */}
                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                        <span className={`text-xs font-semibold flex items-center gap-1 ${
                          product.stock > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'
                        }`}>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {product.stock > 0 ? `In Stock (${product.stock})` : 'Out of Stock'}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleAddToCart(product)}
                          disabled={product.stock === 0}
                          className="px-4 py-2 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-semibold text-xs rounded-xl hover:bg-neutral-800 transition flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          Add to Cart
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Specification Comparison Table */}
              <div className="border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden bg-white dark:bg-neutral-900">
                <div className="px-5 py-3.5 bg-neutral-100 dark:bg-neutral-800/80 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200 flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-amber-500" />
                    Technical Specifications Breakdown
                  </h4>
                  {highlightDiffs && (
                    <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-amber-500 inline-block animate-pulse" />
                      Highlighted rows indicate differing specifications
                    </span>
                  )}
                </div>

                <div className="divide-y divide-neutral-100 dark:divide-neutral-800 text-xs">
                  {/* Category Row */}
                  <div className="grid grid-cols-3 p-3.5 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition">
                    <span className="font-bold text-neutral-500 dark:text-neutral-400">Category</span>
                    <span className="font-medium text-neutral-900 dark:text-neutral-100">{products[0]?.category || 'N/A'}</span>
                    <span className="font-medium text-neutral-900 dark:text-neutral-100">{products[1]?.category || 'N/A'}</span>
                  </div>

                  {/* Brand Row */}
                  <div className="grid grid-cols-3 p-3.5 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition">
                    <span className="font-bold text-neutral-500 dark:text-neutral-400">Brand</span>
                    <span className="font-medium text-neutral-900 dark:text-neutral-100">{products[0]?.brand || 'N/A'}</span>
                    <span className="font-medium text-neutral-900 dark:text-neutral-100">{products[1]?.brand || 'N/A'}</span>
                  </div>

                  {/* SKU Row */}
                  <div className="grid grid-cols-3 p-3.5 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition font-mono text-[11px]">
                    <span className="font-bold text-neutral-500 dark:text-neutral-400 font-sans text-xs">SKU</span>
                    <span className="text-neutral-700 dark:text-neutral-300">{products[0]?.sku || 'N/A'}</span>
                    <span className="text-neutral-700 dark:text-neutral-300">{products[1]?.sku || 'N/A'}</span>
                  </div>

                  {/* All Custom Specifications Rows */}
                  {allSpecKeys.map(specKey => {
                    const diff = isSpecDifferent(specKey);
                    const highlightClass = highlightDiffs && diff
                      ? 'bg-amber-500/10 dark:bg-amber-500/10 border-l-4 border-amber-500 font-semibold'
                      : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/50';

                    return (
                      <div key={specKey} className={`grid grid-cols-3 p-3.5 transition ${highlightClass}`}>
                        <span className="font-bold text-neutral-600 dark:text-neutral-400 flex items-center gap-1.5">
                          {specKey}
                          {highlightDiffs && diff && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-normal">
                              Differs
                            </span>
                          )}
                        </span>
                        <span className="text-neutral-900 dark:text-neutral-100">
                          {products[0]?.specifications?.[specKey] || '—'}
                        </span>
                        <span className="text-neutral-900 dark:text-neutral-100">
                          {products[1]?.specifications?.[specKey] || '—'}
                        </span>
                      </div>
                    );
                  })}

                  {/* Shipping Weight & Dimensions */}
                  <div className="grid grid-cols-3 p-3.5 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition">
                    <span className="font-bold text-neutral-500 dark:text-neutral-400">Shipping Weight</span>
                    <span className="text-neutral-800 dark:text-neutral-200">
                      {products[0]?.shippingInfo?.weight ? `${products[0].shippingInfo.weight} kg` : 'N/A'}
                    </span>
                    <span className="text-neutral-800 dark:text-neutral-200">
                      {products[1]?.shippingInfo?.weight ? `${products[1].shippingInfo.weight} kg` : 'N/A'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 p-3.5 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition">
                    <span className="font-bold text-neutral-500 dark:text-neutral-400">Return Policy</span>
                    <span className="text-neutral-800 dark:text-neutral-200">
                      {products[0]?.shippingInfo?.returnPolicy || 'Standard 30 Days'}
                    </span>
                    <span className="text-neutral-800 dark:text-neutral-200">
                      {products[1]?.shippingInfo?.returnPolicy || 'Standard 30 Days'}
                    </span>
                  </div>

                  {/* Tags */}
                  <div className="grid grid-cols-3 p-3.5 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition">
                    <span className="font-bold text-neutral-500 dark:text-neutral-400">Tags & Keywords</span>
                    <div className="flex flex-wrap gap-1">
                      {products[0]?.tags?.map(t => (
                        <span key={t} className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-[10px] text-neutral-600 dark:text-neutral-400">
                          {t}
                        </span>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {products[1]?.tags?.map(t => (
                        <span key={t} className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-[10px] text-neutral-600 dark:text-neutral-400">
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

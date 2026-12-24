/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Product, Coupon } from '../types';
import { X, Trash2, ArrowRight, Tag, Heart, ShoppingBag, Percent, RefreshCw, Sparkles, ShoppingCart, Check } from 'lucide-react';
import { parseJsonOrNull, parseJsonOrThrow, parseJsonSafe } from '../utils/safeJson';
import { getFallbackImage, resolveImageUrl } from '../utils/imageFallback';
import { findFallbackProductById } from '../data/fallbackCatalog';

interface CartWishlistPanelProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'cart' | 'wishlist';
}

export const CartWishlistPanel: React.FC<CartWishlistPanelProps> = ({ isOpen, onClose, initialTab = 'cart' }) => {
  const {
    cart,
    savedForLater,
    wishlist,
    currentView,
    setView,
    updateCartQuantity,
    removeFromCart,
    saveForLaterItem,
    moveToCartFromLater,
    toggleWishlist,
    addToCart,
    formatPrice,
    t
  } = useApp();

  const [activeTab, setActiveTab] = useState<'cart' | 'wishlist'>(initialTab);
  const [products, setProducts] = useState<Record<string, Product>>({});
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponSuccess, setCouponSuccess] = useState<string | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [addedToCartMap, setAddedToCartMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  // Load product catalog metadata for cart, saved, and wishlist items
  useEffect(() => {
    const ids = Array.from(new Set([
      ...cart.map(i => i.productId),
      ...savedForLater.map(i => i.productId),
      ...wishlist
    ]));

    if (ids.length === 0) return;
    let cancelled = false;

    const fetchMetadata = () => {
      if (cancelled) return;
      Promise.all(
        ids.map(id =>
          fetch(`/api/products/${encodeURIComponent(id)}`, { cache: 'no-store' })
            .then(res => res.ok ? parseJsonOrNull<Product>(res) : null)
            .catch(() => null)
            .then(prod => prod || findFallbackProductById(id))
        )
      )
        .then((prods: (Product | null)[]) => {
          if (cancelled) return;
          const prodMap: Record<string, Product> = {};
          prods.forEach(p => {
            if (p && p.id) prodMap[p.id] = p;
          });
          setProducts(prev => ({ ...prev, ...prodMap }));
        })
        .catch(e => {
          if (cancelled) return;
          console.warn('Error loading panel product metadata:', e);
        });
    };

    fetchMetadata();
    window.addEventListener('refresh-products', fetchMetadata);

    return () => {
      cancelled = true;
      window.removeEventListener('refresh-products', fetchMetadata);
    };
  }, [cart, savedForLater, wishlist, isOpen]);

  if (!isOpen) return null;

  // Recalculate financial breakdown
  const subtotal = cart.reduce((sum, item) => {
    const prod = products[item.productId];
    if (!prod) return sum;
    const finalPrice = item.customPrice !== undefined ? item.customPrice : (prod.price * (1 - prod.discount / 100));
    return sum + (finalPrice * item.quantity);
  }, 0);

  // Calculate discounts
  let discountAmount = 0;
  if (appliedCoupon) {
    if (appliedCoupon.type === 'percentage') {
      discountAmount = (subtotal * appliedCoupon.value) / 100;
    } else if (appliedCoupon.type === 'flat') {
      discountAmount = Math.min(subtotal, appliedCoupon.value);
    }
  }

  const taxAmount = (subtotal - discountAmount) * 0.085; // 8.5% est state sales tax
  const shippingCost = subtotal > 50 || (appliedCoupon && appliedCoupon.type === 'free_shipping') ? 0 : 5.99;
  const finalTotal = subtotal - discountAmount + taxAmount + shippingCost;

  const handleValidateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode) return;

    setValidatingCoupon(true);
    setCouponError(null);
    setCouponSuccess(null);

    try {
      const res = await fetch(`/api/coupons/validate?code=${couponCode}&subtotal=${subtotal}`);
      if (!res.ok) {
        const data = await parseJsonSafe<any>(res, {});
        throw new Error(data.message || 'Coupon code invalid');
      }

      const { coupon } = await parseJsonOrThrow<any>(res, 'Coupon validation failed');
      setAppliedCoupon(coupon);
      setCouponSuccess(`Promo code "${coupon.code}" successfully applied!`);
    } catch (err: any) {
      setCouponError(err.message || 'Code validation failed');
      setAppliedCoupon(null);
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleCheckoutRedirect = () => {
    onClose();
    // Cache coupon details inside localStorage for checkout use
    if (appliedCoupon) {
      localStorage.setItem('eco_applied_coupon', JSON.stringify(appliedCoupon));
    } else {
      localStorage.removeItem('eco_applied_coupon');
    }
    setView('checkout');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/50 backdrop-blur-xs flex justify-end">
      {/* Slide-out cart container */}
      <div className="w-full max-w-md bg-white dark:bg-neutral-900 shadow-2xl h-full flex flex-col justify-between border-l border-neutral-100 dark:border-neutral-800 transition-all">
        
        {/* Header section with Tab selector */}
        <div className="p-6 border-b border-neutral-100 dark:border-neutral-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {activeTab === 'cart' ? (
                <ShoppingBag className="h-5 w-5 text-neutral-800 dark:text-neutral-100" />
              ) : (
                <Heart className="h-5 w-5 text-rose-500 fill-rose-500/20" />
              )}
              <h2 className="text-lg font-bold text-neutral-900 dark:text-white font-sans">
                {activeTab === 'cart' ? t('cart.title') : 'Saved Wishlist'}
              </h2>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-400 hover:text-neutral-700"
              id="btn-cart-close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Tab Navigation Pill */}
          <div className="grid grid-cols-2 p-1 bg-neutral-100 dark:bg-neutral-800/80 rounded-xl text-xs font-bold">
            <button
              onClick={() => setActiveTab('cart')}
              className={`py-2 rounded-lg flex items-center justify-center gap-2 transition ${
                activeTab === 'cart'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Cart ({cart.reduce((s, i) => s + i.quantity, 0)})</span>
            </button>
            <button
              onClick={() => setActiveTab('wishlist')}
              className={`py-2 rounded-lg flex items-center justify-center gap-2 transition ${
                activeTab === 'wishlist'
                  ? 'bg-white dark:bg-neutral-900 text-rose-500 dark:text-rose-400 shadow-xs'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-rose-500'
              }`}
            >
              <Heart className="h-3.5 w-3.5" />
              <span>Wishlist ({wishlist.length})</span>
            </button>
          </div>
        </div>

        {/* Scrollable list items container */}
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          
          {activeTab === 'cart' ? (
            /* Active Cart Listing */
            <div className="space-y-4">
              {cart.length === 0 ? (
                <div className="text-center py-12 px-4 space-y-5">
                  <div className="relative w-16 h-16 mx-auto flex items-center justify-center rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-400">
                    <ShoppingBag className="h-8 w-8" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-neutral-900 dark:text-white">Your Shopping Cart is Empty</h4>
                    <p className="text-xs text-neutral-400">{t('cart.empty')}</p>
                  </div>
                  <button
                    onClick={() => {
                      onClose();
                      setView('products');
                    }}
                    className="w-full py-2.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-neutral-950 font-bold text-xs uppercase font-mono tracking-wider rounded-xl transition inline-flex items-center justify-center gap-2 cursor-pointer shadow-md hover:scale-[1.01] active:scale-95"
                    id="btn-explore-products-cart-empty"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    <span>Explore Products</span>
                  </button>
                </div>
              ) : (
                cart.map((item, idx) => {
                  const prod = products[item.productId];
                  if (!prod) {
                    return (
                      <div key={idx} className="h-16 rounded-xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
                    );
                  }
                  const discountedPrice = item.customPrice !== undefined ? item.customPrice : (prod.price * (1 - prod.discount / 100));
                  return (
                    <div
                      key={`${item.productId}-${JSON.stringify(item.variant)}`}
                      className="flex gap-4 p-3 rounded-xl hover:bg-neutral-50 dark:hover:bg-neutral-800/40 border border-transparent hover:border-neutral-100 dark:hover:border-neutral-800/60 transition duration-300"
                    >
                      <img
                        src={resolveImageUrl(prod.images?.[0], { kind: 'product', label: prod.name, category: prod.category })}
                        alt={prod.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const fallback = getFallbackImage({ kind: 'product', label: prod.name, category: prod.category });
                          if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                        }}
                        className="h-16 w-16 rounded-lg object-cover bg-neutral-100 shrink-0"
                      />
                      
                      <div className="flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex justify-between items-start gap-1">
                            <div>
                              <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-100 line-clamp-1">{prod.name}</h4>
                              {item.customPrice !== undefined && (
                                <div className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500 text-[8px] font-mono font-bold uppercase tracking-wider">
                                  🤝 Live Bargain Price
                                </div>
                              )}
                            </div>
                            <span className="text-xs font-mono font-bold text-neutral-900 dark:text-neutral-100 shrink-0">
                              {formatPrice(discountedPrice * item.quantity)}
                            </span>
                          </div>
                          
                          {/* Variants */}
                          {Object.entries(item.variant).map(([k, v]) => (
                            <span key={k} className="inline-block text-[10px] text-neutral-400 bg-neutral-100 dark:bg-neutral-800 px-1.5 py-0.5 rounded-sm font-semibold uppercase mt-0.5 mr-1 font-mono">
                              {k}: {v}
                            </span>
                          ))}
                        </div>

                        <div className="flex items-center justify-between mt-2">
                          {/* Quantity controls */}
                          <div className="flex items-center border border-neutral-200 dark:border-neutral-700 rounded-md overflow-hidden">
                            <button
                              onClick={() => updateCartQuantity(item.productId, item.variant, item.quantity - 1)}
                              className="px-2 py-0.5 text-xs font-bold bg-neutral-50 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100"
                            >
                              -
                            </button>
                            <span className="px-2 text-xs font-mono font-bold text-neutral-800 dark:text-neutral-200">{item.quantity}</span>
                            <button
                              onClick={() => updateCartQuantity(item.productId, item.variant, item.quantity + 1)}
                              className="px-2 py-0.5 text-xs font-bold bg-neutral-50 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100"
                            >
                              +
                            </button>
                          </div>

                          {/* Actions */}
                          <div className="flex gap-3 text-[11px] font-semibold">
                            <button
                              onClick={() => saveForLaterItem(item.productId, item.variant)}
                              className="text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 transition underline cursor-pointer"
                            >
                              {t('cart.save_later')}
                            </button>
                            <button
                              onClick={() => removeFromCart(item.productId, item.variant)}
                              className="text-red-400 hover:text-red-600 transition"
                              title="Remove item"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            /* Active Wishlist Panel View */
            <div className="space-y-4">
              {wishlist.length === 0 ? (
                <div className="text-center py-12 px-4 space-y-6">
                  <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
                    <div className="absolute inset-0 bg-gradient-to-tr from-rose-500/20 via-pink-500/10 to-indigo-500/20 rounded-full blur-md animate-pulse" />
                    <div className="relative w-16 h-16 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-center justify-center text-rose-500 dark:text-rose-400 shadow-sm">
                      <Heart className="h-8 w-8 text-rose-500 dark:text-rose-400 fill-rose-500/20" />
                    </div>
                  </div>

                  <div className="space-y-2 max-w-xs mx-auto">
                    <h3 className="text-lg font-bold font-sans text-neutral-900 dark:text-white tracking-tight">
                      Your Wishlist is Empty
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                      Explore our product catalog and tap the heart icon on items you love to save them for later, track price drops, and move them to cart anytime.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-100 dark:border-neutral-800 text-left space-y-2 text-[11px]">
                    <div className="flex items-center gap-2 text-neutral-800 dark:text-neutral-200 font-bold">
                      <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                      <span>Wishlist Features</span>
                    </div>
                    <ul className="space-y-1.5 text-neutral-500 dark:text-neutral-400 text-[10px]">
                      <li className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                        1-Click transfer saved items into your cart
                      </li>
                      <li className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                        Monitor price drops and special promotions
                      </li>
                      <li className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                        Synchronized across your buyer account
                      </li>
                    </ul>
                  </div>

                  <button
                    onClick={() => {
                      onClose();
                      setView('products');
                    }}
                    className="w-full py-3 bg-neutral-950 hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-neutral-950 font-bold text-xs uppercase font-mono tracking-wider rounded-xl transition duration-300 flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-black/10 hover:scale-[1.01] active:scale-95"
                    id="btn-explore-products-wishlist-panel"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    <span>Explore Products</span>
                  </button>
                </div>
              ) : (
                wishlist.map((id) => {
                  const prod = products[id];
                  if (!prod) {
                    return (
                      <div key={id} className="h-20 rounded-xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
                    );
                  }
                  const isAdded = addedToCartMap[id];
                  return (
                    <div
                      key={id}
                      className="flex gap-4 p-3 rounded-xl hover:bg-neutral-50 dark:hover:bg-neutral-800/40 border border-neutral-100 dark:border-neutral-800 transition duration-300"
                    >
                      <img
                        src={resolveImageUrl(prod.images?.[0], { kind: 'product', label: prod.name, category: prod.category })}
                        alt={prod.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const fallback = getFallbackImage({ kind: 'product', label: prod.name, category: prod.category });
                          if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                        }}
                        className="h-16 w-16 rounded-lg object-cover bg-neutral-100 shrink-0"
                      />
                      <div className="flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex justify-between items-start gap-1">
                            <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-100 line-clamp-1">{prod.name}</h4>
                            <button
                              onClick={() => toggleWishlist(id, prod)}
                              className="text-neutral-400 hover:text-red-500 transition p-1"
                              title="Remove from Wishlist"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <span className="text-xs font-mono font-bold text-neutral-900 dark:text-neutral-100 block mt-0.5">
                            {formatPrice(prod.price * (1 - prod.discount / 100))}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 mt-2">
                          <button
                            onClick={() => {
                              addToCart(prod.id, {}, 1, undefined, prod);
                              setAddedToCartMap(prev => ({ ...prev, [id]: true }));
                              setTimeout(() => {
                                setAddedToCartMap(prev => ({ ...prev, [id]: false }));
                              }, 1800);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono flex items-center gap-1.5 transition cursor-pointer ${
                              isAdded
                                ? 'bg-emerald-600 text-white'
                                : 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 hover:bg-neutral-800'
                            }`}
                          >
                            {isAdded ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                <span>Added to Cart</span>
                              </>
                            ) : (
                              <>
                                <ShoppingCart className="h-3.5 w-3.5" />
                                <span>Add to Cart</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Section: Save For Later */}
          {savedForLater.length > 0 && (
            <div className="border-t border-neutral-100 dark:border-neutral-800 pt-6 space-y-4">
              <h3 className="text-xs font-black tracking-widest text-neutral-400 uppercase font-mono">
                Saved For Later ({savedForLater.length})
              </h3>
              
              <div className="space-y-3">
                {savedForLater.map((item) => {
                  const prod = products[item.productId];
                  if (!prod) return null;
                  return (
                    <div
                      key={`${item.productId}-${JSON.stringify(item.variant)}`}
                      className="flex gap-3 p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-100 dark:border-neutral-800/80"
                    >
                      <img
                        src={resolveImageUrl(prod.images?.[0], { kind: 'product', label: prod.name, category: prod.category })}
                        alt={prod.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const fallback = getFallbackImage({ kind: 'product', label: prod.name, category: prod.category });
                          if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                        }}
                        className="h-12 w-12 rounded object-cover"
                      />
                      <div className="flex-1 flex flex-col justify-between">
                        <div>
                          <h4 className="text-[11px] font-bold text-neutral-800 dark:text-neutral-200 line-clamp-1">{prod.name}</h4>
                          <span className="text-[11px] font-mono text-neutral-500">{formatPrice(prod.price * (1 - prod.discount / 100))}</span>
                        </div>
                        <button
                          onClick={() => moveToCartFromLater(item.productId, item.variant)}
                          className="text-[10px] font-bold text-neutral-900 dark:text-white underline text-left mt-1.5 flex items-center gap-1 cursor-pointer"
                        >
                          {t('cart.move_cart')}
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Pricing & Checkout Summary panel */}
        {cart.length > 0 && activeTab === 'cart' && (
          <div className="p-6 border-t border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/30 space-y-4">
            
            {/* Promo Codes form */}
            <form onSubmit={handleValidateCoupon} className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder={t('cart.coupon')}
                  disabled={validatingCoupon}
                  className="w-full pl-3 pr-8 py-1.5 text-xs bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                />
                <Tag className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
              </div>
              <button
                type="submit"
                disabled={validatingCoupon}
                className="px-3 py-1.5 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-bold text-xs rounded-lg flex items-center gap-1 cursor-pointer"
              >
                {validatingCoupon ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : t('cart.coupon_btn')}
              </button>
            </form>

            {couponError && <p className="text-[10px] text-red-500 font-semibold">{couponError}</p>}
            {couponSuccess && <p className="text-[10px] text-green-600 font-semibold flex items-center gap-1"><Percent className="h-3 w-3 text-green-500" /> {couponSuccess}</p>}

            {/* Price breakdown */}
            <div className="space-y-1.5 text-xs text-neutral-500 dark:text-neutral-400 border-b border-neutral-200/50 dark:border-neutral-800/80 pb-3">
              <div className="flex justify-between">
                <span>{t('cart.subtotal')}</span>
                <span className="font-mono font-medium text-neutral-900 dark:text-neutral-200">{formatPrice(subtotal)}</span>
              </div>
              
              {discountAmount > 0 && (
                <div className="flex justify-between text-red-500 font-semibold">
                  <span>{t('cart.discount')}</span>
                  <span className="font-mono">- {formatPrice(discountAmount)}</span>
                </div>
              )}

              <div className="flex justify-between">
                <span>{t('cart.shipping')}</span>
                <span className="font-mono font-medium text-neutral-900 dark:text-neutral-200">{shippingCost === 0 ? 'FREE' : formatPrice(shippingCost)}</span>
              </div>

              <div className="flex justify-between">
                <span>{t('cart.tax')}</span>
                <span className="font-mono font-medium text-neutral-900 dark:text-neutral-200">{formatPrice(taxAmount)}</span>
              </div>
            </div>

            <div className="flex justify-between items-baseline py-1">
              <span className="text-sm font-extrabold text-neutral-900 dark:text-white">{t('cart.total')}</span>
              <span className="text-lg font-black font-mono text-neutral-900 dark:text-white">
                {formatPrice(finalTotal)}
              </span>
            </div>

            {/* Action Checkout */}
            <button
              onClick={handleCheckoutRedirect}
              className="w-full py-3 bg-neutral-950 hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-neutral-950 font-bold text-sm rounded-xl transition duration-300 flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-black/10"
              id="btn-checkout"
            >
              <span>{t('cart.checkout_btn')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

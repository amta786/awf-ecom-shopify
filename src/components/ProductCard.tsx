/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import { Heart, ShoppingBag, Star, Percent, ArrowLeftRight } from 'lucide-react';

import { getFallbackImage, resolveImageUrl } from '../utils/imageFallback';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { wishlist, toggleWishlist, addToCart, formatPrice, setView, compareList, toggleCompare } = useApp();

  const fallbackImg = getFallbackImage({ kind: 'product', label: product.name, category: product.category });
  const initialImg = resolveImageUrl(product.images?.[0], { kind: 'product', label: product.name, category: product.category });
  const [imgSrc, setImgSrc] = useState<string>(initialImg);

  useEffect(() => {
    setImgSrc(resolveImageUrl(product.images?.[0], { kind: 'product', label: product.name, category: product.category }));
  }, [product.images, product.name, product.category]);

  const isStarred = wishlist.includes(product.id);
  const isCompared = compareList.includes(product.id);
  const finalPrice = product.price * (1 - product.discount / 100);
  const createdMs = product.createdAt ? new Date(product.createdAt).getTime() : 0;
  const isNewProduct = Number.isFinite(createdMs) && createdMs > 0 && (Date.now() - createdMs) < 7 * 24 * 60 * 60 * 1000;

  const handleAddToCartClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    // Default selecting first options for each variant
    const defaultVariants: Record<string, string> = {};
    if (product.variants && product.variants.length > 0) {
      product.variants.forEach(v => {
        if (v.options && v.options.length > 0) {
          defaultVariants[v.name] = v.options[0];
        }
      });
    }
    addToCart(product.id, defaultVariants, 1, undefined, product);
  };

  const handleWishlistClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleWishlist(product.id, product);
  };

  const handleCompareClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleCompare(product.id);
  };

  return (
    <div
      onClick={() => setView('product-details', product.id)}
      className="group relative flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1 cursor-pointer"
      id={`prod-card-${product.id}`}
    >
      {/* Visual Image container */}
      <div className="relative aspect-square w-full overflow-hidden bg-neutral-100 dark:bg-neutral-800">
        <img
          src={imgSrc}
          alt={product.name}
          referrerPolicy="no-referrer"
          onError={() => {
            if (imgSrc !== fallbackImg) {
              setImgSrc(fallbackImg);
            }
          }}
          className="h-full w-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
        />

        {/* Promo Discount & New Arrival Tags */}
        <div className="absolute top-3 left-3 flex flex-col items-start gap-1">
          {isNewProduct && (
            <div className="bg-emerald-600 text-white text-[10px] font-black px-2 py-0.5 rounded-md shadow-sm tracking-wider uppercase font-mono">
              NEW
            </div>
          )}
          {product.discount > 0 && (
            <div className="bg-red-500 text-white text-[10px] font-black px-2 py-1 rounded-md flex items-center gap-0.5 shadow-sm">
              <Percent className="h-2.5 w-2.5" />
              <span>{product.discount}% OFF</span>
            </div>
          )}
        </div>

        {/* Action Badges on Top Right */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          {/* Compare Button */}
          <button
            onClick={handleCompareClick}
            className={`p-2 rounded-full border shadow-xs transition-all duration-300 cursor-pointer ${
              isCompared
                ? 'bg-amber-500 text-slate-950 border-amber-400 scale-110 font-bold'
                : 'bg-white/80 dark:bg-neutral-900/80 text-neutral-500 hover:text-neutral-950 dark:hover:text-white border-white/40 dark:border-neutral-800'
            }`}
            title={isCompared ? 'Remove from Compare' : 'Add to Compare'}
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>

          {/* Wishlist Button */}
          <button
            onClick={handleWishlistClick}
            className={`p-2 rounded-full border shadow-xs transition-all duration-300 cursor-pointer ${
              isStarred
                ? 'bg-red-50 dark:bg-red-950/20 text-red-500 border-red-200 dark:border-red-900/50 scale-110'
                : 'bg-white/80 dark:bg-neutral-900/80 text-neutral-500 hover:text-neutral-950 dark:hover:text-white border-white/40 dark:border-neutral-800'
            }`}
            title="Add to Wishlist"
          >
            <Heart className={`h-4 w-4 ${isStarred ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Info details */}
      <div className="flex-1 p-4 flex flex-col justify-between">
        <div>
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-400">
            {product.brand}
          </span>
          <h4 className="text-sm font-semibold tracking-tight text-neutral-900 dark:text-neutral-100 mt-1 line-clamp-1 group-hover:text-neutral-700 dark:group-hover:text-neutral-300">
            {product.name}
          </h4>

          {/* Rating */}
          <div className="flex items-center gap-1 mt-1.5">
            <div className="flex text-yellow-400">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  className={`h-3 w-3 ${i < Math.floor(product.rating) ? 'fill-current' : ''}`}
                />
              ))}
            </div>
            <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 font-sans">
              {product.rating.toFixed(1)} ({product.reviewsCount})
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          {/* Prices */}
          <div className="flex flex-col">
            {product.discount > 0 && (
              <span className="text-[11px] text-neutral-400 line-through font-mono">
                {formatPrice(product.price)}
              </span>
            )}
            <span className="text-sm font-bold font-mono text-neutral-900 dark:text-neutral-100">
              {formatPrice(finalPrice)}
            </span>
          </div>

          {/* Quick Add To Cart */}
          <button
            onClick={handleAddToCartClick}
            disabled={product.stock === 0}
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              product.stock === 0
                ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-400 cursor-not-allowed'
                : 'bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200'
            }`}
            title={product.stock === 0 ? 'Out of Stock' : 'Add to Cart'}
          >
            <ShoppingBag className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

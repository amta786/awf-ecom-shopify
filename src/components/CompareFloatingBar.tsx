/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import { ArrowLeftRight, X, Sparkles, Trash2, ChevronUp } from 'lucide-react';
import { parseJsonOrNull } from '../utils/safeJson';
import { getFallbackImage, resolveImageUrl } from '../utils/imageFallback';
import { findFallbackProductById } from '../data/fallbackCatalog';

export const CompareFloatingBar: React.FC = () => {
  const {
    compareList,
    toggleCompare,
    clearCompare,
    isCompareOpen,
    openCompareModal
  } = useApp();

  const [comparedProducts, setComparedProducts] = useState<Product[]>([]);

  useEffect(() => {
    if (compareList.length === 0) {
      setComparedProducts([]);
      return;
    }

    let cancelled = false;
    Promise.all(
      compareList.map(id =>
        fetch(`/api/products/${encodeURIComponent(id)}`, { cache: 'no-store' })
          .then(res => (res.ok ? parseJsonOrNull<Product>(res) : null))
          .catch(() => null)
          .then(prod => prod || findFallbackProductById(id))
      )
    ).then(results => {
      if (!cancelled) {
        setComparedProducts(results.filter((p): p is Product => p !== null));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [compareList]);

  if (compareList.length === 0 || isCompareOpen) return null;

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-11/12 max-w-2xl bg-neutral-900/90 dark:bg-neutral-950/95 text-white backdrop-blur-lg border border-neutral-700/60 dark:border-neutral-800 rounded-2xl shadow-2xl p-3 sm:p-4 transition-all animate-in slide-in-from-bottom-5">
      <div className="flex items-center justify-between gap-3 sm:gap-4">
        
        {/* Left Info & Product Thumbnails */}
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 shrink-0 hidden sm:flex">
            <ArrowLeftRight className="w-4 h-4" />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto py-0.5 no-scrollbar">
            {comparedProducts.map(product => (
              <div
                key={product.id}
                className="relative group shrink-0 w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-white/10 border border-white/20 p-1 flex items-center justify-center overflow-hidden"
              >
                <img
                  src={resolveImageUrl(product.images?.[0], { kind: 'product', label: product.name, category: product.category })}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const fallback = getFallbackImage({ kind: 'product', label: product.name, category: product.category });
                    if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                  }}
                  className="max-w-full max-h-full object-contain"
                />
                <button
                  type="button"
                  onClick={() => toggleCompare(product.id)}
                  className="absolute inset-0 bg-neutral-950/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  title="Remove from comparison"
                >
                  <X className="w-3.5 h-3.5 text-red-400" />
                </button>
              </div>
            ))}

            {compareList.length < 2 && (
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl border border-dashed border-neutral-600 text-neutral-400 flex items-center justify-center text-[10px] text-center font-medium shrink-0 px-1">
                + Add second
              </div>
            )}
          </div>
        </div>

        {/* Right CTA Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openCompareModal()}
            className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-neutral-950 font-bold text-xs rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Compare {compareList.length} {compareList.length === 1 ? 'Product' : 'Products'}
          </button>

          <button
            type="button"
            onClick={clearCompare}
            className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white transition cursor-pointer"
            title="Clear all selected"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

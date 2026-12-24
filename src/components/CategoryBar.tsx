/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Category } from '../types';
import { parseJsonOrNull } from '../utils/safeJson';
import { BUNDLED_IMAGES, getFallbackImage, resolveImageUrl } from '../utils/imageFallback';

const FALLBACK_CATEGORIES: Category[] = [
  { id: 'cat_electronics', name: 'Electronics', slug: 'electronics', image: BUNDLED_IMAGES.mechKeyboard, description: '' },
  { id: 'cat_fashion', name: 'Fashion & Apparel', slug: 'fashion', image: BUNDLED_IMAGES.leatherWallet, description: '' },
  { id: 'cat_home', name: 'Home & Living', slug: 'home-living', image: BUNDLED_IMAGES.ceramicMug, description: '' },
  { id: 'cat_beauty', name: 'Beauty & Wellness', slug: 'beauty', image: BUNDLED_IMAGES.faceSerum, description: '' }
];

export const CategoryBar: React.FC = () => {
  const { selectedCategory, setSelectedCategory, setView } = useApp();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const loadCategoriesWithRetry = async (attempts = 3, delayMs = 500) => {
      for (let i = 0; i < attempts; i++) {
        if (cancelled) return;
        try {
          const res = await fetch('/api/categories');
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await parseJsonOrNull<Category[]>(res);
          if (!data) throw new Error('Transient non-JSON category response');
          if (!cancelled) {
            setCategories(Array.isArray(data) && data.length > 0 ? data : FALLBACK_CATEGORIES);
            setLoading(false);
          }
          return;
        } catch (err: any) {
          if (cancelled) return;
          if (i === attempts - 1) {
            console.warn('Could not load categories from API after retries, using default catalog departments:', err);
            if (!cancelled) {
              setCategories(FALLBACK_CATEGORIES);
              setLoading(false);
            }
          } else {
            await new Promise((r) => setTimeout(r, delayMs * (i + 1)));
          }
        }
      }
    };

    loadCategoriesWithRetry();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCategoryClick = (catName: string) => {
    if (selectedCategory === catName) {
      setSelectedCategory(null);
    } else {
      setSelectedCategory(catName);
    }
    setView('products');
  };

  return (
    <div className="w-full mb-4" id="section-category-bar">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-semibold tracking-wider text-neutral-400 uppercase font-mono">
          Explore Curated Departments
        </h3>
        {selectedCategory && (
          <button
            onClick={() => setSelectedCategory(null)}
            className="text-xs font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 underline cursor-pointer"
          >
            Clear Filter
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 rounded-2xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
          ))
        ) : (
          categories.map((cat) => {
            const isSelected = selectedCategory === cat.name;
            return (
              <button
                key={cat.id}
                onClick={() => handleCategoryClick(cat.name)}
                className={`relative h-20 overflow-hidden rounded-2xl text-left border transition-all duration-300 group cursor-pointer ${
                  isSelected
                    ? 'border-neutral-950 ring-2 ring-neutral-950 dark:border-white dark:ring-white scale-98'
                    : 'border-neutral-200/50 hover:border-neutral-400 dark:border-neutral-800 dark:hover:border-neutral-600'
                }`}
              >
                {/* Background image */}
                <img
                  src={resolveImageUrl(cat.image, { kind: 'category', category: cat.name, label: cat.name })}
                  alt={cat.name}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const fallback = getFallbackImage({ kind: 'category', category: cat.name, label: cat.name });
                    if (e.currentTarget.src !== fallback) {
                      e.currentTarget.src = fallback;
                    }
                  }}
                  className="absolute inset-0 w-full h-full object-cover opacity-75 group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-black/45 dark:bg-black/55 group-hover:bg-black/35 transition-all" />
                
                {/* Title */}
                <div className="absolute bottom-3 left-3 right-3 text-white">
                  <h4 className="text-xs font-bold tracking-wide uppercase font-sans">
                    {cat.name}
                  </h4>
                  <p className="text-[10px] text-neutral-300 line-clamp-1 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity hidden md:block">
                    Explore items
                  </p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

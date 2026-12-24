/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { ArrowRight, Sparkles, ChevronLeft, ChevronRight } from 'lucide-react';
import { BUNDLED_IMAGES, getFallbackImage } from '../utils/imageFallback';

export const HeroBanner: React.FC = () => {
  const { t, setView } = useApp();
  const [activeSlide, setActiveSlide] = useState(0);

  const slides = [
    {
      badge: 'Summer Restock Event',
      title: 'Artisanal Gear, Uncompromising Quality',
      subtitle: 'Elevate your workspace acoustics, visual comfort, and daily home wellness with certified designs.',
      image: BUNDLED_IMAGES.heroAudio,
      tag: 'prod_anc_headphones'
    },
    {
      badge: 'Exclusive Launch',
      title: 'AWFType Pro Tenkeyless Keyboard',
      subtitle: 'Engineered with double-shot PBT keycaps and hot-swappable linear switches for standard coding performance.',
      image: BUNDLED_IMAGES.mechKeyboard,
      tag: 'prod_mech_keyboard'
    }
  ];

  const handleNext = () => {
    setActiveSlide((prev) => (prev + 1) % slides.length);
  };

  const handlePrev = () => {
    setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const currentSlide = slides[activeSlide];

  return (
    <div className="relative w-full h-[240px] sm:h-[260px] overflow-hidden bg-neutral-900 rounded-3xl group mb-4">
      {/* Background Image with Overlay */}
      <div className="absolute inset-0 transition-all duration-700 ease-in-out transform">
        <img
          src={currentSlide.image}
          alt={currentSlide.title}
          referrerPolicy="no-referrer"
          onError={(e) => {
            const fallback = getFallbackImage({ kind: 'hero' });
            if (e.currentTarget.src !== fallback) {
              e.currentTarget.src = fallback;
            }
          }}
          className="w-full h-full object-cover opacity-45 scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent" />
      </div>

      {/* Content */}
      <div className="absolute inset-0 flex flex-col justify-center px-6 sm:px-12 md:px-16 max-w-2xl text-left select-none">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-[11px] font-semibold text-neutral-200 uppercase tracking-widest w-fit mb-2.5">
          <Sparkles className="h-3 w-3 text-yellow-300" />
          {currentSlide.badge}
        </div>
        
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold font-sans text-white tracking-tight leading-tight">
          {currentSlide.title}
        </h1>
        
        <p className="text-neutral-300 text-xs sm:text-sm mt-2 leading-relaxed line-clamp-2">
          {currentSlide.subtitle}
        </p>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            onClick={() => {
              const el = document.getElementById('catalog-section');
              if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              } else {
                setView('products');
              }
            }}
            className="px-5 py-2.5 bg-white hover:bg-neutral-100 text-neutral-950 font-semibold text-xs sm:text-sm rounded-full transition-all flex items-center gap-2 cursor-pointer shadow-lg shadow-black/20 transform hover:-translate-y-0.5"
          >
            {t('home.hero.cta')}
            <ArrowRight className="h-4 w-4 text-neutral-900" />
          </button>
          
          <button
            onClick={() => setView('products')}
            className="px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-medium text-xs sm:text-sm rounded-full transition-all border border-white/20 cursor-pointer"
          >
            Browse All Products
          </button>
        </div>
      </div>

      {/* Arrow Navigators */}
      <button
        onClick={handlePrev}
        className="absolute left-4 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/40 hover:bg-black/60 text-white border border-white/10 opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      
      <button
        onClick={handleNext}
        className="absolute right-4 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/40 hover:bg-black/60 text-white border border-white/10 opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      {/* Slide Indicators */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-2">
        {slides.map((_, idx) => (
          <button
            key={idx}
            onClick={() => setActiveSlide(idx)}
            className={`h-2 rounded-full transition-all duration-300 ${activeSlide === idx ? 'w-6 bg-white' : 'w-2 bg-white/40'}`}
          />
        ))}
      </div>
    </div>
  );
};

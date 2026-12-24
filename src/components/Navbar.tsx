/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useApp, Currency, Language } from '../context/AppContext';
import { Search, ShoppingCart, Heart, LogIn, LogOut, Sun, Moon, Globe, Grid, Award, User, ShoppingBag, Package, Sparkles, ArrowLeftRight, Film } from 'lucide-react';
import { getFallbackImage, resolveImageUrl } from '../utils/imageFallback';

interface NavbarProps {
  onOpenAuth: () => void;
  onOpenCart: (tab?: 'cart' | 'wishlist') => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenAuth, onOpenCart }) => {
  const {
    user,
    logout,
    cart,
    wishlist,
    currency,
    setCurrency,
    language,
    setLanguage,
    theme,
    setTheme,
    currentView,
    setView,
    searchQuery,
    setSearchQuery,
    setSelectedCategory,
    t,
    compareList,
    openCompareModal
  } = useApp();

  const [profileOpen, setProfileOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchQuery);

  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(localSearch);
    setView('products');
  };

  const handleLogoClick = () => {
    setLocalSearch('');
    setSearchQuery('');
    setSelectedCategory(null);
    window.dispatchEvent(new Event('reset-catalog-filters'));
    window.dispatchEvent(new Event('refresh-products'));
    setView('home');
  };

  const handleOpenCatalog = () => {
    setLocalSearch('');
    setSearchQuery('');
    setSelectedCategory(null);
    window.dispatchEvent(new Event('reset-catalog-filters'));
    window.dispatchEvent(new Event('refresh-products'));
    setView('products');
  };

  return (
    <nav className="sticky top-0 z-40 w-full bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border-b border-neutral-200/60 dark:border-neutral-800/60 transition-colors duration-300">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          
          {/* Logo Brand */}
          <div className="flex items-center gap-2 cursor-pointer" onClick={handleLogoClick} id="brand-logo">
            <div className="relative flex items-center justify-center h-9 w-9 rounded-xl bg-gradient-to-tr from-neutral-900 via-neutral-800 to-neutral-700 dark:from-white dark:via-neutral-100 dark:to-neutral-200 text-white dark:text-neutral-950 font-sans font-black text-base shadow-sm hover:scale-105 transition-transform duration-300">
              <span className="relative z-10 font-mono tracking-wider">A</span>
              <div className="absolute -bottom-1 -right-1 h-4 w-4 bg-gradient-to-tr from-rose-500 via-amber-500 to-indigo-600 rounded-full flex items-center justify-center border border-white dark:border-neutral-900">
                <ShoppingBag className="h-2.5 w-2.5 text-white" />
              </div>
            </div>
            <div className="flex flex-col items-start leading-none pl-1">
              <span className="font-sans font-black tracking-wider text-sm uppercase text-neutral-900 dark:text-white">
                AWF
              </span>
              <span className="font-mono font-bold tracking-widest text-[9px] uppercase text-neutral-400 dark:text-neutral-500">
                Store
              </span>
            </div>
          </div>

          {/* Search Box */}
          <form onSubmit={handleSearchSubmit} className="flex-1 max-w-md mx-4 hidden md:block">
            <div className="relative">
              <input
                type="text"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder={t('nav.search')}
                className="w-full pl-10 pr-4 py-1.5 text-sm rounded-full bg-neutral-100 dark:bg-neutral-800 border border-transparent focus:outline-hidden focus:border-neutral-300 dark:focus:border-neutral-700 focus:bg-white dark:focus:bg-neutral-900 text-neutral-900 dark:text-neutral-100 transition-all font-sans"
              />
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400 pointer-events-none" />
              {localSearch && (
                <button
                  type="button"
                  onClick={() => { setLocalSearch(''); setSearchQuery(''); }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-neutral-400 hover:text-neutral-600"
                >
                  Clear
                </button>
              )}
            </div>
          </form>

          {/* Quick Menu Controls */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleOpenCatalog}
              className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                currentView === 'home' || currentView === 'products'
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-900 dark:text-white'
              }`}
              id="btn-nav-catalog"
              title="Browse Full Product Catalog"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Catalog</span>
            </button>
            
            {/* Currency Dropdown */}
            <div className="relative group">
              <button className="p-2 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-colors flex items-center gap-1 text-xs font-mono font-medium">
                {currency}
              </button>
              <div className="absolute right-0 mt-1 w-24 hidden group-hover:block bg-white dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 rounded-lg shadow-lg py-1">
                {(['USD', 'EUR', 'INR'] as Currency[]).map((cur) => (
                  <button
                    key={cur}
                    onClick={() => setCurrency(cur)}
                    className={`w-full px-3 py-1 text-left text-xs font-mono font-medium hover:bg-neutral-50 dark:hover:bg-neutral-700 transition ${
                      currency === cur ? 'text-neutral-900 dark:text-white font-bold bg-neutral-50 dark:bg-neutral-700' : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>

            {/* Language Dropdown & Toggle */}
            <div className="relative group">
              <button
                type="button"
                onClick={() => {
                  const langs: Language[] = ['en', 'es', 'hi', 'ar'];
                  const currentIndex = langs.indexOf(language);
                  const nextLang = langs[(currentIndex + 1) % langs.length];
                  setLanguage(nextLang);
                }}
                className="p-1.5 px-2.5 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-all flex items-center gap-1.5 text-xs font-medium cursor-pointer border border-transparent hover:border-neutral-200 dark:hover:border-neutral-700"
                id="btn-language-toggle"
                title={`Active Language: ${language.toUpperCase()} (Click to switch)`}
              >
                <Globe className="h-4 w-4 text-amber-500" />
                <span className="uppercase font-bold font-mono text-[11px] text-neutral-800 dark:text-neutral-200">{language}</span>
              </button>

              <div className="absolute right-0 mt-1 w-36 hidden group-hover:block bg-white dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 rounded-xl shadow-xl py-1.5 z-50">
                <div className="px-3 py-1 border-b border-neutral-100 dark:border-neutral-700/60 mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Language</span>
                </div>
                {[
                  { code: 'en' as Language, name: 'English', flag: '🇺🇸' },
                  { code: 'es' as Language, name: 'Español', flag: '🇪🇸' },
                  { code: 'hi' as Language, name: 'हिंदी', flag: '🇮🇳' },
                  { code: 'ar' as Language, name: 'العربية', flag: '🇦🇪' }
                ].map((lang) => (
                  <button
                    key={lang.code}
                    onClick={() => setLanguage(lang.code)}
                    className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-700/60 transition cursor-pointer ${
                      language === lang.code
                        ? 'text-amber-600 dark:text-amber-400 font-bold bg-amber-50/60 dark:bg-amber-950/20'
                        : 'text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-xs">{lang.flag}</span>
                      <span>{lang.name}</span>
                    </span>
                    <span className="text-[10px] font-mono text-neutral-400 uppercase">{lang.code}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Theme Toggle */}
            <button
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              className="p-2 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-colors"
              id="btn-theme-toggle"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            {/* OmniRouter Video Studio Button */}
            <button
              onClick={() => {
                const eventDetail = {
                  prompt: 'Cinematic commercial of sleek artisan tech gear with ambient neon lighting and studio reflections',
                  aspectRatio: '16:9'
                };
                window.dispatchEvent(new CustomEvent('open-omni-video', { detail: eventDetail }));
                window.dispatchEvent(new CustomEvent('open-veo-video', { detail: eventDetail }));
              }}
              className="px-2.5 py-1 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-all relative flex items-center gap-1.5 text-xs font-mono font-bold cursor-pointer border border-neutral-200 dark:border-neutral-700 hover:border-rose-500 shadow-xs"
              title="OmniRouter AI Video Studio (Multi-Model & Alternate Engine)"
              id="btn-nav-omni-video"
            >
              <Film className="h-3.5 w-3.5 text-rose-500" />
              <span className="hidden sm:inline text-[11px] font-sans font-bold bg-gradient-to-r from-amber-500 via-rose-500 to-indigo-500 bg-clip-text text-transparent">Omni Video</span>
            </button>

            {/* AI Copilot & Innovation Hub */}
            <button
              onClick={() => setView('copilot')}
              className={`p-2 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-colors relative flex items-center justify-center cursor-pointer ${
                currentView === 'copilot' ? 'text-amber-500 bg-amber-500/10' : 'text-neutral-600 dark:text-neutral-300'
              }`}
              title="AI Copilot & Innovation Hub"
              id="btn-copilot-toggle"
            >
              <Sparkles className="h-4 w-4 animate-pulse" />
            </button>

            {/* Product Comparison Button */}
            <button
              onClick={() => openCompareModal()}
              className="p-2 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-colors relative cursor-pointer"
              title="Compare Specifications"
              id="btn-compare-modal"
            >
              <ArrowLeftRight className="h-4 w-4" />
              {compareList.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-amber-500 text-slate-950 font-sans font-bold text-[9px] h-4 w-4 rounded-full flex items-center justify-center border border-white dark:border-neutral-900">
                  {compareList.length}
                </span>
              )}
            </button>

            {/* Wishlist Button */}
            <button
              onClick={() => onOpenCart('wishlist')}
              className="p-2 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-colors relative cursor-pointer"
              title={t('nav.wishlist')}
              id="btn-wishlist-toggle"
            >
              <Heart className="h-4 w-4" />
              {wishlist.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-sans font-bold text-[9px] h-4 w-4 rounded-full flex items-center justify-center border border-white dark:border-neutral-900">
                  {wishlist.length}
                </span>
              )}
            </button>

            {/* Cart Button */}
            <button
              onClick={onOpenCart}
              className="p-2 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-colors relative"
              id="btn-cart-toggle"
              title={t('nav.cart')}
            >
              <ShoppingCart className="h-4 w-4" />
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-sans font-bold text-[9px] h-4 w-4 rounded-full flex items-center justify-center border border-white dark:border-neutral-900">
                  {cartCount}
                </span>
              )}
            </button>

            <span className="h-4 w-px bg-neutral-200 dark:bg-neutral-800" />

            {/* User Login/Dropdown */}
            {user === null ? (
              <button
                onClick={onOpenAuth}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-neutral-100 dark:hover:bg-neutral-200 dark:text-neutral-950 text-xs font-medium tracking-wide transition-all cursor-pointer"
                id="btn-login"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('nav.login')}</span>
              </button>
            ) : (
              <div className="relative">
                <button
                  onClick={() => setProfileOpen(!profileOpen)}
                  className="flex items-center gap-1.5 p-1 rounded-full border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800/40 hover:bg-neutral-100 transition"
                  id="btn-user-profile"
                >
                  <img
                    src={resolveImageUrl(user.avatar, { kind: 'avatar', label: user.name })}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const fallback = getFallbackImage({ kind: 'avatar', label: user.name });
                      if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                    }}
                    className="h-7 w-7 rounded-full object-cover"
                  />
                  <span className="hidden md:inline-block text-xs font-semibold px-1 text-neutral-700 dark:text-neutral-300 max-w-[80px] truncate">
                    {user.name.split(' ')[0]}
                  </span>
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 rounded-xl shadow-xl py-1 z-50">
                    <div className="px-4 py-2 border-b border-neutral-100 dark:border-neutral-700">
                      <p className="text-xs font-bold text-neutral-900 dark:text-neutral-100">{user.name}</p>
                      <p className="text-[10px] text-neutral-400 capitalize">{user.role} role</p>
                    </div>

                    <button
                      onClick={() => { handleOpenCatalog(); setProfileOpen(false); }}
                      className="w-full px-4 py-2 text-left text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-700 flex items-center gap-2"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      Browse Catalog
                    </button>

                    <button
                      onClick={() => { setView('orders'); setProfileOpen(false); }}
                      className="w-full px-4 py-2 text-left text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-700 flex items-center gap-2"
                    >
                      <Package className="h-3.5 w-3.5" />
                      {t('nav.orders')}
                    </button>

                    <button
                      onClick={() => {
                        setView('orders');
                        setProfileOpen(false);
                        setTimeout(() => window.dispatchEvent(new Event('open-subscriptions-tab')), 60);
                      }}
                      className="w-full px-4 py-2 text-left text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-700 flex items-center gap-2"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      My Subscriptions
                    </button>

                    {user.role === 'admin' && (
                      <button
                        onClick={() => { setView('admin'); setProfileOpen(false); }}
                        className="w-full px-4 py-2 text-left text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-700 flex items-center gap-2 font-semibold"
                      >
                        <Grid className="h-3.5 w-3.5 text-neutral-800 dark:text-neutral-100" />
                        {t('nav.admin')}
                      </button>
                    )}

                    {user.role === 'seller' && (
                      <button
                        onClick={() => { setView('seller'); setProfileOpen(false); }}
                        className="w-full px-4 py-2 text-left text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-700 flex items-center gap-2 font-semibold"
                      >
                        <Award className="h-3.5 w-3.5 text-neutral-800 dark:text-neutral-100" />
                        {t('nav.seller')}
                      </button>
                    )}

                    <div className="border-t border-neutral-100 dark:border-neutral-700 my-1" />
                    <button
                      onClick={() => { logout(); setProfileOpen(false); }}
                      className="w-full px-4 py-2 text-left text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      {t('nav.logout')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Mobile Search Input */}
        <div className="pb-3 block md:hidden">
          <form onSubmit={handleSearchSubmit} className="relative w-full">
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder={t('nav.search')}
              className="w-full pl-10 pr-4 py-1.5 text-xs rounded-full bg-neutral-100 dark:bg-neutral-800 border border-transparent focus:outline-hidden focus:border-neutral-300 dark:focus:border-neutral-700 focus:bg-white dark:focus:bg-neutral-900 text-neutral-900 dark:text-neutral-100 transition-all font-sans"
            />
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400 pointer-events-none" />
          </form>
        </div>
      </div>
    </nav>
  );
};

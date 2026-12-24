/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useRef } from 'react';
import { useApp, resolvePolicyViewFromLocation, VIEW_TO_PATH, PolicyView } from '../context/AppContext';
import { Product } from '../types';
import { parseJsonOrNull, parseJsonSafe } from '../utils/safeJson';
import { findFallbackProductById } from '../data/fallbackCatalog';

interface DynamicMetaTagManagerProps {
  products?: Product[];
}

const DEFAULT_TITLE = 'AWF Store - Modern E-Commerce & Live Shopping';
const DEFAULT_DESCRIPTION = 'Discover premium products, interactive 1-on-1 seller video consultations, and seamless shopping on AWF Store.';
const DEFAULT_IMAGE = '/images/hero-audio-banner.jpg';
const SITE_NAME = 'AWF Store';

/**
 * DynamicMetaTagManager
 * 
 * Synchronizes HTML document title, meta descriptions, OpenGraph tags,
 * Twitter cards, canonical link, and Schema.org JSON-LD structured data
 * dynamically based on the active product, category, search query, or app view.
 */
export const DynamicMetaTagManager: React.FC<DynamicMetaTagManagerProps> = ({ products = [] }) => {
  const {
    currentView,
    setView,
    selectedProductId,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery
  } = useApp();

  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [categoryDescription, setCategoryDescription] = useState<string>('');
  const isInitialMount = useRef(true);
  const hasHydratedInitialUrl = useRef(false);

  // 1. Initial URL param handling (e.g. ?product=... or ?category=... or ?q=... or policy path) strictly once on mount
  useEffect(() => {
    if (typeof window === 'undefined' || hasHydratedInitialUrl.current) return;
    hasHydratedInitialUrl.current = true;

    try {
      const policyView = resolvePolicyViewFromLocation(window.location.pathname, window.location.search);
      if (policyView) {
        setView(policyView);
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const urlProduct = params.get('product');
      const urlCategory = params.get('category');
      const urlQuery = params.get('q');

      if (urlProduct) {
        setView('product-details', urlProduct);
      } else if (urlCategory) {
        setSelectedCategory(urlCategory);
        setView('products');
      } else if (urlQuery) {
        setSearchQuery(urlQuery);
        setView('products');
      }
    } catch (e) {
      console.warn('Could not parse initial URL parameters:', e);
    }
  }, [setView, setSelectedCategory, setSearchQuery]);

  // 2. Browser Back / Forward navigation support (popstate)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = () => {
      const policyView = resolvePolicyViewFromLocation(window.location.pathname, window.location.search);
      if (policyView) {
        setSelectedCategory(null);
        setSearchQuery('');
        setView(policyView);
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const urlProduct = params.get('product');
      const urlCategory = params.get('category');
      const urlQuery = params.get('q');

      if (urlProduct) {
        setView('product-details', urlProduct);
      } else if (urlCategory) {
        setSelectedCategory(urlCategory);
        setView('products');
      } else {
        if (urlQuery) {
          setSearchQuery(urlQuery);
        } else {
          setSearchQuery('');
        }
        setSelectedCategory(null);
        setView('home');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [setView, setSelectedCategory, setSearchQuery]);

  // 3. Resolve active product details when in product-details view
  useEffect(() => {
    if (currentView !== 'product-details' || !selectedProductId) {
      setActiveProduct(prev => (prev === null ? prev : null));
      return;
    }

    // Try finding in loaded products catalog
    const found = products.find((p) => p.id === selectedProductId);
    if (found) {
      setActiveProduct(prev => (prev?.id === found.id && prev === found ? prev : found));
      return;
    }

    // Otherwise fetch product details directly from the API cleanly
    let cancelled = false;
    fetch(`/api/products/${encodeURIComponent(selectedProductId)}`, { cache: 'no-store' })
      .then((res) => (res.ok ? parseJsonOrNull<Product>(res) : null))
      .then((data: Product | null) => {
        if (!cancelled) {
          const resolved = data || findFallbackProductById(selectedProductId);
          if (resolved) setActiveProduct(resolved);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const fallbackProd = findFallbackProductById(selectedProductId);
        if (fallbackProd) setActiveProduct(fallbackProd);
        console.warn('DynamicMetaTagManager: could not load product for SEO metadata:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [currentView, selectedProductId, products]);

  // 4. Fetch category description if selectedCategory changes
  useEffect(() => {
    if (!selectedCategory) {
      setCategoryDescription('');
      return;
    }

    let cancelled = false;
    fetch('/api/categories')
      .then((res) => (res.ok ? parseJsonSafe<any[]>(res, []) : []))
      .then((categories: any[]) => {
        if (!cancelled && Array.isArray(categories)) {
          const match = categories.find(
            (c) => c.name.toLowerCase() === selectedCategory.toLowerCase() || c.slug === selectedCategory.toLowerCase()
          );
          if (match?.description) {
            setCategoryDescription(match.description);
          }
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [selectedCategory]);

  // 5. Dynamic Meta Tag & Title Updates
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let title = DEFAULT_TITLE;
    let description = DEFAULT_DESCRIPTION;
    let ogType = 'website';
    let ogImage = DEFAULT_IMAGE;
    let canonicalUrl = window.location.origin + window.location.pathname;

    if (currentView === 'product-details' && selectedProductId) {
      if (activeProduct) {
        const discountedPrice = activeProduct.price * (1 - (activeProduct.discount || 0) / 100);
        title = `${activeProduct.name} | ${SITE_NAME}`;
        
        // Clean description snippet between 120 and 160 characters
        const rawDesc = activeProduct.description ? activeProduct.description.replace(/\s+/g, ' ').trim() : '';
        const shortDesc = rawDesc.length > 90 ? `${rawDesc.slice(0, 87)}...` : rawDesc;
        description = `Buy ${activeProduct.name} at AWF Store for $${discountedPrice.toFixed(2)}. ${shortDesc} Fast dispatch & verified authentic.`;
        if (description.length > 160) {
          description = description.slice(0, 157) + '...';
        }

        ogType = 'product';
        if (activeProduct.images && activeProduct.images.length > 0) {
          ogImage = activeProduct.images[0];
        }
        canonicalUrl = `${window.location.origin}/?product=${encodeURIComponent(activeProduct.id)}`;
      } else {
        title = `Product Details | ${SITE_NAME}`;
        description = `View premium artisanal specifications, verified customer reviews, and live video consultation options on AWF Store.`;
        canonicalUrl = `${window.location.origin}/?product=${encodeURIComponent(selectedProductId)}`;
      }
    } else if (selectedCategory) {
      title = `${selectedCategory} Collection – Curated Gear | ${SITE_NAME}`;
      if (categoryDescription) {
        description = `Shop the ${selectedCategory} collection on AWF Store. ${categoryDescription} Enjoy safe checkout and prompt delivery.`;
      } else {
        description = `Explore our curated ${selectedCategory} collection on AWF Store. Discover top-rated artisanal goods, verified reviews, and prompt delivery.`;
      }
      if (description.length > 160) {
        description = description.slice(0, 157) + '...';
      }
      canonicalUrl = `${window.location.origin}/?category=${encodeURIComponent(selectedCategory)}`;
    } else if (searchQuery.trim()) {
      title = `"${searchQuery.trim()}" – Search Catalog | ${SITE_NAME}`;
      description = `Browse search results for "${searchQuery.trim()}" on AWF Store. Discover premium artisanal electronics, workspace gear, and prompt worldwide dispatch.`;
      canonicalUrl = `${window.location.origin}/?q=${encodeURIComponent(searchQuery.trim())}`;
    } else if (currentView === 'checkout') {
      title = `Secure Checkout – TLS Encrypted | ${SITE_NAME}`;
      description = `Complete your order safely with TLS encryption, PCI-DSS compliant checkout, and instant tracking on AWF Store.`;
    } else if (currentView === 'orders') {
      title = `My Orders & Shipment Tracking | ${SITE_NAME}`;
      description = `Track carrier packages in real-time, view order histories, download invoices, and manage deliveries on AWF Store.`;
    } else if (currentView === 'seller') {
      title = `Seller Studio – Live Streaming & Merchant Hub | ${SITE_NAME}`;
      description = `Host interactive 1-on-1 video consultations, launch live streaming storefronts, and manage your artisanal merchant catalog.`;
    } else if (currentView === 'admin') {
      title = `Admin Operations & Inventory Control | ${SITE_NAME}`;
      description = `Oversee multi-vendor inventory, track real-time platform revenue, manage coupons, and inspect Cloud SQL store storage.`;
    } else if (currentView === 'copilot') {
      title = `AI Innovation Hub & Live Copilot | ${SITE_NAME}`;
      description = `Experience NVIDIA Vultr inference, multi-model OmniRouter video generation, and autonomous price comparison on AWF Store.`;
    } else if (currentView === 'terms') {
      title = `Terms and Conditions | ${SITE_NAME}`;
      description = `Read the official Terms and Conditions governing purchases, user accounts, pricing, and marketplace use on AWF Store.`;
      canonicalUrl = `${window.location.origin}${VIEW_TO_PATH.terms}`;
    } else if (currentView === 'privacy') {
      title = `Privacy Policy | ${SITE_NAME}`;
      description = `Learn how AWF Store collects, secures, and processes personal, shipping, and encrypted payment data.`;
      canonicalUrl = `${window.location.origin}${VIEW_TO_PATH.privacy}`;
    } else if (currentView === 'shipping') {
      title = `Shipping Policy | ${SITE_NAME}`;
      description = `Review dispatch windows, USPS, UPS, FedEx & DHL carrier timelines, free delivery thresholds, and shipment tracking on AWF Store.`;
      canonicalUrl = `${window.location.origin}${VIEW_TO_PATH.shipping}`;
    } else if (currentView === 'contact') {
      title = `Contact Us | ${SITE_NAME}`;
      description = `Get in touch with AWF Store merchant support by email, phone, or direct support ticket for orders, billing, and shipping help.`;
      canonicalUrl = `${window.location.origin}${VIEW_TO_PATH.contact}`;
    } else if (currentView === 'refunds') {
      title = `Cancellation and Refunds | ${SITE_NAME}`;
      description = `Review order cancellation rules, 30-day return eligibility, and Stripe, Razorpay, and PayPal refund timelines on AWF Store.`;
      canonicalUrl = `${window.location.origin}${VIEW_TO_PATH.refunds}`;
    } else {
      // Default Homepage view
      title = DEFAULT_TITLE;
      description = DEFAULT_DESCRIPTION;
      canonicalUrl = window.location.origin;
    }

    // A. Update Document Title
    document.title = title;

    // Helper to safely set or create meta elements
    const setMeta = (attr: 'name' | 'property', key: string, val: string) => {
      let meta = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute(attr, key);
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', val);
    };

    // B. Standard Meta Description
    setMeta('name', 'description', description);

    // C. OpenGraph Meta Tags
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:type', ogType);
    setMeta('property', 'og:url', canonicalUrl);
    setMeta('property', 'og:image', ogImage);
    setMeta('property', 'og:site_name', SITE_NAME);

    // D. Twitter Card Meta Tags
    setMeta('property', 'twitter:title', title);
    setMeta('property', 'twitter:description', description);
    setMeta('property', 'twitter:url', canonicalUrl);
    setMeta('property', 'twitter:image', ogImage);
    setMeta('name', 'twitter:card', 'summary_large_image');

    // E. Canonical Link Tag
    let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    // F. Schema.org JSON-LD Structured Data
    let scriptTag = document.getElementById('dynamic-seo-ldjson') as HTMLScriptElement | null;
    if (!scriptTag) {
      scriptTag = document.createElement('script');
      scriptTag.id = 'dynamic-seo-ldjson';
      scriptTag.type = 'application/ld+json';
      document.head.appendChild(scriptTag);
    }

    let structuredData: any;

    if (currentView === 'product-details' && activeProduct) {
      const discountedPrice = activeProduct.price * (1 - (activeProduct.discount || 0) / 100);
      structuredData = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: activeProduct.name,
        description: activeProduct.description,
        image: activeProduct.images || [ogImage],
        sku: activeProduct.sku || activeProduct.id,
        brand: {
          '@type': 'Brand',
          name: activeProduct.brand || SITE_NAME
        },
        offers: {
          '@type': 'Offer',
          url: canonicalUrl,
          priceCurrency: 'USD',
          price: discountedPrice.toFixed(2),
          priceValidUntil: '2026-12-31',
          itemCondition: 'https://schema.org/NewCondition',
          availability: (activeProduct.stock ?? 1) > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          seller: {
            '@type': 'Organization',
            name: SITE_NAME
          }
        },
        ...(activeProduct.rating && activeProduct.reviewsCount ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: activeProduct.rating,
            reviewCount: activeProduct.reviewsCount
          }
        } : {})
      };
    } else if (selectedCategory) {
      structuredData = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: `${selectedCategory} Collection – ${SITE_NAME}`,
        description: description,
        url: canonicalUrl,
        isPartOf: {
          '@type': 'WebSite',
          name: SITE_NAME,
          url: window.location.origin
        }
      };
    } else if (currentView in VIEW_TO_PATH) {
      structuredData = {
        '@context': 'https://schema.org',
        '@type': currentView === 'contact' ? 'ContactPage' : 'WebPage',
        name: title,
        description,
        url: canonicalUrl,
        isPartOf: {
          '@type': 'WebSite',
          name: SITE_NAME,
          url: window.location.origin
        }
      };
    } else {
      structuredData = {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: SITE_NAME,
        url: window.location.origin,
        description: DEFAULT_DESCRIPTION,
        potentialAction: {
          '@type': 'SearchAction',
          target: `${window.location.origin}/?q={search_term_string}`,
          'query-input': 'required name=search_term_string'
        }
      };
    }

    scriptTag.textContent = JSON.stringify(structuredData, null, 2);

    // G. Sync URL Search Params without forcing reload (except during initial mount or active policy route)
    if (!isInitialMount.current) {
      if (currentView in VIEW_TO_PATH) {
        const policyPath = VIEW_TO_PATH[currentView as PolicyView];
        if (window.location.pathname !== policyPath || window.location.search) {
          window.history.replaceState({ view: currentView }, '', policyPath);
        }
      } else {
        let targetSearch = '';
        if (currentView === 'product-details' && selectedProductId) {
          targetSearch = `?product=${encodeURIComponent(selectedProductId)}`;
        } else if (selectedCategory) {
          targetSearch = `?category=${encodeURIComponent(selectedCategory)}`;
        } else if (searchQuery.trim()) {
          targetSearch = `?q=${encodeURIComponent(searchQuery.trim())}`;
        }

        const targetPath = resolvePolicyViewFromLocation(window.location.pathname) ? '/' : window.location.pathname;
        const currentFull = window.location.pathname + window.location.search;
        const desiredFull = targetPath + targetSearch;
        if (desiredFull !== currentFull) {
          window.history.replaceState({ view: currentView, productId: selectedProductId, category: selectedCategory }, '', desiredFull);
        }
      }
    } else {
      isInitialMount.current = false;
    }
  }, [
    currentView,
    selectedProductId,
    activeProduct,
    selectedCategory,
    categoryDescription,
    searchQuery
  ]);

  // Headless manager component renders no visible UI elements
  return null;
};

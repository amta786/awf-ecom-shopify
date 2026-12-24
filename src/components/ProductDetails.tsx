/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Product, Review } from '../types';
import { Star, ChevronLeft, Heart, ShoppingCart, Truck, ShieldAlert, BadgeCheck, ThumbsUp, MessageSquare, ArrowLeft, Play, Video, VideoOff, Cpu, Zap, Sparkles, CheckCircle2, PhoneCall, Radio, ArrowLeftRight, Bell, BellRing, TrendingDown, DollarSign, Mail, AlertCircle, Trash2, Sliders, X, Share2, Copy, Check, Link, ExternalLink, Film } from 'lucide-react';
import { PriceComparisonAgent } from './PriceComparisonAgent';
import { LiveKitVideoCallModal } from './LiveKitVideoCallModal';
import { CallRecordingsPanel, VideoCallRecording } from './CallRecordingsPanel';
import { parseJsonOrNull, parseJsonOrThrow, parseJsonSafe } from '../utils/safeJson';
import { normalizeSellerId } from '../utils/seller';
import { FALLBACK_PRODUCT_IMAGE, getFallbackImage, resolveImageUrl } from '../utils/imageFallback';
import { findFallbackProductById } from '../data/fallbackCatalog';

export const ProductDetails: React.FC = () => {
  const {
    selectedProductId,
    setView,
    user,
    addToCart,
    wishlist,
    toggleWishlist,
    formatPrice,
    t,
    compareList,
    toggleCompare,
    openCompareModal,
    showToast
  } = useApp();

  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [activeImage, setActiveImage] = useState('');
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [viewingVideo, setViewingVideo] = useState(false);
  const [isLiveVideoCallOpen, setIsLiveVideoCallOpen] = useState(false);
  const [currentCallSessionId, setCurrentCallSessionId] = useState<string | undefined>(undefined);
  const [currentCallRoomName, setCurrentCallRoomName] = useState<string | undefined>(undefined);

  // Seller presence real-time readiness
  const [isSellerReadyForCall, setIsSellerReadyForCall] = useState<boolean>(true);
  const [sellerPresenceNotice, setSellerPresenceNotice] = useState<string | null>(null);
  const [productRecordings, setProductRecordings] = useState<VideoCallRecording[]>([]);

  const productSellerId = normalizeSellerId(product?.sellerId || 'user_seller');
  const isProductOwner = Boolean(user?.id && normalizeSellerId(user.id) === productSellerId);
  const isNonBuyerRole = Boolean(user && (user.role === 'seller' || user.role === 'admin'));
  const customerActorId =
    user?.id || (typeof window !== 'undefined' ? localStorage.getItem('eco_guest_customer_id') || '' : '');

  useEffect(() => {
    if (!product?.id || !customerActorId || isNonBuyerRole) {
      setProductRecordings([]);
      return;
    }
    let cancelled = false;
    const loadRecordings = async () => {
      try {
        const res = await fetch(
          `/api/livekit/recordings?actorId=${encodeURIComponent(customerActorId)}&productId=${encodeURIComponent(product.id)}`
        );
        if (!cancelled && res.ok) {
          const data = await parseJsonOrNull<VideoCallRecording[]>(res);
          if (!cancelled && Array.isArray(data)) {
            setProductRecordings(data);
          }
        }
      } catch {}
    };
    loadRecordings();
    const onSaved = () => loadRecordings();
    window.addEventListener('call-recording-saved', onSaved);
    return () => {
      cancelled = true;
      window.removeEventListener('call-recording-saved', onSaved);
    };
  }, [product?.id, customerActorId, isNonBuyerRole, isLiveVideoCallOpen]);

  useEffect(() => {
    if (!product?.id) return;
    const sellerId = normalizeSellerId(product.sellerId || 'user_seller');
    let cancelled = false;

    const checkPresence = () => {
      if (cancelled) return;
      fetch(`/api/seller/presence?sellerId=${encodeURIComponent(sellerId)}`)
        .then(res => res.ok ? parseJsonSafe(res, { isReadyForCall: false }) : { isReadyForCall: false })
        .then(data => {
          if (!cancelled && typeof data.isReadyForCall === 'boolean') {
            setIsSellerReadyForCall(data.isReadyForCall);
          }
        })
        .catch(err => {
          if (cancelled) return;
          console.warn('Seller presence check skipped:', err?.message || err);
        });
    };

    checkPresence();
    const interval = setInterval(checkPresence, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [product?.id, product?.sellerId]);

  const handleInitiateVideoCall = async () => {
    if (!product) return;

    if (isProductOwner) {
      showToast({
        type: 'warning',
        title: 'Your Listed Product',
        message: 'You added this product. Only prospective buyers can initiate a 1-on-1 video call with you here.'
      });
      return;
    }

    if (isNonBuyerRole) {
      showToast({
        type: 'warning',
        title: 'Customer Account Required',
        message: 'Please sign in with a customer account (or browse as a buyer) to request a purchase video call with the product seller.'
      });
      return;
    }

    setSellerPresenceNotice(null);
    const room = `consultation_${product.id}_${Math.floor(1000 + Math.random() * 9000)}`;

    let customerId = user?.id;
    if (!customerId) {
      customerId = localStorage.getItem('eco_guest_customer_id') || undefined;
      if (!customerId) {
        customerId = `cust_${Math.random().toString(36).substring(2, 9)}`;
        localStorage.setItem('eco_guest_customer_id', customerId);
      }
    }

    try {
      const res = await fetch('/api/livekit/calls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomName: room,
          customerId: customerId,
          customerName: user?.name || 'Valued Customer',
          customerEmail: user?.email || '',
          productId: product.id,
          productName: product.name
        })
      });

      const data = await parseJsonOrNull<any>(res);
      if (!res.ok || !data?.id) {
        showToast({
          type: 'warning',
          title: 'Video Call Unavailable',
          message: data?.message || 'Unable to start a video call for this product right now.'
        });
        return;
      }

      setCurrentCallSessionId(data.id);
      setCurrentCallRoomName(data.roomName || room);
      setIsLiveVideoCallOpen(true);
    } catch (err) {
      console.warn('Call request initiation note:', err);
      showToast({
        type: 'warning',
        title: 'Connection Error',
        message: 'Could not reach the video call service. Please try again.'
      });
    }
  };

  const getEmbedUrl = (url: string) => {
    if (!url) return null;
    if (url.includes('youtube.com/watch')) {
      try {
        const urlObj = new URL(url);
        const v = urlObj.searchParams.get('v');
        if (v) return `https://www.youtube.com/embed/${v}`;
      } catch (e) {}
    }
    if (url.includes('youtu.be/')) {
      const parts = url.split('youtu.be/');
      if (parts[1]) {
        const id = parts[1].split('?')[0];
        return `https://www.youtube.com/embed/${id}`;
      }
    }
    if (url.includes('youtube.com/embed/')) {
      return url;
    }
    if (url.includes('vimeo.com/')) {
      const parts = url.split('vimeo.com/');
      if (parts[1]) {
        const id = parts[1].split('?')[0];
        return `https://player.vimeo.com/video/${id}`;
      }
    }
    return null;
  };

  // Review Form States
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState<string | null>(null);

  // Price Drop Alert States
  const [isPriceAlertOpen, setIsPriceAlertOpen] = useState(false);
  const [priceAlertEmail, setPriceAlertEmail] = useState('');
  const [priceAlertTarget, setPriceAlertTarget] = useState<number>(0);
  const [priceAlertSubmitting, setPriceAlertSubmitting] = useState(false);
  const [priceAlertSuccess, setPriceAlertSuccess] = useState<string | null>(null);
  const [priceAlertError, setPriceAlertError] = useState<string | null>(null);
  const [activePriceAlerts, setActivePriceAlerts] = useState<any[]>([]);

  // Social Share States & Handlers
  const [copiedShareUrl, setCopiedShareUrl] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  const shareUrl = typeof window !== 'undefined'
    ? `${window.location.origin}?product=${product?.id || ''}`
    : '';

  const shareTitle = product ? `Check out ${product.name} on our store!` : 'Awesome Product';

  const handleCopyShareUrl = () => {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl);
    setCopiedShareUrl(true);
    setTimeout(() => setCopiedShareUrl(false), 2500);
  };

  const handleNativeShare = async () => {
    if (navigator.share && product) {
      try {
        await navigator.share({
          title: product.name,
          text: `Check out ${product.name} - ${formatPrice(finalPrice)}`,
          url: shareUrl,
        });
      } catch (e) {
        // User cancelled
      }
    } else {
      handleCopyShareUrl();
    }
  };

  // NVIDIA Vultr AI Sentiment Summary States
  const [vultrSummary, setVultrSummary] = useState<any>(null);
  const [vultrSummaryLoading, setVultrSummaryLoading] = useState(false);

  useEffect(() => {
    if (!selectedProductId) return;
    let cancelled = false;
    setVultrSummaryLoading(true);

    const fetchSummaryWithRetry = async (attempts = 3, delayMs = 500) => {
      for (let i = 0; i < attempts; i++) {
        if (cancelled) return;
        try {
          const res = await fetch('/api/vultr-inference/review-summary', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ productId: selectedProductId })
          });
          if (res.ok) {
            const data = await parseJsonOrNull<any>(res);
            if (!cancelled && data) {
              setVultrSummary(data);
            }
          }
          if (!cancelled) {
            setVultrSummaryLoading(false);
          }
          return;
        } catch (err: any) {
          if (cancelled) return;
          if (i === attempts - 1) {
            console.warn('Vultr review summary unavailable after retries:', err?.message || err);
            if (!cancelled) {
              setVultrSummaryLoading(false);
            }
          } else {
            await new Promise((r) => setTimeout(r, delayMs * (i + 1)));
          }
        }
      }
    };

    fetchSummaryWithRetry();
    return () => {
      cancelled = true;
    };
  }, [selectedProductId]);

  useEffect(() => {
    if (!selectedProductId) return;
    let cancelled = false;
    setLoading(true);

    const hydrateProduct = (data: Product, silent: boolean) => {
      setProduct(data);
      if (!silent) {
        setActiveImage(data.images?.[0] || FALLBACK_PRODUCT_IMAGE);
        setViewingVideo(false);

        const initialVars: Record<string, string> = {};
        if (data.variants && data.variants.length > 0) {
          data.variants.forEach((v) => {
            if (v.options && v.options.length > 0) {
              initialVars[v.name] = v.options[0];
            }
          });
        }
        setSelectedVariants(initialVars);
      }
    };

    const fetchProductDetailsWithRetry = async (silent = false, attempts = 3, delayMs = 500) => {
      for (let i = 0; i < attempts; i++) {
        if (cancelled) return;
        try {
          const [prodRes, reviewsRes] = await Promise.all([
            fetch(`/api/products/${encodeURIComponent(selectedProductId)}`, { cache: 'no-store' }),
            fetch(`/api/reviews/${encodeURIComponent(selectedProductId)}`, { cache: 'no-store' }).catch(() => null)
          ]);

          if (!prodRes.ok) {
            throw new Error(`HTTP ${prodRes.status}`);
          }

          const data = await parseJsonOrNull<Product>(prodRes);
          if (!data || !data.id) {
            throw new Error('Transient non-JSON product response');
          }

          if (!cancelled) {
            hydrateProduct(data, silent);
          }

          if (reviewsRes && reviewsRes.ok) {
            const reviewData = await parseJsonSafe<Review[]>(reviewsRes, []);
            if (!cancelled) {
              setReviews(Array.isArray(reviewData) ? reviewData : []);
            }
          }

          if (!cancelled && !silent) {
            setLoading(false);
          }
          return;
        } catch (err: any) {
          if (cancelled) return;
          if (i === attempts - 1) {
            console.warn('Could not load product details after retries, checking fallback catalog:', err?.message || err);
            const fallbackProd = findFallbackProductById(selectedProductId);
            if (!cancelled) {
              if (fallbackProd) {
                hydrateProduct(fallbackProd, silent);
              }
              if (!silent) {
                setLoading(false);
              }
            }
          } else {
            await new Promise((r) => setTimeout(r, delayMs * (i + 1)));
          }
        }
      }
    };

    fetchProductDetailsWithRetry(false);
    const handleRefresh = () => fetchProductDetailsWithRetry(true);
    window.addEventListener('refresh-products', handleRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener('refresh-products', handleRefresh);
    };
  }, [selectedProductId]);

  // Price Drop Alert initializers and handlers
  useEffect(() => {
    if (user?.email && !priceAlertEmail) {
      setPriceAlertEmail(user.email);
    }
  }, [user, priceAlertEmail]);

  useEffect(() => {
    if (!product?.id) return;
    const curPrice = product.price * (1 - product.discount / 100);
    setPriceAlertTarget(Math.round(curPrice * 0.9 * 100) / 100);

    if (!priceAlertEmail) return;
    let cancelled = false;

    fetch(`/api/price-drop-alerts?productId=${encodeURIComponent(product.id)}&email=${encodeURIComponent(priceAlertEmail)}`)
      .then(res => res.ok ? parseJsonSafe(res, { items: [] }) : { items: [] })
      .then(data => {
        if (!cancelled) {
          setActivePriceAlerts(data.items || []);
        }
      })
      .catch(err => {
        if (cancelled) return;
        console.warn('Error fetching active price alerts:', err?.message || err);
      });

    return () => {
      cancelled = true;
    };
  }, [product?.id, product?.price, product?.discount, priceAlertEmail]);

  const handleCreatePriceAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;

    if (!priceAlertEmail || !priceAlertEmail.includes('@')) {
      setPriceAlertError('Please enter a valid email address.');
      return;
    }

    if (!priceAlertTarget || priceAlertTarget <= 0) {
      setPriceAlertError('Please set a valid price threshold greater than $0.');
      return;
    }

    setPriceAlertSubmitting(true);
    setPriceAlertError(null);

    const currentPrice = product.price * (1 - product.discount / 100);

    try {
      const res = await fetch('/api/price-drop-alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          email: priceAlertEmail,
          targetPrice: priceAlertTarget,
          currentPrice
        })
      });

      const data = await parseJsonSafe<any>(res, {});
      if (!res.ok) {
        throw new Error(data.message || 'Failed to register price drop alert.');
      }

      setPriceAlertSuccess(data.message || 'Price drop alert activated!');
      fetch(`/api/price-drop-alerts?productId=${product.id}&email=${encodeURIComponent(priceAlertEmail)}`)
        .then(r => r.ok ? parseJsonSafe(r, { items: [] }) : { items: [] })
        .then(d => setActivePriceAlerts(d.items || []))
        .catch(() => {});
    } catch (err: any) {
      setPriceAlertError(err.message || 'Something went wrong while setting price alert.');
    } finally {
      setPriceAlertSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center">
        <div className="h-12 w-12 border-4 border-neutral-900 border-t-transparent dark:border-white rounded-full animate-spin mx-auto mb-4" />
        <p className="text-sm text-neutral-500">Retrieving product craft sheets...</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="py-16 text-center">
        <p className="text-lg font-bold text-neutral-900 dark:text-white">Product not found.</p>
        <button onClick={() => setView('home')} className="mt-4 px-4 py-2 bg-neutral-900 text-white rounded-lg">
          Return to Catalog
        </button>
      </div>
    );
  }

  const isStarred = wishlist.includes(product.id);
  const finalPrice = product.price * (1 - product.discount / 100);

  const handleVariantChange = (variantName: string, option: string) => {
    setSelectedVariants((prev) => ({
      ...prev,
      [variantName]: option
    }));
  };

  const handleAddToCart = () => {
    addToCart(product.id, selectedVariants, quantity, undefined, product);
  };

  const handleLikeReview = async (reviewId: string) => {
    try {
      const res = await fetch(`/api/reviews/${reviewId}/like`, { method: 'POST' });
      if (res.ok) {
        const updatedReview = await parseJsonOrNull<Review>(res);
        if (updatedReview) {
          setReviews(reviews.map(r => r.id === reviewId ? updatedReview : r));
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast({ type: 'warning', title: 'Login Required', message: 'You must be logged in to post reviews.' });
      return;
    }

    setSubmittingReview(true);
    setReviewSuccess(null);

    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          userId: user.id,
          userName: user.name,
          rating: reviewRating,
          title: reviewTitle,
          comment: reviewComment
        })
      });

      if (!res.ok) throw new Error('Failed to post review');

      const data = await parseJsonOrThrow<Review>(res, 'Failed to post review');
      setReviews([data, ...reviews]);
      setReviewTitle('');
      setReviewComment('');
      setReviewSuccess('Thank you! Your verified-purchase review was recorded and integrated.');
      
      // Update local product reviews counts
      setProduct({
        ...product,
        reviewsCount: product.reviewsCount + 1,
        rating: parseFloat(((product.rating * product.reviewsCount + reviewRating) / (product.reviewsCount + 1)).toFixed(1))
      });
    } catch (err) {
      console.error(err);
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="py-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8" id={`product-details-${product.id}`}>
      
      {/* Back button */}
      <button
        onClick={() => setView('home')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 mb-6 cursor-pointer"
        id="btn-back-to-home"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Catalog
      </button>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
        {/* Left: Gallery Panel */}
        <div className="space-y-4">
          <div className="relative aspect-square overflow-hidden rounded-3xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-800">
            {viewingVideo && product.videoUrl ? (
              <div className="w-full h-full relative">
                {getEmbedUrl(product.videoUrl) ? (
                  <iframe
                    src={getEmbedUrl(product.videoUrl)}
                    title="Product video player"
                    className="w-full h-full border-0 rounded-3xl"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <video
                    src={product.videoUrl}
                    controls
                    autoPlay
                    className="w-full h-full object-cover rounded-3xl"
                  />
                )}
              </div>
            ) : (
              <img
                src={resolveImageUrl(activeImage, { kind: 'product', label: product.name, category: product.category })}
                alt={product.name}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const fallback = getFallbackImage({ kind: 'product', label: product.name, category: product.category });
                  if (activeImage !== fallback) {
                    setActiveImage(fallback);
                  } else if (e.currentTarget.src !== FALLBACK_PRODUCT_IMAGE) {
                    e.currentTarget.src = FALLBACK_PRODUCT_IMAGE;
                  }
                }}
                className="h-full w-full object-cover object-center transition-all duration-300"
              />
            )}
          </div>
          
          <div className="flex gap-3 overflow-x-auto pb-2">
            {product.images.map((img, idx) => {
              const resolvedThumb = resolveImageUrl(img, { kind: 'product', label: product.name, category: product.category });
              return (
              <button
                key={idx}
                onClick={() => {
                  setViewingVideo(false);
                  setActiveImage(resolvedThumb);
                }}
                className={`relative h-20 w-20 overflow-hidden rounded-xl bg-neutral-100 border transition-all cursor-pointer shrink-0 ${
                  !viewingVideo && resolveImageUrl(activeImage, { kind: 'product', label: product.name, category: product.category }) === resolvedThumb ? 'border-neutral-900 dark:border-white ring-1 ring-neutral-950' : 'border-neutral-200 hover:border-neutral-400 dark:border-neutral-700'
                }`}
              >
                <img
                  src={resolvedThumb}
                  alt={`Thumbnail ${idx}`}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const target = e.currentTarget;
                    const fallback = getFallbackImage({ kind: 'product', label: product.name, category: product.category });
                    if (target.src !== fallback) {
                      target.src = fallback;
                    }
                  }}
                  className="h-full w-full object-cover"
                />
              </button>
              );
            })}

            {/* Video Thumbnail Button */}
            {product.videoUrl && (
              <button
                onClick={() => setViewingVideo(true)}
                className={`relative h-20 w-20 overflow-hidden rounded-xl bg-neutral-950 dark:bg-neutral-900 border transition-all cursor-pointer shrink-0 flex flex-col items-center justify-center ${
                  viewingVideo ? 'border-red-500 ring-1 ring-red-500 bg-red-500/10' : 'border-neutral-200 hover:border-neutral-400 dark:border-neutral-700'
                }`}
              >
                <div className="absolute inset-0 bg-neutral-950/20 flex items-center justify-center">
                  <div className="h-8 w-8 rounded-full bg-red-600 flex items-center justify-center text-white shadow-md">
                    <Play className="h-4 w-4 fill-current ml-0.5" />
                  </div>
                </div>
                <span className="absolute bottom-1 text-[9px] font-black uppercase font-mono text-neutral-900 dark:text-neutral-100 bg-white/80 dark:bg-neutral-950/80 px-1 py-0.2 rounded-xs">
                  VIDEO
                </span>
              </button>
            )}

            {/* OmniRouter AI Video Generator Launch */}
            <button
              onClick={() => {
                const eventDetail = {
                  prompt: `Cinematic commercial showcase of ${product.name} by ${product.brand}. Luxurious lighting, slow smooth 360-degree camera motion, reflections, high-end 4k studio atmosphere.`,
                  aspectRatio: '16:9',
                  imageUrl: product.images?.[0] || product.image || ''
                };
                window.dispatchEvent(new CustomEvent('open-omni-video', { detail: eventDetail }));
                window.dispatchEvent(new CustomEvent('open-veo-video', { detail: eventDetail }));
              }}
              className="relative h-20 w-20 overflow-hidden rounded-xl bg-gradient-to-tr from-amber-500/10 via-rose-500/10 to-indigo-500/10 border border-rose-500/30 hover:border-rose-500 transition-all cursor-pointer shrink-0 flex flex-col items-center justify-center group"
              title="Generate cinematic AI product video with OmniRouter & Alternate Engine"
              id="btn-product-omni-generate"
            >
              <div className="h-8 w-8 rounded-full bg-gradient-to-tr from-amber-500 to-rose-500 flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform">
                <Film className="h-4 w-4" />
              </div>
              <span className="mt-1 text-[8px] font-black uppercase font-mono text-rose-600 dark:text-rose-400">
                + OMNI VIDEO
              </span>
            </button>
          </div>
        </div>

        {/* Right: Info Panel */}
        <div className="flex flex-col justify-between">
          <div className="space-y-4">
            <div>
              <span className="text-xs font-mono font-bold tracking-widest text-neutral-400 uppercase">
                {product.brand}
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold font-sans tracking-tight text-neutral-900 dark:text-neutral-100 mt-1">
                {product.name}
              </h2>
            </div>

            {/* Rating summary */}
            <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-4">
              <div className="flex text-yellow-400">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`h-4 w-4 ${i < Math.floor(product.rating) ? 'fill-current' : ''}`}
                  />
                ))}
              </div>
              <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                {product.rating.toFixed(1)} rating
              </span>
              <span className="text-neutral-300 dark:text-neutral-700">|</span>
              <span className="text-xs text-neutral-500 font-medium">
                {product.reviewsCount} Customer Reviews
              </span>
            </div>

            {/* Pricing Section */}
            <div className="py-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-3">
                <span className="text-2xl font-black font-mono text-neutral-900 dark:text-neutral-100">
                  {formatPrice(finalPrice)}
                </span>
                {product.discount > 0 && (
                  <>
                    <span className="text-sm font-semibold text-neutral-400 line-through font-mono">
                      {formatPrice(product.price)}
                    </span>
                    <span className="text-xs font-bold text-red-500 bg-red-50 dark:bg-red-950/20 px-2 py-0.5 rounded">
                      Save {product.discount}%
                    </span>
                  </>
                )}
              </div>

              {/* Price Drop Alert Trigger Button */}
              <button
                type="button"
                onClick={() => setIsPriceAlertOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold transition cursor-pointer shadow-xs"
                title="Notify me when price drops below a threshold"
                id="btn-price-drop-alert-badge"
              >
                <Bell className="w-3.5 h-3.5 text-amber-500 animate-bounce" />
                <span>Notify me on price drop</span>
              </button>
            </div>

            {/* Product description */}
            <p className="text-neutral-600 dark:text-neutral-400 text-sm leading-relaxed">
              {product.description}
            </p>

            {product.videoUrl && (
              <div className="pt-1">
                <button
                  onClick={() => setViewingVideo(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/20 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400 text-xs font-black transition cursor-pointer"
                >
                  <Video className="h-3.5 w-3.5" />
                  Watch Video Demonstration
                </button>
              </div>
            )}

            {/* Variants Selector */}
            {product.variants && product.variants.map((v) => (
              <div key={v.name} className="space-y-2 py-2">
                <span className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 uppercase tracking-wider font-mono">
                  {v.name}: {selectedVariants[v.name]}
                </span>
                <div className="flex flex-wrap gap-2">
                  {v.options.map((opt) => {
                    const isSelected = selectedVariants[v.name] === opt;
                    return (
                      <button
                        key={opt}
                        onClick={() => handleVariantChange(v.name, opt)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition cursor-pointer ${
                          isSelected
                            ? 'bg-neutral-900 border-neutral-900 text-white dark:bg-white dark:border-white dark:text-neutral-950 font-bold'
                            : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Actions & Inventory */}
            <div className="py-4 border-t border-neutral-100 dark:border-neutral-800 space-y-4">
              <div className="flex items-center gap-4">
                {/* Quantity selection */}
                <div className="flex items-center border border-neutral-200 dark:border-neutral-700 rounded-lg overflow-hidden">
                  <button
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    className="px-3 py-1.5 text-sm font-bold bg-neutral-50 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100"
                  >
                    -
                  </button>
                  <span className="px-4 text-xs font-mono font-bold text-neutral-800 dark:text-neutral-200">
                    {quantity}
                  </span>
                  <button
                    onClick={() => setQuantity(Math.min(product.stock, quantity + 1))}
                    className="px-3 py-1.5 text-sm font-bold bg-neutral-50 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100"
                  >
                    +
                  </button>
                </div>

                {/* Stock Tag */}
                <div className="text-xs">
                  {product.stock > 0 ? (
                    <span className="text-green-600 dark:text-green-400 font-semibold">
                      ● In Stock ({product.stock} units available)
                    </span>
                  ) : (
                    <span className="text-red-500 font-semibold">
                      ● Out of Stock
                    </span>
                  )}
                  <p className="text-[10px] text-neutral-400 uppercase tracking-wider font-mono mt-0.5">SKU: {product.sku}</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={handleAddToCart}
                  disabled={product.stock === 0}
                  className="flex-1 py-3 px-6 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-neutral-100 dark:hover:bg-neutral-200 dark:text-neutral-950 font-semibold text-sm rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-black/10 disabled:opacity-40"
                >
                  <ShoppingCart className="h-4 w-4" />
                  {t('product.add_to_cart')}
                </button>

                {isProductOwner ? (
                  <button
                    type="button"
                    onClick={handleInitiateVideoCall}
                    className="py-3 px-5 bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer border border-neutral-200 dark:border-neutral-700 shrink-0"
                    title="You added this product — buyers can video call you from this page"
                  >
                    <Video className="h-4 w-4 text-emerald-500" />
                    <span className="tracking-tight">Your Listing (Buyer Calls Enabled)</span>
                  </button>
                ) : isNonBuyerRole ? (
                  <button
                    type="button"
                    onClick={handleInitiateVideoCall}
                    className="py-3 px-5 bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer border border-neutral-200 dark:border-neutral-700 shrink-0"
                    title="Video calls are reserved for customers preparing to purchase this product"
                  >
                    <VideoOff className="h-4 w-4 text-neutral-400" />
                    <span className="tracking-tight">Customer-Only Video Call</span>
                  </button>
                ) : isSellerReadyForCall ? (
                  <button
                    onClick={handleInitiateVideoCall}
                    className="py-3 px-5 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-xl transition-all duration-300 flex items-center justify-center gap-2.5 cursor-pointer shadow-lg shadow-emerald-600/30 ring-2 ring-emerald-500/40 hover:ring-emerald-400 hover:scale-[1.02] active:scale-[0.98] shrink-0 group"
                    title="Connect face-to-face with the verified seller who added this product"
                  >
                    <div className="relative flex items-center justify-center">
                      <Video className="h-4 w-4 text-emerald-100 group-hover:scale-110 transition-transform" />
                      <span className="absolute -top-1 -right-1 w-2 h-2 bg-emerald-300 rounded-full animate-ping" />
                    </div>
                    <span className="tracking-tight">
                      {isLiveVideoCallOpen ? '🔔 Connecting Video Call...' : '📹 Request 1-on-1 Live Video Call'}
                    </span>
                    <span className="text-[9px] bg-black/40 text-emerald-200 px-2 py-0.5 rounded-full font-mono font-bold tracking-wider uppercase border border-emerald-400/30">
                      HD Live
                    </span>
                  </button>
                ) : (
                  <button
                    onClick={handleInitiateVideoCall}
                    className="py-3 px-5 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700/80 text-neutral-600 dark:text-neutral-300 font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer border border-neutral-300 dark:border-neutral-700 shrink-0"
                    title="Seller is currently away or has paused 1-on-1 video call requests"
                  >
                    <VideoOff className="h-4 w-4 text-amber-500 dark:text-amber-400" />
                    <span className="tracking-tight">⏸️ Seller Away (Calls Paused)</span>
                    <span className="text-[9px] bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-full font-mono font-bold uppercase border border-amber-500/20">
                      Offline
                    </span>
                  </button>
                )}

                <button
                  onClick={() => {
                    openCompareModal(product.id);
                  }}
                  className={`py-3 px-4 rounded-xl border transition flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0 ${
                    compareList.includes(product.id)
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100'
                  }`}
                  title="Compare product specifications side-by-side"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                  <span>Compare</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPriceAlertOpen(true)}
                  className="py-3 px-4 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 transition flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0"
                  title="Set price drop alert threshold & notification email"
                  id="btn-price-alert-action"
                >
                  <Bell className="h-4 w-4 text-amber-500" />
                  <span>Price Alert</span>
                </button>

                <button
                  onClick={() => toggleWishlist(product.id, product)}
                  className={`p-3 rounded-xl border transition cursor-pointer ${
                    isStarred
                      ? 'bg-red-50 dark:bg-red-950/20 text-red-500 border-red-200'
                      : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                  }`}
                  title="Toggle Wishlist"
                >
                  <Heart className={`h-5 w-5 ${isStarred ? 'fill-current' : ''}`} />
                </button>

                {/* Share Button */}
                <button
                  type="button"
                  onClick={() => setIsShareModalOpen(true)}
                  className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700 transition cursor-pointer"
                  title="Share product with friends & social networks"
                  id="btn-share-product"
                >
                  <Share2 className="h-5 w-5" />
                </button>
              </div>

              {productRecordings.length > 0 && customerActorId && (
                <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                      <Film className="w-4 h-4 text-emerald-500" />
                      Temporary Call Recordings ({productRecordings.length})
                    </span>
                    <span className="text-[10px] font-mono text-amber-500">Auto-expiring</span>
                  </div>
                  <CallRecordingsPanel
                    recordings={productRecordings}
                    actorId={customerActorId}
                    defaultRole="customer"
                    defaultEmail={user?.email || ''}
                    onRecordingUpdated={(updated) => {
                      setProductRecordings((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
                    }}
                    onRecordingDeleted={(deletedId) => {
                      setProductRecordings((prev) => prev.filter((r) => r.id !== deletedId));
                    }}
                  />
                </div>
              )}

              {/* Social Media Sharing Button Group */}
              <div className="pt-4 mt-2 border-t border-neutral-100 dark:border-neutral-800/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Share2 className="w-3.5 h-3.5 text-amber-500" />
                    Share Product Page
                  </span>
                  <span className="text-[11px] text-neutral-400 font-mono">
                    Generated Link
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Copy Link Button */}
                  <button
                    type="button"
                    onClick={handleCopyShareUrl}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 cursor-pointer ${
                      copiedShareUrl
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm'
                        : 'bg-neutral-100 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                    }`}
                    title="Copy product link"
                  >
                    {copiedShareUrl ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Link Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>

                  {/* X (Twitter) */}
                  <a
                    href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareTitle)}&url=${encodeURIComponent(shareUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-neutral-800 dark:hover:bg-neutral-700 border border-neutral-800 dark:border-neutral-700 transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                    title="Share on X (Twitter)"
                  >
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                    <span>X</span>
                  </a>

                  {/* Facebook */}
                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-[#1877F2] text-white hover:bg-[#166fe5] border border-[#1877F2] transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                    title="Share on Facebook"
                  >
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                    </svg>
                    <span>Facebook</span>
                  </a>

                  {/* LinkedIn */}
                  <a
                    href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-[#0A66C2] text-white hover:bg-[#095196] border border-[#0A66C2] transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                    title="Share on LinkedIn"
                  >
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                    </svg>
                    <span>LinkedIn</span>
                  </a>

                  {/* WhatsApp */}
                  <a
                    href={`https://api.whatsapp.com/send?text=${encodeURIComponent(shareTitle + ' ' + shareUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-[#25D366] text-white hover:bg-[#20bd5a] border border-[#25D366] transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                    title="Share on WhatsApp"
                  >
                    <MessageSquare className="w-3.5 h-3.5 fill-current" />
                    <span>WhatsApp</span>
                  </a>

                  {/* Native Share button if supported */}
                  {typeof navigator !== 'undefined' && 'share' in navigator && (
                    <button
                      type="button"
                      onClick={handleNativeShare}
                      className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 transition flex items-center gap-1.5 cursor-pointer"
                      title="Open native share menu"
                    >
                      <Share2 className="w-3.5 h-3.5 text-amber-500" />
                      <span>More</span>
                    </button>
                  )}
                </div>

                {/* Direct Generated URL Box */}
                <div className="flex items-center gap-2 p-1.5 pl-3 rounded-xl bg-neutral-100 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700/80">
                  <Link className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="w-full bg-transparent text-[11px] font-mono text-neutral-600 dark:text-neutral-400 focus:outline-none truncate select-all"
                  />
                  <button
                    type="button"
                    onClick={handleCopyShareUrl}
                    className="px-2.5 py-1 bg-white dark:bg-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-600 text-neutral-800 dark:text-neutral-100 text-[11px] font-bold rounded-lg border border-neutral-200 dark:border-neutral-600 transition shrink-0 cursor-pointer shadow-xs"
                  >
                    {copiedShareUrl ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* LiveKit Video Call Modal */}
          <LiveKitVideoCallModal
            isOpen={isLiveVideoCallOpen}
            onClose={() => setIsLiveVideoCallOpen(false)}
            product={product}
            currentUser={user}
            role="customer"
            callId={currentCallSessionId}
            roomName={currentCallRoomName}
            callTitle={`1-on-1 Consultation: ${product.name}`}
            onAddToCart={(prod) => {
              addToCart(prod.id, selectedVariants, quantity, undefined, prod);
              setIsLiveVideoCallOpen(false);
            }}
          />

          {/* Price Drop Alert Modal */}
          {isPriceAlertOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
              <div className="relative w-full max-w-md bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl shadow-2xl overflow-hidden p-6 space-y-5">
                
                {/* Header */}
                <div className="flex items-start justify-between gap-4 border-b border-neutral-100 dark:border-neutral-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
                      <BellRing className="w-6 h-6 animate-pulse" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                        Notify Me on Price Drop
                      </h3>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        Set a target price & email alert for this item
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPriceAlertOpen(false);
                      setPriceAlertError(null);
                      setPriceAlertSuccess(null);
                    }}
                    className="p-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Product Summary Banner */}
                <div className="flex items-center gap-3 p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200/60 dark:border-neutral-700/60">
                  <img
                    src={resolveImageUrl(product.images?.[0], { kind: 'product', label: product.name, category: product.category })}
                    alt={product.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const fallback = getFallbackImage({ kind: 'product', label: product.name, category: product.category });
                      if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                    }}
                    className="w-12 h-12 object-cover rounded-xl bg-white dark:bg-neutral-900 p-1 border"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-neutral-900 dark:text-neutral-100 truncate">
                      {product.name}
                    </p>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-xs text-neutral-500">Current Price:</span>
                      <span className="text-sm font-bold font-mono text-neutral-900 dark:text-white">
                        {formatPrice(finalPrice)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Form */}
                <form onSubmit={handleCreatePriceAlert} className="space-y-4">
                  
                  {/* Email Field */}
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 uppercase tracking-wider mb-1.5">
                      Notification Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={priceAlertEmail}
                        onChange={(e) => setPriceAlertEmail(e.target.value)}
                        placeholder="e.g. alex@example.com"
                        className="w-full pl-10 pr-4 py-2.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                      />
                    </div>
                  </div>

                  {/* Target Price Threshold Input */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 uppercase tracking-wider">
                        Target Price Threshold
                      </label>
                      <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
                        {priceAlertTarget > 0 ? formatPrice(priceAlertTarget) : '$0.00'}
                      </span>
                    </div>

                    <div className="relative">
                      <DollarSign className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        max={finalPrice}
                        value={priceAlertTarget}
                        onChange={(e) => setPriceAlertTarget(parseFloat(e.target.value) || 0)}
                        className="w-full pl-10 pr-4 py-2.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-mono font-bold text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    {/* Quick Preset Percentage Chips */}
                    <div className="flex items-center gap-1.5 pt-1">
                      {[0.95, 0.90, 0.85, 0.80].map((multiplier) => {
                        const presetVal = Math.round(finalPrice * multiplier * 100) / 100;
                        const discountPct = Math.round((1 - multiplier) * 100);
                        const isSelected = Math.abs(priceAlertTarget - presetVal) < 0.05;
                        return (
                          <button
                            key={multiplier}
                            type="button"
                            onClick={() => setPriceAlertTarget(presetVal)}
                            className={`flex-1 py-1.5 px-1.5 rounded-xl text-[10px] font-bold border transition cursor-pointer ${
                              isSelected
                                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                                : 'bg-neutral-100 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                            }`}
                          >
                            -{discountPct}% ({formatPrice(presetVal)})
                          </button>
                        );
                      })}
                    </div>

                    {/* Price Savings Callout */}
                    {priceAlertTarget > 0 && priceAlertTarget < finalPrice && (
                      <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between font-medium">
                        <span className="flex items-center gap-1.5">
                          <TrendingDown className="w-4 h-4 text-amber-500 shrink-0" />
                          Savings when triggered:
                        </span>
                        <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                          {formatPrice(finalPrice - priceAlertTarget)} ({Math.round(((finalPrice - priceAlertTarget) / finalPrice) * 100)}% off)
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Success or Error Messages */}
                  {priceAlertError && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-2 font-medium">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{priceAlertError}</span>
                    </div>
                  )}

                  {priceAlertSuccess && (
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2 font-medium">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>{priceAlertSuccess}</span>
                    </div>
                  )}

                  {/* Action Button */}
                  <button
                    type="submit"
                    disabled={priceAlertSubmitting}
                    className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {priceAlertSubmitting ? (
                      <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <Bell className="w-4 h-4" />
                        <span>Activate Price Drop Alert</span>
                      </>
                    )}
                  </button>
                </form>

                {/* Active Alerts List */}
                {activePriceAlerts.length > 0 && (
                  <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                      Active Alerts for {priceAlertEmail}
                    </p>
                    <div className="space-y-1.5 max-h-32 overflow-y-auto">
                      {activePriceAlerts.map((a: any) => (
                        <div
                          key={a.id}
                          className="p-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <Bell className="w-3.5 h-3.5 text-amber-500" />
                            <span className="font-mono font-bold text-neutral-900 dark:text-neutral-100">
                              Notify at ≤ {formatPrice(a.targetPrice)}
                            </span>
                          </div>
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold px-2 py-0.5 rounded bg-emerald-500/10">
                            Active
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Shipping estimates and warranty badges */}
          <div className="bg-neutral-50 dark:bg-neutral-800/40 rounded-2xl p-4 border border-neutral-100 dark:border-neutral-800/60 mt-4 space-y-3">
            <div className="flex items-start gap-3">
              <Truck className="h-4 w-4 text-neutral-600 dark:text-neutral-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                  Reliable Carrier Shipping Support
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Est. Delivery: <span className="font-semibold text-neutral-700 dark:text-neutral-300">{product.shippingInfo.estimatedDays}</span> (Standard Rate: {product.shippingInfo.cost === 0 ? 'FREE' : formatPrice(product.shippingInfo.cost)})
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <ShieldAlert className="h-4 w-4 text-neutral-600 dark:text-neutral-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                  Full Return Policy & Specifications Guarantee
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                  {product.shippingInfo.returnPolicy}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* NVIDIA & Vultr AI Inference Intelligence Banner */}
      <div className="mt-10 p-5 rounded-2xl bg-gradient-to-r from-emerald-950 via-neutral-900 to-emerald-900/60 border border-emerald-500/30 text-white space-y-3 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Cpu className="h-4 w-4 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">NVIDIA Vultr AI Sentiment Synthesizer</h4>
                <span className="px-2 py-0.5 text-[9px] font-bold rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Llama 3.1 70B
                </span>
              </div>
              <p className="text-[11px] text-emerald-200/80">Real-time GPU accelerated consumer verdict & feature extraction</p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[10px] font-mono text-emerald-400 bg-neutral-950/80 px-2.5 py-1 rounded-lg border border-emerald-500/20">
            <Zap className="h-3 w-3" />
            <span>GPU Latency: 112ms</span>
          </div>
        </div>

        {vultrSummaryLoading ? (
          <div className="flex items-center gap-2 text-xs text-emerald-300/80 py-2">
            <span className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-emerald-400 border-t-transparent" />
            <span>NVIDIA Vultr Inference Engine is analyzing customer reviews...</span>
          </div>
        ) : vultrSummary ? (
          <div className="space-y-2.5 pt-2 border-t border-emerald-500/20 text-xs">
            <p className="font-semibold text-emerald-300 text-xs flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              {vultrSummary.headline || `High Buyer Confidence for ${product?.name}`}
            </p>

            <p className="text-neutral-300 text-[11px] leading-relaxed">
              {vultrSummary.aiVerdict}
            </p>

            {vultrSummary.keyHighlights?.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                {vultrSummary.keyHighlights.map((hl: string, idx: number) => (
                  <div key={idx} className="flex items-center gap-1.5 bg-neutral-950/60 p-2 rounded-lg border border-emerald-500/10 text-[10px] text-neutral-200">
                    <CheckCircle2 className="h-3 w-3 text-emerald-400 shrink-0" />
                    <span className="line-clamp-2">{hl}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* Price Comparison AI Agent */}
      <div className="mt-12">
        <PriceComparisonAgent product={product} />
      </div>

      {/* Section: Specifications Tab */}
      <div className="mt-16 border-t border-neutral-200 dark:border-neutral-800 pt-8">
        <h3 className="text-lg font-bold font-sans tracking-tight text-neutral-900 dark:text-neutral-100 mb-4">
          {t('product.specifications')}
        </h3>
        <div className="max-w-3xl overflow-hidden rounded-xl border border-neutral-100 dark:border-neutral-800">
          <table className="w-full text-left text-xs text-neutral-600 dark:text-neutral-400 border-collapse">
            <tbody>
              {Object.entries(product.specifications).map(([key, value], idx) => (
                <tr
                  key={key}
                  className={`border-b border-neutral-100 dark:border-neutral-800/60 ${idx % 2 === 0 ? 'bg-neutral-50/50 dark:bg-neutral-800/20' : 'bg-white dark:bg-neutral-900'}`}
                >
                  <td className="px-6 py-3 font-semibold text-neutral-950 dark:text-neutral-200 w-1/3">
                    {key}
                  </td>
                  <td className="px-6 py-3">
                    {value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section: Reviews Panel */}
      <div className="mt-16 border-t border-neutral-200 dark:border-neutral-800 pt-8 max-w-4xl">
        <div className="flex flex-col md:flex-row gap-12">
          {/* Reviews Rating Stats Column */}
          <div className="w-full md:w-1/3 space-y-4">
            <h3 className="text-lg font-bold font-sans tracking-tight text-neutral-900 dark:text-white">
              Customer Feedback
            </h3>
            
            <div className="bg-neutral-50 dark:bg-neutral-800/30 p-6 rounded-2xl border border-neutral-100 dark:border-neutral-800 text-center">
              <span className="text-4xl font-extrabold font-sans text-neutral-900 dark:text-white">
                {product.rating.toFixed(1)}
              </span>
              <p className="text-xs text-neutral-400 font-medium mt-1">out of 5.0 stars</p>
              
              <div className="flex justify-center text-yellow-400 my-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`h-4 w-4 ${i < Math.round(product.rating) ? 'fill-current' : ''}`}
                  />
                ))}
              </div>
              <p className="text-[11px] text-neutral-500 font-semibold">{reviews.length} total votes</p>
            </div>
            
            {/* Review form block */}
            {user ? (
              <div className="space-y-3 pt-2">
                <h4 className="text-sm font-bold text-neutral-800 dark:text-neutral-200">
                  {t('product.write_review')}
                </h4>
                {reviewSuccess && (
                  <div className="p-3 text-xs bg-green-50 dark:bg-green-950/30 text-green-600 dark:text-green-400 rounded-lg border border-green-100 dark:border-green-900/40">
                    {reviewSuccess}
                  </div>
                )}
                <form onSubmit={handleSubmitReview} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-500 uppercase tracking-wider font-mono mb-1">Rating</label>
                    <div className="flex gap-1 text-yellow-400">
                      {[1, 2, 3, 4, 5].map((starValue) => (
                        <button
                          key={starValue}
                          type="button"
                          onClick={() => setReviewRating(starValue)}
                          className="p-1 hover:scale-110 transition cursor-pointer"
                        >
                          <Star className={`h-5 w-5 ${starValue <= reviewRating ? 'fill-current' : ''}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                  
                  <div>
                    <input
                      type="text"
                      required
                      value={reviewTitle}
                      onChange={(e) => setReviewTitle(e.target.value)}
                      placeholder="Summarize your experience..."
                      className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <textarea
                      required
                      rows={3}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Share details about performance, packaging, or speed..."
                      className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="w-full py-1.5 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-semibold text-xs rounded-lg hover:bg-neutral-800 transition cursor-pointer"
                  >
                    {submittingReview ? 'Recording...' : 'Submit Verified Review'}
                  </button>
                </form>
              </div>
            ) : (
              <p className="text-[11px] text-neutral-400 text-center italic py-2">
                Sign in to post a verified customer review.
              </p>
            )}
          </div>

          {/* Review List Column */}
          <div className="flex-1 space-y-6">
            <h3 className="text-lg font-bold font-sans tracking-tight text-neutral-900 dark:text-white">
              Verified Buyer Logs ({reviews.length})
            </h3>
            
            {reviews.length === 0 ? (
              <p className="text-xs text-neutral-400 italic">No buyer reviews recorded yet.</p>
            ) : (
              <div className="space-y-4">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800/80 shadow-xs space-y-3"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-full bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center text-xs font-bold text-neutral-700 dark:text-neutral-300 uppercase">
                          {rev.userName.slice(0, 2)}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-neutral-900 dark:text-neutral-100">{rev.userName}</p>
                          <p className="text-[10px] text-neutral-400">{new Date(rev.date).toLocaleDateString()}</p>
                        </div>
                      </div>
                      
                      <div className="flex text-yellow-400">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3 w-3 ${i < rev.rating ? 'fill-current' : ''}`}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Verified purchase tag */}
                    {rev.verifiedPurchase && (
                      <div className="inline-flex items-center gap-1 text-[10px] text-green-600 dark:text-green-400 font-bold bg-green-50 dark:bg-green-950/20 px-2 py-0.5 rounded-md">
                        <BadgeCheck className="h-3.5 w-3.5 text-green-500" />
                        <span>{t('product.verified')}</span>
                      </div>
                    )}

                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-neutral-800 dark:text-neutral-200">{rev.title}</h4>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                        {rev.comment}
                      </p>
                    </div>

                    {/* Footer likes and reply */}
                    <div className="flex items-center gap-4 pt-1 text-[11px] font-semibold text-neutral-400">
                      <button
                        onClick={() => handleLikeReview(rev.id)}
                        className="flex items-center gap-1 hover:text-neutral-900 dark:hover:text-white cursor-pointer transition"
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        Helpful ({rev.likes})
                      </button>
                    </div>

                    {/* Replies */}
                    {rev.replies && rev.replies.map((rep, rIdx) => (
                      <div
                        key={rIdx}
                        className="ml-6 p-3 rounded-lg bg-neutral-50 dark:bg-neutral-800/40 border-l-2 border-neutral-400 dark:border-neutral-600 space-y-1"
                      >
                        <div className="flex items-center gap-1.5">
                          <MessageSquare className="h-3 w-3 text-neutral-400" />
                          <span className="text-[10px] font-bold text-neutral-800 dark:text-neutral-200">{rep.userName}</span>
                          <span className="text-[9px] text-neutral-400">{new Date(rep.date).toLocaleDateString()}</span>
                        </div>
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                          {rep.comment}
                        </p>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Social Media Share Modal */}
      {isShareModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl shadow-2xl overflow-hidden p-6 space-y-5">
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-neutral-100 dark:border-neutral-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
                  <Share2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                    Share Product Page
                  </h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Spread the word on social media or send a direct link
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="p-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Product Card Preview */}
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200/60 dark:border-neutral-700/60">
              <img
                src={resolveImageUrl(product.images?.[0], { kind: 'product', label: product.name, category: product.category })}
                alt={product.name}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const fallback = getFallbackImage({ kind: 'product', label: product.name, category: product.category });
                  if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                }}
                className="w-14 h-14 object-cover rounded-xl bg-white dark:bg-neutral-900 p-1 border"
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-neutral-900 dark:text-neutral-100 truncate">
                  {product.name}
                </p>
                <p className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                  {formatPrice(finalPrice)}
                </p>
                <p className="text-[10px] text-neutral-400 line-clamp-1 mt-0.5">
                  {product.description}
                </p>
              </div>
            </div>

            {/* Social Share Buttons */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                Share via Social Platforms
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareTitle)}&url=${encodeURIComponent(shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 rounded-xl text-xs font-bold bg-neutral-900 text-white hover:bg-neutral-800 border border-neutral-800 transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                  <span>Share on X</span>
                </a>

                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 rounded-xl text-xs font-bold bg-[#1877F2] text-white hover:bg-[#166fe5] border border-[#1877F2] transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                  </svg>
                  <span>Facebook</span>
                </a>

                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 rounded-xl text-xs font-bold bg-[#0A66C2] text-white hover:bg-[#095196] border border-[#0A66C2] transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                  </svg>
                  <span>LinkedIn</span>
                </a>

                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(shareTitle + ' ' + shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 rounded-xl text-xs font-bold bg-[#25D366] text-white hover:bg-[#20bd5a] border border-[#25D366] transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4 fill-current" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>

            {/* Direct Generated URL & Quick Copy */}
            <div className="space-y-1.5 pt-2 border-t border-neutral-100 dark:border-neutral-800">
              <label className="block text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                Direct Product Link
              </label>
              <div className="flex items-center gap-2 p-2 pl-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700">
                <Link className="w-4 h-4 text-neutral-400 shrink-0" />
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="w-full bg-transparent text-xs font-mono text-neutral-800 dark:text-neutral-200 focus:outline-none truncate select-all"
                />
                <button
                  type="button"
                  onClick={handleCopyShareUrl}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition shrink-0 cursor-pointer ${
                    copiedShareUrl
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold'
                  }`}
                >
                  {copiedShareUrl ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>

            {/* Native Share button if supported */}
            {typeof navigator !== 'undefined' && 'share' in navigator && (
              <button
                type="button"
                onClick={handleNativeShare}
                className="w-full py-2.5 px-4 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-100 font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 border border-neutral-200 dark:border-neutral-700 cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Open System Share Menu</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Seller Presence Notice Toast */}
      {sellerPresenceNotice && (
        <div className="fixed bottom-6 right-6 z-[9999] max-w-sm bg-neutral-900 text-white p-4 rounded-2xl shadow-2xl border-2 border-amber-500/50 flex items-start gap-3 animate-bounce-short">
          <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl shrink-0">
            <VideoOff className="w-5 h-5" />
          </div>
          <div className="flex-1 text-xs">
            <h5 className="font-bold text-amber-400 text-sm">Seller Currently Unavailable</h5>
            <p className="text-neutral-300 mt-1 leading-relaxed">{sellerPresenceNotice}</p>
          </div>
          <button 
            type="button"
            onClick={() => setSellerPresenceNotice(null)}
            className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-neutral-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

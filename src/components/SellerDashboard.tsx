/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import { Plus, Trash2, Edit2, ShieldAlert, Award, Layers, ShoppingBag, DollarSign, Radio, Package, Sparkles, Facebook, Linkedin, Loader2, ChevronDown, ChevronUp, Download, CloudUpload, Video, VideoOff, Youtube, Instagram, Film, Share2, Link as LinkIcon, ExternalLink, FileSpreadsheet } from 'lucide-react';
import { SellerLocationMarketing } from './SellerLocationMarketing';
import { SellerLiveStudio } from './SellerLiveStudio';
import { S3ImageUploader } from './S3ImageUploader';
import { BulkProductImportModal } from './BulkProductImportModal';
import { parseJsonOrNull, parseJsonOrThrow, parseJsonSafe, formatHttpStatus } from '../utils/safeJson';
import { normalizeSellerId } from '../utils/seller';
import { getFallbackImage, resolveImageUrl } from '../utils/imageFallback';
import { getCachedCatalogProducts } from '../data/fallbackCatalog';

export const SellerDashboard: React.FC = () => {
  const { formatPrice, showToast, user, setView, setSelectedCategory, setSearchQuery } = useApp();
  const activeSellerId = normalizeSellerId(user?.id || 'user_seller');
  const [products, setProducts] = useState<Product[]>([]);
  const [allCatalogProducts, setAllCatalogProducts] = useState<Product[]>([]);
  const [catalogScope, setCatalogScope] = useState<'mine' | 'all'>('mine');
  const userSelectedScopeRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'inventory' | 'live' | 's3_media'>('inventory');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBulkImportModalOpen, setIsBulkImportModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Video Call Readiness Presence State
  const [isReadyForCall, setIsReadyForCall] = useState<boolean>(true);
  const [isUpdatingPresence, setIsUpdatingPresence] = useState<boolean>(false);

  useEffect(() => {
    // Sync seller presence status from server
    fetch(`/api/seller/presence?sellerId=${encodeURIComponent(activeSellerId)}`)
      .then(res => res.ok ? parseJsonSafe(res, { isReadyForCall: false }) : { isReadyForCall: false })
      .then(data => {
        if (typeof data.isReadyForCall === 'boolean') {
          setIsReadyForCall(data.isReadyForCall);
        }
      })
      .catch(err => console.warn('Failed to load seller presence:', err));
  }, [activeSellerId]);

  const handleTogglePresence = async () => {
    const nextState = !isReadyForCall;
    setIsReadyForCall(nextState);
    setIsUpdatingPresence(true);
    try {
      await fetch('/api/seller/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sellerId: activeSellerId, isReadyForCall: nextState })
      });
    } catch (err) {
      console.error('Error updating seller presence:', err);
    } finally {
      setIsUpdatingPresence(false);
    }
  };

  // Form Fields
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [discount, setDiscount] = useState('0');
  const [category, setCategory] = useState('Electronics');
  const [brand, setBrand] = useState('');
  const [sku, setSku] = useState('');
  const [stock, setStock] = useState('');
  const [description, setDescription] = useState('');
  const [imageLink, setImageLink] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  // AI Product Extractor States
  const [showExtractor, setShowExtractor] = useState(false);
  const [extractionPlatform, setExtractionPlatform] = useState('TikTok Video / Shop');
  const [extractionContent, setExtractionContent] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractionError, setExtractionError] = useState<string | null>(null);
  const [extractionSuccess, setExtractionSuccess] = useState(false);

  const handleExtractProduct = async () => {
    if (!extractionContent.trim()) {
      setExtractionError('Please paste product link (TikTok, Instagram Reel, YouTube Shorts) or post content.');
      return;
    }

    setIsExtracting(true);
    setExtractionError(null);
    setExtractionSuccess(false);

    try {
      const response = await fetch('/api/products/extract', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          platform: extractionPlatform,
          content: extractionContent
        })
      });

      if (!response.ok) {
        throw new Error('Failed to parse content');
      }

      const data = await parseJsonOrThrow<any>(response, 'Failed to parse product extraction response');
      if (data.product) {
        const prod = data.product;
        setName(prod.name || '');
        setPrice(prod.price ? String(prod.price) : '59.99');
        setDiscount(prod.discount !== undefined && prod.discount !== null ? String(prod.discount) : '0');
        setBrand(prod.brand || 'Social Creator');
        setDescription(prod.description || '');
        setCategory(prod.category || 'Electronics');
        setStock(prod.stock ? String(prod.stock) : '10');

        // Extract & set video URL into Seller Video Form
        const extractedVideo = prod.videoUrl || prod.video || '';
        setVideoUrl(extractedVideo);

        // Extract & set thumbnail / primary image link
        const extractedImg = prod.imageLink || (Array.isArray(prod.images) && prod.images.length > 0 ? prod.images[0] : '') || '';
        if (extractedImg) {
          setImageLink(extractedImg);
        }
        
        // Auto-generate SKU
        const brandPrefix = (prod.brand || 'GEN').substring(0, 3).replace(/[^a-zA-Z]/g, '').toUpperCase();
        const randomNum = Math.floor(100 + Math.random() * 900);
        setSku(`${brandPrefix || 'GEN'}-${randomNum}`);
        
        setExtractionSuccess(true);
        setShowExtractor(false);
      } else {
        throw new Error(data.message || 'Unknown extraction error');
      }
    } catch (err: any) {
      console.error(err);
      setExtractionError(err.message || 'Failed to extract product details from social media link. Please try again.');
    } finally {
      setIsExtracting(false);
    }
  };

  const loadSellerProducts = () => {
    setLoading((prev) => (allCatalogProducts.length === 0 ? true : prev));
    fetch(`/api/products?limit=500&sortBy=newest&fresh=1`, { cache: 'no-store' })
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return parseJsonOrNull<{ items?: Product[] }>(res);
      })
      .then(data => {
        if (!data || !Array.isArray(data.items)) {
          throw new Error('Transient non-JSON catalog response');
        }
        const allItems: Product[] = data.items.length > 0 ? data.items : getCachedCatalogProducts();
        const myItems = allItems.filter((p) => normalizeSellerId(p.sellerId) === activeSellerId);
        setAllCatalogProducts(allItems);
        setProducts(myItems);
        if (!userSelectedScopeRef.current) {
          setCatalogScope(myItems.length === 0 && allItems.length > 0 ? 'all' : 'mine');
        }
        setLoading(false);
      })
      .catch(e => {
        console.warn('Seller catalog fetch notice, using cached catalog:', e);
        const allItems = getCachedCatalogProducts();
        const myItems = allItems.filter((p) => normalizeSellerId(p.sellerId) === activeSellerId);
        if (allCatalogProducts.length === 0) {
          setAllCatalogProducts(allItems);
          setProducts(myItems);
          if (!userSelectedScopeRef.current) {
            setCatalogScope(myItems.length === 0 && allItems.length > 0 ? 'all' : 'mine');
          }
        }
        setLoading(false);
      });
  };

  const [sellerProfile, setSellerProfile] = useState<any>(null);

  const loadSellerProfile = () => {
    fetch(`/api/users/${encodeURIComponent(activeSellerId)}`)
      .then(res => res.ok ? parseJsonOrNull(res) : null)
      .then(data => { if (data) setSellerProfile(data); })
      .catch(err => console.warn('Failed to load seller profile:', err));
  };

  useEffect(() => {
    userSelectedScopeRef.current = false;
    loadSellerProducts();
    loadSellerProfile();
    const handleRefresh = () => loadSellerProducts();
    window.addEventListener('refresh-products', handleRefresh);
    return () => window.removeEventListener('refresh-products', handleRefresh);
  }, [activeSellerId]);

  const handleViewCustomerStore = (productId?: string) => {
    setSelectedCategory(null);
    setSearchQuery('');
    window.dispatchEvent(new Event('reset-catalog-filters'));
    window.dispatchEvent(new Event('refresh-products'));
    if (productId) {
      setView('product-details', productId);
    } else {
      setView('products');
    }
  };

  const handleOpenCreateModal = () => {
    setEditingProduct(null);
    setName('');
    setPrice('');
    setDiscount('0');
    setCategory('Electronics');
    setBrand('');
    setSku(`APX-${Math.floor(100 + Math.random() * 900)}`);
    setStock('10');
    setDescription('');
    setImageLink('/images/anc-headphones.jpg');
    setVideoUrl('');
    setSubmitError(null);
    setSubmitSuccess(null);
    setIsSubmitting(false);
    
    // Reset AI Extractor
    setShowExtractor(false);
    setExtractionContent('');
    setExtractionError(null);
    setExtractionSuccess(false);
    
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (prod: Product) => {
    setEditingProduct(prod);
    setName(prod.name);
    setPrice(prod.price.toString());
    setDiscount(prod.discount.toString());
    setCategory(prod.category);
    setBrand(prod.brand);
    setSku(prod.sku);
    setStock(prod.stock.toString());
    setDescription(prod.description);
    setImageLink(prod.images[0]);
    setVideoUrl(prod.videoUrl || '');
    setSubmitError(null);
    setSubmitSuccess(null);
    setIsSubmitting(false);
    
    // Reset AI Extractor
    setShowExtractor(false);
    setExtractionContent('');
    setExtractionError(null);
    setExtractionSuccess(false);
    
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!name.trim()) {
      setSubmitError('Product Title is required.');
      return;
    }

    const cleanedPrice = price.replace(/[^0-9.-]/g, '');
    const numPrice = parseFloat(cleanedPrice);
    if (isNaN(numPrice) || numPrice < 0) {
      setSubmitError('Please enter a valid non-negative Price.');
      return;
    }

    const numDiscount = discount.trim() === '' ? 0 : parseFloat(discount);
    const validDiscount = isNaN(numDiscount) ? 0 : Math.max(0, Math.min(100, numDiscount));

    const numStock = stock.trim() === '' ? 10 : parseInt(stock, 10);
    const validStock = isNaN(numStock) ? 10 : Math.max(0, numStock);

    let mainImg = imageLink.trim() || '/images/anc-headphones.jpg';

    setIsSubmitting(true);

    try {
      // If user pasted a raw base64 data:image URI directly, upload it cleanly via binary endpoint first
      if (mainImg.startsWith('data:image/') && mainImg.length > 8192) {
        try {
          const blobRes = await fetch(mainImg);
          const imgBlob = await blobRes.blob();
          const qs = new URLSearchParams({
            fileName: `${(name.trim() || 'product').replace(/[^a-zA-Z0-9._-]/g, '_')}.jpg`,
            fileType: imgBlob.type || 'image/jpeg',
            productId: editingProduct?.id || 'temp_product',
            isPrimary: 'true',
            mediaType: 'image',
          }).toString();
          const upRes = await fetch(`/api/products/media?${qs}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: imgBlob,
          });
          if (upRes.ok) {
            const upData = await parseJsonSafe<any>(upRes, {});
            if (upData?.media?.mediaUrl) {
              mainImg = upData.media.mediaUrl;
              setImageLink(mainImg);
            }
          }
        } catch {
          // Continue with existing mainImg if conversion fails
        }
      }

      const payload = {
        name: name.trim(),
        description: description.trim() || 'No description provided.',
        images: [mainImg],
        price: numPrice,
        discount: validDiscount,
        category: category || 'Electronics',
        brand: brand.trim() || 'AWF Brand',
        sku: sku.trim() || `SKU-${Math.floor(100 + Math.random() * 900)}`,
        stock: validStock,
        rating: editingProduct ? editingProduct.rating : 4.5,
        reviewsCount: editingProduct ? editingProduct.reviewsCount : 0,
        tags: [category.toLowerCase(), brand.trim().toLowerCase()],
        specifications: {
          'Origin': 'Imported',
          'Model SKU': sku.trim() || 'N/A',
          'Brand Manufacturer': brand.trim() || 'AWF Brand'
        },
        variants: [
          { name: 'Model Options', options: ['Standard Edition'] }
        ],
        shippingInfo: {
          weight: 0.5,
          dimensions: '15 x 15 x 15 cm',
          estimatedDays: '3-5 Business Days',
          returnPolicy: '30-day default seller warranty.',
          cost: 0
        },
        sellerId: editingProduct?.sellerId || activeSellerId,
        videoUrl: videoUrl.trim() || undefined
      };

      const targetUrl = editingProduct ? `/api/products/${editingProduct.id}` : '/api/products';
      const targetMethod = editingProduct ? 'PUT' : 'POST';

      let res: Response | null = null;
      let data: any = {};
      for (let attempt = 1; attempt <= 2; attempt++) {
        res = await fetch(targetUrl, {
          method: targetMethod,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        data = await parseJsonSafe<any>(res, {});
        if (res.ok || (res.status >= 400 && res.status < 500)) {
          break;
        }
        if (attempt < 2) {
          await new Promise(resolve => setTimeout(resolve, 400));
        }
      }

      if (res && res.ok) {
        if (data?.dbSync && data.dbSync.synced === false) {
          const dbErrMsg = data.dbSync.error || 'External PostgreSQL database did not confirm insert.';
          setSubmitError(`PostgreSQL sync failed: ${dbErrMsg}`);
          showToast({
            type: 'warning',
            title: 'PostgreSQL Sync Notice',
            message: dbErrMsg
          });
        } else {
          if (editingProduct) {
            setSubmitSuccess('Product updated successfully!');
          } else {
            setSubmitSuccess('Product listing registered and published to Customer Storefront!');
            showToast({
              type: 'success',
              title: 'Product Published',
              message: `"${payload.name}" is now live in the customer catalog.`
            });
          }
          loadSellerProducts();
          try { localStorage.setItem('eco_catalog_updated_at', String(Date.now())); } catch {}
          window.dispatchEvent(new Event('refresh-products'));
          setTimeout(() => {
            setIsModalOpen(false);
          }, 600);
        }
      } else {
        const statusHint = res ? `Server returned ${formatHttpStatus(res)}` : 'Network error';
        setSubmitError(
          data?.message ||
          data?.error ||
          `${editingProduct ? 'Failed to update product details' : 'Failed to register product listing'} (${statusHint}).`
        );
      }
    } catch (e: any) {
      console.error('Error submitting product form:', e);
      setSubmitError(e.message || 'Network or server error while registering product listing.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      const res = await fetch(`/api/products/${productId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        showToast({ type: 'info', title: 'Product Removed', message: 'Product item was deleted from catalog.' });
        loadSellerProducts();
        try { localStorage.setItem('eco_catalog_updated_at', String(Date.now())); } catch {}
        window.dispatchEvent(new Event('refresh-products'));
      }
    } catch (e) {
      console.error(e);
      showToast({ type: 'error', title: 'Error', message: 'Failed to delete product.' });
    }
  };

  const totalStockCount = products.reduce((sum, p) => sum + p.stock, 0);
  const potentialRevenue = products.reduce((sum, p) => sum + (p.price * (1 - p.discount / 100) * p.stock), 0);

  return (
    <div className="py-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8" id="seller-dashboard-view">
      
      {/* Title Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-neutral-900 p-5 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold uppercase tracking-widest mb-2 font-mono">
            <Award className="h-3.5 w-3.5" />
            Seller Studio
          </div>
          <h2 className="text-2xl font-black font-sans tracking-tight text-neutral-900 dark:text-white">
            AWF Merchant Workspace
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Real-time Video Call Readiness Presence Toggle */}
          <div className="flex items-center gap-3 bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700/80 p-2.5 px-4 rounded-xl shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className={`p-2 rounded-lg transition-colors ${
                isReadyForCall 
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30' 
                  : 'bg-neutral-200 text-neutral-500 dark:bg-neutral-700 dark:text-neutral-400 border border-neutral-300 dark:border-neutral-600'
              }`}>
                {isReadyForCall ? <Video className="h-4 w-4 animate-pulse" /> : <VideoOff className="h-4 w-4" />}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${isReadyForCall ? 'bg-emerald-500 animate-ping' : 'bg-neutral-400'}`} />
                  <span className="text-xs font-bold tracking-tight text-neutral-900 dark:text-white">
                    {isReadyForCall ? 'Ready for Video Calls' : 'Video Calls Offline'}
                  </span>
                </div>
                <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                  {isReadyForCall 
                    ? 'Customers can request 1-on-1 consultations' 
                    : 'Customer video call requests are blocked'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleTogglePresence}
              disabled={isUpdatingPresence}
              className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                isReadyForCall ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-600'
              }`}
              title="Toggle Ready for Video Call status"
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  isReadyForCall ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleViewCustomerStore()}
            className="px-4 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-900 dark:bg-neutral-800 dark:hover:bg-neutral-700 dark:text-white font-bold text-xs rounded-xl flex items-center gap-2 transition cursor-pointer shrink-0"
            id="btn-seller-view-storefront"
          >
            <ShoppingBag className="h-4 w-4" />
            View Customer Store
          </button>

          <button
            type="button"
            onClick={() => setIsBulkImportModalOpen(true)}
            id="btn-seller-bulk-import"
            className="px-4 py-2.5 bg-white hover:bg-neutral-50 text-neutral-900 dark:bg-neutral-900 dark:hover:bg-neutral-800 dark:text-white border border-neutral-200 dark:border-neutral-700 font-bold text-xs rounded-xl flex items-center gap-2 transition cursor-pointer shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Bulk Import CSV / Excel
          </button>

          <button
            onClick={handleOpenCreateModal}
            className="px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-neutral-950 font-bold text-xs rounded-xl flex items-center gap-2 transition cursor-pointer shadow-lg shadow-black/10 shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Catalog Product
          </button>
        </div>
      </div>

      {/* Seller Stats highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 shadow-xs">
          <span className="text-[10px] font-black tracking-widest text-neutral-400 uppercase font-mono">Products listed</span>
          <p className="text-2xl font-black text-neutral-900 dark:text-white mt-1">{products.length} Items</p>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 shadow-xs">
          <span className="text-[10px] font-black tracking-widest text-neutral-400 uppercase font-mono">Warehouse stock</span>
          <p className="text-2xl font-black text-neutral-900 dark:text-white mt-1">{totalStockCount} units</p>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 shadow-xs">
          <span className="text-[10px] font-black tracking-widest text-neutral-400 uppercase font-mono">Inventory Potential Valuation</span>
          <p className="text-2xl font-black font-mono text-neutral-900 dark:text-white mt-1">{formatPrice(potentialRevenue)}</p>
        </div>
        <div className="p-5 rounded-2xl bg-gradient-to-br from-neutral-900 to-neutral-950 border border-neutral-800 shadow-xs text-white relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-amber-500/10 via-transparent to-transparent pointer-events-none" />
          <div className="relative z-10">
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-black tracking-widest text-neutral-400 uppercase font-mono">Platform Commission</span>
              <span className="text-[9px] font-black tracking-wider uppercase font-mono px-2 py-0.5 rounded-full bg-amber-500 text-black">
                {sellerProfile && sellerProfile.totalEarned >= 2000 ? 'Elite' :
                 sellerProfile && sellerProfile.totalEarned >= 500 ? 'Active' :
                 'Standard'}
              </span>
            </div>
            <p className="text-2xl font-black font-mono text-white mt-1">
              {sellerProfile && sellerProfile.totalEarned >= 2000 ? '4.0%' :
               sellerProfile && sellerProfile.totalEarned >= 500 ? '7.0%' :
               '10.0%'}
            </p>
            <p className="text-[9px] text-neutral-400 mt-1 font-sans">
              Postgres Net Earnings: <span className="font-mono text-amber-400 font-bold">{formatPrice(sellerProfile?.totalEarned || 0)}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex border-b border-neutral-200 dark:border-neutral-800">
        <button
          onClick={() => setActiveTab('inventory')}
          className={`px-6 py-3 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'inventory'
              ? 'border-neutral-900 text-neutral-900 dark:border-white dark:text-white'
              : 'border-transparent text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300'
          }`}
          id="btn-tab-inventory"
        >
          <Package className="h-4 w-4" />
          Inventory Catalog
        </button>
        <button
          onClick={() => setActiveTab('s3_media')}
          className={`px-6 py-3 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center gap-2 cursor-pointer ${
            activeTab === 's3_media'
              ? 'border-amber-500 text-amber-500 dark:border-amber-400 dark:text-amber-400'
              : 'border-transparent text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300'
          }`}
          id="btn-tab-s3-media"
        >
          <CloudUpload className="h-4 w-4 text-amber-400" />
          AWS S3 Media Bucket
        </button>
        <button
          onClick={() => setActiveTab('live')}
          className={`px-6 py-3 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'live'
              ? 'border-red-500 text-red-500 dark:border-red-500'
              : 'border-transparent text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300'
          }`}
          id="btn-tab-livestream"
        >
          <Radio className="h-4 w-4 text-red-500 animate-pulse" />
          Live Broadcaster Studio
        </button>
      </div>

      {activeTab === 'inventory' ? (
        <>
          {/* Proximity Location Marketing Radar Agent */}
          {!loading && products.length > 0 && (
            <SellerLocationMarketing products={products} />
          )}

          {/* Catalog listing */}
          <div className="bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-3xl p-6 shadow-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <h3 className="text-sm font-black tracking-wider text-neutral-400 uppercase font-mono">
                {catalogScope === 'mine' ? 'Merchant Product Inventory Catalog' : 'All Marketplace Storefront Catalog'}
              </h3>
              <div className="inline-flex items-center rounded-xl bg-neutral-100 dark:bg-neutral-800 p-1 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => {
                    userSelectedScopeRef.current = true;
                    setCatalogScope('mine');
                  }}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    catalogScope === 'mine'
                      ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs'
                      : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                  }`}
                >
                  My Listings ({products.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    userSelectedScopeRef.current = true;
                    setCatalogScope('all');
                  }}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    catalogScope === 'all'
                      ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs'
                      : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                  }`}
                >
                  All Storefront ({allCatalogProducts.length})
                </button>
              </div>
            </div>

            {(() => {
              const displayedSellerCatalog = catalogScope === 'all' ? allCatalogProducts : products;
              if (loading) {
                return <div className="py-8 text-center text-xs text-neutral-400">Loading catalog assets...</div>;
              }
              if (displayedSellerCatalog.length === 0) {
                return (
                  <div className="py-12 text-center text-xs text-neutral-400 italic space-y-2">
                    <p>No products currently listed under your merchant account.</p>
                    {allCatalogProducts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          userSelectedScopeRef.current = true;
                          setCatalogScope('all');
                        }}
                        className="text-neutral-900 dark:text-white font-bold underline cursor-pointer not-italic"
                      >
                        View all {allCatalogProducts.length} marketplace catalog items
                      </button>
                    )}
                  </div>
                );
              }
              return (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-neutral-100 dark:border-neutral-800 text-neutral-400">
                      <th className="py-3 px-4 font-bold">Image</th>
                      <th className="py-3 px-4 font-bold">Product Title</th>
                      <th className="py-3 px-4 font-bold">Category</th>
                      <th className="py-3 px-4 font-bold">Price</th>
                      <th className="py-3 px-4 font-bold">Discount</th>
                      <th className="py-3 px-4 font-bold">Stock</th>
                      <th className="py-3 px-4 font-bold">SKU</th>
                      <th className="py-3 px-4 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedSellerCatalog.map((prod) => {
                      const isOwnedByCurrentSeller = normalizeSellerId(prod.sellerId) === activeSellerId || user?.role === 'admin';
                      return (
                      <tr key={prod.id} className="border-b border-neutral-100 dark:border-neutral-800/60 hover:bg-neutral-50/50">
                        <td className="py-3 px-4">
                          <img
                            src={resolveImageUrl(prod.images?.[0], { kind: 'product', label: prod.name, category: prod.category })}
                            alt={prod.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const target = e.currentTarget;
                              const fallback = getFallbackImage({ kind: 'product', label: prod.name, category: prod.category });
                              if (target.src !== fallback) {
                                target.src = fallback;
                              }
                            }}
                            className="h-10 w-10 rounded object-cover bg-neutral-100 dark:bg-neutral-800"
                          />
                        </td>
                        <td className="py-3 px-4 font-bold text-neutral-800 dark:text-neutral-200">
                          <div className="flex items-center gap-2">
                            <span>{prod.name}</span>
                            {catalogScope === 'all' && (
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono uppercase ${
                                isOwnedByCurrentSeller
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                  : 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400'
                              }`}>
                                {isOwnedByCurrentSeller ? 'Yours' : 'Marketplace'}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 capitalize text-neutral-500">{prod.category}</td>
                        <td className="py-3 px-4 font-mono font-bold">{formatPrice(prod.price)}</td>
                        <td className="py-3 px-4 font-mono">{prod.discount}%</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${prod.stock <= 15 ? 'bg-red-50 text-red-500' : 'bg-green-50 text-green-600 dark:bg-green-950/20'}`}>
                            {prod.stock} left
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono uppercase text-neutral-500">{prod.sku}</td>
                        <td className="py-3 px-4 text-right space-x-1">
                          <button
                            type="button"
                            onClick={() => handleViewCustomerStore(prod.id)}
                            className="p-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 hover:text-neutral-900 rounded transition cursor-pointer"
                            title="View in Customer Storefront"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </button>
                          {isOwnedByCurrentSeller && (
                            <>
                              <button
                                onClick={() => handleOpenEditModal(prod)}
                                className="p-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 hover:text-neutral-900 rounded transition cursor-pointer"
                                title="Edit product sheet"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteProduct(prod.id)}
                                className="p-1.5 hover:bg-red-50 text-red-400 hover:text-red-600 rounded transition cursor-pointer"
                                title="Delete product"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              );
            })()}
          </div>
        </>
      ) : activeTab === 's3_media' ? (
        <S3ImageUploader
          onMediaUploaded={(mediaUrl) => {
            loadSellerProducts();
          }}
        />
      ) : (
        <SellerLiveStudio products={products} />
      )}

      {/* CREATE & EDIT PRODUCT SLIDEOVER MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 p-6 sm:p-8 rounded-2xl w-full max-w-lg space-y-4 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <h3 className="text-sm font-black tracking-widest text-neutral-400 uppercase font-mono">
              {editingProduct ? `Edit Product Catalog: ${sku}` : 'Add Product Catalog record'}
            </h3>

            {/* AI SOCIAL MEDIA PRODUCT EXTRACTOR (FOR CREATION ONLY) */}
            {!editingProduct && (
              <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden bg-neutral-50/50 dark:bg-neutral-950/20">
                <button
                  type="button"
                  onClick={() => {
                    setShowExtractor(!showExtractor);
                    setExtractionError(null);
                    setExtractionSuccess(false);
                  }}
                  className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-neutral-100/50 dark:hover:bg-neutral-950/40 transition cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <div className="p-1 rounded-md bg-amber-100 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 animate-pulse">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                      <span className="text-xs font-black uppercase tracking-wider font-mono text-neutral-700 dark:text-neutral-300">
                        Extract Product from Social Media
                      </span>
                      <p className="text-[10px] text-neutral-400">
                        Paste TikTok, Instagram, YouTube Shorts links or post text to auto-populate form fields
                      </p>
                    </div>
                  </div>
                  {showExtractor ? (
                    <ChevronUp className="h-4 w-4 text-neutral-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-neutral-400" />
                  )}
                </button>

                {showExtractor && (
                  <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3 bg-white dark:bg-neutral-900/50">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setExtractionPlatform('TikTok Video / Shop')}
                        className={`py-1.5 px-2.5 rounded-lg border text-[10px] font-black tracking-wide uppercase font-mono flex items-center justify-center gap-1 transition cursor-pointer ${
                          extractionPlatform === 'TikTok Video / Shop'
                            ? 'bg-rose-50 border-rose-200 dark:bg-rose-950/30 dark:border-rose-900 text-rose-600 dark:text-rose-400'
                            : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        <Film className="h-3 w-3" />
                        TikTok
                      </button>
                      <button
                        type="button"
                        onClick={() => setExtractionPlatform('Instagram Reel')}
                        className={`py-1.5 px-2.5 rounded-lg border text-[10px] font-black tracking-wide uppercase font-mono flex items-center justify-center gap-1 transition cursor-pointer ${
                          extractionPlatform === 'Instagram Reel'
                            ? 'bg-pink-50 border-pink-200 dark:bg-pink-950/30 dark:border-pink-900 text-pink-600 dark:text-pink-400'
                            : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        <Instagram className="h-3 w-3" />
                        Instagram
                      </button>
                      <button
                        type="button"
                        onClick={() => setExtractionPlatform('YouTube Shorts')}
                        className={`py-1.5 px-2.5 rounded-lg border text-[10px] font-black tracking-wide uppercase font-mono flex items-center justify-center gap-1 transition cursor-pointer ${
                          extractionPlatform === 'YouTube Shorts'
                            ? 'bg-red-50 border-red-200 dark:bg-red-950/30 dark:border-red-900 text-red-600 dark:text-red-400'
                            : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        <Youtube className="h-3 w-3" />
                        YouTube Shorts
                      </button>
                      <button
                        type="button"
                        onClick={() => setExtractionPlatform('Facebook Marketplace')}
                        className={`py-1.5 px-2.5 rounded-lg border text-[10px] font-black tracking-wide uppercase font-mono flex items-center justify-center gap-1 transition cursor-pointer ${
                          extractionPlatform === 'Facebook Marketplace'
                            ? 'bg-blue-50 border-blue-200 dark:bg-blue-950/30 dark:border-blue-900 text-blue-600 dark:text-blue-400'
                            : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        <Facebook className="h-3 w-3" />
                        Facebook
                      </button>
                      <button
                        type="button"
                        onClick={() => setExtractionPlatform('LinkedIn')}
                        className={`py-1.5 px-2.5 rounded-lg border text-[10px] font-black tracking-wide uppercase font-mono flex items-center justify-center gap-1 transition cursor-pointer ${
                          extractionPlatform === 'LinkedIn'
                            ? 'bg-blue-50 border-blue-200 dark:bg-blue-950/30 dark:border-blue-900 text-blue-600 dark:text-blue-400'
                            : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        <Linkedin className="h-3 w-3" />
                        LinkedIn
                      </button>
                      <button
                        type="button"
                        onClick={() => setExtractionPlatform('Other Social / Web Link')}
                        className={`py-1.5 px-2.5 rounded-lg border text-[10px] font-black tracking-wide uppercase font-mono flex items-center justify-center gap-1 transition cursor-pointer ${
                          extractionPlatform === 'Other Social / Web Link'
                            ? 'bg-amber-50 border-amber-200 dark:bg-amber-950/30 dark:border-amber-900 text-amber-600 dark:text-amber-400'
                            : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        <Share2 className="h-3 w-3" />
                        Other Social Link
                      </button>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[10px] font-semibold text-neutral-500 uppercase tracking-wider font-mono">
                        Paste Social Video Link, Reel, Shorts URL or Post Description
                      </label>
                      <textarea
                        rows={3}
                        value={extractionContent}
                        onChange={(e) => setExtractionContent(e.target.value)}
                        placeholder={
                          extractionPlatform === 'TikTok Video / Shop'
                            ? "Paste TikTok video link or description (e.g. 'https://www.tiktok.com/@creator/video/12345678... Trending Wireless Noise-Canceling Earbuds $49')"
                            : extractionPlatform === 'Instagram Reel'
                            ? "Paste Instagram Reel URL or post text (e.g. 'https://www.instagram.com/reel/C123456/ Vintage Denim Jacket $85')"
                            : extractionPlatform === 'YouTube Shorts'
                            ? "Paste YouTube Shorts URL or video link (e.g. 'https://youtube.com/shorts/XYZ12345... Smart Fitness Watch')"
                            : extractionPlatform === 'Facebook Marketplace'
                            ? "Paste Facebook Marketplace description or post link..."
                            : "Paste any social video URL, product page link, or post text..."
                        }
                        className="w-full p-2.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden font-mono"
                      />
                    </div>

                    {extractionError && (
                      <div className="text-[11px] text-red-500 bg-red-50 dark:bg-red-950/20 px-3 py-1.5 rounded-lg border border-red-100 dark:border-red-900/50 flex items-center gap-1.5">
                        <ShieldAlert className="h-3 w-3 shrink-0" />
                        {extractionError}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={isExtracting}
                      onClick={handleExtractProduct}
                      className="w-full py-2 bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-500 hover:to-rose-500 text-white text-xs font-black tracking-wide uppercase font-mono rounded-lg hover:opacity-90 disabled:opacity-50 transition cursor-pointer flex items-center justify-center gap-1.5 shadow-md"
                    >
                      {isExtracting ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Extracting Social Media Video & Details...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5 text-amber-200 fill-amber-200" />
                          Extract Product & Video Link
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}

            {extractionSuccess && (
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5 font-medium">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-500 fill-emerald-500 shrink-0" />
                  Product details & video link successfully extracted from social media!
                </span>
                {videoUrl && (
                  <span className="text-[10px] bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded-full font-mono flex items-center gap-1 shrink-0">
                    <Video className="w-2.5 h-2.5" />
                    Video Form Ready
                  </span>
                )}
              </div>
            )}

            {/* Submit error & success alerts */}
            {submitError && (
              <div className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 p-3 rounded-xl border border-red-200 dark:border-red-900/60 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0 text-red-500" />
                <span>{submitError}</span>
              </div>
            )}
            {submitSuccess && (
              <div className="text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 p-3 rounded-xl border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-emerald-500" />
                <span>{submitSuccess}</span>
              </div>
            )}

            <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400 mb-1">Product Title</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Premium Stoneware Mug"
                    className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400 mb-1">Product Brand</label>
                  <input
                    type="text"
                    required
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="Clay & Co"
                    className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400 mb-1">Department Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                  >
                    <option>Electronics</option>
                    <option>Fashion & Apparel</option>
                    <option>Home & Living</option>
                    <option>Beauty & Wellness</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400 mb-1">Price (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="29.99"
                    className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400 mb-1">Discount (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    placeholder="10"
                    className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400 mb-1">Stock Units</label>
                  <input
                    type="number"
                    required
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    placeholder="45"
                    className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400 mb-1">SKU Code</label>
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="AT-MECH-09"
                    className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden font-mono uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400 mb-1.5">
                  AWS S3 Image Upload (`product_media` table)
                </label>
                <S3ImageUploader
                  productId={editingProduct?.id}
                  onMediaUploaded={(uploadedUrl) => {
                    setImageLink(uploadedUrl);
                  }}
                  onPrimaryImageSelected={(selectedUrl) => {
                    setImageLink(selectedUrl);
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400 mb-1">
                  Primary Thumbnail / Image Link
                </label>
                <input
                  type="text"
                  required
                  value={imageLink}
                  onChange={(e) => setImageLink(e.target.value)}
                  placeholder="/images/anc-headphones.jpg or AWS S3 / HTTPS image URL"
                  className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                    Product Demo Video Link (TikTok, Reels, YouTube Shorts, or direct MP4 link)
                  </label>
                  {videoUrl && (
                    <span className="text-[10px] bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 px-2 py-0.5 rounded-full font-mono flex items-center gap-1 font-semibold">
                      <Video className="w-2.5 h-2.5 text-purple-500" />
                      Social Video Extracted
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://www.tiktok.com/@user/video/... or https://www.youtube.com/embed/... or direct MP4 link"
                  className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400 mb-1">Detailed Description</label>
                <textarea
                  rows={4}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share a complete specifications breakdown of layout, performance metrics, and materials used."
                  className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-2 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 rounded-lg text-xs font-bold text-neutral-700 dark:text-neutral-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-bold text-xs rounded-lg hover:bg-neutral-800 disabled:opacity-50 transition cursor-pointer flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {editingProduct ? 'Updating...' : 'Registering Listing...'}
                    </>
                  ) : (
                    editingProduct ? 'Update Product Details' : 'Register Product Listing'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <BulkProductImportModal
        isOpen={isBulkImportModalOpen}
        sellerId={activeSellerId}
        onClose={() => setIsBulkImportModalOpen(false)}
        onImportComplete={(importedCount) => {
          showToast({
            type: 'success',
            title: 'Bulk Import Complete',
            message: `Imported ${importedCount} product${importedCount === 1 ? '' : 's'} into your catalog.`
          });
          loadSellerProducts();
          try {
            localStorage.setItem('eco_catalog_updated_at', String(Date.now()));
          } catch {}
          window.dispatchEvent(new Event('refresh-products'));
        }}
      />
    </div>
  );
};

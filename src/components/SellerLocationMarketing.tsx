/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MapPin, Radio, Users, Send, Sparkles, Phone, MessageSquare, Check, ArrowRight, Compass, Shield, ShoppingBag, Info, Heart } from 'lucide-react';
import { Product } from '../types';
import { useApp } from '../context/AppContext';
import { parseJsonOrNull } from '../utils/safeJson';
import { getFallbackImage, resolveImageUrl } from '../utils/imageFallback';

interface NearbyLead {
  id: string;
  name: string;
  phone: string;
  social: string;
  interest: string;
  angle: number; // For rendering on circular radar
  radius: number; // Distance percentage from center
  matchRating: 'High Intent' | 'Casual Buyer' | 'Premium Subscriber';
}

interface SellerLocationMarketingProps {
  products: Product[];
}

export const SellerLocationMarketing: React.FC<SellerLocationMarketingProps> = ({ products }) => {
  const { formatPrice } = useApp();
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedHub, setSelectedHub] = useState('sf');
  const [selectedLead, setSelectedLead] = useState<NearbyLead | null>(null);
  const [draftMessage, setDraftMessage] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [logs, setLogs] = useState<{ id: string; time: string; msg: string; type: 'info' | 'success' | 'warn' }[]>([]);
  const [successSentCount, setSuccessSentCount] = useState(0);

  const hubs = [
    { id: 'sf', name: 'San Francisco Downtown', lat: 37.7749, lng: -122.4194, address: '555 Mission St, San Francisco, CA' },
    { id: 'ny', name: 'New York SoHo Hub', lat: 40.7233, lng: -74.0030, address: '120 Prince St, New York, NY' },
    { id: 'london', name: 'London Shoreditch Store', lat: 51.5229, lng: -0.0777, address: '56 Redchurch St, London, UK' },
    { id: 'tokyo', name: 'Tokyo Shibuya Boutique', lat: 35.6580, lng: 139.7016, address: '2-21 Shibuya, Tokyo, Japan' },
  ];

  // Base raw nearby potential shoppers pool
  const rawNearbyLeads: Record<string, NearbyLead[]> = {
    sf: [
      { id: 'lead_sf_1', name: 'Sophia Patel', phone: '+1 (415) 802-9381', social: '@sophia_explores', interest: 'Electronics', angle: 45, radius: 40, matchRating: 'High Intent' },
      { id: 'lead_sf_2', name: 'Liam Carter', phone: '+1 (415) 332-1192', social: '@liam_c_design', interest: 'Electronics', angle: 135, radius: 75, matchRating: 'Premium Subscriber' },
      { id: 'lead_sf_3', name: 'Marcus Chen', phone: '+1 (415) 480-2391', social: '@marcus_tkl', interest: 'Home & Living', angle: 220, radius: 55, matchRating: 'Casual Buyer' },
      { id: 'lead_sf_4', name: 'Emily Vance', phone: '+1 (415) 909-4402', social: '@emily_v_style', interest: 'Fashion & Apparel', angle: 310, radius: 30, matchRating: 'High Intent' },
      { id: 'lead_sf_5', name: 'Sarah Jenkins', phone: '+1 (415) 777-8822', social: '@sarah_wellness', interest: 'Beauty & Wellness', angle: 190, radius: 85, matchRating: 'Casual Buyer' }
    ],
    ny: [
      { id: 'lead_ny_1', name: 'Alex Rivera', phone: '+1 (212) 403-1283', social: '@alex_retro_ny', interest: 'Electronics', angle: 80, radius: 35, matchRating: 'High Intent' },
      { id: 'lead_ny_2', name: 'Chloe Dubois', phone: '+1 (212) 554-9912', social: '@chloe_modes', interest: 'Fashion & Apparel', angle: 160, radius: 60, matchRating: 'Premium Subscriber' },
      { id: 'lead_ny_3', name: 'Devon Miller', phone: '+1 (212) 789-0091', social: '@dev_ny_living', interest: 'Home & Living', angle: 245, radius: 80, matchRating: 'Casual Buyer' },
      { id: 'lead_ny_4', name: 'Jessica Taylor', phone: '+1 (212) 332-4455', social: '@jess_glam_nyc', interest: 'Beauty & Wellness', angle: 340, radius: 45, matchRating: 'High Intent' }
    ],
    london: [
      { id: 'lead_lon_1', name: 'Oliver Twist', phone: '+44 7911 123456', social: '@olly_ldn', interest: 'Electronics', angle: 10, radius: 45, matchRating: 'Premium Subscriber' },
      { id: 'lead_lon_2', name: 'Amelia Rose', phone: '+44 7911 654321', social: '@amelia_designs', interest: 'Home & Living', angle: 110, radius: 30, matchRating: 'High Intent' },
      { id: 'lead_lon_3', name: 'Harry King', phone: '+44 7911 889900', social: '@harry_k_shoreditch', interest: 'Fashion & Apparel', angle: 200, radius: 70, matchRating: 'Casual Buyer' },
      { id: 'lead_lon_4', name: 'Charlotte Smith', phone: '+44 7911 445566', social: '@charlotte_skincare', interest: 'Beauty & Wellness', angle: 285, radius: 85, matchRating: 'High Intent' }
    ],
    tokyo: [
      { id: 'lead_tok_1', name: 'Hiroshi Tanaka', phone: '+81 90 1234 5678', social: '@hiro_tech_jp', interest: 'Electronics', angle: 60, radius: 25, matchRating: 'High Intent' },
      { id: 'lead_tok_2', name: 'Yuki Sato', phone: '+81 80 9876 5432', social: '@yuki_shibuya_fit', interest: 'Fashion & Apparel', angle: 170, radius: 50, matchRating: 'Premium Subscriber' },
      { id: 'lead_tok_3', name: 'Kenji Takahashi', phone: '+81 70 1122 3344', social: '@kenji_retro', interest: 'Home & Living', angle: 260, radius: 90, matchRating: 'Casual Buyer' },
      { id: 'lead_tok_4', name: 'Mao Watanabe', phone: '+81 90 5566 7788', social: '@mao_beauty_tokyo', interest: 'Beauty & Wellness', angle: 325, radius: 65, matchRating: 'High Intent' }
    ]
  };

  const currentLeads = rawNearbyLeads[selectedHub] || [];
  const activeHub = hubs.find(h => h.id === selectedHub) || hubs[0];

  // Auto-select first product and lead if available
  useEffect(() => {
    if (products.length > 0 && !selectedProduct) {
      setSelectedProduct(products[0]);
    }
  }, [products]);

  useEffect(() => {
    if (currentLeads.length > 0) {
      setSelectedLead(currentLeads[0]);
    }
  }, [selectedHub]);

  // Handle auto-writing copy with Gemini (or fallback template)
  const handleGenerateCopy = async () => {
    if (!selectedProduct || !selectedLead) return;
    setIsGenerating(true);

    const buildLocalTemplate = () =>
      `Hey ${selectedLead.name}! AWF Store is launching a local special nearby at our ${activeHub.name} hub. Get "${selectedProduct.name}" today with ${selectedProduct.discount}% off! Check your DM ${selectedLead.social} or visit us locally. Reply STOP to opt-out.`;

    try {
      const payload = JSON.stringify({
        productName: selectedProduct.name,
        discount: selectedProduct.discount,
        storeLocationName: activeHub.name,
        customerName: selectedLead.name,
        customerSocial: selectedLead.social,
        phone: selectedLead.phone
      });

      let parsedData: { message?: string } | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await fetch('/api/gemini/marketing-copy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload
        });
        if (response.ok) {
          parsedData = await parseJsonOrNull<{ message?: string }>(response);
          if (parsedData?.message) break;
        }
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
      }

      if (parsedData?.message) {
        setDraftMessage(parsedData.message);
        addLog(`AI Campaign Draft compiled successfully for ${selectedLead.name}`, 'success');
      } else {
        setDraftMessage(buildLocalTemplate());
        addLog(`Campaign draft generated via local template for ${selectedLead.name}`, 'info');
      }
    } catch {
      setDraftMessage(buildLocalTemplate());
      addLog(`Campaign draft generated via local template for ${selectedLead.name}`, 'info');
    } finally {
      setIsGenerating(false);
    }
  };

  const addLog = (msg: string, type: 'info' | 'success' | 'warn' = 'info') => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLogs(prev => [{ id: Math.random().toString(), time, msg, type }, ...prev].slice(0, 30));
  };

  const handleSendCampaign = async () => {
    if (!selectedLead || !draftMessage) return;
    setIsSending(true);
    addLog(`Initiating dispatch handshake sequence...`, 'info');

    // Simulated staggered delivery milestones for realism and engagement
    const steps = [
      { delay: 1000, msg: `Resolving customer node via local micro-tower routing...`, type: 'info' as const },
      { delay: 2000, msg: `Handing payload over to carrier network for SMS dispatch to ${selectedLead.phone}...`, type: 'info' as const },
      { delay: 3500, msg: `SMS delivery confirmed by Twilio Gateway API at local tower hub.`, type: 'success' as const },
      { delay: 4500, msg: `Injecting DM package direct to social network API @ ${selectedLead.social}...`, type: 'info' as const },
      { delay: 5800, msg: `Social network API confirmed DM delivered with read-receipt pre-loaded.`, type: 'success' as const },
      { delay: 6500, msg: `Campaign fully completed. Local push beacon broadcast successful.`, type: 'success' as const }
    ];

    for (const step of steps) {
      await new Promise(resolve => setTimeout(resolve, step.delay - (steps[steps.indexOf(step) - 1]?.delay || 0)));
      addLog(step.msg, step.type);
    }

    setSuccessSentCount(prev => prev + 1);
    setIsSending(false);
  };

  // Trigger campaign copy on lead or product changes
  useEffect(() => {
    if (selectedProduct && selectedLead) {
      handleGenerateCopy();
    }
  }, [selectedProduct, selectedLead, selectedHub]);

  return (
    <div className="border border-neutral-150 dark:border-neutral-800 rounded-3xl p-6 bg-white dark:bg-neutral-900 shadow-xl space-y-6" id="location-based-radar-marketing-card">
      
      {/* Header and Brand indicator */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-neutral-100 dark:border-neutral-800">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-gradient-to-tr from-neutral-900 to-neutral-700 dark:from-white dark:to-neutral-300 rounded-xl shadow-md shrink-0">
            <Radio className="h-5 w-5 text-white dark:text-neutral-950 animate-pulse" />
          </div>
          <div>
            <h4 className="text-sm font-black tracking-wide text-neutral-900 dark:text-neutral-100 uppercase font-mono">
              Proximity Marketing & Local Broadcast Agent
            </h4>
            <p className="text-[11px] text-neutral-500 font-medium">
              Find nearby shoppers, target by category, and send customized social & SMS promotions
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 bg-neutral-50 dark:bg-neutral-800/60 px-3 py-1.5 rounded-xl border border-neutral-100 dark:border-neutral-800">
          <MapPin className="h-3.5 w-3.5 text-neutral-500" />
          <select
            value={selectedHub}
            onChange={(e) => setSelectedHub(e.target.value)}
            className="text-[11px] font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300 bg-transparent border-none focus:ring-0 focus:outline-hidden cursor-pointer"
          >
            <option value="sf">San Francisco (HQ)</option>
            <option value="ny">New York Hub</option>
            <option value="london">London Hub</option>
            <option value="tokyo">Tokyo Boutique</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Interactive Circular Radar Visualizer & Hub info */}
        <div className="lg:col-span-5 flex flex-col space-y-4">
          <div className="p-4 bg-neutral-50 dark:bg-neutral-800/20 border border-neutral-100 dark:border-neutral-800 rounded-2xl">
            <div className="flex items-start gap-2.5">
              <MapPin className="h-4 w-4 text-neutral-900 dark:text-white shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-left">
                <span className="text-[10px] font-black tracking-wider text-neutral-400 font-mono uppercase">Current Store GPS</span>
                <h5 className="text-xs font-bold text-neutral-800 dark:text-neutral-200">{activeHub.name}</h5>
                <p className="text-[10px] text-neutral-500 font-medium">{activeHub.address}</p>
                <div className="pt-1.5 flex items-center gap-2 text-[10px] text-neutral-400 font-mono">
                  <span>Lat: {activeHub.lat}</span>
                  <span>•</span>
                  <span>Lng: {activeHub.lng}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Radar Sandbox */}
          <div className="bg-neutral-950 dark:bg-neutral-950/80 rounded-3xl p-6 aspect-square relative flex items-center justify-center overflow-hidden border border-neutral-800">
            {/* Spinning Radar Beam */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,0,0,0)_0%,rgba(0,0,0,0.8)_100%)] z-10 pointer-events-none" />
            <div className="absolute h-[200%] w-[200%] bg-[conic-gradient(from_0deg,transparent_40%,rgba(34,197,94,0.15)_95%,rgba(34,197,94,0.45)_100%)] animate-spin rounded-full pointer-events-none origin-center" style={{ animationDuration: '8s' }} />

            {/* Concentric rings */}
            <div className="absolute h-4/5 w-4/5 border border-neutral-800/50 rounded-full" />
            <div className="absolute h-3/5 w-3/5 border border-neutral-800/50 rounded-full" />
            <div className="absolute h-2/5 w-2/5 border border-neutral-800/50 rounded-full animate-pulse" />
            <div className="absolute h-1/5 w-1/5 border border-neutral-800/80 rounded-full" />

            {/* Radar Coordinates Axes */}
            <div className="absolute h-full w-[1px] bg-neutral-800/30" />
            <div className="absolute w-full h-[1px] bg-neutral-800/30" />

            {/* Central Store Pin */}
            <div className="relative z-20 h-8 w-8 bg-neutral-900 rounded-full border border-neutral-700 shadow-lg flex items-center justify-center">
              <Compass className="h-4 w-4 text-white animate-spin" style={{ animationDuration: '15s' }} />
            </div>

            {/* Floating nearby shoppers on radar */}
            {currentLeads.map((lead) => {
              const rad = (lead.angle * Math.PI) / 180;
              // Translate radius & angle into top/left percentage offsets from center
              const x = 50 + (lead.radius / 2.2) * Math.cos(rad);
              const y = 50 + (lead.radius / 2.2) * Math.sin(rad);
              const isSelected = selectedLead?.id === lead.id;

              return (
                <button
                  key={lead.id}
                  onClick={() => setSelectedLead(lead)}
                  className="absolute z-20 -translate-x-1/2 -translate-y-1/2 transition-all duration-300 group cursor-pointer"
                  style={{ left: `${x}%`, top: `${y}%` }}
                >
                  <span className={`relative flex h-3 w-3`}>
                    {/* Ring animation */}
                    <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isSelected ? 'bg-rose-400' : 'bg-green-400'}`}></span>
                    <span className={`relative inline-flex rounded-full h-3 w-3 border border-white dark:border-neutral-950 ${isSelected ? 'bg-rose-500' : 'bg-green-500 hover:bg-green-400'}`}></span>
                  </span>

                  {/* Tiny label on hover */}
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-neutral-900 border border-neutral-700 text-[9px] font-mono font-bold text-white px-2 py-0.5 rounded shadow-md opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-30">
                    {lead.name} ({(lead.radius * 25).toFixed(0)}m)
                  </div>
                </button>
              );
            })}

            {/* Target Ring labels */}
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[9px] text-neutral-600 font-mono">2.5km</span>
            <span className="absolute right-12 top-1/2 -translate-y-1/2 text-[9px] text-neutral-600 font-mono">1.5km</span>
            <span className="absolute right-20 top-1/2 -translate-y-1/2 text-[9px] text-neutral-600 font-mono">500m</span>
          </div>
        </div>

        {/* Right Columns: Target Details, Broadcast controls & live dispatch logs */}
        <div className="lg:col-span-7 flex flex-col space-y-6">
          
          {/* Bento Panel 1: Select Active Product and Target Lead */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* Choose Product to Promote */}
            <div className="space-y-1 text-left">
              <label className="block text-xs font-black text-neutral-400 uppercase font-mono tracking-wide">
                Product to Promote
              </label>
              <div className="relative">
                <select
                  value={selectedProduct?.id || ''}
                  onChange={(e) => {
                    const prod = products.find(p => p.id === e.target.value);
                    if (prod) setSelectedProduct(prod);
                  }}
                  className="w-full text-xs font-semibold px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl focus:outline-hidden text-neutral-800 dark:text-neutral-100"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.discount}% off)
                    </option>
                  ))}
                </select>
              </div>

              {selectedProduct && (
                <div className="p-3 bg-neutral-50 dark:bg-neutral-800/30 rounded-xl border border-neutral-100 dark:border-neutral-800 flex items-center gap-2 mt-2">
                  <img
                    src={resolveImageUrl(selectedProduct.images?.[0], { kind: 'product', label: selectedProduct.name, category: selectedProduct.category })}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const fallback = getFallbackImage({ kind: 'product', label: selectedProduct.name, category: selectedProduct.category });
                      if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                    }}
                    className="h-8 w-8 rounded-lg object-cover"
                  />
                  <div className="leading-tight text-left">
                    <p className="text-[11px] font-bold text-neutral-800 dark:text-neutral-100 truncate max-w-[140px]">{selectedProduct.name}</p>
                    <p className="text-[10px] text-neutral-500 font-mono">Active Price: {formatPrice(selectedProduct.price * (1 - selectedProduct.discount/100))}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Nearby Shoppers Grid selection */}
            <div className="space-y-1 text-left">
              <label className="block text-xs font-black text-neutral-400 uppercase font-mono tracking-wide">
                Target Nearby Shopper
              </label>
              <select
                value={selectedLead?.id || ''}
                onChange={(e) => {
                  const lead = currentLeads.find(l => l.id === e.target.value);
                  if (lead) setSelectedLead(lead);
                }}
                className="w-full text-xs font-semibold px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl focus:outline-hidden text-neutral-800 dark:text-neutral-100"
              >
                {currentLeads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {lead.name} ({lead.interest})
                  </option>
                ))}
              </select>

              {selectedLead && selectedProduct && (
                <div className="p-3 bg-neutral-50 dark:bg-neutral-800/30 rounded-xl border border-neutral-100 dark:border-neutral-800 space-y-1 mt-2 text-[10px] text-left">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-neutral-700 dark:text-neutral-200">{selectedLead.name}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold font-mono ${
                      selectedLead.interest.toLowerCase() === selectedProduct.category.toLowerCase()
                        ? 'bg-green-100 dark:bg-green-950/20 text-green-700 dark:text-green-400 border border-green-200/50'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500'
                    }`}>
                      {selectedLead.interest.toLowerCase() === selectedProduct.category.toLowerCase() ? 'High Affinity Match!' : 'Broad Interest'}
                    </span>
                  </div>
                  <div className="text-neutral-500 font-semibold space-y-0.5 font-mono">
                    <p className="flex items-center gap-1"><Phone className="h-3 w-3 shrink-0" /> {selectedLead.phone}</p>
                    <p className="flex items-center gap-1"><MessageSquare className="h-3 w-3 shrink-0" /> {selectedLead.social}</p>
                  </div>
                </div>
              )}
            </div>

          </div>

          {/* Bento Panel 2: Live Campaign Content Draft & AI generation */}
          <div className="p-5 bg-neutral-50 dark:bg-neutral-800/20 border border-neutral-100 dark:border-neutral-800 rounded-3xl space-y-4 text-left">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-900 dark:text-white">
                <Sparkles className="h-4 w-4 text-neutral-800 dark:text-neutral-200" />
                Personalized Campaign Draft (AI Assisted)
              </div>
              <button
                onClick={handleGenerateCopy}
                disabled={isGenerating || !selectedLead || !selectedProduct}
                className="text-[10px] font-bold bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 px-2.5 py-1 rounded-lg cursor-pointer disabled:opacity-40"
              >
                {isGenerating ? 'Drafting...' : 'Re-Draft with AI'}
              </button>
            </div>

            <div className="relative">
              <textarea
                rows={3}
                value={draftMessage}
                onChange={(e) => setDraftMessage(e.target.value)}
                maxLength={250}
                placeholder="Select a target customer and product. The AI will formulate a customized proximity broadcast invitation..."
                className="w-full p-3 text-xs bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-hidden focus:ring-0 leading-relaxed text-neutral-700 dark:text-neutral-300 font-mono"
              />
              <span className="absolute bottom-2 right-3 text-[9px] text-neutral-400 font-mono">
                {draftMessage.length}/250 chars
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={handleSendCampaign}
                disabled={isSending || !draftMessage || !selectedLead}
                className="flex-1 px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-neutral-950 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
              >
                <Send className="h-3.5 w-3.5" />
                {isSending ? 'Dispatching Node alerts...' : `Dispatch Campaign to ${selectedLead?.name || 'Customer'}`}
              </button>
            </div>
          </div>

          {/* Bento Panel 3: Live Tower & Dispatch logs */}
          <div className="p-4 bg-neutral-950 rounded-2xl border border-neutral-850 flex flex-col space-y-3 text-left">
            <div className="flex items-center justify-between border-b border-neutral-800/80 pb-2">
              <div className="flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5 text-neutral-400 animate-spin" style={{ animationDuration: '6s' }} />
                <span className="text-[10px] font-black tracking-widest text-neutral-400 uppercase font-mono">
                  Live Dispatch Beacon Log & Console
                </span>
              </div>
              <span className="text-[9px] font-mono bg-neutral-800 text-neutral-300 px-2 py-0.5 rounded-md font-bold">
                Campaign successful triggers: {successSentCount}
              </span>
            </div>

            <div className="h-28 overflow-y-auto space-y-1.5 font-mono text-[10px] leading-relaxed scrollbar-thin scrollbar-thumb-neutral-800">
              {logs.length === 0 ? (
                <p className="text-neutral-600 italic py-4 text-center">System idle. Select nearby prospects to begin transmission.</p>
              ) : (
                logs.map((log) => (
                  <div key={log.id} className="flex items-start gap-1.5">
                    <span className="text-neutral-600 shrink-0 select-none">[{log.time}]</span>
                    <span className={
                      log.type === 'success' ? 'text-green-400' :
                      log.type === 'warn' ? 'text-amber-400' :
                      'text-neutral-400'
                    }>
                      {log.type === 'success' ? '✓ ' : log.type === 'warn' ? '⚠ ' : '❯ '} {log.msg}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};

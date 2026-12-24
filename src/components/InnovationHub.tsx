/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import { 
  Sparkles, Mic, Send, Volume2, Bot, Video, Smartphone, Compass, Users, 
  Percent, Trophy, Calendar, RotateCcw, MapPin, TrendingDown, Trash2, 
  Heart, Share2, CheckCircle2, Activity, Info, Coins, Award, ShoppingBag, 
  Shuffle, Search, Lock, Plus, Minus, Check, ExternalLink, ChevronRight, 
  Clock, ShieldCheck, Eye, Gift, HeartHandshake, Box, Map, Copy,
  Cpu, Zap, Server, Sliders, Film
} from 'lucide-react';
import { OmniVideoGenerator } from './OmniVideoGenerator';
import { parseJsonOrNull, parseJsonOrThrow } from '../utils/safeJson';
import { BUNDLED_IMAGES, getFallbackImage, makeAvatarDataUri, resolveImageUrl } from '../utils/imageFallback';
import { getCachedCatalogProducts } from '../data/fallbackCatalog';

export const InnovationHub: React.FC = () => {
  const { 
    user, 
    cart, 
    addToCart, 
    wishlist, 
    toggleWishlist, 
    currency, 
    formatPrice, 
    setView,
    currentView,
    isSellerLive,
    liveStreamProduct,
    liveStreamComments,
    addLiveComment,
    bargainOffers,
    setBargainOffers,
    addBargainOffer,
    addBargainComment,
    updateBargainStatus,
    showToast
  } = useApp();

  // Catalog products
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  const loadProducts = useCallback(async (isCancelled?: () => boolean, attempts = 3, delayMs = 500) => {
    for (let i = 0; i < attempts; i++) {
      if (isCancelled?.()) return;
      try {
        const res = await fetch('/api/products?limit=500&sortBy=newest', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await parseJsonOrNull<{ items?: Product[] }>(res);
        if (!data || !Array.isArray(data.items)) throw new Error('Invalid JSON response');
        if (!isCancelled?.()) {
          setProducts(data.items.length > 0 ? data.items : getCachedCatalogProducts());
          setLoadingProducts(false);
        }
        return;
      } catch (err: any) {
        if (isCancelled?.()) return;
        if (i === attempts - 1) {
          console.warn('Could not load products for Innovation Hub after retries, using fallback catalog:', err?.message || err);
          if (!isCancelled?.()) {
            setProducts(getCachedCatalogProducts());
            setLoadingProducts(false);
          }
        } else {
          await new Promise((r) => setTimeout(r, delayMs * (i + 1)));
        }
      }
    }
  }, []);

  // Load products for local dropdowns, recommendations, comparison on mount, view entry, and user switch
  useEffect(() => {
    if (currentView !== 'copilot' && products.length > 0) return;
    let cancelled = false;
    loadProducts(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [currentView, user?.id, loadProducts]);

  // Live refresh when sellers add/edit/delete products or stock updates
  useEffect(() => {
    const handleRefresh = () => loadProducts();
    window.addEventListener('refresh-products', handleRefresh);
    return () => window.removeEventListener('refresh-products', handleRefresh);
  }, [loadProducts]);

  // Tabs structure
  const categories = [
    { id: 'ai', name: 'AI Copilot & Intelligence', icon: Sparkles },
    { id: 'interactive', name: 'Immersive Experience', icon: Smartphone },
    { id: 'gamification', name: 'Deals & Rewards', icon: Trophy },
    { id: 'social', name: 'Social & Group Buying', icon: Users },
    { id: 'smart', name: 'Smart E-Commerce', icon: Activity },
  ];

  const [activeCategory, setActiveCategory] = useState('ai');
  const [activeSubTab, setActiveSubTab] = useState('assistant');

  // Sub-tabs list corresponding to features
  const subTabs: Record<string, { id: string; name: string; desc: string; icon: any }[]> = {
    ai: [
      { id: 'veo-video', name: 'OmniRouter Video Studio', desc: 'Generate multi-model commercial videos via OmniRouter & Alternate Engine', icon: Film },
      { id: 'nvidia-vultr', name: 'NVIDIA Vultr AI Engine', desc: 'Llama 3.1 70B & Nemotron GPU inference shopping & bundle curator', icon: Cpu },
      { id: 'assistant', name: 'AI Shopping Copilot', desc: 'Find gifts & items with smart conversational AI', icon: Sparkles },
      { id: 'voice', name: 'Voice-Activated Shopping', desc: 'Search and checkout hands-free', icon: Mic },
      { id: 'summary', name: 'AI Review Synthesizer', desc: 'Instantly view automated reviews pros & cons', icon: Bot },
      { id: 'compare', name: 'AI Product Matcher', desc: 'Side-by-side comparison & expert verdict', icon: Shuffle },
    ],
    interactive: [
      { id: 'live', name: 'Live Video Stream', desc: 'Demonstrate items with simulated live buyouts', icon: Video },
      { id: 'ar', name: 'AR Room Designer', desc: 'Pre-visualize products inside your room mockup', icon: Smartphone },
      { id: 'size', name: 'AI Fit & Size Predictor', desc: 'Calculate perfect sizes based on shape', icon: Eye },
      { id: 'track', name: 'Real-Time Map Tracker', desc: 'Live SVG route tracking from center to home', icon: Map },
    ],
    gamification: [
      { id: 'deal', name: 'Daily Mystery Wheel', desc: 'Spin-to-win discount codes and vouchers', icon: Gift },
      { id: 'rewards', name: 'Loyalty Tiers & Points', desc: 'Daily check-ins, badges & coupon redemptions', icon: Coins },
      { id: 'alerts', name: 'Smart Price Drop Watch', desc: 'Historical trends & automatic discount alerts', icon: TrendingDown },
    ],
    social: [
      { id: 'group', name: 'Group Buying Circles', desc: 'Co-buy with friends to unlock 20% discounts', icon: Users },
      { id: 'social-feed', name: 'Creator Lookbook Feed', desc: 'Shop direct curated sets from top style makers', icon: Compass },
      { id: 'referral', name: 'Referral & Commission', desc: 'Generate affiliate links and track cash earnings', icon: HeartHandshake },
    ],
    smart: [
      { id: 'reorder', name: '1-Click Essentials Reorder', desc: 'Instantly restock regular daily groceries', icon: ShoppingBag },
      { id: 'subscribe', name: 'Subscribe & Save Plus', desc: 'Setup recurring deliveries to shave off 10%', icon: Calendar },
      { id: 'eco', name: 'Eco Carbon Score', desc: 'Green ratings and eco-conscious replacements', icon: Box },
      { id: 'fast', name: 'Express One-Tap Pay', desc: 'Instant preferences auto-fill with saved credentials', icon: ShieldCheck },
    ]
  };

  // Adjust active subtab when main category changes
  const handleCategoryChange = (catId: string) => {
    setActiveCategory(catId);
    setActiveSubTab(subTabs[catId][0].id);
  };

  // State utilities & state engines for the 20 features

  // 0. NVIDIA Vultr AI Inference Engine States
  const [vultrStatus, setVultrStatus] = useState<any>(null);
  const [vultrModel, setVultrModel] = useState('meta/llama-3.1-70b-instruct');
  const [vultrPrompt, setVultrPrompt] = useState('');
  const [vultrOutput, setVultrOutput] = useState('');
  const [vultrLoading, setVultrLoading] = useState(false);
  
  // Bundle Stylist States
  const [vultrOccasion, setVultrOccasion] = useState('Minimalist Tech Workstation');
  const [vultrBudget, setVultrBudget] = useState('300');
  const [vultrBundle, setVultrBundle] = useState<any>(null);
  const [vultrBundleLoading, setVultrBundleLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/vultr-inference/status')
      .then(res => (res.ok ? parseJsonOrNull(res) : null))
      .then(data => {
        if (!cancelled && data) setVultrStatus(data);
      })
      .catch(err => {
        if (cancelled) return;
        console.warn('Vultr status check skipped:', err?.message || err);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRunVultrInference = async (promptText?: string) => {
    const textToRun = promptText || vultrPrompt;
    if (!textToRun.trim()) return;

    setVultrLoading(true);
    try {
      const res = await fetch('/api/vultr-inference/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: textToRun,
          model: vultrModel
        })
      });
      const data = await parseJsonOrThrow<{ reply?: string }>(res, 'Vultr inference unavailable');
      setVultrOutput(data.reply || 'No response returned.');
    } catch (err) {
      console.error('Vultr inference error:', err);
      setVultrOutput('Error connecting to NVIDIA Vultr Inference serverless node.');
    } finally {
      setVultrLoading(false);
    }
  };

  const handleGenerateVultrBundle = async () => {
    setVultrBundleLoading(true);
    try {
      const res = await fetch('/api/vultr-inference/stylist-bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          occasion: vultrOccasion,
          budget: Number(vultrBudget) || 250
        })
      });
      const data = await parseJsonOrNull(res);
      if (data) setVultrBundle(data);
    } catch (err) {
      console.error('Vultr bundle error:', err);
    } finally {
      setVultrBundleLoading(false);
    }
  };
  
  // 1. AI Shopping Assistant
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'model'; content: string }[]>([
    { role: 'model', content: 'Hi there! I am your AWF E-Commerce Copilot. Ask me to find products matching your mood, an occasion, or a budget! For example: "I need a birthday gift under ₹1,000" or "Compare premium audio gear".' }
  ]);
  const [isTyping, setIsTyping] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, isTyping]);

  const handleSendChat = async (inputStr: string) => {
    const textToSend = inputStr.trim();
    if (!textToSend) return;

    setChatHistory(prev => [...prev, { role: 'user', content: textToSend }]);
    setChatInput('');
    setIsTyping(true);

    try {
      const response = await fetch('/api/gemini/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'chat',
          message: textToSend,
          chatHistory: chatHistory.slice(-6) // Send recent context
        })
      });
      const data = await parseJsonOrThrow<{ message?: string }>(response, 'Copilot unavailable');
      setChatHistory(prev => [...prev, { role: 'model', content: data.message || "I'm ready to help you shop!" }]);
    } catch (err) {
      console.error('Chat error:', err);
      setChatHistory(prev => [...prev, { role: 'model', content: "It seems my digital connection is fluttering, but I'm here. You can explore the direct departments or play with our smart tools below!" }]);
    } finally {
      setIsTyping(false);
    }
  };

  // 2. Voice Shopping
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceQuery, setVoiceQuery] = useState('');
  const [voiceStatus, setVoiceStatus] = useState('Tap the microphone to speak');
  const [voiceMatches, setVoiceMatches] = useState<Product[]>([]);

  const handleStartVoice = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      // Simulate Voice recognition if browser doesn't support Web Speech API
      setVoiceRecording(true);
      setVoiceStatus('Listening with high-care neural audio...');
      setTimeout(() => {
        const simulatedQueries = ['headphones', 'keyboard', 'wallet', 'mug', 'serum'];
        const randomQuery = simulatedQueries[Math.floor(Math.random() * simulatedQueries.length)];
        setVoiceQuery(randomQuery);
        setVoiceRecording(false);
        setVoiceStatus(`Recognized: "${randomQuery}"`);
        // Filter catalog
        const matches = products.filter(p => p.name.toLowerCase().includes(randomQuery) || p.category.toLowerCase().includes(randomQuery));
        setVoiceMatches(matches);
      }, 2500);
      return;
    }

    const rec = new SpeechRecognition();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      setVoiceRecording(true);
      setVoiceStatus('Listening carefully...');
      setVoiceQuery('');
    };

    rec.onerror = (e: any) => {
      console.error(e);
      setVoiceRecording(false);
      setVoiceStatus('Speech recognition failed. Type to search or retry.');
    };

    rec.onend = () => {
      setVoiceRecording(false);
    };

    rec.onresult = (event: any) => {
      const resultText = event.results[0][0].transcript;
      setVoiceQuery(resultText);
      setVoiceStatus(`Searching for: "${resultText}"`);
      // Find matches
      const queryLower = resultText.toLowerCase();
      const matches = products.filter(p => 
        p.name.toLowerCase().includes(queryLower) || 
        p.category.toLowerCase().includes(queryLower) ||
        p.brand.toLowerCase().includes(queryLower)
      );
      setVoiceMatches(matches);
    };

    rec.start();
  };

  // 3. AI Review Summary
  const [summaryProduct, setSummaryProduct] = useState<Product | null>(null);
  const [reviewSummary, setReviewSummary] = useState<string | null>(null);
  const [summaryPros, setSummaryPros] = useState<string[]>([]);
  const [summaryCons, setSummaryCons] = useState<string[]>([]);
  const [loadingSummary, setLoadingSummary] = useState(false);

  useEffect(() => {
    if (products.length > 0) {
      setSummaryProduct((prev) => (prev ? products.find(p => p.id === prev.id) || products[0] : products[0]));
    }
  }, [products]);

  const handleGenerateReviewSummary = async () => {
    if (!summaryProduct) return;
    setLoadingSummary(true);
    setReviewSummary(null);
    setSummaryPros([]);
    setSummaryCons([]);

    try {
      const res = await fetch('/api/gemini/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'summarize-reviews',
          product: summaryProduct
        })
      });
      const data = await parseJsonOrNull<{ summary?: string; pros?: string[]; cons?: string[] }>(res);
      if (data) {
        setReviewSummary(data.summary || null);
        setSummaryPros(data.pros || []);
        setSummaryCons(data.cons || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingSummary(false);
    }
  };

  // 4. AI Product Comparison
  const [compareA, setCompareA] = useState<Product | null>(null);
  const [compareB, setCompareB] = useState<Product | null>(null);
  const [compareVerdict, setCompareVerdict] = useState<string | null>(null);
  const [loadingVerdict, setLoadingVerdict] = useState(false);

  useEffect(() => {
    if (products.length > 1) {
      setCompareA((prev) => (prev ? products.find(p => p.id === prev.id) || products[0] : products[0]));
      setCompareB((prev) => (prev ? products.find(p => p.id === prev.id) || products[1] : products[1]));
    }
  }, [products]);

  const handleGetVerdict = async () => {
    if (!compareA || !compareB) return;
    setLoadingVerdict(true);
    setCompareVerdict(null);

    try {
      const res = await fetch('/api/gemini/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'compare',
          productsToCompare: [compareA, compareB]
        })
      });
      const data = await parseJsonOrThrow<{ verdict?: string }>(res, 'Comparison unavailable');
      setCompareVerdict(data.verdict || null);
    } catch (err) {
      console.error(err);
      setCompareVerdict("Both products represent high-end craft within their specific budgets.");
    } finally {
      setLoadingVerdict(false);
    }
  };

  // 5. Live Video Shopping Simulator
  const [liveHearts, setLiveHearts] = useState<number[]>([]);
  const [liveComments, setLiveComments] = useState<{ id: number; name: string; text: string; avatar: string }[]>([
    { id: 1, name: 'Siddharth M.', text: 'Is the wireless latency really zero?', avatar: makeAvatarDataUri('Siddharth M.') },
    { id: 2, name: 'Riya Sen', text: 'Stunning industrial design! Looks so rich.', avatar: makeAvatarDataUri('Riya Sen') },
  ]);
  const [commentInput, setCommentInput] = useState('');
  const [liveShowcaseProduct, setLiveShowcaseProduct] = useState<Product | null>(null);

  const activeLiveShowcaseProduct = isSellerLive ? liveStreamProduct : liveShowcaseProduct;
  const activeLiveComments = isSellerLive ? liveStreamComments : liveComments;

  useEffect(() => {
    if (products.length > 0) {
      setLiveShowcaseProduct((prev) => (prev ? products.find(p => p.id === prev.id) || products[0] : products[0]));
    }
  }, [products]);

  // Rolling comments simulation (only when seller is NOT live)
  useEffect(() => {
    if (isSellerLive) return;

    const commentators = [
      { name: 'Kunal G.', text: 'Just completed a Group Buy checkout on this!', avatar: makeAvatarDataUri('Kunal G.') },
      { name: 'Anya V.', text: 'How long does the battery last in ANC mode?', avatar: makeAvatarDataUri('Anya V.') },
      { name: 'David H.', text: 'The wood finishes on this mug are incredible!', avatar: makeAvatarDataUri('David H.') },
      { name: 'Preeti S.', text: 'Does it have a global replacement warranty?', avatar: makeAvatarDataUri('Preeti S.') }
    ];

    const timer = setInterval(() => {
      const randomUser = commentators[Math.floor(Math.random() * commentators.length)];
      setLiveComments(prev => [
        ...prev.slice(-8), // Keep last 9
        { id: Date.now(), name: randomUser.name, text: randomUser.text, avatar: randomUser.avatar }
      ]);
    }, 4500);

    return () => clearInterval(timer);
  }, [isSellerLive]);

  const sendComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentInput.trim()) return;

    const newComment = {
      id: Date.now(),
      name: user?.name || 'Guest Explorer',
      text: commentInput,
      avatar: resolveImageUrl(user?.avatar, { kind: 'avatar', label: user?.name || 'Guest Explorer' })
    };

    if (isSellerLive) {
      addLiveComment(newComment);
    } else {
      setLiveComments(prev => [
        ...prev,
        newComment
      ]);
    }
    setCommentInput('');
  };

  const triggerHeart = () => {
    setLiveHearts(prev => [...prev, Date.now()]);
    setTimeout(() => {
      setLiveHearts(prev => prev.slice(1));
    }, 1500);
  };

  // Bargain Channel Live States
  const [bargainTab, setBargainTab] = useState<'chat' | 'bargain'>('chat');
  const [bargainPriceInput, setBargainPriceInput] = useState('');
  const [bargainChatInput, setBargainChatInput] = useState('');

  const submitBargain = () => {
    const activeProduct = activeLiveShowcaseProduct;
    if (!activeProduct) return;
    const bid = Number(bargainPriceInput);
    if (isNaN(bid) || bid <= 0) {
      showToast({ type: 'warning', title: 'Invalid Offer', message: 'Please enter a valid bargaining price.' });
      return;
    }
    addBargainOffer(activeProduct.id, activeProduct.name, activeProduct.price, bid);
    setBargainPriceInput('');

    // If the seller is NOT live, simulate automated merchant response
    if (!isSellerLive) {
      setTimeout(() => {
        // Find newly added offer
        setBargainOffers(currentOffers => {
          const userOffer = currentOffers.find(o => o.productId === activeProduct.id && (o.userId === user?.id || o.userId === 'guest'));
          if (userOffer) {
            // Send analyzing message
            const updated = currentOffers.map(o => {
              if (o.id === userOffer.id) {
                return {
                  ...o,
                  comments: [
                    ...o.comments,
                    {
                      id: `bc-sys-${Date.now()}`,
                      sender: 'system' as const,
                      senderName: 'System Bot',
                      text: 'Seller Host is analyzing your live stream bid...',
                      timestamp: new Date().toISOString()
                    }
                  ]
                };
              }
              return o;
            });

            // Trigger decision comments 2 seconds later
            setTimeout(() => {
              setBargainOffers(finalOffers => {
                const updatedOffer = finalOffers.find(o => o.productId === activeProduct.id && (o.userId === user?.id || o.userId === 'guest'));
                if (updatedOffer) {
                  const isReasonable = bid >= activeProduct.price * 0.75;
                  const decisionStatus = isReasonable ? 'accepted' as const : 'countered' as const;
                  const counterVal = Math.round(activeProduct.price * 0.82);

                  let decisionText = '';
                  if (isReasonable) {
                    decisionText = `Wow, that's a fair offer for an active listener! Accepted. Go ahead and add to cart!`;
                  } else {
                    decisionText = `We can't go quite that low for hand-crafted materials, but I can meet you at ${formatPrice(counterVal)}! Deal?`;
                  }

                  return finalOffers.map(o => {
                    if (o.id === updatedOffer.id) {
                      return {
                        ...o,
                        status: decisionStatus,
                        counterPrice: isReasonable ? undefined : counterVal,
                        comments: [
                          ...o.comments,
                          {
                            id: `bc-seller-decision-${Date.now()}`,
                            sender: 'seller' as const,
                            senderName: 'Store Manager',
                            text: decisionText,
                            timestamp: new Date().toISOString()
                          }
                        ]
                      };
                    }
                    return o;
                  });
                }
                return finalOffers;
              });
            }, 2000);

            return updated;
          }
          return currentOffers;
        });
      }, 1500);
    }
  };

  const sendBargainChat = (e: React.FormEvent) => {
    e.preventDefault();
    const activeProduct = activeLiveShowcaseProduct;
    if (!activeProduct) return;
    const userOffer = bargainOffers.find(o => o.productId === activeProduct.id && (o.userId === user?.id || o.userId === 'guest'));
    if (!userOffer || !bargainChatInput.trim()) return;

    addBargainComment(userOffer.id, 'customer', user?.name || 'Guest Explorer', bargainChatInput);
    setBargainChatInput('');

    // If seller is NOT live, simulate an automated seller reply
    if (!isSellerLive) {
      const replies = [
        "That's a solid point, but we maintain top-notch quality. Any lower is tough!",
        "Thanks for joining! I'd love to make this deal happen for you.",
        "Let me check with the warehouse manager. Give me a second!",
        "Alright, if you accept our counter-price, I can ship it out by tonight."
      ];
      setTimeout(() => {
        const randomReply = replies[Math.floor(Math.random() * replies.length)];
        addBargainComment(userOffer.id, 'seller', 'Store Manager', randomReply);
      }, 2000);
    }
  };

  // 6. AR Product Preview
  const [useWebcam, setUseWebcam] = useState(false);
  const [arScale, setArScale] = useState(1);
  const [arRotate, setArRotate] = useState(0);
  const [arPosition, setArPosition] = useState({ x: 120, y: 100 });
  const [isDraggingAr, setIsDraggingAr] = useState(false);
  const arRef = useRef<HTMLDivElement>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const [webcamActive, setWebcamActive] = useState(false);

  useEffect(() => {
    if (useWebcam) {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setUseWebcam(false);
        setWebcamActive(false);
        return;
      }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        .then((stream) => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            setWebcamActive(true);
          }
        })
        .catch((err) => {
          console.warn("AR Camera access not available or permission denied:", err);
          setUseWebcam(false);
          setWebcamActive(false);
        });
    } else {
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(t => t.stop());
        setWebcamActive(false);
      }
    }
    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(t => t.stop());
      }
    };
  }, [useWebcam]);

  const handleArMouseDown = () => {
    setIsDraggingAr(true);
  };

  const handleArMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingAr || !arRef.current) return;
    const rect = arRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left - 60; // offset center
    const y = e.clientY - rect.top - 60;
    setArPosition({ x, y });
  };

  const handleArMouseUp = () => {
    setIsDraggingAr(false);
  };

  // 7. AI Fit & Size Predictor
  const [fitHeight, setFitHeight] = useState('175');
  const [fitWeight, setFitWeight] = useState('72');
  const [fitBuild, setFitBuild] = useState('average'); // 'slim' | 'athletic' | 'average' | 'curvy'
  const [fitPref, setFitPref] = useState('regular'); // 'tight' | 'regular' | 'loose'
  const [isCalculatingFit, setIsCalculatingFit] = useState(false);
  const [fitResult, setFitResult] = useState<{ size: string; confidence: number; chest: string; waist: string } | null>(null);

  const calculateFitResult = () => {
    setIsCalculatingFit(true);
    setFitResult(null);
    setTimeout(() => {
      const h = parseInt(fitHeight) || 170;
      const w = parseInt(fitWeight) || 70;
      
      let baseSize = 'M';
      if (h < 165 && w < 60) baseSize = 'S';
      else if (h > 182 || w > 85) baseSize = 'XL';
      else if (h > 175 || w > 75) baseSize = 'L';

      const chestSize = Math.round(w * 0.55 + 55);
      const waistSize = Math.round(w * 0.48 + 48);

      setFitResult({
        size: baseSize,
        confidence: Math.round(88 + Math.random() * 10),
        chest: `${chestSize} cm`,
        waist: `${waistSize} cm`
      });
      setIsCalculatingFit(false);
    }, 1800);
  };

  // 8. Real-Time Order Map Tracking Simulator
  const [trackRef, setTrackRef] = useState('');
  const [isTracking, setIsTracking] = useState(false);
  const [courierProgress, setCourierProgress] = useState(0); // 0 to 100%
  const [deliveryStatus, setDeliveryStatus] = useState('Processing Hub');
  const [timeRemaining, setTimeRemaining] = useState(18); // minutes

  useEffect(() => {
    let interval: any;
    if (isTracking && courierProgress < 100) {
      interval = setInterval(() => {
        setCourierProgress(prev => {
          const next = prev + 5;
          if (next >= 100) {
            setDeliveryStatus('Arrived at Destination!');
            setTimeRemaining(0);
            clearInterval(interval);
            return 100;
          }
          if (next > 75) {
            setDeliveryStatus('Courier entering your neighborhood block');
            setTimeRemaining(Math.max(1, Math.round((100 - next) * 0.2)));
          } else if (next > 40) {
            setDeliveryStatus('Out for Delivery: En route on main bypass road');
            setTimeRemaining(Math.max(3, Math.round((100 - next) * 0.25)));
          } else if (next > 15) {
            setDeliveryStatus('Dispatched from East Coast Center');
            setTimeRemaining(Math.round((100 - next) * 0.35));
          }
          return next;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isTracking, courierProgress]);

  const startTracking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackRef.trim()) return;
    setIsTracking(true);
    setCourierProgress(0);
    setDeliveryStatus('Dispatched from East Coast Distribution Center');
    setTimeRemaining(22);
  };

  // 9. Daily Mystery Deals Wheel
  const [isSpinning, setIsSpinning] = useState(false);
  const [spinAngle, setSpinAngle] = useState(0);
  const [wonPromo, setWonPromo] = useState<string | null>(null);
  const [hasSpunToday, setHasSpunToday] = useState(false);

  useEffect(() => {
    const spun = localStorage.getItem('awf_spun_today');
    if (spun === 'true') {
      setHasSpunToday(true);
    }
  }, []);

  const spinTheWheel = () => {
    if (isSpinning || hasSpunToday) return;
    setIsSpinning(true);
    
    // Choose segment: 20% OFF (0), FREE SHIP (60), 15% OFF (120), $10 CASH (180), TRY TOMORROW (240), 10% OFF (300)
    const awards = [
      { code: 'MYSTERY20', name: '20% OFF Site-wide', angle: 0 },
      { code: 'FREESHIP', name: 'Complimentary Express Shipping', angle: 60 },
      { code: 'GOLDEN15', name: '15% OFF Workspace Accessories', angle: 120 },
      { code: 'CASHBACK10', name: '$10 Instant cashback refund', angle: 180 },
      { code: 'COILOFFER', name: '10% OFF Craft Ceramics', angle: 300 }
    ];

    const chosenAward = awards[Math.floor(Math.random() * awards.length)];
    const additionalRotations = 5 * 360; // Spin 5 times
    const finalAngle = additionalRotations + (360 - chosenAward.angle);

    setSpinAngle(finalAngle);

    setTimeout(() => {
      setIsSpinning(false);
      setWonPromo(chosenAward.name);
      setHasSpunToday(true);
      localStorage.setItem('awf_spun_today', 'true');
      localStorage.setItem('eco_applied_coupon', JSON.stringify({
        code: chosenAward.code,
        type: chosenAward.code === 'CASHBACK10' ? 'flat' : 'percentage',
        value: chosenAward.code === 'CASHBACK10' ? 10 : (chosenAward.code === 'MYSTERY20' ? 20 : 15),
        minPurchase: 30,
        active: true
      }));
    }, 4500);
  };

  // 10. Reward-Based Shopping
  const [loyaltyPoints, setLoyaltyPoints] = useState(450);
  const [dailyStreak, setDailyStreak] = useState(3);
  const [hasCheckedIn, setHasCheckedIn] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);

  const handleDailyCheckIn = () => {
    if (hasCheckedIn) return;
    setHasCheckedIn(true);
    setDailyStreak(prev => prev + 1);
    setLoyaltyPoints(prev => prev + 50);
    setShowConfetti(true);
    setTimeout(() => setShowConfetti(false), 3000);
  };

  // 11. Smart Price Drop Watch Alert
  const [alertEnabled, setAlertEnabled] = useState<Record<string, boolean>>({
    'sonicwave-headphones': true,
    'awftype-keyboard': false
  });

  const [priceHistoryData] = useState([
    { day: 'Day 1', price: 169 },
    { day: 'Day 5', price: 169 },
    { day: 'Day 10', price: 159 },
    { day: 'Day 15', price: 159 },
    { day: 'Day 20', price: 154 },
    { day: 'Day 25', price: 149 },
    { day: 'Day 30', price: 149 }
  ]);

  // 12. Group Buying Circles
  const [joinedGroup, setJoinedGroup] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [groupLobbies, setGroupLobbies] = useState([
    { id: 'lobby-1', productName: 'SonicWave Elite ANC Headphones', originalPrice: 149, groupPrice: 119.2, currentMates: 2, targetMates: 3, timeRemaining: '02h 14m' },
    { id: 'lobby-2', productName: 'AWFType Pro Mechanical Keyboard', originalPrice: 125, groupPrice: 100.0, currentMates: 1, targetMates: 3, timeRemaining: '11h 45m' }
  ]);

  const handleJoinGroup = (lobbyId: string) => {
    setJoinedGroup(lobbyId);
    setGroupLobbies(prev => prev.map(lobby => {
      if (lobby.id === lobbyId) {
        return { ...lobby, currentMates: lobby.currentMates + 1 };
      }
      return lobby;
    }));
    // Autoapply coupon on joining
    localStorage.setItem('eco_applied_coupon', JSON.stringify({
      code: 'GROUPBUY20',
      type: 'percentage',
      value: 20,
      minPurchase: 50,
      active: true
    }));
  };

  const copyGroupLink = () => {
    setCopiedLink(true);
    navigator.clipboard.writeText(`https://awf.store/group-buy/lobby-1?ref=user`);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // 13. Social Shopping Lookbook Feed
  const lookbooks = [
    {
      id: 'lb-1',
      creator: 'Alex Rivera',
      handle: '@alex_creates',
      avatar: makeAvatarDataUri('Alex Rivera'),
      title: 'Acoustics & Craft: Audio Desk Setup',
      likes: 342,
      products: ['SonicWave Elite ANC Headphones', 'Artisanal Speckled Ceramic Mug'],
      image: BUNDLED_IMAGES.ancHeadphones
    },
    {
      id: 'lb-2',
      creator: 'Elena Rostova',
      handle: '@elena_minimal',
      avatar: makeAvatarDataUri('Elena Rostova'),
      title: 'Minimal Slate & Workspace Productivity',
      likes: 620,
      products: ['AWFType Pro Mechanical Keyboard', 'Heritage Full-Grain Leather Wallet'],
      image: BUNDLED_IMAGES.mechKeyboard
    }
  ];

  const handleShopLookbook = (lbProducts: string[]) => {
    // Locate products by name and add to cart
    lbProducts.forEach(name => {
      const match = products.find(p => p.name === name);
      if (match) {
        addToCart(match.id, { 'Color': match.variants[0]?.options[0] || 'Default' });
      }
    });
    showToast({ type: 'cart', title: 'Lookbook Bundle Added', message: 'Successfully added items of lookbook style straight to your Shopping Cart! Enjoy 5% extra bundle savings.' });
  };

  // 14. Referral & Affiliate Marketplace
  const [referralProduct, setReferralProduct] = useState<Product | null>(null);
  const [generatedRefLink, setGeneratedRefLink] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    if (products.length > 0) {
      setReferralProduct((prev) => (prev ? products.find(p => p.id === prev.id) || products[0] : products[0]));
    }
  }, [products]);

  const handleCreateReferral = () => {
    if (!referralProduct) return;
    setGeneratedRefLink(`https://awf.store/products/${referralProduct.id}?ref=${user?.name ? user.name.toLowerCase().replace(' ', '-') : 'partner'}`);
  };

  const copyRefLink = () => {
    if (!generatedRefLink) return;
    navigator.clipboard.writeText(generatedRefLink);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  // 15. One-Tap Reorders (groceries)
  const [reorderedItem, setReorderedItem] = useState<string | null>(null);
  const pastGroceries = [
    { id: 'reorder-1', name: 'Fresh Organic Whole Milk (1L)', price: 3.49, image: BUNDLED_IMAGES.ceramicMug, frequency: 'Every 7 days' },
    { id: 'reorder-2', name: 'Premium French Roast Coffee Beans', price: 14.99, image: BUNDLED_IMAGES.ceramicMug, frequency: 'Every 30 days' },
    { id: 'reorder-3', name: 'GlowRadiance Serum Restock', price: 38.00, image: BUNDLED_IMAGES.faceSerum, frequency: 'Every 45 days' }
  ];

  const handleOneTapReorder = (name: string, price: number) => {
    setReorderedItem(name);
    setTimeout(() => {
      setReorderedItem(null);
      showToast({ type: 'success', title: 'One-Tap Order Placed', message: `Order for "${name}" has been processed successfully.` });
    }, 1500);
  };

  // 16. Subscribe & Save Plus
  const [subInterval, setSubInterval] = useState('30');
  const [subscribingItem, setSubscribingItem] = useState<string | null>(null);

  const handleSubscribeSave = (name: string) => {
    setSubscribingItem(name);
    setTimeout(() => {
      setSubscribingItem(null);
      showToast({ type: 'success', title: 'Subscription Activated', message: `You will receive "${name}" every ${subInterval} days with 10% discount!` });
    }, 1500);
  };

  // 17. Eco Carbon Score
  const ecoRatings: Record<string, { grade: string; footprint: string; offset: string; alt: string; altSavings: string }> = {
    'sonicwave-headphones': { grade: 'B', footprint: '3.4 kg CO2e', offset: 'Planted 1 sapling', alt: 'Refurbished SonicWave ANC (Saves 60% plastic)', altSavings: 'Reduce 1.8kg CO2e' },
    'awftype-keyboard': { grade: 'C', footprint: '5.2 kg CO2e', offset: 'Partially recycled copper', alt: 'Bamboo Artisan Mechanical Keyboard', altSavings: 'Reduce 3.1kg CO2e' },
    'ceramic-mug': { grade: 'A', footprint: '0.2 kg CO2e', offset: '100% solar fired glaze', alt: 'Natural Clay Ceramic Tumbler', altSavings: 'Carbon-neutral dispatch' }
  };

  // 18. Fast Checkout Auto-Fill
  const [expressChecked, setExpressChecked] = useState(false);
  const expressProfile = {
    card: 'Visa Ending in 4219',
    name: user?.name || 'Jane Doe',
    address: '142 Workspace Avenue, Suite B',
    cityState: 'New York, NY 10011',
    carrier: 'DHL Climate-Neutral Next-Day Express'
  };

  return (
    <div className="w-full bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-xl overflow-hidden mt-6 transition-colors duration-300">
      
      {/* Glow Hub Banner */}
      <div className="p-6 sm:p-8 bg-neutral-950 dark:bg-neutral-900 border-b border-neutral-800 text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-radial-gradient from-amber-500/10 via-transparent to-transparent opacity-60 pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500/10 text-amber-400 text-[10px] font-mono uppercase tracking-widest rounded-full border border-amber-500/20">
              <Sparkles className="h-3 w-3 animate-pulse" />
              INNOVATION HUB: 20 ADVANCED FEATURES
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight uppercase font-sans">
              AWF Shopping Copilot & Hub
            </h1>
            <p className="text-xs text-neutral-400 max-w-2xl">
              An immersive suite of avant-garde e-commerce utilities. Explore conversational search, simulated livestream lobbies, custom AR mockups, live delivery trackers, and reward tiers.
            </p>
          </div>

          {/* Points indicator */}
          <div className="flex items-center gap-3 bg-neutral-900 border border-neutral-800 rounded-2xl p-3 shadow-md shrink-0">
            <div className="h-10 w-10 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-400">
              <Coins className="h-5 w-5 animate-bounce" />
            </div>
            <div>
              <p className="text-[10px] font-mono text-neutral-500 uppercase font-black">AWF Balance</p>
              <p className="text-sm font-black text-white">{loyaltyPoints} Points</p>
              <div className="flex items-center gap-1 text-[9px] text-emerald-400 mt-0.5">
                <Trophy className="h-2.5 w-2.5" />
                <span>Level {loyaltyPoints > 500 ? 'Platinum' : 'Gold'} Member</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[600px]">
        
        {/* Sidebar categories and subtabs */}
        <div className="lg:col-span-4 bg-neutral-50 dark:bg-neutral-950/40 p-4 border-r border-neutral-100 dark:border-neutral-800 flex flex-col gap-4">
          <p className="text-[10px] font-mono font-black text-neutral-400 dark:text-neutral-500 uppercase tracking-widest px-2">
            Categories & Functions
          </p>
          
          <div className="space-y-1">
            {categories.map((cat) => {
              const Icon = cat.icon;
              const isSelected = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => handleCategoryChange(cat.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-xs transition font-semibold cursor-pointer ${
                    isSelected 
                      ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950' 
                      : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800/40'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4 shrink-0" />
                    {cat.name}
                  </span>
                  <ChevronRight className={`h-3.5 w-3.5 transition-transform duration-200 ${isSelected ? 'rotate-90' : ''}`} />
                </button>
              );
            })}
          </div>

          <div className="border-t border-neutral-200/50 dark:border-neutral-800 pt-3 flex-1 flex flex-col gap-2">
            <p className="text-[10px] font-mono font-black text-neutral-400 dark:text-neutral-500 uppercase tracking-widest px-2">
              Features in Selected
            </p>

            <div className="space-y-1 flex-1 overflow-y-auto max-h-[300px] pr-1">
              {subTabs[activeCategory].map((sub) => {
                const SubIcon = sub.icon;
                const isSubSelected = activeSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    onClick={() => setActiveSubTab(sub.id)}
                    className={`w-full flex flex-col items-start px-3 py-2 rounded-xl text-left transition cursor-pointer ${
                      isSubSelected 
                        ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-900 dark:text-white border-l-4 border-amber-500 pl-2' 
                        : 'text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800/30'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-bold text-xs text-neutral-900 dark:text-neutral-200">
                      <SubIcon className="h-3.5 w-3.5 text-amber-500" />
                      {sub.name}
                    </span>
                    <span className="text-[10px] text-neutral-400 dark:text-neutral-500 mt-0.5 line-clamp-1">
                      {sub.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Workspace Display Stage */}
        <div className="lg:col-span-8 p-6 bg-white dark:bg-neutral-900 min-h-[500px]">
          
          {/* OMNIROUTER VIDEO STUDIO */}
          {activeSubTab === 'veo-video' && (
            <OmniVideoGenerator />
          )}

          {/* 0. NVIDIA & VULTR SERVERLESS GPU INFERENCE ENGINE */}
          {activeSubTab === 'nvidia-vultr' && (
            <div className="space-y-6">
              {/* Hardware & Cluster Header */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/80 via-neutral-900 to-emerald-900/40 border border-emerald-500/20 text-white space-y-3 shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
                      <Cpu className="h-5 w-5 animate-pulse" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-white tracking-wide">NVIDIA & Vultr GPU Inference Hub</h3>
                        <span className="px-2 py-0.5 text-[9px] font-bold rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase">
                          {vultrStatus?.status === 'active' ? 'Live API Connected' : 'Serverless GPU Active'}
                        </span>
                      </div>
                      <p className="text-[11px] text-emerald-200/80 mt-0.5">
                        High-throughput Llama 3.1 70B & Nemotron TensorRT-LLM cluster on Vultr Infrastructure
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-[10px] font-mono bg-neutral-950/60 px-3 py-1.5 rounded-xl border border-white/10">
                    <span className="flex items-center gap-1 text-emerald-400">
                      <Zap className="h-3 w-3" />
                      {vultrStatus?.throughput || '94.2 tokens/s'}
                    </span>
                    <span className="text-neutral-500">•</span>
                    <span className="text-emerald-300">{vultrStatus?.precision || 'FP8 TensorRT'}</span>
                  </div>
                </div>

                {/* Model Selector Bar */}
                <div className="pt-2 border-t border-emerald-500/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <Sliders className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-200 text-[11px] font-semibold">Active LLM Model:</span>
                  </div>
                  <select
                    value={vultrModel}
                    onChange={(e) => setVultrModel(e.target.value)}
                    className="bg-neutral-950 text-emerald-300 border border-emerald-500/30 rounded-lg px-3 py-1 text-xs font-mono focus:outline-hidden cursor-pointer"
                  >
                    <option value="meta/llama-3.1-70b-instruct">meta/llama-3.1-70b-instruct (70B Fast)</option>
                    <option value="nvidia/llama-3.1-nemotron-70b-instruct">nvidia/llama-3.1-nemotron-70b-instruct (Nemotron 70B)</option>
                    <option value="mistralai/mixtral-8x22b-instruct">mistralai/mixtral-8x22b-instruct (Mixtral 176B MoE)</option>
                  </select>
                </div>
              </div>

              {/* 2 Feature Cards: AI Bundle Stylist & GPU Direct Playground */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Section A: NVIDIA AI Smart Stylist & Outfit/Tech Bundle Curator */}
                <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200 dark:border-neutral-800 space-y-4">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-neutral-900 dark:text-white">NVIDIA AI Smart Bundle Stylist</h4>
                      <p className="text-[10px] text-neutral-400">Curates custom catalog sets with budget & vibe AI matching</p>
                    </div>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="block text-[10px] font-semibold text-neutral-500 uppercase mb-1">Occasion / Vibe / Workstation</label>
                      <input
                        type="text"
                        value={vultrOccasion}
                        onChange={(e) => setVultrOccasion(e.target.value)}
                        placeholder="e.g. Minimalist Tech Workstation, Travel Essentials..."
                        className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-neutral-500 uppercase mb-1">Target Budget ($)</label>
                      <input
                        type="number"
                        value={vultrBudget}
                        onChange={(e) => setVultrBudget(e.target.value)}
                        placeholder="300"
                        className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
                      />
                    </div>

                    <button
                      onClick={handleGenerateVultrBundle}
                      disabled={vultrBundleLoading}
                      className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 disabled:opacity-50"
                    >
                      {vultrBundleLoading ? (
                        <span className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-white border-t-transparent" />
                      ) : (
                        <Zap className="h-3.5 w-3.5" />
                      )}
                      Generate Bundle with NVIDIA Vultr AI
                    </button>
                  </div>

                  {/* Render Bundle Results */}
                  {vultrBundle && (
                    <div className="p-3.5 rounded-xl bg-white dark:bg-neutral-900 border border-emerald-500/30 space-y-3 animate-fadeIn">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{vultrBundle.bundleTitle}</span>
                        <span className="px-2 py-0.5 text-[9px] font-bold rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                          {vultrBundle.matchScore}% Match
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed">{vultrBundle.rationale}</p>
                      
                      {/* Products list in bundle */}
                      <div className="space-y-1.5">
                        {vultrBundle.recommendedProductIds?.map((pid: string) => {
                          const matchingProd = products.find(p => p.id === pid) || products[0];
                          if (!matchingProd) return null;
                          return (
                            <div key={pid} className="flex items-center justify-between p-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 text-xs">
                              <div className="flex items-center gap-2">
                                <img
                                  src={resolveImageUrl(matchingProd.images?.[0] || matchingProd.image, { kind: 'product', label: matchingProd.name, category: matchingProd.category })}
                                  alt={matchingProd.name}
                                  referrerPolicy="no-referrer"
                                  onError={(e) => {
                                    const fallback = getFallbackImage({ kind: 'product', label: matchingProd.name, category: matchingProd.category });
                                    if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                                  }}
                                  className="h-7 w-7 rounded-md object-cover"
                                />
                                <span className="font-semibold text-neutral-800 dark:text-neutral-200 text-[11px] truncate max-w-[140px]">{matchingProd.name}</span>
                              </div>
                              <span className="font-bold text-neutral-900 dark:text-white text-[11px]">{formatPrice(matchingProd.price)}</span>
                            </div>
                          );
                        })}
                      </div>

                      <button
                        onClick={() => {
                          vultrBundle.recommendedProductIds?.forEach((pid: string) => {
                            const p = products.find(prod => prod.id === pid);
                            if (p) addToCart(p.id, {}, 1, undefined, p);
                          });
                        }}
                        className="w-full py-2 bg-neutral-900 hover:bg-neutral-800 dark:bg-neutral-100 dark:hover:bg-white text-white dark:text-neutral-900 font-bold rounded-lg text-xs cursor-pointer flex items-center justify-center gap-1.5 transition"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        Add Entire Bundle to Cart
                      </button>
                    </div>
                  )}
                </div>

                {/* Section B: High-Speed LLM Inference Direct Playground */}
                <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200 dark:border-neutral-800 space-y-4">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                      <Cpu className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-neutral-900 dark:text-white">Direct GPU Inference Playground</h4>
                      <p className="text-[10px] text-neutral-400">Query Llama 3.1 70B & Nemotron with zero latency bottleneck</p>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <textarea
                      rows={3}
                      value={vultrPrompt}
                      onChange={(e) => setVultrPrompt(e.target.value)}
                      placeholder="e.g. Recommend a high-value audio setup for podcasts under $200..."
                      className="w-full p-2.5 text-xs rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 focus:outline-hidden focus:border-emerald-500"
                    />

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const p = "What are the best products in stock for sound quality?";
                          setVultrPrompt(p);
                          handleRunVultrInference(p);
                        }}
                        className="px-2 py-1 text-[9px] bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 text-neutral-700 dark:text-neutral-300 rounded-lg cursor-pointer"
                      >
                        🎧 Top Sound Products
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const p = "Suggest a minimalist desk gift under $50";
                          setVultrPrompt(p);
                          handleRunVultrInference(p);
                        }}
                        className="px-2 py-1 text-[9px] bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 text-neutral-700 dark:text-neutral-300 rounded-lg cursor-pointer"
                      >
                        🎁 Gift under $50
                      </button>
                    </div>

                    <button
                      onClick={() => handleRunVultrInference()}
                      disabled={vultrLoading}
                      className="w-full py-2 bg-neutral-900 hover:bg-neutral-800 dark:bg-neutral-100 dark:hover:bg-white text-white dark:text-neutral-900 font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {vultrLoading ? (
                        <span className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-neutral-400 border-t-transparent" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Run Inference Query
                    </button>
                  </div>

                  {/* Output display */}
                  {vultrOutput && (
                    <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-800 dark:text-neutral-200 space-y-1.5 max-h-[160px] overflow-y-auto">
                      <div className="flex items-center justify-between text-[9px] font-mono text-emerald-500 uppercase font-bold">
                        <span>NVIDIA Vultr Output</span>
                        <span>Model: {vultrModel.split('/')[1] || vultrModel}</span>
                      </div>
                      <p className="whitespace-pre-line leading-relaxed text-[11px]">{vultrOutput}</p>
                    </div>
                  )}
                </div>

              </div>
            </div>
          )}

          {/* 1. AI SHOPPING ASSISTANT */}
          {activeSubTab === 'assistant' && (
            <div className="space-y-4 flex flex-col h-full min-h-[480px]">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">AI Shopping Copilot</h3>
                  <p className="text-[10px] text-neutral-400">Powered by Gemini 3.5 Flash - Real catalog grounded recommendation engine</p>
                </div>
              </div>

              {/* Chat messages stage */}
              <div className="flex-1 overflow-y-auto bg-neutral-50 dark:bg-neutral-950/40 border border-neutral-100 dark:border-neutral-800 rounded-2xl p-4 max-h-[300px] space-y-3 font-sans text-xs">
                {chatHistory.map((msg, idx) => (
                  <div 
                    key={idx} 
                    className={`flex gap-2.5 max-w-[85%] ${msg.role === 'user' ? 'ml-auto flex-row-reverse' : ''}`}
                  >
                    <div className={`h-6 w-6 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold ${
                      msg.role === 'user' ? 'bg-neutral-900 text-white' : 'bg-amber-500 text-white'
                    }`}>
                      {msg.role === 'user' ? 'U' : 'AI'}
                    </div>
                    <div className={`p-3 rounded-2xl leading-relaxed ${
                      msg.role === 'user' 
                        ? 'bg-neutral-900 text-white dark:bg-neutral-800 rounded-tr-none' 
                        : 'bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 rounded-tl-none shadow-sm'
                    }`}>
                      <p className="whitespace-pre-line">{msg.content}</p>
                    </div>
                  </div>
                ))}

                {isTyping && (
                  <div className="flex gap-2.5 max-w-[85%]">
                    <div className="h-6 w-6 rounded-full bg-amber-500 text-white flex items-center justify-center text-[10px] font-bold animate-pulse">
                      AI
                    </div>
                    <div className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 text-neutral-400 rounded-tl-none shadow-sm flex items-center gap-1">
                      <span className="h-1.5 w-1.5 bg-neutral-400 rounded-full animate-bounce" />
                      <span className="h-1.5 w-1.5 bg-neutral-400 rounded-full animate-bounce [animation-delay:0.2s]" />
                      <span className="h-1.5 w-1.5 bg-neutral-400 rounded-full animate-bounce [animation-delay:0.4s]" />
                    </div>
                  </div>
                )}
                <div ref={chatBottomRef} />
              </div>

              {/* Suggestions row */}
              <div className="space-y-1.5">
                <p className="text-[10px] text-neutral-400 font-medium">Try asking:</p>
                <div className="flex flex-wrap gap-2">
                  <button 
                    onClick={() => handleSendChat("I need a birthday gift under ₹1,000.")}
                    className="px-2.5 py-1 text-[10px] bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 text-neutral-600 dark:text-neutral-300 rounded-lg transition text-left cursor-pointer font-medium"
                  >
                    🎁 Birthday gift under ₹1,000
                  </button>
                  <button 
                    onClick={() => handleSendChat("Which headphones are best for ANC acoustics?")}
                    className="px-2.5 py-1 text-[10px] bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 text-neutral-600 dark:text-neutral-300 rounded-lg transition text-left cursor-pointer font-medium"
                  >
                    🎧 ANC headphones recommendation
                  </button>
                  <button 
                    onClick={() => handleSendChat("What is an eco-friendly gift in your store?")}
                    className="px-2.5 py-1 text-[10px] bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 text-neutral-600 dark:text-neutral-300 rounded-lg transition text-left cursor-pointer font-medium"
                  >
                    🌱 Eco-friendly items
                  </button>
                </div>
              </div>

              {/* Input section */}
              <form 
                onSubmit={(e) => { e.preventDefault(); handleSendChat(chatInput); }}
                className="flex gap-2"
              >
                <input 
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask for recommendations, budget limits, or occasion items..."
                  className="flex-1 px-4 py-2.5 text-xs rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 focus:outline-hidden focus:border-amber-500 font-sans"
                />
                <button 
                  type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-neutral-950 rounded-xl transition cursor-pointer flex items-center justify-center font-bold text-xs gap-1 shadow-md shadow-amber-500/10"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </form>
            </div>
          )}

          {/* 2. VOICE-ACTIVATED SHOPPING */}
          {activeSubTab === 'voice' && (
            <div className="space-y-6 text-center py-8">
              <div className="max-w-md mx-auto space-y-4">
                <div className="h-12 w-12 rounded-full bg-amber-500/15 flex items-center justify-center text-amber-500 mx-auto">
                  <Mic className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-neutral-900 dark:text-white">Voice Shopping Control</h3>
                  <p className="text-xs text-neutral-400 mt-1">Speak to instantly search products, apply filters, or trigger checkout streams.</p>
                </div>

                <div className="p-8 bg-neutral-50 dark:bg-neutral-950/40 rounded-3xl border border-neutral-100 dark:border-neutral-800 space-y-6 relative overflow-hidden">
                  {voiceRecording && (
                    <div className="absolute inset-0 flex items-center justify-center bg-neutral-950/5 backdrop-blur-[1px] pointer-events-none">
                      <div className="flex items-center gap-1.5">
                        <span className="h-3 w-3 bg-red-500 rounded-full animate-bounce [animation-delay:0s]" />
                        <span className="h-3 w-3 bg-red-500 rounded-full animate-bounce [animation-delay:0.2s]" />
                        <span className="h-3 w-3 bg-red-500 rounded-full animate-bounce [animation-delay:0.4s]" />
                      </div>
                    </div>
                  )}

                  <p className="text-xs font-mono text-neutral-500 font-bold uppercase tracking-widest">{voiceStatus}</p>

                  <button 
                    onClick={handleStartVoice}
                    className={`h-20 w-20 rounded-full mx-auto flex items-center justify-center transition shadow-lg cursor-pointer ${
                      voiceRecording 
                        ? 'bg-red-500 text-white animate-pulse shadow-red-500/20' 
                        : 'bg-amber-500 text-neutral-950 hover:scale-105 shadow-amber-500/20'
                    }`}
                  >
                    <Mic className="h-8 w-8" />
                  </button>

                  <div className="text-xs space-y-1">
                    <p className="text-neutral-400">Say things like:</p>
                    <p className="font-semibold text-neutral-700 dark:text-neutral-300">"Show headphones" • "Find keyboard under fifty dollars" • "Mug"</p>
                  </div>
                </div>

                {/* Match results */}
                {voiceMatches.length > 0 && (
                  <div className="space-y-3 text-left">
                    <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Instant Voice Searches ({voiceMatches.length})</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {voiceMatches.map(item => (
                        <div key={item.id} className="flex gap-3 bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-xl p-2 items-center">
                          <img
                            src={resolveImageUrl(item.images?.[0], { kind: 'product', label: item.name, category: item.category })}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const fallback = getFallbackImage({ kind: 'product', label: item.name, category: item.category });
                              if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                            }}
                            className="h-10 w-10 rounded-lg object-cover bg-neutral-100"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold truncate text-neutral-900 dark:text-white">{item.name}</p>
                            <p className="text-[10px] text-neutral-400 mt-0.5">{formatPrice(item.price)}</p>
                          </div>
                          <button 
                            onClick={() => addToCart(item.id, { 'Color': item.variants[0]?.options[0] || 'Default' })}
                            className="p-1.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 rounded-lg text-neutral-700 dark:text-neutral-300 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 3. AI REVIEW SYNTHESIZER */}
          {activeSubTab === 'summary' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <Bot className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">AI Review Synthesizer</h3>
                  <p className="text-[10px] text-neutral-400">Avoid reading hundreds of reviews. Get a clear bulleted pros & cons outline.</p>
                </div>
              </div>

              {/* Product selector dropdown */}
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="flex-1">
                  <label className="text-[10px] text-neutral-400 uppercase font-bold tracking-widest block mb-1">Select Catalog Product</label>
                  <select 
                    value={summaryProduct?.id || ''}
                    onChange={(e) => {
                      const found = products.find(p => p.id === e.target.value);
                      if (found) setSummaryProduct(found);
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 focus:outline-hidden focus:border-amber-500"
                  >
                    {products.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <button 
                  onClick={handleGenerateReviewSummary}
                  disabled={loadingSummary}
                  className="px-4 py-2 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 hover:bg-neutral-800 rounded-xl transition font-bold text-xs self-end h-[36px] flex items-center justify-center gap-1 cursor-pointer"
                >
                  {loadingSummary ? 'Synthesizing...' : 'Generate AI Summary'}
                </button>
              </div>

              {/* Loading Shimmer */}
              {loadingSummary && (
                <div className="p-6 bg-neutral-50 dark:bg-neutral-950/40 rounded-2xl border border-neutral-100 dark:border-neutral-800 space-y-4 animate-pulse">
                  <div className="h-4 w-1/3 bg-neutral-200 dark:bg-neutral-800 rounded" />
                  <div className="h-3 w-5/6 bg-neutral-200 dark:bg-neutral-800 rounded" />
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <div className="h-3 w-1/2 bg-neutral-200 dark:bg-neutral-800 rounded" />
                      <div className="h-3 w-3/4 bg-neutral-200 dark:bg-neutral-800 rounded" />
                    </div>
                    <div className="space-y-2">
                      <div className="h-3 w-1/2 bg-neutral-200 dark:bg-neutral-800 rounded" />
                      <div className="h-3 w-3/4 bg-neutral-200 dark:bg-neutral-800 rounded" />
                    </div>
                  </div>
                </div>
              )}

              {/* Output */}
              {reviewSummary && (
                <div className="space-y-4 animate-fade-in text-xs font-sans">
                  <div className="p-4 bg-amber-500/5 border border-amber-500/10 rounded-2xl space-y-1.5">
                    <h4 className="font-bold text-neutral-900 dark:text-amber-400 flex items-center gap-1.5">
                      <Bot className="h-4 w-4" />
                      Consensus Verdict
                    </h4>
                    <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed font-medium">{reviewSummary}</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Pros */}
                    <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-2xl p-4 space-y-2">
                      <h4 className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Summarized Pros
                      </h4>
                      <ul className="space-y-1.5 list-disc list-inside text-neutral-600 dark:text-neutral-300">
                        {summaryPros.map((pro, i) => (
                          <li key={i}>{pro}</li>
                        ))}
                      </ul>
                    </div>

                    {/* Cons */}
                    <div className="bg-rose-500/5 border border-rose-500/10 rounded-2xl p-4 space-y-2">
                      <h4 className="font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                        <Info className="h-3.5 w-3.5" />
                        Room for Improvement
                      </h4>
                      <ul className="space-y-1.5 list-disc list-inside text-neutral-600 dark:text-neutral-300">
                        {summaryCons.map((con, i) => (
                          <li key={i}>{con}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. AI PRODUCT MATCHCO/COMPARISON */}
          {activeSubTab === 'compare' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <Shuffle className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">AI Product Matcher</h3>
                  <p className="text-[10px] text-neutral-400">Select any two items and get an automated comparison report and expert verdict.</p>
                </div>
              </div>

              {/* Grid selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] text-neutral-400 uppercase font-bold block mb-1">Product A</label>
                  <select 
                    value={compareA?.id || ''}
                    onChange={(e) => {
                      const found = products.find(p => p.id === e.target.value);
                      if (found) setCompareA(found);
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800"
                  >
                    {products.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400 uppercase font-bold block mb-1">Product B</label>
                  <select 
                    value={compareB?.id || ''}
                    onChange={(e) => {
                      const found = products.find(p => p.id === e.target.value);
                      if (found) setCompareB(found);
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800"
                  >
                    {products.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Specs Table */}
              {compareA && compareB && (
                <div className="overflow-x-auto border border-neutral-100 dark:border-neutral-800 rounded-2xl">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="bg-neutral-50 dark:bg-neutral-950/50 border-b border-neutral-100 dark:border-neutral-800 font-mono text-[10px] uppercase text-neutral-400 tracking-wider">
                        <th className="p-3">Specification</th>
                        <th className="p-3 text-neutral-900 dark:text-white font-bold">{compareA.name}</th>
                        <th className="p-3 text-neutral-900 dark:text-white font-bold">{compareB.name}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 text-neutral-700 dark:text-neutral-300">
                      <tr>
                        <td className="p-3 font-medium">Price</td>
                        <td className="p-3 font-semibold text-emerald-600">{formatPrice(compareA.price)}</td>
                        <td className="p-3 font-semibold text-emerald-600">{formatPrice(compareB.price)}</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-medium">Brand</td>
                        <td className="p-3">{compareA.brand}</td>
                        <td className="p-3">{compareB.brand}</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-medium">Rating</td>
                        <td className="p-3">⭐ {compareA.rating} / 5</td>
                        <td className="p-3">⭐ {compareB.rating} / 5</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-medium">Category</td>
                        <td className="p-3">{compareA.category}</td>
                        <td className="p-3">{compareB.category}</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-medium">Eco Score</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-400 rounded text-[10px] font-bold">
                            Grade {compareA.price > 100 ? 'A' : 'B'}
                          </span>
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-400 rounded text-[10px] font-bold">
                            Grade {compareB.price > 100 ? 'A' : 'C'}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              <button 
                onClick={handleGetVerdict}
                disabled={loadingVerdict}
                className="w-full py-2.5 bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 font-bold text-xs rounded-xl transition cursor-pointer flex items-center justify-center gap-1 shadow-md"
              >
                <Sparkles className="h-4 w-4 text-amber-400" />
                {loadingVerdict ? 'Consulting Expert CoPilot...' : 'Ask AI Buying Verdict'}
              </button>

              {compareVerdict && (
                <div className="p-4 bg-amber-500/5 border border-amber-500/10 rounded-2xl space-y-1 animate-fade-in text-xs leading-relaxed text-neutral-700 dark:text-neutral-200">
                  <p className="font-bold text-amber-500 uppercase font-mono text-[10px] tracking-widest flex items-center gap-1">
                    <Award className="h-3.5 w-3.5" />
                    AI Shopping Verdict
                  </p>
                  <p className="font-medium">{compareVerdict}</p>
                </div>
              )}
            </div>
          )}

          {/* 5. LIVE VIDEO STREAMING */}
          {activeSubTab === 'live' && (
            <div className="space-y-4" id="live-shopping-tab-panel">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="h-8 w-8 rounded-lg bg-red-500/10 flex items-center justify-center text-red-500 animate-pulse">
                  <Video className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">Live Video Shopping Lobby</h3>
                  <p className="text-[10px] text-neutral-400">Join active stream demonstrations, chat with creators, and place instant buyouts.</p>
                </div>
              </div>

              {isSellerLive && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-600 rounded-xl flex items-center justify-between text-xs font-bold animate-pulse">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
                    Our merchant has started a live studio broadcast right now!
                  </span>
                  <span className="text-[10px] uppercase tracking-wider font-mono">Tune in below</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                
                {/* Live Stream Screen Sim */}
                <div className="md:col-span-7 bg-neutral-950 rounded-2xl aspect-video relative overflow-hidden flex flex-col justify-between p-4 shadow-inner">
                  {/* Hearts animation float */}
                  <div className="absolute right-4 bottom-16 flex flex-col gap-2 z-20">
                    {liveHearts.map(id => (
                      <span 
                        key={id} 
                        className="text-red-500 text-lg animate-ping absolute"
                        style={{ bottom: `${(Date.now() - id) * 0.08}px`, opacity: (1500 - (Date.now() - id)) / 1500 }}
                      >
                        ❤️
                      </span>
                    ))}
                  </div>

                  {/* Header badges */}
                  <div className="flex justify-between items-center z-10 w-full">
                    <span className="px-2.5 py-1 bg-red-500 text-white font-bold font-mono text-[9px] rounded-full uppercase tracking-wider animate-pulse flex items-center gap-1 shadow">
                      <span className="h-1.5 w-1.5 bg-white rounded-full" />
                      {isSellerLive ? 'SELLER LIVE' : 'LIVE'}
                    </span>
                    <span className="px-2.5 py-1 bg-neutral-900/80 backdrop-blur text-neutral-200 text-[9px] font-mono rounded-full flex items-center gap-1 border border-white/5">
                      <Users className="h-3 w-3 text-neutral-400" />
                      {isSellerLive ? 'Broadcaster Active' : '1.4k watching'}
                    </span>
                  </div>

                  {/* Visual animation waveform container representing video */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center space-y-3 z-0">
                    <div className="relative flex items-center justify-center h-24 w-24">
                      <div className="absolute inset-0 bg-amber-500/10 rounded-full animate-ping [animation-duration:3s]" />
                      <div className="absolute inset-2 bg-red-500/10 rounded-full animate-ping [animation-duration:2s]" />
                      <Video className="h-10 w-10 text-neutral-700 dark:text-neutral-500" />
                    </div>
                    <div className="text-center">
                      <p className="text-xs font-bold text-white font-mono tracking-wide uppercase">Interactive Demo Stream</p>
                      <p className="text-[10px] text-neutral-400 mt-1">Host demonstrating: {activeLiveShowcaseProduct?.name || 'Artisanal Gear'}</p>
                    </div>
                  </div>

                  {/* Buy Box Overlay inside Video */}
                  {activeLiveShowcaseProduct && (
                    <div className="z-10 bg-neutral-900/90 backdrop-blur border border-white/10 p-2.5 rounded-xl flex items-center justify-between gap-3 shadow-lg">
                      <div className="flex items-center gap-2">
                        <img
                          src={resolveImageUrl(activeLiveShowcaseProduct.images?.[0], { kind: 'product', label: activeLiveShowcaseProduct.name, category: activeLiveShowcaseProduct.category })}
                          alt={activeLiveShowcaseProduct.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const fallback = getFallbackImage({ kind: 'product', label: activeLiveShowcaseProduct.name, category: activeLiveShowcaseProduct.category });
                            if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                          }}
                          className="h-10 w-10 rounded-lg object-cover bg-neutral-800"
                        />
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold text-white truncate max-w-[120px]">{activeLiveShowcaseProduct.name}</p>
                          <p className="text-[10px] text-amber-400 font-bold mt-0.5">{formatPrice(activeLiveShowcaseProduct.price)}</p>
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        <button 
                          onClick={triggerHeart}
                          className="p-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg transition"
                        >
                          ❤️
                        </button>
                        <button 
                          onClick={() => {
                            addToCart(activeLiveShowcaseProduct.id, { 'Color': activeLiveShowcaseProduct.variants[0]?.options[0] || 'Default' });
                            showToast({ type: 'cart', title: 'Added to Cart', message: `"${activeLiveShowcaseProduct.name}" added to Cart directly from stream buy-box!` });
                          }}
                          className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-neutral-950 font-bold text-[10px] rounded-lg tracking-wide transition cursor-pointer"
                        >
                          Buy Instantly
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Chat and reactions side with Bargain Channel */}
                <div className="md:col-span-5 flex flex-col h-[340px] md:h-auto md:min-h-[340px] border border-neutral-100 dark:border-neutral-800 rounded-2xl overflow-hidden bg-neutral-50 dark:bg-neutral-950/20 shadow-lg">
                  {/* Tab bar header */}
                  <div className="flex border-b border-neutral-100 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 shrink-0">
                    <button
                      onClick={() => setBargainTab('chat')}
                      className={`flex-1 py-2.5 text-[10px] font-black uppercase font-mono tracking-wider transition ${
                        bargainTab === 'chat'
                          ? 'bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white border-b-2 border-neutral-900 dark:border-white'
                          : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300'
                      }`}
                    >
                      💬 Live Chat
                    </button>
                    <button
                      onClick={() => setBargainTab('bargain')}
                      className={`flex-1 py-2.5 text-[10px] font-black uppercase font-mono tracking-wider transition flex items-center justify-center gap-1.5 ${
                        bargainTab === 'bargain'
                          ? 'bg-white dark:bg-neutral-950 text-emerald-600 dark:text-emerald-400 border-b-2 border-emerald-500'
                          : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300'
                      }`}
                    >
                      🤝 Bargain Room
                      {(() => {
                        const activeProductForBargain = activeLiveShowcaseProduct;
                        const userOffer = bargainOffers.find(o => 
                          o.productId === activeProductForBargain?.id && 
                          (o.userId === user?.id || o.userId === 'guest')
                        );
                        if (!userOffer) return null;
                        return (
                          <span className={`h-1.5 w-1.5 rounded-full ${
                            userOffer.status === 'pending' ? 'bg-amber-500 animate-pulse' :
                            userOffer.status === 'accepted' ? 'bg-emerald-500 animate-pulse' :
                            userOffer.status === 'countered' ? 'bg-blue-500 animate-pulse' :
                            'bg-red-500'
                          }`} />
                        );
                      })()}
                    </button>
                  </div>
                  
                  {bargainTab === 'chat' ? (
                    <div className="flex flex-col flex-1 overflow-hidden h-full">
                      {/* Feed */}
                      <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-[220px] md:max-h-[260px] text-[11px] bg-white dark:bg-neutral-900">
                        {activeLiveComments.map(c => (
                          <div key={c.id} className="flex gap-2 items-start animate-fade-in">
                            <img
                              src={resolveImageUrl(c.avatar, { kind: 'avatar', label: c.name })}
                              alt={c.name}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                const fallback = getFallbackImage({ kind: 'avatar', label: c.name });
                                if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                              }}
                              className="h-5 w-5 rounded-full object-cover shrink-0"
                            />
                            <div className="bg-neutral-50 dark:bg-neutral-950 p-1.5 rounded-lg border border-neutral-100 dark:border-neutral-800 shadow-xs flex-1">
                              <p className="font-bold text-neutral-900 dark:text-neutral-200 text-[10px]">{c.name}</p>
                              <p className="text-neutral-600 dark:text-neutral-400 mt-0.5">{c.text}</p>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Input form */}
                      <form onSubmit={sendComment} className="p-2 border-t border-neutral-100 dark:border-neutral-800 flex gap-1.5 bg-neutral-100 dark:bg-neutral-900 shrink-0">
                        <input 
                          type="text" 
                          value={commentInput}
                          onChange={(e) => setCommentInput(e.target.value)}
                          placeholder="Comment live..."
                          className="flex-1 px-3 py-1.5 text-[10px] rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 focus:outline-hidden"
                        />
                        <button type="submit" className="px-3 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 rounded-lg text-[10px] font-bold cursor-pointer">
                          Send
                        </button>
                      </form>
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col justify-between overflow-hidden bg-white dark:bg-neutral-900">
                      {(() => {
                        const activeProductForBargain = activeLiveShowcaseProduct;
                        const userOffer = bargainOffers.find(o => 
                          o.productId === activeProductForBargain?.id && 
                          (o.userId === user?.id || o.userId === 'guest')
                        );

                        if (!userOffer) {
                          return (
                            /* Propose Bargain Section */
                            <div className="p-4 space-y-4 overflow-y-auto flex-1 flex flex-col justify-center">
                              <div className="text-center space-y-1">
                                <h4 className="text-xs font-black uppercase font-mono tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1">
                                  🤝 Live Price Bargain
                                </h4>
                                <p className="text-[10px] text-neutral-400">Negotiate a special discount rate directly with the stream seller!</p>
                              </div>

                              <div className="bg-neutral-50 dark:bg-neutral-950 p-3 rounded-xl border border-neutral-100 dark:border-neutral-800/60 space-y-2">
                                <div className="flex justify-between items-center text-[11px]">
                                  <span className="text-neutral-400 font-mono">Retail Price:</span>
                                  <span className="font-bold font-mono text-neutral-800 dark:text-neutral-200 line-through">
                                    {formatPrice(activeProductForBargain?.price || 0)}
                                  </span>
                                </div>
                                <div className="flex justify-between items-center text-[11px]">
                                  <span className="text-neutral-400 font-mono">Stream Promo Rate:</span>
                                  <span className="font-bold font-mono text-emerald-500">
                                    {formatPrice((activeProductForBargain?.price || 0) * (1 - (activeProductForBargain?.discount || 0) / 100))}
                                  </span>
                                </div>
                              </div>

                              <div className="space-y-2">
                                <label className="block text-[10px] font-black uppercase font-mono tracking-wider text-neutral-400">Your Proposed Price</label>
                                <div className="relative">
                                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-400 font-mono">
                                    {currency === 'INR' ? '₹' : currency === 'EUR' ? '€' : '$'}
                                  </span>
                                  <input 
                                    type="number"
                                    value={bargainPriceInput}
                                    onChange={(e) => setBargainPriceInput(e.target.value)}
                                    placeholder={`Enter custom rate (e.g. ${Math.round((activeProductForBargain?.price || 0) * 0.8)})`}
                                    className="w-full pl-8 pr-3 py-2 text-xs bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg focus:outline-hidden font-mono font-bold text-neutral-900 dark:text-white"
                                  />
                                </div>
                                
                                {/* Preset Buttons */}
                                <div className="grid grid-cols-3 gap-1.5 pt-1">
                                  {[-10, -15, -20].map((percent) => {
                                    const currentDiscounted = (activeProductForBargain?.price || 0) * (1 - (activeProductForBargain?.discount || 0) / 100);
                                    const presetVal = Math.round(currentDiscounted * (1 + percent / 100));
                                    return (
                                      <button
                                        key={percent}
                                        type="button"
                                        onClick={() => setBargainPriceInput(String(presetVal))}
                                        className="py-1 px-1.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-emerald-500/10 text-neutral-600 dark:text-neutral-300 hover:text-emerald-500 text-[9px] font-mono font-bold rounded-md transition cursor-pointer"
                                      >
                                        {percent}% ({formatPrice(presetVal)})
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={submitBargain}
                                className="w-full py-2 bg-emerald-500 hover:bg-emerald-600 text-neutral-950 font-bold text-[10px] font-mono uppercase tracking-wider rounded-lg transition cursor-pointer shadow-sm"
                              >
                                🚀 Pitch Live Bargain
                              </button>
                            </div>
                          );
                        }

                        return (
                          /* Active Bargain Room & Chat Section */
                          <div className="flex flex-col flex-1 overflow-hidden h-full">
                            {/* Offer Status Bar */}
                            <div className="p-2.5 bg-neutral-50 dark:bg-neutral-950 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between shrink-0">
                              <div>
                                <p className="text-[8px] font-black uppercase font-mono tracking-wider text-neutral-400">Price Negotiation</p>
                                <div className="flex items-center gap-1 mt-0.5">
                                  <span className="text-[10px] font-mono font-bold text-neutral-800 dark:text-neutral-200">
                                    Your Bid: {formatPrice(userOffer.offeredPrice)}
                                  </span>
                                </div>
                              </div>
                              
                              <span className={`px-2 py-0.5 text-[8px] font-mono font-bold rounded-sm uppercase ${
                                userOffer.status === 'pending' ? 'bg-amber-500/10 text-amber-500' :
                                userOffer.status === 'accepted' ? 'bg-emerald-500/10 text-emerald-500' :
                                userOffer.status === 'countered' ? 'bg-blue-500/10 text-blue-500 font-black animate-pulse' :
                                'bg-red-500/10 text-red-500'
                              }`}>
                                {userOffer.status}
                              </span>
                            </div>

                            {/* Quick Decision Boxes if status is Countered or Accepted */}
                            {userOffer.status === 'countered' && userOffer.counterPrice && (
                              <div className="p-2 bg-blue-500/10 border-b border-blue-500/20 text-center space-y-1.5 shrink-0">
                                <p className="text-[9px] text-neutral-900 dark:text-neutral-100 leading-normal">
                                  📢 Seller offered counter price of <span className="font-bold font-mono text-blue-600 dark:text-blue-400">{formatPrice(userOffer.counterPrice)}</span>
                                </p>
                                <div className="flex gap-2 justify-center pb-1">
                                  <button
                                    onClick={() => {
                                      updateBargainStatus(userOffer.id, 'accepted');
                                      addBargainComment(userOffer.id, 'customer', user?.name || 'Customer', `I accept your counter offer of ${formatPrice(userOffer.counterPrice || 0)}!`);
                                      setBargainOffers(prev => prev.map(o => o.id === userOffer.id ? { ...o, offeredPrice: userOffer.counterPrice || o.offeredPrice } : o));
                                    }}
                                    className="px-2 py-0.5 bg-emerald-500 hover:bg-emerald-600 text-neutral-950 text-[9px] font-bold font-mono uppercase rounded transition cursor-pointer"
                                  >
                                    Accept
                                  </button>
                                  <button
                                    onClick={() => {
                                      setBargainOffers(prev => prev.filter(o => o.id !== userOffer.id));
                                    }}
                                    className="px-2 py-0.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[9px] font-bold font-mono uppercase rounded transition cursor-pointer"
                                  >
                                    Decline & Bid again
                                  </button>
                                </div>
                              </div>
                            )}

                            {userOffer.status === 'accepted' && (
                              <div className="p-2.5 bg-emerald-500/10 border-b border-emerald-500/20 text-center space-y-1.5 shrink-0">
                                <p className="text-[10px] text-emerald-500 font-bold">
                                  🎉 Offer Accepted! Grab it before the stream ends.
                                </p>
                                <button
                                  onClick={() => {
                                    addToCart(activeProductForBargain!.id, { 'Color': activeProductForBargain!.variants[0]?.options[0] || 'Default' }, 1, userOffer.offeredPrice);
                                    showToast({ type: 'cart', title: 'Bargained Item Added', message: `Enjoy "${activeProductForBargain!.name}" for only ${formatPrice(userOffer.offeredPrice)}.` });
                                  }}
                                  className="w-full py-1 bg-emerald-500 hover:bg-emerald-600 text-neutral-950 text-[10px] font-bold font-mono uppercase rounded-lg shadow cursor-pointer transition"
                                >
                                  🛒 Buy Now at {formatPrice(userOffer.offeredPrice)}
                                </button>
                              </div>
                            )}

                            {userOffer.status === 'rejected' && (
                              <div className="p-2 bg-red-500/10 border-b border-red-500/20 text-center space-y-1 shrink-0">
                                <p className="text-[9px] text-red-500 font-semibold">
                                  ❌ Offer was declined by the live stream host.
                                </p>
                                <button
                                  onClick={() => {
                                    setBargainOffers(prev => prev.filter(o => o.id !== userOffer.id));
                                  }}
                                  className="px-2 py-0.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[9px] font-bold font-mono uppercase rounded cursor-pointer transition"
                                >
                                  Start New Bid
                                </button>
                              </div>
                            )}

                            {/* Chat Stream Area inside Room */}
                            <div className="flex-1 overflow-y-auto p-3 space-y-2 text-[10px] bg-neutral-50/30 dark:bg-neutral-950/10 max-h-[140px] md:max-h-[170px]">
                              {userOffer.comments.map((comment) => (
                                <div key={comment.id} className="space-y-0.5 animate-fade-in">
                                  <div className={`flex items-baseline gap-1.5 ${
                                    comment.sender === 'customer' ? 'justify-end' : 
                                    comment.sender === 'system' ? 'justify-center' : ''
                                  }`}>
                                    <span className={`font-black text-[8px] font-mono uppercase ${
                                      comment.sender === 'customer' ? 'text-emerald-500' :
                                      comment.sender === 'seller' ? 'text-blue-500' : 'text-neutral-400'
                                    }`}>
                                      {comment.senderName}
                                    </span>
                                    <span className="text-[7px] text-neutral-400 font-mono">
                                      {new Date(comment.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                  </div>
                                  <div className={`flex ${
                                    comment.sender === 'customer' ? 'justify-end' : 
                                    comment.sender === 'system' ? 'justify-center' : ''
                                  }`}>
                                    <p className={`p-1.5 rounded-lg border max-w-[85%] leading-normal ${
                                      comment.sender === 'customer' 
                                        ? 'bg-emerald-500/5 border-emerald-500/10 text-neutral-800 dark:text-neutral-200 text-right' 
                                        : comment.sender === 'seller'
                                        ? 'bg-blue-500/5 border-blue-500/10 text-neutral-800 dark:text-neutral-200'
                                        : 'bg-neutral-100 dark:bg-neutral-850 border-transparent text-neutral-500 text-center text-[8px] italic font-mono'
                                    }`}>
                                      {comment.text}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>

                            {/* Private Chat Input inside Bargain Offer Room */}
                            <form onSubmit={sendBargainChat} className="p-2 border-t border-neutral-100 dark:border-neutral-800 flex gap-1.5 bg-neutral-100 dark:bg-neutral-900 shrink-0">
                              <input 
                                type="text" 
                                value={bargainChatInput}
                                onChange={(e) => setBargainChatInput(e.target.value)}
                                placeholder="Chat directly with host about price..."
                                className="flex-1 px-3 py-1.5 text-[10px] rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 focus:outline-hidden"
                              />
                              <button type="submit" className="px-3 bg-emerald-500 hover:bg-emerald-600 text-neutral-950 rounded-lg text-[10px] font-bold cursor-pointer">
                                Send
                              </button>
                            </form>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>

              </div>
            </div>
          )}

          {/* 6. AR ROOM DESIGNER */}
          {activeSubTab === 'ar' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                    <Smartphone className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900 dark:text-white">AR Product Preview</h3>
                    <p className="text-[10px] text-neutral-400">Pre-visualize furniture, accessories or craft goods in your physical room space.</p>
                  </div>
                </div>

                <button 
                  onClick={() => setUseWebcam(!useWebcam)}
                  className={`px-3 py-1 rounded-full text-[10px] font-bold tracking-wider font-mono uppercase cursor-pointer ${
                    useWebcam 
                      ? 'bg-red-500/15 text-red-500 border border-red-500/20' 
                      : 'bg-amber-500/15 text-amber-500 border border-amber-500/20 hover:bg-amber-500/25'
                  }`}
                >
                  {useWebcam ? 'Close Webcam' : 'Use Webcam Feed'}
                </button>
              </div>

              {/* View Sandbox */}
              <div 
                ref={arRef}
                onMouseMove={handleArMouseMove}
                onMouseUp={handleArMouseUp}
                onMouseLeave={handleArMouseUp}
                className="relative bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl aspect-video overflow-hidden shadow-inner select-none"
              >
                {/* Camera stream */}
                <video 
                  ref={videoRef}
                  autoPlay 
                  playsInline
                  className={`absolute inset-0 w-full h-full object-cover z-0 transition-opacity duration-500 ${webcamActive ? 'opacity-100' : 'opacity-0'}`}
                />

                {/* Simulated workspace background */}
                {!webcamActive && (
                  <div className="absolute inset-0 z-0 bg-cover bg-center" style={{ backgroundImage: `url('${BUNDLED_IMAGES.heroAudio}')` }}>
                    <div className="absolute inset-0 bg-neutral-950/20 backdrop-blur-xs" />
                  </div>
                )}

                {/* AR draggable model overlays */}
                <div 
                  onMouseDown={handleArMouseDown}
                  className={`absolute z-10 p-2 cursor-grab ${isDraggingAr ? 'cursor-grabbing' : ''}`}
                  style={{ 
                    transform: `translate(${arPosition.x}px, ${arPosition.y}px) scale(${arScale}) rotate(${arRotate}deg)`,
                    transition: isDraggingAr ? 'none' : 'transform 0.1s'
                  }}
                >
                  <div className="p-3 bg-white/10 dark:bg-neutral-950/40 backdrop-blur border border-white/20 rounded-2xl shadow-lg flex flex-col items-center gap-1.5 w-[110px]">
                    <img 
                      src={BUNDLED_IMAGES.ancHeadphones} 
                      alt="AR model" 
                      referrerPolicy="no-referrer"
                      className="h-16 w-16 object-contain drop-shadow-md pointer-events-none" 
                    />
                    <span className="text-[8px] font-bold text-white text-center tracking-wide font-mono uppercase bg-black/60 px-1 py-0.5 rounded">SonicWave ANC</span>
                  </div>
                </div>

                {/* Guide overlay */}
                <div className="absolute bottom-4 left-4 z-10 px-3 py-1.5 bg-black/75 backdrop-blur border border-white/10 rounded-xl text-[9px] text-white/90 leading-tight">
                  <p className="font-bold uppercase tracking-wider text-amber-400">Controls</p>
                  <p className="mt-0.5">Drag to move model anywhere on sandbox screen</p>
                </div>
              </div>

              {/* Adjust Scale / Rotation sliders */}
              <div className="grid grid-cols-2 gap-4 bg-neutral-50 dark:bg-neutral-950/40 p-4 border border-neutral-100 dark:border-neutral-800 rounded-2xl">
                <div className="space-y-1">
                  <label className="text-[10px] text-neutral-400 uppercase font-mono font-bold flex justify-between">
                    <span>Model Scale</span>
                    <span>{Math.round(arScale * 100)}%</span>
                  </label>
                  <input 
                    type="range" 
                    min="0.5" 
                    max="2.0" 
                    step="0.1"
                    value={arScale}
                    onChange={(e) => setArScale(parseFloat(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-neutral-400 uppercase font-mono font-bold flex justify-between">
                    <span>Rotation Angle</span>
                    <span>{arRotate}°</span>
                  </label>
                  <input 
                    type="range" 
                    min="0" 
                    max="360" 
                    step="10"
                    value={arRotate}
                    onChange={(e) => setArRotate(parseInt(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 7. AI fit predict */}
          {activeSubTab === 'size' && (
            <div className="space-y-4 max-w-md mx-auto py-4">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3 text-center">
                <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500 mx-auto">
                  <Eye className="h-4 w-4" />
                </div>
                <div className="text-left">
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">AI Size & Fit Predictor</h3>
                  <p className="text-[10px] text-neutral-400">Avoid mismatch returns. Feed body shape parameters to forecast exact fits.</p>
                </div>
              </div>

              <div className="p-5 bg-neutral-50 dark:bg-neutral-950/40 border border-neutral-100 dark:border-neutral-800 rounded-3xl space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] text-neutral-400 uppercase font-bold block mb-1">Height (cm)</label>
                    <input 
                      type="number" 
                      value={fitHeight}
                      onChange={(e) => setFitHeight(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-neutral-400 uppercase font-bold block mb-1">Weight (kg)</label>
                    <input 
                      type="number" 
                      value={fitWeight}
                      onChange={(e) => setFitWeight(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] text-neutral-400 uppercase font-bold block mb-1">Body Build</label>
                    <select 
                      value={fitBuild}
                      onChange={(e) => setFitBuild(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 focus:outline-hidden"
                    >
                      <option value="slim">Slim Build</option>
                      <option value="athletic">Athletic / Muscular</option>
                      <option value="average">Average Frame</option>
                      <option value="curvy">Curvy / Plus Frame</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-neutral-400 uppercase font-bold block mb-1">Fit Preference</label>
                    <select 
                      value={fitPref}
                      onChange={(e) => setFitPref(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 focus:outline-hidden"
                    >
                      <option value="tight">Tight Fit</option>
                      <option value="regular">Regular Classic</option>
                      <option value="loose">Loose Oversized</option>
                    </select>
                  </div>
                </div>

                <button 
                  onClick={calculateFitResult}
                  disabled={isCalculatingFit}
                  className="w-full py-2 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 hover:bg-neutral-800 font-bold text-xs rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  {isCalculatingFit ? 'Analyzing bone-density & weight coordinates...' : 'Predict Size Recommendation'}
                </button>
              </div>

              {/* Fit Result display */}
              {fitResult && (
                <div className="p-4 bg-emerald-500/5 border border-emerald-500/10 rounded-2xl space-y-3 animate-fade-in text-xs">
                  <div className="flex justify-between items-center border-b border-emerald-500/10 pb-2">
                    <div>
                      <p className="text-[9px] font-mono text-neutral-400 uppercase font-bold">Best Recommended Size</p>
                      <p className="text-xl font-black text-emerald-600 dark:text-emerald-400">Size {fitResult.size}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[9px] font-mono text-neutral-400 uppercase font-bold">Accuracy Confidence</p>
                      <p className="font-bold text-neutral-800 dark:text-neutral-200">{fitResult.confidence}% Match</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <span className="text-[9px] font-mono text-neutral-400 uppercase block">Est. Chest Width</span>
                      <span className="font-bold text-neutral-800 dark:text-neutral-200">{fitResult.chest}</span>
                    </div>
                    <div>
                      <span className="text-[9px] font-mono text-neutral-400 uppercase block">Est. Waist Band</span>
                      <span className="font-bold text-neutral-800 dark:text-neutral-200">{fitResult.waist}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 8. REAL-TIME DELIVERY MAP TRACKING */}
          {activeSubTab === 'track' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <MapPin className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">Real-Time Order Route Tracker</h3>
                  <p className="text-[10px] text-neutral-400">See the courier vehicle move dynamically on map checkpoint lines straight to your address.</p>
                </div>
              </div>

              <form onSubmit={startTracking} className="flex gap-2">
                <input 
                  type="text"
                  required
                  value={trackRef}
                  onChange={(e) => setTrackRef(e.target.value)}
                  placeholder="Enter order reference number (e.g. AWF-7128-NY)..."
                  className="flex-1 px-3 py-2 text-xs rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 focus:outline-hidden focus:border-amber-500"
                />
                <button type="submit" className="px-4 py-2 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-bold text-xs rounded-xl cursor-pointer">
                  Track Delivery
                </button>
              </form>

              {isTracking && (
                <div className="space-y-4 animate-fade-in text-xs font-sans">
                  {/* Stats header */}
                  <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950/40 rounded-xl border border-neutral-100 dark:border-neutral-800 flex justify-between items-center">
                    <div>
                      <p className="text-[9px] font-mono text-neutral-400 uppercase font-black">Status Update</p>
                      <p className="font-bold text-amber-500 mt-0.5">{deliveryStatus}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[9px] font-mono text-neutral-400 uppercase font-black">Time Remaining</p>
                      <p className="font-bold text-neutral-900 dark:text-white mt-0.5">{timeRemaining} mins</p>
                    </div>
                  </div>

                  {/* SVG Map Canvas */}
                  <div className="relative bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-3xl p-4 overflow-hidden shadow-inner flex items-center justify-center h-[200px]">
                    <svg className="w-full h-full max-w-[400px]" viewBox="0 0 400 200">
                      {/* Winding road path */}
                      <path 
                        d="M 40,160 Q 120,40 200,160 T 360,40" 
                        fill="none" 
                        stroke="#e5e5e5" 
                        strokeWidth="8" 
                        strokeLinecap="round" 
                      />
                      <path 
                        d="M 40,160 Q 120,40 200,160 T 360,40" 
                        fill="none" 
                        stroke="#f59e0b" 
                        strokeWidth="8" 
                        strokeLinecap="round" 
                        strokeDasharray="400"
                        strokeDashoffset={400 - (courierProgress / 100) * 400}
                        className="transition-all duration-1000"
                      />

                      {/* Distribution center node */}
                      <circle cx="40" cy="160" r="10" fill="#171717" stroke="#f59e0b" strokeWidth="2" />
                      <text x="40" y="185" fill="#a3a3a3" fontSize="8" fontFamily="monospace" textAnchor="middle">WAREHOUSE</text>

                      {/* Delivery vehicle position calculated along the path */}
                      {/* We estimate simple cubic coordinates */}
                      {(() => {
                        const tVal = courierProgress / 100;
                        // Linear interpolation approximation for the road curve
                        let cx = 40 + tVal * 320;
                        let cy = 160 - Math.sin(tVal * Math.PI * 2) * 60;
                        return (
                          <g transform={`translate(${cx}, ${cy})`}>
                            <circle r="12" fill="#f59e0b" className="animate-ping opacity-25" />
                            <rect x="-8" y="-8" width="16" height="16" rx="4" fill="#f59e0b" shadow-lg="true" />
                            <text x="0" y="3" fill="#171717" fontSize="10" fontWeight="bold" textAnchor="middle">🚚</text>
                          </g>
                        );
                      })()}

                      {/* Home destination node */}
                      <circle cx="360" cy="40" r="10" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
                      <text x="360" y="25" fill="#a3a3a3" fontSize="8" fontFamily="monospace" textAnchor="middle">YOUR HOME</text>
                    </svg>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 9. DAILY MYSTERY WHEEL */}
          {activeSubTab === 'deal' && (
            <div className="space-y-6 text-center py-4">
              <div className="max-w-md mx-auto space-y-4">
                <div>
                  <h3 className="text-base font-bold text-neutral-900 dark:text-white">Daily Mystery Wheel</h3>
                  <p className="text-xs text-neutral-400 mt-1">Spin our loyalty chest once per day to secure site-wide coupons and reward points.</p>
                </div>

                <div className="flex flex-col items-center gap-6">
                  {/* Wheel container */}
                  <div className="relative h-60 w-60 rounded-full border-4 border-neutral-900 dark:border-neutral-800 bg-neutral-950 flex items-center justify-center overflow-hidden shadow-2xl">
                    <div 
                      className="absolute inset-0 transition-transform duration-[4500ms] ease-out"
                      style={{ 
                        transform: `rotate(${spinAngle}deg)`,
                        backgroundImage: 'conic-gradient(from 0deg, #f59e0b 0deg 60deg, #171717 60deg 120deg, #10b981 120deg 180deg, #3b82f6 180deg 240deg, #a855f7 240deg 300deg, #f43f5e 300deg 360deg)'
                      }}
                    >
                      {/* SVG markings */}
                      <svg className="absolute inset-0 w-full h-full text-white/40 font-mono text-[9px] font-black" viewBox="0 0 240 240">
                        <text x="120" y="30" fill="#fff" textAnchor="middle" transform="rotate(30 120 120)">20% OFF</text>
                        <text x="120" y="30" fill="#fff" textAnchor="middle" transform="rotate(90 120 120)">FREE SHIP</text>
                        <text x="120" y="30" fill="#fff" textAnchor="middle" transform="rotate(150 120 120)">15% OFF</text>
                        <text x="120" y="30" fill="#fff" textAnchor="middle" transform="rotate(210 120 120)">$10 CASH</text>
                        <text x="120" y="30" fill="#fff" textAnchor="middle" transform="rotate(270 120 120)">SPIN NEXT</text>
                        <text x="120" y="30" fill="#fff" textAnchor="middle" transform="rotate(330 120 120)">10% OFF</text>
                      </svg>
                    </div>

                    {/* Selector Pin */}
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 h-6 w-3 bg-red-500 rounded-b-full z-20 border border-white" />

                    {/* Spin Button */}
                    <button 
                      onClick={spinTheWheel}
                      disabled={isSpinning || hasSpunToday}
                      className={`absolute h-14 w-14 rounded-full border-2 border-white text-xs font-black z-10 shadow flex flex-col items-center justify-center leading-tight cursor-pointer ${
                        hasSpunToday 
                          ? 'bg-neutral-500 text-neutral-200 cursor-not-allowed' 
                          : 'bg-neutral-900 text-white hover:scale-105'
                      }`}
                    >
                      <span>SPIN</span>
                      <span className="text-[7px] text-amber-400 font-mono">WHEEL</span>
                    </button>
                  </div>

                  {/* Rewards panel */}
                  {wonPromo && (
                    <div className="p-4 bg-emerald-500/5 border border-emerald-500/10 rounded-2xl space-y-2 animate-bounce">
                      <p className="text-[10px] font-mono uppercase tracking-widest text-emerald-500 font-bold">🎉 Congratulations Winner!</p>
                      <p className="text-sm font-black text-neutral-900 dark:text-white">You unlocked: {wonPromo}</p>
                      <p className="text-[10px] text-neutral-400">Coupon successfully mapped. Proceed to cart to see instant checkout savings!</p>
                    </div>
                  )}

                  {hasSpunToday && !wonPromo && (
                    <p className="text-xs text-neutral-400 font-medium">⚠️ You have used your daily free wheel spin. Return tomorrow for new luxury mystery items!</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 10. REWARD-BASED SHOPPING LOYALTY */}
          {activeSubTab === 'rewards' && (
            <div className="space-y-6">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <Award className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">Reward-Based Shopping Tiers</h3>
                  <p className="text-[10px] text-neutral-400">Collect check-in points, unlock achievements, and redeem for free gift deliveries.</p>
                </div>
              </div>

              {/* Checkin card */}
              <div className="p-5 bg-neutral-50 dark:bg-neutral-950/40 border border-neutral-100 dark:border-neutral-800 rounded-3xl flex flex-col sm:flex-row justify-between items-center gap-4">
                <div className="space-y-1 text-center sm:text-left">
                  <h4 className="text-xs font-bold text-neutral-900 dark:text-white">Daily Rewards Attendance Check-in</h4>
                  <p className="text-[10px] text-neutral-400">Claim 50 loyalty points daily. Keep up the streak to unlock rare Platinum privileges!</p>
                  <p className="text-xs font-bold text-amber-500 font-mono mt-1">Current Streak: {dailyStreak} Active Days</p>
                </div>
                
                <button 
                  onClick={handleDailyCheckIn}
                  disabled={hasCheckedIn}
                  className={`px-4 py-2 text-xs font-bold rounded-xl shadow cursor-pointer ${
                    hasCheckedIn 
                      ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-400' 
                      : 'bg-amber-500 text-neutral-950 hover:bg-amber-600'
                  }`}
                >
                  {hasCheckedIn ? 'Attendance Checked ✔' : 'Daily Claim +50 Pts'}
                </button>
              </div>

              {/* Achievements grid */}
              <div className="space-y-2 text-xs">
                <p className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 font-black">Unlocked Achievement Badges</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-xl text-center space-y-1">
                    <Award className="h-6 w-6 text-amber-500 mx-auto" />
                    <p className="font-bold">First Order</p>
                    <p className="text-[9px] text-emerald-400">Unlocked</p>
                  </div>
                  <div className="p-3 bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-xl text-center space-y-1">
                    <Trophy className="h-6 w-6 text-amber-500 mx-auto" />
                    <p className="font-bold">Streak Starter</p>
                    <p className="text-[9px] text-emerald-400">Unlocked</p>
                  </div>
                  <div className="p-3 bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-xl text-center space-y-1 opacity-40">
                    <Sparkles className="h-6 w-6 text-neutral-400 mx-auto" />
                    <p className="font-bold">Review Master</p>
                    <p className="text-[9px] text-neutral-500">Locked</p>
                  </div>
                  <div className="p-3 bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-xl text-center space-y-1 opacity-40">
                    <Box className="h-6 w-6 text-neutral-400 mx-auto" />
                    <p className="font-bold">Eco Champion</p>
                    <p className="text-[9px] text-neutral-500">Locked</p>
                  </div>
                </div>
              </div>

              {/* Redeem points card */}
              <div className="p-4 bg-amber-500/5 border border-amber-500/10 rounded-2xl text-xs space-y-3">
                <h4 className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                  <Coins className="h-4 w-4 text-amber-500" />
                  Redeem Points for Vouchers
                </h4>
                
                <div className="flex justify-between items-center bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 p-2.5 rounded-xl">
                  <div>
                    <p className="font-bold">$10.00 Flat Discount Code</p>
                    <p className="text-[10px] text-neutral-400">Requires 300 Loyalty Points</p>
                  </div>
                  <button 
                    onClick={() => {
                      if (loyaltyPoints < 300) {
                        showToast({ type: 'warning', title: 'Insufficient Points', message: 'Insufficient points! Keep claiming daily check-ins.' });
                        return;
                      }
                      setLoyaltyPoints(prev => prev - 300);
                      localStorage.setItem('eco_applied_coupon', JSON.stringify({
                        code: 'REDEEM10',
                        type: 'flat',
                        value: 10,
                        minPurchase: 30,
                        active: true
                      }));
                      showToast({ type: 'success', title: 'Voucher Unlocked', message: 'Voucher REDEEM10 unlocked and applied directly to checkout cart!' });
                    }}
                    className="px-3 py-1 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-bold rounded-lg hover:scale-105 transition"
                  >
                    Redeem
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 11. PRICE DROP TREND ALERTS */}
          {activeSubTab === 'alerts' && (
            <div className="space-y-4 text-xs font-sans">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <TrendingDown className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">Smart Price Watch & Alerts</h3>
                  <p className="text-[10px] text-neutral-400">Monitor historical price movements and subscribe to immediate drop notifications.</p>
                </div>
              </div>

              {/* Price drop list */}
              <div className="space-y-4">
                <div className="p-4 bg-neutral-50 dark:bg-neutral-950/40 rounded-3xl border border-neutral-100 dark:border-neutral-800 space-y-3">
                  <div className="flex justify-between items-center">
                    <div>
                      <h4 className="font-bold text-neutral-900 dark:text-white">SonicWave Elite ANC Headphones</h4>
                      <p className="text-[10px] text-neutral-400">Current Price: <span className="font-semibold text-emerald-600">$149.00</span> (Drop of 11%!)</p>
                    </div>
                    <button 
                      onClick={() => setAlertEnabled(prev => ({ ...prev, 'sonicwave-headphones': !prev['sonicwave-headphones'] }))}
                      className={`px-3 py-1 rounded-full text-[10px] font-bold border transition ${
                        alertEnabled['sonicwave-headphones'] 
                          ? 'bg-amber-500 border-amber-500 text-neutral-950' 
                          : 'border-neutral-300 text-neutral-500'
                      }`}
                    >
                      {alertEnabled['sonicwave-headphones'] ? 'Alert Enabled' : 'Alert Disabled'}
                    </button>
                  </div>

                  {/* Historical Graph simulation */}
                  <div className="space-y-1">
                    <p className="text-[9px] font-mono uppercase tracking-widest text-neutral-400">30-Day Market Pricing Trend</p>
                    <div className="h-[120px] bg-white dark:bg-neutral-950 border border-neutral-100 dark:border-neutral-800 rounded-xl p-3 flex items-end justify-between">
                      {priceHistoryData.map((data, idx) => (
                        <div key={idx} className="flex flex-col items-center flex-1 group relative">
                          <div className="absolute bottom-[105%] bg-neutral-900 text-white text-[8px] font-bold px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition whitespace-nowrap">
                            ${data.price}
                          </div>
                          <div 
                            className="w-4 bg-amber-500/25 group-hover:bg-amber-500 rounded-t-xs transition-all duration-500"
                            style={{ height: `${(data.price / 180) * 100}px` }}
                          />
                          <span className="text-[8px] text-neutral-400 font-mono mt-1">{data.day}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 12. GROUP BUYING CIRCLES */}
          {activeSubTab === 'group' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">Group Buying Circles</h3>
                  <p className="text-[10px] text-neutral-400">Buy together with peers to bypass retail pricing and unlock an automated 20% off.</p>
                </div>
              </div>

              <div className="space-y-3.5 text-xs">
                {groupLobbies.map(lobby => (
                  <div key={lobby.id} className="p-4 bg-neutral-50 dark:bg-neutral-950/40 border border-neutral-100 dark:border-neutral-800 rounded-2xl flex flex-col sm:flex-row justify-between gap-3.5 items-start sm:items-center">
                    <div className="space-y-1">
                      <h4 className="font-bold text-neutral-900 dark:text-white">{lobby.productName}</h4>
                      <p className="text-[10px] text-neutral-400">
                        Retail: <span className="line-through">${lobby.originalPrice}</span> • Group Buy: <span className="text-emerald-600 font-bold">${lobby.groupPrice}</span>
                      </p>
                      <div className="flex gap-2 text-[10px] text-amber-500 mt-1 font-semibold">
                        <span>👥 {lobby.currentMates} / {lobby.targetMates} slots joined</span>
                        <span>• Closes in {lobby.timeRemaining}</span>
                      </div>
                    </div>

                    <div className="flex gap-2 self-end sm:self-auto">
                      <button 
                        onClick={copyGroupLink}
                        className="p-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl hover:bg-neutral-100 text-neutral-500 hover:text-neutral-700"
                        title="Copy shareable lobby link"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                      
                      <button 
                        disabled={joinedGroup === lobby.id}
                        onClick={() => handleJoinGroup(lobby.id)}
                        className={`px-4 py-2 font-bold text-[11px] rounded-xl transition ${
                          joinedGroup === lobby.id 
                            ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-400 cursor-not-allowed' 
                            : 'bg-amber-500 hover:bg-amber-600 text-neutral-950 shadow shadow-amber-500/10 cursor-pointer'
                        }`}
                      >
                        {joinedGroup === lobby.id ? 'Joined Circles ✔' : 'Join Lobbies'}
                      </button>
                    </div>
                  </div>
                ))}

                {copiedLink && (
                  <p className="text-[10px] text-green-600 font-bold text-center">✔ Shareable Circle Lobby URL copied to clipboard!</p>
                )}
              </div>
            </div>
          )}

          {/* 13. SOCIAL LOOKBOOK FEED */}
          {activeSubTab === 'social-feed' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <Compass className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">Style Creator Lookbooks</h3>
                  <p className="text-[10px] text-neutral-400">Check outfit and gadget setups designed by professional lifestyle creators.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-sans">
                {lookbooks.map(lb => (
                  <div key={lb.id} className="bg-white dark:bg-neutral-950 border border-neutral-100 dark:border-neutral-800 rounded-3xl overflow-hidden shadow-xs">
                    <img
                      src={resolveImageUrl(lb.image, { kind: 'product', label: lb.title })}
                      alt={lb.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const fallback = getFallbackImage({ kind: 'product', label: lb.title });
                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                      }}
                      className="h-32 w-full object-cover bg-neutral-100"
                    />
                    <div className="p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <img
                          src={resolveImageUrl(lb.avatar, { kind: 'avatar', label: lb.creator })}
                          alt={lb.creator}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const fallback = getFallbackImage({ kind: 'avatar', label: lb.creator });
                            if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                          }}
                          className="h-7 w-7 rounded-full object-cover border"
                        />
                        <div>
                          <p className="font-bold text-neutral-900 dark:text-white">{lb.creator}</p>
                          <p className="text-[10px] text-neutral-400">{lb.handle}</p>
                        </div>
                      </div>

                      <div>
                        <p className="font-semibold text-neutral-800 dark:text-neutral-200">{lb.title}</p>
                        <p className="text-[9px] text-neutral-400 mt-1 uppercase font-mono">Bundled: {lb.products.join(' + ')}</p>
                      </div>

                      <button 
                        onClick={() => handleShopLookbook(lb.products)}
                        className="w-full py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-950 font-bold text-[10px] rounded-lg cursor-pointer"
                      >
                        Shop Creator Set
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 14. REFERRAL MARKETPLACE */}
          {activeSubTab === 'referral' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <HeartHandshake className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">Partner Referral System</h3>
                  <p className="text-[10px] text-neutral-400">Share personalized custom product links and track commissions in real-time wallet.</p>
                </div>
              </div>

              {/* Commission indicators */}
              <div className="grid grid-cols-3 gap-3 bg-neutral-50 dark:bg-neutral-950/40 p-3 rounded-2xl border border-neutral-100 dark:border-neutral-800 text-center text-xs">
                <div>
                  <p className="text-[9px] font-mono text-neutral-400 uppercase block font-black">Referral Clicks</p>
                  <p className="font-bold text-neutral-800 dark:text-neutral-200 mt-0.5">184 Hits</p>
                </div>
                <div>
                  <p className="text-[9px] font-mono text-neutral-400 uppercase block font-black">Conversions</p>
                  <p className="font-bold text-neutral-800 dark:text-neutral-200 mt-0.5">12 Sales</p>
                </div>
                <div>
                  <p className="text-[9px] font-mono text-neutral-400 uppercase block font-black">Commission</p>
                  <p className="font-bold text-emerald-600 mt-0.5">$34.50 Earned</p>
                </div>
              </div>

              {/* Generate links */}
              <div className="space-y-3">
                <label className="text-[10px] text-neutral-400 uppercase font-bold tracking-widest block mb-1">Select item to promote</label>
                <div className="flex gap-2">
                  <select 
                    value={referralProduct?.id || ''}
                    onChange={(e) => {
                      const found = products.find(p => p.id === e.target.value);
                      if (found) setReferralProduct(found);
                    }}
                    className="flex-1 px-3 py-2 text-xs rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800"
                  >
                    {products.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                  <button 
                    onClick={handleCreateReferral}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-neutral-950 font-bold text-xs rounded-xl cursor-pointer shadow-md shadow-amber-500/10"
                  >
                    Generate Link
                  </button>
                </div>

                {generatedRefLink && (
                  <div className="p-3 bg-neutral-50 dark:bg-neutral-950/40 rounded-xl border border-neutral-200 dark:border-neutral-800 flex justify-between items-center gap-4 text-xs">
                    <p className="font-mono text-[10px] text-amber-500 truncate max-w-[200px] sm:max-w-md">{generatedRefLink}</p>
                    <button 
                      onClick={copyRefLink}
                      className="px-3 py-1 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-semibold text-[10px] rounded-lg shrink-0 cursor-pointer"
                    >
                      {copiedRef ? 'Copied ✔' : 'Copy'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 15. ONE TAP REORDERS */}
          {activeSubTab === 'reorder' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <ShoppingBag className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">1-Click Essentials Reorder</h3>
                  <p className="text-[10px] text-neutral-400">Instantly buy daily essentials and groceries from your repeat purchase history without clicking checkout.</p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                {pastGroceries.map(gro => (
                  <div key={gro.id} className="p-3.5 bg-neutral-50 dark:bg-neutral-950/40 border border-neutral-100 dark:border-neutral-800 rounded-2xl flex items-center justify-between gap-3 font-sans">
                    <div className="flex items-center gap-3">
                      <img
                        src={resolveImageUrl(gro.image, { kind: 'product', label: gro.name })}
                        alt={gro.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const fallback = getFallbackImage({ kind: 'product', label: gro.name });
                          if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                        }}
                        className="h-10 w-10 rounded-xl object-cover bg-white"
                      />
                      <div>
                        <p className="font-bold text-neutral-900 dark:text-white">{gro.name}</p>
                        <p className="text-[10px] text-neutral-400 mt-0.5">Recurring: {gro.frequency} • Price: {formatPrice(gro.price)}</p>
                      </div>
                    </div>
                    
                    <button 
                      disabled={reorderedItem === gro.name}
                      onClick={() => handleOneTapReorder(gro.name, gro.price)}
                      className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-neutral-950 font-bold rounded-xl text-[10px] uppercase tracking-wide cursor-pointer shadow shadow-amber-500/10"
                    >
                      {reorderedItem === gro.name ? 'Reordering...' : 'Reorder Now'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 16. SUBSCRIBE & SAVE */}
          {activeSubTab === 'subscribe' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <Calendar className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">Subscribe & Save Program</h3>
                  <p className="text-[10px] text-neutral-400">Activate automatic recurring shipping to receive standard items at an absolute 10% markdown.</p>
                </div>
              </div>

              {/* Set interval */}
              <div className="space-y-4 text-xs font-sans">
                <div className="p-4 bg-neutral-50 dark:bg-neutral-950/40 rounded-3xl border border-neutral-100 dark:border-neutral-800 space-y-3">
                  <div>
                    <label className="text-[10px] text-neutral-400 uppercase font-black tracking-widest block mb-1">Set Delivery Interval</label>
                    <select 
                      value={subInterval}
                      onChange={(e) => setSubInterval(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200"
                    >
                      <option value="15">Every 15 Days (Highly Frequent)</option>
                      <option value="30">Every 30 Days (Standard Monthly)</option>
                      <option value="45">Every 45 Days</option>
                      <option value="60">Every 2 Months</option>
                    </select>
                  </div>

                  <div className="border-t border-neutral-200/50 dark:border-neutral-800 pt-3 space-y-2">
                    <p className="text-[10px] font-mono text-neutral-400 uppercase tracking-widest font-black">Available Essentials</p>
                    <div className="p-3 bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-xl flex items-center justify-between">
                      <div>
                        <p className="font-bold">GlowRadiance Hydrating Vitamin C Serum</p>
                        <p className="text-[10px] text-neutral-400">Regular: $38.00 • Sub Price: <span className="text-emerald-600 font-bold">$34.20 (Save 10%)</span></p>
                      </div>
                      <button 
                        disabled={subscribingItem === 'GlowRadiance Serum'}
                        onClick={() => handleSubscribeSave('GlowRadiance Serum')}
                        className="px-3 py-1.5 bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 font-bold text-[10px] rounded-lg hover:scale-105 transition cursor-pointer"
                      >
                        {subscribingItem === 'GlowRadiance Serum' ? 'Activating...' : 'Activate Subscription'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 17. ECO CARBON SCORE */}
          {activeSubTab === 'eco' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="h-8 w-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                  <Box className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">Eco Score Sustainability</h3>
                  <p className="text-[10px] text-neutral-400">Check detailed carbon footprints and discover low-emission green alternatives.</p>
                </div>
              </div>

              <div className="space-y-3.5 text-xs font-sans">
                {Object.entries(ecoRatings).map(([key, value]) => (
                  <div key={key} className="p-4 bg-neutral-50 dark:bg-neutral-950/40 border border-neutral-100 dark:border-neutral-800 rounded-2xl space-y-2">
                    <div className="flex justify-between items-center">
                      <h4 className="font-bold text-neutral-900 dark:text-white capitalize">{key.replace('-', ' ')}</h4>
                      <span className="h-8 w-8 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-mono font-black text-xs flex items-center justify-center border border-emerald-500/20">
                        {value.grade}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-[11px] text-neutral-600 dark:text-neutral-400 border-b border-neutral-200/40 dark:border-neutral-800/60 pb-2">
                      <div>
                        <span>Carbon Footprint:</span> <span className="font-bold text-neutral-800 dark:text-neutral-200">{value.footprint}</span>
                      </div>
                      <div>
                        <span>Carbon Offset:</span> <span className="font-bold text-neutral-800 dark:text-neutral-200">{value.offset}</span>
                      </div>
                    </div>

                    <div className="bg-emerald-500/5 p-2 rounded-xl border border-emerald-500/10 flex justify-between items-center text-[10px] text-emerald-600 font-medium">
                      <span>🌱 Eco Alternative: <strong>{value.alt}</strong></span>
                      <span className="font-black shrink-0">{value.altSavings}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 18. FAST EXPRESS CHECKOUT */}
          {activeSubTab === 'fast' && (
            <div className="space-y-4 max-w-md mx-auto py-4">
              <div className="flex items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">One-Tap Fast Checkout</h3>
                  <p className="text-[10px] text-neutral-400">Save checkout templates and complete PCI-compliant order authorizations in a single click.</p>
                </div>
              </div>

              <div className="p-5 bg-neutral-50 dark:bg-neutral-950/40 border border-neutral-100 dark:border-neutral-800 rounded-3xl space-y-4 text-xs font-sans">
                <div className="flex items-center justify-between border-b pb-2">
                  <span className="font-bold text-neutral-800 dark:text-neutral-200">Express Profile Enabled</span>
                  <input 
                    type="checkbox"
                    checked={expressChecked}
                    onChange={(e) => setExpressChecked(e.target.checked)}
                    className="accent-amber-500 h-4 w-4 cursor-pointer"
                  />
                </div>

                <div className="space-y-2 text-neutral-600 dark:text-neutral-400">
                  <div className="flex justify-between">
                    <span>Default Payment:</span>
                    <span className="font-semibold text-neutral-800 dark:text-neutral-200">{expressProfile.card}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Primary Addressee:</span>
                    <span className="font-semibold text-neutral-800 dark:text-neutral-200">{expressProfile.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Shipping Point:</span>
                    <span className="font-semibold text-neutral-800 dark:text-neutral-200 text-right max-w-[200px] truncate">{expressProfile.address}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Courier Method:</span>
                    <span className="font-semibold text-emerald-600 text-right max-w-[200px] truncate">{expressProfile.carrier}</span>
                  </div>
                </div>

                <button 
                  onClick={() => {
                    setExpressChecked(true);
                    showToast({ type: 'info', title: 'Express Settings Saved', message: 'Fast checkout preferences captured successfully!' });
                  }}
                  className="w-full py-2 bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 hover:bg-neutral-800 transition font-bold text-xs rounded-xl cursor-pointer"
                >
                  Save Express Settings
                </button>
              </div>
            </div>
          )}

        </div>
      </div>

    </div>
  );
};

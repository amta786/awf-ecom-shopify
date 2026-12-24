/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import { Video, VideoOff, Users, Heart, Send, Sparkles, Radio, Play, Square, Award, MessageSquare, ShoppingCart, HelpCircle, PhoneCall, Film } from 'lucide-react';
import { LiveKitVideoCallModal } from './LiveKitVideoCallModal';
import { CallRecordingsPanel, VideoCallRecording } from './CallRecordingsPanel';
import { parseJsonOrNull, parseJsonSafe } from '../utils/safeJson';
import { normalizeSellerId } from '../utils/seller';
import { BUNDLED_IMAGES, getFallbackImage, makeAvatarDataUri, resolveImageUrl } from '../utils/imageFallback';

interface SellerLiveStudioProps {
  products: Product[];
}

export const SellerLiveStudio: React.FC<SellerLiveStudioProps> = ({ products }) => {
  const { 
    user,
    isSellerLive, 
    setIsSellerLive, 
    liveStreamProduct, 
    setLiveStreamProduct, 
    liveStreamComments, 
    addLiveComment, 
    formatPrice,
    bargainOffers,
    addBargainComment,
    updateBargainStatus,
    showToast
  } = useApp();

  const activeSellerId = normalizeSellerId(user?.id || 'user_seller');

  const [useWebcam, setUseWebcam] = useState(false);
  const [webcamActive, setWebcamActive] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [streamHeartCount, setStreamHeartCount] = useState(148);
  const [simulatedSales, setSimulatedSales] = useState(0);
  const [viewerCount, setViewerCount] = useState(0);
  const [sellerCommentText, setSellerCommentText] = useState('');
  const [liveHearts, setLiveHearts] = useState<number[]>([]);
  const [isLiveKitModalOpen, setIsLiveKitModalOpen] = useState(false);

  // Seller Bargain negotiation states
  const [sellerBargainTab, setSellerBargainTab] = useState<'comments' | 'bargains' | 'calls' | 'recordings'>('comments');
  const [activeSellerBargainId, setActiveSellerBargainId] = useState<string | null>(null);
  const [counterPriceInput, setCounterPriceInput] = useState('');
  const [privateBargainMsgInput, setPrivateBargainMsgInput] = useState('');
  
  // Real-time Video Call Invitations & Temporary Recordings
  const [videoCallsList, setVideoCallsList] = useState<any[]>([]);
  const [sellerRecordings, setSellerRecordings] = useState<VideoCallRecording[]>([]);
  const [selectedCall, setSelectedCall] = useState<any | null>(null);
  const [selectedCallRoom, setSelectedCallRoom] = useState<string | null>(null);

  // Video Call Readiness Presence State
  const [isReadyForCall, setIsReadyForCall] = useState<boolean>(true);
  const [isUpdatingPresence, setIsUpdatingPresence] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/seller/presence?sellerId=${encodeURIComponent(activeSellerId)}`)
      .then(res => res.ok ? parseJsonSafe(res, { isReadyForCall: false }) : { isReadyForCall: false })
      .then(data => {
        if (!cancelled && typeof data.isReadyForCall === 'boolean') {
          setIsReadyForCall(data.isReadyForCall);
        }
      })
      .catch(err => {
        if (cancelled) return;
        console.warn('Seller presence fetch notice:', err?.message || err);
      });
    return () => {
      cancelled = true;
    };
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

  useEffect(() => {
    if (user?.role !== 'seller' || !user?.id) {
      setVideoCallsList([]);
      setSellerRecordings([]);
      return;
    }

    let isMounted = true;
    const fetchCalls = async () => {
      try {
        const res = await fetch(`/api/livekit/calls?sellerId=${encodeURIComponent(activeSellerId)}`);
        if (res.ok) {
          const data = await parseJsonOrNull<any[]>(res);
          if (isMounted && Array.isArray(data)) {
            const ownCalls = data.filter(c => normalizeSellerId(c.sellerId) === activeSellerId);
            setVideoCallsList(prev => {
              const prevJson = JSON.stringify(prev);
              const newJson = JSON.stringify(ownCalls);
              return prevJson === newJson ? prev : ownCalls;
            });
          }
        }
      } catch (e) {}
    };
    const fetchRecordings = async () => {
      try {
        const res = await fetch(`/api/livekit/recordings?actorId=${encodeURIComponent(activeSellerId)}`);
        if (res.ok) {
          const data = await parseJsonOrNull<VideoCallRecording[]>(res);
          if (isMounted && Array.isArray(data)) {
            setSellerRecordings(data);
          }
        }
      } catch {}
    };
    fetchCalls();
    fetchRecordings();
    const interval = setInterval(() => {
      fetchCalls();
      fetchRecordings();
    }, 5000);
    const onRecordingSaved = () => fetchRecordings();
    window.addEventListener('call-recording-saved', onRecordingSaved);
    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener('call-recording-saved', onRecordingSaved);
    };
  }, [activeSellerId, user?.id, user?.role]);

  const releaseStudioPreviewWebcam = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setWebcamActive(false);
    setUseWebcam(false);
  };

  const handleAcceptStudioCall = async (call: any) => {
    if (user?.role !== 'seller' || !user?.id || normalizeSellerId(call?.sellerId) !== activeSellerId) {
      showToast({
        type: 'warning',
        title: 'Access Restricted',
        message: 'Only the seller who added this product can answer this customer video call.'
      });
      return;
    }
    releaseStudioPreviewWebcam();
    window.dispatchEvent(new CustomEvent('video-call-handled', { detail: { callId: call.id } }));

    try {
      const res = await fetch(`/api/livekit/calls/${call.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'active', actorId: user.id })
      });
      if (!res.ok) {
        const err = await parseJsonOrNull<any>(res);
        showToast({ type: 'warning', title: 'Call Error', message: err?.message || 'Cannot join this video call.' });
        return;
      }
    } catch (e) {}
    setSelectedCall(call);
    setSelectedCallRoom(call.roomName);
    setIsLiveKitModalOpen(true);
  };

  const handleDeclineStudioCall = async (callId: string) => {
    if (user?.role !== 'seller' || !user?.id) return;
    try {
      await fetch(`/api/livekit/calls/${callId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'declined', actorId: user.id })
      });
      setVideoCallsList(prev => prev.map(c => c.id === callId ? { ...c, status: 'declined' } : c));
    } catch (e) {}
  };
  
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  // Manage webcam stream
  useEffect(() => {
    if (useWebcam && isSellerLive) {
      setWebcamError(null);
      
      if (!navigator?.mediaDevices?.getUserMedia) {
        setWebcamActive(false);
        setUseWebcam(false);
        setWebcamError("Camera access is not supported or permitted in this browser frame. Switched to virtual studio backdrop.");
        return;
      }

      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true })
        .then((stream) => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            setWebcamActive(true);
          }
        })
        .catch((err) => {
          console.warn("Initial webcam + audio stream info, retrying with video only:", err);
          // Try video only as fallback
          navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })
            .then((stream) => {
              if (videoRef.current) {
                videoRef.current.srcObject = stream;
                setWebcamActive(true);
              }
            })
            .catch((fallbackErr) => {
              console.warn("Webcam stream info:", fallbackErr?.message || fallbackErr?.name || fallbackErr);
              setWebcamActive(false);
              setUseWebcam(false);
              if (fallbackErr.name === 'NotAllowedError' || fallbackErr.name === 'PermissionDeniedError' || fallbackErr.message?.includes('Permission denied')) {
                setWebcamError("Camera/Microphone permission was denied. You can allow camera access in your browser settings, open in a new tab, or use the virtual studio backdrop.");
              } else {
                setWebcamError(`Camera note: ${fallbackErr.message || fallbackErr.name || 'Access unavailable'}. Switched to virtual studio backdrop.`);
              }
            });
        });
    } else {
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(track => track.stop());
        setWebcamActive(false);
      }
    }

    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [useWebcam, isSellerLive]);

  // Scroll to bottom of chat on new comment
  useEffect(() => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [liveStreamComments]);

  // Simulate viewer behavior, hearts and comments when stream is live
  useEffect(() => {
    let interval: any;
    let heartInterval: any;
    let viewerInterval: any;

    if (isSellerLive) {
      setViewerCount(Math.floor(45 + Math.random() * 30));

      // Fluctuate viewers
      viewerInterval = setInterval(() => {
        setViewerCount(prev => {
          const change = Math.floor(Math.random() * 9) - 4;
          return Math.max(12, prev + change);
        });
      }, 5000);

      // Spawn periodic buyer questions & comments
      const simulatedUsers = [
        { name: 'Nikhil Shinde', avatar: makeAvatarDataUri('Nikhil Shinde') },
        { name: 'Preeti Roy', avatar: makeAvatarDataUri('Preeti Roy') },
        { name: 'Kabir Batra', avatar: makeAvatarDataUri('Kabir Batra') },
        { name: 'Aisha Khan', avatar: makeAvatarDataUri('Aisha Khan') },
        { name: 'John Doe', avatar: makeAvatarDataUri('John Doe') }
      ];

      const productQuestions: Record<string, string[]> = {
        default: [
          "Is this item ready for shipping immediately?",
          "Wow, the design details are so exquisite!",
          "Do we get an invoice for corporate refunds?",
          "Can you explain the lifetime support?",
          "Placed an order just now! Thank you seller!",
          "Is there a bundle package available?"
        ],
        headphones: [
          "Does it support active noise cancellation in windy spots?",
          "How comfortable are the memory foam cups over 6 hours?",
          "Is there an EQ app for tuning the acoustics?",
          "Order placed! Can't wait for pure sound quality."
        ],
        keyboard: [
          "Are the keys hot-swappable with Cherry MX switches?",
          "How long does the battery last on a full USB-C charge?",
          "What material is the top-case frame made from?",
          "That sound is so satisfyingly mechanical!"
        ],
        mug: [
          "Is the stoneware glaze dishwasher and microwave safe?",
          "How well does the thick clay retain espresso heat?",
          "Are these individually hand-thrown on the wheel?",
          "The color speckling looks so rustic and premium!"
        ]
      };

      interval = setInterval(() => {
        const userObj = simulatedUsers[Math.floor(Math.random() * simulatedUsers.length)];
        let questions = productQuestions.default;
        
        if (liveStreamProduct) {
          const nameLower = liveStreamProduct.name.toLowerCase();
          if (nameLower.includes('headphone') || nameLower.includes('audio')) {
            questions = productQuestions.headphones;
          } else if (nameLower.includes('keyboard') || nameLower.includes('type')) {
            questions = productQuestions.keyboard;
          } else if (nameLower.includes('mug') || nameLower.includes('ceramic')) {
            questions = productQuestions.mug;
          }
        }

        const questionText = questions[Math.floor(Math.random() * questions.length)];
        
        addLiveComment({
          id: Date.now() + Math.random(),
          name: userObj.name,
          text: questionText,
          avatar: userObj.avatar
        });

        // Chance of simulated sale
        if (Math.random() > 0.65 && liveStreamProduct) {
          setSimulatedSales(prev => prev + 1);
          addLiveComment({
            id: Date.now() + Math.random(),
            name: 'AWF Notification',
            text: `🎉 ${userObj.name} purchased "${liveStreamProduct.name}" live!`,
            avatar: BUNDLED_IMAGES.ancHeadphones,
            isNotification: true
          });
        }
      }, 7000);

      // Periodically trigger floating hearts
      heartInterval = setInterval(() => {
        setStreamHeartCount(prev => prev + Math.floor(Math.random() * 4) + 1);
        const id = Date.now();
        setLiveHearts(prev => [...prev, id]);
        setTimeout(() => {
          setLiveHearts(prev => prev.filter(h => h !== id));
        }, 1500);
      }, 2500);
    } else {
      setViewerCount(0);
    }

    return () => {
      clearInterval(interval);
      clearInterval(heartInterval);
      clearInterval(viewerInterval);
    };
  }, [isSellerLive, liveStreamProduct]);

  // Handle Starting the Stream
  const startStream = () => {
    if (products.length === 0) {
      showToast({ type: 'warning', title: 'Stream Initialization', message: 'Please list at least one catalog product to demonstrate before going live!' });
      return;
    }
    // Set first product as active showcase if none selected
    if (!liveStreamProduct) {
      setLiveStreamProduct(products[0]);
    }
    setIsSellerLive(true);
    addLiveComment({
      id: Date.now(),
      name: 'Stream Bot',
      text: '🔴 Live broadcast session initialized! Buyers can now see your live feed and place instant orders.',
      avatar: makeAvatarDataUri('Stream Bot'),
      isNotification: true
    });
  };

  // Handle Ending the Stream
  const stopStream = () => {
    setIsSellerLive(false);
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
    }
    setWebcamActive(false);
    setUseWebcam(false);
    setSimulatedSales(0);
    showToast({ type: 'info', title: 'Broadcast Ended', message: 'Broadcast has ended successfully. Performance metrics saved to seller analytics.' });
  };

  // Send merchant response chat
  const sendSellerComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellerCommentText.trim()) return;

    addLiveComment({
      id: Date.now(),
      name: 'Store Host (Seller)',
      text: sellerCommentText,
      avatar: makeAvatarDataUri('Store Host'),
      isMerchant: true
    });
    setSellerCommentText('');
  };

  const triggerHeartClick = () => {
    setStreamHeartCount(prev => prev + 1);
    const id = Date.now();
    setLiveHearts(prev => [...prev, id]);
    setTimeout(() => {
      setLiveHearts(prev => prev.filter(h => h !== id));
    }, 1500);
  };

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-3xl overflow-hidden shadow-xl" id="seller-live-studio-comp">
      
      {/* Visual Header */}
      <div className="p-6 bg-radial-gradient from-red-500/10 via-transparent to-transparent border-b border-neutral-100 dark:border-neutral-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-500/10 text-red-500 text-[10px] font-mono font-bold uppercase tracking-widest border border-red-500/20">
            <Radio className="h-3 w-3 animate-pulse" />
            Live Shopping Broadcaster
          </div>
          <h3 className="text-base font-black font-sans uppercase tracking-tight text-neutral-900 dark:text-white">
            Sellers Demonstration Studio
          </h3>
          <p className="text-xs text-neutral-400">
            Showcase products live, answer real-time buyer questions, send likes, and drive instant storefront buyout conversions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Real-time Presence Toggle */}
          <div className="flex items-center gap-2.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700/80 p-2 px-3 rounded-xl shadow-xs">
            <div className={`p-1.5 rounded-lg ${isReadyForCall ? 'bg-emerald-500/10 text-emerald-500' : 'bg-neutral-200 text-neutral-400 dark:bg-neutral-700 dark:text-neutral-500'}`}>
              {isReadyForCall ? <Video className="h-3.5 w-3.5 animate-pulse" /> : <VideoOff className="h-3.5 w-3.5" />}
            </div>
            <div className="hidden sm:block">
              <div className="flex items-center gap-1">
                <span className={`w-1.5 h-1.5 rounded-full ${isReadyForCall ? 'bg-emerald-500 animate-ping' : 'bg-neutral-400'}`} />
                <span className="text-[11px] font-bold text-neutral-900 dark:text-white">
                  {isReadyForCall ? 'Ready for Calls' : 'Calls Offline'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleTogglePresence}
              disabled={isUpdatingPresence}
              className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                isReadyForCall ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-600'
              }`}
              title="Toggle Ready for Video Call status"
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  isReadyForCall ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {videoCallsList.filter(c => c.status === 'requested').length > 0 ? (
            <button
              onClick={() => {
                const requestedCall = videoCallsList.find(c => c.status === 'requested');
                if (requestedCall) handleAcceptStudioCall(requestedCall);
              }}
              className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs rounded-xl flex items-center gap-2 cursor-pointer shadow-lg shadow-emerald-600/30 ring-2 ring-emerald-400 animate-pulse transition-all transform hover:scale-105"
            >
              <Video className="h-4 w-4 text-emerald-100" />
              <span>📞 Answer Customer Call ({videoCallsList.filter(c => c.status === 'requested').length})</span>
            </button>
          ) : videoCallsList.some(c => c.status === 'active') ? (
            <button
              onClick={() => {
                const latestActive = videoCallsList.find(c => c.status === 'active');
                if (latestActive) handleAcceptStudioCall(latestActive);
              }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center gap-2 cursor-pointer shadow-lg shadow-emerald-600/20 transition"
            >
              <Video className="h-4 w-4 text-emerald-200" />
              <span>Re-Join Active Customer Call</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSellerBargainTab('calls');
                showToast({
                  type: 'info',
                  title: 'Waiting for Buyer Call',
                  message: '1-on-1 video calls connect only when a customer browsing your product requests a consultation.'
                });
              }}
              className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-300 font-bold text-xs rounded-xl flex items-center gap-2 cursor-pointer border border-neutral-200 dark:border-neutral-700 transition"
            >
              <PhoneCall className="h-4 w-4 text-neutral-400" />
              <span>Buyer Call Queue (0)</span>
            </button>
          )}

          {isSellerLive ? (
            <button
              onClick={stopStream}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 cursor-pointer shadow-lg shadow-red-600/15"
            >
              <Square className="h-4 w-4" />
              End Live Broadcast
            </button>
          ) : (
            <button
              onClick={startStream}
              className="px-5 py-2.5 bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold text-xs rounded-xl flex items-center gap-2 cursor-pointer hover:opacity-90 shadow-lg"
            >
              <Play className="h-4 w-4 text-red-500 animate-pulse" />
              Go Live Now
            </button>
          )}
        </div>
      </div>

      <LiveKitVideoCallModal
        isOpen={isLiveKitModalOpen}
        onClose={() => {
          setIsLiveKitModalOpen(false);
          setSelectedCallRoom(null);
          setSelectedCall(null);
        }}
        product={
          (selectedCall?.productId ? products.find(p => p.id === selectedCall.productId) : null) ||
          liveStreamProduct ||
          products[0]
        }
        currentUser={user}
        role="seller"
        callId={selectedCall?.id}
        roomName={selectedCallRoom || selectedCall?.roomName || undefined}
        callTitle={
          selectedCall
            ? `1-on-1 Consultation: ${selectedCall.customerName || 'Customer'} (${selectedCall.productName || 'Item'})`
            : `Seller Studio: Live Consultation Room`
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
        
        {/* Stream Visual Display Screen */}
        <div className="lg:col-span-7 bg-neutral-950 p-4 flex flex-col justify-between relative overflow-hidden select-none min-h-[320px]">
          {/* Heart Bubble Generator */}
          <div className="absolute right-4 bottom-20 flex flex-col gap-2 z-20 pointer-events-none">
            {liveHearts.map(id => (
              <span
                key={id}
                className="text-red-500 text-xl animate-ping absolute"
                style={{ bottom: `${(Date.now() - id) * 0.08}px`, opacity: (1500 - (Date.now() - id)) / 1500 }}
              >
                ❤️
              </span>
            ))}
          </div>

          {/* Header Widgets */}
          <div className="flex justify-between items-start z-10">
            <div className="flex flex-col gap-1.5">
              {isSellerLive ? (
                <span className="px-3 py-1 bg-red-600 text-white font-black font-mono text-[9px] rounded-full uppercase tracking-widest animate-pulse flex items-center gap-1.5 shadow-md">
                  <span className="h-1.5 w-1.5 bg-white rounded-full animate-ping" />
                  LIVE BROADCAST
                </span>
              ) : (
                <span className="px-3 py-1 bg-neutral-800 text-neutral-400 font-black font-mono text-[9px] rounded-full uppercase tracking-widest flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 bg-neutral-500 rounded-full" />
                  STUDIO OFFLINE
                </span>
              )}
            </div>

            {isSellerLive && (
              <div className="flex gap-2">
                <span className="px-2.5 py-1 bg-neutral-900/80 backdrop-blur text-neutral-200 text-[10px] font-mono rounded-xl flex items-center gap-1.5 border border-white/5">
                  <Users className="h-3.5 w-3.5 text-neutral-400" />
                  {viewerCount} watching
                </span>
                <span className="px-2.5 py-1 bg-neutral-900/80 backdrop-blur text-neutral-200 text-[10px] font-mono rounded-xl flex items-center gap-1.5 border border-white/5">
                  <Heart className="h-3.5 w-3.5 text-red-500 fill-red-500" />
                  {streamHeartCount}
                </span>
              </div>
            )}
          </div>

          {/* Video element representing live camera broadcast */}
          <div className="absolute inset-0 flex flex-col items-center justify-center z-0 px-6">
            {isSellerLive ? (
              useWebcam && webcamActive ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-cover transform scale-x-[-1]"
                />
              ) : (
                <div className="text-center space-y-4 max-w-sm mx-auto">
                  {webcamError ? (
                    <div className="bg-red-500/10 border border-red-500/30 p-4 rounded-2xl text-center space-y-2">
                      <p className="text-xs font-black text-red-500 uppercase tracking-wider font-mono flex items-center justify-center gap-1.5">
                        <VideoOff className="h-3.5 w-3.5" />
                        Camera Connection Blocked
                      </p>
                      <p className="text-[10px] text-neutral-300 leading-relaxed">{webcamError}</p>
                      <button 
                        onClick={() => setWebcamError(null)}
                        className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[9px] font-mono font-bold uppercase rounded-lg transition cursor-pointer"
                      >
                        Dismiss to Virtual Studio
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="relative flex items-center justify-center h-16 w-16 mx-auto">
                        <div className="absolute inset-0 bg-red-600/10 rounded-full animate-ping [animation-duration:2.5s]" />
                        <div className="absolute inset-3 bg-amber-500/15 rounded-full animate-ping [animation-duration:1.5s]" />
                        <Video className="h-7 w-7 text-neutral-500" />
                      </div>
                      <div>
                        <p className="text-xs font-black text-white uppercase tracking-wider font-mono">Simulated High-Quality Stream</p>
                        <p className="text-[10px] text-neutral-400 mt-1">Sellers can turn on camera below or showcase live digital render model.</p>
                      </div>
                    </>
                  )}
                </div>
              )
            ) : (
              <div className="text-center space-y-3 px-6">
                <div className="h-12 w-12 rounded-full bg-neutral-900/80 border border-neutral-800 flex items-center justify-center text-neutral-600 mx-auto">
                  <VideoOff className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest font-mono">Stream Standby Lobby</p>
                  <p className="text-[10px] text-neutral-500 mt-1 max-w-xs">Ready to connect. Pick a product from the list, configure camera details, and go live to demo your goods.</p>
                </div>
              </div>
            )}
          </div>

          {/* Active Demonstrated Product Overlay */}
          {isSellerLive && liveStreamProduct && (
            <div className="z-10 bg-neutral-900/95 backdrop-blur border border-white/10 p-3 rounded-2xl flex items-center justify-between gap-4 shadow-2xl animate-slide-up">
              <div className="flex items-center gap-2.5">
                <img
                  src={resolveImageUrl(liveStreamProduct.images?.[0], { kind: 'product', label: liveStreamProduct.name, category: liveStreamProduct.category })}
                  alt={liveStreamProduct.name}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const fallback = getFallbackImage({ kind: 'product', label: liveStreamProduct.name, category: liveStreamProduct.category });
                    if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                  }}
                  className="h-11 w-11 rounded-lg object-cover bg-neutral-800"
                />
                <div className="min-w-0">
                  <p className="text-[10px] font-mono font-black text-amber-400 uppercase tracking-widest">SHOWCASING ITEM</p>
                  <p className="text-xs font-bold text-white truncate max-w-[150px] sm:max-w-[180px]">{liveStreamProduct.name}</p>
                  <p className="text-xs text-emerald-400 font-bold mt-0.5">{formatPrice(liveStreamProduct.price)}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={triggerHeartClick}
                  className="p-2 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl transition cursor-pointer"
                  title="Send Stream Love"
                >
                  ❤️
                </button>
                <div className="px-3 py-1.5 bg-emerald-500/15 border border-emerald-500/20 rounded-xl text-center">
                  <p className="text-[8px] font-mono font-black text-emerald-400 uppercase">Sales Live</p>
                  <p className="text-xs font-black text-white">{simulatedSales}</p>
                </div>
              </div>
            </div>
          )}

          {/* Hardware Camera toggler control bottom left */}
          {isSellerLive && (
            <div className="z-10 flex gap-2">
              <button
                onClick={() => setUseWebcam(!useWebcam)}
                className={`px-2.5 py-1.5 rounded-lg text-[9px] font-mono uppercase font-black tracking-wide cursor-pointer transition ${
                  useWebcam
                    ? 'bg-red-500 text-white border border-red-500/10'
                    : 'bg-neutral-900/80 hover:bg-neutral-800 text-neutral-300 border border-white/5'
                }`}
              >
                {useWebcam ? 'Disconnect Camera' : 'Activate Webcam Video'}
              </button>
            </div>
          )}
        </div>

        {/* Chat, Interactive Reactions, and Product Selector Dashboard */}
        <div className="lg:col-span-5 bg-neutral-50 dark:bg-neutral-950/20 border-l border-neutral-100 dark:border-neutral-800 flex flex-col justify-between min-h-[320px]">
          
          {/* Subtab selector header */}
          <div className="flex border-b border-neutral-100 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 shrink-0">
            <button
              onClick={() => {
                setSellerBargainTab('comments');
                setActiveSellerBargainId(null);
              }}
              className={`flex-1 py-2.5 text-[10px] font-black uppercase font-mono tracking-wider transition ${
                sellerBargainTab === 'comments'
                  ? 'bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white border-b-2 border-neutral-900 dark:border-white'
                  : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300'
              }`}
            >
              💬 General Feed
            </button>
            <button
              onClick={() => setSellerBargainTab('bargains')}
              className={`flex-1 py-2.5 text-[10px] font-black uppercase font-mono tracking-wider transition flex items-center justify-center gap-1.5 ${
                sellerBargainTab === 'bargains'
                  ? 'bg-white dark:bg-neutral-950 text-emerald-600 dark:text-emerald-400 border-b-2 border-emerald-500'
                  : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300'
              }`}
            >
              🤝 Live Bargains
              {bargainOffers.filter(o => o.status === 'pending').length > 0 && (
                <span className="px-1.5 py-0.5 bg-amber-500 text-neutral-950 font-mono font-bold text-[8px] rounded-full animate-pulse">
                  {bargainOffers.filter(o => o.status === 'pending').length}
                </span>
              )}
            </button>

            <button
              onClick={() => setSellerBargainTab('calls')}
              className={`flex-1 py-2.5 text-[10px] font-black uppercase font-mono tracking-wider transition flex items-center justify-center gap-1.5 ${
                sellerBargainTab === 'calls'
                  ? 'bg-white dark:bg-neutral-950 text-emerald-600 dark:text-emerald-400 border-b-2 border-emerald-500'
                  : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300'
              }`}
            >
              📹 Call Invitations
              {videoCallsList.filter(c => c.status === 'requested').length > 0 && (
                <span className="px-1.5 py-0.5 bg-emerald-500 text-white font-mono font-bold text-[8px] rounded-full animate-pulse">
                  {videoCallsList.filter(c => c.status === 'requested').length}
                </span>
              )}
            </button>

            <button
              onClick={() => setSellerBargainTab('recordings')}
              className={`flex-1 py-2.5 text-[10px] font-black uppercase font-mono tracking-wider transition flex items-center justify-center gap-1.5 ${
                sellerBargainTab === 'recordings'
                  ? 'bg-white dark:bg-neutral-950 text-emerald-600 dark:text-emerald-400 border-b-2 border-emerald-500'
                  : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300'
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              Recordings
              {sellerRecordings.length > 0 && (
                <span className="px-1.5 py-0.5 bg-emerald-600 text-white font-mono font-bold text-[8px] rounded-full">
                  {sellerRecordings.length}
                </span>
              )}
            </button>
          </div>

          {sellerBargainTab === 'comments' ? (
            <div className="flex-1 flex flex-col justify-between overflow-hidden h-full">
              {/* Top Panel: Product Picker */}
              <div className="p-4 border-b border-neutral-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-2 shrink-0">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-black font-mono uppercase tracking-widest text-neutral-400">Select Showcase Item</span>
                  {isSellerLive && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  )}
                </div>

                <select
                  value={liveStreamProduct?.id || ''}
                  onChange={(e) => {
                    const selected = products.find(p => p.id === e.target.value);
                    if (selected) setLiveStreamProduct(selected);
                  }}
                  disabled={!isSellerLive}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 focus:outline-hidden disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.name} - {formatPrice(p.price)}</option>
                  ))}
                </select>
              </div>

              {/* Chat Stream View */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-white dark:bg-neutral-900 max-h-[220px] lg:max-h-[280px]">
                {liveStreamComments.map((comment) => (
                  <div 
                    key={comment.id} 
                    className={`flex gap-2 items-start animate-fade-in ${
                      comment.isMerchant ? 'flex-row-reverse' : ''
                    }`}
                  >
                    <img
                      src={resolveImageUrl(comment.avatar, { kind: 'avatar', label: comment.name })}
                      alt={comment.name}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const fallback = getFallbackImage({ kind: 'avatar', label: comment.name });
                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                      }}
                      className="h-6 w-6 rounded-full object-cover shrink-0"
                    />
                    <div className={`p-2.5 rounded-2xl text-[11px] max-w-[85%] ${
                      comment.isNotification 
                        ? 'bg-amber-500/10 border border-amber-500/20 text-neutral-800 dark:text-amber-400 w-full'
                        : comment.isMerchant 
                          ? 'bg-neutral-900 text-white rounded-tr-none' 
                          : 'bg-neutral-50 dark:bg-neutral-950 border border-neutral-100 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 rounded-tl-none shadow-xs'
                    }`}>
                      <p className="font-bold text-[9px] flex items-center gap-1">
                        {comment.name}
                        {comment.isMerchant && (
                          <span className="px-1 py-0.2 bg-amber-500 text-neutral-950 text-[7px] uppercase font-black font-mono rounded">Host</span>
                        )}
                      </p>
                      <p className="mt-0.5 leading-relaxed">{comment.text}</p>
                    </div>
                  </div>
                ))}
                <div ref={chatBottomRef} />
              </div>

              {/* Bottom Chat Publisher */}
              <form onSubmit={sendSellerComment} className="p-3 border-t border-neutral-100 dark:border-neutral-800 flex gap-2 bg-white dark:bg-neutral-900 shrink-0">
                <input
                  type="text"
                  value={sellerCommentText}
                  onChange={(e) => setSellerCommentText(e.target.value)}
                  placeholder={isSellerLive ? "Reply to active buyers..." : "Standby (Go Live to chat)"}
                  disabled={!isSellerLive}
                  className="flex-1 px-3 py-2 text-xs rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 focus:outline-hidden disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!isSellerLive}
                  className="px-3.5 bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 rounded-xl font-bold text-xs flex items-center justify-center disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          ) : sellerBargainTab === 'bargains' ? (
            <div className="flex-1 flex flex-col justify-between overflow-hidden bg-white dark:bg-neutral-900">
              {activeSellerBargainId === null ? (
                /* List of incoming buyer bargain price offers */
                <div className="p-4 flex-1 overflow-y-auto space-y-3">
                  <div className="text-center space-y-1 pb-2 border-b border-neutral-100 dark:border-neutral-800">
                    <h4 className="text-xs font-black uppercase font-mono text-emerald-600 dark:text-emerald-400">🤝 Bargain Offers Dashboard</h4>
                    <p className="text-[10px] text-neutral-400">Review live bidder offers, negotiate prices, or approve live sales!</p>
                  </div>

                  {bargainOffers.length === 0 ? (
                    <div className="py-12 text-center space-y-2">
                      <div className="h-10 w-10 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-400 mx-auto">
                        🤝
                      </div>
                      <p className="text-[10px] text-neutral-400">No active bargain proposals from buyers right now.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {bargainOffers.map((offer) => {
                        const discountPercent = Math.round(((offer.originalPrice - offer.offeredPrice) / offer.originalPrice) * 100);
                        return (
                          <div 
                            key={offer.id}
                            className="p-3 bg-neutral-50 dark:bg-neutral-950 rounded-xl border border-neutral-100 dark:border-neutral-800/60 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-neutral-900 dark:text-neutral-200 text-[11px]">{offer.userName}</span>
                                <span className={`px-1.5 py-0.2 text-[8px] font-mono font-black uppercase rounded ${
                                  offer.status === 'pending' ? 'bg-amber-500/10 text-amber-500' :
                                  offer.status === 'accepted' ? 'bg-emerald-500/10 text-emerald-500' :
                                  offer.status === 'countered' ? 'bg-blue-500/10 text-blue-500' :
                                  'bg-red-500/10 text-red-500'
                                }`}>
                                  {offer.status}
                                </span>
                              </div>
                              <p className="text-[10px] text-neutral-400 truncate mt-0.5">{offer.productName}</p>
                              <div className="flex gap-1.5 items-baseline mt-1 text-[10px]">
                                <span className="text-neutral-400 line-through">{formatPrice(offer.originalPrice)}</span>
                                <span className="font-mono font-bold text-emerald-500">{formatPrice(offer.offeredPrice)}</span>
                                <span className="text-[9px] font-black text-red-500 font-mono">(-{discountPercent}%)</span>
                              </div>
                            </div>

                            <button
                              onClick={() => {
                                setActiveSellerBargainId(offer.id);
                                setCounterPriceInput('');
                              }}
                              className="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-neutral-800 dark:hover:bg-neutral-700 text-[10px] font-bold rounded-lg cursor-pointer transition shrink-0"
                            >
                              Negotiate
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                /* Interactive single customer price negotiation room */
                (() => {
                  const activeOffer = bargainOffers.find(o => o.id === activeSellerBargainId);
                  if (!activeOffer) {
                    setActiveSellerBargainId(null);
                    return null;
                  }

                  const handleMerchantSubmitCounter = (e: React.FormEvent) => {
                    e.preventDefault();
                    const val = Number(counterPriceInput);
                    if (isNaN(val) || val <= 0) {
                      showToast({ type: 'warning', title: 'Invalid Counter Price', message: 'Please enter a valid counter price.' });
                      return;
                    }
                    updateBargainStatus(activeOffer.id, 'countered', val);
                    addBargainComment(activeOffer.id, 'seller', 'Store Host', `I can counter offer a special rate of ${formatPrice(val)}. Let me know if that works!`);
                    setCounterPriceInput('');
                  };

                  const handleMerchantSubmitChat = (e: React.FormEvent) => {
                    e.preventDefault();
                    if (!privateBargainMsgInput.trim()) return;
                    addBargainComment(activeOffer.id, 'seller', 'Store Host', privateBargainMsgInput);
                    setPrivateBargainMsgInput('');
                  };

                  return (
                    <div className="flex flex-col flex-1 overflow-hidden h-full">
                      {/* Back header bar */}
                      <div className="p-2.5 bg-neutral-100 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveSellerBargainId(null)}
                          className="text-[10px] font-bold text-neutral-500 hover:text-neutral-900 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                        >
                          ← Back to Offers
                        </button>
                        <span className="text-[10px] font-mono font-black text-neutral-400 uppercase tracking-wider">
                          Bidder: {activeOffer.userName}
                        </span>
                      </div>

                      {/* Status and Action Buttons */}
                      <div className="p-3 bg-neutral-50 dark:bg-neutral-950 border-b border-neutral-100 dark:border-neutral-800 space-y-2.5 shrink-0">
                        <div className="flex justify-between items-center text-[11px]">
                          <div>
                            <p className="text-[9px] text-neutral-400 font-mono">Buyer's Live Bid Rate</p>
                            <p className="font-mono font-bold text-emerald-500 text-sm mt-0.5">{formatPrice(activeOffer.offeredPrice)}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-[9px] text-neutral-400 font-mono">Retail Price</p>
                            <p className="font-mono text-neutral-400 line-through mt-0.5">{formatPrice(activeOffer.originalPrice)}</p>
                          </div>
                        </div>

                        {activeOffer.status === 'pending' && (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                updateBargainStatus(activeOffer.id, 'accepted');
                                addBargainComment(activeOffer.id, 'seller', 'Store Host', `Outstanding! I've approved your live bid of ${formatPrice(activeOffer.offeredPrice)}. Go ahead and check out now!`);
                              }}
                              className="flex-1 py-1 px-2.5 bg-emerald-500 hover:bg-emerald-600 text-neutral-950 font-black text-[9px] font-mono uppercase rounded-lg transition cursor-pointer"
                            >
                              Approve Rate
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                updateBargainStatus(activeOffer.id, 'rejected');
                                addBargainComment(activeOffer.id, 'seller', 'Store Host', `Thank you for your interest, but we cannot afford to go that low for our custom materials.`);
                              }}
                              className="px-2.5 py-1 bg-red-500 hover:bg-red-600 text-white font-black text-[9px] font-mono uppercase rounded-lg transition cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        )}

                        {/* Counter Proposer Section */}
                        {activeOffer.status !== 'accepted' && (
                          <form onSubmit={handleMerchantSubmitCounter} className="flex gap-1.5 pt-1 border-t border-neutral-100 dark:border-neutral-800/40">
                            <input 
                              type="number"
                              placeholder="Counter Price..."
                              value={counterPriceInput}
                              onChange={(e) => setCounterPriceInput(e.target.value)}
                              className="flex-1 px-2.5 py-1 text-[10px] bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg focus:outline-hidden font-mono font-bold"
                            />
                            <button
                              type="submit"
                              className="px-3 bg-blue-500 hover:bg-blue-600 text-white text-[9px] font-bold font-mono uppercase rounded-lg cursor-pointer transition"
                            >
                              Counter
                            </button>
                          </form>
                        )}
                        
                        {activeOffer.status === 'accepted' && (
                          <div className="p-1 text-center bg-emerald-500/15 border border-emerald-500/20 rounded-lg text-emerald-500 text-[9px] font-mono font-black uppercase tracking-wider animate-pulse">
                            🎉 Deal Locked at {formatPrice(activeOffer.offeredPrice)}
                          </div>
                        )}
                      </div>

                      {/* Conversation Feed */}
                      <div className="flex-1 overflow-y-auto p-3 space-y-2 text-[10px] bg-neutral-50/50 dark:bg-neutral-950/5 max-h-[140px] md:max-h-[170px]">
                        {activeOffer.comments.map((comment) => (
                          <div key={comment.id} className="space-y-0.5 animate-fade-in">
                            <div className={`flex items-baseline gap-1.5 ${
                              comment.sender === 'seller' ? 'justify-end' : 
                              comment.sender === 'system' ? 'justify-center' : ''
                            }`}>
                              <span className={`font-black text-[8px] font-mono uppercase ${
                                comment.sender === 'seller' ? 'text-blue-500' :
                                comment.sender === 'customer' ? 'text-emerald-500' : 'text-neutral-400'
                              }`}>
                                {comment.senderName}
                              </span>
                              <span className="text-[7px] text-neutral-400 font-mono">
                                {new Date(comment.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                            <div className={`flex ${
                              comment.sender === 'seller' ? 'justify-end' : 
                              comment.sender === 'system' ? 'justify-center' : ''
                            }`}>
                              <p className={`p-1.5 rounded-lg border max-w-[85%] leading-normal ${
                                comment.sender === 'seller' 
                                  ? 'bg-blue-500/5 border-blue-500/10 text-neutral-800 dark:text-neutral-200 text-right' 
                                  : comment.sender === 'customer'
                                  ? 'bg-emerald-500/5 border-emerald-500/10 text-neutral-800 dark:text-neutral-200'
                                  : 'bg-neutral-100 dark:bg-neutral-850 border-transparent text-neutral-500 text-center text-[8px] italic font-mono'
                              }`}>
                                {comment.text}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Interactive Chat Input */}
                      <form onSubmit={handleMerchantSubmitChat} className="p-2 border-t border-neutral-100 dark:border-neutral-800 flex gap-1.5 bg-neutral-100 dark:bg-neutral-900 shrink-0">
                        <input 
                          type="text" 
                          value={privateBargainMsgInput}
                          onChange={(e) => setPrivateBargainMsgInput(e.target.value)}
                          placeholder={`Message ${activeOffer.userName}...`}
                          className="flex-1 px-3 py-1.5 text-[10px] rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 focus:outline-hidden"
                        />
                        <button type="submit" className="px-3 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-[10px] font-bold cursor-pointer">
                          Send
                        </button>
                      </form>
                    </div>
                  );
                })()
              )}
            </div>
          ) : sellerBargainTab === 'calls' ? (
            /* Video Call Invitations Panel */
            <div className="flex-1 flex flex-col justify-between overflow-hidden h-full p-3 space-y-3">
              <div className="flex justify-between items-center pb-2 border-b border-neutral-100 dark:border-neutral-800">
                <span className="text-[10px] font-black font-mono uppercase tracking-widest text-neutral-400">
                  Incoming Live Video Call Requests ({videoCallsList.length})
                </span>
                <span className="flex items-center gap-1 text-[9px] font-mono font-bold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live Polling
                </span>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 max-h-[320px]">
                {videoCallsList.length === 0 ? (
                  <div className="text-center py-10 space-y-2 text-neutral-400">
                    <Video className="w-8 h-8 mx-auto text-neutral-300 dark:text-neutral-700" />
                    <p className="text-xs font-semibold">No active video call requests</p>
                    <p className="text-[10px]">When a buyer requests a 1-on-1 consultation, it will pop up here in real time.</p>
                  </div>
                ) : (
                  videoCallsList.map((call) => (
                    <div
                      key={call.id}
                      className={`p-3 rounded-2xl border transition-all ${
                        call.status === 'requested'
                          ? 'bg-emerald-500/10 border-emerald-500/40 shadow-sm animate-pulse-subtle'
                          : call.status === 'active'
                          ? 'bg-blue-500/5 border-blue-500/20'
                          : 'bg-neutral-100 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 opacity-60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-xs text-neutral-900 dark:text-white">
                              {call.customerName || 'Valued Customer'}
                            </span>
                            <span className={`text-[8px] font-mono font-bold uppercase px-1.5 py-0.5 rounded ${
                              call.status === 'requested'
                                ? 'bg-amber-500 text-neutral-950 animate-pulse'
                                : call.status === 'active'
                                ? 'bg-emerald-500 text-white'
                                : 'bg-neutral-500 text-white'
                            }`}>
                              {call.status}
                            </span>
                          </div>
                          <p className="text-[10px] text-neutral-500 mt-0.5">
                            Item: <span className="font-semibold text-neutral-700 dark:text-neutral-300">{call.productName}</span>
                          </p>
                          <p className="text-[8px] font-mono text-neutral-400 mt-0.5">
                            Requested: {new Date(call.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>

                        {call.status === 'requested' && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleAcceptStudioCall(call)}
                              className="px-3.5 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs rounded-xl shadow-md shadow-emerald-600/30 transition cursor-pointer ring-1 ring-emerald-400 flex items-center gap-1"
                            >
                              <span>📞 Answer Call</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeclineStudioCall(call.id)}
                              className="px-2.5 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 font-bold text-[10px] rounded-xl border border-red-500/20 transition cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        )}

                        {call.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => handleAcceptStudioCall(call)}
                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-[10px] rounded-xl cursor-pointer"
                          >
                            Re-Join Call
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            /* Temporary Call Recordings & Email Delivery Panel */
            <div className="flex-1 flex flex-col overflow-hidden h-full p-3 space-y-3">
              <div className="flex justify-between items-center pb-2 border-b border-neutral-100 dark:border-neutral-800">
                <span className="text-[10px] font-black font-mono uppercase tracking-widest text-neutral-400">
                  Temporary Call Recordings ({sellerRecordings.length})
                </span>
                <span className="text-[9px] font-mono text-amber-500">Auto-expiring storage</span>
              </div>
              <div className="flex-1 overflow-y-auto max-h-[340px] pr-1">
                <CallRecordingsPanel
                  recordings={sellerRecordings}
                  actorId={activeSellerId}
                  defaultRole="seller"
                  defaultEmail={user?.email || ''}
                  onRecordingUpdated={(updated) => {
                    setSellerRecordings((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
                  }}
                  onRecordingDeleted={(deletedId) => {
                    setSellerRecordings((prev) => prev.filter((r) => r.id !== deletedId));
                  }}
                />
              </div>
            </div>
          )}

        </div>

      </div>

    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import { Mic, MicOff, Volume2, VolumeX, X, Sparkles, ArrowRight, ShoppingCart, Search, CheckCircle2, Cpu, Zap, Star } from 'lucide-react';
import { parseJsonOrNull, parseJsonSafe } from '../utils/safeJson';
import { resolveImageUrl, getFallbackImage } from '../utils/imageFallback';

interface VoiceAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const VoiceAssistantModal: React.FC<VoiceAssistantModalProps> = ({ isOpen, onClose }) => {
  const { addToCart, setView, setSearchQuery, formatPrice, showToast } = useApp();
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [conversation, setConversation] = useState<Array<{ sender: 'user' | 'assistant'; text: string; recommendation?: Product | null; action?: string }>>([
    {
      sender: 'assistant',
      text: "Hello! I am your AWF Voice Shopping Concierge. Tell me what you're looking for, and I'll find the absolute best product in the market and help you purchase it!",
    },
  ]);
  const [loading, setLoading] = useState(false);
  const [speechEnabled, setSpeechEnabled] = useState(true);
  const recognitionRef = useRef<any>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Scroll to bottom of chat
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [conversation, loading]);

  // Setup Speech Recognition API if available
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onresult = (event: any) => {
          let currentTranscript = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            currentTranscript += event.results[i][0].transcript;
          }
          setTranscript(currentTranscript);
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognition.onerror = () => {
          setIsListening(false);
        };

        recognitionRef.current = recognition;
      }
    }
  }, []);

  const speakText = (text: string) => {
    if (!speechEnabled || typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speech synthesis errors
    }
  };

  const toggleListening = () => {
    const recognition = recognitionRef.current;
    if (!recognition) {
      showToast({ type: 'warning', title: 'Speech Not Supported', message: 'Voice recognition is not supported in this browser. Please type your query.' });
      return;
    }

    if (isListening) {
      try {
        recognition.stop();
      } catch {}
      setIsListening(false);
    } else {
      setTranscript('');
      try {
        recognition.start();
        setIsListening(true);
      } catch (err) {
        console.warn('Speech recognition start failed:', err);
        setIsListening(false);
      }
    }
  };

  const handleSendMessage = async (queryText?: string) => {
    const textToSend = (queryText !== undefined ? queryText : transcript).trim();
    if (!textToSend) return;

    if (isListening && recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
      setIsListening(false);
    }

    const userMsg = { sender: 'user' as const, text: textToSend };
    setConversation((prev) => [...prev, userMsg]);
    setTranscript('');
    setLoading(true);

    try {
      const res = await fetch('/api/gemini/voice-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: textToSend }),
      });
      const data = await parseJsonSafe<any>(res, {});

      let recommendedProduct: Product | null = null;
      if (data?.recommendedProductId) {
        const prodRes = await fetch(`/api/products/${encodeURIComponent(data.recommendedProductId)}`, { cache: 'no-store' });
        if (prodRes.ok) {
          recommendedProduct = await parseJsonSafe<Product>(prodRes, null);
        }
      }

      const assistantReply = data?.reply || "I've analyzed market options for you. Here is our top recommendation.";
      speakText(assistantReply);

      setConversation((prev) => [
        ...prev,
        {
          sender: 'assistant',
          text: assistantReply,
          recommendation: recommendedProduct,
          action: data?.suggestedAction,
        },
      ]);

      if (data?.targetSearchQuery && data?.suggestedAction === 'search') {
        setSearchQuery(data.targetSearchQuery);
      }
    } catch (err: any) {
      const fallbackReply = "I am having trouble connecting to the AI assistant right now, but you can browse our top-rated products in the catalog.";
      speakText(fallbackReply);
      setConversation((prev) => [
        ...prev,
        { sender: 'assistant', text: fallbackReply },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl bg-white dark:bg-neutral-900 shadow-2xl border border-neutral-200 dark:border-neutral-800 flex flex-col h-[620px]">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-neutral-900 via-neutral-800 to-neutral-900 text-white p-5 flex items-center justify-between border-b border-neutral-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <Sparkles className="h-5 w-5 animate-pulse" />
            </div>
            <div>
              <h3 className="font-bold text-sm tracking-tight flex items-center gap-2">
                AWF Voice AI Concierge
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[9px] uppercase border border-emerald-500/30">
                  Gemini Active
                </span>
              </h3>
              <p className="text-[11px] text-neutral-400">
                Speak or type to search market bests &amp; checkout instantly
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSpeechEnabled(!speechEnabled)}
              className={`p-2 rounded-xl transition cursor-pointer ${
                speechEnabled ? 'bg-emerald-500/20 text-emerald-400' : 'bg-neutral-800 text-neutral-400'
              }`}
              title={speechEnabled ? 'Mute Voice' : 'Enable Voice'}
            >
              {speechEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Chat Conversation Scroll Area */}
        <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-5 space-y-4 bg-neutral-50/50 dark:bg-neutral-950/40">
          {conversation.map((msg, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'} space-y-2`}
            >
              <div
                className={`max-w-[85%] p-4 rounded-2xl text-xs leading-relaxed shadow-xs ${
                  msg.sender === 'user'
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 rounded-br-xs font-medium'
                    : 'bg-white dark:bg-neutral-800 text-neutral-800 dark:text-neutral-100 border border-neutral-200/80 dark:border-neutral-700 rounded-bl-xs'
                }`}
              >
                {msg.text}
              </div>

              {/* Recommended Product Card attachment */}
              {msg.recommendation && (
                <div className="w-full max-w-[90%] bg-white dark:bg-neutral-800 border border-emerald-500/30 rounded-2xl p-3.5 shadow-md space-y-3 animate-in slide-in-from-bottom-2">
                  <div className="flex items-center gap-3">
                    <img
                      src={resolveImageUrl(msg.recommendation.images?.[0], { kind: 'product', label: msg.recommendation.name })}
                      alt={msg.recommendation.name}
                      onError={(e) => {
                        const fallback = getFallbackImage({ kind: 'product', label: msg.recommendation?.name });
                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                      }}
                      className="h-14 w-14 rounded-xl object-cover shrink-0 border border-neutral-200 dark:border-neutral-700"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-mono text-[9px] uppercase font-bold mb-0.5">
                        Best Market Value
                      </span>
                      <h4 className="font-bold text-xs text-neutral-900 dark:text-white truncate">
                        {msg.recommendation.name}
                      </h4>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="font-mono font-bold text-neutral-950 dark:text-white text-xs">
                          {formatPrice(msg.recommendation.price)}
                        </span>
                        {msg.recommendation.rating && (
                          <span className="flex items-center gap-1 text-[10px] text-amber-500 font-bold">
                            <Star className="h-3 w-3 fill-amber-500" />
                            {msg.recommendation.rating}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1 border-t border-neutral-100 dark:border-neutral-700/60">
                    <button
                      type="button"
                      onClick={() => {
                        addToCart(msg.recommendation!.id, {}, 1, undefined, msg.recommendation!);
                        showToast({ type: 'cart', title: 'Added by Voice AI', message: `${msg.recommendation!.name} added to cart.` });
                      }}
                      className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs"
                    >
                      <ShoppingCart className="h-3.5 w-3.5" />
                      Add to Cart
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        addToCart(msg.recommendation!.id, {}, 1, undefined, msg.recommendation!);
                        onClose();
                        setView('checkout');
                      }}
                      className="flex-1 py-2 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-neutral-950 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      Buy Now &amp; Checkout
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-neutral-400 bg-white dark:bg-neutral-800 p-3 rounded-2xl w-fit border border-neutral-200 dark:border-neutral-700 animate-pulse">
              <div className="h-2 w-2 rounded-full bg-emerald-500 animate-bounce" />
              <span>AI Concierge is searching market &amp; inventory...</span>
            </div>
          )}
        </div>

        {/* Quick Suggestion Pills */}
        <div className="px-5 py-2.5 bg-white dark:bg-neutral-900 border-t border-neutral-100 dark:border-neutral-800 flex items-center gap-2 overflow-x-auto text-[11px]">
          <span className="text-neutral-400 font-medium shrink-0">Try asking:</span>
          {[
            "Find best wireless headphones",
            "What's the best smart watch under $200?",
            "Show me top artisanal ceramic mugs",
            "Add ANC Headphones to cart",
          ].map((suggestion, sIdx) => (
            <button
              key={sIdx}
              type="button"
              onClick={() => handleSendMessage(suggestion)}
              className="px-2.5 py-1 rounded-full bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 whitespace-nowrap transition cursor-pointer font-medium"
            >
              &ldquo;{suggestion}&rdquo;
            </button>
          ))}
        </div>

        {/* Footer Voice Mic & Text Input Controls */}
        <div className="p-4 bg-white dark:bg-neutral-900 border-t border-neutral-200 dark:border-neutral-800 flex items-center gap-3">
          <button
            type="button"
            onClick={toggleListening}
            className={`p-3.5 rounded-2xl flex items-center justify-center transition cursor-pointer shadow-md ${
              isListening
                ? 'bg-red-600 text-white animate-pulse ring-4 ring-red-300 dark:ring-red-950'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white ring-2 ring-emerald-300/40'
            }`}
            title={isListening ? 'Stop Listening' : 'Start Voice Recording'}
          >
            {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex-1 flex items-center gap-2"
          >
            <input
              type="text"
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder={isListening ? 'Listening to your voice...' : 'Type a request or tap mic to speak...'}
              className="flex-1 px-4 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-xs text-neutral-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/50"
            />
            <button
              type="submit"
              disabled={loading || !transcript.trim()}
              className="px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-neutral-950 font-bold text-xs transition cursor-pointer disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </div>

      </div>
    </div>
  );
};

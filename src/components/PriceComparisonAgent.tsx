/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Globe, Sparkles, ExternalLink, AlertCircle, CheckCircle, TrendingDown, TrendingUp, HelpCircle } from 'lucide-react';
import { Product, PriceComparisonResult } from '../types';
import { useApp } from '../context/AppContext';
import { parseJsonOrNull, parseJsonOrThrow } from '../utils/safeJson';

interface PriceComparisonAgentProps {
  product: Product;
}

export const PriceComparisonAgent: React.FC<PriceComparisonAgentProps> = ({ product }) => {
  const { formatPrice } = useApp();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PriceComparisonResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<string>('');

  const finalPrice = product.price * (1 - product.discount / 100);

  const steps = [
    'Initializing Price Comparison Agent...',
    'Querying Google Search index for live listings...',
    'Retrieving price data from competitor catalogs...',
    'Analyzing shipping rates, warranty policies, and trust ratings...',
    'Evaluating relative product specifications...',
    'Structuring live price comparison matrix...',
    'Drafting final recommendation report...'
  ];

  const handleCompare = async () => {
    setLoading(true);
    setError(null);
    setResult(null);

    // Dynamic steps simulation while loading
    let currentStepIdx = 0;
    setStep(steps[0]);
    const interval = setInterval(() => {
      if (currentStepIdx < steps.length - 1) {
        currentStepIdx++;
        setStep(steps[currentStepIdx]);
      }
    }, 1800);

    try {
      const response = await fetch('/api/gemini/compare-price', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          productName: product.name,
          productBrand: product.brand,
          price: finalPrice,
          description: product.description,
        }),
      });

      if (!response.ok) {
        const errData = await parseJsonOrNull<{ message?: string }>(response);
        throw new Error(errData?.message || 'Failed to analyze live web prices.');
      }

      const data = await parseJsonOrThrow<PriceComparisonResult>(response, 'Failed to analyze live web prices.');
      setResult(data);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'An error occurred while comparing prices.');
    } finally {
      clearInterval(interval);
      setLoading(false);
    }
  };

  // Helper function to render markdown in a safe, elegant way without react-markdown dependencies
  const renderMarkdown = (text: string) => {
    return text.split('\n').map((line, idx) => {
      let trimmed = line.trim();
      
      // Headers
      if (trimmed.startsWith('### ')) {
        return (
          <h5 key={idx} className="text-sm font-bold text-neutral-900 dark:text-neutral-100 mt-4 mb-2 font-sans tracking-tight">
            {trimmed.substring(4)}
          </h5>
        );
      }
      if (trimmed.startsWith('## ')) {
        return (
          <h4 key={idx} className="text-base font-black text-neutral-950 dark:text-white mt-5 mb-2 font-sans tracking-tight">
            {trimmed.substring(3)}
          </h4>
        );
      }
      if (trimmed.startsWith('# ')) {
        return (
          <h3 key={idx} className="text-lg font-black text-neutral-950 dark:text-white mt-6 mb-3 font-sans tracking-tight">
            {trimmed.substring(2)}
          </h3>
        );
      }

      // Bullet points
      if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
        return (
          <li key={idx} className="ml-4 list-disc text-xs text-neutral-600 dark:text-neutral-400 my-1 leading-relaxed">
            {parseBoldText(trimmed.substring(2))}
          </li>
        );
      }

      // Standard paragraphs
      if (trimmed.length === 0) return <div key={idx} className="h-2" />;

      return (
        <p key={idx} className="text-xs text-neutral-600 dark:text-neutral-400 my-2 leading-relaxed">
          {parseBoldText(line)}
        </p>
      );
    });
  };

  const parseBoldText = (text: string) => {
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} className="font-extrabold text-neutral-900 dark:text-neutral-100">{part.slice(2, -2)}</strong>;
      }
      return part;
    });
  };

  return (
    <div className="border border-neutral-150 dark:border-neutral-800 rounded-3xl p-6 bg-white dark:bg-neutral-900 shadow-xl shadow-neutral-100/40 dark:shadow-none space-y-6" id="price-comparison-agent-box">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-neutral-100 dark:border-neutral-800">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-gradient-to-tr from-neutral-900 to-neutral-700 dark:from-white dark:to-neutral-300 rounded-xl shadow-md shrink-0">
            <Sparkles className="h-5 w-5 text-white dark:text-neutral-950 animate-pulse" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-black tracking-wide text-neutral-900 dark:text-neutral-100 uppercase font-mono">
                Live Price Comparison AI Agent
              </h4>
              {result?.isFallback && (
                <span className="px-2 py-0.5 text-[9px] font-extrabold uppercase font-mono bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 rounded-md border border-amber-200/50 dark:border-amber-900/40 shrink-0">
                  Backup Mode
                </span>
              )}
            </div>
            <p className="text-[11px] text-neutral-500 font-medium">
              Powered by Gemini 3.5 & Google Search Grounding technology
            </p>
          </div>
        </div>

        {!loading && !result && (
          <button
            onClick={handleCompare}
            className="w-full sm:w-auto px-5 py-2 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-neutral-950 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer shadow-md"
            id="btn-trigger-price-compare"
          >
            <Search className="h-3.5 w-3.5" />
            Scan Live Market Price
          </button>
        )}
      </div>

      <AnimatePresence mode="wait">
        {loading && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="py-12 flex flex-col items-center text-center space-y-6"
            key="loading-state"
          >
            <div className="relative">
              {/* Spinning / Pulsing Radar Animation */}
              <div className="absolute inset-0 bg-neutral-150 dark:bg-neutral-800 rounded-full animate-ping scale-150 opacity-20" />
              <div className="h-16 w-16 bg-neutral-50 dark:bg-neutral-800/60 rounded-full border border-neutral-200 dark:border-neutral-700 flex items-center justify-center relative">
                <Globe className="h-7 w-7 text-neutral-800 dark:text-neutral-200 animate-spin" />
              </div>
            </div>

            <div className="space-y-2 max-w-md">
              <h5 className="text-xs font-bold text-neutral-900 dark:text-neutral-200 uppercase font-mono tracking-widest animate-pulse">
                Agent Status: Searching Market...
              </h5>
              <p className="text-[11px] text-neutral-500 font-semibold px-4 h-8 flex items-center justify-center">
                {step}
              </p>
            </div>
          </motion.div>
        )}

        {error && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="p-4 bg-red-50/50 dark:bg-red-950/10 border border-red-100 dark:border-red-950/30 rounded-2xl flex items-start gap-3"
            key="error-state"
          >
            <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h5 className="text-xs font-bold text-red-700 dark:text-red-400">Agent Search Interrupted</h5>
              <p className="text-[11px] text-red-600 dark:text-red-300 leading-relaxed">{error}</p>
              <button
                onClick={handleCompare}
                className="mt-2 text-[11px] font-bold text-neutral-900 dark:text-white underline hover:opacity-80"
              >
                Retry Live Comparison
              </button>
            </div>
          </motion.div>
        )}

        {result && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-6"
            key="result-state"
          >
            {/* Price Difference Bento-card */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 bg-neutral-50 dark:bg-neutral-800/30 rounded-2xl border border-neutral-100 dark:border-neutral-800 flex flex-col justify-between">
                <span className="text-[10px] font-bold text-neutral-400 uppercase font-mono tracking-wider">
                  Our Store Price
                </span>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-lg font-black font-mono text-neutral-900 dark:text-white">
                    {formatPrice(finalPrice)}
                  </span>
                </div>
              </div>

              <div className="p-4 bg-neutral-50 dark:bg-neutral-800/30 rounded-2xl border border-neutral-100 dark:border-neutral-800 flex flex-col justify-between">
                <span className="text-[10px] font-bold text-neutral-400 uppercase font-mono tracking-wider">
                  Avg Market Price
                </span>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-lg font-black font-mono text-neutral-900 dark:text-white">
                    {formatPrice(result.avgWebPrice)}
                  </span>
                </div>
              </div>

              <div className="p-4 bg-neutral-50 dark:bg-neutral-800/30 rounded-2xl border border-neutral-100 dark:border-neutral-800 flex flex-col justify-between">
                <span className="text-[10px] font-bold text-neutral-400 uppercase font-mono tracking-wider">
                  Market Rating
                </span>
                <div className="mt-2 flex items-center gap-1.5">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase font-mono ${
                    result.priceRating.toLowerCase().includes('great') || result.priceRating.toLowerCase().includes('deal')
                      ? 'bg-green-50 text-green-700 dark:bg-green-950/20 dark:text-green-400'
                      : result.priceRating.toLowerCase().includes('fair')
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/20 dark:text-blue-400'
                        : 'bg-yellow-50 text-yellow-700 dark:bg-yellow-950/20 dark:text-yellow-400'
                  }`}>
                    {result.priceRating}
                  </span>
                </div>
              </div>
            </div>

            {/* Savings Indicator */}
            {finalPrice < result.avgWebPrice ? (
              <div className="p-4 bg-green-50/50 dark:bg-green-950/10 border border-green-100/80 dark:border-green-900/40 rounded-2xl flex items-center gap-3">
                <div className="p-2 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 rounded-xl shrink-0">
                  <TrendingDown className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-green-800 dark:text-green-400">
                    You save {formatPrice(result.avgWebPrice - finalPrice)}!
                  </p>
                  <p className="text-[11px] text-green-600 dark:text-green-500 mt-0.5 font-medium">
                    This product is listed at {(((result.avgWebPrice - finalPrice) / result.avgWebPrice) * 100).toFixed(0)}% below the average live market rate.
                  </p>
                </div>
              </div>
            ) : finalPrice > result.avgWebPrice ? (
              <div className="p-4 bg-yellow-50/50 dark:bg-yellow-950/10 border border-yellow-105/80 dark:border-yellow-900/30 rounded-2xl flex items-center gap-3">
                <div className="p-2 bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400 rounded-xl shrink-0">
                  <TrendingUp className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-yellow-800 dark:text-yellow-400 font-semibold">
                    Market price is slightly lower
                  </p>
                  <p className="text-[11px] text-yellow-600 dark:text-yellow-500 mt-0.5">
                    However, our store offers free standard shipping, extended coverage, and verified brand warranty. Check the advice below!
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-blue-50/50 dark:bg-blue-950/10 border border-blue-100/80 dark:border-blue-900/30 rounded-2xl flex items-center gap-3">
                <div className="p-2 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 rounded-xl shrink-0">
                  <CheckCircle className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-blue-800 dark:text-blue-400 font-semibold">
                    Perfectly aligned with market value
                  </p>
                  <p className="text-[11px] text-blue-600 dark:text-blue-500 mt-0.5">
                    This matches exactly the current live internet average. Ready for immediate checkout!
                  </p>
                </div>
              </div>
            )}

            {/* Catalog Source List */}
            <div className="space-y-3">
              <h5 className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider font-mono">
                Identified Online Retailers
              </h5>
              <div className="overflow-hidden rounded-2xl border border-neutral-100 dark:border-neutral-800/80">
                <table className="w-full text-left text-xs text-neutral-600 dark:text-neutral-400 border-collapse">
                  <thead>
                    <tr className="bg-neutral-50 dark:bg-neutral-800/40 text-[10px] font-mono uppercase tracking-wider text-neutral-400 border-b border-neutral-100 dark:border-neutral-800">
                      <th className="px-4 py-2.5 font-bold">Source Retailer</th>
                      <th className="px-4 py-2.5 font-bold">Product Price</th>
                      <th className="px-4 py-2.5 font-bold">Match confidence</th>
                      <th className="px-4 py-2.5 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/60">
                    {result.sources.map((src, idx) => (
                      <tr key={idx} className="hover:bg-neutral-50/50 dark:hover:bg-neutral-800/20 transition-all">
                        <td className="px-4 py-3 font-semibold text-neutral-900 dark:text-neutral-100">
                          {src.sourceName}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-neutral-950 dark:text-neutral-100">
                          {src.price > 0 ? formatPrice(src.price) : 'Contact site'}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono ${
                            src.matchRating.toLowerCase().includes('exact')
                              ? 'bg-green-50 text-green-700 dark:bg-green-950/20 dark:text-green-400'
                              : 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                          }`}>
                            {src.matchRating}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-neutral-800 dark:text-white underline hover:opacity-85"
                          >
                            Shop live
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* AI Agent Analysis & Advice Box */}
            <div className="p-5 bg-neutral-50 dark:bg-neutral-800/20 border border-neutral-100 dark:border-neutral-800 rounded-3xl space-y-3">
              <div className="flex items-center gap-1.5 text-neutral-900 dark:text-white font-bold text-xs font-sans">
                <Sparkles className="h-4 w-4 text-neutral-800 dark:text-neutral-200" />
                AI Buyer Recommendation
              </div>
              <div className="prose prose-neutral dark:prose-invert max-w-none text-left">
                {renderMarkdown(result.aiAdvice)}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                onClick={handleCompare}
                className="text-[11px] text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 underline font-semibold flex items-center gap-1 cursor-pointer"
              >
                Scan catalog again
              </button>
            </div>
          </motion.div>
        )}

        {!loading && !result && !error && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="p-4 bg-neutral-50 dark:bg-neutral-800/20 rounded-2xl border border-neutral-100 dark:border-neutral-800 flex items-start gap-3"
            key="initial-state"
          >
            <HelpCircle className="h-5 w-5 text-neutral-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-left">
              <p className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                Are you getting the absolute best price?
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                Click the button above to launch our intelligent live shopping agent. It will dynamically search competitor websites, aggregate online catalog prices, and compute value metrics to assist your purchasing choice.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

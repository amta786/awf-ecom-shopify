import React, { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { ToastItem } from '../types';
import { getFallbackImage, resolveImageUrl } from '../utils/imageFallback';
import { 
  ShoppingBag, 
  Heart, 
  CheckCircle2, 
  Info, 
  AlertTriangle, 
  AlertCircle, 
  X, 
  ArrowRight,
  Sparkles
} from 'lucide-react';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useApp();

  if (!toasts || toasts.length === 0) return null;

  return (
    <div 
      className="fixed bottom-5 right-5 z-[9999] flex flex-col gap-3 max-w-sm w-full px-4 sm:px-0 pointer-events-none transition-all duration-300"
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} onDismiss={() => removeToast(toast.id)} />
      ))}
    </div>
  );
};

interface ToastCardProps {
  toast: ToastItem;
  onDismiss: () => void;
}

const ToastCard: React.FC<ToastCardProps> = ({ toast, onDismiss }) => {
  const duration = toast.duration || 4500;
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    const timer = setTimeout(() => {
      onDismissRef.current();
    }, duration);
    return () => clearTimeout(timer);
  }, [toast.id, duration]);


  const getIcon = () => {
    switch (toast.type) {
      case 'cart':
        return (
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0 shadow-xs">
            <ShoppingBag className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
        );
      case 'wishlist':
        return (
          <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center justify-center shrink-0 shadow-xs">
            <Heart className="w-5 h-5 text-rose-500 fill-rose-500 dark:text-rose-400" />
          </div>
        );
      case 'checkout':
        return (
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md">
            <Sparkles className="w-5 h-5" />
          </div>
        );
      case 'success':
        return (
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0 shadow-xs">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
        );
      case 'warning':
        return (
          <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0 shadow-xs">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          </div>
        );
      case 'error':
        return (
          <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center justify-center shrink-0 shadow-xs">
            <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
          </div>
        );
      case 'info':
      default:
        return (
          <div className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 flex items-center justify-center shrink-0 shadow-xs">
            <Info className="w-5 h-5 text-sky-600 dark:text-sky-400" />
          </div>
        );
    }
  };

  const getBorderTheme = () => {
    switch (toast.type) {
      case 'cart':
        return 'border-emerald-200 dark:border-emerald-800/80 shadow-emerald-500/5';
      case 'wishlist':
        return 'border-rose-200 dark:border-rose-800/80 shadow-rose-500/5';
      case 'checkout':
        return 'border-amber-300 dark:border-amber-700/80 shadow-amber-500/10 ring-1 ring-amber-400/20';
      case 'error':
        return 'border-rose-300 dark:border-rose-800 shadow-rose-500/5';
      default:
        return 'border-neutral-200 dark:border-neutral-800 shadow-neutral-950/5';
    }
  };

  return (
    <div
      className={`pointer-events-auto relative overflow-hidden rounded-2xl bg-white/95 dark:bg-neutral-900/95 backdrop-blur-xl border ${getBorderTheme()} shadow-xl p-4 transition-all duration-300 animate-in slide-in-from-bottom-5 fade-in`}
    >
      <div className="flex items-start gap-3.5">
        {toast.image ? (
          <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-neutral-100 dark:bg-neutral-800 border border-neutral-200/80 dark:border-neutral-700/80 shrink-0 shadow-xs">
            <img 
              src={resolveImageUrl(toast.image, { kind: 'product', label: toast.title })} 
              alt="" 
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover" 
              onError={(e) => {
                const fallback = getFallbackImage({ kind: 'product', label: toast.title });
                if (e.currentTarget.src !== fallback) {
                  e.currentTarget.src = fallback;
                }
              }} 
            />
          </div>
        ) : (
          getIcon()
        )}

        <div className="flex-1 min-w-0 pt-0.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-100 truncate tracking-tight">
              {toast.title}
            </h4>
          </div>

          {toast.message && (
            <p className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-0.5 leading-snug line-clamp-2">
              {toast.message}
            </p>
          )}

          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.();
                onDismiss();
              }}
              className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-white bg-neutral-900 hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-100 rounded-xl transition shadow-xs group cursor-pointer"
            >
              <span>{toast.actionLabel}</span>
              <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="p-1 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition shrink-0 cursor-pointer"
          aria-label="Close notification"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Progress timer bar */}
      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
        <div
          className={`h-full transition-all ease-linear ${
            toast.type === 'cart'
              ? 'bg-emerald-500'
              : toast.type === 'wishlist'
              ? 'bg-rose-500'
              : toast.type === 'checkout'
              ? 'bg-amber-500'
              : 'bg-indigo-500'
          }`}
          style={{
            animation: `toastProgress ${duration}ms linear forwards`
          }}
        />
      </div>

      <style>{`
        @keyframes toastProgress {
          from { width: 100%; }
          to { width: 0%; }
        }
      `}</style>
    </div>
  );
};

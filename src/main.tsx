import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AppProvider } from './context/AppContext.tsx';
import { installNativeApiInterceptor } from './utils/apiBase.ts';
import './index.css';

installNativeApiInterceptor();

// Guard against cross-origin iframe security errors, extension script errors, and React scheduler re-entrancy conflicts
if (typeof window !== 'undefined') {
  const isIgnorableExternalError = (msg: string, source?: string, stack?: string) => {
    const src = source || '';
    const stk = stack || '';
    if (
      src.includes('chrome-extension://') ||
      src.includes('moz-extension://') ||
      src.includes('safari-extension://') ||
      stk.includes('chrome-extension://') ||
      stk.includes('moz-extension://') ||
      stk.includes('safari-extension://')
    ) {
      return true;
    }
    return (
      msg.includes("Failed to read a named property '$$typeof' from 'Window'") ||
      msg.includes('Blocked a frame with origin') ||
      msg.includes('cross-origin frame') ||
      msg.includes('Should not already be working') ||
      (msg.includes('Cannot set property fetch of') && msg.includes('only a getter'))
    );
  };

  window.addEventListener('error', (event) => {
    const msg = String(event.message || event.error?.message || '');
    if (isIgnorableExternalError(msg, event.filename, event.error?.stack)) {
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
  }, true);

  window.addEventListener('unhandledrejection', (event) => {
    const reasonMsg = String(event.reason?.message || event.reason || '');
    if (isIgnorableExternalError(reasonMsg, '', event.reason?.stack)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);

  // Google Maps Platform quota / demo key auth failure monitor
  (window as any).gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  const origConsoleError = console.error.bind(console);
  console.error = (...args: any[]) => {
    origConsoleError(...args);
    try {
      const joined = args.map((a) => String(a || '')).join(' ');
      if (
        joined.includes('OverQuotaMapError') ||
        joined.includes('QuotaExceededError') ||
        joined.includes('You have exceeded your daily request quota')
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    } catch {}
  };
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <App />
    </AppProvider>
  </StrictMode>,
);


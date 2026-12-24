/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { X, Mail, Lock, Phone, User as UserIcon, Shield, Chrome, ArrowRight, CheckCircle2, Cpu, Zap, Sparkles } from 'lucide-react';
import { googleSignIn } from '../services/googleSheets.service';
import { parseJsonOrNull, formatHttpStatus } from '../utils/safeJson';
import { cacheAuthUser } from '../data/fallbackAuth';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const { login, t } = useApp();
  const [tab, setTab] = useState<'login' | 'register' | 'otp' | 'forgot'>('login');
  
  // Form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'customer' | 'seller' | 'admin'>('customer');
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  
  // Statuses
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const postAuthWithRetry = async (url: string, payload: Record<string, any>) => {
    let lastError: any = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await parseJsonOrNull<any>(res);
        if (res.status >= 500 && attempt < 2) {
          await new Promise(resolve => setTimeout(resolve, 400));
          continue;
        }
        return { res, data };
      } catch (err) {
        lastError = err;
        if (attempt < 2) {
          await new Promise(resolve => setTimeout(resolve, 400));
          continue;
        }
      }
    }
    throw lastError || new Error('Network request failed');
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const { res, data } = await postAuthWithRetry('/api/auth/login', { email, password });

      if (res.ok && data && data.id) {
        const { authToken, ...userProfile } = data;
        cacheAuthUser(userProfile);
        login(userProfile, authToken);
        onClose();
        return;
      }

      throw new Error(data?.message || (res.status >= 500 || res.status === 404
        ? `Authentication service error (${formatHttpStatus(res)}).`
        : 'Invalid email or password'));
    } catch (err: any) {
      setError(err.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const { res, data } = await postAuthWithRetry('/api/auth/register', { name, email, password, role });

      if (res.ok && data && data.id) {
        const { authToken, ...userProfile } = data;
        cacheAuthUser(userProfile);
        login(userProfile, authToken);
        onClose();
        return;
      }

      throw new Error(data?.message || `Registration failed (${formatHttpStatus(res)}). Account could not be saved to PostgreSQL.`);
    } catch (err: any) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);

    try {
      const googleResult = await googleSignIn();
      if (!googleResult) {
        // User closed or cancelled the popup gracefully
        return;
      }

      const { user: googleUser } = googleResult;
      const resolvedEmail = googleUser.email || 'google.user@gmail.com';
      const resolvedName = googleUser.displayName || 'Google Guest User';

      const { res, data } = await postAuthWithRetry('/api/auth/google', {
        email: resolvedEmail,
        name: resolvedName,
        googleId: googleUser.uid
      });
      if (res.ok && data && data.id) {
        const { authToken, ...userProfile } = data;
        cacheAuthUser(userProfile);
        login(userProfile, authToken);
        onClose();
        return;
      }
      throw new Error(data?.message || `Google sign-in server sync failed (${formatHttpStatus(res)}).`);
    } catch (err: any) {
      setError(err.message || 'Google sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/otp-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone })
      });

      const data = await parseJsonOrNull<any>(res);
      if (!res.ok) {
        throw new Error(data?.message || `OTP request failed (${formatHttpStatus(res)})`);
      }
      setOtpSent(true);
      setSuccessMsg(data?.message || 'OTP sent (Simulated OTP: 123456)');
    } catch (err: any) {
      setError(err?.message || 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const { res, data } = await postAuthWithRetry('/api/auth/otp-verify', { phone, otp: otpCode });

      if (res.ok && data && data.id) {
        const { authToken, ...userProfile } = data;
        cacheAuthUser(userProfile);
        login(userProfile, authToken);
        onClose();
        return;
      }

      throw new Error(data?.message || `OTP verification failed (${formatHttpStatus(res)}). Account could not be saved to PostgreSQL.`);
    } catch (err: any) {
      setError(err.message || 'OTP verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg('Instructions to reset your password have been sent to your registered email.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl transition-all dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800">
        
        {/* Header decoration */}
        <div className="h-2 bg-gradient-to-r from-neutral-800 via-neutral-600 to-neutral-400 dark:from-neutral-700 dark:to-neutral-500" />

        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 transition-colors"
          id="btn-auth-close"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Body content */}
        <div className="p-8">
          <div className="mb-6 text-center">
            <h2 className="text-2xl font-bold font-sans tracking-tight text-neutral-900 dark:text-neutral-100">
              {tab === 'login' && 'Welcome Back'}
              {tab === 'register' && 'Create Account'}
              {tab === 'otp' && 'Sign In via OTP'}
              {tab === 'forgot' && 'Reset Password'}
            </h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
              {tab === 'login' && 'Access your digital shopping profile'}
              {tab === 'register' && 'Join our marketplace ecosystem'}
              {tab === 'otp' && 'Fast sign-in using mobile SMS'}
              {tab === 'forgot' && 'Provide your registered email address'}
            </p>
          </div>

          {/* NVIDIA Vultr AI Customer Welcome Concierge */}
          <div className="mb-4 p-3 rounded-xl bg-gradient-to-r from-emerald-950/80 via-neutral-900 to-emerald-900/40 border border-emerald-500/30 text-white space-y-2">
            <div className="flex items-center justify-between text-[10px]">
              <span className="flex items-center gap-1.5 font-bold text-emerald-400 uppercase tracking-wider">
                <Cpu className="h-3.5 w-3.5 text-emerald-400 animate-pulse" />
                NVIDIA Vultr AI Customer Concierge
              </span>
              <span className="flex items-center gap-1 font-mono text-emerald-300 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                <Zap className="h-2.5 w-2.5" /> Llama 3.1 70B
              </span>
            </div>
            <p className="text-[11px] text-emerald-100/90 leading-tight">
              ⚡ Logging in grants personalized AI recommendations, real-time bargain rights, and order tracking synced with NVIDIA Vultr GPU Inference!
            </p>
          </div>

          {/* Quick Fills */}
          {tab === 'login' && (
            <div className="mb-4 rounded-lg bg-neutral-50 dark:bg-neutral-800/50 p-3 text-xs text-neutral-600 dark:text-neutral-400 border border-neutral-100 dark:border-neutral-800">
              <span className="font-semibold block mb-1 text-neutral-700 dark:text-neutral-300">Quick Login Profiles (Demo):</span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => { setEmail('admin@ecommerce.com'); setPassword('admin123'); }}
                  className="bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700 px-2 py-1 rounded transition"
                >
                  Admin User
                </button>
                <button
                  type="button"
                  onClick={() => { setEmail('seller@ecommerce.com'); setPassword('seller123'); }}
                  className="bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700 px-2 py-1 rounded transition"
                >
                  Seller User
                </button>
                <button
                  type="button"
                  onClick={() => { setEmail('customer@ecommerce.com'); setPassword('customer123'); }}
                  className="bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700 px-2 py-1 rounded transition"
                >
                  Customer User
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-4 text-xs bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 p-3 rounded-lg border border-red-100 dark:border-red-900/40">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="mb-4 text-xs bg-green-50 dark:bg-green-950/30 text-green-600 dark:text-green-400 p-3 rounded-lg border border-green-100 dark:border-green-900/40 flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Email Login Form */}
          {tab === 'login' && (
            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-10 pr-4 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-neutral-400"
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">Password</label>
                  <button
                    type="button"
                    onClick={() => setTab('forgot')}
                    className="text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-neutral-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-neutral-100 dark:hover:bg-neutral-200 dark:text-neutral-950 font-medium text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? 'Authenticating...' : 'Sign In with Email'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          {/* Registration Form */}
          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">Full Name</label>
                <div className="relative">
                  <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jane Doe"
                    className="w-full pl-10 pr-4 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-neutral-400"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-10 pr-4 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-neutral-400"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full pl-10 pr-4 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-neutral-400"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">Account Role</label>
                <div className="grid grid-cols-2 gap-3 mt-1">
                  <button
                    type="button"
                    onClick={() => setRole('customer')}
                    className={`py-2 text-xs font-medium rounded-lg border text-center transition ${
                      role === 'customer'
                        ? 'border-neutral-800 bg-neutral-900 text-white dark:border-neutral-200 dark:bg-neutral-100 dark:text-neutral-950'
                        : 'border-neutral-200 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    Customer Account
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('seller')}
                    className={`py-2 text-xs font-medium rounded-lg border text-center transition ${
                      role === 'seller'
                        ? 'border-neutral-800 bg-neutral-900 text-white dark:border-neutral-200 dark:bg-neutral-100 dark:text-neutral-950'
                        : 'border-neutral-200 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    Seller Studio
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-neutral-100 dark:hover:bg-neutral-200 dark:text-neutral-950 font-medium text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? 'Creating Account...' : 'Register Account'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          {/* OTP Verification Form */}
          {tab === 'otp' && (
            <div className="space-y-4">
              {!otpSent ? (
                <form onSubmit={handleRequestOtp} className="space-y-4">
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50 rounded-xl text-xs text-amber-800 dark:text-amber-200 space-y-1">
                    <p className="font-bold">💡 Sandbox Environment Notice</p>
                    <p>Real physical SMS delivery is simulated. Any mobile phone number will work instantly. In the next step, please enter the test OTP code: <span className="font-mono font-bold bg-amber-200 dark:bg-amber-900 px-1 py-0.5 rounded text-amber-950 dark:text-amber-100">123456</span>.</p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">Mobile Phone Number</label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+1 (555) 000-0000"
                        className="w-full pl-10 pr-4 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-neutral-400"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-neutral-100 dark:hover:bg-neutral-200 dark:text-neutral-950 font-medium text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loading ? 'Requesting...' : 'Request Verification OTP'}
                    <Shield className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('login')}
                    className="w-full text-center text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 mt-2 cursor-pointer"
                  >
                    Back to Login
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 rounded-xl text-xs text-emerald-800 dark:text-emerald-200 space-y-1 text-center">
                    <p className="font-bold">🔑 Simulated SMS Sent</p>
                    <p>Enter the verification code below to login:</p>
                    <p className="font-mono text-lg font-black tracking-widest text-emerald-600 dark:text-emerald-400 mt-1">123456</p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">6-Digit Verification Code</label>
                    <div className="relative">
                      <Shield className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="123456"
                        className="w-full pl-10 pr-4 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-center tracking-widest font-mono focus:outline-hidden focus:ring-1 focus:ring-neutral-400"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-neutral-100 dark:hover:bg-neutral-200 dark:text-neutral-950 font-medium text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loading ? 'Verifying...' : 'Verify Code & Access'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <div className="flex flex-col gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => { setOtpSent(false); setOtpCode(''); }}
                      className="w-full text-center text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer"
                    >
                      Change Phone Number
                    </button>
                    <button
                      type="button"
                      onClick={() => { setTab('login'); setOtpSent(false); setOtpCode(''); }}
                      className="w-full text-center text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer"
                    >
                      Back to Login
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Password Reset */}
          {tab === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">Registered Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-10 pr-4 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-neutral-400"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-neutral-100 dark:hover:bg-neutral-200 dark:text-neutral-950 font-medium text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                Send Password Instructions
              </button>
              <button
                type="button"
                onClick={() => setTab('login')}
                className="w-full text-center text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
              >
                Return to Login
              </button>
            </form>
          )}

          {/* Social Logins */}
          {(tab === 'login' || tab === 'register') && (
            <div className="mt-6 border-t border-neutral-100 dark:border-neutral-800 pt-6 space-y-3">
              <button
                onClick={handleGoogleLogin}
                className="w-full py-2 px-4 border border-neutral-200 hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800 rounded-lg flex items-center justify-center gap-2 text-sm font-medium text-neutral-700 dark:text-neutral-300 transition-colors cursor-pointer"
                id="btn-google-login"
              >
                <Chrome className="h-4 w-4 text-red-500" />
                Sign In with Google
              </button>
              
              <div className="flex justify-between items-center text-xs text-neutral-500 dark:text-neutral-400 mt-4 px-2">
                {tab === 'login' ? (
                  <>
                    <span>No account? <button onClick={() => setTab('register')} className="font-semibold text-neutral-800 dark:text-neutral-200 underline">Register</button></span>
                    <button onClick={() => setTab('otp')} className="font-semibold text-neutral-800 dark:text-neutral-200 underline">OTP Login</button>
                  </>
                ) : (
                  <span className="w-full text-center">Already have an account? <button onClick={() => setTab('login')} className="font-semibold text-neutral-800 dark:text-neutral-200 underline">Sign In</button></span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

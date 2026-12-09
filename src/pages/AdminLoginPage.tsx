/**
 * Admin Login & Email OTP Password Reset Page (/admin/login)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState } from 'react';
import {
  Lock,
  Mail,
  Key,
  AlertCircle,
  Loader2,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  RefreshCw,
  KeyRound,
} from 'lucide-react';
import { Link, useNavigate } from '../router.js';
import { setAdminToken } from '../utils/adminSession.js';

type AuthViewMode = 'login' | 'reset_request' | 'reset_verify';

interface RecoveryStatus {
  isRecoveryConfigured: boolean;
  emailReady: boolean;
}

export const AdminLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<AuthViewMode>('login');

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successNotice, setSuccessNotice] = useState('');

  // Email-OTP reset state
  const [recoveryStatus, setRecoveryStatus] = useState<RecoveryStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [emailOtp, setEmailOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  useEffect(() => {
    if (mode !== 'reset_verify' || remainingSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mode, remainingSeconds]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const openResetFlow = async () => {
    setError('');
    setSuccessNotice('');
    setResetEmail(email.trim());
    setMode('reset_request');
    setStatusLoading(true);
    try {
      const res = await fetch('/api/admin/password-reset/status', {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        setRecoveryStatus({
          isRecoveryConfigured: Boolean(data.isRecoveryConfigured),
          emailReady: Boolean(data.emailReady),
        });
      }
    } catch {
      // Ignore transient status fetch failure; submit endpoint enforces full check
    } finally {
      setStatusLoading(false);
    }
  };

  const backToLogin = (keepSuccess = false) => {
    setMode('login');
    setError('');
    if (!keepSuccess) setSuccessNotice('');
    setChallengeId('');
    setEmailOtp('');
    setNewPassword('');
    setConfirmPassword('');
    setRemainingSeconds(0);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('ইমেইল ও পাসওয়ার্ড প্রদান করুন');
      return;
    }

    setLoading(true);
    setError('');
    setSuccessNotice('');

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        setError(data.error || 'লগইন ব্যর্থ হয়েছে। সঠিক তথ্য প্রদান করুন।');
        setLoading(false);
        return;
      }

      // Store session-scoped token (sessionStorage only)
      setAdminToken(data.token);
      navigate('/admin/payments');
    } catch {
      setError('সার্ভারে যোগাযোগ করতে ব্যর্থ হয়েছে');
      setLoading(false);
    }
  };

  const handleRequestEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) {
      setError('অ্যাডমিন ইমেইল ঠিকানা প্রদান করুন।');
      return;
    }

    setResetLoading(true);
    setError('');
    setSuccessNotice('');

    try {
      const res = await fetch('/api/admin/password-reset/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: resetEmail.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.challengeId) {
        setError(data.error || 'ইমেইলে OTP পাঠানো যায়নি। অনুগ্রহ করে তথ্য যাচাই করুন।');
        setResetLoading(false);
        return;
      }

      setChallengeId(String(data.challengeId));
      setMaskedEmail(String(data.maskedEmail || resetEmail.trim()));
      setRemainingSeconds(Number(data.expiresInSeconds) || 600);
      setEmailOtp('');
      setNewPassword('');
      setConfirmPassword('');
      setMode('reset_verify');
    } catch {
      setError('সার্ভারে যোগাযোগ করতে ব্যর্থ হয়েছে। পুনরায় চেষ্টা করুন।');
    } finally {
      setResetLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessNotice('');

    const cleanEmailOtp = emailOtp.trim();
    if (!/^\d{6}$/.test(cleanEmailOtp)) {
      setError('ইমেইল OTP অবশ্যই ৬ ডিজিটের হতে হবে।');
      return;
    }

    if (newPassword.length < 10) {
      setError('নতুন পাসওয়ার্ড কমপক্ষে ১০ অক্ষরের হতে হবে।');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('নতুন পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মেলেনি।');
      return;
    }

    setResetLoading(true);
    try {
      const res = await fetch('/api/admin/password-reset/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          challengeId,
          emailOtp: cleanEmailOtp,
          newPassword,
          confirmPassword,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setError(data.error || 'OTP যাচাই বা পাসওয়ার্ড রিসেট ব্যর্থ হয়েছে।');
        setResetLoading(false);
        return;
      }

      setEmail(resetEmail.trim());
      setPassword('');
      setSuccessNotice(
        data.message || 'অ্যাডমিন পাসওয়ার্ড সফলভাবে রিসেট হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।'
      );
      backToLogin(true);
    } catch {
      setError('সার্ভারে যোগাযোগ করতে ব্যর্থ হয়েছে। পুনরায় চেষ্টা করুন।');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 sm:py-20">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-emerald-400 flex items-center justify-center mx-auto shadow-md">
            {mode === 'login' ? <Lock className="w-6 h-6" /> : <KeyRound className="w-6 h-6" />}
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            {mode === 'login'
              ? 'প্রশাসনিক প্রবেশদ্বার (Admin Login)'
              : 'অ্যাডমিন পাসওয়ার্ড রিসেট (Gmail OTP)'}
          </h1>
          <p className="text-xs text-slate-500">
            {mode === 'login'
              ? 'Haidar Bhai 1 Digital Network • লেনদেন মনিটরিং পোর্টাল'
              : 'আপনার অ্যাডমিন জিমেইলে পাঠানো ৬ ডিজিটের OTP দিয়ে পাসওয়ার্ড রিসেট করুন'}
          </p>
        </div>

        {successNotice && (
          <div
            role="status"
            className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-start space-x-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span className="font-semibold">{successNotice}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start space-x-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="adminEmail"
                className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1.5"
              >
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                <span>অ্যাডমিন ইমেইল (Admin Email)</span>
              </label>
              <input
                id="adminEmail"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@yourdomain.com"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="adminPassword"
                  className="text-xs font-semibold text-slate-700 flex items-center space-x-1.5"
                >
                  <Key className="w-3.5 h-3.5 text-slate-400" />
                  <span>পাসওয়ার্ড (Password)</span>
                </label>
                <button
                  type="button"
                  onClick={openResetFlow}
                  className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                >
                  পাসওয়ার্ড ভুলে গেছেন?
                </button>
              </div>
              <div className="relative">
                <input
                  id="adminPassword"
                  type={showLoginPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-4 py-2.5 pr-10 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                >
                  {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-slate-900 hover:bg-slate-800 disabled:bg-slate-700 text-white font-semibold py-3 px-4 rounded-xl text-sm transition-colors shadow-md flex items-center justify-center space-x-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>যাচাই হচ্ছে...</span>
                </>
              ) : (
                <>
                  <span>লগইন করুন</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {mode === 'reset_request' && (
          <div className="space-y-4">
            {statusLoading ? (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                <span>জিমেইল SMTP OTP সেবা যাচাই হচ্ছে...</span>
              </div>
            ) : (
              recoveryStatus &&
              !recoveryStatus.isRecoveryConfigured && (
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 space-y-1">
                  <p className="font-bold">সার্ভারে ইমেইল OTP রিকভারি সেটআপ অসম্পূর্ণ:</p>
                  <p className="leading-relaxed">
                    জিমেইলে OTP পাঠাতে সার্ভারে <code>SMTP_HOST</code>, <code>SMTP_USER</code> এবং{' '}
                    <code>SMTP_PASS</code> (Gmail App Password) সেট করতে হবে।
                  </p>
                </div>
              )
            )}

            <form onSubmit={handleRequestEmailOtp} className="space-y-4">
              <div>
                <label
                  htmlFor="resetEmail"
                  className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1.5"
                >
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>অ্যাডমিন জিমেইল / ইমেইল ঠিকানা</span>
                </label>
                <input
                  id="resetEmail"
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="admin@gmail.com"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  required
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  ইমেইলটি অ্যাডমিন অ্যাকাউন্টের সাথে মিললে আপনার ইনবক্সে ৬ ডিজিটের একটি OTP পাঠানো হবে।
                </p>
              </div>

              <button
                type="submit"
                disabled={resetLoading}
                className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-semibold py-3 px-4 rounded-xl text-sm transition-colors shadow-md flex items-center justify-center space-x-2 cursor-pointer"
              >
                {resetLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>জিমেইলে OTP পাঠানো হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <span>ইমেইলে OTP পাঠান</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => backToLogin(false)}
                className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                ← লগইন ফর্মে ফিরে যান
              </button>
            </form>
          </div>
        )}

        {mode === 'reset_verify' && (
          <form onSubmit={handleConfirmReset} className="space-y-4">
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-950 space-y-1">
              <div className="flex items-center justify-between font-bold">
                <span>জিমেইলে OTP পাঠানো হয়েছে</span>
                <span className="font-mono text-emerald-700">
                  {remainingSeconds > 0 ? `মেয়াদ: ${formatTimer(remainingSeconds)}` : 'মেয়াদ শেষ'}
                </span>
              </div>
              <p className="text-emerald-900">
                গন্তব্য ইমেইল: <span className="font-mono font-semibold">{maskedEmail}</span>
              </p>
            </div>

            <div>
              <label
                htmlFor="emailOtpInput"
                className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5 text-emerald-600" />
                <span>ইমেইল OTP কোড (৬ ডিজিট)</span>
              </label>
              <input
                id="emailOtpInput"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={emailOtp}
                onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-base font-mono tracking-[0.35em] text-center text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                required
              />
            </div>

            <div>
              <label
                htmlFor="newAdminPassword"
                className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1.5"
              >
                <Key className="w-3.5 h-3.5 text-slate-400" />
                <span>নতুন পাসওয়ার্ড</span>
              </label>
              <div className="relative">
                <input
                  id="newAdminPassword"
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="কমপক্ষে ১০ অক্ষর (A-Z, a-z, 0-9/@#$)"
                  className="w-full px-4 py-2.5 pr-10 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                কমপক্ষে ১০ অক্ষর এবং বড় হাতের, ছোট হাতের ও সংখ্যা বা বিশেষ চিহ্ন থাকতে হবে।
              </p>
            </div>

            <div>
              <label
                htmlFor="confirmAdminPassword"
                className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1.5"
              >
                <Key className="w-3.5 h-3.5 text-slate-400" />
                <span>নতুন পাসওয়ার্ড নিশ্চিত করুন</span>
              </label>
              <input
                id="confirmAdminPassword"
                type={showNewPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="পুনরায় নতুন পাসওয়ার্ড দিন"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                required
              />
            </div>

            <button
              type="submit"
              disabled={resetLoading}
              className="w-full bg-slate-900 hover:bg-slate-800 disabled:bg-slate-700 text-white font-semibold py-3 px-4 rounded-xl text-sm transition-colors shadow-md flex items-center justify-center space-x-2 cursor-pointer"
            >
              {resetLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>যাচাই ও আপডেট হচ্ছে...</span>
                </>
              ) : (
                <>
                  <span>OTP যাচাই করে পাসওয়ার্ড রিসেট করুন</span>
                  <CheckCircle2 className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('reset_request');
                }}
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>নতুন OTP পাঠান</span>
              </button>
              <button
                type="button"
                onClick={() => backToLogin(false)}
                className="font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                লগইনে ফিরে যান
              </button>
            </div>
          </form>
        )}

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-600 space-y-1.5">
          <div className="flex items-center space-x-1 text-slate-800 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>সিকিউরিটি নোট:</span>
          </div>
          <p className="leading-relaxed text-[11px]">
            অ্যাডমিন সেশন এবং ইমেইল OTP পাসওয়ার্ড রিসেট (Gmail নোটিফিকেশনসহ) সার্ভার এনভায়রনমেন্ট ও এনক্রিপ্টেড যাচাইকরণ দ্বারা সুরক্ষিত।
          </p>
        </div>

        <div className="text-center pt-1">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-emerald-600 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>হোম পেজে ফিরে যান</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

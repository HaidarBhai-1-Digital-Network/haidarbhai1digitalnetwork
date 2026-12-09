/**
 * Post-Payment One-Time Token Account Setup Page (/student/setup-account)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  Lock,
  User,
  AlertTriangle,
  Loader2,
  BookOpen,
  LogIn,
  CheckCircle2,
  Smartphone,
} from 'lucide-react';
import { Link, useNavigate, useRouter } from '../router.js';
import { setStudentToken } from '../utils/studentSession.js';
import { captureAndStripSetupTokenFromWindow, consumeBufferedQuerySetupToken } from '../utils/setupUrl.js';
import { getOrCreateBrowserDeviceId } from '../utils/deviceId.js';

interface SetupContextState {
  valid: boolean;
  alreadyHasAccount: boolean;
  reason?: string;
  courseId?: string;
  courseTitle?: string;
  emailMasked?: string;
  studentName?: string;
  error?: string;
}

export const StudentSetupAccountPage: React.FC = () => {
  const { query } = useRouter();
  const navigate = useNavigate();

  const tranId = (query.tran_id || '').trim();
  const compatTokenRef = useRef('');
  const [deviceId] = useState<string>(() => getOrCreateBrowserDeviceId());

  const [context, setContext] = useState<SetupContextState | null>(null);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    // Ensure URL bar is immediately sanitized before any network call if legacy query token existed
    captureAndStripSetupTokenFromWindow();
    const bufferedCompat = consumeBufferedQuerySetupToken();
    if (bufferedCompat) {
      compatTokenRef.current = bufferedCompat;
    }

    const loadContext = async () => {
      setLoading(true);
      try {
        const tokenToExchange = compatTokenRef.current;
        let res: Response;
        if (tokenToExchange) {
          // Consume/upgrade compatibility token via POST JSON body (never GET query)
          compatTokenRef.current = '';
          res = await fetch('/api/student/setup-context', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            cache: 'no-store',
            referrerPolicy: 'no-referrer',
            body: JSON.stringify({
              token: tokenToExchange,
              deviceId,
              ...(tranId ? { tranId } : {}),
            }),
          });
          if (!res.ok) {
            compatTokenRef.current = '';
          }
        } else if (tranId) {
          // Supports delayed manual bKash setup claim locked to matching Device ID
          res = await fetch('/api/student/setup-context', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            cache: 'no-store',
            referrerPolicy: 'no-referrer',
            body: JSON.stringify({
              tranId,
              deviceId,
            }),
          });
        } else {
          res = await fetch('/api/student/setup-context', {
            credentials: 'include',
            cache: 'no-store',
            referrerPolicy: 'no-referrer',
          });
        }

        const data = (await res.json().catch(() => ({}))) as SetupContextState;
        setContext(data);
        if (data.studentName) {
          setFullName(data.studentName);
        }
      } catch {
        setContext({
          valid: false,
          alreadyHasAccount: false,
          error: 'সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।',
        });
      } finally {
        setLoading(false);
      }
    };
    loadContext();
  }, [tranId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (password.length < 8) {
      setSubmitError('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError('পাসওয়ার্ড এবং নিশ্চিত পাসওয়ার্ড একই হতে হবে।');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/student/setup-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        body: JSON.stringify({
          password,
          fullName: fullName.trim() || undefined,
          deviceId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.token) {
        setSubmitError(data.error || 'অ্যাকাউন্ট সেটআপ সম্পন্ন করা যায়নি।');
        setSubmitting(false);
        return;
      }

      setStudentToken(data.token);
      if (data.courseId) {
        navigate(`/student/courses/${encodeURIComponent(data.courseId)}`);
      } else {
        navigate('/student');
      }
    } catch {
      setSubmitError('সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।');
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg p-8 space-y-3">
          <Loader2 className="w-10 h-10 animate-spin text-emerald-600 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">পেমেন্ট ও সেটআপ লিংক যাচাই করা হচ্ছে...</h1>
        </div>
      </div>
    );
  }

  if (!context || !context.valid) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-8 space-y-5">
          <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-slate-900">
              {context?.alreadyHasAccount ? 'ইতিমধ্যেই আপনার অ্যাকাউন্ট রয়েছে' : 'অ্যাকাউন্ট সেটআপ অনুমোদিত নয়'}
            </h1>
            <p className="text-sm text-slate-700 leading-relaxed">
              {context?.error ||
                'স্যার, প্রথমে আপনি যে কোর্সটি করতে চান সেটি নির্বাচন করুন। কোর্সের পেমেন্ট সফল হওয়ার পরে আপনি সাইন আপ অথবা লগইন করে Student Dashboard-এ যেতে পারবেন।'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              to="/#courses"
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 px-4 rounded-xl text-sm transition-colors flex items-center justify-center space-x-2"
            >
              <BookOpen className="w-4 h-4" />
              <span>কোর্স নির্বাচন করুন</span>
            </Link>
            <Link
              to="/student/login"
              className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold py-3 px-4 rounded-xl text-sm transition-colors flex items-center justify-center space-x-2"
            >
              <LogIn className="w-4 h-4" />
              <span>স্টুডেন্ট লগইন</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-12 sm:py-16">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="bg-gradient-to-r from-emerald-700 to-teal-700 p-6 sm:p-8 text-white space-y-2">
          <div className="inline-flex items-center space-x-1.5 text-xs font-bold bg-white/15 px-3 py-1 rounded-full">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>পেমেন্ট নিশ্চিত ও যাচাইকৃত</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">স্টুডেন্ট অ্যাকাউন্ট সেটআপ করুন</h1>
          <p className="text-xs sm:text-sm text-emerald-100">
            কোর্স: <strong className="text-white">{context.courseTitle}</strong>
            {context.emailMasked ? ` • ইমেইল: ${context.emailMasked}` : ''}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-5">
          {submitError && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3.5 text-xs sm:text-sm">
              {submitError}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="setupFullName" className="block text-xs font-semibold text-slate-700">
              আপনার নাম
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="setupFullName"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="আপনার পূর্ণ নাম"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="setupPassword" className="block text-xs font-semibold text-slate-700">
              নতুন পাসওয়ার্ড নির্ধারণ করুন (কমপক্ষে ৮ অক্ষর)
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="setupPassword"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="কমপক্ষে ৮ অক্ষরের শক্তিশালী পাসওয়ার্ড"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="setupConfirmPassword" className="block text-xs font-semibold text-slate-700">
              পাসওয়ার্ড নিশ্চিত করুন
            </label>
            <div className="relative">
              <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="setupConfirmPassword"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="পুনরায় পাসওয়ার্ড লিখুন"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs text-emerald-900">
            <span className="flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>লক করা ডিভাইস আইডি:</span>
            </span>
            <span className="font-mono font-bold">{deviceId}</span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 px-5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white font-bold rounded-xl text-sm transition-colors flex items-center justify-center space-x-2 shadow-sm cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{submitting ? 'অ্যাকাউন্ট তৈরি হচ্ছে...' : 'অ্যাকাউন্ট তৈরি করুন ও কোর্স শুরু করুন'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};

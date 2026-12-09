/**
 * Student Login Page (/student/login)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState } from 'react';
import { GraduationCap, LogIn, Mail, Lock, AlertCircle, BookOpen, ArrowRight, Eye, Smartphone } from 'lucide-react';
import { Link, useNavigate, useRouter } from '../router.js';
import { setStudentToken } from '../utils/studentSession.js';
import { getOrCreateBrowserDeviceId } from '../utils/deviceId.js';

export const StudentLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { query } = useRouter();

  const [deviceId] = useState<string>(() => getOrCreateBrowserDeviceId());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [demoAllowed, setDemoAllowed] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/student/demo/status', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && data.enabled === true) {
          setDemoAllowed(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/student/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: email.trim(),
          password,
          deviceId,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success || !data.token) {
        setError(data.error || 'লগইন সম্পন্ন করা যায়নি।');
        setLoading(false);
        return;
      }

      setStudentToken(data.token);
      const safeNext =
        typeof query.next === 'string' && query.next.startsWith('/student')
          ? query.next
          : '/student';
      navigate(safeNext);
    } catch {
      setError('সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।');
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12 sm:py-16 space-y-6">
      {/* Required Course-First Guidance Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 space-y-3">
        <p className="text-xs sm:text-sm text-amber-950 leading-relaxed font-medium">
          স্যার, প্রথমে আপনি যে কোর্সটি করতে চান সেটি নির্বাচন করুন। কোর্সের পেমেন্ট সফল হওয়ার পরে আপনি সাইন আপ অথবা লগইন করে Student Dashboard-এ যেতে পারবেন।
        </p>
        <Link
          to="/#courses"
          className="inline-flex items-center space-x-1.5 text-xs font-bold text-emerald-700 hover:underline"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>প্রকাশিত কোর্সসমূহ দেখুন</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
        <div className="bg-gradient-to-r from-emerald-700 to-teal-700 px-6 py-6 text-white flex items-center space-x-3">
          <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">স্টুডেন্ট লগইন</h1>
            <p className="text-xs text-emerald-100">আপনার ক্রয়কৃত কোর্স ও ক্লাস দেখতে লগইন করুন</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-5">
          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3.5 text-xs sm:text-sm flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="studentLoginEmail" className="block text-xs font-semibold text-slate-700">
              ইমেইল ঠিকানা (কোর্স কেনার সময় ব্যবহৃত ইমেইল)
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="studentLoginEmail"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="studentLoginPassword" className="block text-xs font-semibold text-slate-700">
              পাসওয়ার্ড
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="studentLoginPassword"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="আপনার পাসওয়ার্ড লিখুন"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white font-bold rounded-xl text-sm transition-colors flex items-center justify-center space-x-2 shadow-sm cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>{loading ? 'লগইন করা হচ্ছে...' : 'Student Dashboard-এ লগইন করুন'}</span>
          </button>

          <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-[11px] text-slate-600">
            <span className="flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>বর্তমান ডিভাইস আইডি (Single-Device Lock):</span>
            </span>
            <span className="font-mono font-bold text-slate-900">{deviceId}</span>
          </div>
        </form>
      </div>

      {demoAllowed && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-extrabold text-amber-950">অস্থায়ী UI Demo Mode চালু আছে</p>
            <p className="text-[11px] text-amber-900">
              কোনো পেমেন্ট বা আসল কোর্স অ্যাক্সেস ছাড়াই শুধুমাত্র ড্যাশবোর্ডের লেআউট পরীক্ষা করুন।
            </p>
          </div>
          <Link
            to="/student/demo"
            className="shrink-0 inline-flex items-center justify-center space-x-1.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-extrabold text-xs transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Demo dashboard দেখুন</span>
          </Link>
        </div>
      )}
    </div>
  );
};

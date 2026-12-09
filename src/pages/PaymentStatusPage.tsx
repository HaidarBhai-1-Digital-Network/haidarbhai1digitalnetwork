/**
 * Customer-Safe Payment Status Page (/payment/status/:tranId)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState } from 'react';
import {
  Search,
  ShieldCheck,
  Calendar,
  CreditCard,
  User,
  AlertCircle,
  Loader2,
  Home,
  ArrowRight,
  FileText,
  Clock,
  BookOpen,
  RefreshCw,
  GraduationCap,
  Smartphone,
  Hash,
  Zap,
} from 'lucide-react';
import { useRouter, useNavigate, Link } from '../router.js';
import { formatBDT, formatDate, getStatusMeta, getEnrollmentStatusMeta } from '../utils/formatters.js';
import { PublicPaymentInfo } from '../types/index.js';

export const PaymentStatusPage: React.FC<{ tranIdParam?: string }> = ({ tranIdParam }) => {
  const { query } = useRouter();
  const verificationHint = query.verification;
  const navigate = useNavigate();
  const [activeTranId, setActiveTranId] = useState(tranIdParam === 'HBN' ? '' : tranIdParam || '');
  const [searchInput, setSearchInput] = useState(activeTranId);
  const [order, setOrder] = useState<PublicPaymentInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchStatus = async (id: string) => {
    if (!id || id === 'HBN') return;
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`/api/payment/status/${encodeURIComponent(id)}`);
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'এই ট্রানজেকশন আইডির কোনো রেকর্ড পাওয়া যায়নি');
        setOrder(null);
      } else {
        setOrder(data);
      }
    } catch {
      setError('স্ট্যাটাস লোড করতে নেটওয়ার্ক সমস্যা হচ্ছে');
      setOrder(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tranIdParam && tranIdParam !== 'HBN') {
      setActiveTranId(tranIdParam);
      setSearchInput(tranIdParam);
      fetchStatus(tranIdParam);
    }
  }, [tranIdParam]);

  // Silent auto-polling every 6 seconds while manual_bkash order awaits SMS auto-match
  useEffect(() => {
    if (
      !order ||
      order.gateway !== 'manual_bkash' ||
      (order.status !== 'pending' && order.status !== 'redirected')
    ) {
      return;
    }

    const pollTranId = order.tranId;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/payment/status/${encodeURIComponent(pollTranId)}`);
        if (!res.ok) return;
        const data = await res.json();
        setOrder(data);
      } catch {
        // Ignore transient offline errors during background polling
      }
    }, 6000);

    return () => window.clearInterval(timer);
  }, [order?.tranId, order?.gateway, order?.status]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchInput.trim();
    if (!cleaned) {
      setError('দয়া করে ট্রানজেকশন আইডি লিখুন');
      return;
    }
    setActiveTranId(cleaned);
    navigate(`/payment/status/${encodeURIComponent(cleaned)}`);
    fetchStatus(cleaned);
  };

  const statusMeta = order ? getStatusMeta(order.status) : null;

  return (
    <div className="max-w-2xl mx-auto px-4 py-10 sm:py-16 space-y-8">
      {/* Search Header */}
      <div className="text-center space-y-3">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          পেমেন্ট স্ট্যাটাস যাচাই
        </h1>
        <p className="text-sm text-slate-600">
          আপনার ট্রানজেকশন আইডি দিয়ে রিয়েল-টাইম পেমেন্ট তথ্য দেখুন
        </p>

        <form onSubmit={handleSearch} className="max-w-lg mx-auto pt-2">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <label htmlFor="statusSearchInput" className="sr-only">
                ট্রানজেকশন আইডি
              </label>
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                id="statusSearchInput"
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="ট্রানজেকশন আইডি (যেমন: HBN-6612ABC...)"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-semibold px-5 py-3 rounded-xl text-sm transition-colors cursor-pointer"
            >
              যাচাই করুন
            </button>
          </div>
        </form>
      </div>

      {loading && (
        <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto" />
          <p className="text-sm text-slate-600 font-medium">তথ্য যাচাই করা হচ্ছে...</p>
        </div>
      )}

      {error && !loading && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
          <h3 className="text-base font-bold text-rose-900">পেমেন্ট খুঁজে পাওয়া যায়নি</h3>
          <p className="text-sm text-rose-700">{error}</p>
          <div className="pt-2">
            <Link
              to="/checkout"
              className="inline-flex items-center space-x-1.5 text-xs font-bold text-rose-800 hover:underline"
            >
              <span>নতুন পেমেন্ট করতে চান? এখানে ক্লিক করুন</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}

      {order && !loading && statusMeta && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden space-y-6">
          {/* Status Header */}
          <div className="p-6 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-mono text-slate-400 block">ট্রানজেকশন আইডি</span>
              <span className="text-base sm:text-lg font-mono font-bold text-emerald-400">
                {order.tranId}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {order.autoVerifiedViaSms && (
                <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                  <Zap className="w-3.5 h-3.5" />
                  <span>SMS অটো-ভেরিফাইড</span>
                </span>
              )}
              <span
                className={`inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold border ${statusMeta.badgeBg} ${statusMeta.badgeText} ${statusMeta.badgeBorder}`}
              >
                {statusMeta.label}
              </span>
            </div>
          </div>

          {/* Details */}
          <div className="p-6 sm:p-8 space-y-5">
            <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 space-y-3 text-sm">
              <div className="flex justify-between items-baseline border-b border-slate-200 pb-3">
                <span className="text-slate-500 font-medium">পেমেন্টের পরিমাণ:</span>
                <span className="text-2xl font-extrabold text-emerald-700">
                  {formatBDT(order.amount)}
                </span>
              </div>

              {order.customerNameMasked && (
                <div className="flex justify-between items-center py-1">
                  <span className="text-slate-500 flex items-center space-x-1.5">
                    <User className="w-4 h-4 text-slate-400" />
                    <span>গ্রাহকের নাম:</span>
                  </span>
                  <span className="font-semibold text-slate-800">{order.customerNameMasked}</span>
                </div>
              )}

              <div className="flex justify-between items-center py-1">
                <span className="text-slate-500 flex items-center space-x-1.5">
                  <Calendar className="w-4 h-4 text-slate-400" />
                  <span>তৈরির সময়:</span>
                </span>
                <span className="font-medium text-slate-700">{formatDate(order.createdAt)}</span>
              </div>

              {order.paidAt && (
                <div className="flex justify-between items-center py-1">
                  <span className="text-slate-500 flex items-center space-x-1.5">
                    <Clock className="w-4 h-4 text-emerald-600" />
                    <span>পরিশোধের সময়:</span>
                  </span>
                  <span className="font-semibold text-emerald-700">{formatDate(order.paidAt)}</span>
                </div>
              )}

              {order.paymentMethod && (
                <div className="flex justify-between items-center py-1">
                  <span className="text-slate-500 flex items-center space-x-1.5">
                    <CreditCard className="w-4 h-4 text-slate-400" />
                    <span>পেমেন্ট মাধ্যম:</span>
                  </span>
                  <span className="font-semibold text-slate-800">{order.paymentMethod}</span>
                </div>
              )}

              {order.bkashTrxId && (
                <div className="flex justify-between items-center py-1">
                  <span className="text-slate-500 flex items-center space-x-1.5">
                    <Hash className="w-4 h-4 text-slate-400" />
                    <span>bKash TrxID:</span>
                  </span>
                  <span className="font-mono font-bold text-slate-900">{order.bkashTrxId}</span>
                </div>
              )}

              {order.deviceId && (
                <div className="flex justify-between items-center py-1">
                  <span className="text-slate-500 flex items-center space-x-1.5">
                    <Smartphone className="w-4 h-4 text-slate-400" />
                    <span>লক করা Device ID:</span>
                  </span>
                  <span className="font-mono font-bold text-emerald-700">{order.deviceId}</span>
                </div>
              )}

              {order.courseTitleSnapshot && (
                <div className="flex justify-between items-center py-1 border-t border-slate-200 pt-2">
                  <span className="text-slate-500 flex items-center space-x-1.5">
                    <BookOpen className="w-4 h-4 text-emerald-600" />
                    <span>ক্রয়কৃত কোর্স:</span>
                  </span>
                  <span className="text-slate-900 font-bold text-right">{order.courseTitleSnapshot}</span>
                </div>
              )}

              {order.enrollmentStatus && (
                <div className="flex justify-between items-center py-1">
                  <span className="text-slate-500">এনরোলমেন্ট অবস্থা:</span>
                  <span className="font-semibold text-slate-800">
                    {getEnrollmentStatusMeta(order.enrollmentStatus).label}
                  </span>
                </div>
              )}

              {order.description && !order.courseTitleSnapshot && (
                <div className="flex justify-between items-center py-1 border-t border-slate-200 pt-2">
                  <span className="text-slate-500 flex items-center space-x-1.5">
                    <FileText className="w-4 h-4 text-slate-400" />
                    <span>বিবরণ:</span>
                  </span>
                  <span className="text-slate-800 font-medium">{order.description}</span>
                </div>
              )}
            </div>

            {(order.status === 'pending' || order.status === 'redirected') && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1">
                <strong>অপেক্ষমাণ যাচাই:</strong>{' '}
                {order.gateway === 'manual_bkash'
                  ? 'আপনার বিকাশ TrxID জমা হয়েছে। bKash SMS অটো-ভেরিফিকেশন অথবা অ্যাডমিন অনুমোদন হওয়া মাত্রই এখানে কোর্স অ্যাকাউন্ট সেটআপ ও ক্লাস অ্যাক্সেস সক্রিয় হয়ে যাবে (স্বয়ংক্রিয়ভাবে আপডেট হচ্ছে)।'
                  : verificationHint === 'unavailable'
                  ? 'পেমেন্ট গেটওয়ে থেকে তাৎক্ষণিক যাচাই সংযোগ পাওয়া যায়নি। আপনার অর্ডারটি নিরাপদে অপেক্ষমাণ রাখা হয়েছে এবং ব্যর্থ হিসেবে মার্ক করা হয়নি।'
                  : verificationHint === 'recheck'
                  ? 'আপনার পেমেন্টের চূড়ান্ত অবস্থা সার্ভার থেকে পুনরায় যাচাই করা হচ্ছে।'
                  : 'গেটওয়ে থেকে চূড়ান্ত নিশ্চিতকরণ এখনো পাওয়া যায়নি। আপনার অর্ডারটি নিরাপদে অপেক্ষমাণ অবস্থায় আছে।'}
              </div>
            )}

            {order.status === 'paid' && order.courseId && order.requiresAccountSetup && (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-3">
                <div className="flex items-start space-x-2.5 text-emerald-900 text-xs sm:text-sm">
                  <GraduationCap className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block font-bold">আপনার পেমেন্ট অনুমোদিত হয়েছে!</strong>
                    <span className="text-emerald-800">
                      এখন পাসওয়ার্ড সেট করে আপনার Student Account তৈরি করুন ও ক্লাস শুরু করুন (আপনার এই ডিভাইস আইডি অ্যাকাউন্টের সাথে লক থাকবে)।
                    </span>
                  </div>
                </div>
                <Link
                  to={`/student/setup-account?tran_id=${encodeURIComponent(order.tranId)}`}
                  className="w-full inline-flex items-center justify-center space-x-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-sm transition-colors"
                >
                  <span>অ্যাকাউন্ট সেটআপ করে ক্লাস শুরু করুন</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}

            {order.status === 'paid' && order.courseId && order.hasStudentAccount && (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-3">
                <div className="flex items-start space-x-2.5 text-emerald-900 text-xs sm:text-sm">
                  <GraduationCap className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block font-bold">কোর্স এনরোলমেন্ট সক্রিয় রয়েছে!</strong>
                    <span className="text-emerald-800">
                      আপনার স্টুডেন্ট অ্যাকাউন্টে লগইন করে কোর্স ড্যাশবোর্ড ও লেসন দেখুন।
                    </span>
                  </div>
                </div>
                <Link
                  to="/student/login"
                  className="w-full inline-flex items-center justify-center space-x-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-sm transition-colors"
                >
                  <span>Student Dashboard-এ লগইন করুন</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}

            {order.courseTitleSnapshot && order.status === 'paid' && order.enrollmentStatus === 'not_enrolled' && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                <strong>অ্যাক্সেস প্রক্রিয়াধীন:</strong> আপনার পেমেন্ট নিশ্চিত হয়েছে। অ্যাডমিন যাচাইয়ের পর কোর্স অ্যাক্সেস সক্রিয় করা হবে।
              </div>
            )}

            {order.isShortPayment && order.status !== 'paid' && (
              <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 space-y-1.5">
                <strong className="block text-sm font-bold text-rose-800">
                  কম টাকা পাঠানো হয়েছে (Short Payment)
                </strong>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <span>
                    নির্ধারিত ফি: <strong>{formatBDT(order.amount)}</strong>
                  </span>
                  {typeof order.manualReceivedAmount === 'number' && (
                    <span>
                      প্রাপ্ত টাকা: <strong>{formatBDT(order.manualReceivedAmount)}</strong>
                    </span>
                  )}
                  {typeof order.shortPaymentAmount === 'number' && (
                    <span className="text-rose-700">
                      বকেয়া / ঘাটতি: <strong>{formatBDT(order.shortPaymentAmount)}</strong>
                    </span>
                  )}
                </div>
              </div>
            )}

            {order.failureReasonPublic && order.status !== 'paid' && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
                <strong>বিবরণ:</strong> {order.failureReasonPublic}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              {(order.status === 'pending' || order.status === 'redirected') && (
                <button
                  type="button"
                  onClick={() => fetchStatus(order.tranId)}
                  className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-semibold py-3 px-4 rounded-xl text-center shadow-xs transition-colors flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>স্ট্যাটাস পুনরায় যাচাই করুন</span>
                </button>
              )}
              {order.status !== 'paid' && order.status !== 'pending' && order.status !== 'redirected' && (
                <Link
                  to={order.courseId ? `/checkout?courseId=${encodeURIComponent(order.courseId)}` : '/checkout'}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 px-4 rounded-xl text-center shadow-xs transition-colors"
                >
                  আবার পেমেন্ট করুন
                </Link>
              )}
              <Link
                to="/"
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-3 px-4 rounded-xl text-center transition-colors flex items-center justify-center space-x-1.5"
              >
                <Home className="w-4 h-4" />
                <span>হোম পেজে ফিরে যান</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {!order && !loading && !error && (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center text-slate-500 space-y-2">
          <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm">
            উপরের ইনপুট বক্সে আপনার পেমেন্টের ট্রানজেকশন আইডি প্রবেশ করিয়ে বর্তমান অবস্থা পরীক্ষা করুন।
          </p>
        </div>
      )}
    </div>
  );
};

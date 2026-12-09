/**
 * Payment Success Result Page (/payment/success)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Printer,
  Home,
  ShieldCheck,
  Check,
  Calendar,
  CreditCard,
  User,
  Loader2,
  AlertTriangle,
  Search,
  BookOpen,
} from 'lucide-react';
import { useRouter, Link } from '../router.js';
import { formatBDT, formatDate, getStatusMeta, getEnrollmentStatusMeta } from '../utils/formatters.js';
import { PublicPaymentInfo } from '../types/index.js';
import { captureAndStripSetupTokenFromWindow, consumeBufferedQuerySetupToken } from '../utils/setupUrl.js';

export const PaymentSuccessPage: React.FC = () => {
  const { query } = useRouter();
  const tranId = query.tran_id;

  const [order, setOrder] = useState<PublicPaymentInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    captureAndStripSetupTokenFromWindow();
    const compatToken = consumeBufferedQuerySetupToken();

    if (!tranId) {
      setErrorMessage('কোনো বৈধ ট্রানজেকশন আইডি পাওয়া যায়নি।');
      setLoading(false);
      return;
    }

    const fetchStatus = async () => {
      try {
        if (compatToken) {
          await fetch('/api/student/setup-context', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            cache: 'no-store',
            referrerPolicy: 'no-referrer',
            body: JSON.stringify({ token: compatToken, tranId }),
          }).catch(() => {});
        }

        const res = await fetch(`/api/payment/status/${encodeURIComponent(tranId)}`, {
          credentials: 'include',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
        });
        const data = await res.json();
        if (res.ok) {
          setOrder(data);
        } else {
          setErrorMessage(data.error || 'পেমেন্ট তথ্য খুঁজে পাওয়া যায়নি।');
        }
      } catch (err) {
        console.error('Failed to fetch payment status:', err);
        setErrorMessage('পেমেন্ট তথ্য যাচাই করতে নেটওয়ার্ক সমস্যা হয়েছে।');
      } finally {
        setLoading(false);
      }
    };

    fetchStatus();
  }, [tranId]);

  const copyTranId = () => {
    if (!tranId) return;
    navigator.clipboard.writeText(tranId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg p-8 space-y-3">
          <Loader2 className="w-10 h-10 animate-spin text-emerald-600 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">পেমেন্ট রসিদ যাচাই করা হচ্ছে...</h1>
          <p className="text-xs text-slate-500">সার্ভার থেকে নিশ্চিতকরণ তথ্য লোড হচ্ছে।</p>
        </div>
      </div>
    );
  }

  if (errorMessage || !order) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 text-center">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-8 space-y-5">
          <div className="w-14 h-14 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-slate-900">পেমেন্ট নিশ্চিত করা যায়নি</h1>
            <p className="text-xs sm:text-sm text-slate-600">
              {errorMessage || 'বৈধ ট্রানজেকশন রেকর্ড পাওয়া যায়নি। সরাসরি এই পেজ খুলে কোনো পেমেন্ট সফল করা যায় না।'}
            </p>
          </div>
          <div className="flex flex-col gap-2.5 pt-2">
            <Link
              to="/payment/status"
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 px-4 rounded-xl text-sm transition-colors flex items-center justify-center space-x-1.5"
            >
              <Search className="w-4 h-4" />
              <span>পেমেন্ট স্ট্যাটাস যাচাই করুন</span>
            </Link>
            <Link
              to="/"
              className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-3 px-4 rounded-xl text-sm transition-colors flex items-center justify-center space-x-1.5"
            >
              <Home className="w-4 h-4" />
              <span>হোম পেজে ফিরে যান</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (order.status !== 'paid') {
    const statusMeta = getStatusMeta(order.status);
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-8 space-y-5">
          <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <span
            className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${statusMeta.badgeBg} ${statusMeta.badgeText} ${statusMeta.badgeBorder}`}
          >
            {statusMeta.label}
          </span>
          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              এই লেনদেনটি এখনো সফল (Paid) হিসেবে নিশ্চিত হয়নি
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              শুধুমাত্র বিকাশ (bKash) ও সার্ভার ভেরিফিকেশন সম্পন্ন হলেই একটি অর্ডার সফল হিসেবে বিবেচিত হয়।
            </p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs font-mono text-slate-700 flex justify-between items-center">
            <span className="text-slate-500">ট্রানজেকশন আইডি:</span>
            <span className="font-bold">{order.tranId}</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              to={`/payment/status/${encodeURIComponent(order.tranId)}`}
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 px-4 rounded-xl text-sm transition-colors flex items-center justify-center space-x-1.5"
            >
              <Search className="w-4 h-4" />
              <span>বিস্তারিত স্ট্যাটাস দেখুন</span>
            </Link>
            <Link
              to="/"
              className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-3 px-4 rounded-xl text-sm transition-colors flex items-center justify-center space-x-1.5"
            >
              <Home className="w-4 h-4" />
              <span>হোম পেজে যান</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-10 sm:py-16">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden print:shadow-none print:border-none">
        {/* Success Header Banner */}
        <div className="bg-gradient-to-r from-emerald-600 to-teal-700 p-6 sm:p-8 text-white text-center space-y-3">
          <div className="w-16 h-16 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center mx-auto shadow-inner">
            <CheckCircle2 className="w-10 h-10 text-white" />
          </div>
          <span className="text-xs uppercase tracking-widest font-bold bg-emerald-800/60 px-3 py-1 rounded-full inline-block">
            লেনদেন সম্পন্ন হয়েছে
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            পেমেন্ট সফল হয়েছে
          </h1>
          <p className="text-sm text-emerald-100 max-w-md mx-auto">
            আপনার অর্থ সফলভাবে গ্রহণ করা হয়েছে এবং অ্যাকাউন্টে জমা হয়েছে।
          </p>
        </div>

        {/* Receipt Body */}
        <div className="p-6 sm:p-8 space-y-6">
          {/* Amount Box */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 text-center">
            <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wider block">
              পরিশোধিত অর্থের পরিমাণ (Paid Amount)
            </span>
            <span className="text-3xl sm:text-4xl font-extrabold text-emerald-700 mt-1 block">
              {formatBDT(order.amount)}
            </span>
            <span className="text-xs text-emerald-600 mt-1 block font-medium">
              মুদ্রা: বাংলাদেশী টাকা (BDT)
            </span>
          </div>

          {/* Transaction Metadata Grid */}
          <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 space-y-3 text-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-3 border-b border-slate-200">
              <span className="text-slate-500 font-medium">ট্রানজেকশন আইডি (Transaction ID):</span>
              <div className="flex items-center space-x-2">
                <span className="font-mono font-bold text-slate-900 text-xs sm:text-sm">
                  {order.tranId}
                </span>
                <button
                  onClick={copyTranId}
                  title="কপি করুন"
                  aria-label="ট্রানজেকশন আইডি কপি করুন"
                  className="p-1 rounded-md hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex justify-between items-center py-1">
              <span className="text-slate-500 flex items-center space-x-1.5">
                <Calendar className="w-4 h-4 text-slate-400" />
                <span>পেমেন্টের সময়:</span>
              </span>
              <span className="font-semibold text-slate-800">
                {formatDate(order.paidAt || order.createdAt)}
              </span>
            </div>

            <div className="flex justify-between items-center py-1">
              <span className="text-slate-500 flex items-center space-x-1.5">
                <CreditCard className="w-4 h-4 text-slate-400" />
                <span>পেমেন্ট গেটওয়ে:</span>
              </span>
              <span className="font-semibold text-slate-800">
                {order.paymentMethod || 'বিকাশ (bKash)'}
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

            {order.courseTitleSnapshot && (
              <div className="flex justify-between items-center py-1 border-t border-slate-200 pt-2">
                <span className="text-slate-500 flex items-center space-x-1.5">
                  <BookOpen className="w-4 h-4 text-emerald-600" />
                  <span>ক্রয়কৃত কোর্স:</span>
                </span>
                <span className="font-bold text-slate-900 text-right">{order.courseTitleSnapshot}</span>
              </div>
            )}

            {order.description && !order.courseTitleSnapshot && (
              <div className="flex justify-between items-center py-1 border-t border-slate-200 pt-2">
                <span className="text-slate-500">বিবরণ:</span>
                <span className="font-semibold text-slate-800 text-right">{order.description}</span>
              </div>
            )}
          </div>

          {order.courseTitleSnapshot && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-emerald-900">এনরোলমেন্ট স্ট্যাটাস:</span>
                <span className="font-semibold text-emerald-800">
                  {order.enrollmentStatus
                    ? getEnrollmentStatusMeta(order.enrollmentStatus).label
                    : 'সক্রিয় (Active)'}
                </span>
              </div>

              {order.requiresAccountSetup && !order.hasStudentAccount ? (
                <div className="space-y-3">
                  <p className="text-xs sm:text-sm text-emerald-900 leading-relaxed font-medium">
                    আপনার <strong>{order.courseTitleSnapshot}</strong> কোর্সটি সফলভাবে আনলক হয়েছে। এখন একটি পাসওয়ার্ড সেট করে আপনার স্টুডেন্ট অ্যাকাউন্ট তৈরি করুন এবং ক্লাস দেখা শুরু করুন।
                  </p>
                  <Link
                    to={`/student/setup-account?tran_id=${encodeURIComponent(order.tranId)}`}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-sm transition-colors flex items-center justify-center space-x-2 shadow-sm"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>অ্যাকাউন্ট সেটআপ করুন ও ক্লাস দেখুন</span>
                  </Link>
                </div>
              ) : order.hasStudentAccount || query.account_exists === '1' ? (
                <div className="space-y-3">
                  <p className="text-xs sm:text-sm text-emerald-900 leading-relaxed font-medium">
                    অভিনন্দন! আপনার বিদ্যমান স্টুডেন্ট অ্যাকাউন্টে <strong>{order.courseTitleSnapshot}</strong> কোর্সটি আনলক করা হয়েছে।
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <Link
                      to={
                        order.courseId
                          ? `/student/courses/${encodeURIComponent(order.courseId)}`
                          : '/student'
                      }
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs sm:text-sm transition-colors flex items-center justify-center space-x-1.5"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>সরাসরি ক্লাস দেখুন</span>
                    </Link>
                    <Link
                      to={
                        order.courseId
                          ? `/student/login?next=${encodeURIComponent(`/student/courses/${order.courseId}`)}`
                          : '/student/login'
                      }
                      className="flex-1 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-semibold py-2.5 px-4 rounded-xl text-xs sm:text-sm transition-colors flex items-center justify-center space-x-1.5"
                    >
                      <span>লগইন করে ড্যাশবোর্ডে যান</span>
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs sm:text-sm text-emerald-900 leading-relaxed">
                    আপনার কোর্স পেমেন্ট সফলভাবে সম্পন্ন হয়েছে। ইতিমধ্যেই অ্যাকাউন্ট তৈরি করে থাকলে লগইন করে Student Dashboard-এ প্রবেশ করুন।
                  </p>
                  <Link
                    to="/student/login"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 px-4 rounded-xl text-xs sm:text-sm transition-colors flex items-center justify-center space-x-2"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>স্টুডেন্ট লগইন করুন</span>
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2 print:hidden">
            <button
              onClick={handlePrint}
              className="flex-1 bg-white hover:bg-slate-50 text-slate-700 font-semibold py-3 px-4 rounded-xl border border-slate-300 shadow-xs transition-colors flex items-center justify-center space-x-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>রসিদ প্রিন্ট করুন (Print Receipt)</span>
            </button>

            <Link
              to="/"
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 px-4 rounded-xl shadow-md transition-colors flex items-center justify-center space-x-2"
            >
              <Home className="w-4 h-4" />
              <span>হোম পেজে ফিরে যান (Back to Home)</span>
            </Link>
          </div>

          <div className="text-center text-xs text-slate-500 pt-2 border-t border-slate-100 flex items-center justify-center space-x-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>ভেরিফাইড পেমেন্ট • Haidar Bhai 1 Digital Network</span>
          </div>
        </div>
      </div>
    </div>
  );
};

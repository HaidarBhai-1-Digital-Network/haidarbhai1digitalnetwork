/**
 * Payment Failed Result Page (/payment/failed)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState } from 'react';
import {
  XCircle,
  RotateCcw,
  Home,
  AlertTriangle,
  Phone,
  Mail,
  HelpCircle,
  Clock,
  CheckCircle2,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import { useRouter, Link } from '../router.js';
import { PublicPaymentInfo } from '../types/index.js';

export const PaymentFailedPage: React.FC = () => {
  const { query } = useRouter();
  const tranId = query.tran_id;
  const reasonCode = query.reason || query.error;

  const [order, setOrder] = useState<PublicPaymentInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(tranId));

  useEffect(() => {
    if (!tranId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    fetch(`/api/payment/status/${encodeURIComponent(tranId)}`, {
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setOrder(data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [tranId]);

  if (loading) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 sm:py-16">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl text-center space-y-4 p-8">
          <Loader2 className="w-9 h-9 animate-spin text-emerald-600 mx-auto" />
          <p className="text-sm font-medium text-slate-600">পেমেন্টের সর্বশেষ অবস্থা যাচাই করা হচ্ছে...</p>
        </div>
      </div>
    );
  }

  if (order?.status === 'paid' && tranId) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 sm:py-16">
        <div className="bg-white rounded-3xl border border-emerald-200 shadow-xl overflow-hidden text-center space-y-6 p-6 sm:p-8">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <div className="space-y-2">
            <span className="text-xs uppercase tracking-widest font-bold bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full inline-block">
              পেমেন্ট নিশ্চিত
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              আপনার পেমেন্ট ইতোমধ্যেই সফল হয়েছে
            </h1>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              সার্ভারে আপনার লেনদেনটি সম্পূর্ণ নিরাপদে পরিশোধিত হিসেবে সংরক্ষিত আছে।
            </p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs font-mono text-slate-700 flex justify-between items-center">
            <span className="text-slate-500">ট্রানজেকশন আইডি:</span>
            <span className="font-bold">{tranId}</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              to={`/payment/success?tran_id=${encodeURIComponent(tranId)}`}
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-5 rounded-xl shadow-md transition-colors flex items-center justify-center space-x-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>রসিদ ও কোর্স অ্যাক্সেস দেখুন</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (order && (order.status === 'pending' || order.status === 'redirected') && tranId) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 sm:py-16">
        <div className="bg-white rounded-3xl border border-amber-200 shadow-xl overflow-hidden text-center space-y-6 p-6 sm:p-8">
          <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
            <Clock className="w-9 h-9" />
          </div>

          <div className="space-y-2">
            <span className="text-xs uppercase tracking-widest font-bold bg-amber-100 text-amber-800 px-3 py-1 rounded-full inline-block">
              যাচাই অপেক্ষমাণ
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              পেমেন্টের অবস্থা এখনো নিশ্চিত করা যায়নি
            </h1>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              পেমেন্ট গেটওয়ে থেকে চূড়ান্ত যাচাই এখনো সম্পন্ন হয়নি। আপনার অর্ডারটি নিরাপদে অপেক্ষমাণ (Pending) অবস্থায় রয়েছে — গেটওয়ে নিশ্চিতকরণ ছাড়া অর্ডার ব্যর্থ বা বাতিল করা হয় না।
            </p>
          </div>

          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs font-mono text-slate-700 flex justify-between items-center">
            <span className="text-slate-500">ট্রানজেকশন আইডি:</span>
            <span className="font-bold">{tranId}</span>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              to={`/payment/status/${encodeURIComponent(tranId)}`}
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-5 rounded-xl shadow-md transition-colors flex items-center justify-center space-x-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>স্ট্যাটাস পুনরায় যাচাই করুন</span>
            </Link>

            <Link
              to="/"
              className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-3.5 px-5 rounded-xl transition-colors flex items-center justify-center space-x-2"
            >
              <Home className="w-4 h-4" />
              <span>হোম পেজে ফিরে যান</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-12 sm:py-16">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden text-center space-y-6 p-6 sm:p-8">
        <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
          <XCircle className="w-10 h-10" />
        </div>

        <div className="space-y-2">
          <span className="text-xs uppercase tracking-widest font-bold bg-rose-100 text-rose-800 px-3 py-1 rounded-full inline-block">
            {order?.status === 'cancelled' ? 'বাতিলকৃত' : 'লেনদেন অসম্পূর্ণ'}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            {order?.status === 'cancelled' ? 'পেমেন্ট বাতিল করা হয়েছে' : 'পেমেন্ট ব্যর্থ হয়েছে'}
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            দুঃখিত, কোনো একটি কারণে আপনার পেমেন্টটি সম্পন্ন হতে পারেনি। আপনার একাউন্ট বা ওয়ালেট থেকে কোনো অর্থ কাটা হয়নি।
          </p>
        </div>

        {/* Reason card */}
        <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 text-left text-xs sm:text-sm text-rose-800 space-y-2">
          <div className="flex items-center space-x-1.5 font-bold text-rose-900">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>ব্যর্থতার বিবরণ:</span>
          </div>
          <p>
            {order?.failureReasonPublic ||
              (reasonCode === 'amount_mismatch'
                ? 'পেমেন্টের পরিমাণে অমিল পাওয়া গেছে।'
                : 'পেমেন্ট গেটওয়ে ব্যাংক কর্তৃক লেনদেনটি প্রত্যাখ্যান করা হয়েছে বা ব্যালেন্স অপর্যাপ্ত ছিল।')}
          </p>
        </div>

        {/* Transaction ID if present */}
        {tranId && (
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs font-mono text-slate-700 flex justify-between items-center">
            <span className="text-slate-500">ট্রানজেকশন আইডি:</span>
            <span className="font-bold">{tranId}</span>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Link
            to={order?.courseId ? `/checkout?courseId=${encodeURIComponent(order.courseId)}` : '/checkout'}
            className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-5 rounded-xl shadow-md transition-colors flex items-center justify-center space-x-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>আবার চেষ্টা করুন (Try Again)</span>
          </Link>

          <Link
            to="/"
            className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-3.5 px-5 rounded-xl transition-colors flex items-center justify-center space-x-2"
          >
            <Home className="w-4 h-4" />
            <span>হোম পেজে ফিরে যান</span>
          </Link>
        </div>

        {/* Support Help */}
        <div className="border-t border-slate-200 pt-5 text-xs text-slate-500 space-y-2 text-left">
          <span className="font-semibold text-slate-700 block flex items-center space-x-1">
            <HelpCircle className="w-3.5 h-3.5 text-slate-500" />
            <span>সাহায্য প্রয়োজন? আমাদের সাথে যোগাযোগ করুন:</span>
          </span>
          <div className="flex flex-wrap items-center gap-4 text-slate-600">
            <a
              href="mailto:digitalmarketinhaidarbhai@gmail.com"
              className="flex items-center space-x-1 hover:text-emerald-700 transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-emerald-600" />
              <span>digitalmarketinhaidarbhai@gmail.com</span>
            </a>
            <Link
              to="/contact"
              className="flex items-center space-x-1 text-emerald-700 font-semibold hover:underline"
            >
              <Phone className="w-3.5 h-3.5 text-emerald-600" />
              <span>অনলাইন সাপোর্ট পোর্টাল</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

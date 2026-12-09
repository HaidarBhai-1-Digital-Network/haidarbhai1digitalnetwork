/**
 * Payment Cancelled Result Page (/payment/cancelled)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState } from 'react';
import {
  Ban,
  ArrowLeft,
  RotateCcw,
  ShieldCheck,
  Clock,
  RefreshCw,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { useRouter, Link } from '../router.js';
import { PublicPaymentInfo } from '../types/index.js';

export const PaymentCancelledPage: React.FC = () => {
  const { query } = useRouter();
  const tranId = query.tran_id;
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
      <div className="max-w-md mx-auto px-4 py-12 sm:py-16 text-center">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-8 space-y-4">
          <Loader2 className="w-9 h-9 animate-spin text-emerald-600 mx-auto" />
          <p className="text-sm font-medium text-slate-600">পেমেন্টের অবস্থা যাচাই করা হচ্ছে...</p>
        </div>
      </div>
    );
  }

  if (order?.status === 'paid' && tranId) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 sm:py-16 text-center">
        <div className="bg-white rounded-3xl border border-emerald-200 shadow-xl p-6 sm:p-8 space-y-6">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <div className="space-y-2">
            <span className="text-xs uppercase tracking-widest font-bold bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full inline-block">
              পেমেন্ট নিশ্চিত
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              আপনার পেমেন্ট ইতোমধ্যেই সম্পন্ন হয়েছে
            </h1>
            <p className="text-sm text-slate-600">
              আপনার লেনদেনটি সার্ভারে পরিশোধিত হিসেবে নিশ্চিত করা হয়েছে।
            </p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs font-mono text-slate-700 flex justify-between items-center">
            <span className="text-slate-500">ট্রানজেকশন আইডি:</span>
            <span className="font-bold">{tranId}</span>
          </div>
          <Link
            to={`/payment/success?tran_id=${encodeURIComponent(tranId)}`}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl shadow-md transition-colors flex items-center justify-center space-x-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>রসিদ ও কোর্স অ্যাক্সেস দেখুন</span>
          </Link>
        </div>
      </div>
    );
  }

  if (order && (order.status === 'pending' || order.status === 'redirected') && tranId) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 sm:py-16 text-center">
        <div className="bg-white rounded-3xl border border-amber-200 shadow-xl p-6 sm:p-8 space-y-6">
          <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto">
            <Clock className="w-9 h-9" />
          </div>

          <div className="space-y-2">
            <span className="text-xs uppercase tracking-widest font-bold bg-amber-100 text-amber-800 px-3 py-1 rounded-full inline-block">
              যাচাই অপেক্ষমাণ
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              পেমেন্টের অবস্থা এখনো নিশ্চিত করা যায়নি
            </h1>
            <p className="text-sm text-slate-600">
              গেটওয়ে থেকে চূড়ান্ত যাচাই এখনো সম্পন্ন হয়নি। আপনার অর্ডারটি নিরাপদে অপেক্ষমাণ আছে — নিশ্চিত না হওয়া পর্যন্ত এটি বাতিল করা হবে না।
            </p>
          </div>

          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs font-mono text-slate-700 flex justify-between items-center">
            <span className="text-slate-500">ট্রানজেকশন আইডি:</span>
            <span className="font-bold">{tranId}</span>
          </div>

          <div className="flex flex-col gap-3 pt-2">
            <Link
              to={`/payment/status/${encodeURIComponent(tranId)}`}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl shadow-md transition-colors flex items-center justify-center space-x-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>স্ট্যাটাস পুনরায় যাচাই করুন</span>
            </Link>

            <Link
              to="/"
              className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-3 px-4 rounded-xl transition-colors flex items-center justify-center space-x-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>হোম পেজে ফিরে যান (Back to Home)</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 py-12 sm:py-16 text-center">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-8 space-y-6">
        <div className="w-16 h-16 bg-slate-100 text-slate-600 rounded-full flex items-center justify-center mx-auto">
          <Ban className="w-9 h-9" />
        </div>

        <div className="space-y-2">
          <span className="text-xs uppercase tracking-widest font-bold bg-slate-100 text-slate-700 px-3 py-1 rounded-full inline-block">
            বাতিলকৃত
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            পেমেন্ট বাতিল করা হয়েছে
          </h1>
          <p className="text-sm text-slate-600">
            আপনি পেমেন্ট গেটওয়েতে প্রক্রিয়াটি বাতিল করেছেন। আপনার ব্যাংক বা ওয়ালেট থেকে কোনো অর্থ কর্তন করা হয়নি।
          </p>
        </div>

        {tranId && (
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs font-mono text-slate-700 flex justify-between items-center">
            <span className="text-slate-500">ট্রানজেকশন আইডি:</span>
            <span className="font-bold">{tranId}</span>
          </div>
        )}

        <div className="flex flex-col gap-3 pt-2">
          <Link
            to={order?.courseId ? `/checkout?courseId=${encodeURIComponent(order.courseId)}` : '/checkout'}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl shadow-md transition-colors flex items-center justify-center space-x-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>পেমেন্ট করুন (Pay Now)</span>
          </Link>

          <Link
            to="/"
            className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-3 px-4 rounded-xl transition-colors flex items-center justify-center space-x-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>হোম পেজে ফিরে যান (Back to Home)</span>
          </Link>
        </div>

        <div className="text-xs text-slate-500 pt-2 flex items-center justify-center space-x-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Haidar Bhai 1 Digital Network • নিরাপদ ট্রানজেকশন</span>
        </div>
      </div>
    </div>
  );
};

/**
 * Payment Processing State (/payment/processing)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState } from 'react';
import { Loader2, ShieldCheck, AlertCircle } from 'lucide-react';
import { useRouter, useNavigate, Link } from '../router.js';

export const PaymentProcessingPage: React.FC = () => {
  const { query } = useRouter();
  const navigate = useNavigate();
  const tranId = query.tran_id;

  const [pollCount, setPollCount] = useState(0);
  const [errorNotice, setErrorNotice] = useState('');

  useEffect(() => {
    if (!tranId) return;

    // Check status every 2.5 seconds
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/payment/status/${encodeURIComponent(tranId)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.status === 'paid') {
            clearInterval(interval);
            navigate(`/payment/success?tran_id=${encodeURIComponent(tranId)}`);
          } else if (data.status === 'failed') {
            clearInterval(interval);
            navigate(`/payment/failed?tran_id=${encodeURIComponent(tranId)}`);
          } else if (data.status === 'cancelled') {
            clearInterval(interval);
            navigate(`/payment/cancelled?tran_id=${encodeURIComponent(tranId)}`);
          }
        }
      } catch {
        // Continue polling
      }

      setPollCount((prev) => prev + 1);
    }, 2500);

    // Timeout notice after 20 attempts
    if (pollCount > 15) {
      setErrorNotice('পেমেন্ট যাচাই করতে প্রত্যাশার চেয়ে বেশি সময় লাগছে। অনুগ্রহ করে আপনার ব্যাংক এসএমএস বা ট্রানজেকশন আইডি দিয়ে স্ট্যাটাস চেক করুন।');
    }

    return () => clearInterval(interval);
  }, [tranId, pollCount, navigate]);

  return (
    <div className="max-w-md mx-auto px-4 py-16 text-center space-y-6">
      <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-xl space-y-5">
        <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
          <Loader2 className="w-9 h-9 animate-spin" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-slate-900">
            পেমেন্ট প্রসেস হচ্ছে
          </h1>
          <p className="text-sm text-slate-600">
            আপনার পেমেন্ট গেটওয়ের মাধ্যমে যাচাই ও সম্পন্ন করা হচ্ছে। অনুগ্রহ করে অপেক্ষা করুন।
          </p>
        </div>

        {tranId && (
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-700">
            ট্রানজেকশন আইডি: <span className="font-bold">{tranId}</span>
          </div>
        )}

        <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-200 text-xs text-amber-800 text-left space-y-1">
          <div className="flex items-center space-x-1 font-semibold">
            <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
            <span>গুরুত্বপূর্ণ নির্দেশনা:</span>
          </div>
          <p>
            অনুগ্রহ করে এই ব্রাউজার উইন্ডোটি বন্ধ বা রিফ্রেশ (Refresh) করবেন না। গেটওয়ে থেকে নিশ্চিতকরণ পাওয়ার পর অটোমেটিক রসিদ পেজে নিয়ে যাওয়া হবে।
          </p>
        </div>

        {errorNotice && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start space-x-2 text-left">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorNotice}</span>
          </div>
        )}

        <div className="pt-2">
          <Link
            to={tranId ? `/payment/status/${encodeURIComponent(tranId)}` : '/'}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            স্ট্যাটাস পেজে দেখুন →
          </Link>
        </div>
      </div>
    </div>
  );
};

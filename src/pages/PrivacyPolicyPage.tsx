/**
 * Privacy Policy Page (/privacy)
 * Haidar Bhai 1 Digital Network
 */

import React from 'react';
import { ShieldCheck, Lock, Eye, Database, CheckCircle2 } from 'lucide-react';
import { Link } from '../router.js';

export const PrivacyPolicyPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 space-y-8">
      <div className="border-b border-slate-200 pb-6 text-center sm:text-left space-y-2">
        <div className="inline-flex items-center space-x-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
          <ShieldCheck className="w-4 h-4" />
          <span>প্রাইভেসি পলিসি ও তথ্য সুরক্ষা</span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900">
          গোপনীয়তা নীতিমালা (Privacy Policy)
        </h1>
        <p className="text-xs sm:text-sm text-slate-500">
          সর্বশেষ হালনাগাদ: নভেম্বর ২০২৬ • Haidar Bhai 1 Digital Network
        </p>
      </div>

      <div className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-200 shadow-xs space-y-8 text-sm text-slate-700 leading-relaxed">
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
            <Lock className="w-5 h-5 text-emerald-600" />
            <span>১. তথ্যের গোপনীয়তা প্রতিশ্রুতি</span>
          </h2>
          <p>
            <strong>Haidar Bhai 1 Digital Network</strong> আপনার ব্যক্তিগত তথ্যের গোপনীয়তাকে সর্বোচ্চ গুরুত্ব দিয়ে থাকে। এই গোপনীয়তা নীতিমালায় স্পষ্ট করা হয়েছে যে আমরা আমাদের পেমেন্ট পোর্টাল ও ডিজিটাল নেটওয়ার্ক সেবা ব্যবহারের সময় আপনার কোন কোন তথ্য সংগ্রহ করি এবং তা কিভাবে সুরক্ষিত রাখি।
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
            <Eye className="w-5 h-5 text-emerald-600" />
            <span>২. আমরা যে তথ্য সংগ্রহ করি</span>
          </h2>
          <p>বিলিং এবং সেবা চালুর স্বার্থে আমরা কেবল গ্রাহক প্রদত্ত নির্দিষ্ট তথ্য সংগ্রহ করি:</p>
          <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
            <li><strong>ব্যক্তিগত তথ্য:</strong> পূর্ণ নাম, মোবাইল নম্বর এবং ইমেইল ঠিকানা।</li>
            <li><strong>লেনদেন সংক্রান্ত তথ্য:</strong> ট্রানজেকশন আইডি (Transaction ID), প্রদেয় অর্থের পরিমাণ (BDT), সেবার বিবরণ এবং পেমেন্টের তারিখ।</li>
            <li><strong>প্রযুক্তিগত তথ্য:</strong> আইপি ঠিকানা এবং ব্রাউজার ইউজার এজেন্ট (নিরাপত্তা ও অপব্যবহার রোধের স্বার্থে সাময়িক লগ)।</li>
          </ul>
        </section>

        <section className="space-y-3 bg-emerald-50/60 p-5 rounded-2xl border border-emerald-200">
          <h2 className="text-base font-bold text-emerald-950 flex items-center space-x-2">
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
            <span>৩. আর্থিক ও ব্যাংকিং তথ্যের জিরো-স্টোরেজ নীতি</span>
          </h2>
          <p className="text-xs text-emerald-900">
            <strong>অত্যন্ত গুরুত্বপূর্ণ:</strong> আমরা কোনো গ্রাহকের বিকাশ পিন (PIN), ওটিপি (OTP), ডেবিট/ক্রেডিট কার্ড নম্বর বা ব্যক্তিগত ব্যাংকিং পাসওয়ার্ড সংগ্রহ বা সংরক্ষণ করি না। পেমেন্ট যাচাইয়ের জন্য শুধুমাত্র গ্রাহকের প্রদানকৃত বিকাশ <strong>TrxID</strong> এবং সার্ভার-সাইড এসএমএস ভেরিফিকেশন ব্যবহার করা হয়।
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
            <Database className="w-5 h-5 text-emerald-600" />
            <span>৪. তথ্যের ব্যবহার</span>
          </h2>
          <p>সংগৃহীত তথ্য শুধুমাত্র নিম্নলিখিত উদ্দেশ্যে ব্যবহৃত হয়:</p>
          <ul className="list-disc pl-5 space-y-1 text-slate-600">
            <li>পেমেন্ট ভেরিফিকেশন ও ডিজিটাল রসিদ প্রদান।</li>
            <li>গ্রাহকের নেটওয়ার্ক একাউন্ট রিচার্জ ও বিলিং রেকর্ড সংরক্ষণ।</li>
            <li>বিলিং সংক্রান্ত যেকোনো সমস্যা সমাধানে গ্রাহকের সাথে যোগাযোগ।</li>
            <li>আইনি বাধ্যবাধকতা ও জালিয়াতি প্রতিরোধ।</li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <span>৫. তৃতীয় পক্ষের সাথে তথ্য শেয়ারিং</span>
          </h2>
          <p>
            আমরা কোনো বাণিজ্যিক প্রতিষ্ঠান বা বিপণন এজেন্সির কাছে গ্রাহকের তথ্য বিক্রি, ভাড়া বা হস্তান্তর করি না। শুধুমাত্র পেমেন্ট TrxID যাচাইকরণ এবং বৈধ ডিজিটাল সেবা প্রদানের প্রয়োজনে সার্ভার-সাইডে সংরক্ষিত লেনদেন রেফারেন্স ব্যবহৃত হয়।
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">৬. আপনার অধিকার</h2>
          <p>
            আপনার ব্যক্তিগত তথ্যের আপডেট, সংশোধন বা বিলিং ইতিহাস যাচাই করার পূর্ণ অধিকার রয়েছে। যেকোনো তথ্যের জন্য আমাদের সাপোর্ট ইমেইলে যোগাযোগ করতে পারেন: <span className="font-mono text-emerald-700 font-semibold">digitalmarketinhaidarbhai@gmail.com</span>
          </p>
        </section>
      </div>

      <div className="text-center pt-2">
        <Link
          to="/"
          className="text-xs font-semibold text-emerald-700 hover:underline"
        >
          ← হোম পেজে ফিরে যান
        </Link>
      </div>
    </div>
  );
};

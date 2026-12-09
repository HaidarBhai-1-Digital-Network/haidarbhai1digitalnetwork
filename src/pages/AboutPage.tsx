/**
 * About Us Page (/about)
 * Haidar Bhai 1 Digital Network
 */

import React from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Award,
  Globe2,
  Users2,
  Clock,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { Link } from '../router.js';

export const AboutPage: React.FC = () => {
  return (
    <div className="space-y-12 sm:space-y-16 pb-16">
      {/* Header Banner */}
      <section className="bg-gradient-to-b from-emerald-900/10 via-slate-50 to-white pt-10 sm:pt-14 pb-12 border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4">
          <div className="inline-flex items-center space-x-2 bg-emerald-100 text-emerald-800 px-3.5 py-1.5 rounded-full text-xs font-semibold border border-emerald-200">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>আমাদের পরিচিতি ও লক্ষ্য</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Haidar Bhai 1 Digital Network সম্পর্কে জানুন
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl mx-auto">
            আমরা বাংলাদেশে বিশ্বস্ত ডিজিটাল নেটওয়ার্ক সেবা, ব্রডব্যান্ড ইন্টারনেট, ক্লাউড সলিউশন ও ডিজিটাল মার্কেটিং সেবা প্রদানে অঙ্গীকারবদ্ধ একটি পেশাদার প্রতিষ্ঠান।
          </p>
        </div>
      </section>

      {/* Main Content */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-200 shadow-xs space-y-6">
          <h2 className="text-2xl font-bold text-slate-900">
            আমাদের লক্ষ্য ও প্রতিশ্রুতি (Our Mission)
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Haidar Bhai 1 Digital Network-এর মূল লক্ষ্য হলো গ্রাহকদের জন্য নিরবচ্ছিন্ন ইন্টারনেট ও ডিজিটাল সেবার অভিজ্ঞতা নিশ্চিত করা। দীর্ঘদিনের অভিজ্ঞতা ও পেশাদার প্রকৌশলীদের তত্ত্বাবধানে আমরা ব্যক্তি, ব্যবসা প্রতিষ্ঠান এবং উদ্যোক্তাদের জন্য উন্নত প্রযুক্তি ও সহজ পেমেন্ট সলিউশন প্রদান করছি।
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-100 flex items-start space-x-3">
              <Award className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-bold text-slate-900 text-sm">৯৯.৯% আপটাইম গ্যারান্টি</h3>
                <p className="text-xs text-slate-600 mt-0.5">রিডানড্যান্ট অপটিক্যাল ফাইবার ব্যাকবোনে পরিচালিত নির্ভরযোগ্য নেটওয়ার্ক।</p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-100 flex items-start space-x-3">
              <Lock className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-bold text-slate-900 text-sm">নিরাপদ পেমেন্ট গেটওয়ে</h3>
                <p className="text-xs text-slate-600 mt-0.5">বিকাশ (bKash) ও সার্ভার-অথরিটেটিভ TrxID যাচাইয়ের মাধ্যমে শতভাগ সুরক্ষিত লেনদেন।</p>
              </div>
            </div>
          </div>
        </div>

        {/* Security & Regulatory Stance */}
        <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-10 shadow-xl space-y-6">
          <div className="flex items-center space-x-3 text-emerald-400">
            <ShieldCheck className="w-8 h-8" />
            <h3 className="text-xl font-bold text-white">পেমেন্ট নিরাপত্তা ও মানদণ্ড</h3>
          </div>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            আমরা গ্রাহকদের আর্থিক তথ্যের সর্বোচ্চ সুরক্ষা নিশ্চিতে সর্বাধুনিক প্রযুক্তি ব্যবহার করি। আমাদের পেমেন্ট সিস্টেম সম্পূর্ণ সার্ভার-অথরিটেটিভ ভেরিফিকেশন ও বিকাশ (bKash) TrxID অডিটিংয়ের মাধ্যমে পরিচালিত হয়। গ্রাহকের কোনো বিকাশ পিন, ওটিপি বা ব্যক্তিগত অ্যাকাউন্ট তথ্য আমাদের সার্ভারে প্রবেশ বা সংরক্ষিত হয় না।
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 text-center text-xs">
            <div className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700">
              <span className="text-lg font-bold text-emerald-400 block">২৫৬-বিট</span>
              <span className="text-slate-400 text-[11px]">এসএসএল এনক্রিপশন</span>
            </div>
            <div className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700">
              <span className="text-lg font-bold text-emerald-400 block">তাৎক্ষণিক</span>
              <span className="text-slate-400 text-[11px]">ডিজিটাল রসিদ</span>
            </div>
            <div className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700">
              <span className="text-lg font-bold text-emerald-400 block">২৪/৭</span>
              <span className="text-slate-400 text-[11px]">হেল্পলাইন সাপোর্ট</span>
            </div>
            <div className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700">
              <span className="text-lg font-bold text-emerald-400 block">BDT</span>
              <span className="text-slate-400 text-[11px]">বাংলাদেশি টাকা</span>
            </div>
          </div>
        </div>

        {/* Action Card */}
        <div className="text-center space-y-4 pt-4">
          <h3 className="text-xl font-bold text-slate-900">আপনার ডিজিটাল বিল পরিশোধ করতে চান?</h3>
          <p className="text-xs sm:text-sm text-slate-600">নিচের বাটনে ক্লিক করে সরাসরি সুরক্ষিত পেমেন্ট পেজে চলে যান।</p>
          <Link
            to="/checkout"
            className="inline-flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-8 rounded-xl shadow-md transition-colors"
          >
            <span>পেমেন্ট পেজে যান (Checkout)</span>
            <ArrowRight className="w-5 h-5" />
          </Link>
        </div>
      </section>
    </div>
  );
};

/**
 * Services Showcase Page (/services)
 * Haidar Bhai 1 Digital Network
 */

import React from 'react';
import {
  Wifi,
  Server,
  Network,
  Share2,
  HardDrive,
  Headphones,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { Link, useNavigate } from '../router.js';
import { formatBDT } from '../utils/formatters.js';

interface ServiceItem {
  id: string;
  title: string;
  subtitle: string;
  price: number;
  period: string;
  icon: React.ComponentType<{ className?: string }>;
  features: string[];
  popular?: boolean;
}

export const ServicesPage: React.FC = () => {
  const navigate = useNavigate();

  const services: ServiceItem[] = [
    {
      id: 'broadband-starter',
      title: 'হোম ব্রডব্যান্ড (Home Fiber)',
      subtitle: 'বাসাবাড়ির জন্য দ্রুতগতির ও নির্ভরযোগ্য ইন্টারনেট কানেকশন',
      price: 800,
      period: 'মাসিক',
      icon: Wifi,
      features: [
        '১৫ Mbps নিরবচ্ছিন্ন ব্রডব্যান্ড স্পিড',
        'আনলিমিটেড ডাটা ব্যবহার',
        'বিকাশ/নগদ অটো পেমেন্ট সাপোর্ট',
        '২৪/৭ কাস্টমার সাপোর্ট হেল্পলাইন',
        'বিনামূল্যে ফাইবার অপটিক্যাল কনফিগারেশন',
      ],
    },
    {
      id: 'broadband-pro',
      title: 'প্রিমিয়াম টার্বো (Ultra Speed)',
      subtitle: 'গেমিং, স্ট্রিমিং ও ফ্রিল্যান্সারদের জন্য অপ্টিমাইজড ব্যান্ডউইথ',
      price: 1500,
      period: 'মাসিক',
      icon: Zap,
      popular: true,
      features: [
        '৩৫ Mbps সিমেট্রিক আপলোড ও ডাউনলোড স্পিড',
        'লো-পিং আল্ট্রা ফাস্ট রুট (Gaming Ready)',
        'রিয়েল আইপি (Public IP) সুবিধা',
        'প্রায়োরিটি সাপোর্ট টিকিট সমাধান',
        'বাৎসরিক বিলে ১ মাস সম্পূর্ণ ফ্রি',
      ],
    },
    {
      id: 'corporate-network',
      title: 'কর্পোরেট ডেডিকেটেড নেটওয়ার্ক',
      subtitle: 'অফিস, প্রতিষ্ঠান ও কল সেন্টারের জন্য ডেডিকেটেড লিজড লাইন',
      price: 5000,
      period: 'মাসিক',
      icon: Network,
      features: [
        '১:১ ডেডিকেটেড কর্পোরেট ব্যান্ডউইথ',
        '৯৯.৯% আপটাইম গ্যারান্টি (SLA backed)',
        '২৪/৭ অন-সাইট নেটওয়ার্ক ইঞ্জিনিয়ার সাপোর্ট',
        'রিডানড্যান্ট ফাইবার ব্যাকবোন কানেকশন',
        'কর্পোরেট ইনভয়েস ও ভ্যাট চালান প্রাপ্তি',
      ],
    },
    {
      id: 'digital-marketing',
      title: 'ডিজিটাল মার্কেটিং ও বুস্টিং প্যাকেজ',
      subtitle: 'ফেসবুক ও গুগল ক্যাম্পেইন পরিচালনা এবং ব্র্যান্ড প্রোমোশন',
      price: 3500,
      period: 'ক্যাম্পেইন',
      icon: Share2,
      features: [
        'টার্গেটেড সোশ্যাল মিডিয়া এড ম্যানেজমেন্ট',
        'বাংলা ও ইংরেজি ব্যানার ও কপিরাইটিং',
        'অডিয়েন্স রিসার্চ ও আরওআই (ROI) অপ্টিমাইজেশন',
        'সাপ্তাহিক ও মাসিক পারফরম্যান্স রিপোর্ট',
        'বাংলাদেশি টাকায় বিকাশ (bKash)-এর মাধ্যমে পেমেন্ট',
      ],
    },
    {
      id: 'cloud-hosting',
      title: 'ক্লাউড হোস্টিং ও ডোমেন সার্ভিস',
      subtitle: 'ই-কমার্স ও বিজনেস ওয়েবসাইটের জন্য সুপার ফাস্ট এনভিএমই সার্ভার',
      price: 2500,
      period: 'বাৎসরিক',
      icon: HardDrive,
      features: [
        '১০ জিবি হাই-স্পিড NVMe SSD স্টোরেজ',
        'ফ্রি এসএসএল (SSL) সার্টিফিকেট',
        'সিপ্যানেল (cPanel) ও ফ্রি বিজনেস ইমেইল',
        'দৈনিক অটোমেটিক ব্যাকআপ ব্যবস্থা',
        'সহজ ও নিরাপদ রিনিউয়াল ব্যবস্থা',
      ],
    },
    {
      id: 'it-amc',
      title: 'আইটি সাপোর্ট ও মেনটেন্যান্স (AMC)',
      subtitle: 'অফিস নেটওয়ার্ক, রাউটার ও সিস্টেম রক্ষণাবেক্ষণ সেবা',
      price: 4000,
      period: 'মাসিক',
      icon: Headphones,
      features: [
        'অফিস রাউটার, সুইচ ও সার্ভার কনফিগারেশন',
        'মাসিক প্রিভেন্টিভ মেনটেন্যান্স ভিজিট',
        'অন-কল রিমোট ও অন-সাইট ট্রাবলশুটিং',
        'সাইবার সিকিউরিটি ও ব্যাকআপ অডিট',
        'জরুরি টেকনিক্যাল ব্যাকআপ সুবিধা',
      ],
    },
  ];

  return (
    <div className="space-y-12 sm:space-y-16 pb-16">
      {/* Header Banner */}
      <section className="bg-gradient-to-b from-emerald-900/10 via-slate-50 to-white pt-10 sm:pt-14 pb-12 border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4">
          <div className="inline-flex items-center space-x-2 bg-emerald-100 text-emerald-800 px-3.5 py-1.5 rounded-full text-xs font-semibold border border-emerald-200">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Haidar Bhai 1 Digital Network • প্রফেশনাল ডিজিটাল সেবাসমূহ</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            আমাদের ডিজিটাল নেটওয়ার্ক সার্ভিস ও প্যাকেজ
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto leading-relaxed">
            উচ্চগতির ব্রডব্যান্ড, কর্পোরেট লিজড লাইন, ক্লাউড হোস্টিং এবং ডিজিটাল মার্কেটিং সেবার প্যাকেজ নির্বাচন করুন এবং বিকাশ (bKash)-এর মাধ্যমে সহজে বিল পরিশোধ করুন।
          </p>
        </div>
      </section>

      {/* Services Grid */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="sr-only">ডিজিটাল সার্ভিস ও প্যাকেজ তালিকা (Service Packages)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {services.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className={`bg-white rounded-3xl border transition-all duration-200 flex flex-col justify-between p-6 sm:p-7 shadow-xs hover:shadow-lg relative ${
                  item.popular
                    ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                    : 'border-slate-200'
                }`}
              >
                {item.popular && (
                  <span className="absolute -top-3 right-6 bg-emerald-600 text-white text-[11px] font-bold px-3 py-1 rounded-full uppercase tracking-wider shadow-sm">
                    সর্বাধিক জনপ্রিয়
                  </span>
                )}

                <div className="space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shadow-xs">
                    <Icon className="w-6 h-6" />
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-slate-900">{item.title}</h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">{item.subtitle}</p>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-baseline space-x-1">
                    <span className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                      {formatBDT(item.price)}
                    </span>
                    <span className="text-xs text-slate-500">/ {item.period}</span>
                  </div>

                  <ul className="space-y-2.5 pt-3 border-t border-slate-100 text-xs text-slate-600">
                    {item.features.map((feat, idx) => (
                      <li key={idx} className="flex items-start space-x-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-6 mt-6 border-t border-slate-100">
                  <button
                    onClick={() => {
                      const desc = encodeURIComponent(`${item.title} (${item.period})`);
                      navigate(`/checkout?amount=${item.price}&description=${desc}`);
                    }}
                    className={`w-full py-3 px-4 rounded-xl font-bold text-sm transition-all flex items-center justify-center space-x-2 shadow-xs cursor-pointer ${
                      item.popular
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20 hover:shadow-md'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    <span>পেমেন্ট করুন (Pay Now)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Custom Invoice Notice */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-slate-900 rounded-3xl p-6 sm:p-8 text-white flex flex-col sm:flex-row items-center justify-between gap-6 shadow-xl">
          <div className="space-y-2 text-center sm:text-left">
            <h3 className="text-xl font-bold">কাস্টম ইনভয়েস বা বিশেষ পরিমাণ পরিশোধ করবেন?</h3>
            <p className="text-xs sm:text-sm text-slate-400">
              নির্দিষ্ট প্যাকেজ ব্যতীত আপনার ইচ্ছামতো যেকোনো বিলের পরিমাণ বসিয়ে সরাসরি পেমেন্ট করতে পারেন।
            </p>
          </div>
          <Link
            to="/checkout"
            className="shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 py-3 rounded-xl text-sm transition-colors shadow-md"
          >
            কাস্টম পেমেন্ট ফর্ম →
          </Link>
        </div>
      </section>
    </div>
  );
};

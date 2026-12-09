/**
 * Refund and Cancellation Policy Page (/refund)
 * Haidar Bhai 1 Digital Network
 */

import React from 'react';
import { RefreshCcw, ShieldCheck, Clock, CheckCircle2, Phone, Mail, HelpCircle } from 'lucide-react';
import { Link } from '../router.js';

export const RefundPolicyPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 space-y-8">
      <div className="border-b border-slate-200 pb-6 text-center sm:text-left space-y-2">
        <div className="inline-flex items-center space-x-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
          <RefreshCcw className="w-4 h-4" />
          <span>রিফান্ড ও ক্যান্সেলেশন নীতিমালা</span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900">
          রিফান্ড ও ক্যান্সেলেশন পলিসি (Refund Policy)
        </h1>
        <p className="text-xs sm:text-sm text-slate-500">
          কার্যকর তারিখ: নভেম্বর ২০২৬ • Haidar Bhai 1 Digital Network
        </p>
      </div>

      <div className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-200 shadow-xs space-y-8 text-sm text-slate-700 leading-relaxed">
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">১. সাধারণ রিফান্ড নীতিমালা</h2>
          <p>
            <strong>Haidar Bhai 1 Digital Network</strong> গ্রাহকদের সন্তুষ্টি ও স্বচ্ছ ব্যবসায়িক নীতিতে বিশ্বাসী। আমরা আমাদের গ্রাহকদের জন্য একটি স্পষ্ট, ন্যায্য ও দ্রুত রিফান্ড নীতিমালা অনুসরণ করি।
          </p>
        </section>

        <section className="space-y-3 bg-amber-50/70 p-5 rounded-2xl border border-amber-200 text-amber-950">
          <h2 className="text-base font-bold flex items-center space-x-2">
            <Clock className="w-5 h-5 text-amber-700 shrink-0" />
            <span>২. দ্বৈত কর্তন ও ব্যর্থ লেনদেনের অটোমেটিক রিফান্ড (Failed/Double Charge)</span>
          </h2>
          <p className="text-xs text-amber-900 leading-relaxed">
            যদি গেটওয়ে ত্রুটি, নেটওয়ার্ক বিচ্ছিন্নতা বা ব্যাংকিং জটিলতার কারণে আপনার বিকাশ, নগদ বা কার্ড থেকে একই বিলের জন্য দুইবার অর্থ কর্তন হয় অথবা টাকা কেটে নেওয়ার পরও সিস্টেমে ব্যর্থ দেখায়, তবে অতিরিক্ত টাকা <strong>৩ থেকে ৭ কার্যদিবসের মধ্যে</strong> আপনার মূল পেমেন্ট মাধ্যমে স্বয়ংক্রিয়ভাবে ফেরত (Auto Refund) দেওয়া হবে।
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">৩. সেবা বাতিলের শর্তাবলী (Cancellation Policy)</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
            <li><strong>নতুন ইন্টারনেট কানেকশন:</strong> নতুন ব্রডব্যান্ড লাইনের আবেদন করার পর যদি আমাদের টেকনিক্যাল টিম গ্রাহকের ঠিকানায় লাইন সংযোগ প্রদানে অসমর্থ হয়, তবে অগ্রিম প্রদত্ত সম্পূর্ণ টাকা কোনো প্রকার ফি ছাড়াই ৩ কার্যদিবসের মধ্যে ফেরত দেওয়া হবে।</li>
            <li><strong>চলমান সেবা বাতিল:</strong> চলমান মাসিক ইন্টারনেট সেবা মাস শুরুর পূর্বে বাতিল করতে চাইলে পরবর্তী মাসের কোনো চার্জ কাটা হবে না। চলমান মাসের মাঝামাঝি সেবা বিচ্ছিন্ন করলে ওই মাসের বিল ফেরতযোগ্য নয়।</li>
            <li><strong>ডিজিটাল মার্কেটিং ও হোস্টিং:</strong> ক্যাম্পেইন বা হোস্টিং সেবা শুরু হওয়ার পূর্বে বাতিল করলে পুরো অর্থ ফেরতযোগ্য। কাজ শুরু হওয়ার পর কাজের আনুপাতিক খরচ বাদ দিয়ে অবশিষ্ট অংশ ফেরত দেওয়া হবে।</li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">৪. রিফান্ড দাবির পদ্ধতি (How to Request a Refund)</h2>
          <p>রিফান্ডের আবেদন করতে গ্রাহককে নিচের তথ্যগুলো আমাদের সহায়তা কেন্দ্রে পাঠাতে হবে:</p>
          <ul className="list-disc pl-5 space-y-1 text-slate-600">
            <li>পেমেন্টের ট্রানজেকশন আইডি (যেমন: <strong>HBN-...</strong>)</li>
            <li>গ্রাহকের নাম ও মোবাইল নম্বর</li>
            <li>প্রদেয় টাকার পরিমাণ ও তারিখ</li>
            <li>টাকা কাটার ব্যাংক/বিকাশ স্টেটমেন্ট বা স্ক্রিনশট</li>
          </ul>
        </section>

        <section className="space-y-4 pt-2 border-t border-slate-100">
          <div className="flex items-center space-x-2 text-slate-900 font-bold">
            <HelpCircle className="w-5 h-5 text-emerald-600" />
            <span>রিফান্ড হেল্পলাইন ও সাপোর্ট যোগাযোগ</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
              <span className="text-slate-400 font-medium">অনলাইন হেল্পডেস্ক:</span>
              <p className="font-bold text-slate-900 text-sm flex items-center space-x-1.5">
                <Phone className="w-4 h-4 text-emerald-600" />
                <Link to="/contact" className="text-emerald-700 hover:underline">
                  সাপোর্ট ও রিফান্ড আবেদন পোর্টাল →
                </Link>
              </p>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
              <span className="text-slate-400 font-medium">বিলিং সাপোর্ট ইমেইল:</span>
              <p className="font-bold text-slate-900 text-sm flex items-center space-x-1.5">
                <Mail className="w-4 h-4 text-emerald-600" />
                <a href="mailto:digitalmarketinhaidarbhai@gmail.com" className="hover:underline">
                  digitalmarketinhaidarbhai@gmail.com
                </a>
              </p>
            </div>
          </div>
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

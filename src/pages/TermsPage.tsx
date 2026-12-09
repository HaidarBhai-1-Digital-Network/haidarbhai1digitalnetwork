/**
 * Terms and Conditions Page (/terms)
 * Haidar Bhai 1 Digital Network
 */

import React from 'react';
import { ShieldCheck, FileCheck, AlertCircle, ArrowLeft } from 'lucide-react';
import { Link } from '../router.js';

export const TermsPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 space-y-8">
      <div className="border-b border-slate-200 pb-6 text-center sm:text-left space-y-2">
        <div className="inline-flex items-center space-x-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
          <FileCheck className="w-4 h-4" />
          <span>সেবা ব্যবহারের সাধারণ শর্তাবলী</span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900">
          শর্তাবলী ও নিয়মাবলী (Terms and Conditions)
        </h1>
        <p className="text-xs sm:text-sm text-slate-500">
          কার্যকর তারিখ: নভেম্বর ২০২৬ • Haidar Bhai 1 Digital Network
        </p>
      </div>

      <div className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-200 shadow-xs space-y-8 text-sm text-slate-700 leading-relaxed">
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">১. ভূমিকা ও সম্মতি</h2>
          <p>
            <strong>Haidar Bhai 1 Digital Network</strong> এর অনলাইন পেমেন্ট পোর্টাল বা সেবা ব্যবহারের মাধ্যমে আপনি এই শর্তাবলী সম্পূর্ণভাবে মেনে নিচ্ছেন বলে গণ্য হবে। আপনি যদি এই শর্তাবলীর কোনো অংশের সাথে একমত না হন, তবে অনুগ্রহ করে সেবা গ্রহণ বা পেমেন্ট প্রক্রিয়া থেকে বিরত থাকুন।
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">২. সেবা প্রদান ও বিলিং নীতিমালা</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
            <li>আমাদের সকল সেবামূল্য ও প্যাকেজ রেট বাংলাদেশি টাকা (BDT)-তে নির্ধারিত।</li>
            <li>অনলাইন পেমেন্ট সম্পন্ন হওয়ার সাথে সাথে গ্রাহকের একাউন্টে স্বয়ংক্রিয়ভাবে বিল পরিশোধ রেকর্ড হয় এবং গ্রাহক ডিজিটাল রসিদ দেখতে পান।</li>
            <li>মাসিক ব্রডব্যান্ড বিল পরবর্তী মাসের ৫ তারিখের মধ্যে পরিশোধ করা আবশ্যক। নির্দিষ্ট সময়ের মধ্যে বিল পরিশোধ না করলে সেবা সাময়িকভাবে স্থগিত হতে পারে।</li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">৩. পেমেন্ট গেটওয়ে ব্যবহারের নিয়ম</h2>
          <p>
            অনলাইন লেনদেনের জন্য গ্রাহককে একটি নিবন্ধিত বাংলাদেশি মোবাইল ফিনান্সিয়াল সার্ভিস (বিকাশ, নগদ, রকেট, উপায়) অথবা ভিসা/মাস্টারকার্ড ব্যবহার করতে হবে। গ্রাহক নিশ্চিত করবেন যে তিনি ব্যবহৃত পেমেন্ট মেথডটির বৈধ মালিক।
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">৪. লেনদেন যাচাইকরণ ও ব্যর্থতা</h2>
          <p>
            যদি কোনো কারণে বিকাশে টাকা পাঠানোর পর তাৎক্ষণিক অটো-ভেরিফিকেশন সম্পন্ন না হয়, তবে আমাদের অ্যাডমিন টিম TrxID ও এসএমএস লগ যাচাই করে তা সমন্বয় করবে অথবা অসঙ্গতি থাকলে সর্বোচ্চ ২৪ ঘণ্টার মধ্যে আমাদের হেল্পলাইন দ্বারা সমাধান করা হবে। গ্রাহককে তার <strong>HBN-...</strong> ট্রানজেকশন আইডি এবং বিকাশ TrxID সংরক্ষণ করার অনুরোধ করা হচ্ছে।
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">৫. ব্যবহারকারীর দায়িত্ব ও বৈধ ব্যবহার</h2>
          <p>
            গ্রাহক আমাদের ইন্টারনেট বা ডিজিটাল নেটওয়ার্ক ব্যবহার করে কোনো বেআইনি, রাষ্ট্রবিরোধী, সাইবার ক্রাইম অথবা কপিরাইট লঙ্ঘনমূলক কার্যকলাপে লিপ্ত হতে পারবেন না। বাংলাদেশ সরকারের টেলিযোগাযোগ আইন ও ডিজিটাল নিরাপত্তা আইন গ্রাহকের ক্ষেত্রে প্রযোজ্য হবে।
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">৬. শর্তাবলীর পরিবর্তন</h2>
          <p>
            কর্তৃপক্ষ ব্যবসায়িক ও আইনি প্রয়োজনে যেকোনো সময় এই শর্তাবলী পরিমার্জন বা হালনাগাদ করার অধিকার সংরক্ষণ করে। হালনাগাদকৃত শর্তাবলী এই ওয়েবসাইটে প্রকাশের মুহূর্ত থেকেই কার্যকর হবে।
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

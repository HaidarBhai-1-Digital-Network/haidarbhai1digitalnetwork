/**
 * Custom Bilingual 404 Not Found Page
 * Haidar Bhai 1 Digital Network Online Courses
 */

import React, { useEffect } from 'react';
import { BookOpen, Home, PhoneCall, Sparkles } from 'lucide-react';
import { Link } from '../router.js';
import { OFFICIAL_BRAND_NAME, applyDocumentSeoMetadata } from '../utils/seo.js';

export const NotFoundPage: React.FC = () => {
  useEffect(() => {
    applyDocumentSeoMetadata({
      title: `404 Page Not Found | ${OFFICIAL_BRAND_NAME}`,
      description: `The requested page could not be found on ${OFFICIAL_BRAND_NAME}. Explore our online courses and skill development programs.`,
      keywords: [OFFICIAL_BRAND_NAME, 'Online Courses'],
      canonicalPath: typeof window !== 'undefined' ? window.location.pathname || '/' : '/404',
      robots: 'noindex, nofollow',
      schemas: [],
    });
  }, []);

  return (
    <section className="max-w-2xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-8 sm:p-10 text-center space-y-6">
        <div className="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
          HTTP 404 · Page Not Found
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            পেজটি খুঁজে পাওয়া যায়নি (404)
          </h1>
          <h2 className="text-base sm:text-lg font-semibold text-slate-700">
            The requested page is unavailable or has moved.
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
            আপনার অনুসন্ধানকৃত লিংকটি সঠিক নয় অথবা সরানো হয়েছে। নিচের বাটনগুলো থেকে আমাদের মূল পেজ ও অনলাইন কোর্সসমূহে যেতে পারেন।
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>হোম পেজে যান (Home)</span>
          </Link>

          <Link
            to="/#courses"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-semibold rounded-xl text-sm transition-colors"
          >
            <BookOpen className="w-4 h-4 text-emerald-600" />
            <span>অনলাইন কোর্সসমূহ দেখুন</span>
          </Link>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center gap-4 text-xs font-medium text-slate-600">
          <Link to="/services" className="inline-flex items-center gap-1 hover:text-emerald-700">
            <Sparkles className="w-3.5 h-3.5" />
            <span>ডিজিটাল সার্ভিসসমূহ</span>
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/contact" className="inline-flex items-center gap-1 hover:text-emerald-700">
            <PhoneCall className="w-3.5 h-3.5" />
            <span>যোগাযোগ ও সহায়তা</span>
          </Link>
        </div>
      </div>
    </section>
  );
};

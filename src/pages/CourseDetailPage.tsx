/**
 * Course Details Page (/courses/:idOrSlug)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
  ShoppingCart,
  AlertCircle,
  Loader2,
  Clock,
  BookOpen,
  RefreshCw,
  Tag,
} from 'lucide-react';
import { Link } from '../router.js';
import { Course } from '../types/index.js';
import { formatBDT, formatDate } from '../utils/formatters.js';
import { getCourseDiscountState, parseOfferTimestampMs } from '../utils/courseDiscount.js';
import { CourseThumbnail, getCourseAccentTheme } from '../components/CourseThumbnail.js';
import { BkashPaymentModal } from '../components/BkashPaymentModal.js';
import {
  OFFICIAL_BRAND_NAME,
  applyDocumentSeoMetadata,
  buildClientCourseSchemas,
  resolveCourseSeoClient,
} from '../utils/seo.js';

export const CourseDetailPage: React.FC<{ courseIdOrSlug: string }> = ({ courseIdOrSlug }) => {
  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const loadCourse = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotFound(false);
    try {
      const res = await fetch(`/api/courses/${encodeURIComponent(courseIdOrSlug)}`, {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 404) {
        setNotFound(true);
        setCourse(null);
      } else if (!res.ok) {
        setError(data.error || 'কোর্সের তথ্য লোড করতে সমস্যা হয়েছে।');
        setCourse(null);
      } else {
        setCourse(data.course || null);
      }
    } catch {
      setError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন। পুনরায় চেষ্টা করুন।');
      setCourse(null);
    } finally {
      setLoading(false);
    }
  }, [courseIdOrSlug]);

  useEffect(() => {
    loadCourse();
  }, [loadCourse]);

  useEffect(() => {
    if (loading) return;
    if (notFound) {
      applyDocumentSeoMetadata({
        title: `Course Not Found (404) | ${OFFICIAL_BRAND_NAME}`,
        description: `The requested course could not be found at ${OFFICIAL_BRAND_NAME}.`,
        keywords: [OFFICIAL_BRAND_NAME, 'Online Courses'],
        canonicalPath: `/courses/${encodeURIComponent(courseIdOrSlug)}`,
        robots: 'noindex, nofollow',
        schemas: [],
      });
      return;
    }
    if (course) {
      const seo = resolveCourseSeoClient(course);
      applyDocumentSeoMetadata({
        title: seo.seoTitle,
        description: seo.seoDescription,
        keywords: seo.seoKeywords,
        canonicalPath: `/courses/${encodeURIComponent(course.slug)}`,
        robots: 'index, follow',
        ogImage: course.imageUrl,
        schemas: buildClientCourseSchemas(course),
      });
    }
  }, [loading, notFound, course, courseIdOrSlug]);

  const offerStartMs = parseOfferTimestampMs(course?.offerStartAt);
  const offerEndMs = parseOfferTimestampMs(course?.offerEndAt);
  useEffect(() => {
    const initialNow = Date.now();
    setNowMs(initialNow);

    if (!course?.discountEnabled || offerEndMs === null) {
      return;
    }
    if (offerStartMs !== null && offerEndMs <= offerStartMs) {
      return;
    }
    if (initialNow >= offerEndMs) {
      return;
    }

    const timerId = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= offerEndMs) {
        window.clearInterval(timerId);
      }
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, [course?.id, course?.discountEnabled, course?.offerStartAt, course?.offerEndAt, offerStartMs, offerEndMs]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6" aria-busy="true">
        <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <div className="w-full aspect-[4/3] bg-slate-200 rounded-2xl animate-pulse" />
            <div className="h-8 w-3/4 bg-slate-200 rounded animate-pulse" />
            <div className="h-24 w-full bg-slate-100 rounded-xl animate-pulse" />
          </div>
          <div className="lg:col-span-5">
            <div className="h-72 bg-slate-200 rounded-2xl animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 space-y-4">
          <BookOpen className="w-12 h-12 text-slate-400 mx-auto" />
          <h1 className="text-2xl font-bold text-slate-900">কোর্সটি পাওয়া যায়নি</h1>
          <p className="text-sm text-slate-600">
            এই কোর্সটি বর্তমানে অপ্রকাশিত, আর্কাইভড অথবা সরিয়ে নেওয়া হয়েছে। অনুগ্রহ করে অন্যান্য প্রকাশিত কোর্সগুলো দেখুন।
          </p>
          <div className="pt-2">
            <Link
              to="/"
              className="inline-flex items-center space-x-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>সকল কোর্স দেখুন</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-8 space-y-4">
          <AlertCircle className="w-10 h-10 text-rose-600 mx-auto" />
          <h1 className="text-xl font-bold text-rose-900">তথ্য লোড করা যায়নি</h1>
          <p className="text-sm text-rose-700">{error || 'অপ্রত্যাশিত সমস্যা হয়েছে।'}</p>
          <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={loadCourse}
              className="inline-flex items-center justify-center space-x-1.5 px-5 py-2.5 bg-rose-700 hover:bg-rose-800 text-white font-semibold rounded-xl text-sm cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>আবার চেষ্টা করুন</span>
            </button>
            <Link
              to="/"
              className="inline-flex items-center justify-center space-x-1.5 px-5 py-2.5 bg-white border border-slate-300 text-slate-700 font-semibold rounded-xl text-sm"
            >
              <span>হোমে ফিরে যান</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const theme = getCourseAccentTheme(course.slug || course.title);
  const discountState = getCourseDiscountState(course, nowMs);
  const { remaining, untilStart } = discountState;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      {/* Semantic Breadcrumb Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <nav aria-label="Breadcrumb" className="text-xs sm:text-sm text-slate-500">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link to="/" className="hover:text-emerald-700 font-medium transition-colors">
                Home
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link to="/#courses" className="hover:text-emerald-700 font-medium transition-colors">
                Online Courses
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="font-semibold text-slate-800 truncate max-w-[260px] sm:max-w-md">
              {course.title}
            </li>
          </ol>
        </nav>

        <Link
          to="/#courses"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="inline-flex items-center space-x-1.5 text-sm font-semibold text-slate-600 hover:text-emerald-700 transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>সকল কোর্সে ফিরে যান</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Visual & Full Description & Learning Outcomes */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <CourseThumbnail
              imageUrl={course.imageUrl}
              title={course.title}
              slug={course.slug}
              category={course.category}
              alt={course.seoImageAlt || resolveCourseSeoClient(course).seoImageAlt}
            />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className={`font-bold ${theme.accentText}`}>{course.category}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>ভর্তি ও ক্রয় উন্মুক্ত</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>সর্বশেষ আপডেট: {formatDate(course.updatedAt)}</span>
              </span>
            </div>

            <div className="space-y-3">
              <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 font-display tracking-tight">
                {course.title}
              </h1>
              <p className="text-base font-medium text-slate-700 leading-relaxed">
                {course.shortDescription}
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <h2 className="text-lg font-bold text-slate-900">কোর্স সম্পর্কে বিস্তারিত</h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed whitespace-pre-line">
                {course.fullDescription}
              </p>
            </div>

            {course.features && course.features.length > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <h2 className="text-lg font-bold text-slate-900">
                  এই কোর্স থেকে যা যা শিখবেন (Course Features & Outcomes)
                </h2>
                <ul className="space-y-2.5">
                  {course.features.map((feat, idx) => (
                    <li key={idx} className="flex items-start space-x-2.5 text-sm text-slate-700">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Purchase Card */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
          <div className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 shadow-lg space-y-6">
            <div className="space-y-1 border-b border-slate-800 pb-4">
              <span className="text-xs font-semibold text-emerald-400 block">
                কোর্স এনরোলমেন্ট ও পেমেন্ট
              </span>
              <h2 className="text-xl font-bold font-display">{course.title}</h2>
              <p className="text-xs text-slate-400">{course.category}</p>
            </div>

            {discountState.isActive && discountState.discountPrice !== null ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/20 text-rose-300 border border-rose-400/40">
                    <Tag className="w-3 h-3 shrink-0" />
                    <span>{discountState.offerLabel}</span>
                  </span>
                  <span className="text-xs text-slate-400 tabular-nums">
                    মূল্য:{' '}
                    <span className="line-through text-slate-400 font-semibold">
                      {formatBDT(discountState.regularPrice)}
                    </span>
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-slate-300">ডিসকাউন্ট মূল্য:</span>
                  <span className="text-3xl sm:text-4xl font-extrabold text-emerald-400 tabular-nums font-display">
                    {formatBDT(discountState.discountPrice)}
                  </span>
                </div>

                <div className="bg-amber-500/10 border border-amber-400/30 rounded-xl px-3.5 py-2.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                    <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>অফার শেষ হতে বাকি:</span>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-white tabular-nums" aria-live="off">
                    {remaining.days} দিন : {remaining.hours} ঘণ্টা : {remaining.minutes} মিনিট : {remaining.seconds} সেকেন্ড
                  </p>
                </div>
              </div>
            ) : discountState.isScheduled ? (
              <div className="space-y-3">
                <span className="text-xs text-slate-400 block">নির্ধারিত কোর্স ফি</span>
                <div className="flex items-baseline justify-between">
                  <span className="text-3xl sm:text-4xl font-extrabold text-emerald-400 tabular-nums font-display">
                    {formatBDT(discountState.regularPrice)}
                  </span>
                  <span className="text-xs text-slate-300 font-mono">Currency: BDT</span>
                </div>
                <div className="bg-slate-800/90 border border-slate-700 rounded-xl px-3.5 py-2.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>অফার শুরু হবে:</span>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-white tabular-nums" aria-live="off">
                    {untilStart.days} দিন : {untilStart.hours} ঘণ্টা : {untilStart.minutes} মিনিট : {untilStart.seconds} সেকেন্ড
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {discountState.isExpired && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-300 bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                      অফার শেষ
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                      00 দিন : 00 ঘণ্টা : 00 মিনিট : 00 সেকেন্ড
                    </span>
                  </div>
                )}
                <span className="text-xs text-slate-400 block">নির্ধারিত কোর্স ফি</span>
                <div className="flex items-baseline justify-between">
                  <span className="text-3xl sm:text-4xl font-extrabold text-emerald-400 tabular-nums font-display">
                    {formatBDT(discountState.regularPrice)}
                  </span>
                  <span className="text-xs text-slate-300 font-mono">Currency: BDT</span>
                </div>
              </div>
            )}

            <div className="space-y-2.5 text-xs text-slate-300 border-t border-slate-800 pt-4">
              <h3 className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                এনরোলমেন্ট ও পেমেন্ট নিশ্চয়তা
              </h3>
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>সার্ভার থেকে যাচাইকৃত সঠিক কোর্স মূল্য</span>
              </div>
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>বিকাশ (bKash) সহজ পেমেন্ট ও অ্যাডমিন ভেরিফিকেশন সুবিধা</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPaymentModalOpen(true)}
              className="hb-btn-buy-animate group/buy w-full py-3.5 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm sm:text-base rounded-xl transition-all duration-200 flex items-center justify-center space-x-2 shadow-md hover:shadow-lg active:scale-[0.98] cursor-pointer"
            >
              <ShoppingCart className="w-5 h-5 group-hover/buy:scale-110 transition-transform duration-200" />
              <span>এখনই কিনুন</span>
            </button>

            <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700/70 text-xs text-slate-300 leading-relaxed">
              বিকাশে পেমেন্ট করে Transaction ID জমা দিলে অ্যাডমিন যাচাইয়ের পর আপনার কোর্স অ্যাক্সেস ও একক ডিভাইস লক সক্রিয় হবে।
            </div>
          </div>
        </aside>
      </div>

      <BkashPaymentModal
        course={course}
        isOpen={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
      />
    </div>
  );
};

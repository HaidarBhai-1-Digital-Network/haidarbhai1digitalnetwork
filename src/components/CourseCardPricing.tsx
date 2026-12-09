/**
 * Course Card Discount Pricing & Live Countdown Component
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState } from 'react';
import { Clock, Eye, ShoppingCart, Tag } from 'lucide-react';
import { Link } from '../router.js';
import { Course } from '../types/index.js';
import { formatBDT } from '../utils/formatters.js';
import {
  getCourseDiscountState,
  parseOfferTimestampMs,
} from '../utils/courseDiscount.js';
import { BkashPaymentModal } from './BkashPaymentModal.js';

interface CourseCardPricingProps {
  course: Course;
  buttonBg: string;
}

export const CourseCardPricing: React.FC<CourseCardPricingProps> = ({ course, buttonBg }) => {
  const offerStartMs = parseOfferTimestampMs(course.offerStartAt);
  const offerEndMs = parseOfferTimestampMs(course.offerEndAt);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  useEffect(() => {
    const initialNow = Date.now();
    setNowMs(initialNow);

    if (!course.discountEnabled || offerEndMs === null) {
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
  }, [course.id, course.discountEnabled, course.offerStartAt, course.offerEndAt, offerStartMs, offerEndMs]);

  const state = getCourseDiscountState(course, nowMs);
  const { remaining, untilStart } = state;

  return (
    <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-3.5 border-t border-slate-100 space-y-4">
      {state.isActive && state.discountPrice !== null ? (
        <div className="space-y-3">
          {/* Active Offer Banner & Pricing */}
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
              <Tag className="w-3 h-3 shrink-0" />
              <span>{state.offerLabel}</span>
            </span>

            <span className="text-xs font-medium text-slate-500 tabular-nums">
              মূল্য:{' '}
              <span className="line-through text-slate-400 font-semibold">
                {formatBDT(state.regularPrice)}
              </span>
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">ডিসকাউন্ট মূল্য:</span>
            <span className="text-2xl font-extrabold text-emerald-700 tabular-nums font-display">
              {formatBDT(state.discountPrice)}
            </span>
          </div>

          {/* Live Offer Countdown (DD : HH : MM : SS) */}
          <div className="bg-amber-50/80 border border-amber-200/90 rounded-xl px-3 py-2.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900">
              <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>অফার শেষ হতে বাকি:</span>
            </div>
            <p
              className="text-xs sm:text-[13px] font-bold text-slate-900 tabular-nums tracking-tight"
              aria-live="off"
            >
              {remaining.days} দিন : {remaining.hours} ঘণ্টা : {remaining.minutes} মিনিট : {remaining.seconds} সেকেন্ড
            </p>
          </div>
        </div>
      ) : state.isScheduled ? (
        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">মূল্য:</span>
            <span className="text-2xl font-extrabold text-slate-900 tabular-nums font-display">
              {formatBDT(state.regularPrice)}
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
              <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>অফার শুরু হবে:</span>
            </div>
            <p className="text-xs font-bold text-slate-800 tabular-nums tracking-tight" aria-live="off">
              {untilStart.days} দিন : {untilStart.hours} ঘণ্টা : {untilStart.minutes} মিনিট : {untilStart.seconds} সেকেন্ড
            </p>
          </div>
        </div>
      ) : state.isExpired ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
              অফার শেষ
            </span>
            <span className="text-2xl font-extrabold text-slate-900 tabular-nums font-display">
              {formatBDT(state.regularPrice)}
            </span>
          </div>
          <p className="text-[11px] font-semibold text-slate-500 tabular-nums">
            00 দিন : 00 ঘণ্টা : 00 মিনিট : 00 সেকেন্ড
          </p>
        </div>
      ) : (
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">মূল্য:</span>
          <span className="text-2xl font-extrabold text-slate-900 tabular-nums font-display">
            {formatBDT(state.regularPrice)}
          </span>
        </div>
      )}

      {/* Existing Card Buttons (Animated) */}
      <div className="grid grid-cols-2 gap-2.5">
        <Link
          to={`/courses/${encodeURIComponent(course.slug)}`}
          className="hb-btn-detail-animate group/detail inline-flex items-center justify-center space-x-1.5 px-3 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-emerald-50/70 hover:border-emerald-400 text-slate-700 hover:text-emerald-800 font-semibold text-xs sm:text-sm transition-all duration-200 hover:shadow-sm whitespace-nowrap"
        >
          <Eye className="w-4 h-4 shrink-0 text-slate-500 group-hover/detail:text-emerald-600 group-hover/detail:scale-110 transition-transform duration-200" />
          <span>বিস্তারিত দেখুন</span>
        </Link>

        <button
          type="button"
          onClick={() => setPaymentModalOpen(true)}
          className={`hb-btn-buy-animate group/buy inline-flex items-center justify-center space-x-1.5 px-3 py-2.5 rounded-xl text-white font-semibold text-xs sm:text-sm transition-all duration-200 shadow-sm hover:shadow-md active:scale-[0.98] whitespace-nowrap cursor-pointer ${buttonBg}`}
        >
          <ShoppingCart className="w-4 h-4 shrink-0 group-hover/buy:scale-110 transition-transform duration-200" />
          <span>এখনই কিনুন</span>
        </button>
      </div>

      <BkashPaymentModal
        course={course}
        isOpen={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
      />
    </div>
  );
};

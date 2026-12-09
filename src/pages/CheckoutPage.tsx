/**
 * Bengali Checkout Page (/checkout & /checkout?courseId=...)
 * Manual bKash TrxID + Auto Device Verification Flow
 * Haidar Bhai 1 Digital Network
 */

import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  CreditCard,
  Lock,
  User,
  Mail,
  Phone,
  FileText,
  AlertCircle,
  Loader2,
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Sparkles,
  Copy,
  Check,
  Hash,
  Smartphone,
} from 'lucide-react';
import { useRouter, useNavigate, Link } from '../router.js';
import { validateClientCheckout, FormErrors } from '../utils/validation.js';
import { formatBDT } from '../utils/formatters.js';
import { getCourseDiscountState, parseOfferTimestampMs } from '../utils/courseDiscount.js';
import { BkashAccountType, BkashPublicInfo, Course } from '../types/index.js';
import { CourseThumbnail } from '../components/CourseThumbnail.js';
import { getOrCreateBrowserDeviceId, saveRecentManualTranId } from '../utils/deviceId.js';

export interface CheckoutPageProps {
  isSandbox?: boolean;
  isAppBaseUrlConfigured?: boolean;
  isPaymentInitiationEnabled?: boolean;
  isDatabaseReady?: boolean;
  configWarning?: string | null;
}

function getAccountTypeLabel(type: BkashAccountType): string {
  if (type === 'merchant') return 'Merchant Payment';
  if (type === 'agent') return 'Agent Cash Out';
  return 'Send Money';
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({
  isDatabaseReady = true,
}) => {
  const { query } = useRouter();
  const navigate = useNavigate();
  const courseIdParam = (query.courseId || '').trim();
  const isCourseMode = courseIdParam.length > 0;

  const [course, setCourse] = useState<Course | null>(null);
  const [courseLoading, setCourseLoading] = useState(isCourseMode);
  const [courseError, setCourseError] = useState('');

  const [deviceId] = useState<string>(() => getOrCreateBrowserDeviceId());
  const [bkashInfo, setBkashInfo] = useState<BkashPublicInfo>({
    receiveNumber: '01738138857',
    accountType: 'personal',
    instructionNote:
      'উপরের বিকাশ নম্বরে নির্ধারিত টাকা Send Money করে Transaction ID (TrxID) নিচে সাবমিট করুন। আপনার Device ID স্বয়ংক্রিয়ভাবে সংযুক্ত হয়েছে।',
    currency: 'BDT',
    minAmount: 10,
    maxAmount: 500000,
    isDatabaseReady: true,
  });

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState<string>('');
  const [description, setDescription] = useState('Digital Network Service Fee');
  const [bkashTrxId, setBkashTrxId] = useState('');

  const [copiedNumber, setCopiedNumber] = useState(false);
  const [copiedDevice, setCopiedDevice] = useState(false);

  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Fetch public bKash receiver settings
  useEffect(() => {
    let active = true;
    fetch('/api/payment/bkash-info', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && data.receiveNumber) {
          setBkashInfo({
            receiveNumber: String(data.receiveNumber),
            accountType: data.accountType || 'personal',
            instructionNote: String(data.instructionNote || ''),
            updatedAt: data.updatedAt,
            isDatabaseReady: typeof data.isDatabaseReady === 'boolean' ? data.isDatabaseReady : true,
            currency: 'BDT',
            minAmount: typeof data.minAmount === 'number' ? data.minAmount : 10,
            maxAmount: typeof data.maxAmount === 'number' ? data.maxAmount : 500000,
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Load authoritative course when courseId query param is present
  useEffect(() => {
    if (!courseIdParam) {
      setCourse(null);
      setCourseLoading(false);
      setCourseError('');
      return;
    }

    let cancelled = false;
    setCourseLoading(true);
    setCourseError('');

    fetch(`/api/courses/${encodeURIComponent(courseIdParam)}`, {
      headers: { Accept: 'application/json' },
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok || !data.course) {
          setCourse(null);
          setCourseError(
            data.error || 'অনুরোধকৃত কোর্সটি বর্তমানে ক্রয়ের জন্য উপলব্ধ নয়।'
          );
        } else {
          setCourse(data.course);
          const loadedState = getCourseDiscountState(data.course);
          const initialFee =
            loadedState.isActive && loadedState.discountPrice !== null
              ? loadedState.discountPrice
              : loadedState.regularPrice;
          setAmount(String(initialFee));
          setDescription(`Course Purchase: ${data.course.title}`);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCourse(null);
          setCourseError('কোর্সের তথ্য যাচাই করতে নেটওয়ার্ক সমস্যা হয়েছে।');
        }
      })
      .finally(() => {
        if (!cancelled) setCourseLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [courseIdParam]);

  const offerStartMs = parseOfferTimestampMs(course?.offerStartAt);
  const offerEndMs = parseOfferTimestampMs(course?.offerEndAt);
  useEffect(() => {
    const initialNow = Date.now();
    setNowMs(initialNow);
    if (!isCourseMode || !course?.discountEnabled || offerEndMs === null) {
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
    return () => window.clearInterval(timerId);
  }, [isCourseMode, course?.id, course?.discountEnabled, offerStartMs, offerEndMs]);

  // Pre-fill amount and description for generic service billing mode
  useEffect(() => {
    if (isCourseMode) return;
    if (query.amount) {
      setAmount(query.amount);
    }
    if (query.description) {
      setDescription(query.description);
    }
  }, [isCourseMode, query.amount, query.description]);

  const courseDiscountState =
    isCourseMode && course ? getCourseDiscountState(course, nowMs) : null;
  const authoritativeCourseFee = courseDiscountState
    ? courseDiscountState.isActive && courseDiscountState.discountPrice !== null
      ? courseDiscountState.discountPrice
      : courseDiscountState.regularPrice
    : 0;

  const quickAmounts = ['500', '1000', '2000', '5000', '10000'];

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText(bkashInfo.receiveNumber);
      setCopiedNumber(true);
      setTimeout(() => setCopiedNumber(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleCopyDeviceId = async () => {
    try {
      await navigator.clipboard.writeText(deviceId);
      setCopiedDevice(true);
      setTimeout(() => setCopiedDevice(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');

    if (!isDatabaseReady || !bkashInfo.isDatabaseReady) {
      setServerError('প্রোডাকশন ডাটাবেজ (Firebase Firestore) কনফিগার করা হয়নি।');
      return;
    }

    if (isCourseMode && !course) {
      setServerError('কোর্সটি ক্রয়ের জন্য বৈধ নয়। অনুগ্রহ করে হোম পেজ থেকে প্রকাশিত কোর্স নির্বাচন করুন।');
      return;
    }

    const effectiveAmount = isCourseMode && course ? String(authoritativeCourseFee) : amount;
    const effectiveDesc =
      isCourseMode && course ? `Course Purchase: ${course.title}` : description;

    const val = validateClientCheckout({
      fullName,
      email,
      phone,
      amount: effectiveAmount,
      description: effectiveDesc,
      bkashTrxId,
      deviceId,
      requireManualBkashFields: true,
      minAmount: bkashInfo.minAmount,
      maxAmount: bkashInfo.maxAmount,
    });

    if (!val.isValid) {
      setErrors(val.errors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const requestPayload =
        isCourseMode && course
          ? {
              fullName: fullName.trim(),
              email: email.trim(),
              phone: phone.trim(),
              courseId: course.id,
              bkashTrxId: bkashTrxId.trim().toUpperCase(),
              deviceId: deviceId.trim().toUpperCase(),
            }
          : {
              fullName: fullName.trim(),
              email: email.trim(),
              phone: phone.trim(),
              amount,
              description,
              bkashTrxId: bkashTrxId.trim().toUpperCase(),
              deviceId: deviceId.trim().toUpperCase(),
            };

      const response = await fetch('/api/payment/manual-bkash/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(requestPayload),
      });

      const rawText = await response.text();
      let data: {
        success?: boolean;
        tranId?: string;
        errors?: FormErrors;
        error?: string;
      } = {};

      try {
        data = JSON.parse(rawText);
      } catch {
        setServerError(
          `সার্ভার থেকে অপ্রত্যাশিত প্রতিক্রিয়া পাওয়া গেছে (HTTP ${response.status})। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।`
        );
        setIsSubmitting(false);
        return;
      }

      if (!response.ok || !data.success || !data.tranId) {
        if (data.errors) {
          setErrors(data.errors);
        }
        setServerError(data.error || 'পেমেন্ট তথ্য জমা দিতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
        setIsSubmitting(false);
        return;
      }

      saveRecentManualTranId(data.tranId);
      setIsSubmitting(false);
      navigate(`/payment/status/${encodeURIComponent(data.tranId)}`);
    } catch {
      setServerError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে। আপনার ইন্টারনেট সংযোগ পরীক্ষা করে পুনরায় চেষ্টা করুন।');
      setIsSubmitting(false);
    }
  };

  if (isCourseMode && courseLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-sm text-slate-600">কোর্স ও নির্ধারিত ফি যাচাই করা হচ্ছে...</p>
      </div>
    );
  }

  if (isCourseMode && (courseError || !course)) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 space-y-4 shadow-xs">
          <AlertCircle className="w-12 h-12 text-rose-600 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">কোর্স চেকআউট শুরু করা যায়নি</h1>
          <p className="text-sm text-slate-600">
            {courseError || 'নির্বাচিত কোর্সটি অপ্রকাশিত, আর্কাইভড অথবা খুঁজে পাওয়া যায়নি।'}
          </p>
          <div className="pt-2 flex flex-col sm:flex-row gap-2.5 justify-center">
            <Link
              to="/"
              className="inline-flex items-center justify-center space-x-1.5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>প্রকাশিত কোর্সগুলো দেখুন</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const currentNumericAmount =
    isCourseMode && course
      ? authoritativeCourseFee
      : parseFloat(amount.replace(/,/g, '')) || 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      {/* Header section */}
      <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10 space-y-2">
        <div className="flex items-center justify-center gap-2 text-xs font-semibold text-emerald-700">
          <ShieldCheck className="w-4 h-4" />
          <span>bKash ভেরিফাইড পেমেন্ট ও ডিভাইস সিকিউরিটি</span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
          {isCourseMode && course ? `${course.title} — পেমেন্ট ও ভেরিফিকেশন` : 'নিরাপদ বিকাশ পেমেন্ট চেকআউট'}
        </h1>
        <p className="text-sm sm:text-base text-slate-600">
          {isCourseMode && course
            ? 'বিকাশে পেমেন্ট করে আপনার নাম, ইমেইল, বিকাশ নম্বর ও TrxID সাবমিট করুন'
            : 'ডিজিটাল সার্ভিস বিল বা কাস্টম পেমেন্ট সম্পন্ন করতে নিচের তথ্য পূরণ করুন'}
        </p>
      </div>

      {serverError && (
        <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start space-x-3 text-rose-800 text-sm">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <strong className="font-semibold block">সাবমিট করতে ব্যর্থ হয়েছে:</strong>
            <span>{serverError}</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: bKash Payment & Customer Form */}
        <div className="lg:col-span-7 bg-[#F2FFF9] rounded-2xl border-2 border-[#4BE2A5] p-6 sm:p-8 shadow-sm space-y-5">
          {/* bKash Number & Auto Device ID */}
          <div className="space-y-3 pb-4 border-b border-[#B7F2D6]">
            <div>
              <label className="block text-xs font-bold text-[#042F2E] mb-1">
                bKash {getAccountTypeLabel(bkashInfo.accountType)} Number (BD):
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={bkashInfo.receiveNumber}
                  aria-label="bKash Receive Number"
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white border border-[#6FE3B2] text-sm sm:text-base font-mono font-bold text-slate-900"
                />
                <button
                  type="button"
                  onClick={handleCopyNumber}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#007B55] hover:bg-[#006244] text-white text-xs font-extrabold uppercase tracking-wide shrink-0 cursor-pointer"
                >
                  {copiedNumber ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedNumber ? 'COPIED' : 'COPY NUMBER'}</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#042F2E] mb-1">
                Device ID (স্বয়ংক্রিয়ভাবে সংরক্ষিত):
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={deviceId}
                  aria-label="Device ID"
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white border border-[#6FE3B2] text-sm font-mono font-bold text-slate-900"
                />
                <button
                  type="button"
                  onClick={handleCopyDeviceId}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#101828] hover:bg-slate-800 text-white text-xs font-extrabold uppercase tracking-wide shrink-0 cursor-pointer"
                >
                  {copiedDevice ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedDevice ? 'COPIED' : 'COPY ID'}</span>
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed pt-1">
              {bkashInfo.instructionNote}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {/* Customer Name */}
            <div>
              <label htmlFor="fullName" className="block text-sm font-semibold text-slate-800 mb-1.5 flex items-center justify-between">
                <span className="flex items-center space-x-1.5">
                  <User className="w-4 h-4 text-slate-500" />
                  <span>আপনার নাম (Full Name)</span>
                </span>
                <span className="text-xs text-rose-500 font-normal">*আবশ্যক</span>
              </label>
              <input
                id="fullName"
                type="text"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (errors.fullName) setErrors({ ...errors, fullName: undefined });
                }}
                placeholder="উদাহরণ: মোঃ হায়দার আলী"
                className={`w-full px-4 py-3 rounded-xl bg-white border text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-all ${
                  errors.fullName ? 'border-rose-400 focus:ring-rose-200' : 'border-[#7AE6B8] focus:ring-emerald-200'
                }`}
                disabled={isSubmitting}
              />
              {errors.fullName && (
                <p className="text-xs text-rose-600 mt-1 flex items-center space-x-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.fullName}</span>
                </p>
              )}
            </div>

            {/* Email Address */}
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-slate-800 mb-1.5 flex items-center justify-between">
                <span className="flex items-center space-x-1.5">
                  <Mail className="w-4 h-4 text-slate-500" />
                  <span>ইমেইল ঠিকানা (Email Address)</span>
                </span>
                <span className="text-xs text-rose-500 font-normal">*আবশ্যক</span>
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors({ ...errors, email: undefined });
                }}
                placeholder="name@example.com"
                className={`w-full px-4 py-3 rounded-xl bg-white border text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-all ${
                  errors.email ? 'border-rose-400 focus:ring-rose-200' : 'border-[#7AE6B8] focus:ring-emerald-200'
                }`}
                disabled={isSubmitting}
              />
              {errors.email && (
                <p className="text-xs text-rose-600 mt-1 flex items-center space-x-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.email}</span>
                </p>
              )}
            </div>

            {/* Sender bKash Phone Number */}
            <div>
              <label htmlFor="phone" className="block text-sm font-semibold text-slate-800 mb-1.5 flex items-center justify-between">
                <span className="flex items-center space-x-1.5">
                  <Phone className="w-4 h-4 text-slate-500" />
                  <span>বিকাশ / মোবাইল নম্বর (Sender bKash Number)</span>
                </span>
                <span className="text-xs text-rose-500 font-normal">*আবশ্যক</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-semibold text-sm">
                  +88
                </div>
                <input
                  id="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (errors.phone) setErrors({ ...errors, phone: undefined });
                  }}
                  placeholder="01712345678"
                  className={`w-full pl-12 pr-4 py-3 rounded-xl bg-white border text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-all ${
                    errors.phone ? 'border-rose-400 focus:ring-rose-200' : 'border-[#7AE6B8] focus:ring-emerald-200'
                  }`}
                  disabled={isSubmitting}
                />
              </div>
              {errors.phone && (
                <p className="text-xs text-rose-600 mt-1 flex items-center space-x-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.phone}</span>
                </p>
              )}
            </div>

            {/* bKash Transaction ID */}
            <div>
              <label htmlFor="bkashTrxId" className="block text-sm font-semibold text-slate-800 mb-1.5 flex items-center justify-between">
                <span className="flex items-center space-x-1.5">
                  <Hash className="w-4 h-4 text-slate-500" />
                  <span>bKash Transaction ID (TrxID)</span>
                </span>
                <span className="text-xs text-rose-500 font-normal">*আবশ্যক</span>
              </label>
              <input
                id="bkashTrxId"
                type="text"
                value={bkashTrxId}
                onChange={(e) => {
                  setBkashTrxId(e.target.value.toUpperCase());
                  if (errors.bkashTrxId) setErrors({ ...errors, bkashTrxId: undefined });
                }}
                placeholder="Enter Transaction ID (e.g., 9GB74KL91A)"
                className={`w-full px-4 py-3 rounded-xl bg-white border font-mono text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-all ${
                  errors.bkashTrxId ? 'border-rose-400 focus:ring-rose-200' : 'border-[#7AE6B8] focus:ring-emerald-200'
                }`}
                disabled={isSubmitting}
              />
              {errors.bkashTrxId && (
                <p className="text-xs text-rose-600 mt-1 flex items-center space-x-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.bkashTrxId}</span>
                </p>
              )}
            </div>

            {/* Locked Server-Verified Price Display OR editable Amount for service bill */}
            {isCourseMode && course ? (
              <div className="p-4 rounded-xl bg-white/90 border border-[#8CEAC0] space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
                  <span className="flex items-center space-x-1.5">
                    <BookOpen className="w-4 h-4 text-emerald-600" />
                    <span>নির্বাচিত কোর্স ফি (সার্ভার-নির্ধারিত মূল্য)</span>
                  </span>
                  <span className="font-mono">BDT</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 font-display">{course.title}</span>
                  <div className="text-right">
                    {courseDiscountState?.isActive && courseDiscountState.discountPrice !== null && (
                      <span className="block text-xs line-through text-slate-400 tabular-nums">
                        {formatBDT(courseDiscountState.regularPrice)}
                      </span>
                    )}
                    <span className="text-2xl font-extrabold text-emerald-700 tabular-nums font-display">
                      {formatBDT(authoritativeCourseFee)}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="amount" className="block text-sm font-semibold text-slate-800 mb-1.5 flex items-center justify-between">
                    <span className="flex items-center space-x-1.5">
                      <CreditCard className="w-4 h-4 text-slate-500" />
                      <span>পেমেন্টের পরিমাণ (Amount in BDT)</span>
                    </span>
                    <span className="text-xs text-rose-500 font-normal">*আবশ্যক</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-700 font-bold text-base">
                      ৳
                    </div>
                    <input
                      id="amount"
                      type="number"
                      step="any"
                      min="10"
                      max="500000"
                      value={amount}
                      onChange={(e) => {
                        setAmount(e.target.value);
                        if (errors.amount) setErrors({ ...errors, amount: undefined });
                      }}
                      placeholder="0.00"
                      className={`w-full pl-9 pr-14 py-3 rounded-xl bg-white border text-base font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-all tabular-nums ${
                        errors.amount ? 'border-rose-400 focus:ring-rose-200' : 'border-[#7AE6B8] focus:ring-emerald-200'
                      }`}
                      disabled={isSubmitting}
                    />
                    <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none text-slate-400 font-semibold text-xs">
                      BDT
                    </div>
                  </div>
                  {errors.amount && (
                    <p className="text-xs text-rose-600 mt-1 flex items-center space-x-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errors.amount}</span>
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2 mt-2.5">
                    {quickAmounts.map((q) => (
                      <button
                        type="button"
                        key={q}
                        onClick={() => {
                          setAmount(q);
                          if (errors.amount) setErrors({ ...errors, amount: undefined });
                        }}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer tabular-nums ${
                          amount === q
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        ৳ {q}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="description" className="block text-sm font-semibold text-slate-800 mb-1.5 flex items-center space-x-1.5">
                    <FileText className="w-4 h-4 text-slate-500" />
                    <span>পেমেন্টের বিবরণ (Description - ঐচ্ছিক)</span>
                  </label>
                  <textarea
                    id="description"
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="যেমন: ইন্টারনেট বিল / ডিজিটাল সার্ভিস পেমেন্ট"
                    className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#7AE6B8] text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-200 transition-all"
                    disabled={isSubmitting}
                    maxLength={250}
                  />
                </div>
              </>
            )}

            {/* Auto-Confirmed Device ID Bar */}
            <div className="px-4 py-3 rounded-xl bg-[#DBFCEB] border border-[#96ECC2] flex items-center justify-between gap-2 text-xs font-mono text-[#064E3B]">
              <span className="flex items-center gap-2 font-semibold">
                <Smartphone className="w-4 h-4 text-[#007B55] shrink-0" />
                <span>Confirm Device ID: {deviceId}</span>
              </span>
              <span className="text-[10px] font-sans font-bold uppercase text-[#007B55]">Auto-Locked</span>
            </div>

            {/* Submit Button */}
            <div className="pt-1">
              <button
                type="submit"
                disabled={isSubmitting || !isDatabaseReady}
                className="w-full bg-[#007B55] hover:bg-[#006244] disabled:bg-slate-400 text-white font-extrabold text-sm sm:text-base py-3.5 px-6 rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center space-x-2 cursor-pointer disabled:cursor-not-allowed uppercase tracking-wide"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>সাবমিট হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <span>SUBMIT FOR ADMIN VERIFICATION</span>
                    <ArrowRight className="w-5 h-5" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Order Summary */}
        <div className="lg:col-span-5 space-y-6">
          {isCourseMode && course && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <CourseThumbnail
                imageUrl={course.imageUrl}
                title={course.title}
                slug={course.slug}
                category={course.category}
              />
              <div className="p-4 flex items-center justify-between text-xs">
                <span className="text-slate-500">{course.category}</span>
                <Link
                  to={`/courses/${encodeURIComponent(course.slug)}`}
                  className="text-emerald-700 font-semibold hover:underline"
                >
                  বিস্তারিত দেখুন →
                </Link>
              </div>
            </div>
          )}

          <div className="bg-slate-900 text-white rounded-2xl p-6 sm:p-7 shadow-lg space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <span className="text-xs uppercase tracking-wider text-emerald-400 font-bold block">
                  অর্ডার বিবরণী
                </span>
                <h3 className="text-lg font-bold">পেমেন্ট সামারি</h3>
              </div>
              <Sparkles className="w-5 h-5 text-emerald-400" />
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between text-slate-300 gap-3">
                <span>প্রতিষ্ঠান:</span>
                <span className="font-semibold text-white text-right">Haidar Bhai 1 Digital Network</span>
              </div>
              <div className="flex justify-between text-slate-300 gap-3">
                <span>{isCourseMode ? 'কোর্সের নাম:' : 'সেবার নাম:'}</span>
                <span className="text-slate-200 text-right font-semibold">
                  {isCourseMode && course ? course.title : description || 'ডিজিটাল নেটওয়ার্ক বিলিং'}
                </span>
              </div>
              <div className="flex justify-between text-slate-300 gap-3">
                <span>পেমেন্ট মাধ্যম:</span>
                <span className="text-emerald-400 font-semibold text-right">bKash (Manual Verification)</span>
              </div>
              <div className="flex justify-between text-slate-300 gap-3">
                <span>ডিভাইস আইডি:</span>
                <span className="font-mono text-emerald-300 font-bold text-right">{deviceId}</span>
              </div>

              <div className="border-t border-slate-800 pt-4 mt-2">
                <div className="flex justify-between items-baseline">
                  <span className="text-base font-semibold text-slate-200">মোট প্রদেয়:</span>
                  <div className="text-right">
                    <span className="text-2xl sm:text-3xl font-extrabold text-emerald-400 tabular-nums font-display">
                      {formatBDT(currentNumericAmount)}
                    </span>
                    <span className="block text-[11px] text-slate-400">কোনো অতিরিক্ত হিডেন চার্জ নেই</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-slate-800/80 rounded-xl p-4 space-y-2 border border-slate-700/60 text-xs text-slate-300">
              <div className="flex items-center space-x-2 text-emerald-400 font-semibold">
                <Lock className="w-4 h-4" />
                <span>অ্যাকাউন্ট ও ডিভাইস সুরক্ষা</span>
              </div>
              <p className="leading-relaxed">
                পেমেন্ট সাবমিট করার পর আমাদের অ্যাডমিন প্যানেল থেকে TrxID যাচাই করে অনুমোদন করা হবে। অনুমোদনের পর আপনার বর্তমান Device ID ({deviceId})-এর সাথে অ্যাকাউন্ট লক থাকবে, যাতে একই অ্যাকাউন্ট দুইটি ডিভাইসে ব্যবহার করা না যায়।
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

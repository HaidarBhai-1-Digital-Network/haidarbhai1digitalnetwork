/**
 * Green Manual bKash Payment & Auto Device Verification Popup Modal
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Loader2,
  AlertCircle,
  X,
  User,
  Mail,
  Phone,
  Hash,
  ShieldCheck,
} from 'lucide-react';
import { useNavigate } from '../router.js';
import { BkashAccountType, BkashPublicInfo, Course } from '../types/index.js';
import { formatBDT } from '../utils/formatters.js';
import { getCourseDiscountState } from '../utils/courseDiscount.js';
import { getOrCreateBrowserDeviceId, saveRecentManualTranId } from '../utils/deviceId.js';
import { FormErrors, validateClientCheckout } from '../utils/validation.js';

export interface BkashPaymentModalProps {
  course: Course;
  isOpen: boolean;
  onClose: () => void;
}

function getAccountTypeLabel(type: BkashAccountType): string {
  if (type === 'merchant') return 'Merchant Payment';
  if (type === 'agent') return 'Agent Cash Out';
  return 'Send Money';
}

export const BkashPaymentModal: React.FC<BkashPaymentModalProps> = ({
  course,
  isOpen,
  onClose,
}) => {
  const navigate = useNavigate();

  const [deviceId, setDeviceId] = useState<string>(() => getOrCreateBrowserDeviceId());
  const [bkashInfo, setBkashInfo] = useState<BkashPublicInfo>({
    receiveNumber: '01738138857',
    accountType: 'personal',
    instructionNote:
      'উপরের বিকাশ নম্বরে নির্ধারিত কোর্স ফি Send Money করে Transaction ID (TrxID) নিচে সাবমিট করুন। আপনার Device ID স্বয়ংক্রিয়ভাবে সংযুক্ত হয়েছে।',
    currency: 'BDT',
    minAmount: 10,
    maxAmount: 500000,
    isDatabaseReady: true,
  });

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [bkashTrxId, setBkashTrxId] = useState('');

  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [copiedNumber, setCopiedNumber] = useState(false);
  const [copiedDevice, setCopiedDevice] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDeviceId(getOrCreateBrowserDeviceId());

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

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      active = false;
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose, submitting]);

  if (!isOpen) return null;

  const discountState = getCourseDiscountState(course);
  const authoritativeFee =
    discountState.isActive && discountState.discountPrice !== null
      ? discountState.discountPrice
      : discountState.regularPrice;

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText(bkashInfo.receiveNumber);
      setCopiedNumber(true);
      setTimeout(() => setCopiedNumber(false), 1800);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleCopyDeviceId = async () => {
    try {
      await navigator.clipboard.writeText(deviceId);
      setCopiedDevice(true);
      setTimeout(() => setCopiedDevice(false), 1800);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');

    const val = validateClientCheckout({
      fullName,
      email,
      phone,
      amount: String(authoritativeFee),
      description: `Course Purchase: ${course.title}`,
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
    setSubmitting(true);

    try {
      const response = await fetch('/api/payment/manual-bkash/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          courseId: course.id,
          bkashTrxId: bkashTrxId.trim().toUpperCase(),
          deviceId: deviceId.trim().toUpperCase(),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success || !data.tranId) {
        if (data.errors) {
          setErrors(data.errors);
        }
        setServerError(
          data.error || 'পেমেন্ট তথ্য জমা দিতে সমস্যা হয়েছে। অনুগ্রহ করে তথ্য যাচাই করে আবার চেষ্টা করুন।'
        );
        setSubmitting(false);
        return;
      }

      saveRecentManualTranId(data.tranId);
      setSubmitting(false);
      onClose();
      navigate(`/payment/status/${encodeURIComponent(data.tranId)}`);
    } catch {
      setServerError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে। আপনার ইন্টারনেট পরীক্ষা করে পুনরায় চেষ্টা করুন।');
      setSubmitting(false);
    }
  };

  const accountTypeLabel = getAccountTypeLabel(bkashInfo.accountType);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bkashModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg bg-[#F0FFF8] border-2 border-[#4BE2A5] rounded-2xl shadow-2xl p-5 sm:p-6 my-auto relative text-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="bkashModalTitle"
              className="text-base sm:text-lg font-extrabold tracking-tight text-[#042F2E] uppercase leading-snug"
            >
              PAYMENT & DEVICE VERIFICATION
            </h2>
            <p className="text-[11px] font-semibold text-emerald-800 mt-0.5 line-clamp-1">
              কোর্স: {course.title}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded-lg bg-[#B8F7D8] text-[#065F46] text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wide max-w-[140px] truncate">
              {course.category || 'COURSE'}
            </span>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              aria-label="বন্ধ করুন"
              className="p-1.5 rounded-lg bg-white/80 hover:bg-white border border-emerald-200 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <hr className="border-[#B7F2D6] my-3.5" />

        {/* bKash Receive Number + Copy */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-[#042F2E] mb-1">
              bKash {accountTypeLabel} Number (BD):
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={bkashInfo.receiveNumber}
                aria-label="bKash Receive Number"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white border border-[#6FE3B2] text-sm sm:text-base font-mono font-bold text-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopyNumber}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#007B55] hover:bg-[#006244] text-white text-xs font-extrabold uppercase tracking-wide transition-colors shrink-0 cursor-pointer"
              >
                {copiedNumber ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedNumber ? 'COPIED' : 'COPY NUMBER'}</span>
              </button>
            </div>
          </div>

          {/* Auto-generated Device ID + Copy */}
          <div>
            <label className="block text-xs font-bold text-[#042F2E] mb-1">
              Device ID (স্বয়ংক্রিয়ভাবে সংরক্ষিত):
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={deviceId}
                aria-label="Auto Generated Device ID"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white border border-[#6FE3B2] text-sm font-mono font-bold text-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopyDeviceId}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#101828] hover:bg-slate-800 text-white text-xs font-extrabold uppercase tracking-wide transition-colors shrink-0 cursor-pointer"
              >
                {copiedDevice ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedDevice ? 'COPIED' : 'COPY ID'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Instructions & Authoritative Price */}
        <div className="mt-4 pt-3.5 border-t border-[#B7F2D6] space-y-1">
          <h3 className="text-xs sm:text-sm font-extrabold text-[#042F2E]">
            Submit Payment Request (ম্যানুয়াল অ্যাডমিন রিভিউ):
          </h3>
          <p className="text-xs text-slate-700 leading-relaxed">
            নির্ধারিত ফি:{' '}
            <strong className="text-[#007B55] font-extrabold">{formatBDT(authoritativeFee)}</strong>{' '}
            (সার্ভার-নির্ধারিত)। {bkashInfo.instructionNote}
          </p>
        </div>

        {serverError && (
          <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{serverError}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-3.5 space-y-2.5" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Name */}
            <div>
              <label htmlFor="modalFullName" className="sr-only">
                আপনার নাম
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="modalFullName"
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (errors.fullName) setErrors({ ...errors, fullName: undefined });
                  }}
                  placeholder="আপনার নাম (Full Name)"
                  disabled={submitting}
                  className={`w-full pl-8 pr-3 py-2.5 rounded-xl bg-white border text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 ${
                    errors.fullName
                      ? 'border-rose-400 focus:ring-rose-200'
                      : 'border-[#7AE6B8] focus:ring-emerald-300'
                  }`}
                />
              </div>
              {errors.fullName && (
                <p className="text-[11px] text-rose-600 mt-0.5">{errors.fullName}</p>
              )}
            </div>

            {/* Email */}
            <div>
              <label htmlFor="modalEmail" className="sr-only">
                ইমেইল আইডি
              </label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="modalEmail"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors({ ...errors, email: undefined });
                  }}
                  placeholder="ইমেইল আইডি (Email ID)"
                  disabled={submitting}
                  className={`w-full pl-8 pr-3 py-2.5 rounded-xl bg-white border text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 ${
                    errors.email
                      ? 'border-rose-400 focus:ring-rose-200'
                      : 'border-[#7AE6B8] focus:ring-emerald-300'
                  }`}
                />
              </div>
              {errors.email && (
                <p className="text-[11px] text-rose-600 mt-0.5">{errors.email}</p>
              )}
            </div>
          </div>

          {/* Sender bKash Phone */}
          <div>
            <label htmlFor="modalPhone" className="sr-only">
              বিকাশ / মোবাইল নম্বর
            </label>
            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="modalPhone"
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (errors.phone) setErrors({ ...errors, phone: undefined });
                }}
                placeholder="যে নম্বর থেকে টাকা পাঠিয়েছেন (e.g., 017XXXXXXXX)"
                disabled={submitting}
                className={`w-full pl-8 pr-3 py-2.5 rounded-xl bg-white border text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 ${
                  errors.phone
                    ? 'border-rose-400 focus:ring-rose-200'
                    : 'border-[#7AE6B8] focus:ring-emerald-300'
                }`}
              />
            </div>
            {errors.phone && (
              <p className="text-[11px] text-rose-600 mt-0.5">{errors.phone}</p>
            )}
          </div>

          {/* Transaction ID */}
          <div>
            <label htmlFor="modalTrxId" className="sr-only">
              bKash Transaction ID
            </label>
            <div className="relative">
              <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="modalTrxId"
                type="text"
                value={bkashTrxId}
                onChange={(e) => {
                  setBkashTrxId(e.target.value.toUpperCase());
                  if (errors.bkashTrxId) setErrors({ ...errors, bkashTrxId: undefined });
                }}
                placeholder="Enter Transaction ID (e.g., 9GB74KL91A)"
                disabled={submitting}
                className={`w-full pl-8 pr-3 py-2.5 rounded-xl bg-white border text-xs sm:text-sm font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 ${
                  errors.bkashTrxId
                    ? 'border-rose-400 focus:ring-rose-200'
                    : 'border-[#7AE6B8] focus:ring-emerald-300'
                }`}
              />
            </div>
            {errors.bkashTrxId && (
              <p className="text-[11px] text-rose-600 mt-0.5">{errors.bkashTrxId}</p>
            )}
          </div>

          {/* Auto-Confirmed Device ID Bar */}
          <div className="px-3.5 py-2.5 rounded-xl bg-[#DBFCEB] border border-[#96ECC2] flex items-center justify-between gap-2 text-xs font-mono text-[#064E3B]">
            <span className="flex items-center gap-1.5 font-semibold truncate">
              <ShieldCheck className="w-4 h-4 text-[#007B55] shrink-0" />
              <span>Confirm Device ID: {deviceId}</span>
            </span>
            <span className="text-[10px] font-sans font-bold uppercase text-[#007B55] shrink-0">
              Auto-Locked
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 px-5 rounded-xl bg-[#007B55] hover:bg-[#006244] disabled:bg-slate-400 text-white font-extrabold text-xs sm:text-sm uppercase tracking-wider shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>সাবমিট হচ্ছে...</span>
              </>
            ) : (
              <span>SUBMIT FOR ADMIN VERIFICATION</span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

/**
 * Admin Course Purchase & Enrollment Detail Page (/admin/purchases/:purchaseId)
 * Haidar Bhai 1 Digital Network
 *
 * Security Rules:
 * - Admin can update ONLY `enrollmentStatus` via protected server API.
 * - Payment status is strictly read-only from verified gateway callbacks/trxcheck.
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  User,
  Clock,
  BookOpen,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Save,
  ExternalLink,
  Smartphone,
  RotateCcw,
} from 'lucide-react';
import { Link, useNavigate } from '../router.js';
import {
  formatBDT,
  formatDate,
  getStatusMeta,
  getEnrollmentStatusMeta,
} from '../utils/formatters.js';
import {
  AdminPurchaseDeviceLockInfo,
  CoursePurchase,
  EnrollmentStatus,
} from '../types/index.js';
import { AdminSubNav } from '../components/AdminSubNav.js';
import { getAdminToken, clearAdminToken } from '../utils/adminSession.js';

type PurchaseWithDeviceLock = CoursePurchase & {
  deviceLock?: AdminPurchaseDeviceLockInfo;
};

export const AdminPurchaseDetailPage: React.FC<{ purchaseId: string }> = ({ purchaseId }) => {
  const navigate = useNavigate();

  const [purchase, setPurchase] = useState<PurchaseWithDeviceLock | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [enrollmentStatus, setEnrollmentStatus] = useState<EnrollmentStatus>('not_enrolled');
  const [adminNote, setAdminNote] = useState('');
  const [savingEnrollment, setSavingEnrollment] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [saveError, setSaveError] = useState('');
  const [resettingDevice, setResettingDevice] = useState(false);
  const [deviceNotice, setDeviceNotice] = useState('');
  const [deviceError, setDeviceError] = useState('');

  const getAuthToken = () => getAdminToken();

  const fetchDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    const token = getAuthToken();

    try {
      const res = await fetch(`/api/admin/purchases/${encodeURIComponent(purchaseId)}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });

      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'ক্রয় রেকর্ড খুঁজে পাওয়া যায়নি।');
        setPurchase(null);
      } else {
        setPurchase(data);
        setEnrollmentStatus(data.enrollmentStatus || 'not_enrolled');
      }
    } catch {
      setError('তথ্য লোড করতে সমস্যা হয়েছে।');
    } finally {
      setLoading(false);
    }
  }, [purchaseId, navigate]);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }
    fetchDetail();
  }, [fetchDetail, navigate]);

  const handleEnrollmentUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEnrollment(true);
    setSaveMessage('');
    setSaveError('');
    const token = getAuthToken();

    try {
      const res = await fetch(
        `/api/admin/purchases/${encodeURIComponent(purchaseId)}/enrollment`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            enrollmentStatus,
            note: adminNote.trim() || undefined,
          }),
        }
      );

      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setSaveError(data.error || 'এনরোলমেন্ট স্ট্যাটাস আপডেট করা যায়নি।');
      } else {
        setPurchase((prev) => ({
          ...data.purchase,
          deviceLock: prev?.deviceLock,
        }));
        setEnrollmentStatus(data.purchase.enrollmentStatus);
        setAdminNote('');
        setSaveMessage('এনরোলমেন্ট স্ট্যাটাস সফলভাবে আপডেট হয়েছে।');
      }
    } catch {
      setSaveError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      setSavingEnrollment(false);
    }
  };

  const handleResetDeviceLock = async () => {
    setResettingDevice(true);
    setDeviceNotice('');
    setDeviceError('');
    const token = getAuthToken();

    try {
      const res = await fetch(
        `/api/admin/purchases/${encodeURIComponent(purchaseId)}/reset-device`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({}),
        }
      );

      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setDeviceError(data.error || 'ডিভাইস লক রিসেট করা যায়নি।');
      } else {
        setPurchase({
          ...data.purchase,
          deviceLock: data.deviceLock,
        });
        setDeviceNotice('ডিভাইস লক সফলভাবে রিসেট করা হয়েছে। শিক্ষার্থী এখন নতুন ডিভাইস থেকে লগইন করতে পারবেন।');
      }
    } catch {
      setDeviceError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      setResettingDevice(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-sm text-slate-600">ক্রয় বিস্তারিত লোড হচ্ছে...</p>
      </div>
    );
  }

  if (error || !purchase) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-xl font-bold text-slate-900">{error || 'রেকর্ড পাওয়া যায়নি'}</h2>
        <Link
          to="/admin/purchases"
          className="inline-flex items-center space-x-1.5 px-4 py-2 bg-slate-900 text-white rounded-xl text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>ক্রয় তালিকায় ফিরে যান</span>
        </Link>
      </div>
    );
  }

  const payMeta = getStatusMeta(purchase.paymentStatus);
  const enrollMeta = getEnrollmentStatusMeta(purchase.enrollmentStatus);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <AdminSubNav
        title={`ক্রয় বিবরণ: ${purchase.purchaseId}`}
        subtitle={`কোর্স: ${purchase.courseTitleSnapshot} · ট্রানজেকশন: ${purchase.tranId}`}
        onRefresh={fetchDetail}
        rightActions={
          <Link
            to="/admin/purchases"
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>তালিকায় ফিরে যান</span>
          </Link>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Purchase & Customer Details */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <BookOpen className="w-5 h-5 text-emerald-600" />
                <h2 className="text-base font-bold text-slate-900 font-display">
                  {purchase.courseTitleSnapshot}
                </h2>
              </div>
              <span className="text-xl font-extrabold text-emerald-700 tabular-nums">
                {formatBDT(purchase.verifiedAmount)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <span className="text-slate-400">পারচেজ আইডি (Purchase ID):</span>
                <p className="font-mono font-bold text-slate-900">{purchase.purchaseId}</p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-400">ট্রানজেকশন আইডি:</span>
                <p className="font-mono font-bold text-slate-900">
                  <Link
                    to={`/admin/payments/${encodeURIComponent(purchase.tranId)}`}
                    className="text-emerald-700 hover:underline inline-flex items-center space-x-1"
                  >
                    <span>{purchase.tranId}</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-400">পেমেন্ট স্ট্যাটাস (Read-Only):</span>
                <div>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${payMeta.badgeBg} ${payMeta.badgeText} ${payMeta.badgeBorder}`}
                  >
                    {payMeta.label}
                  </span>
                </div>
              </div>
              <div className="space-y-1">
                <span className="text-slate-400">বর্তমান এনরোলমেন্ট স্ট্যাটাস:</span>
                <div>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${enrollMeta.badgeBg} ${enrollMeta.badgeText} ${enrollMeta.badgeBorder}`}
                  >
                    {enrollMeta.label}
                  </span>
                </div>
              </div>
              <div className="space-y-1">
                <span className="text-slate-400">bKash / ব্যাংক Trx ID:</span>
                <p className="font-mono text-slate-800">{purchase.bkashTrxId || purchase.bankTrxId || 'N/A'}</p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-400">কেনা ডিভাইস আইডি (Order Device ID):</span>
                <p className="font-mono text-slate-800">{purchase.deviceId || 'N/A'}</p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-400">গেটওয়ে ট্র্যাকিং / মেথড:</span>
                <p className="text-slate-800">
                  {purchase.paymentMethod || 'bKash Manual'} ({purchase.gatewayTrackId || 'N/A'})
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-400">তৈরির সময়:</span>
                <p className="text-slate-700">{formatDate(purchase.createdAt)}</p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-400">পেইড সময়:</span>
                <p className="text-emerald-700 font-semibold">{formatDate(purchase.paidAt)}</p>
              </div>
            </div>
          </div>

          {/* Customer Profile */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 flex items-center space-x-2">
              <User className="w-4 h-4 text-slate-500" />
              <span>শিক্ষার্থী / গ্রাহকের তথ্য</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <span className="text-slate-400">নাম:</span>
                <p className="font-semibold text-slate-900">{purchase.customerName}</p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-400">মোবাইল নম্বর:</span>
                <p className="font-semibold text-slate-900">{purchase.customerPhone}</p>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <span className="text-slate-400">ইমেইল:</span>
                <p className="font-mono text-slate-800">{purchase.customerEmail}</p>
              </div>
            </div>
          </div>

          {/* Single-Device Account Lock Control */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                <Smartphone className="w-4 h-4 text-emerald-600" />
                <span>একক ডিভাইস লক নিয়ন্ত্রণ (Device Lock)</span>
              </h2>
              {purchase.deviceLock?.boundDeviceId ? (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 font-mono">
                  লকড: {purchase.deviceLock.boundDeviceId}
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                  আনবাইন্ড / খোলা
                </span>
              )}
            </div>

            {deviceNotice && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-semibold">
                {deviceNotice}
              </div>
            )}
            {deviceError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-semibold">
                {deviceError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5">
                <span className="text-slate-400">বর্তমান লক করা Device ID:</span>
                <p className="font-mono font-bold text-slate-900">
                  {purchase.deviceLock?.boundDeviceId || 'কোনো ডিভাইসে লক নেই'}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5">
                <span className="text-slate-400">মোট রিসেট সংখ্যা:</span>
                <p className="font-semibold text-slate-800">
                  {purchase.deviceLock?.deviceResetCount ?? 0} বার
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-slate-500 max-w-md">
                শিক্ষার্থীর ডিভাইস পরিবর্তন বা ব্রাউজার ডেটা মুছে গেলে এখান থেকে ডিভাইস লক রিসেট করুন। রিসেট করলে পুরনো ডিভাইসের সেশন সাথে সাথে বাতিল হয়ে যাবে।
              </p>
              <button
                type="button"
                onClick={handleResetDeviceLock}
                disabled={resettingDevice || !purchase.deviceLock?.boundDeviceId}
                className="inline-flex items-center space-x-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {resettingDevice ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
                <span>ডিভাইস লক রিসেট করুন</span>
              </button>
            </div>
          </div>

          {/* Enrollment Status Management Form */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3 space-y-1">
              <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>এনরোলমেন্ট স্ট্যাটাস আপডেট</span>
              </h2>
              <p className="text-xs text-slate-500">
                সুরক্ষা নীতি: এখান থেকে শুধুমাত্র এনরোলমেন্ট স্ট্যাটাস পরিবর্তন করা যাবে। পেমেন্ট স্ট্যাটাস গেটওয়ে যাচাইকরণ ছাড়া পরিবর্তন করা যায় না।
              </p>
            </div>

            {purchase.paymentStatus !== 'paid' && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                এই অর্ডারটির পেমেন্ট এখনো ভেরিফাইড (Paid) হয়নি, তাই এনরোলমেন্ট <strong>Active</strong> করা যাবে না। পেমেন্ট যাচাই করতে{' '}
                <Link
                  to={`/admin/payments/${encodeURIComponent(purchase.tranId)}`}
                  className="underline font-semibold"
                >
                  পেমেন্ট বিস্তারিত পেজে যান
                </Link>
                ।
              </div>
            )}

            {saveMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-semibold">
                {saveMessage}
              </div>
            )}
            {saveError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-semibold">
                {saveError}
              </div>
            )}

            <form onSubmit={handleEnrollmentUpdate} className="space-y-4">
              <div>
                <label htmlFor="enrollmentStatusSelect" className="block text-xs font-bold text-slate-700 mb-1.5">
                  এনরোলমেন্ট স্ট্যাটাস নির্বাচন করুন
                </label>
                <select
                  id="enrollmentStatusSelect"
                  value={enrollmentStatus}
                  onChange={(e) => setEnrollmentStatus(e.target.value as EnrollmentStatus)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="not_enrolled">অ্যাক্সেস অপেক্ষমাণ (not_enrolled)</option>
                  <option value="active" disabled={purchase.paymentStatus !== 'paid'}>
                    সক্রিয় (active)
                  </option>
                  <option value="suspended">স্থগিত (suspended)</option>
                  <option value="completed">সম্পন্ন (completed)</option>
                </select>
              </div>

              <div>
                <label htmlFor="enrollmentAdminNote" className="block text-xs font-bold text-slate-700 mb-1.5">
                  অ্যাডমিন নোট (ঐচ্ছিক - অডিট লগে সংরক্ষিত হবে)
                </label>
                <input
                  id="enrollmentAdminNote"
                  type="text"
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  maxLength={300}
                  placeholder="যেমন: শিক্ষার্থীকে গ্রুপ অ্যাক্সেস দেওয়া হয়েছে"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={savingEnrollment}
                className="inline-flex items-center space-x-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-semibold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer"
              >
                {savingEnrollment ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>এনরোলমেন্ট আপডেট সংরক্ষণ করুন</span>
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Safe Immutable Event History */}
        <div className="lg:col-span-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                <Clock className="w-4 h-4 text-slate-500" />
                <span>ক্রয় ও এনরোলমেন্ট হিস্ট্রি (Event History)</span>
              </h2>
            </div>

            <div className="space-y-4 divide-y divide-slate-100">
              {purchase.events && purchase.events.length > 0 ? (
                purchase.events.map((ev, idx) => (
                  <div key={idx} className="pt-3 first:pt-0 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 font-mono">
                        {ev.type} · {ev.toStatus || 'update'}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {formatDate(ev.timestamp)}
                      </span>
                    </div>
                    <p className="text-slate-700">{ev.note || 'Updated'}</p>
                    <span className="text-[11px] text-slate-500 font-mono block">
                      উৎস: {ev.source}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400">কোনো হিস্ট্রি লগ নেই।</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

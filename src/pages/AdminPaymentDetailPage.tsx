/**
 * Admin Payment Detail Page (/admin/payments/:tranId)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  ShieldCheck,
  Calendar,
  CreditCard,
  User,
  Phone,
  Mail,
  FileText,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  BookOpen,
  ExternalLink,
  XCircle,
  Smartphone,
  Hash,
  Zap,
} from 'lucide-react';
import { useNavigate, Link } from '../router.js';
import { formatBDT, formatDate, getStatusMeta } from '../utils/formatters.js';
import { FullPaymentOrder } from '../types/index.js';
import { getAdminToken, clearAdminToken } from '../utils/adminSession.js';

export const AdminPaymentDetailPage: React.FC<{ tranId: string }> = ({ tranId }) => {
  const navigate = useNavigate();
  const [order, setOrder] = useState<FullPaymentOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [verifyNotice, setVerifyNotice] = useState<string>('');
  const [manualActionLoading, setManualActionLoading] = useState(false);
  const [receivedAmountInput, setReceivedAmountInput] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [forceRebindDevice, setForceRebindDevice] = useState(false);
  const [manualError, setManualError] = useState('');

  const fetchOrderDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    const token = getAdminToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }

    try {
      const res = await fetch(`/api/admin/payments/${encodeURIComponent(tranId)}`, {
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

      if (!res.ok) {
        setError('পেমেন্ট রেকর্ড খুঁজে পাওয়া যায়নি');
        setOrder(null);
      } else {
        const data = await res.json();
        setOrder(data);
      }
    } catch {
      setError('তথ্য লোড করতে ব্যর্থ হয়েছে');
    } finally {
      setLoading(false);
    }
  }, [tranId, navigate]);

  useEffect(() => {
    fetchOrderDetail();
  }, [fetchOrderDetail]);

  const handleManualApprove = async () => {
    if (!order) return;
    const trimmedReceived = receivedAmountInput.trim().replace(/,/g, '');
    const parsedReceived = trimmedReceived ? Number(trimmedReceived) : NaN;
    if (!Number.isFinite(parsedReceived) || parsedReceived <= 0) {
      setManualError('অনুমোদন করার আগে বিকাশ অ্যাপে পাওয়া আসল টাকার পরিমাণ লিখুন।');
      return;
    }
    if (Math.round(parsedReceived * 100) < Math.round(order.amount * 100)) {
      const shortVal = Math.max(0.01, Math.round((order.amount - parsedReceived) * 100) / 100);
      setManualError(
        `কম টাকা পাঠানো হয়েছে! নির্ধারিত ফি ${formatBDT(order.amount)}, প্রাপ্ত টাকা ${formatBDT(parsedReceived)} (ঘাটতি ${formatBDT(shortVal)})। কম টাকায় অনুমোদন করা যাবে না।`
      );
      return;
    }

    setManualActionLoading(true);
    setManualError('');
    setVerifyNotice('');
    const token = getAdminToken();

    try {
      const res = await fetch(`/api/admin/payments/${encodeURIComponent(tranId)}/manual-approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          note: manualNote.trim() || undefined,
          forceRebindDevice,
          receivedAmount: parsedReceived,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setManualError(data.error || 'ম্যানুয়াল পেমেন্ট অনুমোদন করা যায়নি।');
      } else {
        setOrder((prev) => ({
          ...data.order,
          ...(prev && typeof prev.currentCoursePrice === 'number'
            ? { currentCoursePrice: prev.currentCoursePrice }
            : {}),
        }));
        setManualNote('');
        setReceivedAmountInput('');
        setVerifyNotice('পেমেন্ট সফলভাবে অনুমোদিত হয়েছে এবং কোর্স এনরোলমেন্ট সক্রিয় করা হয়েছে।');
      }
    } catch {
      setManualError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      setManualActionLoading(false);
    }
  };

  const handleManualReject = async (asShortPayment = false) => {
    setManualActionLoading(true);
    setManualError('');
    setVerifyNotice('');
    const token = getAdminToken();

    const trimmedReceived = receivedAmountInput.trim().replace(/,/g, '');
    const parsedReceived = trimmedReceived ? Number(trimmedReceived) : NaN;
    const validOptionalReceived =
      Number.isFinite(parsedReceived) && parsedReceived >= 0 ? parsedReceived : undefined;

    try {
      const res = await fetch(`/api/admin/payments/${encodeURIComponent(tranId)}/manual-reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          reason: rejectReason.trim() || undefined,
          isShortPayment: asShortPayment,
          ...(validOptionalReceived !== undefined ? { receivedAmount: validOptionalReceived } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setManualError(data.error || 'পেমেন্ট বাতিল করা যায়নি।');
      } else {
        setOrder((prev) => ({
          ...data.order,
          ...(prev && typeof prev.currentCoursePrice === 'number'
            ? { currentCoursePrice: prev.currentCoursePrice }
            : {}),
        }));
        setRejectReason('');
        setVerifyNotice(
          asShortPayment
            ? 'পেমেন্টটি Short Payment (কম টাকা) হিসেবে বাতিল ও TrxID লক করা হয়েছে।'
            : 'পেমেন্ট অনুরোধটি বাতিল/রিজেক্ট করা হয়েছে।'
        );
      }
    } catch {
      setManualError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      setManualActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-sm text-slate-600">পেমেন্ট বিস্তারিত লোড হচ্ছে...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-xl font-bold text-slate-900">{error || 'রেকর্ড পাওয়া যায়নি'}</h2>
        <Link
          to="/admin/payments"
          className="inline-flex items-center space-x-1.5 px-4 py-2 bg-slate-900 text-white rounded-xl text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>পেমেন্ট তালিকায় ফিরে যান</span>
        </Link>
      </div>
    );
  }

  const meta = getStatusMeta(order.status);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Back button & Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center space-x-3">
          <Link
            to="/admin/payments"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
            title="তালিকায় ফিরে যান"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 font-mono">
                {order.tranId}
              </h1>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
              >
                {meta.label}
              </span>
              {order.autoVerifiedViaSms && (
                <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  <Zap className="w-3 h-3" />
                  <span>SMS অটো-ভেরিফাইড</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              গেটওয়ে: bKash Manual & SMS Verification ({order.gatewayMode.toUpperCase()})
            </p>
          </div>
        </div>
      </div>

      {verifyNotice && (
        <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-800 flex items-center space-x-2">
          <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
          <span>{verifyNotice}</span>
        </div>
      )}

      {/* Manual bKash Admin Verification Panel */}
      {order.gateway === 'manual_bkash' && (
        <div className="bg-[#F2FFF9] rounded-2xl border-2 border-[#4BE2A5] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#B7F2D6] pb-3">
            <div className="flex items-center space-x-2">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <h2 className="text-base font-bold text-slate-900">
                bKash ম্যানুয়াল ট্রানজেকশন ও ডিভাইস যাচাই (Admin Review)
              </h2>
            </div>
            <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800">
              TrxID: {order.bkashTrxId || 'N/A'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-white rounded-xl border border-emerald-200 space-y-1">
              <span className="text-slate-500 flex items-center gap-1">
                <Hash className="w-3.5 h-3.5 text-emerald-600" />
                <span>গ্রাহকের দেওয়া bKash TrxID:</span>
              </span>
              <p className="font-mono text-sm font-extrabold text-slate-900">
                {order.bkashTrxId || 'N/A'}
              </p>
            </div>
            <div className="p-3 bg-white rounded-xl border border-emerald-200 space-y-1">
              <span className="text-slate-500 flex items-center gap-1">
                <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                <span>ক্লায়েন্ট Device ID:</span>
              </span>
              <p className="font-mono text-sm font-extrabold text-emerald-700">
                {order.deviceId || 'N/A'}
              </p>
            </div>
            <div className="p-3 bg-white rounded-xl border border-emerald-200 space-y-1">
              <span className="text-slate-500">টার্গেট বিকাশ নম্বর:</span>
              <p className="font-mono text-sm font-bold text-slate-800">
                {order.bkashAccountTarget || 'N/A'}
              </p>
            </div>
          </div>

          {manualError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-semibold">
              {manualError}
            </div>
          )}

          {/* Dynamic Price Snapshot Notice */}
          <div className="p-3 bg-white rounded-xl border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div>
              <span className="text-slate-500 block">চেকআউটের সময় নির্ধারিত ফি (Order Snapshot):</span>
              <span className="text-base font-extrabold text-emerald-800">{formatBDT(order.amount)}</span>
            </div>
            {typeof order.currentCoursePrice === 'number' &&
              Math.round(order.currentCoursePrice * 100) !== Math.round(order.amount * 100) && (
                <div className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                  পরবর্তীতে কোর্সের বর্তমান মূল্য পরিবর্তন করে{' '}
                  <strong>{formatBDT(order.currentCoursePrice)}</strong> করা হয়েছে — তবে এই অর্ডারে চেকআউটের{' '}
                  <strong>{formatBDT(order.amount)}</strong> প্রযোজ্য।
                </div>
              )}
          </div>

          {order.status === 'failed' && order.isShortPayment && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 space-y-1">
              <strong className="block font-bold">Short Payment (কম টাকা) হিসেবে বাতিলকৃত</strong>
              <p>
                নির্ধারিত ফি: <strong>{formatBDT(order.amount)}</strong>
                {typeof order.manualReceivedAmount === 'number' && (
                  <>
                    {' '}• প্রাপ্ত টাকা: <strong>{formatBDT(order.manualReceivedAmount)}</strong>
                  </>
                )}
                {typeof order.shortPaymentAmount === 'number' && (
                  <>
                    {' '}• ঘাটতি: <strong className="text-rose-700">{formatBDT(order.shortPaymentAmount)}</strong>
                  </>
                )}
              </p>
            </div>
          )}

          {(order.status === 'pending' || order.status === 'redirected') && (() => {
            const trimmedRec = receivedAmountInput.trim().replace(/,/g, '');
            const parsedRec = trimmedRec ? Number(trimmedRec) : NaN;
            const hasValidRec = trimmedRec.length > 0 && Number.isFinite(parsedRec) && parsedRec > 0;
            const isShortRec = hasValidRec && Math.round(parsedRec * 100) < Math.round(order.amount * 100);
            const shortDiff = isShortRec ? Math.max(0.01, Math.round((order.amount - parsedRec) * 100) / 100) : 0;
            const canApproveNow = hasValidRec && !isShortRec && !manualActionLoading;

            return (
              <div className="space-y-4 pt-2 border-t border-[#B7F2D6]">
                <div className="p-4 bg-white rounded-xl border border-emerald-200 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="flex-1">
                      <label htmlFor="manualReceivedAmount" className="block text-xs font-bold text-slate-800 mb-1">
                        বিকাশ অ্যাপে প্রাপ্ত আসল টাকা (BDT) <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="manualReceivedAmount"
                        type="number"
                        step="0.01"
                        min="1"
                        value={receivedAmountInput}
                        onChange={(e) => {
                          setReceivedAmountInput(e.target.value);
                          setManualError('');
                        }}
                        placeholder={`নির্ধারিত ${order.amount} টাকা লিখুন (কম হলে অটো-লক হবে)`}
                        className={`w-full px-3 py-2.5 rounded-xl border text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 ${
                          isShortRec
                            ? 'border-rose-400 bg-rose-50/40 focus:ring-rose-400'
                            : 'border-emerald-300 bg-white focus:ring-emerald-500'
                        }`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReceivedAmountInput(String(order.amount));
                        setManualError('');
                      }}
                      className="px-3 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold text-emerald-800 transition-colors cursor-pointer shrink-0"
                    >
                      পুরো {formatBDT(order.amount)} নিশ্চিত করুন
                    </button>
                  </div>

                  {!hasValidRec && (
                    <p className="text-[11px] text-slate-500">
                      নিরাপত্তার স্বার্থে আপনার বিকাশ অ্যাপ/SMS-এ আসা আসল টাকার পরিমাণ না লেখা পর্যন্ত অ্যাপ্রুভ বাটন বন্ধ থাকবে।
                    </p>
                  )}

                  {isShortRec && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 space-y-1.5">
                      <div className="font-bold flex items-center gap-1.5 text-rose-800">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>Short Payment শনাক্ত হয়েছে — অনুমোদন স্বয়ংক্রিয়ভাবে লক করা হয়েছে!</span>
                      </div>
                      <p>
                        নির্ধারিত ফি: <strong>{formatBDT(order.amount)}</strong> • প্রাপ্ত:{' '}
                        <strong>{formatBDT(parsedRec)}</strong> • ঘাটতি (বকেয়া):{' '}
                        <strong className="text-rose-700">{formatBDT(shortDiff)}</strong>
                      </p>
                    </div>
                  )}

                  {hasValidRec && !isShortRec && (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                      <span>
                        প্রাপ্ত টাকার পরিমাণ ({formatBDT(parsedRec)}) নির্ধারিত ফি ({formatBDT(order.amount)}) এর সাথে সামঞ্জস্যপূর্ণ — অনুমোদনের জন্য প্রস্তুত।
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="manualApproveNote" className="block text-xs font-semibold text-slate-700 mb-1">
                      অনুমোদন নোট (ঐচ্ছিক)
                    </label>
                    <input
                      id="manualApproveNote"
                      type="text"
                      value={manualNote}
                      onChange={(e) => setManualNote(e.target.value)}
                      placeholder="যেমন: বিকাশ অ্যাপে টাকা রিসিভ নিশ্চিত হয়েছে"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-emerald-300 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="manualRejectReason" className="block text-xs font-semibold text-slate-700 mb-1">
                      রিজেক্টের কারণ (বাতিল করতে চাইলে)
                    </label>
                    <input
                      id="manualRejectReason"
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="যেমন: ভুল TrxID বা কম টাকা পাঠানো হয়েছে"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forceRebindDevice}
                    onChange={(e) => setForceRebindDevice(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    নতুন ডিভাইসে রিবাইন্ড করুন (যদি ইমেইলটির আগে থেকেই অন্য ডিভাইস লক থাকে)
                  </span>
                </label>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleManualApprove}
                    disabled={!canApproveNow}
                    className="inline-flex items-center space-x-1.5 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-500 text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    {manualActionLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>অ্যাপ্রুভ ও এনরোলমেন্ট সক্রিয় করুন</span>
                  </button>

                  {isShortRec ? (
                    <button
                      type="button"
                      onClick={() => handleManualReject(true)}
                      disabled={manualActionLoading}
                      className="inline-flex items-center space-x-1.5 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:bg-slate-400 text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer"
                    >
                      <AlertCircle className="w-4 h-4" />
                      <span>Short Payment (কম টাকা) হিসেবে বাতিল ও লক করুন</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleManualReject(false)}
                      disabled={manualActionLoading}
                      className="inline-flex items-center space-x-1.5 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-400 text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>রিজেক্ট / বাতিল করুন</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Main Grid: Details + Events */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Order Summary */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 flex items-center justify-between">
              <span>পেমেন্ট তথ্য (Payment Details)</span>
              <span className="text-xl font-extrabold text-emerald-700 font-sans">
                {formatBDT(order.amount)}
              </span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <span className="text-slate-400">ট্রানজেকশন আইডি:</span>
                <p className="font-mono font-bold text-slate-800">{order.tranId}</p>
              </div>

              <div className="space-y-1">
                <span className="text-slate-400">কারেন্সি:</span>
                <p className="font-semibold text-slate-800">{order.currency}</p>
              </div>

              <div className="space-y-1">
                <span className="text-slate-400">গেটওয়ে স্ট্যাটাস কোড:</span>
                <p className="font-mono text-slate-800">{order.gatewayStatusCode || 'N/A'}</p>
              </div>

              <div className="space-y-1">
                <span className="text-slate-400">গেটওয়ে ট্র্যাকিং আইডি:</span>
                <p className="font-mono text-slate-800">{order.gatewayTrackId || 'N/A'}</p>
              </div>

              <div className="space-y-1">
                <span className="text-slate-400">bKash / ব্যাংক Trx ID:</span>
                <p className="font-mono text-slate-800">{order.bkashTrxId || order.bankTrxId || 'N/A'}</p>
              </div>

              <div className="space-y-1">
                <span className="text-slate-400">ডিভাইস আইডি (Device ID):</span>
                <p className="font-mono text-slate-800">{order.deviceId || 'N/A'}</p>
              </div>

              <div className="space-y-1">
                <span className="text-slate-400">পেমেন্ট মেথড:</span>
                <p className="font-semibold text-slate-800">{order.paymentMethod || 'bKash Manual'}</p>
              </div>

              <div className="space-y-1">
                <span className="text-slate-400">তৈরি হয়েছে:</span>
                <p className="text-slate-700">{formatDate(order.createdAt)}</p>
              </div>

              <div className="space-y-1">
                <span className="text-slate-400">পরিশোধিত সময়:</span>
                <p className="text-emerald-700 font-semibold">{formatDate(order.paidAt)}</p>
              </div>
            </div>

            {order.description && (
              <div className="border-t border-slate-100 pt-3 text-xs">
                <span className="text-slate-400 block mb-1">পেমেন্টের বিবরণ:</span>
                <p className="text-slate-800 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                  {order.description}
                </p>
              </div>
            )}

            {order.orderType === 'course' && order.purchaseId && (
              <div className="border-t border-slate-100 pt-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-emerald-50/70 p-3 rounded-xl border border-emerald-200">
                <div className="flex items-center space-x-2 text-emerald-900">
                  <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>
                    <span className="font-bold block">কোর্স ক্রয় রেকর্ড সংযুক্ত</span>
                    <span className="text-[11px] text-emerald-700">
                      {order.courseTitleSnapshot || order.courseId} • {order.purchaseId}
                    </span>
                  </div>
                </div>
                <Link
                  to={`/admin/purchases/${encodeURIComponent(order.purchaseId)}`}
                  className="inline-flex items-center space-x-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold transition-colors shrink-0 self-start sm:self-auto"
                >
                  <span>এনরোলমেন্ট পরিচালনা</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>

          {/* Customer Information Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 flex items-center space-x-2">
              <User className="w-4 h-4 text-slate-500" />
              <span>গ্রাহকের প্রোফাইল (Customer Information)</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <span className="text-slate-400">গ্রাহকের নাম:</span>
                <p className="font-semibold text-slate-900">{order.customerName}</p>
              </div>

              <div className="space-y-1">
                <span className="text-slate-400">মোবাইল নম্বর:</span>
                <p className="font-semibold text-slate-900">{order.customerPhone}</p>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <span className="text-slate-400">ইমেইল ঠিকানা:</span>
                <p className="font-mono text-slate-800">{order.customerEmail}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Immutable Audit Timeline */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                <Clock className="w-4 h-4 text-slate-500" />
                <span>ইমিউটেবল অডিট ট্রেইল (Event History)</span>
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                প্রতিটি স্ট্যাটাস পরিবর্তনের অপরিবর্তনীয় লগ
              </p>
            </div>

            <div className="relative border-l-2 border-slate-200 ml-3 space-y-6 py-2">
              {order.events && order.events.length > 0 ? (
                order.events.map((ev, idx) => (
                  <div key={idx} className="relative pl-6 space-y-1 text-xs">
                    <span className="absolute -left-[9px] top-1 w-4 h-4 rounded-full bg-emerald-600 border-2 border-white shadow-xs"></span>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                        {ev.toStatus}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {formatDate(ev.timestamp)}
                      </span>
                    </div>

                    <p className="text-slate-600">{ev.note || 'Status updated'}</p>
                    <span className="inline-block text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono">
                      উৎস: {ev.source}
                    </span>
                  </div>
                ))
              ) : (
                <div className="pl-6 text-xs text-slate-400">কোনো হিস্ট্রি লগ পাওয়া যায়নি।</div>
              )}
            </div>
          </div>

          {/* Public customer page link */}
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 space-y-2 text-xs">
            <span className="font-semibold text-slate-700 block">কাস্টমার ভিউ লিংক</span>
            <p className="text-slate-500 text-[11px]">
              গ্রাহক এই লিংকে শুধু অনুমোদিত পাবলিক তথ্য দেখতে পারবেন:
            </p>
            <Link
              to={`/payment/status/${encodeURIComponent(order.tranId)}`}
              className="text-emerald-700 font-mono font-semibold hover:underline block break-all"
            >
              /payment/status/{order.tranId}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

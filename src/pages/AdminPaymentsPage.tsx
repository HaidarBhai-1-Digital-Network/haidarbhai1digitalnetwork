/**
 * Admin Payments List (/admin/payments)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  Calendar,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Ban,
  Eye,
  RotateCcw,
} from 'lucide-react';
import { useNavigate, Link } from '../router.js';
import { formatBDT, formatDate, getStatusMeta } from '../utils/formatters.js';
import { FullPaymentOrder, AdminStats } from '../types/index.js';
import { AdminSubNav } from '../components/AdminSubNav.js';
import { getAdminToken, clearAdminToken } from '../utils/adminSession.js';

export const AdminPaymentsPage: React.FC = () => {
  const navigate = useNavigate();

  const [orders, setOrders] = useState<FullPaymentOrder[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [authVerified, setAuthVerified] = useState(false);
  const [errorNotice, setErrorNotice] = useState('');

  const getAuthToken = () => getAdminToken();

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setErrorNotice('');
    const token = getAuthToken();

    try {
      const queryParams = new URLSearchParams({
        page: String(page),
        limit: '15',
      });

      if (selectedStatus !== 'all') {
        queryParams.set('status', selectedStatus);
      }
      if (searchQuery.trim()) {
        queryParams.set('search', searchQuery.trim());
      }
      if (startDate) {
        queryParams.set('startDate', startDate);
      }
      if (endDate) {
        queryParams.set('endDate', endDate);
      }

      const res = await fetch(`/api/admin/payments?${queryParams.toString()}`, {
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

      setAuthVerified(true);
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
        setTotal(data.total || 0);
        setTotalPages(data.totalPages || 1);
      } else {
        const errData = await res.json().catch(() => ({}));
        setErrorNotice(errData.error || 'পেমেন্ট তালিকা লোড করতে সমস্যা হয়েছে।');
      }
    } catch {
      setErrorNotice('সার্ভার সংযোগ বিচ্ছিন্ন। পুনরায় চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  }, [page, selectedStatus, searchQuery, startDate, endDate, navigate]);

  const fetchStats = useCallback(async () => {
    const token = getAuthToken();
    try {
      const res = await fetch('/api/admin/stats', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch {
      // Continue without stats
    }
  }, []);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }
    fetchPayments();
    fetchStats();
  }, [fetchPayments, fetchStats, navigate]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchPayments();
  };

  const handleResetFilters = () => {
    setSelectedStatus('all');
    setSearchQuery('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const statusFilters = [
    { id: 'all', label: 'সব লেনদেন (All)' },
    { id: 'paid', label: 'সফল (Paid)' },
    { id: 'pending', label: 'অপেক্ষমাণ (Pending)' },
    { id: 'redirected', label: 'প্রসেসিং (Processing)' },
    { id: 'failed', label: 'ব্যর্থ (Failed)' },
    { id: 'cancelled', label: 'বাতিল (Cancelled)' },
    { id: 'review_required', label: 'পর্যালোচনা (Review)' },
  ];

  if (!authVerified) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center text-slate-500">
        অ্যাডমিন সেশন যাচাই করা হচ্ছে...
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <AdminSubNav
        title="প্রশাসনিক ড্যাশবোর্ড (Admin Payments)"
        subtitle="Haidar Bhai 1 Digital Network • বিকাশ ম্যানুয়াল ভেরিফিকেশন ও ডিভাইস অডিট ট্রেইল"
        onRefresh={() => {
          fetchPayments();
          fetchStats();
        }}
        rightActions={
          <Link
            to="/admin/config"
            className="inline-flex items-center px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors whitespace-nowrap"
          >
            বিকাশ নম্বর সেটিংস
          </Link>
        }
      />

      {errorNotice && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorNotice}</span>
          </div>
          <button onClick={fetchPayments} className="font-bold underline cursor-pointer">
            পুনরায় চেষ্টা করুন
          </button>
        </div>
      )}

      {/* Summary Cards for Total, Paid, Pending, Failed, Cancelled, and Review Required */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          {/* Card 1: Total Revenue & Volume */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-1.5">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>মোট আয়</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-slate-900 truncate" title={formatBDT(stats.totalRevenue)}>
              {formatBDT(stats.totalRevenue)}
            </div>
            <div className="text-[11px] text-slate-400">মোট {stats.totalCount} টি অর্ডার</div>
          </div>

          {/* Card 2: Paid */}
          <div className="bg-white rounded-2xl p-4 border border-emerald-200 bg-emerald-50/20 shadow-2xs space-y-1.5">
            <div className="flex items-center justify-between text-emerald-800 text-xs font-medium">
              <span>সফল (Paid)</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-emerald-700">
              {stats.paidCount} টি
            </div>
            <div className="text-[11px] text-emerald-600">ভেরিফাইড জমা</div>
          </div>

          {/* Card 3: Pending / Redirected */}
          <div className="bg-white rounded-2xl p-4 border border-amber-200 bg-amber-50/20 shadow-2xs space-y-1.5">
            <div className="flex items-center justify-between text-amber-800 text-xs font-medium">
              <span>অপেক্ষমাণ</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-amber-700">
              {stats.pendingCount} টি
            </div>
            <div className="text-[11px] text-amber-600">Pending / Processing</div>
          </div>

          {/* Card 4: Failed */}
          <div className="bg-white rounded-2xl p-4 border border-rose-200 bg-rose-50/20 shadow-2xs space-y-1.5">
            <div className="flex items-center justify-between text-rose-800 text-xs font-medium">
              <span>ব্যর্থ (Failed)</span>
              <XCircle className="w-4 h-4 text-rose-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-rose-700">
              {stats.failedCount} টি
            </div>
            <div className="text-[11px] text-rose-600">ডিক্লাইনড লেনদেন</div>
          </div>

          {/* Card 5: Cancelled */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-1.5">
            <div className="flex items-center justify-between text-slate-600 text-xs font-medium">
              <span>বাতিল (Cancelled)</span>
              <Ban className="w-4 h-4 text-slate-500" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-slate-700">
              {stats.cancelledCount} টি
            </div>
            <div className="text-[11px] text-slate-500">গ্রাহক কর্তৃক বাতিল</div>
          </div>

          {/* Card 6: Review Required */}
          <div className="bg-white rounded-2xl p-4 border border-purple-200 bg-purple-50/20 shadow-2xs space-y-1.5">
            <div className="flex items-center justify-between text-purple-800 text-xs font-medium">
              <span>পর্যালোচনা (Review)</span>
              <AlertTriangle className="w-4 h-4 text-purple-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-purple-700">
              {stats.reviewRequiredCount || 0} টি
            </div>
            <div className="text-[11px] text-purple-600">পরিমাণে অমিল/যাচাই</div>
          </div>
        </div>
      )}

      {/* Filter and Search Bar with Date Filtering */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs space-y-4">
        {/* Search & Date Filter Form */}
        <form onSubmit={handleSearchSubmit} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Search Input */}
            <div className="md:col-span-4 relative">
              <label htmlFor="adminSearchInput" className="sr-only">
                ট্রানজেকশন আইডি, ইমেইল, মোবাইল বা নাম দিয়ে খুঁজুন
              </label>
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                id="adminSearchInput"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ট্রানজেকশন আইডি, ইমেইল, মোবাইল বা নাম দিয়ে খুঁজুন..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {/* Start Date */}
            <div className="md:col-span-3 relative">
              <label htmlFor="adminStartDate" className="sr-only">
                শুরুর তারিখ
              </label>
              <input
                id="adminStartDate"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                title="শুরুর তারিখ"
                aria-label="শুরুর তারিখ"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
              />
            </div>

            {/* End Date */}
            <div className="md:col-span-3 relative">
              <label htmlFor="adminEndDate" className="sr-only">
                শেষের তারিখ
              </label>
              <input
                id="adminEndDate"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                title="শেষের তারিখ"
                aria-label="শেষের তারিখ"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
              />
            </div>

            {/* Search Button */}
            <div className="md:col-span-2 flex items-center space-x-1">
              <button
                type="submit"
                className="w-full bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-center"
              >
                খুঁজুন
              </button>
            </div>
          </div>
        </form>

        {/* Status Filter Tabs & Reset Action */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap gap-1.5">
            <span className="text-xs font-semibold text-slate-400 self-center mr-1 hidden sm:inline">
              ফিল্টার:
            </span>
            {statusFilters.map((f) => (
              <button
                key={f.id}
                onClick={() => {
                  setSelectedStatus(f.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  selectedStatus === f.id
                    ? 'bg-emerald-600 text-white font-semibold shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {(selectedStatus !== 'all' || searchQuery || startDate || endDate) && (
            <button
              onClick={handleResetFilters}
              className="text-xs text-slate-500 hover:text-slate-800 flex items-center space-x-1 font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ফিল্টার রিসেট</span>
            </button>
          )}
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">ট্রানজেকশন আইডি</th>
                <th className="py-3.5 px-4">গ্রাহক</th>
                <th className="py-3.5 px-4">পরিমাণ (BDT)</th>
                <th className="py-3.5 px-4">স্ট্যাটাস</th>
                <th className="py-3.5 px-4">গেটওয়ে কোড</th>
                <th className="py-3.5 px-4">সময়কাল</th>
                <th className="py-3.5 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    তথ্য লোড হচ্ছে...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    কোনো লেনদেনের রেকর্ড পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                orders.map((o) => {
                  const meta = getStatusMeta(o.status);
                  return (
                    <tr key={o.tranId} className="hover:bg-slate-50/80 transition-colors">
                      {/* Tran ID */}
                      <td className="py-3.5 px-4 font-mono text-xs font-bold text-slate-800">
                        {o.tranId}
                        {o.gatewayMode === 'sandbox' && (
                          <span className="ml-1.5 text-[9px] uppercase font-bold px-1 py-0.2 bg-amber-100 text-amber-800 rounded">
                            sandbox
                          </span>
                        )}
                        {o.orderType === 'course' && o.courseTitleSnapshot && (
                          <span className="block mt-1 font-sans font-medium text-[11px] text-emerald-700">
                            কোর্স: {o.courseTitleSnapshot}
                          </span>
                        )}
                      </td>

                      {/* Customer */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{o.customerName}</div>
                        <div className="text-xs text-slate-500">{o.customerPhone}</div>
                        <div className="text-[11px] text-slate-400">{o.customerEmail}</div>
                      </td>

                      {/* Amount */}
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        {formatBDT(o.amount)}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
                        >
                          {meta.label}
                        </span>
                      </td>

                      {/* Gateway code / bKash TrxID & Device ID */}
                      <td className="py-3.5 px-4 text-xs font-mono text-slate-600">
                        {o.bkashTrxId ? (
                          <div>
                            <span className="font-bold text-slate-900 block">
                              Trx: {o.bkashTrxId}
                            </span>
                            {o.deviceId && (
                              <span className="text-[11px] text-emerald-700 block">
                                Dev: {o.deviceId}
                              </span>
                            )}
                          </div>
                        ) : (
                          o.gatewayStatusCode || 'N/A'
                        )}
                        {o.paymentMethod && (
                          <span className="block text-[11px] text-slate-400 font-sans">
                            {o.paymentMethod}
                          </span>
                        )}
                      </td>

                      {/* Dates */}
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <div>তৈরি: {formatDate(o.createdAt)}</div>
                        {o.paidAt && (
                          <div className="text-emerald-700 font-medium">
                            পেইড: {formatDate(o.paidAt)}
                          </div>
                        )}
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-4 text-right">
                        <Link
                          to={`/admin/payments/${encodeURIComponent(o.tranId)}`}
                          className={`inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            o.gateway === 'manual_bkash' && o.status === 'pending'
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>
                            {o.gateway === 'manual_bkash' && o.status === 'pending'
                              ? 'রিভিউ / অ্যাপ্রুভ'
                              : 'বিস্তারিত'}
                          </span>
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <div>
            মোট <span className="font-bold text-slate-900">{total}</span> টি রেকর্ডের মধ্যে{' '}
            {orders.length} টি দেখানো হচ্ছে (পৃষ্ঠা {page} / {totalPages})
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-1.5 rounded-lg border border-slate-300 disabled:opacity-40 hover:bg-white transition-colors cursor-pointer"
              title="পূর্ববর্তী পৃষ্ঠা"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-semibold text-slate-800">
              {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="p-1.5 rounded-lg border border-slate-300 disabled:opacity-40 hover:bg-white transition-colors cursor-pointer"
              title="পরবর্তী পৃষ্ঠা"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

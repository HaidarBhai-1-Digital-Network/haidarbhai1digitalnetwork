/**
 * Admin Course Purchases & Enrollment Dashboard (/admin/purchases)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  ShoppingBag,
  Eye,
  RotateCcw,
  BookOpen,
} from 'lucide-react';
import { Link, useNavigate } from '../router.js';
import {
  formatBDT,
  formatDate,
  getStatusMeta,
  getEnrollmentStatusMeta,
} from '../utils/formatters.js';
import {
  Course,
  CoursePurchase,
  CoursePurchaseStats,
} from '../types/index.js';
import { AdminSubNav } from '../components/AdminSubNav.js';
import { getAdminToken, clearAdminToken } from '../utils/adminSession.js';

export const AdminPurchasesPage: React.FC = () => {
  const navigate = useNavigate();

  const [purchases, setPurchases] = useState<CoursePurchase[]>([]);
  const [stats, setStats] = useState<CoursePurchaseStats | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [selectedCourseId, setSelectedCourseId] = useState('all');
  const [selectedPaymentStatus, setSelectedPaymentStatus] = useState('all');
  const [selectedEnrollmentStatus, setSelectedEnrollmentStatus] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [authVerified, setAuthVerified] = useState(false);
  const [errorNotice, setErrorNotice] = useState('');

  const getAuthToken = () => getAdminToken();

  const fetchPurchases = useCallback(async () => {
    setLoading(true);
    setErrorNotice('');
    const token = getAuthToken();

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
      });

      if (selectedCourseId !== 'all') params.set('courseId', selectedCourseId);
      if (selectedPaymentStatus !== 'all') params.set('paymentStatus', selectedPaymentStatus);
      if (selectedEnrollmentStatus !== 'all') params.set('enrollmentStatus', selectedEnrollmentStatus);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);

      const res = await fetch(`/api/admin/purchases?${params.toString()}`, {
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
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPurchases(data.purchases || []);
        setTotal(data.total || 0);
        setTotalPages(data.totalPages || 1);
      } else {
        setErrorNotice(data.error || 'কোর্স ক্রয় তালিকা লোড করতে সমস্যা হয়েছে।');
      }
    } catch {
      setErrorNotice('সার্ভার সংযোগ বিচ্ছিন্ন। পুনরায় চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  }, [
    page,
    selectedCourseId,
    selectedPaymentStatus,
    selectedEnrollmentStatus,
    searchQuery,
    startDate,
    endDate,
    navigate,
  ]);

  const fetchStatsAndCourses = useCallback(async () => {
    const token = getAuthToken();
    try {
      const [statsRes, coursesRes] = await Promise.all([
        fetch('/api/admin/purchases/stats', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/admin/courses', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (statsRes.ok) {
        setStats(await statsRes.json());
      }
      if (coursesRes.ok) {
        const cData = await coursesRes.json();
        setCourses(cData.courses || []);
      }
    } catch {
      // Handled gracefully
    }
  }, []);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }
    fetchPurchases();
    fetchStatsAndCourses();
  }, [fetchPurchases, fetchStatsAndCourses, navigate]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchPurchases();
  };

  const handleResetFilters = () => {
    setSelectedCourseId('all');
    setSelectedPaymentStatus('all');
    setSelectedEnrollmentStatus('all');
    setSearchQuery('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const hasActiveFilters =
    selectedCourseId !== 'all' ||
    selectedPaymentStatus !== 'all' ||
    selectedEnrollmentStatus !== 'all' ||
    searchQuery ||
    startDate ||
    endDate;

  if (!authVerified) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center text-slate-500">
        অ্যাডমিন সেশন যাচাই করা হচ্ছে...
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <AdminSubNav
        title="কোর্স ক্রয় ও এনরোলমেন্ট (Course Purchases)"
        subtitle="ভেরিফাইড কোর্স বিক্রয়, আয়, কোর্স-ভিত্তিক সারসংক্ষেপ এবং এনরোলমেন্ট পরিচালনা"
        onRefresh={() => {
          fetchPurchases();
          fetchStatsAndCourses();
        }}
      />

      {errorNotice && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorNotice}</span>
          </div>
          <button type="button" onClick={fetchPurchases} className="font-bold underline cursor-pointer">
            পুনরায় চেষ্টা করুন
          </button>
        </div>
      )}

      {/* 6 Summary Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-1.5">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>মোট কোর্স বিক্রয়</span>
              <ShoppingBag className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
              {stats.totalCourseSales} টি
            </div>
            <div className="text-[11px] text-slate-400 tabular-nums">মোট {stats.totalCount} টি আবেদন</div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-emerald-200 bg-emerald-50/20 space-y-1.5">
            <div className="flex items-center justify-between text-emerald-800 text-xs font-medium">
              <span>মোট কোর্স আয়</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-emerald-700 truncate tabular-nums" title={formatBDT(stats.totalRevenue)}>
              {formatBDT(stats.totalRevenue)}
            </div>
            <div className="text-[11px] text-emerald-600">ভেরিফাইড BDT</div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-emerald-200 space-y-1.5">
            <div className="flex items-center justify-between text-emerald-800 text-xs font-medium">
              <span>পেইড ক্রয় (Paid)</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-emerald-700 tabular-nums">
              {stats.paidPurchases} টি
            </div>
            <div className="text-[11px] text-slate-500">সফল লেনদেন</div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-amber-200 bg-amber-50/20 space-y-1.5">
            <div className="flex items-center justify-between text-amber-800 text-xs font-medium">
              <span>অপেক্ষমাণ (Pending)</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-amber-700 tabular-nums">
              {stats.pendingPurchases} টি
            </div>
            <div className="text-[11px] text-amber-600">Pending / Redirected</div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-rose-200 bg-rose-50/20 space-y-1.5">
            <div className="flex items-center justify-between text-rose-800 text-xs font-medium">
              <span>ব্যর্থ (Failed)</span>
              <XCircle className="w-4 h-4 text-rose-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-rose-700 tabular-nums">
              {stats.failedPurchases} টি
            </div>
            <div className="text-[11px] text-rose-600">Failed / Cancelled</div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-purple-200 bg-purple-50/20 space-y-1.5">
            <div className="flex items-center justify-between text-purple-800 text-xs font-medium">
              <span>পর্যালোচনা (Review)</span>
              <AlertTriangle className="w-4 h-4 text-purple-600" />
            </div>
            <div className="text-lg sm:text-xl font-bold text-purple-700 tabular-nums">
              {stats.reviewRequiredPurchases} টি
            </div>
            <div className="text-[11px] text-purple-600">অমিল / রিভিউ প্রয়োজন</div>
          </div>
        </div>
      )}

      {/* Course-wise Sales Summary */}
      {stats && stats.courseSummary.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <BookOpen className="w-4 h-4 text-emerald-600" />
              <span>কোর্স-ভিত্তিক বিক্রয় সারসংক্ষেপ (Course-wise Sales Summary)</span>
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="py-2 pr-4">কোর্স</th>
                  <th className="py-2 px-3 text-right">পেইড বিক্রয়</th>
                  <th className="py-2 px-3 text-right">অপেক্ষমাণ</th>
                  <th className="py-2 px-3 text-right">ব্যর্থ/রিভিউ</th>
                  <th className="py-2 pl-3 text-right">মোট আয় (BDT)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {stats.courseSummary.map((item) => (
                  <tr key={item.courseId} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 font-semibold text-slate-900 font-display">
                      {item.courseTitle}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                      {item.paidCount}
                    </td>
                    <td className="py-2.5 px-3 text-right text-amber-700">{item.pendingCount}</td>
                    <td className="py-2.5 px-3 text-right text-rose-700">
                      {item.failedCount + item.reviewRequiredCount}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-bold text-slate-900">
                      {formatBDT(item.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Search and Filters */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 space-y-3">
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <label htmlFor="purchaseSearch" className="sr-only">
              ট্রানজেকশন আইডি, গ্রাহক বা কোর্স খুঁজুন
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              id="purchaseSearch"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Trx ID, নাম, ইমেইল, ফোন বা কোর্স..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="filterCourseId" className="sr-only">কোর্স ফিল্টার</label>
            <select
              id="filterCourseId"
              value={selectedCourseId}
              onChange={(e) => {
                setSelectedCourseId(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">সব কোর্স</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="filterPayStatus" className="sr-only">পেমেন্ট স্ট্যাটাস</label>
            <select
              id="filterPayStatus"
              value={selectedPaymentStatus}
              onChange={(e) => {
                setSelectedPaymentStatus(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">সব পেমেন্ট স্ট্যাটাস</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="redirected">Redirected</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Cancelled</option>
              <option value="review_required">Review Required</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="filterEnrollStatus" className="sr-only">এনরোলমেন্ট স্ট্যাটাস</label>
            <select
              id="filterEnrollStatus"
              value={selectedEnrollmentStatus}
              onChange={(e) => {
                setSelectedEnrollmentStatus(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">সব এনরোলমেন্ট</option>
              <option value="not_enrolled">Pending Access (not_enrolled)</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              খুঁজুন
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">তারিখ:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              aria-label="শুরুর তারিখ"
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-700 bg-white"
            />
            <span className="text-slate-400">–</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              aria-label="শেষের তারিখ"
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-700 bg-white"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs text-slate-600 hover:text-slate-900 flex items-center space-x-1 font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ফিল্টার রিসেট</span>
            </button>
          )}
        </div>
      </div>

      {/* Purchases Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500">
                <th className="py-3.5 px-4">ক্রয় ও Trx আইডি</th>
                <th className="py-3.5 px-4">কোর্স</th>
                <th className="py-3.5 px-4">শিক্ষার্থী / গ্রাহক</th>
                <th className="py-3.5 px-4">যাচাইকৃত মূল্য</th>
                <th className="py-3.5 px-4">পেমেন্ট স্ট্যাটাস</th>
                <th className="py-3.5 px-4">এনরোলমেন্ট</th>
                <th className="py-3.5 px-4 text-right">বিস্তারিত</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    তথ্য লোড হচ্ছে...
                  </td>
                </tr>
              ) : purchases.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    কোনো কোর্স ক্রয়ের রেকর্ড পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                purchases.map((p) => {
                  const payMeta = getStatusMeta(p.paymentStatus);
                  const enrollMeta = getEnrollmentStatusMeta(p.enrollmentStatus);
                  return (
                    <tr key={p.purchaseId} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-xs">
                        <div className="font-bold text-slate-900">{p.purchaseId}</div>
                        <div className="text-[11px] text-slate-500">{p.tranId}</div>
                        <div className="text-[10px] text-slate-400">{formatDate(p.createdAt)}</div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 text-xs sm:text-sm font-display">
                          {p.courseTitleSnapshot}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">{p.courseId}</div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 text-xs sm:text-sm">
                          {p.customerName}
                        </div>
                        <div className="text-xs text-slate-500">{p.customerPhone}</div>
                        <div className="text-[11px] text-slate-400">{p.customerEmail}</div>
                      </td>

                      <td className="py-3.5 px-4 font-bold text-slate-900 tabular-nums">
                        {formatBDT(p.verifiedAmount)}
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${payMeta.badgeBg} ${payMeta.badgeText} ${payMeta.badgeBorder}`}
                        >
                          {payMeta.label}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${enrollMeta.badgeBg} ${enrollMeta.badgeText} ${enrollMeta.badgeBorder}`}
                        >
                          {enrollMeta.label}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <Link
                          to={`/admin/purchases/${encodeURIComponent(p.purchaseId)}`}
                          className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>পরিচালনা</span>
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
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 tabular-nums">
          <div>
            মোট <span className="font-bold text-slate-900">{total}</span> টি রেকর্ডের মধ্যে{' '}
            {purchases.length} টি দেখানো হচ্ছে (পৃষ্ঠা {page} / {totalPages})
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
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
              type="button"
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

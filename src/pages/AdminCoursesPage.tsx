/**
 * Protected Admin Course Management Page (/admin/courses)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Archive,
  RotateCcw,
  Globe,
  EyeOff,
  AlertTriangle,
  BookOpen,
  ExternalLink,
  Clock,
  Video,
  FolderOpen,
} from 'lucide-react';
import { Link, useNavigate } from '../router.js';
import { Course } from '../types/index.js';
import { formatBDT, formatDate } from '../utils/formatters.js';
import { getCourseDiscountState } from '../utils/courseDiscount.js';
import { AdminSubNav } from '../components/AdminSubNav.js';
import { CourseThumbnail } from '../components/CourseThumbnail.js';
import { getAdminToken, clearAdminToken } from '../utils/adminSession.js';

type CourseFilterTab = 'all' | 'published' | 'unpublished' | 'archived';

export const AdminCoursesPage: React.FC = () => {
  const navigate = useNavigate();
  const [courses, setCourses] = useState<Course[]>([]);
  const [filter, setFilter] = useState<CourseFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [authVerified, setAuthVerified] = useState(false);
  const [errorNotice, setErrorNotice] = useState('');
  const [busyCourseId, setBusyCourseId] = useState<string | null>(null);

  const getAuthToken = () => getAdminToken();

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    setErrorNotice('');
    const token = getAuthToken();

    try {
      const params = new URLSearchParams({ filter });
      if (searchQuery.trim()) {
        params.set('search', searchQuery.trim());
      }

      const res = await fetch(`/api/admin/courses?${params.toString()}`, {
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
      if (!res.ok) {
        setErrorNotice(data.error || 'কোর্সের তালিকা লোড করতে সমস্যা হয়েছে।');
      } else {
        setCourses(Array.isArray(data.courses) ? data.courses : []);
      }
    } catch {
      setErrorNotice('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন। পুনরায় চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  }, [filter, searchQuery, navigate]);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }
    fetchCourses();
  }, [fetchCourses, navigate]);

  const handleTogglePublish = async (course: Course) => {
    setBusyCourseId(course.id);
    setErrorNotice('');
    const token = getAuthToken();
    try {
      const res = await fetch(`/api/admin/courses/${encodeURIComponent(course.id)}/publish`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isPublished: !course.isPublished }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorNotice(data.error || 'পাবলিশ স্ট্যাটাস পরিবর্তন করা যায়নি।');
      } else {
        await fetchCourses();
      }
    } catch {
      setErrorNotice('সার্ভারে সংযোগ সমস্যা হয়েছে।');
    } finally {
      setBusyCourseId(null);
    }
  };

  const handleArchiveToggle = async (course: Course) => {
    setBusyCourseId(course.id);
    setErrorNotice('');
    const token = getAuthToken();
    const action = course.isArchived ? 'restore' : 'archive';
    try {
      const res = await fetch(`/api/admin/courses/${encodeURIComponent(course.id)}/${action}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorNotice(data.error || 'অপারেশনটি সম্পন্ন করা যায়নি।');
      } else {
        await fetchCourses();
      }
    } catch {
      setErrorNotice('সার্ভারে সংযোগ সমস্যা হয়েছে।');
    } finally {
      setBusyCourseId(null);
    }
  };

  const tabs: Array<{ id: CourseFilterTab; label: string }> = [
    { id: 'all', label: 'সব কোর্স' },
    { id: 'published', label: 'প্রকাশিত (Published)' },
    { id: 'unpublished', label: 'অপ্রকাশিত (Draft)' },
    { id: 'archived', label: 'আর্কাইভড (Archived)' },
  ];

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
        title="কোর্স ম্যানেজমেন্ট (Courses)"
        subtitle="কোর্স তৈরি, সম্পাদনা, মূল্য নির্ধারণ, পাবলিশিং এবং আর্কাইভ পরিচালনা"
        onRefresh={fetchCourses}
        rightActions={
          <Link
            to="/admin/courses/new"
            className="inline-flex items-center space-x-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors shadow-xs whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন কোর্স যোগ করুন</span>
          </Link>
        }
      />

      {errorNotice && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorNotice}</span>
          </div>
          <button type="button" onClick={fetchCourses} className="font-bold underline cursor-pointer">
            পুনরায় চেষ্টা করুন
          </button>
        </div>
      )}

      {/* Search and Filter Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <label htmlFor="adminCourseSearch" className="sr-only">
              কোর্স খুঁজুন
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              id="adminCourseSearch"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="শিরোনাম, স্লাগ বা ক্যাটাগরি খুঁজুন..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>
      </div>

      {/* Course List */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">কোর্সের তালিকা লোড হচ্ছে...</div>
        ) : courses.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
            <h2 className="text-base font-bold text-slate-900">এই ফিল্টারে কোনো কোর্স পাওয়া যায়নি</h2>
            <p className="text-xs text-slate-500">নতুন কোর্স যোগ করুন অথবা ভিন্ন ফিল্টার নির্বাচন করুন।</p>
            <div className="pt-1">
              <Link
                to="/admin/courses/new"
                className="inline-flex items-center space-x-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                <span>নতুন কোর্স তৈরি করুন</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {courses.map((course) => {
              const isBusy = busyCourseId === course.id;
              const discountState = getCourseDiscountState(course);
              return (
                <div
                  key={course.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
                    <div className="w-full sm:w-32 shrink-0 rounded-xl overflow-hidden border border-slate-200">
                      <CourseThumbnail
                        imageUrl={course.imageUrl}
                        title={course.title}
                        slug={course.slug}
                        category={course.category}
                      />
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-slate-500">#{course.sortOrder}</span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="font-semibold text-slate-700">{course.category}</span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        {course.isArchived ? (
                          <span className="font-bold text-slate-600">আর্কাইভড (Archived)</span>
                        ) : course.isPublished ? (
                          <span className="font-bold text-emerald-700">প্রকাশিত (Published)</span>
                        ) : (
                          <span className="font-bold text-amber-700">অপ্রকাশিত (Draft)</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-baseline gap-2">
                        <h2 className="text-base sm:text-lg font-bold text-slate-900 font-display">
                          {course.title}
                        </h2>
                        <span className="text-xs font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                          /courses/{course.slug}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 line-clamp-2 max-w-2xl">
                        {course.shortDescription}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-0.5 tabular-nums">
                        {discountState.isActive && discountState.discountPrice !== null ? (
                          <span className="inline-flex items-center gap-2 text-xs">
                            <span className="text-slate-400 line-through font-semibold">
                              {formatBDT(discountState.regularPrice)}
                            </span>
                            <span className="font-bold text-emerald-700">
                              ডিসকাউন্ট: {formatBDT(discountState.discountPrice)}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                              {discountState.offerLabel} · {discountState.remaining.days}দ {discountState.remaining.hours}ঘ {discountState.remaining.minutes}মি
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-2 text-xs">
                            <span className="font-bold text-slate-900">
                              মূল্য: {formatBDT(discountState.regularPrice)}
                            </span>
                            {discountState.isScheduled && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                                অফার নির্ধারিত · শুরু হতে {discountState.untilStart.days}দ {discountState.untilStart.hours}ঘ
                              </span>
                            )}
                            {course.discountEnabled && discountState.isExpired && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-semibold">
                                অফার শেষ
                              </span>
                            )}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>তৈরি: {formatDate(course.createdAt)}</span>
                        </span>
                        <span>আপডেট: {formatDate(course.updatedAt)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {course.isPublished && !course.isArchived && (
                      <Link
                        to={`/courses/${encodeURIComponent(course.slug)}`}
                        className="inline-flex items-center space-x-1 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>দেখুন</span>
                      </Link>
                    )}

                    <Link
                      to={`/admin/courses/${encodeURIComponent(course.id)}/lessons`}
                      className="inline-flex items-center space-x-1 px-3 py-2 rounded-lg text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors whitespace-nowrap"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Manage Lessons</span>
                    </Link>

                    <Link
                      to={`/admin/courses/${encodeURIComponent(course.id)}/resources`}
                      className="inline-flex items-center space-x-1 px-3 py-2 rounded-lg text-xs font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 transition-colors whitespace-nowrap"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Manage Resources</span>
                    </Link>

                    <Link
                      to={`/admin/courses/${encodeURIComponent(course.id)}/edit`}
                      className="inline-flex items-center space-x-1 px-3 py-2 rounded-lg text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>সম্পাদনা</span>
                    </Link>

                    {!course.isArchived && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleTogglePublish(course)}
                        className={`inline-flex items-center space-x-1 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                          course.isPublished
                            ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                        }`}
                      >
                        {course.isPublished ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>আনপাবলিশ</span>
                          </>
                        ) : (
                          <>
                            <Globe className="w-3.5 h-3.5" />
                            <span>পাবলিশ করুন</span>
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleArchiveToggle(course)}
                      className={`inline-flex items-center space-x-1 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                        course.isArchived
                          ? 'bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100'
                          : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                      }`}
                    >
                      {course.isArchived ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>রিস্টোর করুন</span>
                        </>
                      ) : (
                        <>
                          <Archive className="w-3.5 h-3.5" />
                          <span>আর্কাইভ</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

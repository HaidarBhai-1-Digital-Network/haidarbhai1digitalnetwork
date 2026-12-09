/**
 * Protected Admin Course Lesson Management Page (/admin/courses/:id/lessons)
 * Haidar Bhai 1 Digital Network
 *
 * Security:
 * - Requires authenticated admin session (JWT Bearer / cookie verified on server).
 * - Manages lesson metadata & external HTTPS video links only; never exposes lessons publicly.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Plus,
  Edit3,
  Archive,
  RotateCcw,
  Globe,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Video,
  History,
  Save,
  X,
  FolderOpen,
} from 'lucide-react';
import { Link, useNavigate } from '../router.js';
import {
  CourseLesson,
  CourseLessonAuditEvent,
  LessonVideoProvider,
} from '../types/index.js';
import { formatDate } from '../utils/formatters.js';
import { AdminSubNav } from '../components/AdminSubNav.js';
import { getAdminToken, clearAdminToken } from '../utils/adminSession.js';

interface CourseSummary {
  id: string;
  slug: string;
  title: string;
  category: string;
}

type LessonTab = 'active' | 'archived' | 'audit';

const PROVIDER_LABELS: Record<LessonVideoProvider, string> = {
  youtube: 'YouTube Video',
  google_drive: 'Google Drive Video',
  vimeo: 'Vimeo',
  cloudflare: 'Cloudflare',
  mux: 'Mux',
  other: 'Other',
};

function validateClientLessonSourceUrl(
  provider: LessonVideoProvider,
  rawUrl: string
): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return provider === 'google_drive'
      ? 'Google Drive ভিডিও লিংক প্রদান করা আবশ্যক।'
      : 'YouTube ভিডিও লিংক প্রদান করা আবশ্যক।';
  }
  if (/[\s<>"'`]/.test(trimmed) || /<iframe|srcdoc|javascript:|data:/i.test(trimmed)) {
    return 'ভিডিও URL-এ ফাঁকা স্থান, HTML বা অকার্যকর কোড থাকতে পারবে না।';
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return 'সঠিক HTTPS ভিডিও লিংক প্রদান করুন।';
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) {
    return 'শুধুমাত্র নিরাপদ HTTPS (https://) ভিডিও লিংক গ্রহণযোগ্য।';
  }
  const host = parsed.hostname.toLowerCase();
  if (provider === 'youtube') {
    const allowedYt =
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtu.be' ||
      host === 'youtube-nocookie.com' ||
      host === 'www.youtube-nocookie.com';
    if (!allowedYt) {
      return 'YouTube সোর্সের জন্য বৈধ YouTube HTTPS লিংক দিন (Google Drive বা অন্য ডোমেইন নয়)।';
    }
  } else if (provider === 'google_drive') {
    const allowedDrive =
      host === 'drive.google.com' ||
      host.endsWith('.drive.google.com') ||
      host === 'docs.google.com' ||
      host.endsWith('.docs.google.com');
    const hasPathOrQuery =
      (parsed.pathname && parsed.pathname !== '/') || Boolean(parsed.search && parsed.search.length > 1);
    if (!allowedDrive || !hasPathOrQuery) {
      return 'Google Drive সোর্সের জন্য বৈধ Google Drive বা Google Docs HTTPS লিংক দিন (YouTube বা অন্য ডোমেইন নয়)।';
    }
  }
  return null;
}

const AUDIT_ACTION_LABELS: Record<CourseLessonAuditEvent['action'], string> = {
  lesson_created: 'লেসন তৈরি',
  lesson_updated: 'লেসন আপডেট',
  lesson_archived: 'লেসন আর্কাইভ',
  lesson_restored: 'লেসন রিস্টোর',
  lesson_published: 'লেসন প্রকাশ (Published)',
  lesson_unpublished: 'লেসন অপ্রকাশিত (Unpublished)',
  lesson_reordered: 'লেসন ক্রম পরিবর্তন',
};

export const AdminCourseLessonsPage: React.FC<{ courseIdOrSlug: string }> = ({
  courseIdOrSlug,
}) => {
  const navigate = useNavigate();

  const [course, setCourse] = useState<CourseSummary | null>(null);
  const [activeLessons, setActiveLessons] = useState<CourseLesson[]>([]);
  const [archivedLessons, setArchivedLessons] = useState<CourseLesson[]>([]);
  const [auditEvents, setAuditEvents] = useState<CourseLessonAuditEvent[]>([]);
  const [activeTab, setActiveTab] = useState<LessonTab>('active');

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [errorNotice, setErrorNotice] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Form state (create / edit)
  const [showForm, setShowForm] = useState(false);
  const [editingLesson, setEditingLesson] = useState<CourseLesson | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [videoProvider, setVideoProvider] = useState<LessonVideoProvider>('youtube');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [googleDriveUrl, setGoogleDriveUrl] = useState('');
  const [legacyVideoUrl, setLegacyVideoUrl] = useState('');
  const [sortOrder, setSortOrder] = useState('1');
  const [isPublished, setIsPublished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const getAuthToken = () => getAdminToken();

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorNotice('');
    const token = getAuthToken();

    if (!token) {
      navigate('/admin/login');
      return;
    }

    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    };

    try {
      const [activeRes, archivedRes, auditRes] = await Promise.all([
        fetch(`/api/admin/courses/${encodeURIComponent(courseIdOrSlug)}/lessons`, { headers }),
        fetch(
          `/api/admin/courses/${encodeURIComponent(courseIdOrSlug)}/lessons?filter=archived`,
          { headers }
        ),
        fetch(`/api/admin/courses/${encodeURIComponent(courseIdOrSlug)}/lessons/audit`, {
          headers,
        }),
      ]);

      if (activeRes.status === 401 || activeRes.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const activeData = await activeRes.json().catch(() => ({}));
      const archivedData = await archivedRes.json().catch(() => ({}));
      const auditData = await auditRes.json().catch(() => ({}));

      if (!activeRes.ok) {
        setErrorNotice(activeData.error || 'লেসন তালিকা লোড করতে সমস্যা হয়েছে।');
        setLoading(false);
        return;
      }

      setCourse(activeData.course || null);
      setActiveLessons(Array.isArray(activeData.lessons) ? activeData.lessons : []);
      setArchivedLessons(Array.isArray(archivedData.lessons) ? archivedData.lessons : []);
      setAuditEvents(Array.isArray(auditData.events) ? auditData.events : []);
    } catch {
      setErrorNotice('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন। পুনরায় চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  }, [courseIdOrSlug, navigate]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreateForm = () => {
    const nextOrder =
      activeLessons.length > 0
        ? Math.max(...activeLessons.map((l) => l.sortOrder)) + 1
        : 1;
    setEditingLesson(null);
    setTitle('');
    setDescription('');
    setVideoProvider('youtube');
    setYoutubeUrl('');
    setGoogleDriveUrl('');
    setLegacyVideoUrl('');
    setSortOrder(String(nextOrder));
    setIsPublished(false);
    setFieldErrors({});
    setErrorNotice('');
    setSuccessMessage('');
    setShowForm(true);
  };

  const openEditForm = (lesson: CourseLesson) => {
    setEditingLesson(lesson);
    setTitle(lesson.title);
    setDescription(lesson.description || '');
    setVideoProvider(lesson.videoProvider);
    if (lesson.videoProvider === 'youtube') {
      setYoutubeUrl(lesson.videoUrl);
      setGoogleDriveUrl('');
      setLegacyVideoUrl('');
    } else if (lesson.videoProvider === 'google_drive') {
      setGoogleDriveUrl(lesson.videoUrl);
      setYoutubeUrl('');
      setLegacyVideoUrl('');
    } else {
      setYoutubeUrl('');
      setGoogleDriveUrl('');
      setLegacyVideoUrl(lesson.videoUrl);
    }
    setSortOrder(String(lesson.sortOrder));
    setIsPublished(Boolean(lesson.isPublished));
    setFieldErrors({});
    setErrorNotice('');
    setSuccessMessage('');
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingLesson(null);
    setFieldErrors({});
  };

  const selectVideoSource = (source: 'youtube' | 'google_drive') => {
    setVideoProvider(source);
    setFieldErrors((prev) => {
      if (!prev.videoUrl && !prev.videoProvider) return prev;
      const next = { ...prev };
      delete next.videoUrl;
      delete next.videoProvider;
      return next;
    });
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setErrorNotice('');
    setSuccessMessage('');

    const activeVideoUrl =
      videoProvider === 'youtube'
        ? youtubeUrl.trim()
        : videoProvider === 'google_drive'
        ? googleDriveUrl.trim()
        : legacyVideoUrl.trim();

    if (videoProvider === 'youtube' || videoProvider === 'google_drive') {
      const urlErr = validateClientLessonSourceUrl(videoProvider, activeVideoUrl);
      if (urlErr) {
        setFieldErrors({ videoUrl: urlErr });
        setErrorNotice(urlErr);
        return;
      }
    }

    setSaving(true);
    const token = getAuthToken();
    const targetCourseId = course?.id || courseIdOrSlug;
    const endpoint = editingLesson
      ? `/api/admin/lessons/${encodeURIComponent(editingLesson.id)}`
      : `/api/admin/courses/${encodeURIComponent(targetCourseId)}/lessons`;
    const method = editingLesson ? 'PUT' : 'POST';

    try {
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          courseId: targetCourseId,
          title,
          description,
          videoProvider,
          videoUrl: activeVideoUrl,
          sortOrder: sortOrder === '' ? '' : Number(sortOrder),
          isPublished,
        }),
      });

      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        if (data.errors) setFieldErrors(data.errors);
        setErrorNotice(data.error || 'লেসন সংরক্ষণ করা যায়নি।');
        setSaving(false);
        return;
      }

      setSuccessMessage(
        editingLesson
          ? 'লেসন সফলভাবে আপডেট করা হয়েছে।'
          : 'নতুন লেসন সফলভাবে যুক্ত করা হয়েছে।'
      );
      setShowForm(false);
      setEditingLesson(null);
      await loadAll();
    } catch {
      setErrorNotice('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন। পুনরায় চেষ্টা করুন।');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (lesson: CourseLesson) => {
    setBusyId(lesson.id);
    setErrorNotice('');
    setSuccessMessage('');
    const token = getAuthToken();

    try {
      const res = await fetch(`/api/admin/lessons/${encodeURIComponent(lesson.id)}/publish`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isPublished: !lesson.isPublished }),
      });

      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorNotice(data.error || 'পাবলিশ স্ট্যাটাস পরিবর্তন করা যায়নি।');
      } else {
        setSuccessMessage(
          data.lesson?.isPublished
            ? 'লেসনটি পাবলিশড হিসেবে চিহ্নিত হয়েছে।'
            : 'লেসনটি আনপাবলিশ করা হয়েছে।'
        );
        await loadAll();
      }
    } catch {
      setErrorNotice('সার্ভারে সংযোগ সমস্যা হয়েছে।');
    } finally {
      setBusyId(null);
    }
  };

  const handleArchiveOrRestore = async (
    lesson: CourseLesson,
    action: 'archive' | 'restore'
  ) => {
    setBusyId(lesson.id);
    setErrorNotice('');
    setSuccessMessage('');
    const token = getAuthToken();

    try {
      const res = await fetch(
        `/api/admin/lessons/${encodeURIComponent(lesson.id)}/${action}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorNotice(data.error || 'অপারেশনটি সম্পন্ন করা যায়নি।');
      } else {
        setSuccessMessage(
          action === 'archive'
            ? 'লেসনটি আর্কাইভ করা হয়েছে (সক্রিয় তালিকা থেকে সরানো হয়েছে)।'
            : 'লেসনটি আর্কাইভ থেকে পুনরুদ্ধার করা হয়েছে।'
        );
        await loadAll();
      }
    } catch {
      setErrorNotice('সার্ভারে সংযোগ সমস্যা হয়েছে।');
    } finally {
      setBusyId(null);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= activeLessons.length) return;

    const reordered = [...activeLessons];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setReordering(true);
    setErrorNotice('');
    setSuccessMessage('');
    const token = getAuthToken();
    const targetCourseId = course?.id || courseIdOrSlug;

    try {
      const res = await fetch(
        `/api/admin/courses/${encodeURIComponent(targetCourseId)}/lessons/reorder`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            orderedLessonIds: reordered.map((l) => l.id),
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
        setErrorNotice(data.error || 'লেসন ক্রম পরিবর্তন করা যায়নি।');
      } else {
        setSuccessMessage('লেসনের ক্রমিক অবস্থান সফলভাবে আপডেট হয়েছে।');
        await loadAll();
      }
    } catch {
      setErrorNotice('সার্ভারে সংযোগ সমস্যা হয়েছে।');
    } finally {
      setReordering(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <AdminSubNav
        title={course ? `${course.title} — লেসন ম্যানেজমেন্ট` : 'কোর্স লেসন ম্যানেজমেন্ট'}
        subtitle={
          course
            ? `কোর্স আইডি: ${course.id} · বাহ্যিক ভিডিও মেটাডাটা ও ক্রম ব্যবস্থাপনা (অ্যাডমিন প্যানেল)`
            : 'কোর্সের লেসন ও বাহ্যিক ভিডিও লিংক পরিচালনা'
        }
        onRefresh={loadAll}
        rightActions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/admin/courses"
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>সব কোর্স</span>
            </Link>
            <Link
              to={`/admin/courses/${encodeURIComponent(course?.id || courseIdOrSlug)}/resources`}
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors whitespace-nowrap"
            >
              <FolderOpen className="w-4 h-4" />
              <span>Manage Resources</span>
            </Link>
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center space-x-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors shadow-xs whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>নতুন লেসন যোগ করুন</span>
            </button>
          </div>
        }
      />

      {errorNotice && (
        <div
          role="alert"
          className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-800 flex items-center justify-between gap-3"
        >
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorNotice('')}
            className="text-rose-700 hover:text-rose-900 text-xs font-bold cursor-pointer"
          >
            বন্ধ করুন
          </button>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs sm:text-sm text-emerald-800 flex items-center justify-between gap-3"
        >
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage('')}
            className="text-emerald-700 hover:text-emerald-900 text-xs font-bold cursor-pointer"
          >
            ঠিক আছে
          </button>
        </div>
      )}

      {/* Create / Edit Lesson Form */}
      {showForm && (
        <div className="bg-white rounded-2xl border border-emerald-200 shadow-xs p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                {editingLesson ? `লেসন সম্পাদনা: ${editingLesson.title}` : 'নতুন লেসন যোগ করুন'}
              </h2>
              <p className="text-xs text-slate-500">
                ভিডিও ফাইল আপলোড নয়; শুধুমাত্র বাহ্যিক ভিডিও প্ল্যাটফর্মের নিরাপদ HTTPS লিংক ও মেটাডাটা সংরক্ষিত হবে।
              </p>
            </div>
            <button
              type="button"
              onClick={closeForm}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
              aria-label="ফর্ম বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveLesson} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-8">
                <label
                  htmlFor="lessonTitle"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  লেসনের শিরোনাম (Title) *
                </label>
                <input
                  id="lessonTitle"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={150}
                  placeholder="উদাহরণ: মডিউল ১ - ডিজিটাল মার্কেটিং পরিচিতি"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {fieldErrors.title && (
                  <p className="text-xs text-rose-600 mt-1">{fieldErrors.title}</p>
                )}
              </div>

              <div className="sm:col-span-4">
                <label
                  htmlFor="lessonSortOrder"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  ক্রমিক নম্বর (Serial Order) *
                </label>
                <input
                  id="lessonSortOrder"
                  type="number"
                  min="1"
                  max="99999"
                  step="1"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {fieldErrors.sortOrder && (
                  <p className="text-xs text-rose-600 mt-1">{fieldErrors.sortOrder}</p>
                )}
              </div>
            </div>

            {/* Two Separate Video-Source Sections: 1. YouTube Video & 2. Google Drive Video */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="block text-xs font-bold text-slate-700">
                  ভিডিও সোর্স নির্বাচন করুন (১টি সোর্স বেছে নিয়ে লিংক দিন) *
                </span>
                {fieldErrors.videoProvider && (
                  <p className="text-xs text-rose-600">{fieldErrors.videoProvider}</p>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Section 1: YouTube Video */}
                <div
                  onClick={() => selectVideoSource('youtube')}
                  className={`rounded-2xl border p-4 space-y-3 transition-colors cursor-pointer ${
                    videoProvider === 'youtube'
                      ? 'border-emerald-500 bg-emerald-50/40 ring-1 ring-emerald-500'
                      : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
                  }`}
                >
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <div className="flex items-center space-x-2.5">
                      <input
                        type="radio"
                        name="lessonVideoSource"
                        value="youtube"
                        checked={videoProvider === 'youtube'}
                        onChange={() => selectVideoSource('youtube')}
                        className="text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="text-sm font-bold text-slate-900">1. YouTube Video</span>
                    </div>
                    {videoProvider === 'youtube' && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
                        নির্বাচিত
                      </span>
                    )}
                  </label>

                  <div>
                    <label
                      htmlFor="lessonYoutubeUrl"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      YouTube ভিডিও HTTPS লিংক *
                    </label>
                    <input
                      id="lessonYoutubeUrl"
                      type="url"
                      value={youtubeUrl}
                      onFocus={() => selectVideoSource('youtube')}
                      onChange={(e) => {
                        selectVideoSource('youtube');
                        setYoutubeUrl(e.target.value);
                      }}
                      maxLength={1000}
                      placeholder="https://www.youtube.com/watch?v=... বা https://youtu.be/..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      শুধুমাত্র বৈধ YouTube HTTPS লিংক (youtube.com বা youtu.be)। নিরাপদ এমবেডেড YouTube প্লেয়ারে চলবে।
                    </p>
                    {videoProvider === 'youtube' && fieldErrors.videoUrl && (
                      <p className="text-xs text-rose-600 mt-1">{fieldErrors.videoUrl}</p>
                    )}
                  </div>
                </div>

                {/* Section 2: Google Drive Video */}
                <div
                  onClick={() => selectVideoSource('google_drive')}
                  className={`rounded-2xl border p-4 space-y-3 transition-colors cursor-pointer ${
                    videoProvider === 'google_drive'
                      ? 'border-indigo-500 bg-indigo-50/40 ring-1 ring-indigo-500'
                      : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
                  }`}
                >
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <div className="flex items-center space-x-2.5">
                      <input
                        type="radio"
                        name="lessonVideoSource"
                        value="google_drive"
                        checked={videoProvider === 'google_drive'}
                        onChange={() => selectVideoSource('google_drive')}
                        className="text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="text-sm font-bold text-slate-900">2. Google Drive Video</span>
                    </div>
                    {videoProvider === 'google_drive' && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 border border-indigo-200">
                        নির্বাচিত
                      </span>
                    )}
                  </label>

                  <div>
                    <label
                      htmlFor="lessonGoogleDriveUrl"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Google Drive ভিডিও HTTPS লিংক *
                    </label>
                    <input
                      id="lessonGoogleDriveUrl"
                      type="url"
                      value={googleDriveUrl}
                      onFocus={() => selectVideoSource('google_drive')}
                      onChange={(e) => {
                        selectVideoSource('google_drive');
                        setGoogleDriveUrl(e.target.value);
                      }}
                      maxLength={1000}
                      placeholder="https://drive.google.com/file/d/.../view"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      শুধুমাত্র drive.google.com বা docs.google.com HTTPS লিংক। শেয়ারিং অনুমতি থাকলে প্রিভিউ প্লেয়ারে চলবে; নতুবা নিরাপদ &ldquo;ভিডিও দেখুন&rdquo; অপশন দেখাবে।
                    </p>
                    {videoProvider === 'google_drive' && fieldErrors.videoUrl && (
                      <p className="text-xs text-rose-600 mt-1">{fieldErrors.videoUrl}</p>
                    )}
                  </div>
                </div>
              </div>

              {videoProvider !== 'youtube' && videoProvider !== 'google_drive' && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                  <p className="font-semibold">
                    পূর্ববর্তী লিগেসি সোর্স ({PROVIDER_LABELS[videoProvider] || videoProvider}) সক্রিয় রয়েছে। উপরের YouTube বা Google Drive সেকশন বেছে নিয়ে নতুন সোর্সে পরিবর্তন করতে পারেন।
                  </p>
                  <input
                    type="url"
                    value={legacyVideoUrl}
                    onChange={(e) => setLegacyVideoUrl(e.target.value)}
                    maxLength={1000}
                    className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-xs font-mono text-slate-900"
                  />
                  {fieldErrors.videoUrl && (
                    <p className="text-xs text-rose-600">{fieldErrors.videoUrl}</p>
                  )}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="lessonDescription"
                  className="block text-xs font-bold text-slate-700"
                >
                  লেসনের বিবরণ (ঐচ্ছিক)
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {description.length}/2000
                </span>
              </div>
              <textarea
                id="lessonDescription"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={2000}
                placeholder="এই লেসনে কী শেখানো হয়েছে তার সংক্ষিপ্ত নোট..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {fieldErrors.description && (
                <p className="text-xs text-rose-600 mt-1">{fieldErrors.description}</p>
              )}
            </div>

            <label className="flex items-start space-x-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                disabled={Boolean(editingLesson?.isArchived)}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <div>
                <span className="font-bold text-slate-800 block">
                  লেসনটি পাবলিশড হিসেবে চিহ্নিত করুন (Published)
                </span>
                <span className="text-slate-500">
                  আর্কাইভ করা লেসন পাবলিশ করা যাবে না। পাবলিক সাইটে এখনো কোনো লেসন বা ভিডিও দেখানো হয় না।
                </span>
              </div>
            </label>
            {fieldErrors.isPublished && (
              <p className="text-xs text-rose-600">{fieldErrors.isPublished}</p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center space-x-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-bold cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{editingLesson ? 'পরিবর্তন সংরক্ষণ করুন' : 'লেসন সংরক্ষণ করুন'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'active'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            সক্রিয় লেসনসমূহ ({activeLessons.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('archived')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'archived'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            আর্কাইভড ({archivedLessons.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center space-x-1 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>অ্যাডমিন অডিট লগ ({auditEvents.length})</span>
          </button>
        </div>
      </div>

      {/* Content Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center space-y-2 text-sm text-slate-500">
            <Loader2 className="w-7 h-7 animate-spin text-emerald-600 mx-auto" />
            <p>লেসন তথ্য লোড হচ্ছে...</p>
          </div>
        ) : activeTab === 'active' ? (
          activeLessons.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <Video className="w-10 h-10 text-slate-400 mx-auto" />
              <h2 className="text-base font-bold text-slate-900">
                এই কোর্সে এখনো কোনো সক্রিয় লেসন নেই
              </h2>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                কোর্সের জন্য বাহ্যিক ভিডিও লিংকসহ প্রথম লেসনটি যোগ করতে উপরের বাটনে ক্লিক করুন।
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>নতুন লেসন যোগ করুন</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {activeLessons.map((lesson, idx) => {
                const isBusy = busyId === lesson.id || reordering;
                const providerName = PROVIDER_LABELS[lesson.videoProvider] || lesson.videoProvider;
                return (
                  <div
                    key={lesson.id}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <h3 className="text-base font-bold text-slate-900">
                        {lesson.sortOrder}. {lesson.title}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span>
                          Provider:{' '}
                          <strong className="text-slate-800">{providerName}</strong>
                        </span>
                        <span>
                          Status:{' '}
                          {lesson.isPublished ? (
                            <strong className="text-emerald-700">Published</strong>
                          ) : (
                            <strong className="text-amber-700">Unpublished</strong>
                          )}
                        </span>
                        <span className="text-[11px] font-mono text-slate-400 truncate max-w-sm">
                          {lesson.videoUrl}
                        </span>
                      </div>

                      {lesson.description && (
                        <p className="text-xs text-slate-600 max-w-2xl line-clamp-2">
                          {lesson.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEditForm(lesson)}
                        className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy || idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                        <span>Move Up</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy || idx === activeLessons.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                        <span>Move Down</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleTogglePublish(lesson)}
                        className={`inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer ${
                          lesson.isPublished
                            ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                        }`}
                      >
                        {lesson.isPublished ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Unpublish</span>
                          </>
                        ) : (
                          <>
                            <Globe className="w-3.5 h-3.5" />
                            <span>Publish</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleArchiveOrRestore(lesson, 'archive')}
                        className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Archive</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : activeTab === 'archived' ? (
          archivedLessons.length === 0 ? (
            <div className="p-12 text-center space-y-2 text-sm text-slate-500">
              <Archive className="w-9 h-9 text-slate-400 mx-auto" />
              <p className="font-semibold text-slate-700">কোনো আর্কাইভ করা লেসন নেই</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {archivedLessons.map((lesson) => {
                const isBusy = busyId === lesson.id;
                const providerName = PROVIDER_LABELS[lesson.videoProvider] || lesson.videoProvider;
                return (
                  <div
                    key={lesson.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/50"
                  >
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-slate-700">
                        {lesson.sortOrder}. {lesson.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span>Provider: {providerName}</span>
                        <span>Status: Archived (Unpublished)</span>
                        <span>আপডেট: {formatDate(lesson.updatedAt)}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleArchiveOrRestore(lesson, 'restore')}
                      className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )
        ) : auditEvents.length === 0 ? (
          <div className="p-12 text-center space-y-2 text-sm text-slate-500">
            <History className="w-9 h-9 text-slate-400 mx-auto" />
            <p className="font-semibold text-slate-700">এখনো কোনো অডিট ইভেন্ট রেকর্ড হয়নি</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {auditEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <span className="font-bold text-slate-900">
                    {AUDIT_ACTION_LABELS[ev.action] || ev.action}
                  </span>
                  <div className="text-slate-600">
                    লেসন আইডি: <span className="font-mono">{ev.lessonId}</span> · অ্যাডমিন:{' '}
                    <span>{ev.actorEmail}</span>
                  </div>
                </div>
                <span className="text-slate-500 tabular-nums shrink-0">
                  {formatDate(ev.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

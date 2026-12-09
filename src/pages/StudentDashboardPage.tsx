/**
 * Protected Student Dashboard (/student & /student/courses)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  GraduationCap,
  Lock,
  Unlock,
  PlayCircle,
  BookOpen,
  LogOut,
  ShoppingCart,
  Eye,
  BellRing,
  Loader2,
  AlertTriangle,
  LogIn,
  FolderOpen,
  Download,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  FileText,
  LifeBuoy,
} from 'lucide-react';
import { Link, useNavigate } from '../router.js';
import {
  StudentProfile,
  StudentUnlockedCourseSummary,
  StudentLockedCourseSummary,
  StudentCourseResourceItem,
} from '../types/index.js';
import { getStudentAuthHeaders, clearStudentToken } from '../utils/studentSession.js';
import { CourseThumbnail } from '../components/CourseThumbnail.js';
import {
  formatBDT,
  formatFileSize,
  getStudentResourceButtonLabel,
  isSafeExternalResourceHref,
  isSafeExternalSupportBoxHref,
  isStudentResourceAvailable,
  RESOURCE_TYPE_SHORT_LABELS,
  sortStudentCoursesDeterministic,
} from '../utils/formatters.js';

export const StudentDashboardPage: React.FC = () => {
  const navigate = useNavigate();

  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [unlockedCourses, setUnlockedCourses] = useState<StudentUnlockedCourseSummary[]>([]);
  const [lockedCourses, setLockedCourses] = useState<StudentLockedCourseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [supportBoxUrl, setSupportBoxUrl] = useState<string | null>(null);

  // Collapsible per-card resource drawer (collapsed by default)
  const [expandedResourcesByCourse, setExpandedResourcesByCourse] = useState<Record<string, boolean>>({});
  const [downloadingResourceId, setDownloadingResourceId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setAuthError('');
    setDownloadError('');
    try {
      const res = await fetch('/api/student/courses', {
        headers: getStudentAuthHeaders(),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          clearStudentToken();
        }
        setAuthError(
          data.error ||
            'স্যার, প্রথমে আপনি যে কোর্সটি করতে চান সেটি নির্বাচন করুন। কোর্সের পেমেন্ট সফল হওয়ার পরে আপনি সাইন আপ অথবা লগইন করে Student Dashboard-এ যেতে পারবেন।'
        );
        setStudent(null);
        setSupportBoxUrl(null);
      } else {
        setStudent(data.student || null);
        setUnlockedCourses(Array.isArray(data.unlockedCourses) ? data.unlockedCourses : []);
        setLockedCourses(Array.isArray(data.lockedCourses) ? data.lockedCourses : []);
        const rawSupportUrl = typeof data.supportBoxUrl === 'string' ? data.supportBoxUrl : '';
        setSupportBoxUrl(isSafeExternalSupportBoxHref(rawSupportUrl) ? rawSupportUrl : null);
      }
    } catch {
      setAuthError('সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।');
      setSupportBoxUrl(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const sortedUnlockedCourses = useMemo(
    () => sortStudentCoursesDeterministic(unlockedCourses),
    [unlockedCourses]
  );

  const toggleCourseResources = (courseId: string) => {
    setExpandedResourcesByCourse((prev) => ({
      ...prev,
      [courseId]: !prev[courseId],
    }));
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/student/logout', { method: 'POST', credentials: 'include' });
    } catch {
      // ignore network error on logout
    }
    clearStudentToken();
    navigate('/');
  };

  const recordExternalResourceAccess = (targetCourseId: string, resItem: StudentCourseResourceItem) => {
    try {
      fetch(
        `/api/student/courses/${encodeURIComponent(targetCourseId)}/resources/${encodeURIComponent(
          resItem.id
        )}/download?mode=authorize`,
        {
          headers: getStudentAuthHeaders(),
          credentials: 'include',
          keepalive: true,
        }
      ).catch(() => {});
    } catch {
      // ignore non-blocking audit failures
    }
  };

  const handleProtectedFileDownload = async (
    targetCourseId: string,
    resItem: StudentCourseResourceItem
  ) => {
    setDownloadingResourceId(resItem.id);
    setDownloadError('');
    try {
      const res = await fetch(
        `/api/student/courses/${encodeURIComponent(targetCourseId)}/resources/${encodeURIComponent(
          resItem.id
        )}/download?mode=authorize`,
        {
          headers: {
            ...getStudentAuthHeaders(),
            Accept: 'application/json',
          },
          credentials: 'include',
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.downloadUrl) {
        setDownloadError(data.error || 'রিসোর্স ফাইলটি ডাউনলোড করা যায়নি। পুনরায় চেষ্টা করুন।');
        return;
      }

      const link = document.createElement('a');
      link.href = data.downloadUrl;
      link.download = data.fileName || resItem.originalFileName || resItem.title || 'resource';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      setDownloadError('ফাইল ডাউনলোড অনুরোধ ব্যর্থ হয়েছে। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।');
    } finally {
      setDownloadingResourceId(null);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center" role="status" aria-live="polite">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-10 space-y-3">
          <Loader2 className="w-10 h-10 animate-spin text-emerald-600 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">আপনার স্টুডেন্ট ড্যাশবোর্ড লোড হচ্ছে...</p>
        </div>
      </div>
    );
  }

  if (authError || !student) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-8 space-y-5">
          <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-slate-900">Student Dashboard অ্যাক্সেস</h1>
            <p className="text-sm text-slate-700 leading-relaxed font-medium">
              {authError ||
                'স্যার, প্রথমে আপনি যে কোর্সটি করতে চান সেটি নির্বাচন করুন। কোর্সের পেমেন্ট সফল হওয়ার পরে আপনি সাইন আপ অথবা লগইন করে Student Dashboard-এ যেতে পারবেন।'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              to="/#courses"
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 px-4 rounded-xl text-sm transition-colors flex items-center justify-center space-x-2"
            >
              <BookOpen className="w-4 h-4" />
              <span>কোর্স নির্বাচন করুন</span>
            </Link>
            <Link
              to="/student/login"
              className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold py-3 px-4 rounded-xl text-sm transition-colors flex items-center justify-center space-x-2"
            >
              <LogIn className="w-4 h-4" />
              <span>লগইন করুন</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const hasSingleUnlocked = sortedUnlockedCourses.length === 1;
  const hasSingleLocked = lockedCourses.length === 1;
  const canAccessSupportBox =
    sortedUnlockedCourses.length > 0 &&
    Boolean(supportBoxUrl) &&
    isSafeExternalSupportBoxHref(supportBoxUrl);

  return (
    <div className="w-full overflow-x-hidden">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10">
        {/* Student Profile Header */}
        <div className="bg-gradient-to-r from-slate-900 to-emerald-950 rounded-3xl p-6 sm:p-8 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <GraduationCap className="w-8 h-8 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-300">Student Dashboard</p>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">
                স্বাগতম, {student.fullName}
              </h1>
              <p className="text-xs text-slate-300 mt-0.5">
                অ্যাকাউন্ট: {student.emailMasked} • সক্রিয় কোর্স: {sortedUnlockedCourses.length} টি
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {canAccessSupportBox && supportBoxUrl && (
              <a
                href={supportBoxUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-support-box-link="true"
                aria-label="হেল্প সেন্টার বা সাপোর্ট বক্সে যান"
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-bold transition-colors inline-flex items-center space-x-1.5 whitespace-nowrap shadow-xs"
              >
                <LifeBuoy className="w-4 h-4" />
                <span>সাপোর্ট বক্স</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>
            )}
            <Link
              to="/#courses"
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
            >
              সব কোর্স দেখুন
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-rose-100 text-xs sm:text-sm font-semibold transition-colors inline-flex items-center space-x-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>লগআউট</span>
            </button>
          </div>
        </div>

        {downloadError && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold flex items-center gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{downloadError}</span>
          </div>
        )}

        {/* Unlocked Enrolled Courses */}
        <section aria-labelledby="unlocked-courses-heading" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 id="unlocked-courses-heading" className="text-xl sm:text-2xl font-extrabold text-slate-900">
                আমার আনলক করা কোর্সসমূহ
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                ক্লাস দেখতে পছন্দের আনলক করা কোর্সের “ক্লাস দেখুন” বাটনে ক্লিক করুন।
              </p>
            </div>
            {sortedUnlockedCourses.length >= 2 && (
              <p className="md:hidden text-[11px] font-semibold text-emerald-700">
                বাম-ডানে সোয়াইপ করে সব কোর্স দেখুন →
              </p>
            )}
          </div>

          {sortedUnlockedCourses.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-700">
                বর্তমানে কোনো সক্রিয় আনলক করা কোর্স নেই।
              </p>
              <Link
                to="/#courses"
                className="inline-flex items-center space-x-1.5 px-5 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl text-xs sm:text-sm"
              >
                <span>কোর্স নির্বাচন করুন</span>
              </Link>
            </div>
          ) : (
            <div
              data-course-layout={hasSingleUnlocked ? 'single-centered' : 'grid-carousel'}
              className={
                hasSingleUnlocked
                  ? 'max-w-md mx-auto w-full'
                  : 'flex md:grid overflow-x-auto md:overflow-visible snap-x snap-mandatory gap-4 md:gap-6 pb-3 md:pb-0 -mx-4 px-4 md:mx-0 md:px-0 md:grid-cols-2 lg:grid-cols-3 scroll-smooth'
              }
            >
              {sortedUnlockedCourses.map((course) => {
                const courseResources = (
                  Array.isArray(course.publishedResources) ? course.publishedResources : []
                ).filter((item) => isStudentResourceAvailable(item));
                const isResourcesExpanded = Boolean(expandedResourcesByCourse[course.id]);
                const resourcePanelId = `course-resources-panel-${course.id}`;

                return (
                  <article
                    key={course.id}
                    data-unlocked-course-id={course.id}
                    className={`bg-white rounded-2xl border border-emerald-200 shadow-xs overflow-hidden flex flex-col justify-between ${
                      hasSingleUnlocked
                        ? 'w-full'
                        : 'shrink-0 w-[85vw] max-w-[340px] md:w-auto md:max-w-none snap-center'
                    }`}
                  >
                    <div>
                      <CourseThumbnail
                        imageUrl={course.imageUrl}
                        title={course.title}
                        slug={course.slug}
                        category={course.category}
                      />
                      <div className="p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-emerald-700 truncate">{course.category}</span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold whitespace-nowrap">
                            <Unlock className="w-3 h-3" />
                            <span>আনলক করা</span>
                          </span>
                        </div>

                        <h3 className="text-lg font-bold text-slate-900 font-display leading-snug">
                          {course.title}
                        </h3>
                        <p className="text-xs text-slate-600 line-clamp-2">{course.shortDescription}</p>

                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between text-slate-600">
                            <span>প্রকাশিত ক্লাস:</span>
                            <span className="font-bold text-slate-900">{course.publishedLessonCount} টি</span>
                          </div>
                          <div className="flex items-center justify-between text-slate-600">
                            <span>প্রকাশিত রিসোর্স:</span>
                            <span className="font-bold text-indigo-800">{courseResources.length} টি</span>
                          </div>
                          {course.latestLessonTitle && (
                            <div className="flex items-center gap-1.5 text-emerald-800 font-semibold pt-1 border-t border-slate-200">
                              <BellRing className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span className="truncate">
                                {course.hasNewLesson ? 'নতুন ক্লাস: ' : 'সর্বশেষ: '}
                                {course.latestLessonTitle}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Collapsible Resource Drawer (Collapsed by default) */}
                        <div className="bg-indigo-50/50 border border-indigo-200/80 rounded-xl overflow-hidden">
                          <button
                            type="button"
                            aria-expanded={isResourcesExpanded}
                            aria-controls={resourcePanelId}
                            onClick={() => toggleCourseResources(course.id)}
                            className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-indigo-100/60 transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-950">
                              <FolderOpen className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                              <span>রিসোর্স দেখুন ({courseResources.length})</span>
                            </span>
                            {isResourcesExpanded ? (
                              <ChevronUp className="w-4 h-4 text-indigo-700 shrink-0" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-indigo-700 shrink-0" />
                            )}
                          </button>

                          {isResourcesExpanded && (
                            <div
                              id={resourcePanelId}
                              aria-label={`${course.title} রিসোর্সসমূহ`}
                              className="px-3 pb-3 pt-1 border-t border-indigo-200/60 space-y-2 max-h-64 overflow-y-auto"
                            >
                              {courseResources.length === 0 ? (
                                <p className="text-[11px] text-slate-500 py-1">
                                  এখনো কোনো প্রকাশিত রিসোর্স যুক্ত করা হয়নি।
                                </p>
                              ) : (
                                courseResources.map((resItem) => {
                                  const shortTypeLabel =
                                    RESOURCE_TYPE_SHORT_LABELS[resItem.resourceType] || resItem.resourceType;
                                  const actionLabel = getStudentResourceButtonLabel(resItem);
                                  const isDownloadLabel = actionLabel === 'ডাউনলোড করুন';
                                  const isStoredFile = Boolean(resItem.hasStoredFile);
                                  const isBusyDownloading = downloadingResourceId === resItem.id;

                                  return (
                                    <div
                                      key={resItem.id}
                                      className="bg-white rounded-lg border border-indigo-100 p-2.5 space-y-1.5"
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <p className="text-xs font-bold text-slate-900 leading-snug">
                                          {resItem.title}
                                        </p>
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 shrink-0">
                                          {shortTypeLabel}
                                        </span>
                                      </div>

                                      {(resItem.lessonTitleSnapshot || resItem.fileSize > 0) && (
                                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                                          {resItem.lessonTitleSnapshot && (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                                              <FileText className="w-2.5 h-2.5" />
                                              <span className="truncate max-w-[160px]">
                                                {resItem.lessonTitleSnapshot}
                                              </span>
                                            </span>
                                          )}
                                          {resItem.fileSize > 0 && (
                                            <span className="font-mono">{formatFileSize(resItem.fileSize)}</span>
                                          )}
                                        </div>
                                      )}

                                      {resItem.description && (
                                        <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2">
                                          {resItem.description}
                                        </p>
                                      )}

                                      <div className="pt-1">
                                        {isStoredFile ? (
                                          <button
                                            type="button"
                                            disabled={isBusyDownloading}
                                            onClick={() => handleProtectedFileDownload(course.id, resItem)}
                                            className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                          >
                                            {isBusyDownloading ? (
                                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            ) : (
                                              <Download className="w-3.5 h-3.5" />
                                            )}
                                            <span>{isBusyDownloading ? 'প্রস্তুত হচ্ছে...' : 'ডাউনলোড করুন'}</span>
                                          </button>
                                        ) : (
                                          <a
                                            href={resItem.externalUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={() => recordExternalResourceAccess(course.id, resItem)}
                                            className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                                          >
                                            {isDownloadLabel ? (
                                              <Download className="w-3.5 h-3.5" />
                                            ) : (
                                              <ExternalLink className="w-3.5 h-3.5" />
                                            )}
                                            <span>{actionLabel}</span>
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="px-5 pb-5">
                      <Link
                        to={`/student/courses/${encodeURIComponent(course.id)}`}
                        className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm transition-colors flex items-center justify-center space-x-2 shadow-xs"
                      >
                        <PlayCircle className="w-4 h-4" />
                        <span>ক্লাস দেখুন</span>
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Locked Catalog Courses */}
        {lockedCourses.length > 0 && (
          <section aria-labelledby="locked-courses-heading" className="space-y-5 pt-4 border-t border-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h2 id="locked-courses-heading" className="text-lg sm:text-xl font-bold text-slate-900">
                  অন্যান্য কোর্সসমূহ (লক করা)
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  নিচের কোর্সগুলো এখনো ক্রয় করা হয়নি। যেকোনো কোর্স কিনলে তা এই একই স্টুডেন্ট অ্যাকাউন্টে আনলক হয়ে যাবে।
                </p>
              </div>
              {lockedCourses.length >= 2 && (
                <p className="md:hidden text-[11px] font-semibold text-slate-500">
                  সোয়াইপ করে অন্য কোর্স দেখুন →
                </p>
              )}
            </div>

            <div
              className={
                hasSingleLocked
                  ? 'max-w-md mx-auto w-full'
                  : 'flex md:grid overflow-x-auto md:overflow-visible snap-x snap-mandatory gap-4 md:gap-6 pb-3 md:pb-0 -mx-4 px-4 md:mx-0 md:px-0 md:grid-cols-2 lg:grid-cols-3 scroll-smooth'
              }
            >
              {lockedCourses.map((course) => (
                <article
                  key={course.id}
                  className={`bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col justify-between opacity-95 ${
                    hasSingleLocked
                      ? 'w-full'
                      : 'shrink-0 w-[85vw] max-w-[340px] md:w-auto md:max-w-none snap-center'
                  }`}
                >
                  <div>
                    <CourseThumbnail
                      imageUrl={course.imageUrl}
                      title={course.title}
                      slug={course.slug}
                      category={course.category}
                    />
                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-600 truncate">{course.category}</span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-300 font-bold whitespace-nowrap">
                          <Lock className="w-3 h-3" />
                          <span>লক করা</span>
                        </span>
                      </div>

                      <h3 className="text-lg font-bold text-slate-900 font-display">{course.title}</h3>
                      <p className="text-xs text-slate-600 line-clamp-2">{course.shortDescription}</p>
                      <p className="text-sm font-extrabold text-slate-900 tabular-nums pt-1">
                        মূল্য: {formatBDT(course.price)}
                      </p>
                    </div>
                  </div>

                  <div className="px-5 pb-5 grid grid-cols-2 gap-2.5">
                    <Link
                      to={`/courses/${encodeURIComponent(course.slug)}`}
                      className="py-2.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center justify-center space-x-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>কোর্সটি দেখুন</span>
                    </Link>
                    <Link
                      to={`/checkout?courseId=${encodeURIComponent(course.id)}`}
                      className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center space-x-1"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>পেমেন্ট করুন</span>
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

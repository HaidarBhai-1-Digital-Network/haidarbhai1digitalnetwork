/**
 * Temporary Student Dashboard UI Demo Page (/student/demo)
 * Haidar Bhai 1 Digital Network
 *
 * Security Rules:
 * - Strictly fetches read-only fake sample data from GET /api/student/demo.
 * - Never bypasses or alters real authentication, payment verification, or protected course APIs.
 * - Never makes requests to /api/student/courses/*, lesson playback, or resource download endpoints.
 * - Renders permanent DEMO banner and sample-only modal notice on all interactive clicks.
 */

import React, { useEffect, useState, useMemo } from 'react';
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
  FileText,
  X,
  ShieldAlert,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Link } from '../router.js';
import { CourseThumbnail } from '../components/CourseThumbnail.js';
import {
  formatBDT,
  RESOURCE_TYPE_SHORT_LABELS,
  sortStudentCoursesDeterministic,
} from '../utils/formatters.js';

interface DemoLessonItem {
  id: string;
  title: string;
  duration: string;
  completed: boolean;
}

interface DemoResourceItem {
  id: string;
  title: string;
  description?: string;
  resourceType: string;
}

interface DemoUnlockedCourse {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  imageUrl: string;
  category: string;
  sortOrder?: number;
  locked: false;
  progressPercent: number;
  publishedLessonCount: number;
  latestLessonTitle?: string;
  hasNewLesson?: boolean;
  demoLessons: DemoLessonItem[];
  demoResources: DemoResourceItem[];
}

interface DemoLockedCourse {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  imageUrl: string;
  category: string;
  price: number;
  currency: string;
  locked: true;
}

interface DemoPayload {
  enabled: true;
  demoMode: true;
  bannerText: string;
  previewNoticeText: string;
  student: {
    id: string;
    emailMasked: string;
    fullName: string;
    status: string;
  };
  unlockedCourses: DemoUnlockedCourse[];
  lockedCourses: DemoLockedCourse[];
}

type ActiveDemoPreview =
  | { kind: 'course'; course: DemoUnlockedCourse }
  | { kind: 'resource'; courseTitle: string; resource: DemoResourceItem }
  | { kind: 'locked'; course: DemoLockedCourse }
  | null;

export const StudentDemoDashboardPage: React.FC = () => {
  const [payload, setPayload] = useState<DemoPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [deniedMessage, setDeniedMessage] = useState('');
  const [activePreview, setActivePreview] = useState<ActiveDemoPreview>(null);
  const [expandedDemoResources, setExpandedDemoResources] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setDeniedMessage('');

    fetch('/api/student/demo', { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok || !data || data.enabled !== true) {
          setPayload(null);
          setDeniedMessage(
            data?.error || 'Student Dashboard Demo Mode বর্তমানে নিষ্ক্রিয় রয়েছে।'
          );
          return;
        }
        setPayload(data as DemoPayload);
      })
      .catch(() => {
        if (!active) return;
        setPayload(null);
        setDeniedMessage('Demo তথ্য লোড করা যায়নি।');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const sortedUnlockedCourses = useMemo(
    () => (payload ? sortStudentCoursesDeterministic(payload.unlockedCourses) : []),
    [payload]
  );

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center" role="status" aria-live="polite">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-10 space-y-3">
          <Loader2 className="w-10 h-10 animate-spin text-emerald-600 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">Demo ড্যাশবোর্ড লোড হচ্ছে...</p>
        </div>
      </div>
    );
  }

  if (deniedMessage || !payload) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-8 space-y-5">
          <div className="w-14 h-14 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-slate-900">Demo Mode বন্ধ রয়েছে</h1>
            <p className="text-sm text-slate-700 leading-relaxed font-medium">
              {deniedMessage || 'Student Dashboard Demo Mode বর্তমানে নিষ্ক্রিয় রয়েছে।'}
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
              <span>স্টুডেন্ট লগইন</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { student, lockedCourses, bannerText, previewNoticeText } = payload;
  const hasSingleUnlocked = sortedUnlockedCourses.length === 1;
  const hasSingleLocked = lockedCourses.length === 1;

  return (
    <div className="pb-12 w-full overflow-x-hidden">
      {/* Permanent Top DEMO Watermark Banner */}
      <div
        role="status"
        data-demo-banner="true"
        className="bg-amber-400 text-slate-950 border-b border-amber-500 px-4 py-2.5 text-center shadow-xs"
      >
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm font-extrabold">
          <AlertTriangle className="w-4 h-4 shrink-0 text-slate-900" />
          <span>{bannerText}</span>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 space-y-10">
        {/* Demo Student Profile Header (mirrors StudentDashboardPage layout) */}
        <div className="bg-gradient-to-r from-slate-900 to-emerald-950 rounded-3xl p-6 sm:p-8 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <GraduationCap className="w-8 h-8 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold text-emerald-300">Student Dashboard</p>
                <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black tracking-wide">
                  DEMO
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">
                স্বাগতম, {student.fullName}
              </h1>
              <p className="text-xs text-slate-300 mt-0.5">
                অ্যাকাউন্ট: {student.emailMasked} • নমুনা কোর্স: {sortedUnlockedCourses.length} টি
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/#courses"
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              সব কোর্স দেখুন
            </Link>
            <Link
              to="/student/login"
              className="px-4 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-rose-100 text-xs sm:text-sm font-semibold transition-colors inline-flex items-center space-x-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>Demo প্রস্থান</span>
            </Link>
          </div>
        </div>

        {/* Unlocked Demo Courses */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                আমার আনলক করা কোর্সসমূহ (নমুনা)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                ড্যাশবোর্ডের লেআউট পরীক্ষা করতে “ক্লাস দেখুন” অথবা রিসোর্স বাটনে ক্লিক করুন।
              </p>
            </div>
            {sortedUnlockedCourses.length >= 2 && (
              <p className="md:hidden text-[11px] font-semibold text-emerald-700">
                বাম-ডানে সোয়াইপ করে সব কোর্স দেখুন →
              </p>
            )}
          </div>

          <div
            className={
              hasSingleUnlocked
                ? 'max-w-md mx-auto w-full'
                : 'flex md:grid overflow-x-auto md:overflow-visible snap-x snap-mandatory gap-4 md:gap-6 pb-3 md:pb-0 -mx-4 px-4 md:mx-0 md:px-0 md:grid-cols-2 lg:grid-cols-3 scroll-smooth'
            }
          >
            {sortedUnlockedCourses.map((course) => {
              const isExpanded = Boolean(expandedDemoResources[course.id]);
              const demoResPanelId = `demo-resources-${course.id}`;
              return (
                <article
                  key={course.id}
                  data-demo-course-id={course.id}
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
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-300 font-bold whitespace-nowrap">
                          <Unlock className="w-3 h-3" />
                          <span>DEMO নমুনা</span>
                        </span>
                      </div>

                      <h3 className="text-lg font-bold text-slate-900 font-display">{course.title}</h3>
                      <p className="text-xs text-slate-600 line-clamp-2">{course.shortDescription}</p>

                      {/* Sample Progress Indicator */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                          <span>নমুনা অগ্রগতি</span>
                          <span className="text-emerald-700 font-bold tabular-nums">
                            {course.progressPercent}%
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full transition-all"
                            style={{ width: `${course.progressPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1 text-xs">
                        <div className="flex items-center justify-between text-slate-600">
                          <span>নমুনা ক্লাস:</span>
                          <span className="font-bold text-slate-900">{course.publishedLessonCount} টি</span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
                          <span>নমুনা রিসোর্স:</span>
                          <span className="font-bold text-indigo-800">{course.demoResources.length} টি</span>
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

                      {/* Collapsible Sample Demo Resources (closed by default, zero external URLs) */}
                      <div className="bg-indigo-50/50 border border-indigo-200/80 rounded-xl overflow-hidden">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-controls={demoResPanelId}
                          onClick={() =>
                            setExpandedDemoResources((prev) => ({
                              ...prev,
                              [course.id]: !prev[course.id],
                            }))
                          }
                          className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-indigo-100/60 transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-950">
                            <FolderOpen className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                            <span>রিসোর্স দেখুন ({course.demoResources.length})</span>
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-indigo-700 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-indigo-700 shrink-0" />
                          )}
                        </button>

                        {isExpanded && (
                          <div
                            id={demoResPanelId}
                            aria-label={`${course.title} নমুনা রিসোর্সসমূহ`}
                            className="px-3 pb-3 pt-1 border-t border-indigo-200/60 space-y-2"
                          >
                            {course.demoResources.map((resItem) => {
                              const shortTypeLabel =
                                (RESOURCE_TYPE_SHORT_LABELS as Record<string, string>)[
                                  resItem.resourceType
                                ] || resItem.resourceType;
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
                                  {resItem.description && (
                                    <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2">
                                      {resItem.description}
                                    </p>
                                  )}
                                  <div className="pt-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setActivePreview({
                                          kind: 'resource',
                                          courseTitle: course.title,
                                          resource: resItem,
                                        })
                                      }
                                      className="w-full py-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      <span>নমুনা প্রিভিউ দেখুন</span>
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-5 pb-5">
                    <button
                      type="button"
                      onClick={() => setActivePreview({ kind: 'course', course })}
                      className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm transition-colors flex items-center justify-center space-x-2 shadow-xs cursor-pointer"
                    >
                      <PlayCircle className="w-4 h-4" />
                      <span>ক্লাস দেখুন</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Locked Demo Courses */}
        {lockedCourses.length > 0 && (
          <section className="space-y-5 pt-4 border-t border-slate-200">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                অন্যান্য কোর্সসমূহ (নমুনা লক করা)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                পেমেন্ট ছাড়া কোনো আসল কোর্স আনলক হয় না; এটি কেবল লকড কার্ডের UI নমুনা।
              </p>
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
                    <button
                      type="button"
                      onClick={() => setActivePreview({ kind: 'locked', course })}
                      className="py-2.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center justify-center space-x-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>কোর্সটি দেখুন</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePreview({ kind: 'locked', course })}
                      className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center space-x-1 cursor-pointer"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>পেমেন্ট করুন</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Local Sample Preview Modal (Zero backend calls, never exposes real lessons/Drive links) */}
      {activePreview && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="bg-amber-50 border-b border-amber-200 px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-amber-950 font-extrabold text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{previewNoticeText}</span>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setActivePreview(null)}
                className="p-1.5 rounded-lg hover:bg-amber-200/60 text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {activePreview.kind === 'course' && (
                <>
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-emerald-700">নমুনা ক্লাস তালিকা</span>
                    <h3 className="text-lg font-extrabold text-slate-900">
                      {activePreview.course.title}
                    </h3>
                  </div>

                  <div className="bg-slate-900 text-white rounded-2xl p-6 text-center space-y-2">
                    <PlayCircle className="w-10 h-10 text-amber-400 mx-auto" />
                    <p className="text-sm font-bold">{previewNoticeText}</p>
                    <p className="text-xs text-slate-300">
                      আসল ভিডিও প্লেব্যাক শুধুমাত্র যাচাইকৃত পেমেন্ট ও লগইন করা শিক্ষার্থীরা দেখতে পাবেন।
                    </p>
                  </div>

                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {activePreview.course.demoLessons.map((lesson) => (
                      <div
                        key={lesson.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {lesson.completed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <PlayCircle className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span className="text-xs font-semibold text-slate-800 truncate">
                            {lesson.title}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 shrink-0">
                          <Clock className="w-3 h-3" />
                          {lesson.duration}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {activePreview.kind === 'resource' && (
                <div className="space-y-3">
                  <span className="text-xs font-bold text-indigo-700">
                    {activePreview.courseTitle} • নমুনা রিসোর্স
                  </span>
                  <h3 className="text-lg font-extrabold text-slate-900">
                    {activePreview.resource.title}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {activePreview.resource.description || 'এটি একটি নমুনা রিসোর্স প্রিভিউ।'}
                  </p>
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs font-bold text-amber-950">
                    {previewNoticeText} — Demo মোডে কোনো Google Drive লিংক বা ডাউনলোড ফাইল খোলা হয় না।
                  </div>
                </div>
              )}

              {activePreview.kind === 'locked' && (
                <div className="space-y-3">
                  <span className="text-xs font-bold text-slate-600">লকড কোর্স কার্ড (নমুনা)</span>
                  <h3 className="text-lg font-extrabold text-slate-900">
                    {activePreview.course.title}
                  </h3>
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs font-bold text-amber-950">
                    {previewNoticeText} — আসল কোর্সে ভর্তি হতে হোমপেজ থেকে কোর্স নির্বাচন করে পেমেন্ট করুন।
                  </div>
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setActivePreview(null)}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  ঠিক আছে
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

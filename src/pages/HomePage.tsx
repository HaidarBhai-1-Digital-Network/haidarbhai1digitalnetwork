/**
 * Bengali Course & Payment Landing Page (/)
 * Haidar Bhai 1 Digital Network
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  CreditCard,
  ArrowRight,
  Search,
  Zap,
  Lock,
  Award,
  BookOpen,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  BellRing,
  PlayCircle,
  GraduationCap,
} from 'lucide-react';
import { Link, useNavigate } from '../router.js';
import heroCoursesBackdrop from '../assets/images/hero_courses_backdrop_1795861786989.jpg';
import bgCardLookup from '../assets/images/bg_card_lookup.jpg';
import bgCardBills from '../assets/images/bg_card_bills.jpg';
import bgCardPromo from '../assets/images/bg_card_promo.jpg';
import bgCardSocial from '../assets/images/bg_card_social.jpg';
import { formatBDT } from '../utils/formatters.js';
import { Course, HeroMediaSettings, StudentCourseUpdate } from '../types/index.js';
import { CourseThumbnail, getCourseAccentTheme } from '../components/CourseThumbnail.js';
import { CourseCardPricing } from '../components/CourseCardPricing.js';
import { HERO_MEDIA_UPDATED_EVENT } from '../utils/branding.js';
import { getStudentAuthHeaders, STUDENT_SESSION_EVENT } from '../utils/studentSession.js';
import {
  HOMEPAGE_SEO,
  applyDocumentSeoMetadata,
  buildClientHomepageSchemas,
  resolveCourseSeoClient,
} from '../utils/seo.js';

const DEFAULT_HERO_MEDIA: HeroMediaSettings = {
  bannerImageUrl: '',
  youtubeUrl: '',
  youtubeEmbedUrl: '',
  youtubeVideoId: '',
  displayMode: 'split_video',
  updatedAt: null,
};

export const HomePage: React.FC<{ isSandbox: boolean }> = ({ isSandbox: _isSandbox }) => {
  const navigate = useNavigate();
  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [coursesError, setCoursesError] = useState('');

  const [lookupTranId, setLookupTranId] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [studentUpdates, setStudentUpdates] = useState<StudentCourseUpdate[]>([]);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [heroMedia, setHeroMedia] = useState<HeroMediaSettings>(DEFAULT_HERO_MEDIA);

  const loadHeroMedia = useCallback(async () => {
    try {
      const res = await fetch('/api/hero-media', {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as Partial<HeroMediaSettings> | null;
      if (!data) return;
      setHeroImgFailed(false);
      setHeroMedia({
        bannerImageUrl: typeof data.bannerImageUrl === 'string' ? data.bannerImageUrl : '',
        youtubeUrl: typeof data.youtubeUrl === 'string' ? data.youtubeUrl : '',
        youtubeEmbedUrl: typeof data.youtubeEmbedUrl === 'string' ? data.youtubeEmbedUrl : '',
        youtubeVideoId: typeof data.youtubeVideoId === 'string' ? data.youtubeVideoId : '',
        displayMode:
          data.displayMode === 'video_showcase' ||
          data.displayMode === 'banner_only' ||
          data.displayMode === 'split_video'
            ? data.displayMode
            : 'split_video',
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
      });
    } catch {
      // Keep default crisp hero banner on transient network error
    }
  }, []);

  const loadStudentUpdates = useCallback(async () => {
    try {
      const sessionRes = await fetch('/api/student/session', {
        headers: getStudentAuthHeaders(),
        credentials: 'include',
      });
      if (!sessionRes.ok) {
        setStudentUpdates([]);
        return;
      }
      const sessionData = await sessionRes.json().catch(() => null);
      if (!sessionData || !sessionData.authenticated) {
        setStudentUpdates([]);
        return;
      }

      const updRes = await fetch('/api/student/updates', {
        headers: getStudentAuthHeaders(),
        credentials: 'include',
      });
      if (!updRes.ok) {
        setStudentUpdates([]);
        return;
      }
      const updData = await updRes.json().catch(() => ({}));
      setStudentUpdates(Array.isArray(updData.updates) ? updData.updates : []);
    } catch {
      setStudentUpdates([]);
    }
  }, []);

  const loadCourses = useCallback(async () => {
    setCoursesLoading(true);
    setCoursesError('');
    try {
      const res = await fetch('/api/courses', {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCoursesError(data.error || 'কোর্সের তালিকা লোড করতে সমস্যা হয়েছে।');
        setCourses([]);
      } else {
        setCourses(Array.isArray(data.courses) ? data.courses : []);
      }
    } catch {
      setCoursesError('সার্ভারের সাথে সংযোগ করতে সমস্যা হচ্ছে। পুনরায় চেষ্টা করুন।');
      setCourses([]);
    } finally {
      setCoursesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCourses();
    loadStudentUpdates();
    loadHeroMedia();
    const handleSessionChange = () => {
      loadStudentUpdates();
    };
    const handleHeroUpdate = () => {
      loadHeroMedia();
    };
    window.addEventListener(STUDENT_SESSION_EVENT, handleSessionChange);
    window.addEventListener(HERO_MEDIA_UPDATED_EVENT, handleHeroUpdate);
    return () => {
      window.removeEventListener(STUDENT_SESSION_EVENT, handleSessionChange);
      window.removeEventListener(HERO_MEDIA_UPDATED_EVENT, handleHeroUpdate);
    };
  }, [loadCourses, loadStudentUpdates, loadHeroMedia]);

  useEffect(() => {
    applyDocumentSeoMetadata({
      title: HOMEPAGE_SEO.title,
      description: HOMEPAGE_SEO.description,
      keywords: HOMEPAGE_SEO.keywords,
      canonicalPath: '/',
      robots: 'index, follow',
      schemas: buildClientHomepageSchemas(courses),
    });
  }, [courses]);

  const updatesByCourseId = new Map<string, StudentCourseUpdate>();
  for (const upd of studentUpdates) {
    updatesByCourseId.set(upd.courseId, upd);
  }

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupTranId.trim();
    if (!cleaned) {
      setLookupError('দয়া করে ট্রানজেকশন আইডি প্রদান করুন');
      return;
    }
    setLookupError('');
    navigate(`/payment/status/${encodeURIComponent(cleaned)}`);
  };

  const amountPresets = [500, 1000, 2500, 5000, 10000];
  const hasYouTubeVideo =
    Boolean(heroMedia.youtubeEmbedUrl) && heroMedia.displayMode !== 'banner_only';
  const isVideoShowcaseMode = hasYouTubeVideo && heroMedia.displayMode === 'video_showcase';
  const isSplitVideoMode = hasYouTubeVideo && heroMedia.displayMode !== 'video_showcase';
  const activeBannerSrc =
    !heroImgFailed && heroMedia.bannerImageUrl ? heroMedia.bannerImageUrl : heroCoursesBackdrop;

  return (
    <div className="space-y-12 sm:space-y-16 pb-16">
      {/* Hero Banner + Dynamic Video Showcase + Action Buttons Below */}
      <div className="space-y-6">
        <section
          className={`relative overflow-hidden font-hero-bn border-b ${
            isVideoShowcaseMode
              ? 'bg-gradient-to-br from-[#06234C] via-[#0B4184] to-[#082A5E] border-sky-900/60'
              : 'bg-gradient-to-br from-[#0B4EA2] via-[#1B75D2] to-[#083B82] border-sky-200/80'
          }`}
        >
          {!isVideoShowcaseMode && !heroImgFailed && (
            <img
              src={activeBannerSrc}
              alt="Haidar Bhai 1 Digital Network Online Courses global digital learning and skill development banner"
              referrerPolicy="no-referrer"
              decoding="async"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-bottom sm:object-center brightness-[1.04] contrast-[1.08] saturate-[1.18] select-none pointer-events-none"
            />
          )}

          {/* Crisp targeted central halo behind text ONLY — preserves full electric color & energy across banner artwork */}
          {!isVideoShowcaseMode && !isSplitVideoMode && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_82%_76%_at_50%_46%,rgba(240,248,255,0.88)_0%,rgba(224,242,254,0.56)_54%,rgba(224,242,254,0.12)_100%)] sm:bg-[radial-gradient(ellipse_48%_74%_at_50%_46%,rgba(240,249,255,0.86)_0%,rgba(224,242,254,0.44)_52%,rgba(224,242,254,0)_82%)]"
            />
          )}

          {isSplitVideoMode && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none bg-gradient-to-r from-[#072652]/35 via-transparent to-[#072652]/35"
            />
          )}

          {isVideoShowcaseMode && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_18%_22%,rgba(56,189,248,0.22),transparent_48%),radial-gradient(circle_at_85%_75%,rgba(16,185,129,0.18),transparent_45%)]"
            />
          )}

          {hasYouTubeVideo ? (
            <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-14">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                {/* Animated Headline & Copy Column */}
                <div
                  className={`lg:col-span-6 text-center lg:text-left ${
                    isVideoShowcaseMode
                      ? 'space-y-3.5 text-white'
                      : 'rounded-3xl bg-white/88 backdrop-blur-md border border-white/90 shadow-xl shadow-sky-950/20 p-5 sm:p-7 space-y-3'
                  }`}
                >
                  <h1
                    className={`hb-hero-rise text-[22px] sm:text-[28px] md:text-[32px] lg:text-[34px] font-extrabold leading-[1.32] tracking-normal text-balance ${
                      isVideoShowcaseMode ? 'text-white' : 'text-[#062147]'
                    }`}
                  >
                    <span
                      className={`inline-block tracking-[0.01em] ${
                        isVideoShowcaseMode ? 'hb-brand-animate-light' : 'hb-brand-animate'
                      }`}
                    >
                      Haidar Bhai 1 Digital Network
                    </span>
                    -এ আপনাকে স্বাগতম
                  </h1>

                  <p
                    className={`hb-hero-rise-delay-1 text-[15px] sm:text-[17.5px] font-bold leading-[1.5] ${
                      isVideoShowcaseMode ? 'text-sky-200' : 'text-[#0F355D]'
                    }`}
                  >
                    শিখুন, দক্ষতা অর্জন করুন এবং নিজের ভবিষ্যৎ গড়ে তুলুন।
                  </p>

                  <p
                    className={`hb-hero-rise-delay-2 text-[13.5px] sm:text-[15px] font-medium leading-[1.7] ${
                      isVideoShowcaseMode ? 'text-slate-200' : 'text-slate-700'
                    }`}
                  >
                    ডিজিটাল মার্কেটিং, গ্রাফিক্স ডিজাইন, কনটেন্ট ক্রিয়েশন এবং{' '}
                    <span className="tracking-[0.01em] font-semibold">US market-focused</span> টি-শার্ট ডিজাইন শেখার জন্য
                    আমাদের অনলাইন প্ল্যাটফর্মে আজই যুক্ত হোন।
                  </p>

                  <div className="hb-hero-rise-delay-3 pt-1 flex justify-center lg:justify-start">
                    <p className="hb-badge-animate inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-[#047857] to-[#059669] text-white text-[12.5px] sm:text-[13.5px] font-semibold leading-[1.35] shadow-md shadow-emerald-950/20">
                      <PlayCircle className="w-4 h-4 shrink-0" />
                      <span>
                        <span className="tracking-[0.01em]">Premium Software</span> আলাদাভাবে কেনার সুবিধা রয়েছে।
                      </span>
                    </p>
                  </div>
                </div>

                {/* Compact Embedded YouTube Video Card */}
                <div className="lg:col-span-6 hb-hero-rise-delay-2">
                  <div className="hb-video-card-animate relative rounded-2xl overflow-hidden border-2 border-white/90 shadow-2xl shadow-sky-950/45 bg-slate-950 aspect-video w-full ring-4 ring-sky-400/25">
                    <iframe
                      src={heroMedia.youtubeEmbedUrl}
                      title="Haidar Bhai 1 Digital Network Online Courses Intro Video"
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allowFullScreen
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative z-10 w-full max-w-[360px] sm:max-w-[460px] md:max-w-[520px] lg:max-w-[580px] xl:max-w-[650px] mx-auto px-4 sm:px-6 py-8 sm:py-12 md:py-14 lg:py-16 xl:py-20 text-center">
              <h1 className="hb-hero-rise text-[21px] sm:text-[27px] md:text-[32px] lg:text-[36px] xl:text-[41px] font-extrabold text-[#062147] leading-[1.32] tracking-normal text-balance drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)]">
                <span className="hb-brand-animate inline-block tracking-[0.01em]">
                  Haidar Bhai 1 Digital Network
                </span>
                -এ আপনাকে স্বাগতম
              </h1>

              <p className="hb-hero-rise-delay-1 mt-2.5 sm:mt-3.5 text-[15px] sm:text-[17.5px] md:text-[19px] lg:text-[21px] font-bold text-[#0F355D] leading-[1.5]">
                শিখুন, দক্ষতা অর্জন করুন এবং নিজের ভবিষ্যৎ গড়ে তুলুন।
              </p>

              {/* Centered hairline divider with gentle floating graduation cap */}
              <div
                aria-hidden="true"
                className="hb-hero-rise-delay-1 my-3 sm:my-3.5 flex items-center justify-center gap-3 max-w-[240px] sm:max-w-xs mx-auto"
              >
                <span className="h-px flex-1 bg-[#0F355D]/30" />
                <GraduationCap className="hb-hero-float w-4 h-4 sm:w-5 sm:h-5 text-[#02569B] shrink-0" />
                <span className="h-px flex-1 bg-[#0F355D]/30" />
              </div>

              <p className="hb-hero-rise-delay-2 text-[13.5px] sm:text-[14.5px] md:text-[15.5px] lg:text-[16.5px] font-semibold text-[#102A43] leading-[1.75] max-w-xl mx-auto">
                ডিজিটাল মার্কেটিং, গ্রাফিক্স ডিজাইন, কনটেন্ট ক্রিয়েশন এবং
                <br className="hidden sm:inline" />{' '}
                <span className="tracking-[0.01em] text-[#035388] font-bold">US market-focused</span> টি-শার্ট ডিজাইন শেখার জন্য
                <br className="hidden sm:inline" />{' '}
                আমাদের অনলাইন প্ল্যাটফর্মে আজই যুক্ত হোন।
              </p>

              <div className="hb-hero-rise-delay-3 mt-4 sm:mt-5 flex justify-center">
                <p className="hb-badge-animate inline-flex items-center justify-center px-4 py-1.5 sm:px-5 sm:py-2 rounded-full bg-gradient-to-r from-[#047857] via-[#059669] to-[#0D9488] text-white text-[12.5px] sm:text-[14px] lg:text-[15px] font-semibold leading-[1.4] shadow-md shadow-emerald-950/20">
                  <span className="tracking-[0.01em]">Premium Software</span>&nbsp;আলাদাভাবে কেনার সুবিধা রয়েছে।
                </p>
              </div>
            </div>
          )}

          <div className="relative z-10 w-full bg-gradient-to-r from-[#061C3B] via-[#0B2E5E] to-[#061C3B] border-t border-sky-400/35 text-[#FFFFFF] py-3.5 sm:py-4 px-4 sm:px-6 text-center">
            <p className="max-w-5xl mx-auto text-[13px] sm:text-[15px] lg:text-[15.5px] font-medium leading-[1.65]">
              আমাদের নিজস্ব <span className="tracking-[0.01em] text-sky-300 font-semibold">Automation Tool</span> ব্যবহার করে{' '}
              <span className="tracking-[0.01em] text-emerald-300 font-semibold">Graphics Design</span>-এর কাজ আরও সহজ, দ্রুত ও কার্যকরভাবে শিখুন।
            </p>
          </div>
        </section>

        {/* Existing Buttons Preserved Below the Banner */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href="#courses"
              className="w-full sm:w-auto h-11 px-6 inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm sm:text-base rounded-xl border border-transparent shadow-md shadow-emerald-700/15 transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>কোর্সসমূহ দেখুন</span>
            </a>

            <Link
              to="/checkout"
              className="w-full sm:w-auto h-11 px-6 inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm sm:text-base rounded-xl border border-slate-300 transition-colors whitespace-nowrap shrink-0"
            >
              <CreditCard className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>কাস্টম সার্ভিস পেমেন্ট</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Prominent Course Showcase Section */}
      <section id="courses" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-8">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-emerald-700 tracking-wide">
              পেশাদার স্কিল ডেভেলপমেন্ট প্রোগ্রাম
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              আমাদের কোর্সসমূহ
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              পছন্দের কোর্সের বিস্তারিত সিলেবাস ও শেখার ফলাফল দেখে সরাসরি নিরাপদ পেমেন্টের মাধ্যমে ক্রয় করুন।
            </p>
          </div>
          {!coursesLoading && courses.length > 0 && (
            <span className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
              মোট {courses.length} টি প্রকাশিত কোর্স
            </span>
          )}
        </div>

        {/* Authenticated Student Course-Specific New Class Updates */}
        {studentUpdates.length > 0 && (
          <div className="mb-7 space-y-2.5">
            {studentUpdates.map((upd) => (
              <div
                key={`${upd.courseId}-${upd.lessonId}`}
                className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start sm:items-center gap-2.5 text-sm text-emerald-950">
                  <BellRing className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" />
                  <p className="font-medium leading-snug">
                    আপনার <strong>{upd.courseTitle}</strong> কোর্সে নতুন ক্লাস এসেছে:{' '}
                    <span className="font-bold text-emerald-800">{upd.lessonTitle}</span>
                  </p>
                </div>
                <Link
                  to={`/student/courses/${encodeURIComponent(upd.courseId)}`}
                  className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>ক্লাস দেখুন</span>
                </Link>
              </div>
            ))}
          </div>
        )}

        {/* Loading Skeleton State */}
        {coursesLoading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" aria-busy="true" aria-label="কোর্সসমূহ লোড হচ্ছে">
            {[1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col justify-between animate-pulse"
              >
                <div>
                  <div className="w-full aspect-[4/3] bg-slate-200" />
                  <div className="p-5 space-y-3">
                    <div className="h-3 w-32 bg-slate-200 rounded" />
                    <div className="h-6 w-48 bg-slate-200 rounded" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-full bg-slate-100 rounded" />
                      <div className="h-3.5 w-5/6 bg-slate-100 rounded" />
                    </div>
                  </div>
                </div>
                <div className="p-5 pt-0 space-y-3">
                  <div className="h-7 w-28 bg-slate-200 rounded" />
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="h-10 bg-slate-100 rounded-xl" />
                    <div className="h-10 bg-slate-200 rounded-xl" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {!coursesLoading && coursesError && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-8 text-center max-w-xl mx-auto space-y-4">
            <AlertCircle className="w-10 h-10 text-rose-600 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-rose-900">কোর্স লোড করতে ব্যর্থ হয়েছে</h3>
              <p className="text-sm text-rose-700">{coursesError}</p>
            </div>
            <button
              type="button"
              onClick={loadCourses}
              className="inline-flex items-center space-x-2 px-5 py-2.5 bg-rose-700 hover:bg-rose-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>আবার চেষ্টা করুন</span>
            </button>
          </div>
        )}

        {/* Empty State */}
        {!coursesLoading && !coursesError && courses.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center max-w-xl mx-auto space-y-3">
            <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-lg font-bold text-slate-900">বর্তমানে কোনো প্রকাশিত কোর্স নেই</h3>
            <p className="text-sm text-slate-600">
              শীঘ্রই নতুন কোর্স যুক্ত করা হবে। ইতোমধ্যে ডিজিটাল নেটওয়ার্ক সার্ভিস বিল পরিশোধ করতে নিচের অপশন ব্যবহার করুন।
            </p>
            <div className="pt-2">
              <Link
                to="/checkout"
                className="inline-flex items-center space-x-1.5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition-colors"
              >
                <span>সার্ভিস পেমেন্ট করুন</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        )}

        {/* Published Courses Grid */}
        {!coursesLoading && !coursesError && courses.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
            {courses.map((course) => {
              const theme = getCourseAccentTheme(course.slug || course.title);
              const studentCourseUpdate = updatesByCourseId.get(course.id);
              return (
                <article
                  key={course.id}
                  className="group bg-white rounded-2xl border border-slate-200 hover:border-slate-300 shadow-xs hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col justify-between h-full"
                >
                  <div>
                    <Link
                      to={`/courses/${encodeURIComponent(course.slug)}`}
                      className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      <CourseThumbnail
                        imageUrl={course.imageUrl}
                        title={course.title}
                        slug={course.slug}
                        category={course.category}
                        alt={course.seoImageAlt || resolveCourseSeoClient(course).seoImageAlt}
                      />
                    </Link>

                    <div className="p-5 sm:p-6 space-y-2.5">
                      {/* Clean Unboxed Metadata Line (Category + Availability) */}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className={`font-semibold ${theme.accentText} truncate`}>
                          {course.category}
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold whitespace-nowrap shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>প্রকাশিত (Available)</span>
                        </span>
                      </div>

                      {studentCourseUpdate && (
                        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-emerald-800 truncate">
                            {studentCourseUpdate.isNew ? 'নতুন ক্লাস: ' : 'সর্বশেষ ক্লাস: '}
                            {studentCourseUpdate.lessonTitle}
                          </span>
                          <Link
                            to={`/student/courses/${encodeURIComponent(course.id)}`}
                            className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline whitespace-nowrap shrink-0"
                          >
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>ক্লাস দেখুন</span>
                          </Link>
                        </div>
                      )}

                      <h3 className="text-xl font-bold text-slate-900 font-display leading-snug">
                        <Link
                          to={`/courses/${encodeURIComponent(course.slug)}`}
                          className="hover:text-emerald-700 transition-colors focus:outline-none focus-visible:underline"
                        >
                          {course.title}
                        </Link>
                      </h3>

                      <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                        {course.shortDescription}
                      </p>
                    </div>
                  </div>

                  <CourseCardPricing course={course} buttonBg={theme.buttonBg} />
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Transaction Lookup Box (Royal Blue Network Card) */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-blue-400/35 bg-[#041838] p-6 sm:p-10 text-white shadow-xl shadow-blue-950/20">
          <img
            src={bgCardLookup}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover object-center brightness-[1.06] contrast-[1.08] saturate-[1.15] select-none pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#03132E]/55 via-[#03132E]/40 to-[#03132E]/65 pointer-events-none"
          />

          {/* Top-Left Corner Founder Portrait (aligned over the top-left dot matrix slot) */}
          <div className="absolute top-3 left-3 sm:top-4 sm:left-4 md:top-5 md:left-5 z-20 w-14 h-14 sm:w-20 sm:h-20 md:w-[88px] md:h-[88px] rounded-2xl overflow-hidden border border-sky-300/50 bg-gradient-to-b from-sky-400/20 via-blue-600/20 to-[#03132E]/65 shadow-lg shadow-blue-950/60 ring-1 ring-white/20 backdrop-blur-xs pointer-events-none select-none">
            <img
              src="/assets/aistudio/Haider_Design_Studio_png_88cb99d3.png"
              alt="Haidar Bhai 1 Digital Network Founder"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover object-top"
            />
          </div>

          <div className="relative z-10 max-w-xl mx-auto text-center space-y-3">
            <div className="hb-icon-pulse w-11 h-11 rounded-2xl bg-sky-400/20 border border-sky-300/40 text-sky-200 flex items-center justify-center mx-auto backdrop-blur-xs">
              <Search className="w-5 h-5" />
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold text-white drop-shadow-xs">
              পূর্ববর্তী পেমেন্ট ও ক্রয় স্ট্যাটাস চেক করুন
            </h3>
            <p className="text-xs sm:text-sm text-sky-100/90">
              আপনার ট্রানজেকশন আইডি (যেমন: HBN-...) দিয়ে তাৎক্ষণিক পেমেন্ট ও এনরোলমেন্ট অবস্থা দেখুন।
            </p>

            <form onSubmit={handleLookup} className="pt-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <label htmlFor="homeLookupTranId" className="sr-only">
                  ট্রানজেকশন আইডি
                </label>
                <input
                  id="homeLookupTranId"
                  type="text"
                  value={lookupTranId}
                  onChange={(e) => setLookupTranId(e.target.value)}
                  placeholder="ট্রানজেকশন আইডি লিখুন (HBN-...)"
                  className="flex-1 px-4 py-3 rounded-xl bg-white/95 border border-white/80 text-slate-900 placeholder-slate-500 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:border-emerald-400 text-sm font-mono"
                />
                <button
                  type="submit"
                  className="hb-btn-buy-animate bg-emerald-500 hover:bg-emerald-600 text-white px-6 py-3 rounded-xl font-semibold text-sm transition-colors shadow-md shadow-emerald-950/30 flex items-center justify-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>যাচাই করুন</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              {lookupError && (
                <p className="text-xs text-rose-200 font-medium mt-2 text-left bg-rose-950/60 inline-block px-2.5 py-1 rounded-lg">
                  {lookupError}
                </p>
              )}
            </form>
          </div>
        </div>
      </section>

      {/* Quick Service Billing Presets (Ocean Teal-Blue Hex Network Card) */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl border border-cyan-400/35 bg-[#04233C] p-6 sm:p-8 space-y-5 shadow-xl shadow-sky-950/15 text-white">
          <img
            src={bgCardBills}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover object-center brightness-[1.06] contrast-[1.08] saturate-[1.15] select-none pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#031D34]/68 via-[#04233E]/48 to-[#031D34]/65 pointer-events-none"
          />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white drop-shadow-xs">
                দ্রুত ডিজিটাল সার্ভিস বিল পরিশোধ
              </h2>
              <p className="text-xs sm:text-sm text-cyan-100/90">
                কোর্সের বাইরে ইন্টারনেট বা নেটওয়ার্ক সার্ভিসের যেকোনো বিল দ্রুত পরিশোধ করুন।
              </p>
            </div>
            <Link
              to="/checkout"
              className="hb-btn-detail-animate text-xs font-semibold text-emerald-950 hover:text-emerald-900 inline-flex items-center space-x-1 whitespace-nowrap shrink-0 px-3.5 py-1.5 rounded-xl bg-white/95 hover:bg-white border border-emerald-200 shadow-xs"
            >
              <span>কাস্টম অ্যামাউন্ট লিখুন</span>
              <ArrowRight className="w-3.5 h-3.5 text-emerald-700" />
            </Link>
          </div>

          <div className="relative z-10 grid grid-cols-2 sm:grid-cols-5 gap-3">
            {amountPresets.map((amt, idx) => (
              <button
                key={amt}
                type="button"
                onClick={() => navigate(`/checkout?amount=${amt}`)}
                style={{ animationDelay: `${idx * 0.22}s` }}
                className="hb-bill-card-animate bg-white/95 hover:bg-white border border-white/85 hover:border-emerald-400 rounded-xl p-3.5 text-center transition-colors shadow-sm hover:shadow-lg group cursor-pointer"
              >
                <span className="block text-xs text-slate-500 group-hover:text-emerald-700 font-medium">ডিজিটাল বিল</span>
                <span className="block text-lg font-extrabold text-slate-900 group-hover:text-emerald-700 tabular-nums">
                  {formatBDT(amt)}
                </span>
                <span className="inline-flex items-center gap-0.5 mt-0.5 text-[11px] font-semibold text-emerald-600 group-hover:underline">
                  <span>পেমেন্ট করুন</span>
                  <span className="inline-block transition-transform duration-200 group-hover:translate-x-1">→</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Highlighted Promotional Feature Section (Emerald Globe Network Card) */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="hb-promo-card-animate relative overflow-hidden rounded-3xl border border-emerald-400/40 bg-[#032928] px-5 py-8 sm:px-10 sm:py-11 mb-8 text-center shadow-xl shadow-emerald-950/20">
          <img
            src={bgCardPromo}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover object-center brightness-[1.06] contrast-[1.08] saturate-[1.16] select-none pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#022021]/68 via-[#032627]/46 to-[#022021]/58 pointer-events-none"
          />

          <h2 className="relative z-10 font-hero-bn text-[19px] sm:text-[26px] lg:text-[31px] font-bold text-white leading-[1.75] max-w-4xl mx-auto break-words drop-shadow-xs">
            কোর্সে ভর্তি হলেই পাবেন আমাদের{' '}
            <span className="whitespace-nowrap">
              <span className="hb-promo-text-shimmer-light inline-block font-extrabold tracking-[0.01em] underline decoration-emerald-400/90 decoration-2 underline-offset-[6px]">
                Automation Tools
              </span>
              -এর
            </span>{' '}
            সঙ্গে{' '}
            <span className="hb-promo-software-shimmer-light inline-block font-extrabold">
              শত শত <span className="tracking-[0.01em]">Premium Software</span>
            </span>{' '}
            <span className="whitespace-nowrap">
              <span className="hb-free-badge-animate inline-block font-extrabold text-emerald-950 bg-gradient-to-r from-emerald-300 via-teal-200 to-emerald-300 border border-white/85 px-3.5 py-0.5 rounded-lg leading-snug shadow-md">
                বিনামূল্যে
              </span>
              ।
            </span>
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div
            style={{ animationDelay: '0s' }}
            className="hb-feature-card-animate relative overflow-hidden rounded-2xl p-6 border border-emerald-300/80 hover:border-emerald-400 bg-gradient-to-br from-[#ECFDF5] via-[#F7FEFA] to-[#D1FAE5]/75 shadow-sm shadow-emerald-900/10 hover:shadow-lg hover:shadow-emerald-900/15 transition-all duration-200 space-y-3"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-emerald-400/20 blur-2xl"
            />
            <div className="hb-icon-pulse relative w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-600/25 flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="relative text-lg font-extrabold text-[#062B22]">
              সার্ভার-সাইড প্রাইস ও সিকিউরিটি
            </h3>
            <p className="relative text-sm text-slate-700 leading-relaxed">
              কোর্সের মূল্য ও পেমেন্ট ক্রেডেনশিয়াল কখনো ব্রাউজারে নির্ভরশীল নয়। সার্ভার Firestore থেকে মূল মূল্য যাচাই করে গেটওয়েতে পাঠায়।
            </p>
          </div>

          <div
            style={{ animationDelay: '0.35s' }}
            className="hb-feature-card-animate relative overflow-hidden rounded-2xl p-6 border border-sky-300/85 hover:border-sky-400 bg-gradient-to-br from-[#EFF6FF] via-[#F7FBFF] to-[#DBEAFE]/85 shadow-sm shadow-sky-900/10 hover:shadow-lg hover:shadow-sky-900/15 transition-all duration-200 space-y-3"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-sky-400/20 blur-2xl"
            />
            <div
              style={{ animationDelay: '0.35s' }}
              className="hb-icon-pulse relative w-11 h-11 rounded-xl bg-gradient-to-br from-[#0B4EA2] to-sky-500 text-white shadow-md shadow-sky-600/25 flex items-center justify-center"
            >
              <Zap className="w-5 h-5" />
            </div>
            <h3 className="relative text-lg font-extrabold text-[#062147]">
              বিকাশ TrxID ও অ্যাডমিন ভেরিফিকেশন
            </h3>
            <p className="relative text-sm text-slate-700 leading-relaxed">
              কোর্স ফি বিকাশে পাঠিয়ে TrxID সাবমিট করার পর অ্যাডমিন প্যানেল থেকে যাচাই করে তবেই আপনার এনরোলমেন্ট সক্রিয় করা হয়।
            </p>
          </div>

          <div
            style={{ animationDelay: '0.7s' }}
            className="hb-feature-card-animate relative overflow-hidden rounded-2xl p-6 border border-violet-300/80 hover:border-violet-400 bg-gradient-to-br from-[#F5F3FF] via-[#FAF8FF] to-[#EDE9FE]/85 shadow-sm shadow-violet-900/10 hover:shadow-lg hover:shadow-violet-900/15 transition-all duration-200 space-y-3"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-violet-400/20 blur-2xl"
            />
            <div
              style={{ animationDelay: '0.7s' }}
              className="hb-icon-pulse relative w-11 h-11 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-md shadow-violet-600/25 flex items-center justify-center"
            >
              <Award className="w-5 h-5" />
            </div>
            <h3 className="relative text-lg font-extrabold text-[#1E1B4B]">
              একক ডিভাইস সুরক্ষা (Device Lock)
            </h3>
            <p className="relative text-sm text-slate-700 leading-relaxed">
              অটো-জেনারেটেড ডিভাইস আইডির মাধ্যমে আপনার অ্যাকাউন্ট সুরক্ষিত থাকে, যাতে একই অ্যাকাউন্ট দুইটি ডিভাইসে লগইন করা না যায়।
            </p>
          </div>
        </div>
      </section>

      {/* Official Social Media Links (Deep Navy & Gold Network Card) */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden border border-amber-400/35 bg-[#061126] rounded-2xl p-6 sm:p-7 text-center space-y-4 shadow-xl shadow-slate-950/20">
          <img
            src={bgCardSocial}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover object-center brightness-[1.06] contrast-[1.08] saturate-[1.15] select-none pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#050E20]/62 via-[#050E20]/45 to-[#050E20]/68 pointer-events-none"
          />

          <h3 className="relative z-10 text-xs sm:text-sm font-bold text-amber-100 tracking-wide drop-shadow-xs">
            আমাদের অফিসিয়াল সোশ্যাল মিডিয়া চ্যানেলসমূহ
          </h3>
          <nav aria-label="Official Social Media" className="relative z-10 flex flex-wrap justify-center items-center gap-3 sm:gap-4">
            <a
              href="https://www.facebook.com/HaidarBhai1DigitalNetworkOfficial/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Facebook Page"
              title="Facebook Page"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/85 bg-white/95 hover:bg-white hover:border-[#1877F2] text-slate-800 hover:text-[#1877F2] text-xs font-semibold transition-all shadow-sm hover:-translate-y-0.5"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#1877F2"
                  d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"
                />
              </svg>
              <span>Facebook</span>
            </a>

            <a
              href="https://www.youtube.com/@HaidarBhai1H"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="YouTube Channel"
              title="YouTube Channel"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/85 bg-white/95 hover:bg-white hover:border-[#FF0000] text-slate-800 hover:text-[#FF0000] text-xs font-semibold transition-all shadow-sm hover:-translate-y-0.5"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#FF0000"
                  d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"
                />
              </svg>
              <span>YouTube</span>
            </a>

            <a
              href="https://haidar-bhai-1-digital-network.blogspot.com/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Blogspot"
              title="Blogspot"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/85 bg-white/95 hover:bg-white hover:border-[#FF5722] text-slate-800 hover:text-[#E64A19] text-xs font-semibold transition-all shadow-sm hover:-translate-y-0.5"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#FF5722"
                  d="M21 12.6v3.9A4.5 4.5 0 0 1 16.5 21h-9A4.5 4.5 0 0 1 3 16.5v-9A4.5 4.5 0 0 1 7.5 3h4.8A4.2 4.2 0 0 1 16.5 7.2v1.05c0 .97.78 1.75 1.75 1.75h.75A2 2 0 0 1 21 12v.6z"
                />
                <rect x="7.5" y="7.2" width="5.4" height="2.6" rx="1.3" fill="#FFFFFF" />
                <rect x="7.5" y="13.8" width="8.6" height="2.6" rx="1.3" fill="#FFFFFF" />
              </svg>
              <span>Blogspot</span>
            </a>

            <a
              href="https://pin.it/4DvUmJvaS"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Pinterest"
              title="Pinterest"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/85 bg-white/95 hover:bg-white hover:border-[#E60023] text-slate-800 hover:text-[#E60023] text-xs font-semibold transition-all shadow-sm hover:-translate-y-0.5"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#E60023"
                  d="M12 0C5.373 0 0 5.372 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 0 1 .083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12 0-6.628-5.373-12-12-12z"
                />
              </svg>
              <span>Pinterest</span>
            </a>

            <a
              href="https://www.instagram.com/haiderstudiodesign/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              title="Instagram"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/85 bg-white/95 hover:bg-white hover:border-[#C13584] text-slate-800 hover:text-[#C13584] text-xs font-semibold transition-all shadow-sm hover:-translate-y-0.5"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <defs>
                  <linearGradient id="hb-instagram-grad" x1="0%" y1="100%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#F58529" />
                    <stop offset="50%" stopColor="#DD2A7B" />
                    <stop offset="100%" stopColor="#515BD4" />
                  </linearGradient>
                </defs>
                <path
                  fill="url(#hb-instagram-grad)"
                  d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"
                />
              </svg>
              <span>Instagram</span>
            </a>

            <a
              href="https://www.tiktok.com/@tshirtdesignstudio1?is_from_webapp=1&sender_device=pc"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="TikTok"
              title="TikTok"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/85 bg-white/95 hover:bg-white hover:border-slate-900 text-slate-800 hover:text-slate-950 text-xs font-semibold transition-all shadow-sm hover:-translate-y-0.5"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#0F172A"
                  d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"
                />
              </svg>
              <span>TikTok</span>
            </a>
          </nav>
        </div>
      </section>
    </div>
  );
};

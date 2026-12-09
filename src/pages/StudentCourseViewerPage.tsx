/**
 * Protected Student Course Video Classroom Page (/student/courses/:courseId)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Lock,
  PlayCircle,
  Play,
  Pause,
  BookOpen,
  ShoppingCart,
  LayoutDashboard,
  FolderOpen,
  Download,
  FileText,
  Loader2,
  AlertTriangle,
  LogIn,
  Video,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Info,
} from 'lucide-react';
import { Link } from '../router.js';
import {
  StudentCourseResourceItem,
  StudentLessonPlaybackItem,
  StudentLockedCourseSummary,
} from '../types/index.js';
import { getStudentAuthHeaders, clearStudentToken } from '../utils/studentSession.js';
import {
  formatDate,
  formatFileSize,
  getStudentResourceButtonLabel,
  isSafeExternalResourceHref,
  isStudentResourceAvailable,
  RESOURCE_TYPE_SHORT_LABELS,
} from '../utils/formatters.js';

interface ViewerCourseHeader {
  id: string;
  slug: string;
  title: string;
  category: string;
  shortDescription: string;
  imageUrl: string;
}

function formatDurationSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
}

export const StudentCourseViewerPage: React.FC<{ courseId: string }> = ({ courseId }) => {
  const [loading, setLoading] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [course, setCourse] = useState<ViewerCourseHeader | null>(null);
  const [lockedCourse, setLockedCourse] = useState<StudentLockedCourseSummary | null>(null);
  const [lessons, setLessons] = useState<StudentLessonPlaybackItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [mobilePlaylistOpen, setMobilePlaylistOpen] = useState(true);

  const [resources, setResources] = useState<StudentCourseResourceItem[]>([]);
  const [resourcesLoading, setResourcesLoading] = useState(false);
  const [resourcesError, setResourcesError] = useState('');
  const [downloadingResourceId, setDownloadingResourceId] = useState<string | null>(null);
  const [resourceDownloadError, setResourceDownloadError] = useState('');
  const [driveFallbackActive, setDriveFallbackActive] = useState<Record<string, boolean>>({});

  // Player controls & zoom/pan state (HTML5 <video> real controls + safe fullscreen wrapper)
  const playerWrapperRef = useRef<HTMLDivElement | null>(null);
  const videoViewportRef = useRef<HTMLDivElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  // HTML5 <video> media state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  const activeLesson = lessons[activeIndex] || null;
  const isDirectHtml5Video = activeLesson?.playbackKind === 'video';

  // Sync fullscreen change listener without locking orientation
  useEffect(() => {
    const onFsChange = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement ||
        null;
      setIsFullscreen(Boolean(fsEl));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  // Reset zoom, pan & playback time safely on lesson change
  useEffect(() => {
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [activeLesson?.id]);

  // Keep HTML5 video element volume/mute in sync across lesson switches
  useEffect(() => {
    const el = videoElRef.current;
    if (!el) return;
    el.volume = volume;
    el.muted = isMuted;
  }, [volume, isMuted, activeLesson?.id]);

  const loadLessons = useCallback(async () => {
    setLoading(true);
    setUnlocked(false);
    setAuthRequired(false);
    setErrorMessage('');
    setResources([]);
    setResourcesError('');
    setResourceDownloadError('');
    setDriveFallbackActive({});

    try {
      const res = await fetch(`/api/student/courses/${encodeURIComponent(courseId)}/lessons`, {
        headers: getStudentAuthHeaders(),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 401) {
        clearStudentToken();
        setAuthRequired(true);
        setErrorMessage(
          data.error ||
            'স্যার, প্রথমে আপনি যে কোর্সটি করতে চান সেটি নির্বাচন করুন। কোর্সের পেমেন্ট সফল হওয়ার পরে আপনি সাইন আপ অথবা লগইন করে Student Dashboard-এ যেতে পারবেন।'
        );
        setLoading(false);
        return;
      }

      if (!res.ok || !data.unlocked) {
        setUnlocked(false);
        setLockedCourse(data.course || null);
        setLessons([]);
        setErrorMessage(
          data.error ||
            'আপনি এই কোর্সটি এখনো কিনেননি। এই কোর্সটি দেখতে হলে প্রথমে কোর্সটি নির্বাচন করে পেমেন্ট সম্পন্ন করুন।'
        );
        setLoading(false);
        return;
      }

      setUnlocked(true);
      setCourse(data.course || null);
      const list = Array.isArray(data.lessons) ? (data.lessons as StudentLessonPlaybackItem[]) : [];
      setLessons(list);
      setActiveIndex(0);

      // Load course-specific published resources ONLY after course is verified unlocked
      setResourcesLoading(true);
      try {
        const targetId = data.course?.id || courseId;
        const rRes = await fetch(
          `/api/student/courses/${encodeURIComponent(targetId)}/resources`,
          {
            headers: getStudentAuthHeaders(),
            credentials: 'include',
          }
        );
        const rData = await rRes.json().catch(() => ({}));
        if (rRes.ok && rData.unlocked) {
          setResources(
            Array.isArray(rData.resources) ? (rData.resources as StudentCourseResourceItem[]) : []
          );
        } else {
          setResourcesError(rData.error || 'কোর্স রিসোর্স লোড করতে সমস্যা হয়েছে।');
        }
      } catch {
        setResourcesError('কোর্স রিসোর্স লোড করতে সংযোগ ত্রুটি ঘটেছে।');
      } finally {
        setResourcesLoading(false);
      }
    } catch {
      setErrorMessage('সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    loadLessons();
  }, [loadLessons]);

  const toggleFullscreen = async () => {
    const fsEl =
      document.fullscreenElement ||
      (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement ||
      null;

    try {
      if (fsEl) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else {
          const docWithWebkit = document as Document & { webkitExitFullscreen?: () => Promise<void> };
          await docWithWebkit.webkitExitFullscreen?.();
        }
        return;
      }

      const target = playerWrapperRef.current;
      if (!target) return;
      if (target.requestFullscreen) {
        await target.requestFullscreen();
      } else {
        const elWithWebkit = target as HTMLDivElement & {
          webkitRequestFullscreen?: () => Promise<void>;
        };
        await elWithWebkit.webkitRequestFullscreen?.();
      }
    } catch {
      // ignore if browser blocks fullscreen without gesture
    }
  };

  const clampPan = useCallback((rawX: number, rawY: number, scale: number) => {
    if (scale <= 1) return { x: 0, y: 0 };
    const rect = videoViewportRef.current?.getBoundingClientRect();
    const maxX = rect ? (rect.width * (scale - 1)) / 2 : 300;
    const maxY = rect ? (rect.height * (scale - 1)) / 2 : 200;
    return {
      x: Math.max(-maxX, Math.min(maxX, rawX)),
      y: Math.max(-maxY, Math.min(maxY, rawY)),
    };
  }, []);

  const handleZoomIn = () => {
    if (!isDirectHtml5Video) return;
    setZoomScale((prev) => {
      const next = Math.min(2.5, Number((prev + 0.25).toFixed(2)));
      setPanOffset((cur) => clampPan(cur.x, cur.y, next));
      return next;
    });
  };

  const handleZoomOut = () => {
    if (!isDirectHtml5Video) return;
    setZoomScale((prev) => {
      const next = Math.max(1, Number((prev - 0.25).toFixed(2)));
      setPanOffset((cur) => clampPan(cur.x, cur.y, next));
      return next;
    });
  };

  const handleZoomReset = () => {
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
  };

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDirectHtml5Video || zoomScale <= 1) return;
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: panOffset.x,
      originY: panOffset.y,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || dragStateRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    setPanOffset(clampPan(dragStateRef.current.originX + dx, dragStateRef.current.originY + dy, zoomScale));
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.pointerId === e.pointerId) {
      dragStateRef.current.active = false;
      dragStateRef.current.pointerId = null;
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    }
  };

  const handleTogglePlayPause = async () => {
    const el = videoElRef.current;
    if (!el) return;
    try {
      if (el.paused) {
        await el.play();
      } else {
        el.pause();
      }
    } catch {
      // ignore autoplay block
    }
  };

  const handleVolumeChange = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(1, nextVal));
    setVolume(clamped);
    const shouldMute = clamped === 0;
    setIsMuted(shouldMute);
    if (videoElRef.current) {
      videoElRef.current.volume = clamped;
      videoElRef.current.muted = shouldMute;
    }
  };

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      if (!next && volume === 0) {
        setVolume(0.7);
        if (videoElRef.current) videoElRef.current.volume = 0.7;
      }
      if (videoElRef.current) {
        videoElRef.current.muted = next;
      }
      return next;
    });
  };

  const recordExternalResourceAccess = (resItem: StudentCourseResourceItem) => {
    const targetCourseId = course?.id || courseId;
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
      // Ignore non-blocking audit log failures
    }
  };

  const handleProtectedFileDownload = async (resItem: StudentCourseResourceItem) => {
    const targetCourseId = course?.id || courseId;
    setDownloadingResourceId(resItem.id);
    setResourceDownloadError('');
    try {
      const lessonQuery = resItem.lessonId
        ? `&lessonId=${encodeURIComponent(resItem.lessonId)}`
        : '';
      const res = await fetch(
        `/api/student/courses/${encodeURIComponent(targetCourseId)}/resources/${encodeURIComponent(
          resItem.id
        )}/download?mode=authorize${lessonQuery}`,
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
        setResourceDownloadError(data.error || 'রিসোর্স ফাইলটি ডাউনলোড করা যায়নি।');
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
      setResourceDownloadError('ফাইল ডাউনলোড অনুরোধ ব্যর্থ হয়েছে। পুনরায় চেষ্টা করুন।');
    } finally {
      setDownloadingResourceId(null);
    }
  };

  const availableResources = useMemo(
    () => resources.filter((r) => isStudentResourceAvailable(r)),
    [resources]
  );

  const activeLessonResources = useMemo(() => {
    if (!activeLesson) return [];
    return availableResources.filter((r) => r.lessonId === activeLesson.id);
  }, [availableResources, activeLesson]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center" role="status" aria-live="polite">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-10 space-y-3">
          <Loader2 className="w-10 h-10 animate-spin text-emerald-600 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">কোর্স অ্যাক্সেস ও ক্লাস লোড হচ্ছে...</p>
        </div>
      </div>
    );
  }

  if (authRequired) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-8 space-y-5">
          <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-slate-900">স্টুডেন্ট লগইন প্রয়োজন</h1>
            <p className="text-sm text-slate-700 leading-relaxed font-medium">{errorMessage}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              to={`/student/login?next=${encodeURIComponent(`/student/courses/${courseId}`)}`}
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 px-4 rounded-xl text-sm flex items-center justify-center space-x-2"
            >
              <LogIn className="w-4 h-4" />
              <span>লগইন করুন</span>
            </Link>
            <Link
              to="/#courses"
              className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold py-3 px-4 rounded-xl text-sm flex items-center justify-center space-x-2"
            >
              <BookOpen className="w-4 h-4" />
              <span>কোর্স নির্বাচন করুন</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!unlocked) {
    const viewSlug = lockedCourse?.slug || courseId;
    const checkoutId = lockedCourse?.id || courseId;

    return (
      <div className="max-w-xl mx-auto px-4 py-14 text-center">
        <div className="bg-white rounded-3xl border border-rose-200 shadow-xl p-6 sm:p-8 space-y-6">
          <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <Lock className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <span className="inline-block text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
              কোর্সটি লক করা (Locked)
            </span>
            {lockedCourse?.title && (
              <h1 className="text-2xl font-extrabold text-slate-900 pt-1">{lockedCourse.title}</h1>
            )}
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed font-medium">
              {errorMessage ||
                'আপনি এই কোর্সটি এখনো কিনেননি। এই কোর্সটি দেখতে হলে প্রথমে কোর্সটি নির্বাচন করে পেমেন্ট সম্পন্ন করুন।'}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 pt-2">
            <Link
              to={`/checkout?courseId=${encodeURIComponent(checkoutId)}`}
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm transition-colors flex items-center justify-center space-x-2 shadow-sm"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>পেমেন্ট করুন</span>
            </Link>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Link
                to={`/courses/${encodeURIComponent(viewSlug)}`}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl text-xs sm:text-sm transition-colors flex items-center justify-center space-x-1.5"
              >
                <BookOpen className="w-4 h-4" />
                <span>কোর্সটি দেখুন</span>
              </Link>

              <Link
                to="/student"
                className="py-2.5 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold rounded-xl text-xs sm:text-sm transition-colors flex items-center justify-center space-x-1.5"
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>আমার ড্যাশবোর্ডে ফিরে যান</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-10 space-y-6">
      {/* Top Course Breadcrumb Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="space-y-1 min-w-0">
          <Link
            to="/student"
            className="inline-flex items-center space-x-1.5 text-xs font-semibold text-emerald-700 hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>আমার ড্যাশবোর্ডে ফিরে যান</span>
          </Link>
          <h1 className="text-xl sm:text-3xl font-extrabold text-slate-900 font-display">
            {course?.title || 'কোর্স ক্লাসরুম'}
          </h1>
          {course?.category && <p className="text-xs text-slate-500">{course.category}</p>}
        </div>

        <span className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold self-start shrink-0">
          <Video className="w-4 h-4 text-emerald-600" />
          <span>মোট প্রকাশিত ক্লাস: {lessons.length} টি</span>
        </span>
      </div>

      {/* Main Responsive Classroom Area */}
      {lessons.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
          <PlayCircle className="w-12 h-12 text-slate-400 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">এখনো কোনো ক্লাস প্রকাশিত হয়নি</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            এই কোর্সে নতুন ভিডিও ক্লাস প্রকাশ করা হলে এখানে সিরিয়াল অনুযায়ী দেখতে পাবেন।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {/* Primary Video Stage & Active Lesson Details */}
          <div className="lg:col-span-8 space-y-4 sm:space-y-5">
            {activeLesson && (
              <>
                {(() => {
                  const isDrive = activeLesson.videoProvider === 'google_drive';
                  const safeDriveHref = isSafeExternalResourceHref(activeLesson.fallbackUrl)
                    ? activeLesson.fallbackUrl
                    : '';
                  const shouldShowDriveFallback =
                    isDrive &&
                    (activeLesson.playbackKind === 'external_link' ||
                      activeLesson.supportsEmbed === false ||
                      !activeLesson.embedUrl ||
                      Boolean(driveFallbackActive[activeLesson.id]));

                  return (
                    <>
                      <div
                        ref={playerWrapperRef}
                        data-player-kind={activeLesson.playbackKind}
                        className={`bg-slate-950 rounded-2xl overflow-hidden shadow-lg border border-slate-800 flex flex-col ${
                          isFullscreen ? 'fixed inset-0 z-50 rounded-none justify-between' : ''
                        }`}
                      >
                        {/* Responsive Video Viewport (Uncropped default 16:9 fit) */}
                        <div
                          ref={videoViewportRef}
                          onPointerDown={handleViewportPointerDown}
                          onPointerMove={handleViewportPointerMove}
                          onPointerUp={handleViewportPointerUp}
                          onPointerCancel={handleViewportPointerUp}
                          className={`relative w-full overflow-hidden bg-black flex items-center justify-center ${
                            isFullscreen ? 'flex-1 min-h-0' : 'aspect-video'
                          } ${isDirectHtml5Video && zoomScale > 1 ? 'cursor-grab active:cursor-grabbing touch-none' : ''}`}
                        >
                          {activeLesson.playbackKind === 'video' ? (
                            <video
                              ref={videoElRef}
                              key={activeLesson.id}
                              playsInline
                              controlsList="nodownload"
                              src={activeLesson.embedUrl}
                              onClick={handleTogglePlayPause}
                              onPlay={() => setIsPlaying(true)}
                              onPause={() => setIsPlaying(false)}
                              onLoadedMetadata={(e) => {
                                const el = e.currentTarget;
                                setDuration(Number.isFinite(el.duration) ? el.duration : 0);
                                el.volume = volume;
                                el.muted = isMuted;
                              }}
                              onTimeUpdate={(e) => {
                                setCurrentTime(e.currentTarget.currentTime || 0);
                              }}
                              onEnded={() => setIsPlaying(false)}
                              style={{
                                transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${zoomScale})`,
                                transformOrigin: 'center center',
                              }}
                              className="w-full h-full object-contain bg-black transition-transform duration-100 ease-out select-none"
                            />
                          ) : shouldShowDriveFallback ? (
                            <div className="w-full h-full flex flex-col items-center justify-center text-center p-5 sm:p-8 space-y-4 bg-gradient-to-br from-slate-900 to-slate-950 text-white">
                              <div className="w-14 h-14 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
                                <Video className="w-7 h-7" />
                              </div>
                              <div className="space-y-1.5 max-w-md">
                                <h3 className="text-base sm:text-lg font-bold text-white">
                                  Google Drive ক্লাস ভিডিও
                                </h3>
                                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                                  এই Google Drive লিংকটি সরাসরি এমবেড প্রিভিউ প্লেয়ার হিসেবে সমর্থিত নয় অথবা শেয়ারিং পারমিশনের কারণে নিচের বাটন থেকে খুলতে হবে।
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center justify-center gap-3">
                                {safeDriveHref && (
                                  <a
                                    href={safeDriveHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
                                  >
                                    <ExternalLink className="w-4 h-4" />
                                    <span>ভিডিও দেখুন</span>
                                  </a>
                                )}
                                {activeLesson.supportsEmbed !== false && activeLesson.embedUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDriveFallbackActive((prev) => ({
                                        ...prev,
                                        [activeLesson.id]: false,
                                      }))
                                    }
                                    className="inline-flex items-center space-x-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 cursor-pointer"
                                  >
                                    <span>প্রিভিউ প্লেয়ারে ফিরে যান</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <iframe
                              key={activeLesson.id}
                              src={activeLesson.embedUrl}
                              title={activeLesson.title}
                              className="w-full h-full border-0"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                              allowFullScreen
                              referrerPolicy="strict-origin-when-cross-origin"
                              onError={() => {
                                if (isDrive) {
                                  setDriveFallbackActive((prev) => ({
                                    ...prev,
                                    [activeLesson.id]: true,
                                  }));
                                }
                              }}
                            />
                          )}
                        </div>

                        {/* Player Controls Toolbar (Always visible & unclipped even when video is zoomed) */}
                        <div className="bg-slate-900 border-t border-slate-800 px-3 sm:px-4 py-2.5 text-white space-y-2">
                          {isDirectHtml5Video ? (
                            <>
                              {/* Seek bar */}
                              <div className="flex items-center gap-2 text-[11px] font-mono text-slate-300">
                                <span className="shrink-0">{formatDurationSeconds(currentTime)}</span>
                                <input
                                  type="range"
                                  aria-label="ভিডিও সময় নির্বাচন করুন"
                                  min={0}
                                  max={duration || 0}
                                  step={0.5}
                                  value={Math.min(currentTime, duration || 0)}
                                  onChange={(e) => {
                                    const nextT = Number(e.target.value);
                                    setCurrentTime(nextT);
                                    if (videoElRef.current) videoElRef.current.currentTime = nextT;
                                  }}
                                  className="flex-1 accent-emerald-500 h-1.5 bg-slate-700 rounded-lg cursor-pointer"
                                />
                                <span className="shrink-0">{formatDurationSeconds(duration)}</span>
                              </div>

                              {/* Play, Volume, Zoom & Fullscreen Controls */}
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={handleTogglePlayPause}
                                    aria-label={isPlaying ? 'ভিডিও বিরতি দিন' : 'ভিডিও চালান'}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                                  >
                                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                                    <span>{isPlaying ? 'বিরতি' : 'চালান'}</span>
                                  </button>

                                  {/* Real Volume & Mute */}
                                  <div className="flex items-center gap-1.5 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1">
                                    <button
                                      type="button"
                                      onClick={handleToggleMute}
                                      aria-label={isMuted ? 'সাউন্ড চালু করুন' : 'মিউট করুন'}
                                      className="p-0.5 text-slate-200 hover:text-white cursor-pointer"
                                    >
                                      {isMuted || volume === 0 ? (
                                        <VolumeX className="w-4 h-4 text-rose-400" />
                                      ) : (
                                        <Volume2 className="w-4 h-4 text-emerald-400" />
                                      )}
                                    </button>
                                    <input
                                      type="range"
                                      aria-label="ভলিউম নিয়ন্ত্রণ"
                                      min={0}
                                      max={1}
                                      step={0.05}
                                      value={isMuted ? 0 : volume}
                                      onChange={(e) => handleVolumeChange(Number(e.target.value))}
                                      className="w-16 sm:w-24 accent-emerald-500 h-1.5 bg-slate-700 rounded-lg cursor-pointer"
                                    />
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  {/* Real Zoom In / Out / Reset-to-Fit */}
                                  <div
                                    role="group"
                                    aria-label="ভিডিও জুম নিয়ন্ত্রণ"
                                    className="flex items-center gap-1 bg-slate-800 border border-slate-700 rounded-lg px-1.5 py-1"
                                  >
                                    <button
                                      type="button"
                                      onClick={handleZoomOut}
                                      disabled={zoomScale <= 1}
                                      aria-label="জুম আউট"
                                      className="p-1 rounded hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                    >
                                      <ZoomOut className="w-3.5 h-3.5" />
                                    </button>
                                    <span className="text-[11px] font-mono font-bold px-1 min-w-[40px] text-center">
                                      {Math.round(zoomScale * 100)}%
                                    </span>
                                    <button
                                      type="button"
                                      onClick={handleZoomIn}
                                      disabled={zoomScale >= 2.5}
                                      aria-label="জুম ইন"
                                      className="p-1 rounded hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                    >
                                      <ZoomIn className="w-3.5 h-3.5" />
                                    </button>
                                    {zoomScale > 1 && (
                                      <button
                                        type="button"
                                        onClick={handleZoomReset}
                                        aria-label="ডিফল্ট ফিট সাইজে ফিরুন"
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[10px] font-semibold cursor-pointer"
                                      >
                                        <RotateCcw className="w-3 h-3" />
                                        <span>ফিট</span>
                                      </button>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={toggleFullscreen}
                                    aria-label={isFullscreen ? 'ফুলস্ক্রিন বন্ধ করুন' : 'ফুলস্ক্রিন করুন'}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold cursor-pointer"
                                  >
                                    {isFullscreen ? (
                                      <Minimize2 className="w-3.5 h-3.5" />
                                    ) : (
                                      <Maximize2 className="w-3.5 h-3.5" />
                                    )}
                                    <span className="hidden sm:inline">
                                      {isFullscreen ? 'সাধারণ ভিউ' : 'ফুলস্ক্রিন'}
                                    </span>
                                  </button>
                                </div>
                              </div>

                              {zoomScale > 1 && (
                                <p className="text-[10px] text-emerald-300">
                                  জুম সক্রিয় ({Math.round(zoomScale * 100)}%) — ভিডিও স্ক্রিনে ড্র্যাগ করে চারপাশে সরিয়ে দেখুন।
                                </p>
                              )}
                            </>
                          ) : (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <div className="flex items-center gap-1.5 text-slate-300 min-w-0 flex-1">
                                <Info className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span>
                                  এমবেডেড প্লেয়ারে (YouTube / Google Drive / Vimeo) কাস্টম জুম বা ভলিউম ব্রাউজারের cross-origin নিরাপত্তার কারণে প্রযোজ্য নয় — প্লেয়ারের নিজস্ব ভলিউম ও ফুলস্ক্রিন বাটন ব্যবহার করুন।
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={toggleFullscreen}
                                aria-label={isFullscreen ? 'ফুলস্ক্রিন বন্ধ করুন' : 'ফুলস্ক্রিন করুন'}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white shrink-0 cursor-pointer"
                              >
                                {isFullscreen ? (
                                  <Minimize2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Maximize2 className="w-3.5 h-3.5" />
                                )}
                                <span>{isFullscreen ? 'সাধারণ ভিউ' : 'ফুলস্ক্রিন'}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {isDrive &&
                        activeLesson.supportsEmbed !== false &&
                        activeLesson.embedUrl &&
                        !driveFallbackActive[activeLesson.id] &&
                        safeDriveHref && (
                          <div className="bg-indigo-50/80 border border-indigo-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="text-indigo-900 font-medium">
                              Google Drive ভিডিও প্রিভিউ প্লে না হলে বা শেয়ারিং পারমিশন চাইলে সরাসরি খুলুন:
                            </span>
                            <a
                              href={safeDriveHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>ভিডিও খুলুন</span>
                            </a>
                          </div>
                        )}
                    </>
                  );
                })()}

                {/* Lesson Metadata & Navigation Controls */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                      Lesson {activeIndex + 1} of {lessons.length}
                    </span>
                    <div className="flex items-center space-x-2">
                      <span className="uppercase font-mono text-[11px] bg-slate-100 px-2 py-0.5 rounded text-slate-600">
                        {activeLesson.videoProvider === 'youtube'
                          ? 'YouTube Video'
                          : activeLesson.videoProvider === 'google_drive'
                          ? 'Google Drive Video'
                          : activeLesson.playbackKind === 'video'
                          ? 'Direct Video'
                          : activeLesson.videoProvider}
                      </span>
                      {activeLesson.publishedAt && (
                        <span>প্রকাশিত: {formatDate(activeLesson.publishedAt)}</span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h2 className="text-lg sm:text-2xl font-bold text-slate-900 font-display">
                      {activeLesson.title}
                    </h2>
                    {activeLesson.description && (
                      <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                        {activeLesson.description}
                      </p>
                    )}
                  </div>

                  {/* Active Lesson Attached Resources (if any) */}
                  {activeLessonResources.length > 0 && (
                    <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-3.5 space-y-2.5">
                      <p className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                        <FolderOpen className="w-4 h-4 text-indigo-700" />
                        <span>এই ক্লাসের রিসোর্স ({activeLessonResources.length} টি)</span>
                      </p>
                      <div className="space-y-2">
                        {activeLessonResources.map((resItem) => {
                          const shortTypeLabel =
                            RESOURCE_TYPE_SHORT_LABELS[resItem.resourceType] || resItem.resourceType;
                          const isStoredFile = Boolean(resItem.hasStoredFile);
                          const isBusy = downloadingResourceId === resItem.id;
                          return (
                            <div
                              key={resItem.id}
                              className="bg-white rounded-lg border border-indigo-100 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-bold text-slate-900">
                                    {resItem.title}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                                    {shortTypeLabel}
                                  </span>
                                  {resItem.fileSize > 0 && (
                                    <span className="text-[10px] font-mono text-slate-500">
                                      {formatFileSize(resItem.fileSize)}
                                    </span>
                                  )}
                                </div>
                                {resItem.description && (
                                  <p className="text-[11px] text-slate-600 line-clamp-2">
                                    {resItem.description}
                                  </p>
                                )}
                              </div>
                              {isStoredFile ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleProtectedFileDownload(resItem)}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-bold shrink-0 cursor-pointer"
                                >
                                  {isBusy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Download className="w-3.5 h-3.5" />
                                  )}
                                  <span>{isBusy ? 'প্রস্তুত হচ্ছে...' : 'ডাউনলোড করুন'}</span>
                                </button>
                              ) : (
                                <a
                                  href={resItem.externalUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => recordExternalResourceAccess(resItem)}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>{getStudentResourceButtonLabel(resItem)}</span>
                                </a>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Prev / Next Lesson Controls */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      disabled={activeIndex <= 0}
                      onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-semibold text-xs sm:text-sm inline-flex items-center space-x-1.5 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>আগের ক্লাস</span>
                    </button>

                    <button
                      type="button"
                      disabled={activeIndex >= lessons.length - 1}
                      onClick={() => setActiveIndex((i) => Math.min(lessons.length - 1, i + 1))}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-xs sm:text-sm inline-flex items-center space-x-1.5 cursor-pointer"
                    >
                      <span>পরবর্তী ক্লাস</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Serial Lesson Sidebar / Mobile Collapsible Playlist */}
          <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="bg-slate-900 text-white px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold">কোর্স লেসন তালিকা</h2>
                <span className="text-[11px] text-emerald-300 font-semibold">{lessons.length} টি ক্লাস</span>
              </div>
              <button
                type="button"
                aria-expanded={mobilePlaylistOpen}
                onClick={() => setMobilePlaylistOpen((v) => !v)}
                className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <span>{mobilePlaylistOpen ? 'লুকান' : 'দেখুন'}</span>
                {mobilePlaylistOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div
              className={`divide-y divide-slate-100 max-h-[420px] lg:max-h-[540px] overflow-y-auto ${
                mobilePlaylistOpen ? 'block' : 'hidden lg:block'
              }`}
            >
              {lessons.map((lesson, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`w-full text-left px-4 py-3.5 transition-colors flex items-start space-x-3 cursor-pointer ${
                      isActive ? 'bg-emerald-50 border-l-4 border-emerald-600' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                        isActive
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p
                        className={`text-sm font-semibold leading-snug ${
                          isActive ? 'text-emerald-900' : 'text-slate-800'
                        }`}
                      >
                        {lesson.title}
                      </p>
                      <p className="text-[11px] text-slate-500 flex items-center space-x-1.5">
                        <PlayCircle className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>ক্লাস #{lesson.sortOrder}</span>
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      )}

      {/* Protected Course Resources Section */}
      <section
        aria-label="Course Resources"
        data-course-id={course?.id || courseId}
        className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-2xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                সকল কোর্স রিসোর্স (Course Resources)
              </h2>
              <p className="text-xs text-slate-500">
                এই কোর্সের জন্য নির্ধারিত পিডিএফ, স্ক্রিপ্ট, সফটওয়্যার, টেমপ্লেট এবং সহায়ক ফাইল
              </p>
            </div>
          </div>
          {!resourcesLoading && (
            <span className="text-xs font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 px-3 py-1 rounded-lg self-start sm:self-center whitespace-nowrap">
              মোট {availableResources.length} টি রিসোর্স
            </span>
          )}
        </div>

        {(resourcesError || resourceDownloadError) && (
          <div
            role="alert"
            className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center space-x-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{resourceDownloadError || resourcesError}</span>
          </div>
        )}

        {resourcesLoading ? (
          <div className="py-8 text-center space-y-2 text-xs text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-600 mx-auto" />
            <p>কোর্স রিসোর্স লোড হচ্ছে...</p>
          </div>
        ) : availableResources.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <FileText className="w-9 h-9 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-600">
              এই কোর্সের জন্য এখনো কোনো রিসোর্স যুক্ত করা হয়নি।
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {availableResources.map((resItem) => {
              const shortTypeLabel =
                RESOURCE_TYPE_SHORT_LABELS[resItem.resourceType] || resItem.resourceType;
              const actionLabel = getStudentResourceButtonLabel(resItem);
              const isDownloadLabel = actionLabel === 'ডাউনলোড করুন';
              const isStoredFile = Boolean(resItem.hasStoredFile);
              const isBusy = downloadingResourceId === resItem.id;

              return (
                <div
                  key={resItem.id}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900">
                        {resItem.title}
                      </h3>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                        Type: {shortTypeLabel}
                      </span>
                      {resItem.lessonTitleSnapshot && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          ক্লাস: {resItem.lessonTitleSnapshot}
                        </span>
                      )}
                      {isStoredFile && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                          প্রাইভেট ফাইল
                        </span>
                      )}
                    </div>

                    {resItem.description && (
                      <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                        {resItem.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                      {resItem.originalFileName && (
                        <span className="font-mono">{resItem.originalFileName}</span>
                      )}
                      {resItem.fileSize > 0 && (
                        <span>আকার: {formatFileSize(resItem.fileSize)}</span>
                      )}
                      {(resItem.publishedAt || resItem.createdAt) && (
                        <span>
                          প্রকাশিত: {formatDate(resItem.publishedAt || resItem.createdAt)}
                        </span>
                      )}
                    </div>
                  </div>

                  {isStoredFile ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleProtectedFileDownload(resItem)}
                      className="inline-flex items-center justify-center space-x-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-bold transition-colors shrink-0 shadow-xs cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      <span>{isBusy ? 'প্রস্তুত হচ্ছে...' : 'ডাউনলোড করুন'}</span>
                    </button>
                  ) : (
                    <a
                      href={resItem.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => recordExternalResourceAccess(resItem)}
                      className="inline-flex items-center justify-center space-x-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shrink-0 shadow-xs"
                    >
                      {isDownloadLabel ? (
                        <Download className="w-4 h-4" />
                      ) : (
                        <ExternalLink className="w-4 h-4" />
                      )}
                      <span>{actionLabel}</span>
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

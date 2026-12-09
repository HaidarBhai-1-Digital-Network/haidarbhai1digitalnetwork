/**
 * Admin Branding & Logo Settings Page (/admin/branding)
 * Haidar Bhai 1 Digital Network
 *
 * Manages the public direct HTTPS Logo Image URL (Blogger CDN direct images)
 * while strictly preserving the company name "Haidar Bhai 1 Digital Network".
 */

import React, { useEffect, useState } from 'react';
import {
  Image as ImageIcon,
  Save,
  Trash2,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Info,
  Youtube,
  MonitorPlay,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { useNavigate } from '../router.js';
import { AdminSubNav } from '../components/AdminSubNav.js';
import { BrandLogoMark } from '../components/BrandLogoMark.js';
import {
  COMPANY_BRAND_NAME,
  DEFAULT_LOGO_ALT_TEXT,
  HERO_MEDIA_UPDATED_EVENT,
  getSavedBrandLogoUrl,
  saveBrandLogoUrl,
  removeBrandLogoUrl,
  validateBloggerDirectImageUrl,
  validateClientHeroBannerUrl,
  extractClientYouTubePreview,
} from '../utils/branding.js';
import { formatDate } from '../utils/formatters.js';
import { HeroDisplayMode } from '../types/index.js';
import { getAdminToken, clearAdminToken } from '../utils/adminSession.js';

export const AdminBrandingPage: React.FC = () => {
  const navigate = useNavigate();
  const [authChecking, setAuthChecking] = useState(true);

  const [savedUrl, setSavedUrl] = useState<string>(() => getSavedBrandLogoUrl());
  const [logoUrlInput, setLogoUrlInput] = useState<string>(() => getSavedBrandLogoUrl());
  const [validationError, setValidationError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [previewLoadStatus, setPreviewLoadStatus] = useState<'empty' | 'loaded' | 'error'>(
    () => (getSavedBrandLogoUrl() ? 'loaded' : 'empty')
  );

  // Hero Banner & YouTube Showcase settings (server / Firestore persisted)
  const [heroLoading, setHeroLoading] = useState(true);
  const [heroSaving, setHeroSaving] = useState(false);
  const [heroResetting, setHeroResetting] = useState(false);
  const [bannerImageUrl, setBannerImageUrl] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [displayMode, setDisplayMode] = useState<HeroDisplayMode>('split_video');
  const [heroUpdatedAt, setHeroUpdatedAt] = useState<string | null>(null);
  const [heroUpdatedBy, setHeroUpdatedBy] = useState<string | null>(null);
  const [heroError, setHeroError] = useState('');
  const [heroSuccess, setHeroSuccess] = useState('');
  const [heroBannerPreviewError, setHeroBannerPreviewError] = useState(false);

  useEffect(() => {
    const token = getAdminToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }

    fetch('/api/admin/me', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      credentials: 'include',
    })
      .then((res) => {
        if (res.status === 401 || res.status === 403) {
          clearAdminToken();
          navigate('/admin/login');
          return null;
        }
        setAuthChecking(false);
        return fetch('/api/admin/hero-media', {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
          credentials: 'include',
        });
      })
      .then((heroRes) => (heroRes ? heroRes.json().catch(() => null) : null))
      .then((heroData) => {
        if (heroData && heroData.success) {
          setBannerImageUrl(typeof heroData.bannerImageUrl === 'string' ? heroData.bannerImageUrl : '');
          setYoutubeUrl(typeof heroData.youtubeUrl === 'string' ? heroData.youtubeUrl : '');
          setDisplayMode(
            heroData.displayMode === 'video_showcase' ||
              heroData.displayMode === 'banner_only' ||
              heroData.displayMode === 'split_video'
              ? heroData.displayMode
              : 'split_video'
          );
          setHeroUpdatedAt(typeof heroData.updatedAt === 'string' ? heroData.updatedAt : null);
          setHeroUpdatedBy(typeof heroData.updatedBy === 'string' ? heroData.updatedBy : null);
        }
      })
      .catch(() => {
        setAuthChecking(false);
      })
      .finally(() => {
        setHeroLoading(false);
      });
  }, [navigate]);

  const trimmedInput = logoUrlInput.trim();
  const liveInputCheck = trimmedInput ? validateBloggerDirectImageUrl(trimmedInput) : null;
  const activePreviewUrl =
    liveInputCheck && liveInputCheck.isValid && liveInputCheck.normalizedUrl
      ? liveInputCheck.normalizedUrl
      : !trimmedInput
      ? ''
      : savedUrl;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage('');

    const result = saveBrandLogoUrl(logoUrlInput);
    if (!result.success || !result.normalizedUrl) {
      setValidationError(result.error || 'সঠিক HTTPS Blogger ডিরেক্ট ইমেজ URL দিন।');
      return;
    }

    setValidationError('');
    setSavedUrl(result.normalizedUrl);
    setLogoUrlInput(result.normalizedUrl);
    setPreviewLoadStatus('loaded');
    setSuccessMessage('ব্র্যান্ডিং লোগো সফলভাবে সেভ করা হয়েছে।');
  };

  const handleRemoveLogo = () => {
    removeBrandLogoUrl();
    setSavedUrl('');
    setLogoUrlInput('');
    setValidationError('');
    setPreviewLoadStatus('empty');
    setSuccessMessage('লোগো সরানো হয়েছে। স্বয়ংক্রিয়ভাবে টেক্সট লোগো দেখানো হচ্ছে।');
  };

  const liveYoutubePreview = extractClientYouTubePreview(youtubeUrl);
  const liveBannerCheck = validateClientHeroBannerUrl(bannerImageUrl);

  const handleSaveHeroMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    setHeroError('');
    setHeroSuccess('');

    if (!liveBannerCheck.isValid) {
      setHeroError(liveBannerCheck.error || 'অকার্যকর ব্যানার ইমেজ URL।');
      return;
    }
    if (!liveYoutubePreview.isValid) {
      setHeroError(liveYoutubePreview.error || 'অকার্যকর YouTube ভিডিও লিংক।');
      return;
    }

    const token = getAdminToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }

    setHeroSaving(true);
    try {
      const res = await fetch('/api/admin/hero-media', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          bannerImageUrl: bannerImageUrl.trim(),
          youtubeUrl: youtubeUrl.trim(),
          displayMode,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setHeroError(data.error || 'হিরো ব্যানার ও ভিডিও সেভ করা যায়নি।');
        return;
      }
      setBannerImageUrl(typeof data.bannerImageUrl === 'string' ? data.bannerImageUrl : '');
      setYoutubeUrl(typeof data.youtubeUrl === 'string' ? data.youtubeUrl : '');
      setHeroUpdatedAt(typeof data.updatedAt === 'string' ? data.updatedAt : null);
      setHeroUpdatedBy(typeof data.updatedBy === 'string' ? data.updatedBy : null);
      setHeroBannerPreviewError(false);
      window.dispatchEvent(new CustomEvent(HERO_MEDIA_UPDATED_EVENT));
      setHeroSuccess('হোমপেজ ব্যানার ও YouTube ভিডিও সেটিংস সফলভাবে সেভ হয়েছে!');
    } catch {
      setHeroError('সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।');
    } finally {
      setHeroSaving(false);
    }
  };

  const handleResetHeroMedia = async () => {
    const token = getAdminToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }
    setHeroError('');
    setHeroSuccess('');
    setHeroResetting(true);
    try {
      const res = await fetch('/api/admin/hero-media', {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        credentials: 'include',
      });
      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setHeroError(data.error || 'রিসেট করা যায়নি।');
        return;
      }
      setBannerImageUrl('');
      setYoutubeUrl('');
      setDisplayMode('split_video');
      setHeroUpdatedAt(typeof data.updatedAt === 'string' ? data.updatedAt : null);
      setHeroUpdatedBy(typeof data.updatedBy === 'string' ? data.updatedBy : null);
      setHeroBannerPreviewError(false);
      window.dispatchEvent(new CustomEvent(HERO_MEDIA_UPDATED_EVENT));
      setHeroSuccess('হোমপেজ হিরো মিডিয়া ডিফল্ট ব্যানারে ফিরিয়ে আনা হয়েছে।');
    } catch {
      setHeroError('সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে।');
    } finally {
      setHeroResetting(false);
    }
  };

  if (authChecking) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center text-slate-500">
        অ্যাডমিন সেশন যাচাই করা হচ্ছে...
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <AdminSubNav
        title="হোমপেজ ব্যানার, ভিডিও ও ব্র্যান্ডিং"
        subtitle={`${COMPANY_BRAND_NAME} — হিরো ব্যানার, YouTube ভিডিও এবং লোগো ম্যানেজমেন্ট`}
      />

      {/* Company Name Preservation Notice */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3 text-xs sm:text-sm text-emerald-950">
        <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">কোম্পানির নাম সর্বদা অপরিবর্তিত থাকবে: {COMPANY_BRAND_NAME}</p>
          <p className="text-emerald-800 text-xs">
            লোগো ইমেজ যুক্ত করা হলেও ওয়েবসাইটের হেডার ও ফুটারে কোম্পানির নাম সবসময় দেখাবে। লোগো URL খালি থাকলে বা লোড না হলে স্বয়ংক্রিয়ভাবে টেক্সট লোগো ({COMPANY_BRAND_NAME}) প্রদর্শিত হবে।
          </p>
        </div>
      </div>

      {/* Homepage Hero Banner & YouTube Video Showcase Section (Primary) */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center">
              <MonitorPlay className="w-5 h-5 text-sky-600" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                হোমপেজ হিরো ব্যানার ও YouTube ভিডিও সেটিংস
              </h2>
              <p className="text-xs text-slate-500">
                যেকোনো সময় হোমপেজের ব্যানার ছবি পরিবর্তন করুন অথবা আপনার YouTube ভিডিও বা চ্যানেল ভিডিও লিংক যুক্ত করে হিরো সেকশনে দেখান।
              </p>
            </div>
          </div>
          {heroUpdatedAt && (
            <span className="text-[11px] font-medium text-slate-500">
              সর্বশেষ আপডেট: {formatDate(heroUpdatedAt)} {heroUpdatedBy ? `(${heroUpdatedBy})` : ''}
            </span>
          )}
        </div>

        {heroLoading ? (
          <div className="py-10 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
            <span>হিরো মিডিয়া সেটিংস লোড হচ্ছে...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleSaveHeroMedia} className="lg:col-span-7 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="adminHeroYouTubeUrl" className="block text-xs font-semibold text-slate-700">
                  YouTube ভিডিও / চ্যানেল ভিডিও লিংক (ঐচ্ছিক — খালি রাখলে শুধু ব্যানার দেখাবে)
                </label>
                <div className="relative">
                  <Youtube className="w-4 h-4 text-rose-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="adminHeroYouTubeUrl"
                    type="url"
                    value={youtubeUrl}
                    onChange={(e) => {
                      setYoutubeUrl(e.target.value);
                      setHeroError('');
                      setHeroSuccess('');
                    }}
                    placeholder="https://www.youtube.com/watch?v=... বা /shorts/... বা /channel/UC..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  YouTube ভিডিও (<code className="font-mono">watch?v=...</code> / <code className="font-mono">youtu.be/...</code> / <code className="font-mono">shorts/...</code>), প্লেলিস্ট (<code className="font-mono">?list=...</code>) অথবা চ্যানেল আইডি (<code className="font-mono">/channel/UC...</code>) লিংক দিলে হোমপেজের হেডারে নিরাপদ ভিডিও প্লেয়ার যুক্ত হবে।
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="adminHeroBannerUrl" className="block text-xs font-semibold text-slate-700">
                  কাস্টম ব্যানার ইমেজ URL (ঐচ্ছিক HTTPS — খালি রাখলে ডিফল্ট নীল ব্যানার থাকবে)
                </label>
                <input
                  id="adminHeroBannerUrl"
                  type="url"
                  value={bannerImageUrl}
                  onChange={(e) => {
                    setBannerImageUrl(e.target.value);
                    setHeroBannerPreviewError(false);
                    setHeroError('');
                    setHeroSuccess('');
                  }}
                  placeholder="https://blogger.googleusercontent.com/img/b/.../banner.jpg"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
                />
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-slate-700">
                  ডিসপ্লে মোড নির্বাচন করুন
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDisplayMode('split_video')}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      displayMode === 'split_video'
                        ? 'bg-sky-50 border-sky-400 text-sky-950'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <p className="text-xs font-bold">ব্যানার + ভিডিও (Split)</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">ব্যানারের পাশে ছোট YouTube প্লেয়ার</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDisplayMode('video_showcase')}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      displayMode === 'video_showcase'
                        ? 'bg-sky-50 border-sky-400 text-sky-950'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <p className="text-xs font-bold">ব্যানারের জায়গায় ভিডিও</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">ছবির বদলে সরাসরি ভিডিও শোকেস</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDisplayMode('banner_only')}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      displayMode === 'banner_only'
                        ? 'bg-sky-50 border-sky-400 text-sky-950'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <p className="text-xs font-bold">শুধু ব্যানার ইমেজ</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">ভিডিও লুকিয়ে কেবল ব্যানার দেখান</p>
                  </button>
                </div>
              </div>

              {heroError && (
                <div
                  role="alert"
                  className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs font-medium flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{heroError}</span>
                </div>
              )}

              {heroSuccess && (
                <div
                  role="status"
                  className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs font-medium flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{heroSuccess}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={heroSaving || heroResetting}
                  className="inline-flex items-center space-x-2 px-5 py-2.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  {heroSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>হিরো মিডিয়া সেভ করুন</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetHeroMedia}
                  disabled={heroSaving || heroResetting}
                  className="inline-flex items-center space-x-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 disabled:opacity-60 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>ডিফল্টে রিসেট করুন</span>
                </button>
              </div>
            </form>

            {/* Live Hero Media Preview Column */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <h3 className="text-xs font-bold text-slate-700">লাইভ YouTube প্রিভিউ</h3>
                {youtubeUrl.trim() && liveYoutubePreview.isValid && liveYoutubePreview.embedUrl ? (
                  <div className="aspect-video w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-300">
                    <iframe
                      src={liveYoutubePreview.embedUrl}
                      title="YouTube Hero Preview"
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <div className="aspect-video w-full rounded-xl border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-center px-4 text-xs text-slate-500">
                    <Youtube className="w-7 h-7 text-slate-300 mb-1.5" />
                    <span>
                      {youtubeUrl.trim() && !liveYoutubePreview.isValid
                        ? liveYoutubePreview.error
                        : 'কোনো YouTube লিংক দেওয়া হয়নি (ব্যানার মোড সক্রিয়)'}
                    </span>
                  </div>
                )}
              </div>

              {bannerImageUrl.trim() && liveBannerCheck.isValid && !heroBannerPreviewError && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                  <h3 className="text-xs font-bold text-slate-700">কাস্টম ব্যানার প্রিভিউ</h3>
                  <img
                    src={liveBannerCheck.normalizedUrl || bannerImageUrl.trim()}
                    alt="Custom Hero Banner Preview"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroBannerPreviewError(true)}
                    className="w-full h-28 object-cover rounded-xl border border-slate-200"
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form Card */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-2xs"
        >
          <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
            <ImageIcon className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">পাবলিক ডিরেক্ট লোগো ইমেজ URL</h2>
          </div>

          <div className="space-y-2">
            <label htmlFor="adminLogoUrlInput" className="block text-xs font-semibold text-slate-700">
              Logo URL (শুধুমাত্র সরাসরি Blogger HTTPS ইমেজ লিংক)
            </label>
            <input
              id="adminLogoUrlInput"
              type="url"
              value={logoUrlInput}
              onChange={(e) => {
                setLogoUrlInput(e.target.value);
                setValidationError('');
                setSuccessMessage('');
              }}
              placeholder="https://blogger.googleusercontent.com/img/b/.../logo.png"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            />
            <p className="text-xs text-slate-500 leading-relaxed flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span>
                Blogger পোস্ট বা পেজ লিংক (যেমন: <code className="font-mono">*.blogspot.com/...html</code>) গ্রহণযোগ্য নয়। শুধুমাত্র{' '}
                <code className="font-mono">https://blogger.googleusercontent.com/img/...</code> বা{' '}
                <code className="font-mono">https://1.bp.blogspot.com/.../logo.png</code> দিন।
              </span>
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div>
              <span className="text-slate-500 block">Default Alt Text</span>
              <span className="font-semibold text-slate-800">{DEFAULT_LOGO_ALT_TEXT}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Fallback Text Logo</span>
              <span className="font-semibold text-slate-800">{COMPANY_BRAND_NAME}</span>
            </div>
          </div>

          {validationError && (
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs font-medium flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs font-medium flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              className="inline-flex items-center space-x-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>লোগো সেভ করুন (Save Logo)</span>
            </button>

            <button
              type="button"
              onClick={handleRemoveLogo}
              disabled={!savedUrl && !logoUrlInput.trim()}
              className="inline-flex items-center space-x-2 px-4 py-2.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 hover:border-rose-300 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>লোগো সরান (Remove Logo)</span>
            </button>
          </div>
        </form>

        {/* Live Logo Preview Panel */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">লোগো প্রিভিউ (Logo Preview)</h2>
            <span
              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md border ${
                activePreviewUrl && previewLoadStatus === 'loaded'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {activePreviewUrl && previewLoadStatus === 'loaded'
                ? 'Active Image Logo'
                : 'Fallback Text Logo'}
            </span>
          </div>

          {/* Standalone Logo / Fallback Preview */}
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 flex flex-col items-center justify-center text-center min-h-[140px] space-y-3">
            {activePreviewUrl && previewLoadStatus !== 'error' ? (
              <img
                src={activePreviewUrl}
                alt={DEFAULT_LOGO_ALT_TEXT}
                referrerPolicy="no-referrer"
                onLoad={() => setPreviewLoadStatus('loaded')}
                onError={() => setPreviewLoadStatus('error')}
                className="max-h-20 w-auto object-contain rounded-lg bg-white p-1.5 border border-slate-200 shadow-2xs"
              />
            ) : (
              <div className="space-y-1.5">
                <span className="inline-block text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                  {COMPANY_BRAND_NAME}
                </span>
                <p className="text-xs text-slate-500">
                  {previewLoadStatus === 'error'
                    ? 'ইমেজ লোড করা যায়নি — স্বয়ংক্রিয়ভাবে টেক্সট লোগো প্রদর্শিত হচ্ছে।'
                    : 'কোনো লোগো URL যুক্ত নেই — ডিফল্ট টেক্সট লোগো সক্রিয়।'}
                </p>
              </div>
            )}
          </div>

          {/* Header Context Preview */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-500 block">
              ওয়েবসাইট হেডার প্রিভিউ
            </span>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center space-x-3">
              <BrandLogoMark
                variant="navbar"
                srcOverride={activePreviewUrl}
                onImageStatusChange={setPreviewLoadStatus}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-sm sm:text-base text-slate-900 tracking-tight">
                    Haidar Bhai 1
                  </span>
                  <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    Digital Network
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 truncate">
                  নিরাপদ অনলাইন পেমেন্ট পোর্টাল • সুরক্ষিত বিকাশ গেটওয়ে
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

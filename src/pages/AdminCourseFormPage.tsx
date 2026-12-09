/**
 * Admin Course Create & Edit Form (/admin/courses/new & /admin/courses/:id/edit)
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Save,
  Loader2,
  AlertCircle,
  Upload,
  Archive,
  RotateCcw,
  Clock,
  Tag,
  CalendarClock,
  FolderOpen,
  Video,
  Link2,
  Search,
  Sparkles,
} from 'lucide-react';
import { Link, useNavigate } from '../router.js';
import { Course } from '../types/index.js';
import { formatBDT, formatDate } from '../utils/formatters.js';
import {
  DEFAULT_OFFER_LABEL,
  formatDhakaDateTime,
  fromDhakaDatetimeInput,
  getCourseDiscountState,
  toDhakaDatetimeInput,
} from '../utils/courseDiscount.js';
import { AdminSubNav } from '../components/AdminSubNav.js';
import { CourseThumbnail } from '../components/CourseThumbnail.js';
import { getAdminToken, clearAdminToken } from '../utils/adminSession.js';
import { resolveCourseSeoClient } from '../utils/seo.js';

const PRESET_IMAGES = [
  { label: 'Digital Marketing', url: '/courses/digital-marketing.jpg' },
  { label: 'Graphics Design', url: '/courses/graphics-design.jpg' },
  { label: 'T-Shirt Design', url: '/courses/t-shirt-design.jpg' },
  { label: 'Content Creator', url: '/courses/content-creator.jpg' },
  { label: 'Web Development', url: '/courses/web-development.jpg' },
  { label: 'AI Automation', url: '/courses/ai-automation.jpg' },
];

function slugifyClient(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

export const AdminCourseFormPage: React.FC<{ courseId?: string }> = ({ courseId }) => {
  const isEditMode = Boolean(courseId);
  const navigate = useNavigate();

  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [existingCourse, setExistingCourse] = useState<Course | null>(null);

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(isEditMode);
  const [category, setCategory] = useState('');
  const [regularPrice, setRegularPrice] = useState('');
  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountPrice, setDiscountPrice] = useState('');
  const [offerStartAtLocal, setOfferStartAtLocal] = useState('');
  const [offerEndAtLocal, setOfferEndAtLocal] = useState('');
  const [offerLabel, setOfferLabel] = useState(DEFAULT_OFFER_LABEL);
  const [durationDays, setDurationDays] = useState('2');
  const [durationHours, setDurationHours] = useState('0');
  const [durationMinutes, setDurationMinutes] = useState('0');
  const [previewNowMs, setPreviewNowMs] = useState(() => Date.now());
  const [sortOrder, setSortOrder] = useState('10');
  const [shortDescription, setShortDescription] = useState('');
  const [fullDescription, setFullDescription] = useState('');
  const [featuresText, setFeaturesText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [isArchived, setIsArchived] = useState(false);
  const [resourceCount, setResourceCount] = useState<number | null>(null);
  const [saveNextTarget, setSaveNextTarget] = useState<'list' | 'resources'>('list');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [seoKeywordsText, setSeoKeywordsText] = useState('');
  const [seoImageAlt, setSeoImageAlt] = useState('');

  const getAuthToken = () => getAdminToken();

  useEffect(() => {
    if (!discountEnabled) return;
    const id = window.setInterval(() => {
      setPreviewNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [discountEnabled]);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }

    if (!isEditMode || !courseId) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetch(`/api/admin/courses/${encodeURIComponent(courseId)}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    })
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) {
          clearAdminToken();
          navigate('/admin/login');
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok || !data.course) {
          setServerError(data.error || 'কোর্সের তথ্য খুঁজে পাওয়া যায়নি।');
        } else {
          const c = data.course as Course;
          setExistingCourse(c);
          setTitle(c.title);
          setSlug(c.slug);
          setCategory(c.category);
          setRegularPrice(String(c.regularPrice ?? c.price));
          setDiscountEnabled(Boolean(c.discountEnabled));
          setDiscountPrice(c.discountPrice != null ? String(c.discountPrice) : '');
          setOfferLabel(c.offerLabel?.trim() || DEFAULT_OFFER_LABEL);

          // Backward-compatible start date fallback for legacy courses missing offerStartAt
          let resolvedStartIso = c.offerStartAt || null;
          if (!resolvedStartIso && c.discountEnabled) {
            const endMs = c.offerEndAt ? Date.parse(c.offerEndAt) : NaN;
            const createdMs = c.createdAt ? Date.parse(c.createdAt) : NaN;
            if (Number.isFinite(endMs) && Number.isFinite(createdMs) && createdMs < endMs) {
              resolvedStartIso = new Date(createdMs).toISOString();
            } else if (Number.isFinite(endMs)) {
              resolvedStartIso = new Date(Math.min(Date.now(), endMs - 3600000)).toISOString();
            } else {
              resolvedStartIso = new Date().toISOString();
            }
          }
          setOfferStartAtLocal(toDhakaDatetimeInput(resolvedStartIso));
          setOfferEndAtLocal(toDhakaDatetimeInput(c.offerEndAt));
          setSortOrder(String(c.sortOrder));
          setShortDescription(c.shortDescription);
          setFullDescription(c.fullDescription);
          setFeaturesText((c.features || []).join('\n'));
          setImageUrl(c.imageUrl || '');
          setIsPublished(Boolean(c.isPublished));
          setIsArchived(Boolean(c.isArchived));
          setSeoTitle(c.seoTitle || '');
          setSeoDescription(c.seoDescription || '');
          setSeoKeywordsText(Array.isArray(c.seoKeywords) ? c.seoKeywords.join(', ') : '');
          setSeoImageAlt(c.seoImageAlt || '');

          // Fetch course-specific resource count
          fetch(`/api/admin/courses/${encodeURIComponent(c.id)}/resources`, {
            headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((rData) => {
              if (!cancelled && rData && Array.isArray(rData.resources)) {
                setResourceCount(rData.resources.length);
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        if (!cancelled) setServerError('সার্ভার থেকে কোর্স তথ্য লোড করা যায়নি।');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isEditMode, courseId, navigate]);

  const applyOffsetDuration = (days: number, hours: number, minutes: number) => {
    const d = Math.max(0, Math.floor(days || 0));
    const h = Math.max(0, Math.floor(hours || 0));
    const m = Math.max(0, Math.floor(minutes || 0));
    const totalMs = (d * 86400 + h * 3600 + m * 60) * 1000;
    if (totalMs <= 0) return;

    const now = Date.now();
    const currentStartIso = fromDhakaDatetimeInput(offerStartAtLocal);
    const currentEndIso = fromDhakaDatetimeInput(offerEndAtLocal);
    const currentStartMs = currentStartIso ? Date.parse(currentStartIso) : NaN;
    const currentEndMs = currentEndIso ? Date.parse(currentEndIso) : NaN;

    // If renewing an expired offer or no start date is set, reset start to now (Dhaka);
    // if admin intentionally picked a future scheduled start date, compute end from that start date.
    const useScheduledStart =
      Number.isFinite(currentStartMs) && currentStartMs > now;
    const baseStartMs = useScheduledStart ? currentStartMs : now;

    if (!useScheduledStart || !offerStartAtLocal || (Number.isFinite(currentEndMs) && currentEndMs <= now)) {
      setOfferStartAtLocal(toDhakaDatetimeInput(new Date(baseStartMs).toISOString()));
    }

    const targetEndIso = new Date(baseStartMs + totalMs).toISOString();
    setOfferEndAtLocal(toDhakaDatetimeInput(targetEndIso));
    setPreviewNowMs(now);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.offerStartAt;
      delete next.offerEndAt;
      return next;
    });
  };

  const handleSetStartNow = () => {
    const nowIso = new Date().toISOString();
    setOfferStartAtLocal(toDhakaDatetimeInput(nowIso));
    setPreviewNowMs(Date.now());
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.offerStartAt;
      return next;
    });
  };

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFieldErrors((prev) => ({
        ...prev,
        imageUrl: 'শুধুমাত্র PNG, JPG বা WEBP ছবি আপলোড করা যাবে।',
      }));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 800;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        if (dataUrl.length > 380000) {
          setFieldErrors((prev) => ({
            ...prev,
            imageUrl: 'ছবির আকার বড়; অনুগ্রহ করে আরও ছোট ছবি ব্যবহার করুন।',
          }));
          return;
        }
        setImageUrl(dataUrl);
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next.imageUrl;
          return next;
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const validateClientCourseForm = (): {
    isValid: boolean;
    errors: Record<string, string>;
    offerStartIso: string | null;
    offerEndIso: string | null;
  } => {
    const errs: Record<string, string> = {};

    const cleanTitle = title.trim();
    if (cleanTitle.length < 3) {
      errs.title = 'কোর্সের শিরোনাম কমপক্ষে ৩ অক্ষরের হতে হবে।';
    } else if (cleanTitle.length > 120) {
      errs.title = 'কোর্সের শিরোনাম ১২০ অক্ষরের বেশি হতে পারবে না।';
    }

    const cleanSlug = slugifyClient(slug || cleanTitle);
    if (!cleanSlug || cleanSlug.length < 2) {
      errs.slug = 'বৈধ ইংরেজি URL স্লাগ (যেমন: digital-marketing) প্রদান করুন।';
    }

    const cleanCat = category.trim();
    if (cleanCat.length < 2) {
      errs.category = 'কোর্সের ক্যাটাগরি প্রদান করা আবশ্যক।';
    }

    const regNum = parseFloat(regularPrice);
    if (!Number.isFinite(regNum) || regNum <= 0) {
      errs.regularPrice = 'কোর্সের নিয়মিত মূল্য অবশ্যই শূন্যের বেশি হতে হবে।';
    } else if (regNum < 10) {
      errs.regularPrice = 'সর্বনিম্ন কোর্স মূল্য ৳ 10 BDT হতে হবে।';
    } else if (regNum > 500000) {
      errs.regularPrice = 'সর্বোচ্চ মূল্য ৳ 500,000 BDT এর বেশি হতে পারবে না।';
    }

    const offerStartIso = fromDhakaDatetimeInput(offerStartAtLocal);
    const offerEndIso = fromDhakaDatetimeInput(offerEndAtLocal);

    if (offerLabel.trim().length > 50) {
      errs.offerLabel = 'অফার লেবেল ৫০ অক্ষরের বেশি হতে পারবে না।';
    }

    const hasDiscountInput = discountPrice.trim() !== '';
    if (hasDiscountInput) {
      const discNum = parseFloat(discountPrice);
      if (!Number.isFinite(discNum) || discNum <= 0) {
        errs.discountPrice = 'ডিসকাউন্ট মূল্য অবশ্যই শূন্যের বেশি হতে হবে।';
      } else if (discNum < 10) {
        errs.discountPrice = 'সর্বনিম্ন ডিসকাউন্ট মূল্য ৳ 10 BDT হতে হবে।';
      } else if (Number.isFinite(regNum) && regNum > 0 && discNum >= regNum) {
        errs.discountPrice = 'ডিসকাউন্ট মূল্য অবশ্যই নিয়মিত মূল্যের চেয়ে কম হতে হবে।';
      }
    } else if (discountEnabled) {
      errs.discountPrice = 'ডিসকাউন্ট চালু থাকলে ডিসকাউন্ট মূল্য প্রদান করা আবশ্যক।';
    }

    if (offerStartAtLocal.trim() && !offerStartIso) {
      errs.offerStartAt = 'অফার শুরু হওয়ার বৈধ তারিখ ও সময় প্রদান করুন।';
    } else if (discountEnabled && !offerStartIso) {
      errs.offerStartAt = 'ডিসকাউন্ট চালু থাকলে অফার শুরু হওয়ার তারিখ ও সময় নির্ধারণ করুন।';
    }

    if (offerEndAtLocal.trim() && !offerEndIso) {
      errs.offerEndAt = 'অফার শেষ হওয়ার বৈধ তারিখ ও সময় প্রদান করুন।';
    } else if (discountEnabled && !offerEndIso) {
      errs.offerEndAt = 'ডিসকাউন্ট চালু থাকলে অফার শেষ হওয়ার তারিখ ও সময় নির্ধারণ করুন।';
    }

    if (offerStartIso && offerEndIso && Date.parse(offerEndIso) <= Date.parse(offerStartIso)) {
      errs.offerEndAt = 'অফার শেষ হওয়ার সময় অবশ্যই শুরুর সময়ের চেয়ে পরে হতে হবে।';
    }

    const cleanShort = shortDescription.trim();
    if (cleanShort.length < 10) {
      errs.shortDescription = 'সংক্ষিপ্ত বিবরণ কমপক্ষে ১০ অক্ষরের হতে হবে।';
    }

    const cleanFull = fullDescription.trim();
    if (cleanFull.length < 20) {
      errs.fullDescription = 'বিস্তারিত বিবরণ কমপক্ষে ২০ অক্ষরের হতে হবে।';
    }

    if (seoTitle.trim().length > 120) {
      errs.seoTitle = 'SEO শিরোনাম ১২০ অক্ষরের বেশি হতে পারবে না।';
    }
    if (seoDescription.trim().length > 300) {
      errs.seoDescription = 'SEO মেটা বিবরণ ৩০০ অক্ষরের বেশি হতে পারবে না।';
    }
    if (seoImageAlt.trim().length > 160) {
      errs.seoImageAlt = 'ছবির SEO Alt টেক্সট ১৬০ অক্ষরের বেশি হতে পারবে না।';
    }

    return {
      isValid: Object.keys(errs).length === 0,
      errors: errs,
      offerStartIso,
      offerEndIso,
    };
  };

  const handleSubmit = async (e: React.FormEvent, redirectTarget: 'list' | 'resources' = saveNextTarget) => {
    e.preventDefault();
    setServerError('');
    setFieldErrors({});

    const clientCheck = validateClientCourseForm();
    if (!clientCheck.isValid) {
      setFieldErrors(clientCheck.errors);
      setServerError(Object.values(clientCheck.errors)[0] || 'ফর্মের তথ্যগুলো সঠিকভাবে যাচাই করুন।');
      return;
    }

    setSaving(true);

    const token = getAuthToken();
    const payload = {
      title,
      slug,
      category,
      price: regularPrice,
      regularPrice,
      discountEnabled,
      discountPrice: discountPrice.trim() !== '' ? discountPrice : null,
      offerStartAt: clientCheck.offerStartIso,
      offerEndAt: clientCheck.offerEndIso,
      offerLabel: offerLabel.trim() || (discountEnabled ? DEFAULT_OFFER_LABEL : null),
      sortOrder: sortOrder === '' ? 0 : Number(sortOrder),
      shortDescription,
      fullDescription,
      features: featuresText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      imageUrl,
      isPublished: isArchived ? false : isPublished,
      isArchived,
      seoTitle: seoTitle.trim(),
      seoDescription: seoDescription.trim(),
      seoKeywords: seoKeywordsText
        .split(/[,\n]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      seoImageAlt: seoImageAlt.trim(),
    };

    try {
      const endpoint = isEditMode && courseId
        ? `/api/admin/courses/${encodeURIComponent(courseId)}`
        : '/api/admin/courses';
      const method = isEditMode ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        if (data.errors) setFieldErrors(data.errors);
        setServerError(data.error || 'কোর্স সংরক্ষণ করা যায়নি।');
        setSaving(false);
        return;
      }

      if (redirectTarget === 'resources' && (data.course?.id || courseId)) {
        navigate(`/admin/courses/${encodeURIComponent(data.course?.id || courseId || '')}/resources`);
        return;
      }
      navigate('/admin/courses');
    } catch {
      setServerError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন। পুনরায় চেষ্টা করুন।');
      setSaving(false);
    }
  };

  const handleArchiveAction = async (action: 'archive' | 'restore') => {
    if (!courseId) return;
    setSaving(true);
    setServerError('');
    const token = getAuthToken();
    try {
      const res = await fetch(`/api/admin/courses/${encodeURIComponent(courseId)}/${action}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setServerError(data.error || 'অপারেশনটি ব্যর্থ হয়েছে।');
        setSaving(false);
        return;
      }
      navigate('/admin/courses');
    } catch {
      setServerError('সার্ভারে সংযোগ সমস্যা হয়েছে।');
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-sm text-slate-600">কোর্সের তথ্য লোড হচ্ছে...</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <AdminSubNav
        title={isEditMode ? 'কোর্স সম্পাদনা (Edit Course)' : 'নতুন কোর্স তৈরি করুন'}
        subtitle={
          isEditMode && existingCourse
            ? `কোর্স আইডি: ${existingCourse.id} · তৈরি: ${formatDate(existingCourse.createdAt)}`
            : 'Firestore courses কালেকশনে নতুন কোর্স যুক্ত করুন'
        }
        rightActions={
          <Link
            to="/admin/courses"
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>তালিকায় ফিরে যান</span>
          </Link>
        }
      />

      {serverError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start space-x-2.5 text-rose-800 text-xs sm:text-sm">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start" noValidate>
        {/* Main Form Fields */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="courseTitle" className="block text-xs font-bold text-slate-700 mb-1.5">
                কোর্সের শিরোনাম (Title) *
              </label>
              <input
                id="courseTitle"
                type="text"
                value={title}
                onChange={(e) => {
                  const val = e.target.value;
                  setTitle(val);
                  if (!slugEdited && !isEditMode) {
                    setSlug(slugifyClient(val));
                  }
                }}
                placeholder="যেমন: Digital Marketing"
                maxLength={120}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {fieldErrors.title && <p className="text-xs text-rose-600 mt-1">{fieldErrors.title}</p>}
            </div>

            <div>
              <label htmlFor="courseSlug" className="block text-xs font-bold text-slate-700 mb-1.5">
                ইউনিক স্লাগ (URL Slug) *
              </label>
              <input
                id="courseSlug"
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(e.target.value);
                }}
                placeholder="digital-marketing"
                maxLength={80}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {fieldErrors.slug && <p className="text-xs text-rose-600 mt-1">{fieldErrors.slug}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="courseCategory" className="block text-xs font-bold text-slate-700 mb-1.5">
                ক্যাটাগরি (Category) *
              </label>
              <input
                id="courseCategory"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="যেমন: ডিজাইন ও ব্র্যান্ডিং"
                maxLength={60}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {fieldErrors.category && <p className="text-xs text-rose-600 mt-1">{fieldErrors.category}</p>}
            </div>

            <div>
              <label htmlFor="coursePrice" className="block text-xs font-bold text-slate-700 mb-1.5">
                নিয়মিত মূল্য (Regular Price BDT) *
              </label>
              <input
                id="coursePrice"
                type="number"
                step="0.01"
                min="10"
                max="500000"
                value={regularPrice}
                onChange={(e) => setRegularPrice(e.target.value)}
                placeholder="2500.00"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {(fieldErrors.regularPrice || fieldErrors.price) && (
                <p className="text-xs text-rose-600 mt-1">{fieldErrors.regularPrice || fieldErrors.price}</p>
              )}
            </div>

            <div>
              <label htmlFor="courseSortOrder" className="block text-xs font-bold text-slate-700 mb-1.5">
                সর্ট অর্ডার (Sort Order)
              </label>
              <input
                id="courseSortOrder"
                type="number"
                min="0"
                max="9999"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {fieldErrors.sortOrder && <p className="text-xs text-rose-600 mt-1">{fieldErrors.sortOrder}</p>}
            </div>
          </div>

          {/* Dynamic Discount Offer & Timing Meter Controls */}
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-rose-600 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    ডিসকাউন্ট মূল্য ও টাইমিং মিটার (Offer &amp; Countdown Timer)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    সকল সময় বাংলাদেশ সময় (Asia/Dhaka, UTC+6) অনুযায়ী নির্ধারিত হবে।
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer select-none">
                <input
                  id="courseDiscountEnabled"
                  type="checkbox"
                  checked={discountEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setDiscountEnabled(checked);
                    if (checked) {
                      if (!offerLabel.trim()) {
                        setOfferLabel(DEFAULT_OFFER_LABEL);
                      }
                      if (!offerStartAtLocal) {
                        setOfferStartAtLocal(toDhakaDatetimeInput(new Date().toISOString()));
                      }
                      if (!offerEndAtLocal) {
                        applyOffsetDuration(
                          Number(durationDays) || 2,
                          Number(durationHours) || 0,
                          Number(durationMinutes) || 0
                        );
                      }
                    }
                  }}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                />
                <span>ডিসকাউন্ট অফার চালু করুন (Enable Discount)</span>
              </label>
            </div>

            {discountEnabled ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="courseDiscountPrice" className="block text-xs font-bold text-slate-700 mb-1.5">
                      ডিসকাউন্ট মূল্য (Discount Price BDT) *
                    </label>
                    <input
                      id="courseDiscountPrice"
                      type="number"
                      step="0.01"
                      min="10"
                      max="500000"
                      value={discountPrice}
                      onChange={(e) => setDiscountPrice(e.target.value)}
                      placeholder="নিয়মিত মূল্যের চেয়ে কম লিখুন"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-emerald-700 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      ডিসকাউন্ট মূল্য অবশ্যই নিয়মিত মূল্যের চেয়ে কম হতে হবে।
                    </p>
                    {fieldErrors.discountPrice && (
                      <p className="text-xs text-rose-600 mt-1">{fieldErrors.discountPrice}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="courseOfferLabel" className="block text-xs font-bold text-slate-700 mb-1.5">
                      অফার লেবেল (Offer Label)
                    </label>
                    <input
                      id="courseOfferLabel"
                      type="text"
                      maxLength={50}
                      value={offerLabel}
                      onChange={(e) => setOfferLabel(e.target.value)}
                      placeholder="যেমন: অফার চলছে বা ঈদ স্পেশাল"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      ফাঁকা রাখলে ডিফল্ট &ldquo;{DEFAULT_OFFER_LABEL}&rdquo; দেখাবে (সর্বোচ্চ ৫০ অক্ষর)।
                    </p>
                    {fieldErrors.offerLabel && (
                      <p className="text-xs text-rose-600 mt-1">{fieldErrors.offerLabel}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label htmlFor="courseOfferStartAt" className="block text-xs font-bold text-slate-700">
                        অফার শুরুর তারিখ ও সময় (Start · Dhaka) *
                      </label>
                      <button
                        type="button"
                        onClick={handleSetStartNow}
                        className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                      >
                        এখনই শুরু করুন
                      </button>
                    </div>
                    <input
                      id="courseOfferStartAt"
                      type="datetime-local"
                      value={offerStartAtLocal}
                      onChange={(e) => {
                        setOfferStartAtLocal(e.target.value);
                        setPreviewNowMs(Date.now());
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    {fieldErrors.offerStartAt && (
                      <p className="text-xs text-rose-600 mt-1">{fieldErrors.offerStartAt}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="courseOfferEndAt" className="block text-xs font-bold text-slate-700 mb-1.5">
                      অফার শেষের তারিখ ও সময় (End · Dhaka) *
                    </label>
                    <input
                      id="courseOfferEndAt"
                      type="datetime-local"
                      value={offerEndAtLocal}
                      onChange={(e) => {
                        setOfferEndAtLocal(e.target.value);
                        setPreviewNowMs(Date.now());
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    {fieldErrors.offerEndAt && (
                      <p className="text-xs text-rose-600 mt-1">{fieldErrors.offerEndAt}</p>
                    )}
                  </div>
                </div>

                {/* Custom Duration Helper & Renew Presets */}
                <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      <span>কাস্টম টাইমার / অফার নবায়ন করুন:</span>
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: '+১ দিন', d: 1, h: 0, m: 0 },
                        { label: '+২ দিন', d: 2, h: 0, m: 0 },
                        { label: '+৩ দিন', d: 3, h: 0, m: 0 },
                        { label: '+৭ দিন', d: 7, h: 0, m: 0 },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setDurationDays(String(preset.d));
                            setDurationHours(String(preset.h));
                            setDurationMinutes(String(preset.m));
                            applyOffsetDuration(preset.d, preset.h, preset.m);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-semibold cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 items-end">
                    <div>
                      <label htmlFor="durDays" className="block text-[11px] font-semibold text-slate-600 mb-1">
                        দিন
                      </label>
                      <input
                        id="durDays"
                        type="number"
                        min="0"
                        max="365"
                        value={durationDays}
                        onChange={(e) => setDurationDays(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="durHours" className="block text-[11px] font-semibold text-slate-600 mb-1">
                        ঘণ্টা
                      </label>
                      <input
                        id="durHours"
                        type="number"
                        min="0"
                        max="23"
                        value={durationHours}
                        onChange={(e) => setDurationHours(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="durMinutes" className="block text-[11px] font-semibold text-slate-600 mb-1">
                        মিনিট
                      </label>
                      <input
                        id="durMinutes"
                        type="number"
                        min="0"
                        max="59"
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        applyOffsetDuration(
                          Number(durationDays),
                          Number(durationHours),
                          Number(durationMinutes)
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      সময় প্রয়োগ করুন
                    </button>
                  </div>

                  {/* Live Pricing & Countdown Preview */}
                  {(() => {
                    const regNum = Number(regularPrice) || 0;
                    const discNum = Number(discountPrice) || 0;
                    const startIsoPreview = fromDhakaDatetimeInput(offerStartAtLocal);
                    const endIsoPreview = fromDhakaDatetimeInput(offerEndAtLocal);
                    const previewState = getCourseDiscountState(
                      {
                        price: regNum,
                        regularPrice: regNum,
                        discountPrice: discNum > 0 ? discNum : null,
                        discountEnabled: true,
                        offerStartAt: startIsoPreview,
                        offerEndAt: endIsoPreview,
                        offerLabel: offerLabel.trim() || DEFAULT_OFFER_LABEL,
                      },
                      previewNowMs
                    );
                    const countdown = previewState.isScheduled
                      ? previewState.untilStart
                      : previewState.remaining;

                    return (
                      <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                            <span>শুরু (Dhaka): {formatDhakaDateTime(startIsoPreview)}</span>
                          </span>
                          <span>শেষ (Dhaka): {formatDhakaDateTime(endIsoPreview)}</span>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {previewState.isActive && previewState.discountPrice !== null ? (
                              <>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                  {previewState.offerLabel}
                                </span>
                                <span className="line-through text-slate-400">
                                  {formatBDT(previewState.regularPrice)}
                                </span>
                                <span className="font-bold text-emerald-700">
                                  {formatBDT(previewState.discountPrice)}
                                </span>
                              </>
                            ) : previewState.isScheduled ? (
                              <>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  অফার শুরু হবে
                                </span>
                                <span className="font-bold text-slate-900">
                                  মূল্য: {formatBDT(previewState.regularPrice)}
                                </span>
                              </>
                            ) : previewState.isExpired ? (
                              <>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                                  অফার শেষ
                                </span>
                                <span className="font-bold text-slate-900">
                                  মূল্য: {formatBDT(previewState.regularPrice)}
                                </span>
                              </>
                            ) : (
                              <span className="text-amber-700 font-semibold">
                                বৈধ ডিসকাউন্ট মূল্য ও শুরুর চেয়ে পরের শেষ সময় নির্ধারণ করুন
                              </span>
                            )}
                          </div>

                          <div className="font-bold text-slate-900 tabular-nums">
                            {countdown.days} দিন : {countdown.hours} ঘণ্টা : {countdown.minutes} মিনিট : {countdown.seconds} সেকেন্ড
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-600">
                ডিসকাউন্ট অফার বন্ধ থাকলে কোর্স কার্ডে শুধুমাত্র নিয়মিত মূল্য ({regularPrice ? formatBDT(Number(regularPrice) || 0) : '৳০'}) দেখাবে এবং কোনো টাইমিং মিটার প্রদর্শিত হবে না।
              </p>
            )}
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label htmlFor="courseShortDesc" className="block text-xs font-bold text-slate-700">
                সংক্ষিপ্ত বিবরণ (Short Description) *
              </label>
              <span className="text-[11px] text-slate-400 tabular-nums">{shortDescription.length}/300</span>
            </div>
            <textarea
              id="courseShortDesc"
              rows={2}
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              maxLength={300}
              placeholder="ল্যান্ডিং পেজ কার্ডে প্রদর্শিত সংক্ষিপ্ত সারসংক্ষেপ..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            {fieldErrors.shortDescription && (
              <p className="text-xs text-rose-600 mt-1">{fieldErrors.shortDescription}</p>
            )}
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label htmlFor="courseFullDesc" className="block text-xs font-bold text-slate-700">
                বিস্তারিত বিবরণ (Full Description) *
              </label>
              <span className="text-[11px] text-slate-400 tabular-nums">{fullDescription.length}/4000</span>
            </div>
            <textarea
              id="courseFullDesc"
              rows={5}
              value={fullDescription}
              onChange={(e) => setFullDescription(e.target.value)}
              maxLength={4000}
              placeholder="কোর্সের বিস্তারিত সিলেবাস, লক্ষ্য ও প্রজেক্টের বর্ণনা..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            {fieldErrors.fullDescription && (
              <p className="text-xs text-rose-600 mt-1">{fieldErrors.fullDescription}</p>
            )}
          </div>

          <div>
            <label htmlFor="courseFeatures" className="block text-xs font-bold text-slate-700 mb-1.5">
              শিক্ষণীয় বিষয়সমূহ / কোর্স ফিচার (প্রতি লাইনে একটি করে লিখুন)
            </label>
            <textarea
              id="courseFeatures"
              rows={4}
              value={featuresText}
              onChange={(e) => setFeaturesText(e.target.value)}
              placeholder={"মেটা পেইড এডস ক্যাম্পেইন সেটআপ\nপিক্সেল ও কনভার্সন ট্র্যাকিং\nবাজেট অপ্টিমাইজেশন"}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            {fieldErrors.features && <p className="text-xs text-rose-600 mt-1">{fieldErrors.features}</p>}
          </div>

          {/* Search Engine Optimization (Auto SEO & Custom Overrides) */}
          {(() => {
            const effectiveSlug = slugifyClient(slug || title) || 'course-slug';
            const autoPreview = resolveCourseSeoClient({
              slug: effectiveSlug,
              title: title.trim() || 'New Online Course',
              category: category.trim(),
              shortDescription: shortDescription.trim(),
              seoTitle,
              seoDescription,
              seoKeywords: seoKeywordsText,
              seoImageAlt,
            });

            const handleResetAutoSeo = () => {
              const freshAuto = resolveCourseSeoClient({
                slug: effectiveSlug,
                title: title.trim() || 'New Online Course',
                category: category.trim(),
                shortDescription: shortDescription.trim(),
              });
              setSeoTitle(freshAuto.seoTitle);
              setSeoDescription(freshAuto.seoDescription);
              setSeoKeywordsText(freshAuto.seoKeywords.join(', '));
              setSeoImageAlt(freshAuto.seoImageAlt);
              setFieldErrors((prev) => {
                const next = { ...prev };
                delete next.seoTitle;
                delete next.seoDescription;
                delete next.seoImageAlt;
                return next;
              });
            };

            return (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Search className="w-4 h-4 text-emerald-700 shrink-0" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        সার্চ ইঞ্জিন অপ্টিমাইজেশন (Auto SEO &amp; Custom Overrides)
                      </h3>
                      <p className="text-[11px] text-slate-600">
                        খালি রাখলে নতুন ও ভবিষ্যতের কোর্সের জন্য Title, Meta Description, Keywords, JSON-LD ও Sitemap স্বয়ংক্রিয়ভাবে তৈরি হবে।
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetAutoSeo}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>অটো SEO পূরণ করুন</span>
                  </button>
                </div>

                {/* Live Google Search Snippet Preview */}
                <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-1">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Google Search Snippet Preview &amp; Sitemap URL
                  </span>
                  <div className="text-xs text-emerald-700 font-mono truncate">
                    /courses/{effectiveSlug}
                  </div>
                  <div className="text-sm sm:text-base font-semibold text-blue-700 leading-snug">
                    {autoPreview.seoTitle}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                    {autoPreview.seoDescription}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3.5">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label htmlFor="courseSeoTitle" className="block text-xs font-bold text-slate-700">
                        SEO মেটা টাইটেল (SEO Title · Optional)
                      </label>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {seoTitle.length}/120
                      </span>
                    </div>
                    <input
                      id="courseSeoTitle"
                      type="text"
                      maxLength={120}
                      value={seoTitle}
                      onChange={(e) => setSeoTitle(e.target.value)}
                      placeholder={autoPreview.seoTitle}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    {fieldErrors.seoTitle && (
                      <p className="text-xs text-rose-600 mt-1">{fieldErrors.seoTitle}</p>
                    )}
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label htmlFor="courseSeoDesc" className="block text-xs font-bold text-slate-700">
                        SEO মেটা বিবরণ (Meta Description · Optional)
                      </label>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {seoDescription.length}/300
                      </span>
                    </div>
                    <textarea
                      id="courseSeoDesc"
                      rows={2}
                      maxLength={300}
                      value={seoDescription}
                      onChange={(e) => setSeoDescription(e.target.value)}
                      placeholder={autoPreview.seoDescription}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    {fieldErrors.seoDescription && (
                      <p className="text-xs text-rose-600 mt-1">{fieldErrors.seoDescription}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="courseSeoKeywords" className="block text-xs font-bold text-slate-700 mb-1">
                        SEO কীওয়ার্ডসমূহ (কমা দিয়ে আলাদা করুন)
                      </label>
                      <input
                        id="courseSeoKeywords"
                        type="text"
                        value={seoKeywordsText}
                        onChange={(e) => setSeoKeywordsText(e.target.value)}
                        placeholder={autoPreview.seoKeywords.slice(0, 4).join(', ')}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label htmlFor="courseSeoImageAlt" className="block text-xs font-bold text-slate-700">
                          থাম্বনেইল ছবির Alt টেক্সট (Image Alt)
                        </label>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {seoImageAlt.length}/160
                        </span>
                      </div>
                      <input
                        id="courseSeoImageAlt"
                        type="text"
                        maxLength={160}
                        value={seoImageAlt}
                        onChange={(e) => setSeoImageAlt(e.target.value)}
                        placeholder={autoPreview.seoImageAlt}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      {fieldErrors.seoImageAlt && (
                        <p className="text-xs text-rose-600 mt-1">{fieldErrors.seoImageAlt}</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Sidebar: Image, Visibility, Timestamps, Submit */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">কোর্স থাম্বনেইল ছবি</h2>

            <div className="rounded-xl overflow-hidden border border-slate-200">
              <CourseThumbnail
                imageUrl={imageUrl}
                title={title || 'Course Preview'}
                slug={slug}
                category={category}
              />
            </div>

            <div>
              <label htmlFor="courseImageUrl" className="block text-xs font-semibold text-slate-700 mb-1">
                ছবির URL বা লোকাল পাথ
              </label>
              <input
                id="courseImageUrl"
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="/courses/digital-marketing.jpg"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {fieldErrors.imageUrl && <p className="text-xs text-rose-600 mt-1">{fieldErrors.imageUrl}</p>}
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-slate-500 mb-1.5">
                স্টুডিও প্রিসেট ছবি বেছে নিন:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_IMAGES.map((p) => (
                  <button
                    key={p.url}
                    type="button"
                    onClick={() => setImageUrl(p.url)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                      imageUrl === p.url
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="courseImageUpload"
                className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>অথবা ডিভাইস থেকে ছবি আপলোড করুন</span>
              </label>
              <input
                id="courseImageUpload"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageFileUpload}
                className="hidden"
              />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">প্রকাশ ও স্থিতি (Visibility)</h2>

            <label className="flex items-start space-x-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished && !isArchived}
                disabled={isArchived}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <div>
                <span className="font-bold text-slate-800 block">পাবলিক সাইটে প্রকাশ করুন (Published)</span>
                <span className="text-slate-500">
                  চালু থাকলে কোর্সটি ল্যান্ডিং পেজে দেখাবে ও গ্রাহক ক্রয় করতে পারবেন।
                </span>
              </div>
            </label>

            {existingCourse && (
              <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
                <div>তৈরির সময়: {formatDate(existingCourse.createdAt)}</div>
                <div>সর্বশেষ আপডেট: {formatDate(existingCourse.updatedAt)}</div>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              onClick={() => setSaveNextTarget('list')}
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-bold text-sm rounded-xl transition-colors flex items-center justify-center space-x-2 cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isEditMode ? 'পরিবর্তন সংরক্ষণ করুন' : 'নতুন কোর্স সংরক্ষণ করুন'}</span>
            </button>

            {!isEditMode && (
              <button
                type="submit"
                disabled={saving}
                onClick={() => setSaveNextTarget('resources')}
                className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold text-xs rounded-xl transition-colors flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" />
                <span>সংরক্ষণ করুন ও রিসোর্স যোগ করুন</span>
              </button>
            )}

            {isEditMode && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleArchiveAction(isArchived ? 'restore' : 'archive')}
                className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 border cursor-pointer ${
                  isArchived
                    ? 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
                    : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                }`}
              >
                {isArchived ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>আর্কাইভ থেকে রিস্টোর করুন</span>
                  </>
                ) : (
                  <>
                    <Archive className="w-3.5 h-3.5" />
                    <span>কোর্স আর্কাইভ করুন (ডিলিট নয়)</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Course Resources & Lessons Workflow Card */}
          <div className="bg-indigo-50/70 rounded-2xl border border-indigo-200 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2">
                <FolderOpen className="w-4 h-4 text-indigo-700 shrink-0" />
                <h2 className="text-sm font-bold text-slate-900">কোর্স রিসোর্স (Resources)</h2>
              </div>
              {isEditMode && resourceCount !== null && (
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-white text-indigo-800 border border-indigo-200">
                  {resourceCount} টি
                </span>
              )}
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {isEditMode
                ? 'এই কোর্সের জন্য Google Drive, Dropbox, OneDrive বা HTTPS রিসোর্স লিংক ও ফাইল যোগ, সম্পাদনা, অর্ডারিং ও প্রকাশ পরিচালনা করুন।'
                : 'কোর্সটি সংরক্ষণ করার পরই স্বয়ংক্রিয়ভাবে এই কোর্সের নিজস্ব Resources ও Lessons প্যানেল চালু হবে।'}
            </p>

            {isEditMode && (existingCourse?.id || courseId) && (
              <div className="flex flex-col gap-2 pt-1">
                <Link
                  to={`/admin/courses/${encodeURIComponent(existingCourse?.id || courseId || '')}/resources`}
                  className="w-full py-2.5 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Manage Resources ({resourceCount ?? '...'})</span>
                </Link>
                <Link
                  to={`/admin/courses/${encodeURIComponent(existingCourse?.id || courseId || '')}/lessons`}
                  className="w-full py-2 px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold flex items-center justify-center space-x-1.5 transition-colors"
                >
                  <Video className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Manage Lessons</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

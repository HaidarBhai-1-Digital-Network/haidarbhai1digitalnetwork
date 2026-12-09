/**
 * Admin External Support Box Link Settings Page (/admin/support-box)
 * Haidar Bhai 1 Digital Network
 *
 * Allows authenticated Admins to configure, preview, update, or remove the external
 * Google AI Studio Help Center / Support Box HTTPS URL shown to enrolled students
 * on the Student Dashboard (/student).
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  LifeBuoy,
  Save,
  Trash2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ShieldCheck,
  Info,
  Loader2,
  KeyRound,
  Copy,
  Check,
  Send,
  RefreshCw,
} from 'lucide-react';
import { useNavigate } from '../router.js';
import { AdminSubNav } from '../components/AdminSubNav.js';
import { formatDate, isSafeExternalSupportBoxHref } from '../utils/formatters.js';
import { getAdminToken, clearAdminToken } from '../utils/adminSession.js';

interface SupportBoxIntegrationInfo {
  verificationKeyConfigured: boolean;
  verificationKeyPreview: string;
  verificationKeySource: 'env' | 'admin_generated' | 'both' | 'none';
  webhookSecretConfigured: boolean;
  webhookSecretPreview: string;
  webhookSecretSource: 'env' | 'admin_generated' | 'both' | 'none';
  outboundWebhookUrl: string;
  updatedAt: string;
  updatedBy: string;
}

export const AdminSupportBoxLinkPage: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);

  const [savedUrl, setSavedUrl] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [updatedBy, setUpdatedBy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Support Box API & Webhook Integration State
  const [integration, setIntegration] = useState<SupportBoxIntegrationInfo | null>(null);
  const [revealedVerificationKey, setRevealedVerificationKey] = useState('');
  const [revealedWebhookSecret, setRevealedWebhookSecret] = useState('');
  const [rotatingVerifyKey, setRotatingVerifyKey] = useState(false);
  const [rotatingWebhookSecret, setRotatingWebhookSecret] = useState(false);
  const [webhookUrlInput, setWebhookUrlInput] = useState('');
  const [savingWebhookUrl, setSavingWebhookUrl] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [integrationError, setIntegrationError] = useState('');
  const [integrationSuccess, setIntegrationSuccess] = useState('');
  const [copiedField, setCopiedField] = useState('');

  const verificationApiUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/student/verify-external` : '';

  const getAdminHeaders = () => {
    const token = getAdminToken();
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  };

  const loadSettings = useCallback(async () => {
    const token = getAdminToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/support-box', {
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
        setErrorMsg(data.error || 'সাপোর্ট বক্স লিংক তথ্য লোড করা যায়নি।');
      } else {
        const loadedUrl = typeof data.url === 'string' ? data.url : '';
        setSavedUrl(loadedUrl);
        setUrlInput(loadedUrl);
        setUpdatedAt(typeof data.updatedAt === 'string' ? data.updatedAt : null);
        setUpdatedBy(typeof data.updatedBy === 'string' ? data.updatedBy : null);
        if (data.integration && typeof data.integration === 'object') {
          const integ = data.integration as SupportBoxIntegrationInfo;
          setIntegration(integ);
          setWebhookUrlInput(typeof integ.outboundWebhookUrl === 'string' ? integ.outboundWebhookUrl : '');
        }
      }
    } catch {
      setErrorMsg('সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const trimmed = urlInput.trim();
    if (trimmed && !isSafeExternalSupportBoxHref(trimmed)) {
      setErrorMsg(
        'অনুগ্রহ করে একটি বৈধ বাহ্যিক HTTPS লিংক লিখুন (যেমন: https://support.yourdomain.com)।'
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/admin/support-box', {
        method: 'PUT',
        headers: getAdminHeaders(),
        credentials: 'include',
        body: JSON.stringify({ url: trimmed }),
      });

      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'সাপোর্ট বক্স লিংক সেভ করতে ব্যর্থ হয়েছে।');
        return;
      }

      const nextUrl = typeof data.url === 'string' ? data.url : '';
      setSavedUrl(nextUrl);
      setUrlInput(nextUrl);
      setUpdatedAt(typeof data.updatedAt === 'string' ? data.updatedAt : null);
      setUpdatedBy(typeof data.updatedBy === 'string' ? data.updatedBy : null);
      setSuccessMsg(
        nextUrl
          ? 'সাপোর্ট বক্স লিংক সফলভাবে সেভ করা হয়েছে। এনরোলকৃত শিক্ষার্থীরা ড্যাশবোর্ডে বাটনটি দেখতে পাবেন।'
          : 'সাপোর্ট বক্স লিংক সরানো হয়েছে।'
      );
    } catch {
      setErrorMsg('নেটওয়ার্ক ত্রুটির কারণে সেভ করা যায়নি। পুনরায় চেষ্টা করুন।');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setRemoving(true);
    try {
      const res = await fetch('/api/admin/support-box', {
        method: 'DELETE',
        headers: getAdminHeaders(),
        credentials: 'include',
      });

      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'সাপোর্ট বক্স লিংক মুছতে সমস্যা হয়েছে।');
        return;
      }

      setSavedUrl('');
      setUrlInput('');
      setUpdatedAt(typeof data.updatedAt === 'string' ? data.updatedAt : null);
      setUpdatedBy(typeof data.updatedBy === 'string' ? data.updatedBy : null);
      setSuccessMsg('সাপোর্ট বক্স লিংক মুছে ফেলা হয়েছে। এখন স্টুডেন্ট ড্যাশবোর্ডে বাটনটি দেখানো হবে না।');
    } catch {
      setErrorMsg('নেটওয়ার্ক ত্রুটির কারণে লিংক মুছতে সমস্যা হয়েছে।');
    } finally {
      setRemoving(false);
    }
  };

  const handleCopyText = async (fieldId: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldId);
      setTimeout(() => {
        setCopiedField((prev) => (prev === fieldId ? '' : prev));
      }, 2200);
    } catch {
      setIntegrationError('ক্লিপবোর্ডে কপি করা যায়নি। অনুগ্রহ করে ম্যানুয়ালি সিলেক্ট করে কপি করুন।');
    }
  };

  const handleRotateVerificationKey = async () => {
    setIntegrationError('');
    setIntegrationSuccess('');
    setRotatingVerifyKey(true);
    try {
      const res = await fetch('/api/admin/support-box/rotate-verification-key', {
        method: 'POST',
        headers: getAdminHeaders(),
        credentials: 'include',
      });
      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIntegrationError(data.error || 'Verification API Key তৈরি করা যায়নি।');
        return;
      }
      if (typeof data.plainKey === 'string') {
        setRevealedVerificationKey(data.plainKey);
      }
      if (data.integration) {
        setIntegration(data.integration as SupportBoxIntegrationInfo);
      }
      setIntegrationSuccess(
        'নতুন Student Verification API Key তৈরি হয়েছে। এখনই কপি করে Support Box ওয়েবসাইটে বসান (এটি শুধু একবারই দেখানো হচ্ছে)।'
      );
    } catch {
      setIntegrationError('নেটওয়ার্ক ত্রুটির কারণে Key তৈরি করা যায়নি।');
    } finally {
      setRotatingVerifyKey(false);
    }
  };

  const handleRotateWebhookSecret = async () => {
    setIntegrationError('');
    setIntegrationSuccess('');
    setRotatingWebhookSecret(true);
    try {
      const res = await fetch('/api/admin/support-box/rotate-webhook-secret', {
        method: 'POST',
        headers: getAdminHeaders(),
        credentials: 'include',
      });
      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIntegrationError(data.error || 'COURSE_WEBHOOK_SECRET তৈরি করা যায়নি।');
        return;
      }
      if (typeof data.plainSecret === 'string') {
        setRevealedWebhookSecret(data.plainSecret);
      }
      if (data.integration) {
        setIntegration(data.integration as SupportBoxIntegrationInfo);
      }
      setIntegrationSuccess(
        'নতুন COURSE_WEBHOOK_SECRET তৈরি হয়েছে। এখনই কপি করে Support Box ওয়েবসাইটের COURSE_WEBHOOK_SECRET ঘরে বসান।'
      );
    } catch {
      setIntegrationError('নেটওয়ার্ক ত্রুটির কারণে Secret তৈরি করা যায়নি।');
    } finally {
      setRotatingWebhookSecret(false);
    }
  };

  const handleSaveWebhookUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setIntegrationError('');
    setIntegrationSuccess('');
    const trimmed = webhookUrlInput.trim();
    if (trimmed && !isSafeExternalSupportBoxHref(trimmed)) {
      setIntegrationError('অনুগ্রহ করে Support Box Webhook-এর একটি বৈধ HTTPS লিংক লিখুন।');
      return;
    }

    setSavingWebhookUrl(true);
    try {
      const res = await fetch('/api/admin/support-box/webhook-url', {
        method: 'PUT',
        headers: getAdminHeaders(),
        credentials: 'include',
        body: JSON.stringify({ webhookUrl: trimmed }),
      });
      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIntegrationError(data.error || 'Webhook URL সেভ করা যায়নি।');
        return;
      }
      if (data.integration) {
        const nextInteg = data.integration as SupportBoxIntegrationInfo;
        setIntegration(nextInteg);
        setWebhookUrlInput(nextInteg.outboundWebhookUrl || '');
      }
      setIntegrationSuccess(
        trimmed
          ? 'Support Box Outbound Webhook URL সেভ হয়েছে। এখন কোর্স এনরোলমেন্ট আপডেট হলে অটোমেটিক সিগনাল যাবে।'
          : 'Support Box Outbound Webhook URL মুছে ফেলা হয়েছে।'
      );
    } catch {
      setIntegrationError('নেটওয়ার্ক ত্রুটির কারণে Webhook URL সেভ করা যায়নি।');
    } finally {
      setSavingWebhookUrl(false);
    }
  };

  const handleTestWebhook = async () => {
    setIntegrationError('');
    setIntegrationSuccess('');
    setTestingWebhook(true);
    try {
      const res = await fetch('/api/admin/support-box/test-webhook', {
        method: 'POST',
        headers: getAdminHeaders(),
        credentials: 'include',
      });
      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIntegrationError(data.error || 'টেস্ট ওয়েবহুক পাঠানো যায়নি।');
        return;
      }
      setIntegrationSuccess(
        `Support Box Webhook-এ টেস্ট সিগনাল সফলভাবে পৌঁছেছে (HTTP ${data.statusCode || 200})।`
      );
    } catch {
      setIntegrationError('নেটওয়ার্ক ত্রুটির কারণে টেস্ট সিগনাল পাঠানো যায়নি।');
    } finally {
      setTestingWebhook(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <AdminSubNav
          title="সাপোর্ট বক্স লিংক"
          subtitle="এনরোল করা শিক্ষার্থীদের জন্য বাহ্যিক হেল্প সেন্টার / সাপোর্ট বক্স ওয়েবসাইট লিংক"
          onRefresh={loadSettings}
        />
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto" />
          <p className="text-sm font-medium text-slate-600">সাপোর্ট বক্স সেটিংস লোড হচ্ছে...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <AdminSubNav
        title="সাপোর্ট বক্স লিংক"
        subtitle="Google AI Studio-তে তৈরি হেল্প সেন্টার / সাপোর্ট বক্স ওয়েবসাইটের HTTPS লিংক পরিচালনা করুন"
        onRefresh={loadSettings}
      />

      {/* Info Banner */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3 text-xs sm:text-sm text-emerald-950">
        <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">শুধুমাত্র এনরোল করা শিক্ষার্থীদের জন্য</p>
          <p className="text-emerald-900 leading-relaxed">
            এখানে সেভ করা লিংকটি সার্ভারে স্থায়ীভাবে সংরক্ষিত হবে। যেসব শিক্ষার্থী কমপক্ষে একটি কোর্স সফলভাবে
            ক্রয় ও এনরোল করেছেন, কেবল তাদের Student Dashboard-এ <strong>“সাপোর্ট বক্স”</strong> বাটনটি
            দেখাবে এবং ক্লিক করলে সরাসরি আপনার সাপোর্ট ওয়েবসাইটে নিয়ে যাবে।
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Card */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <LifeBuoy className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                সাপোর্ট বক্স ওয়েবসাইট লিংক সেটআপ
              </h2>
              <p className="text-xs text-slate-500">
                নিরাপত্তার জন্য শুধুমাত্র বৈধ বাহ্যিক HTTPS (https://) লিংক গ্রহণযোগ্য।
              </p>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="support-box-url-input"
                className="block text-xs sm:text-sm font-bold text-slate-800"
              >
                সাপোর্ট বক্স / হেল্প সেন্টার URL (HTTPS)
              </label>
              <input
                id="support-box-url-input"
                type="url"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setErrorMsg('');
                  setSuccessMsg('');
                }}
                placeholder="https://your-support-center.run.app"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              />
              <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  Google AI Studio-তে তৈরি ও ডেপ্লয় করা আলাদা সাপোর্ট ওয়েবসাইটের সম্পূর্ণ HTTPS ঠিকানা দিন।
                </span>
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={saving || removing}
                className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{saving ? 'সেভ হচ্ছে...' : 'লিংক সেভ করুন'}</span>
              </button>

              {savedUrl && (
                <button
                  type="button"
                  disabled={saving || removing}
                  onClick={handleRemove}
                  className="inline-flex items-center space-x-1.5 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  {removing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  <span>{removing ? 'মুছে ফেলা হচ্ছে...' : 'লিংক সরান'}</span>
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Status & Preview Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
            বর্তমান স্ট্যাটাস ও প্রিভিউ
          </h3>

          {savedUrl && isSafeExternalSupportBoxHref(savedUrl) ? (
            <div className="space-y-4">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>সক্রিয় (এনরোল করা শিক্ষার্থীরা দেখতে পাবে)</span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="text-[11px] font-semibold text-slate-500">সংরক্ষিত লিংক</p>
                <p className="text-xs font-mono text-slate-800 break-all">{savedUrl}</p>
              </div>

              {updatedAt && (
                <div className="text-[11px] text-slate-500 space-y-0.5">
                  <p>সর্বশেষ আপডেট: {formatDate(updatedAt)}</p>
                  {updatedBy && <p>আপডেট করেছেন: {updatedBy}</p>}
                </div>
              )}

              <a
                href={savedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
              >
                <LifeBuoy className="w-4 h-4 text-emerald-400" />
                <span>সাপোর্ট বক্স প্রিভিউ খুলুন</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold">
                <span>এখনো কোনো লিংক সেভ করা হয়নি</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                বর্তমানে স্টুডেন্ট ড্যাশবোর্ডে সাপোর্ট বক্স বাটনটি দেখানো হচ্ছে না। লিংক সেভ করলে সাথে সাথে
                এনরোল করা শিক্ষার্থীদের জন্য বাটনটি সক্রিয় হয়ে যাবে।
              </p>
            </div>
          )}
        </div>
      </div>

      {/* External Support Box / AI Engine API & Environment Variables Bridge */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Support Box / AI Engine ইন্টিগ্রেশন ও Environment Variables
              </h2>
              <p className="text-xs text-slate-600">
                অন্য সাপোর্ট ওয়েবসাইটে শিক্ষার্থী যাচাই ও কোর্স ওয়েবহুক সেটআপ করার জন্য এখান থেকে API URL এবং সিক্রেট কী সংগ্রহ করুন।
              </p>
            </div>
          </div>
        </div>

        {integrationError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{integrationError}</span>
          </div>
        )}

        {integrationSuccess && (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{integrationSuccess}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 1. Student Verification API URL & Key */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                ১. Student Verification API (URL ও Key)
              </h3>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                  integration?.verificationKeyConfigured
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {integration?.verificationKeyConfigured
                  ? `সক্রিয় (${integration.verificationKeyPreview})`
                  : 'সেট করা নেই'}
              </span>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-slate-700">
                STUDENT_VERIFICATION_API_URL (কপি করে Support Box-এ বসান):
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 rounded-lg bg-white border border-slate-200 text-[11px] font-mono text-slate-800 break-all">
                  {verificationApiUrl}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopyText('verify-url', verificationApiUrl)}
                  className="px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedField === 'verify-url' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedField === 'verify-url' ? 'কপিড' : 'কপি'}</span>
                </button>
              </div>
            </div>

            {revealedVerificationKey && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 space-y-1.5">
                <p className="text-[11px] font-bold text-emerald-900">
                  নতুন STUDENT_VERIFICATION_API_KEY (শুধু একবারই দেখানো হচ্ছে):
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-2.5 py-1.5 rounded bg-white border border-emerald-200 text-[11px] font-mono text-slate-900 break-all">
                    {revealedVerificationKey}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopyText('verify-key', revealedVerificationKey)}
                    className="px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedField === 'verify-key' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedField === 'verify-key' ? 'কপিড' : 'কপি'}</span>
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={rotatingVerifyKey}
              onClick={handleRotateVerificationKey}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {rotatingVerifyKey ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>
                {integration?.verificationKeyConfigured
                  ? 'নতুন Verification Key রোটেশন করুন'
                  : 'Verification API Key জেনারেট করুন'}
              </span>
            </button>
          </div>

          {/* 2. Course Webhook Secret & Optional Outbound Webhook URL */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                ২. COURSE_WEBHOOK_SECRET ও Webhook ডেলিভারি
              </h3>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                  integration?.webhookSecretConfigured
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {integration?.webhookSecretConfigured
                  ? `সক্রিয় (${integration.webhookSecretPreview})`
                  : 'সেট করা নেই'}
              </span>
            </div>

            {revealedWebhookSecret && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 space-y-1.5">
                <p className="text-[11px] font-bold text-emerald-900">
                  নতুন COURSE_WEBHOOK_SECRET (শুধু একবারই দেখানো হচ্ছে):
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-2.5 py-1.5 rounded bg-white border border-emerald-200 text-[11px] font-mono text-slate-900 break-all">
                    {revealedWebhookSecret}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopyText('webhook-secret', revealedWebhookSecret)}
                    className="px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedField === 'webhook-secret' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedField === 'webhook-secret' ? 'কপিড' : 'কপি'}</span>
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={rotatingWebhookSecret}
              onClick={handleRotateWebhookSecret}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {rotatingWebhookSecret ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>
                {integration?.webhookSecretConfigured
                  ? 'নতুন COURSE_WEBHOOK_SECRET রোটেশন করুন'
                  : 'COURSE_WEBHOOK_SECRET জেনারেট করুন'}
              </span>
            </button>

            <form onSubmit={handleSaveWebhookUrl} className="space-y-2 pt-2 border-t border-slate-200">
              <label
                htmlFor="support-box-webhook-url-input"
                className="block text-[11px] font-bold text-slate-700"
              >
                ঐচ্ছিক: Support Box Webhook Receiver URL (যদি ওই সাইটের কোনো Webhook endpoint থাকে)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="support-box-webhook-url-input"
                  type="url"
                  value={webhookUrlInput}
                  onChange={(e) => {
                    setWebhookUrlInput(e.target.value);
                    setIntegrationError('');
                    setIntegrationSuccess('');
                  }}
                  placeholder="https://your-support-center.run.app/api/webhooks/course"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="submit"
                  disabled={savingWebhookUrl}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:bg-slate-400 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {savingWebhookUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>সেভ</span>
                </button>
              </div>
              {integration?.outboundWebhookUrl && (
                <button
                  type="button"
                  disabled={testingWebhook}
                  onClick={handleTestWebhook}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                >
                  {testingWebhook ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>টেস্ট ওয়েবহুক সিগনাল পাঠান</span>
                </button>
              )}
            </form>
          </div>
        </div>

        {/* 3. Clear 5-Variable Mapping Cheat Sheet */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 text-slate-100 space-y-2.5 text-xs">
          <p className="font-bold text-emerald-400">
            Support Box (AI Studio) ওয়েবসাইটের ৫টি Environment Variable কীভাবে পূরণ করবেন:
          </p>
          <ul className="space-y-1.5 text-slate-300 list-disc list-inside leading-relaxed">
            <li>
              <code className="text-white font-semibold">COURSE_WEBHOOK_SECRET</code> — উপরের বক্স থেকে{' '}
              <strong>COURSE_WEBHOOK_SECRET জেনারেট</strong> করে পাওয়া কোডটি দিন (এবং আমাদের সাইটের Netlify Env-এও একই কোড দিতে পারেন)।
            </li>
            <li>
              <code className="text-white font-semibold">STUDENT_VERIFICATION_API_URL</code> — উপরের{' '}
              <code className="text-emerald-300">{verificationApiUrl}</code> ঠিকানাটি কপি করে দিন।
            </li>
            <li>
              <code className="text-white font-semibold">STUDENT_VERIFICATION_API_KEY / SECRET / TOKEN</code> — উপরের{' '}
              <strong>Verification API Key জেনারেট</strong> করে পাওয়া <code className="text-emerald-300">hbnver_...</code> কী-টি দিন।
            </li>
            <li>
              <code className="text-white font-semibold">UPSTASH_REDIS_REST_URL</code> এবং{' '}
              <code className="text-white font-semibold">UPSTASH_REDIS_REST_TOKEN</code> — এই দুটি আমাদের কোর্স ওয়েবসাইট থেকে নয়; আপনার{' '}
              <strong>Upstash.com</strong> অ্যাকাউন্টে একটি ফ্রি Redis ডাটাবেজ খুলে তার REST API অংশ থেকে কপি করে বসাতে হবে।
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};

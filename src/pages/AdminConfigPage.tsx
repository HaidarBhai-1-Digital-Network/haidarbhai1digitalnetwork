/**
 * Admin In-App Configuration and Diagnostics Page (/admin/config)
 * Haidar Bhai 1 Digital Network
 *
 * Displays presence/absence of all environment variables and callback URLs
 * WITHOUT EVER revealing sensitive secrets or signature keys.
 */

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Server,
  Lock,
  Copy,
  Check,
  Globe,
  Database,
  Smartphone,
  Save,
  Loader2,
  Zap,
  KeyRound,
  RefreshCw,
  Send,
  ShieldCheck,
  Upload,
  Trash2,
} from 'lucide-react';
import { useNavigate } from '../router.js';
import { AdminSubNav } from '../components/AdminSubNav.js';
import { getAdminToken, clearAdminToken } from '../utils/adminSession.js';
import {
  BkashAccountType,
  BkashSmsReceipt,
  BkashSmsWebhookStatus,
} from '../types/index.js';

interface ConfigStatus {
  mode: 'sandbox' | 'live';
  isNetlify?: boolean;
  isProductionRuntime?: boolean;
  isDemoStudentModeAllowed?: boolean;
  appBaseUrl: string | null;
  isAppBaseUrlExplicitlySet: boolean;
  appBaseUrlWarning?: string | null;
  isUsingFirestore: boolean;
  firestoreHealth?: {
    ok: boolean;
    mode: 'firestore' | 'memory';
    error: string | null;
    rawCode?: string | null;
  };
  productionReadiness?: {
    isLiveMode: boolean;
    isSandboxMode: boolean;
    hasCredentials: boolean;
    hasHttpsDomain: boolean;
    hasAppBaseUrlEnv: boolean;
    hasFirestore?: boolean;
    hasAdminAuth?: boolean;
    statusText: string;
    isReadyForLive: boolean;
  };
  firebase: {
    isConfigured: boolean;
    isStorageBucketConfigured?: boolean;
    projectId?: string | null;
    projectIdPresent: boolean;
    clientEmailPresent: boolean;
    privateKeyPresent: boolean;
    privateKeyValid?: boolean;
    privateKeyError?: string | null;
    projectMismatchWarning?: string | null;
    storageBucketPresent?: boolean;
  };
  isCloudStorageActive?: boolean;
  isStorageReady?: boolean;
  resourceSource?: string;
  admin: {
    isConfigured: boolean;
    adminEmailConfigured: boolean;
    adminPasswordConfigured: boolean;
    adminJwtSecretConfigured: boolean;
    adminJwtSecretError?: string | null;
    smtpConfigured?: boolean;
    emailOtpRecoveryReady?: boolean;
  };
  bkashSmsWebhookConfigured?: boolean;
  bkashSmsWebhookUrl?: string | null;
  limits: {
    minAmountBdt: number;
    maxAmountBdt: number;
  };
}

export const AdminConfigPage: React.FC = () => {
  const navigate = useNavigate();
  const [configData, setConfigData] = useState<ConfigStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [bkashReceiveNumber, setBkashReceiveNumber] = useState('01738138857');
  const [bkashAccountType, setBkashAccountType] = useState<BkashAccountType>('personal');
  const [bkashInstructionNote, setBkashInstructionNote] = useState('');
  const [savingBkash, setSavingBkash] = useState(false);
  const [bkashSaveNotice, setBkashSaveNotice] = useState('');
  const [bkashSaveError, setBkashSaveError] = useState('');

  const [smsStatus, setSmsStatus] = useState<BkashSmsWebhookStatus | null>(null);
  const [smsReceipts, setSmsReceipts] = useState<BkashSmsReceipt[]>([]);
  const [togglingSmsAuto, setTogglingSmsAuto] = useState(false);
  const [rotatingSecret, setRotatingSecret] = useState(false);
  const [newlyGeneratedSecret, setNewlyGeneratedSecret] = useState('');
  const [smsActionNotice, setSmsActionNotice] = useState('');
  const [smsActionError, setSmsActionError] = useState('');
  const [bulkSmsText, setBulkSmsText] = useState('');
  const [syncingBatch, setSyncingBatch] = useState(false);
  const [batchSummary, setBatchSummary] = useState<{
    totalBlocks: number;
    matchedPaid: number;
    alreadyMatchedOrPaid: number;
    storedUnmatched: number;
    shortPayments: number;
    reviewRequired: number;
    ignored: number;
    invalid: number;
  } | null>(null);

  // Browser-only local Service Account JSON helper (never uploaded or persisted)
  const [showJsonHelper, setShowJsonHelper] = useState(false);
  const [jsonHelperError, setJsonHelperError] = useState('');
  const [parsedSaVars, setParsedSaVars] = useState<{
    projectId: string;
    clientEmail: string;
    privateKeyEscaped: string;
    privateKeyBase64: string;
    suggestedBucket: string;
  } | null>(null);

  useEffect(() => {
    const token = getAdminToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }

    Promise.all([
      fetch('/api/admin/config-status', {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      }),
      fetch('/api/admin/bkash-settings', {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      }),
      fetch('/api/admin/bkash-sms-settings', {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      }),
    ])
      .then(async ([cfgRes, bkashRes, smsRes]) => {
        if (
          cfgRes.status === 401 ||
          cfgRes.status === 403 ||
          bkashRes.status === 401 ||
          bkashRes.status === 403 ||
          smsRes.status === 401 ||
          smsRes.status === 403
        ) {
          clearAdminToken();
          navigate('/admin/login');
          return;
        }
        const cfgData = await cfgRes.json().catch(() => null);
        if (cfgData) setConfigData(cfgData);

        const bkashData = await bkashRes.json().catch(() => null);
        if (bkashData?.settings) {
          setBkashReceiveNumber(bkashData.settings.receiveNumber || '01738138857');
          setBkashAccountType(bkashData.settings.accountType || 'personal');
          setBkashInstructionNote(bkashData.settings.instructionNote || '');
        }

        const smsData = await smsRes.json().catch(() => null);
        if (smsData?.settings) {
          setSmsStatus(smsData.settings);
        }
        if (Array.isArray(smsData?.receipts)) {
          setSmsReceipts(smsData.receipts);
        }
      })
      .catch((err) => console.error('Failed to load config status:', err))
      .finally(() => setLoading(false));
  }, [navigate]);

  const handleSaveBkashSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBkash(true);
    setBkashSaveNotice('');
    setBkashSaveError('');
    const token = getAdminToken();

    try {
      const res = await fetch('/api/admin/bkash-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          receiveNumber: bkashReceiveNumber.trim(),
          accountType: bkashAccountType,
          instructionNote: bkashInstructionNote.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setBkashSaveError(data.error || 'বিকাশ সেটিংস সংরক্ষণ করা যায়নি।');
      } else {
        setBkashReceiveNumber(data.settings.receiveNumber);
        setBkashAccountType(data.settings.accountType);
        setBkashInstructionNote(data.settings.instructionNote);
        setBkashSaveNotice('বিকাশ নম্বর ও পেমেন্ট নির্দেশনা সফলভাবে আপডেট হয়েছে।');
      }
    } catch {
      setBkashSaveError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      setSavingBkash(false);
    }
  };

  const handleToggleSmsAutoVerify = async () => {
    if (!smsStatus) return;
    setTogglingSmsAuto(true);
    setSmsActionNotice('');
    setSmsActionError('');
    const token = getAdminToken();
    const nextValue = !smsStatus.autoVerifyEnabled;

    try {
      const res = await fetch('/api/admin/bkash-sms-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ autoVerifyEnabled: nextValue }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setSmsActionError(data.error || 'অটো-ভেরিফিকেশন টগল আপডেট করা যায়নি।');
      } else {
        setSmsStatus(data.settings);
        setSmsActionNotice(
          nextValue
            ? 'bKash SMS অটো-ভেরিফিকেশন ও স্বয়ংক্রিয় ক্লাস অ্যাক্সেস চালু করা হয়েছে।'
            : 'bKash SMS অটো-ভেরিফিকেশন সাময়িকভাবে বন্ধ করা হয়েছে (SMS সংরক্ষিত থাকবে)।'
        );
      }
    } catch {
      setSmsActionError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      setTogglingSmsAuto(false);
    }
  };

  const handleRotateSmsSecret = async () => {
    setRotatingSecret(true);
    setSmsActionNotice('');
    setSmsActionError('');
    const token = getAdminToken();

    try {
      const res = await fetch('/api/admin/bkash-sms/rotate-secret', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.plainSecret) {
        setSmsActionError(data.error || 'নতুন Webhook Secret Key তৈরি করা যায়নি।');
      } else {
        setNewlyGeneratedSecret(data.plainSecret);
        if (data.settings) setSmsStatus(data.settings);
        setSmsActionNotice('নতুন Webhook Secret Key তৈরি হয়েছে। নিচের বক্স থেকে কপি করে ফোনে সেট করুন।');
      }
    } catch {
      setSmsActionError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      setRotatingSecret(false);
    }
  };

  const handleBatchSmsSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkSmsText.trim()) {
      setSmsActionError('কমপক্ষে একটি বিকাশ SMS টেক্সট পেস্ট করুন।');
      return;
    }
    setSyncingBatch(true);
    setSmsActionNotice('');
    setSmsActionError('');
    setBatchSummary(null);
    const token = getAdminToken();

    try {
      const res = await fetch('/api/admin/bkash-sms/sync-batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ rawText: bulkSmsText }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setSmsActionError(data.error || 'অফলাইন SMS সিঙ্ক সম্পন্ন করা যায়নি।');
      } else {
        setBatchSummary(data.summary);
        if (Array.isArray(data.receipts)) {
          setSmsReceipts(data.receipts);
        }
        setBulkSmsText('');
        setSmsActionNotice(
          `সিঙ্ক সম্পন্ন: ${data.summary?.matchedPaid || 0}টি অর্ডার অটো-অ্যাক্টিভ হয়েছে, ${data.summary?.shortPayments || 0}টি Short Payment শনাক্ত হয়েছে।`
        );
      }
    } catch {
      setSmsActionError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      setSyncingBatch(false);
    }
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleParseLocalServiceAccountJson = (rawText: string) => {
    setJsonHelperError('');
    setParsedSaVars(null);
    const trimmed = rawText.trim();
    if (!trimmed) return;
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const projectId = typeof parsed.project_id === 'string' ? parsed.project_id.trim() : '';
      const clientEmail = typeof parsed.client_email === 'string' ? parsed.client_email.trim() : '';
      const rawKey = typeof parsed.private_key === 'string' ? parsed.private_key : '';

      if (!projectId || !clientEmail || !clientEmail.includes('@') || !rawKey) {
        setJsonHelperError(
          'এই JSON ফাইলে project_id, client_email এবং private_key পাওয়া যায়নি। Firebase Console → Service accounts → Generate new private key ফাইলটি সিলেক্ট করুন।'
        );
        return;
      }

      const normalizedPem = rawKey.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\r\n?/g, '\n').trim();
      if (!normalizedPem.includes('-----BEGIN') || !normalizedPem.includes('PRIVATE KEY-----')) {
        setJsonHelperError('JSON ফাইলের private_key অংশটি অসম্পূর্ণ বা সঠিক PEM ফরম্যাটে নেই।');
        return;
      }

      const escapedSingleLine = normalizedPem.replace(/\n/g, '\\n') + '\\n';
      const bytes = new TextEncoder().encode(`${normalizedPem}\n`);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 1) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64SingleLine = btoa(binary);

      setParsedSaVars({
        projectId,
        clientEmail,
        privateKeyEscaped: escapedSingleLine,
        privateKeyBase64: base64SingleLine,
        suggestedBucket: `${projectId}.firebasestorage.app`,
      });
    } catch {
      setJsonHelperError('বৈধ JSON ফরম্যাট নয়। ডাউনলোড করা .json ফাইলটি সরাসরি সিলেক্ট করুন।');
    }
  };

  const handleJsonFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 200 * 1024) {
      setJsonHelperError('ফাইলটি অনেক বড়। সঠিক Firebase Service Account JSON ফাইল সিলেক্ট করুন।');
      return;
    }
    const text = await file.text();
    handleParseLocalServiceAccountJson(text);
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center text-slate-500">
        কনফিগারেশন স্ট্যাটাস পরীক্ষা করা হচ্ছে...
      </div>
    );
  }

  if (!configData) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <p className="text-rose-600 font-semibold">কনফিগারেশন স্ট্যাটাস লোড করা যায়নি।</p>
      </div>
    );
  }

  const readiness = configData.productionReadiness;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <AdminSubNav
        title="সিস্টেম কনফিগারেশন ও অডিট ডায়াগনস্টিকস"
        subtitle="পরিবেশ ভেরিয়েবল উপস্থিতি, গেটওয়ে ইন্টিগ্রেশন এবং প্রোডাকশন রেডিনেস চেকলিস্ট"
        rightActions={
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
              configData.mode === 'live'
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                : 'bg-amber-100 text-amber-900 border border-amber-300'
            }`}
          >
            {configData.mode.toUpperCase()} MODE
          </span>
        }
      />

      {/* Production Readiness Status Box */}
      {readiness && (
        <div
          className={`p-5 rounded-2xl border ${
            readiness.isReadyForLive
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-start space-x-3">
            {readiness.isReadyForLive ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 text-xs">
              <span className="font-bold text-sm block">
                {readiness.statusText}
              </span>
              <p className="leading-relaxed">
                {readiness.isSandboxMode
                  ? 'বর্তমান সিস্টেমটি লোকাল ডেভেলপমেন্ট মোডে রয়েছে। প্রোডাকশনে ডিপ্লয় করার সময় Firebase Firestore, অ্যাডমিন ক্রেডেনশিয়াল এবং HTTPS ডোমেন (APP_BASE_URL) কনফিগার করতে হবে।'
                  : readiness.isReadyForLive
                  ? 'সিস্টেমটি সম্পূর্ণ প্রোডাকশন রেডি অবস্থায় রয়েছে (bKash + Firestore + Admin Auth Active)।'
                  : 'প্রোডাকশন কনফিগারেশন অসম্পূর্ণ। Firebase Firestore, অ্যাডমিন ক্রেডেনশিয়াল ও HTTPS ডোমেন (APP_BASE_URL) চেক করুন।'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Security Banner */}
      <div className="bg-slate-900 text-white p-5 rounded-2xl flex items-start space-x-3 text-xs leading-relaxed">
        <Lock className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-emerald-400 block text-sm mb-0.5">
            নিরাপত্তা গ্যারান্টি (Zero Exposure Architecture)
          </span>
          <p className="text-slate-300">
            এই পেজে কোনো সময় ডাটাবেজ প্রাইভেট কি, SMTP পাসওয়ার্ড বা ADMIN_JWT_SECRET-এর আসল মান প্রদর্শিত হয় না। শুধুমাত্র পরিবেশ ভেরিয়েবলসমূহের উপস্থিতি ও যাচাইকরণ নিশ্চিত করা হয়।
          </p>
        </div>
      </div>

      {/* Section 0: Configurable Manual bKash Payment Settings */}
      <div className="bg-[#F2FFF9] rounded-2xl border-2 border-[#4BE2A5] p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#B7F2D6] pb-3">
          <div className="flex items-center space-x-2">
            <Smartphone className="w-5 h-5 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">
              বিকাশ ম্যানুয়াল পেমেন্ট নম্বর ও নির্দেশনা সেটিংস
            </h2>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
            সক্রিয় পেমেন্ট মাধ্যম
          </span>
        </div>

        <p className="text-xs text-slate-700 leading-relaxed">
          কোর্স কেনার পপআপ মডাল এবং চেকআউট পেজে শিক্ষার্থীকে নিচের বিকাশ নম্বর ও নির্দেশনা দেখানো হবে। এখান থেকে যেকোনো সময় নম্বর পরিবর্তন করতে পারবেন।
        </p>

        {bkashSaveNotice && (
          <div className="p-3 bg-emerald-100 border border-emerald-300 rounded-xl text-xs text-emerald-900 font-semibold">
            {bkashSaveNotice}
          </div>
        )}
        {bkashSaveError && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-semibold">
            {bkashSaveError}
          </div>
        )}

        <form onSubmit={handleSaveBkashSettings} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bkashReceiveNumInput" className="block text-xs font-bold text-slate-800 mb-1.5">
                টাকা গ্রহণের বিকাশ নম্বর (১১ ডিজিট)
              </label>
              <input
                id="bkashReceiveNumInput"
                type="text"
                required
                value={bkashReceiveNumber}
                onChange={(e) => setBkashReceiveNumber(e.target.value)}
                placeholder="01738138857"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-emerald-300 font-mono text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="bkashAccTypeSelect" className="block text-xs font-bold text-slate-800 mb-1.5">
                অ্যাকাউন্টের ধরন
              </label>
              <select
                id="bkashAccTypeSelect"
                value={bkashAccountType}
                onChange={(e) => setBkashAccountType(e.target.value as BkashAccountType)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-emerald-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="personal">Personal (Send Money)</option>
                <option value="merchant">Merchant (Payment)</option>
                <option value="agent">Agent (Cash Out)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="bkashInstructionInput" className="block text-xs font-bold text-slate-800 mb-1.5">
              গ্রাহকের জন্য পেমেন্ট নির্দেশনা
            </label>
            <textarea
              id="bkashInstructionInput"
              rows={2}
              maxLength={400}
              value={bkashInstructionNote}
              onChange={(e) => setBkashInstructionNote(e.target.value)}
              placeholder="উপরের বিকাশ নম্বরে নির্ধারিত টাকা Send Money করে TrxID সাবমিট করুন।"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-emerald-300 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={savingBkash}
            className="inline-flex items-center space-x-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-400 text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            {savingBkash ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>বিকাশ সেটিংস সেভ করুন</span>
          </button>
        </form>
      </div>

      {/* Section 0.5: bKash SMS Auto-Matching & Offline Catch-up System */}
      <div className="bg-white rounded-2xl border-2 border-emerald-200 p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2">
            <Zap className="w-5 h-5 text-emerald-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                bKash SMS অটো-ম্যাচিং ও স্বয়ংক্রিয় ক্লাস অ্যাক্সেস
              </h2>
              <p className="text-[11px] text-slate-500">
                পার্সোনাল Send Money SMS এলেই TrxID ও টাকা মিলিয়ে অটোমেটিক ক্লাস চালু হবে (কম টাকায় অটো-লক)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleSmsAutoVerify}
            disabled={togglingSmsAuto || !smsStatus}
            className={`inline-flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              smsStatus?.autoVerifyEnabled
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
            }`}
          >
            {togglingSmsAuto ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" />
            )}
            <span>
              {smsStatus?.autoVerifyEnabled ? 'অটো-অ্যাক্সেস চালু (Active)' : 'অটো-অ্যাক্সেস বন্ধ (Paused)'}
            </span>
          </button>
        </div>

        {smsActionNotice && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 font-semibold">
            {smsActionNotice}
          </div>
        )}
        {smsActionError && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-semibold">
            {smsActionError}
          </div>
        )}

        {/* Webhook URL & Secret Key */}
        {(() => {
          const baseOrigin =
            configData.appBaseUrl ||
            (typeof window !== 'undefined' ? window.location.origin : '');
          const smsWebhookUrl = `${baseOrigin}/api/payment/bkash-sms-webhook`;
          return (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-800 block">
                  Android SMS Forwarder Webhook URL (POST):
                </span>
                <div className="flex items-center bg-white rounded-lg border border-slate-300 p-2 font-mono text-[11px] text-slate-800">
                  <span className="flex-1 truncate" title={smsWebhookUrl}>
                    {smsWebhookUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(smsWebhookUrl, 'bkash_sms_url')}
                    className="ml-2 p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                    title="URL কপি করুন"
                  >
                    {copiedKey === 'bkash_sms_url' ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  ফোন অফলাইনে থাকলে SMS Forwarder অ্যাপে <strong>Retry / Queue</strong> চালু রাখুন—অনলাইনে ফিরলেই অটো-অ্যাক্টিভ হবে।
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-emerald-600" />
                    <span>Webhook Secret Key:</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      smsStatus?.secretConfigured
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {smsStatus?.secretConfigured
                      ? `সক্রিয় (${smsStatus.secretPreview || 'Configured'})`
                      : 'তৈরি করা হয়নি'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRotateSmsSecret}
                    disabled={rotatingSecret}
                    className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer"
                  >
                    {rotatingSecret ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {smsStatus?.secretConfigured
                        ? 'নতুন Secret Key তৈরি (Rotate)'
                        : 'Secret Key তৈরি করুন'}
                    </span>
                  </button>
                  <span className="text-[11px] text-slate-500">
                    শুধুমাত্র SHA-256 হ্যাশ ডাটাবেজে থাকে।
                  </span>
                </div>

                {newlyGeneratedSecret && (
                  <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg space-y-1.5">
                    <span className="text-[11px] font-bold text-emerald-900 block">
                      একবারের জন্য প্রদর্শিত Secret Key — এখনই কপি করে ফোনের অ্যাপে বসান:
                    </span>
                    <div className="flex items-center bg-white rounded border border-emerald-300 p-2 font-mono text-[11px] text-emerald-950">
                      <span className="flex-1 break-all">{newlyGeneratedSecret}</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(newlyGeneratedSecret, 'bkash_sms_secret')}
                        className="ml-2 p-1 text-emerald-700 hover:text-emerald-950 cursor-pointer shrink-0"
                        title="সিক্রেট কপি করুন"
                      >
                        {copiedKey === 'bkash_sms_secret' ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* Setup Guide + JSON Template */}
        <div className="p-4 bg-slate-900 text-slate-200 rounded-xl text-xs space-y-2">
          <strong className="text-emerald-400 block">
            ফোনে সেটআপ গাইড (SMS Forwarder / MacroDroid):
          </strong>
          <ol className="list-decimal list-inside space-y-1 text-[11px] leading-relaxed text-slate-300">
            <li>বিকাশ সিম যে Android ফোনে আছে, সেখানে SMS Forwarder (অথবা HTTP Request / MacroDroid) অ্যাপ ইনস্টল করুন।</li>
            <li>Sender বা Keyword ফিল্টারে <code className="text-emerald-300">bKash</code> বা <code className="text-emerald-300">TrxID</code> দিন, আর Method হিসেবে <code className="text-emerald-300">POST</code> নির্বাচন করুন।</li>
            <li>
              Header দিন <code className="text-emerald-300">X-Webhook-Secret: আপনার_Secret_Key</code> এবং JSON Body দিন:{' '}
              <code className="text-emerald-300">{'{"message": "%msg%"}'}</code>
            </li>
          </ol>
        </div>

        {/* Offline Catch-up Bulk SMS Sync */}
        <form onSubmit={handleBatchSmsSync} className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                অফলাইন ক্যাচ-আপ (Bulk SMS Sync)
              </h3>
              <p className="text-[11px] text-slate-600">
                ফোন বা আপনি অফলাইনে থাকার সময় মিস হওয়া একাধিক bKash SMS ইনবক্স থেকে কপি করে এখানে পেস্ট করলে ১ ক্লিকেই সব Pending অর্ডার অটো-ভেরিফাই হবে।
              </p>
            </div>
          </div>

          <textarea
            rows={4}
            value={bulkSmsText}
            onChange={(e) => setBulkSmsText(e.target.value)}
            placeholder={`You have received Tk 2,000.00 from 01712345678. Fee Tk 0.00. Balance Tk 15,200.00. TrxID 9GB74KL91A at 01/12/2026 14:30\nYou have received Tk 1,500.00 from 01812345678. TrxID 8CD22MM90P`}
            className="w-full p-3 rounded-xl bg-white border border-amber-300 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              disabled={syncingBatch}
              className="inline-flex items-center space-x-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-400 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              {syncingBatch ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>সবগুলো SMS ম্যাচ ও অ্যাক্সেস চালু করুন</span>
            </button>

            {batchSummary && (
              <span className="text-[11px] font-semibold text-slate-700">
                মোট: {batchSummary.totalBlocks} • অ্যাক্টিভ: {batchSummary.matchedPaid} • আগে থেকে পেইড:{' '}
                {batchSummary.alreadyMatchedOrPaid} • Short Pay: {batchSummary.shortPayments} • সংরক্ষিত:{' '}
                {batchSummary.storedUnmatched}
              </span>
            )}
          </div>
        </form>

        {/* Recent SMS Receipts Table */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold text-slate-800">
            সাম্প্রতিক প্রাপ্ত বিকাশ SMS লগ ({smsReceipts.length})
          </h3>
          {smsReceipts.length === 0 ? (
            <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-4 text-center">
              এখনো কোনো bKash SMS ওয়েবহুক বা বাল্ক সিঙ্কের মাধ্যমে আসেনি।
            </p>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 font-bold">TrxID</th>
                    <th className="py-2.5 px-3 font-bold">প্রাপ্ত টাকা</th>
                    <th className="py-2.5 px-3 font-bold">উৎস</th>
                    <th className="py-2.5 px-3 font-bold">অবস্থা</th>
                    <th className="py-2.5 px-3 font-bold">ম্যাচকৃত অর্ডার / নোট</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {smsReceipts.map((r) => (
                    <tr key={r.trxId} className="hover:bg-slate-50/80">
                      <td className="py-2 px-3 font-mono font-bold text-slate-900">{r.trxId}</td>
                      <td className="py-2 px-3 font-bold text-emerald-700">৳{r.amount}</td>
                      <td className="py-2 px-3 text-slate-600">
                        {r.source === 'android_webhook' ? 'Phone Webhook' : 'Bulk Sync'} ({r.channel})
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-bold text-[10px] ${
                            r.status === 'matched_paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : r.status === 'short_payment'
                              ? 'bg-rose-100 text-rose-800'
                              : r.status === 'review_required'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-600 max-w-xs truncate" title={r.note || r.rawPreview}>
                        {r.matchedTranId ? (
                          <span className="font-mono font-semibold text-slate-800 mr-1.5">
                            {r.matchedTranId}
                          </span>
                        ) : null}
                        <span>{r.note || r.rawPreview}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Section 1: Public Domain & Deployment Readiness */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2">
            <Globe className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">
              ডিপ্লয়মেন্ট ডোমেন ও এনভায়রনমেন্ট স্ট্যাটাস
            </h2>
          </div>
          <span
            className={`text-xs font-bold px-2.5 py-1 rounded-md ${
              configData.isAppBaseUrlExplicitlySet
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-700 border border-amber-200'
            }`}
          >
            {configData.isAppBaseUrlExplicitlySet ? 'HTTPS ডোমেন কনফিগার্ড' : 'APP_BASE_URL অপেক্ষমাণ'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
            <span className="text-slate-600">পেমেন্ট গেটওয়ে:</span>
            <span className="font-semibold text-emerald-700">
              bKash Manual + SMS Auto-Matching
            </span>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
            <span className="text-slate-600">APP_BASE_URL:</span>
            <span className="font-mono font-bold text-slate-900 truncate max-w-[220px]" title={configData.appBaseUrl || undefined}>
              {configData.appBaseUrl || 'কনফিগার করা হয়নি (Unset)'}
            </span>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
            <span className="text-slate-600">সর্বনিম্ন / সর্বোচ্চ পেমেন্ট সীমা:</span>
            <span className="font-mono font-bold text-slate-900">
              ৳{configData.limits.minAmountBdt} – ৳{configData.limits.maxAmountBdt}
            </span>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
            <span className="text-slate-600">SMS Webhook স্ট্যাটাস:</span>
            <span className="flex items-center space-x-1 font-semibold">
              {smsStatus?.secretConfigured || configData.bkashSmsWebhookConfigured ? (
                <span className="text-emerald-700 flex items-center space-x-1">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>সক্রিয় (Secret Configured)</span>
                </span>
              ) : (
                <span className="text-amber-700 flex items-center space-x-1">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Secret Key তৈরি করুন</span>
                </span>
              )}
            </span>
          </div>
        </div>

        {!configData.isAppBaseUrlExplicitlySet && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs leading-relaxed flex items-start gap-2">
            <Server className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              {configData.appBaseUrlWarning ||
                'Netlify বা কাস্টম ডোমেনে ডিপ্লয় করার পর আপনার পাবলিক HTTPS URL-টি APP_BASE_URL হিসেবে এনভায়রনমেন্ট ভেরিয়েবলে সেট করুন।'}
            </span>
          </div>
        )}
      </div>

      {/* Section 3: Database & Admin Security */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Firestore status */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-3">
          <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
            <Database className="w-5 h-5 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">ডাটাবেজ ও পারসিস্টেন্স</h3>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between items-center py-1">
              <span className="text-slate-500">পারসিস্টেন্স ইঞ্জিন:</span>
              <span
                className={`font-semibold ${
                  configData.isUsingFirestore
                    ? configData.firestoreHealth?.ok === false
                      ? 'text-rose-700'
                      : 'text-emerald-700'
                    : 'text-amber-700'
                }`}
              >
                {configData.isUsingFirestore
                  ? configData.firestoreHealth?.ok === false
                    ? 'Firebase Firestore (কানেকশন ত্রুটি)'
                    : 'Firebase Firestore (সচল / Active)'
                  : 'Dev In-Memory (Firestore Required for Netlify Prod)'}
              </span>
            </div>
            {configData.firestoreHealth?.ok === false && configData.firestoreHealth.error && (
              <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-2 leading-relaxed break-words">
                {configData.firestoreHealth.error}
              </p>
            )}
            <div className="flex justify-between items-center py-1">
              <span className="text-slate-500">FIREBASE_PROJECT_ID:</span>
              <span className="font-semibold">
                {configData.firebase.projectIdPresent
                  ? `✓ ${configData.firebase.projectId || 'উপস্থিত'}`
                  : '— অনুপস্থিত (প্রোডাকশনে আবশ্যক)'}
              </span>
            </div>
            <div className="flex justify-between items-center py-1">
              <span className="text-slate-500">FIREBASE_CLIENT_EMAIL:</span>
              <span className="font-semibold">
                {configData.firebase.clientEmailPresent ? '✓ উপস্থিত' : '— অনুপস্থিত (প্রোডাকশনে আবশ্যক)'}
              </span>
            </div>
            {configData.firebase.projectMismatchWarning && (
              <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 leading-relaxed break-words">
                {configData.firebase.projectMismatchWarning}
              </p>
            )}
            <div className="py-1 space-y-1">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">FIREBASE_PRIVATE_KEY:</span>
                <span
                  className={`font-semibold ${
                    configData.firebase.privateKeyPresent
                      ? configData.firebase.privateKeyValid !== false
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                      : 'text-amber-700'
                  }`}
                  title={configData.firebase.privateKeyError || undefined}
                >
                  {configData.firebase.privateKeyPresent
                    ? configData.firebase.privateKeyValid !== false
                      ? '✓ বৈধ PEM ফরম্যাট'
                      : '✗ অবৈধ PEM ফরম্যাট'
                    : '— অনুপস্থিত (প্রোডাকশনে আবশ্যক)'}
                </span>
              </div>
              {configData.firebase.privateKeyPresent &&
                configData.firebase.privateKeyValid === false &&
                configData.firebase.privateKeyError && (
                  <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 leading-relaxed break-words">
                    {configData.firebase.privateKeyError}
                  </p>
                )}
            </div>
            <div className="flex justify-between items-center py-1">
              <span className="text-slate-500">FIREBASE_STORAGE_BUCKET:</span>
              <span className={`font-semibold ${configData.firebase.storageBucketPresent ? 'text-emerald-700' : 'text-amber-700'}`}>
                {configData.firebase.storageBucketPresent
                  ? '✓ কনফিগার্ড (Private Cloud Storage)'
                  : '— অনুপস্থিত (প্রাইভেট ফাইল আপলোডের জন্য সেট করুন)'}
              </span>
            </div>
            <div className="flex justify-between items-center py-1">
              <span className="text-slate-500">কোর্স রিসোর্স সোর্স:</span>
              <span className="font-semibold text-emerald-700">
                {configData.isCloudStorageActive
                  ? 'Firebase Private Storage + Google Drive Links'
                  : 'Dev Memory Upload (Local) + Google Drive Links'}
              </span>
            </div>
          </div>

          {/* Local Browser-Only Service Account JSON Helper */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <button
              type="button"
              onClick={() => setShowJsonHelper((prev) => !prev)}
              className="inline-flex items-center space-x-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>
                {showJsonHelper
                  ? 'JSON ফরম্যাট হেল্পার বন্ধ করুন'
                  : 'JSON ফাইল থেকে ১-ক্লিকে ভ্যারিয়েবল সাজান (ব্রাউজার-অনলি)'}
              </span>
            </button>

            {showJsonHelper && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  আপনার Firebase Service Account <code className="font-mono">.json</code> ফাইলটি সিলেক্ট করুন। এটি{' '}
                  <strong>শুধুমাত্র আপনার ব্রাউজারেই</strong> প্রসেস হবে (সার্ভারে আপলোড বা সেভ হবে না) এবং Secrets/Netlify-তে বসানোর জন্য নির্ভুল মান তৈরি করে দেবে।
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>.json ফাইল সিলেক্ট করুন</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={handleJsonFilePick}
                      className="hidden"
                    />
                  </label>
                  {parsedSaVars && (
                    <button
                      type="button"
                      onClick={() => {
                        setParsedSaVars(null);
                        setJsonHelperError('');
                      }}
                      className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>স্ক্রিন থেকে মুছুন</span>
                    </button>
                  )}
                </div>

                {jsonHelperError && (
                  <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                    {jsonHelperError}
                  </p>
                )}

                {parsedSaVars && (
                  <div className="space-y-2 pt-1">
                    {[
                      { id: 'sa_proj', label: 'FIREBASE_PROJECT_ID', value: parsedSaVars.projectId },
                      { id: 'sa_email', label: 'FIREBASE_CLIENT_EMAIL', value: parsedSaVars.clientEmail },
                      {
                        id: 'sa_key_b64',
                        label: 'FIREBASE_PRIVATE_KEY (সবচেয়ে নিরাপদ ১-লাইন Base64 — Secrets-এ ভাঙবে না)',
                        value: parsedSaVars.privateKeyBase64,
                      },
                      {
                        id: 'sa_key_esc',
                        label: 'FIREBASE_PRIVATE_KEY (বিকল্প PEM \\n ফরম্যাট)',
                        value: parsedSaVars.privateKeyEscaped,
                      },
                      {
                        id: 'sa_bucket',
                        label: 'FIREBASE_STORAGE_BUCKET (সম্ভাব্য নাম)',
                        value: parsedSaVars.suggestedBucket,
                      },
                    ].map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-2"
                      >
                        <div className="min-w-0">
                          <span className="block text-[10px] font-bold text-slate-700">{item.label}</span>
                          <span className="block font-mono text-[10px] text-slate-500 truncate">
                            {item.id.startsWith('sa_key')
                              ? `${item.value.slice(0, 22)}••••••••(${item.value.length} chars)`
                              : item.value}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(item.value, item.id)}
                          className="shrink-0 inline-flex items-center space-x-1 px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          {copiedKey === item.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span>কপি হয়েছে</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>কপি</span>
                            </>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Admin auth config */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-3">
          <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
            <Lock className="w-5 h-5 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">অ্যাডমিন একাউন্ট ও সেশন</h3>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between items-center py-1">
              <span className="text-slate-500">ADMIN_EMAIL:</span>
              <span className={`font-semibold ${configData.admin.adminEmailConfigured ? 'text-emerald-700' : 'text-rose-700'}`}>
                {configData.admin.adminEmailConfigured ? '✓ কনফিগার্ড (Present)' : '✗ অনুপস্থিত (Missing)'}
              </span>
            </div>
            <div className="flex justify-between items-center py-1">
              <span className="text-slate-500">ADMIN_PASSWORD:</span>
              <span className={`font-semibold ${configData.admin.adminPasswordConfigured ? 'text-emerald-700' : 'text-rose-700'}`}>
                {configData.admin.adminPasswordConfigured ? '✓ Scrypt হ্যাশ দ্বারা সুরক্ষিত' : '✗ অনুপস্থিত (Missing)'}
              </span>
            </div>
            <div className="py-1 space-y-1">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">ADMIN_JWT_SECRET:</span>
                <span className={`font-semibold ${configData.admin.adminJwtSecretConfigured ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {configData.admin.adminJwtSecretConfigured ? '✓ কনফিগার্ড (Secured HS256)' : '✗ অনুপস্থিত / দুর্বল'}
                </span>
              </div>
              {!configData.admin.adminJwtSecretConfigured && configData.admin.adminJwtSecretError && (
                <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 leading-relaxed break-words">
                  {configData.admin.adminJwtSecretError}
                </p>
              )}
            </div>
            <div className="flex justify-between items-center py-1 border-t border-slate-100 pt-2">
              <span className="text-slate-500">Email SMTP (ইমেইল OTP ও নোটিফিকেশন):</span>
              <span className={`font-semibold ${configData.admin.smtpConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                {configData.admin.smtpConfigured ? '✓ কনফিগার্ড (Gmail SMTP Active)' : '— অনুপস্থিত (SMTP_* সেট করুন)'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Protected Admin Course Resource Management Page (/admin/courses/:id/resources)
 * Haidar Bhai 1 Digital Network
 *
 * Security:
 * - Strictly requires authenticated admin JWT (`requireAdminAuth` on server).
 * - Course selector switches courses cleanly while resetting local draft rows & upload queues.
 * - Primary workflow: editable course-specific external resource links (HTTPS-only Google Drive,
 *   Dropbox, OneDrive, etc.), single & multi-resource batch creation, full editing (rename,
 *   description, type, link, order), publish/unpublish, archive/restore, and audit log viewing.
 * - Also preserves authorized Cloud Storage file upload & replacement in a secondary panel.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Edit3,
  Archive,
  RotateCcw,
  Globe,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  History,
  Save,
  X,
  Trash2,
  FolderOpen,
  Video,
  Link2,
  Plus,
  ExternalLink,
  ShieldAlert,
  Upload,
  FileText,
  RefreshCw,
  HardDrive,
} from 'lucide-react';
import { Link, useNavigate } from '../router.js';
import {
  AdminResourceCustomName,
  Course,
  CourseResource,
  CourseResourceAuditEvent,
  CourseResourceType,
} from '../types/index.js';
import {
  formatDate,
  formatFileSize,
  inferClientResourceType,
  RESOURCE_TYPE_LABELS,
  RESOURCE_TYPE_SHORT_LABELS,
} from '../utils/formatters.js';
import { AdminSubNav } from '../components/AdminSubNav.js';
import { getAdminToken, clearAdminToken } from '../utils/adminSession.js';

interface CourseSummary {
  id: string;
  slug: string;
  title: string;
  category: string;
}

interface CourseLessonOption {
  id: string;
  title: string;
  sortOrder: number;
  isPublished: boolean;
}

interface ResourceStorageStatus {
  mode: string;
  supportsFileUpload: boolean;
  supportsExternalLinks: boolean;
  isReady: boolean;
  isCloudStorage: boolean;
}

type ResourceTab = 'active' | 'archived' | 'audit';

interface ExternalResourceDraftRow {
  localId: string;
  title: string;
  externalUrl: string;
  resourceType: CourseResourceType;
  lessonId: string;
  sortOrder: number;
  description: string;
  isPublished: boolean;
  rowError: string | null;
}

const AUDIT_ACTION_LABELS: Record<CourseResourceAuditEvent['action'], string> = {
  resource_created: 'রিসোর্স তৈরি',
  resource_updated: 'তথ্য আপডেট',
  resource_file_replaced: 'ফাইল / তথ্য প্রতিস্থাপন',
  resource_published: 'রিসোর্স প্রকাশ (Published)',
  resource_unpublished: 'রিসোর্স অপ্রকাশিত (Unpublished)',
  resource_archived: 'রিসোর্স আর্কাইভ',
  resource_restored: 'রিসোর্স রিস্টোর',
  resource_reordered: 'রিসোর্স ক্রম পরিবর্তন',
  resource_deleted: 'রিসোর্স স্থায়ীভাবে মুছে ফেলা',
  resource_downloaded: 'শিক্ষার্থী রিসোর্স ওপেন / ডাউনলোড',
};

function createEmptyDraftRow(sortOrder: number): ExternalResourceDraftRow {
  return {
    localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: '',
    externalUrl: '',
    resourceType: 'pdf',
    lessonId: '',
    sortOrder,
    description: '',
    isPublished: true,
    rowError: null,
  };
}

function uploadBinaryWithProgress(
  url: string,
  file: File,
  contentType: string,
  onProgress: (percent: number) => void
): Promise<{ status: number; responseText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);
    xhr.setRequestHeader('Content-Type', contentType || 'application/octet-stream');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.max(5, Math.round((event.loaded / event.total) * 100)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      resolve({ status: xhr.status, responseText: xhr.responseText || '' });
    };

    xhr.onerror = () => {
      reject(new Error('XHR_NETWORK_ERROR'));
    };

    xhr.onabort = () => {
      reject(new Error('XHR_ABORTED'));
    };

    xhr.send(file);
  });
}

function validateClientGoogleDriveUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return 'Google Drive রিসোর্স লিংক (HTTPS URL) প্রদান করা আবশ্যক।';
  if (trimmed.length > 2000) return 'রিসোর্স লিংক ২০০০ অক্ষরের বেশি হতে পারবে না।';
  if (/[\s\u0000-\u001F]/.test(trimmed)) return 'রিসোর্স লিংকে ফাঁকা স্পেস বা অবৈধ অক্ষর অনুমোদিত নয়।';
  if (/<|>|<iframe|javascript:|data:|file:/i.test(trimmed)) {
    return 'শুধুমাত্র নিরাপদ Google Drive HTTPS লিংক অনুমোদিত; javascript:, data:, file: বা HTML গ্রহণযোগ্য নয়।';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return 'নিরাপত্তার জন্য শুধুমাত্র HTTPS লিংক (https://drive.google.com/...) অনুমোদিত।';
    }
    if (!parsed.hostname) return 'রিসোর্স লিংকে বৈধ ডোমেইন থাকতে হবে।';
    if (parsed.username || parsed.password) return 'URL-এ ইউজারনেম বা পাসওয়ার্ড থাকতে পারবে না।';
    const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
    const isGoogleDriveHost =
      host === 'drive.google.com' ||
      host.endsWith('.drive.google.com') ||
      host === 'docs.google.com' ||
      host.endsWith('.docs.google.com');
    if (!isGoogleDriveHost) {
      return 'কোর্স রিসোর্স হিসেবে শুধুমাত্র Google Drive বা Google Docs HTTPS লিংক (drive.google.com / docs.google.com) অনুমোদিত।';
    }
    if (parsed.pathname === '/' && !parsed.search) {
      return 'একটি সম্পূর্ণ Google Drive ফাইল, ফোল্ডার বা ডকুমেন্ট লিংক প্রদান করুন (যেমন: https://drive.google.com/file/d/...)।';
    }
    return null;
  } catch {
    return 'সঠিক ফরম্যাটের Google Drive HTTPS লিংক প্রদান করুন (যেমন: https://drive.google.com/file/d/...)।';
  }
}

function formatLinkPreview(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const full = `${u.hostname}${u.pathname}${u.search}`;
    return full.length > 72 ? `${full.slice(0, 69)}...` : full;
  } catch {
    return rawUrl;
  }
}

export const AdminCourseResourcesPage: React.FC<{ courseIdOrSlug: string }> = ({
  courseIdOrSlug,
}) => {
  const navigate = useNavigate();

  const [coursesList, setCoursesList] = useState<CourseSummary[]>([]);
  const [course, setCourse] = useState<CourseSummary | null>(null);
  const [courseLessons, setCourseLessons] = useState<CourseLessonOption[]>([]);
  const [storageStatus, setStorageStatus] = useState<ResourceStorageStatus | null>(null);
  const [activeResources, setActiveResources] = useState<CourseResource[]>([]);
  const [archivedResources, setArchivedResources] = useState<CourseResource[]>([]);
  const [auditEvents, setAuditEvents] = useState<CourseResourceAuditEvent[]>([]);
  const [activeTab, setActiveTab] = useState<ResourceTab>('active');

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [errorNotice, setErrorNotice] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Private File Upload Form State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadLessonId, setUploadLessonId] = useState('');
  const [uploadResourceType, setUploadResourceType] = useState<CourseResourceType>('pdf');
  const [uploadSortOrder, setUploadSortOrder] = useState('1');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadIsPublished, setUploadIsPublished] = useState(true);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');

  // Google Drive Resource Link Builder State (reset cleanly on course switch)
  const [linkDraftRows, setLinkDraftRows] = useState<ExternalResourceDraftRow[]>([
    createEmptyDraftRow(1),
  ]);
  const [savingLinks, setSavingLinks] = useState(false);

  // Metadata + Optional Link / Lesson Edit Panel State
  const [editingResource, setEditingResource] = useState<CourseResource | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editResourceType, setEditResourceType] = useState<CourseResourceType>('pdf');
  const [editLessonId, setEditLessonId] = useState('');
  const [editExternalUrl, setEditExternalUrl] = useState('');
  const [editSortOrder, setEditSortOrder] = useState('1');
  const [editIsPublished, setEditIsPublished] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editFieldErrors, setEditFieldErrors] = useState<Record<string, string>>({});

  // Replace File Inline Panel State
  const [replaceTarget, setReplaceTarget] = useState<CourseResource | null>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replacingFile, setReplacingFile] = useState(false);
  const [replaceProgress, setReplaceProgress] = useState(0);
  const [replaceError, setReplaceError] = useState('');

  // Two-step Inline Permanent Delete Confirmation State
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Course Selector Custom Display Name State
  const [customNames, setCustomNames] = useState<AdminResourceCustomName[]>([]);
  const [activeCustomName, setActiveCustomName] = useState<AdminResourceCustomName | null>(null);
  const [showCustomNameInput, setShowCustomNameInput] = useState(false);
  const [editingCustomNameId, setEditingCustomNameId] = useState<string | null>(null);
  const [customNameInput, setCustomNameInput] = useState('');
  const [customNameError, setCustomNameError] = useState('');
  const [savingCustomName, setSavingCustomName] = useState(false);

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
      const [coursesRes, activeRes, archivedRes, auditRes] = await Promise.all([
        fetch('/api/admin/courses?filter=all', { headers }),
        fetch(`/api/admin/courses/${encodeURIComponent(courseIdOrSlug)}/resources`, { headers }),
        fetch(
          `/api/admin/courses/${encodeURIComponent(courseIdOrSlug)}/resources?filter=archived`,
          { headers }
        ),
        fetch(`/api/admin/courses/${encodeURIComponent(courseIdOrSlug)}/resources/audit`, {
          headers,
        }),
      ]);

      if (activeRes.status === 401 || activeRes.status === 403 || coursesRes.status === 401) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const coursesData = await coursesRes.json().catch(() => ({}));
      const activeData = await activeRes.json().catch(() => ({}));
      const archivedData = await archivedRes.json().catch(() => ({}));
      const auditData = await auditRes.json().catch(() => ({}));

      if (Array.isArray(coursesData.courses)) {
        setCoursesList(
          coursesData.courses.map((c: Course) => ({
            id: c.id,
            slug: c.slug,
            title: c.title,
            category: c.category,
          }))
        );
      }

      if (!activeRes.ok) {
        setErrorNotice(activeData.error || 'রিসোর্স তালিকা লোড করতে সমস্যা হয়েছে।');
        setLoading(false);
        return;
      }

      const nextActive = Array.isArray(activeData.resources)
        ? (activeData.resources as CourseResource[])
        : [];
      setCourse(activeData.course || null);
      setCourseLessons(Array.isArray(activeData.lessons) ? activeData.lessons : []);
      setStorageStatus(activeData.storageStatus || null);
      setActiveResources(nextActive);
      setArchivedResources(Array.isArray(archivedData.resources) ? archivedData.resources : []);
      setAuditEvents(Array.isArray(auditData.events) ? auditData.events : []);
      setCustomNames(Array.isArray(activeData.customNames) ? activeData.customNames : []);
      setActiveCustomName(activeData.activeCustomName || null);

      const nextSort =
        nextActive.length > 0 ? Math.max(...nextActive.map((r) => r.sortOrder)) + 1 : 1;
      setLinkDraftRows((prev) => {
        if (prev.length === 1 && !prev[0].title.trim() && !prev[0].externalUrl.trim()) {
          return [{ ...prev[0], sortOrder: nextSort }];
        }
        return prev;
      });
      setUploadSortOrder((prev) => (prev === '' || prev === '1' ? String(nextSort) : prev));
    } catch {
      setErrorNotice('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন। পুনরায় চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  }, [courseIdOrSlug, navigate]);

  // Reset course-scoped drafts immediately on course switch
  useEffect(() => {
    setLinkDraftRows([createEmptyDraftRow(1)]);
    setUploadFile(null);
    setUploadTitle('');
    setUploadLessonId('');
    setUploadDescription('');
    setUploadSortOrder('1');
    setUploadProgress(0);
    setUploadError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    setEditingResource(null);
    setReplaceTarget(null);
    setReplaceFile(null);
    setReplaceError('');
    setConfirmDeleteId(null);
    setShowCustomNameInput(false);
    setEditingCustomNameId(null);
    setCustomNameInput('');
    setCustomNameError('');
    setSuccessMessage('');
    setErrorNotice('');
    loadAll();
  }, [courseIdOrSlug, loadAll]);

  const selectCustomNameForCourse = async (customNameId: string | null) => {
    const token = getAuthToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }
    const targetCourseId = course?.id || courseIdOrSlug;
    setSavingCustomName(true);
    setCustomNameError('');
    try {
      const res = await fetch(
        `/api/admin/courses/${encodeURIComponent(targetCourseId)}/resource-custom-names/select`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ customNameId }),
        }
      );
      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorNotice(data.error || 'সেকশন নাম নির্বাচন করা যায়নি।');
        return;
      }
      if (Array.isArray(data.customNames)) {
        setCustomNames(data.customNames);
      }
      setActiveCustomName(data.activeCustomName || null);
      setShowCustomNameInput(false);
      setEditingCustomNameId(null);
      setCustomNameInput('');
    } catch {
      setErrorNotice('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন। পুনরায় চেষ্টা করুন।');
    } finally {
      setSavingCustomName(false);
    }
  };

  const handleCourseSelectorChange = async (nextValue: string) => {
    if (!nextValue || savingLinks || savingCustomName) return;

    if (nextValue === '__custom__') {
      setEditingCustomNameId(null);
      setCustomNameInput('');
      setCustomNameError('');
      setShowCustomNameInput(true);
      return;
    }

    if (nextValue.startsWith('custom:')) {
      const customId = nextValue.slice('custom:'.length);
      setShowCustomNameInput(false);
      setEditingCustomNameId(null);
      setCustomNameError('');
      await selectCustomNameForCourse(customId);
      return;
    }

    // Selected an existing course/class name
    setShowCustomNameInput(false);
    setEditingCustomNameId(null);
    setCustomNameError('');

    const currentCourseId = course?.id || courseIdOrSlug;
    if (nextValue === currentCourseId) {
      if (activeCustomName) {
        await selectCustomNameForCourse(null);
      }
      return;
    }

    setLinkDraftRows([createEmptyDraftRow(1)]);
    setEditingResource(null);
    navigate(`/admin/courses/${encodeURIComponent(nextValue)}/resources`);
  };

  const handleOpenEditCustomName = () => {
    if (!activeCustomName) return;
    setEditingCustomNameId(activeCustomName.id);
    setCustomNameInput(activeCustomName.name);
    setCustomNameError('');
    setShowCustomNameInput(true);
  };

  const handleSaveCustomName = async () => {
    const clean = customNameInput.replace(/\s+/g, ' ').trim();
    if (!clean) {
      setCustomNameError('কাস্টম নাম খালি রাখা যাবে না।');
      return;
    }
    if (clean.length > 120) {
      setCustomNameError('কাস্টম নাম ১২০ অক্ষরের বেশি হতে পারবে না।');
      return;
    }

    const token = getAuthToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }

    setSavingCustomName(true);
    setCustomNameError('');
    setErrorNotice('');
    setSuccessMessage('');

    try {
      const targetCourseId = course?.id || courseIdOrSlug;
      const isEditingExisting = Boolean(editingCustomNameId);
      const endpoint = isEditingExisting
        ? `/api/admin/resource-custom-names/${encodeURIComponent(editingCustomNameId!)}`
        : `/api/admin/courses/${encodeURIComponent(targetCourseId)}/resource-custom-names`;
      const method = isEditingExisting ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: clean }),
      });

      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setCustomNameError(data.error || 'কাস্টম নাম সংরক্ষণ করা যায়নি।');
        return;
      }

      if (Array.isArray(data.customNames)) {
        setCustomNames(data.customNames);
      }
      if (isEditingExisting) {
        setActiveCustomName(data.customName || null);
        setSuccessMessage(`কাস্টম নাম "${data.customName?.name || clean}" আপডেট করা হয়েছে।`);
      } else {
        setActiveCustomName(data.activeCustomName || data.customName || null);
        setSuccessMessage(
          `কাস্টম নাম "${data.customName?.name || clean}" সংরক্ষণ ও সেকশন হেডিং হিসেবে সেট করা হয়েছে।`
        );
      }

      setShowCustomNameInput(false);
      setEditingCustomNameId(null);
      setCustomNameInput('');
    } catch {
      setCustomNameError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন। পুনরায় চেষ্টা করুন।');
    } finally {
      setSavingCustomName(false);
    }
  };

  // --- Private File Upload Handlers ---
  const handleSelectUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setUploadFile(file);
    setUploadError('');
    if (file) {
      const inferred = inferClientResourceType(file.name);
      setUploadResourceType(inferred);
      if (!uploadTitle.trim()) {
        const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        if (baseName.length >= 2) {
          setUploadTitle(baseName.slice(0, 120));
        }
      }
    }
  };

  const handleUploadPrivateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingFile) return;

    setUploadError('');
    setErrorNotice('');
    setSuccessMessage('');

    const token = getAuthToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }

    if (!uploadFile) {
      setUploadError('আপলোড করার জন্য একটি ফাইল নির্বাচন করুন।');
      return;
    }

    const cleanTitle = uploadTitle.trim();
    if (cleanTitle.length < 2) {
      setUploadError('রিসোর্স শিরোনাম কমপক্ষে ২ অক্ষরের হতে হবে।');
      return;
    }

    const sortNum = Number(uploadSortOrder);
    if (!Number.isInteger(sortNum) || sortNum < 1) {
      setUploadError('ক্রমিক নম্বর অবশ্যই ১ বা তার বেশি পূর্ণসংখ্যা হতে হবে।');
      return;
    }

    setUploadingFile(true);
    setUploadProgress(5);
    const targetCourseId = course?.id || courseIdOrSlug;

    try {
      // Step 1: Authorize upload session
      const authRes = await fetch(
        `/api/admin/courses/${encodeURIComponent(targetCourseId)}/resources/upload-authorize`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            title: cleanTitle,
            description: uploadDescription.trim(),
            resourceType: uploadResourceType,
            lessonId: uploadLessonId || null,
            sortOrder: sortNum,
            isPublished: uploadIsPublished,
            fileName: uploadFile.name,
            mimeType: uploadFile.type || 'application/octet-stream',
            fileSize: uploadFile.size,
          }),
        }
      );

      if (authRes.status === 401 || authRes.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const authData = await authRes.json().catch(() => ({}));
      if (!authRes.ok || !authData.success || !authData.uploadToken || !authData.uploadTarget) {
        setUploadError(authData.error || 'ফাইল আপলোড অনুমোদন তৈরি করা যায়নি।');
        return;
      }

      const canonicalMime =
        authData.session?.canonicalMimeType ||
        authData.uploadTarget.headers?.['Content-Type'] ||
        uploadFile.type ||
        'application/octet-stream';

      // Step 2: Upload binary directly (or fallback to same-origin proxy on GCS CORS block <= 5MB)
      let uploadOk = false;
      let uploadFailReason = '';

      try {
        const directRes = await uploadBinaryWithProgress(
          authData.uploadTarget.uploadUrl,
          uploadFile,
          canonicalMime,
          (pct) => setUploadProgress(pct)
        );
        if (directRes.status >= 200 && directRes.status < 300) {
          uploadOk = true;
        } else {
          try {
            const parsed = JSON.parse(directRes.responseText);
            uploadFailReason = parsed.error || `আপলোড ব্যর্থ (HTTP ${directRes.status})`;
          } catch {
            uploadFailReason = `আপলোড ব্যর্থ (HTTP ${directRes.status})`;
          }
        }
      } catch {
        // If direct Cloud Storage signed PUT fails (e.g. bucket CORS not configured yet), retry same-origin proxy
        if (
          authData.uploadTarget.mode === 'cloud_storage' &&
          authData.proxyUploadUrl &&
          uploadFile.size <= 5 * 1024 * 1024
        ) {
          const proxyRes = await uploadBinaryWithProgress(
            authData.proxyUploadUrl,
            uploadFile,
            canonicalMime,
            (pct) => setUploadProgress(pct)
          );
          if (proxyRes.status >= 200 && proxyRes.status < 300) {
            uploadOk = true;
          } else {
            try {
              const parsed = JSON.parse(proxyRes.responseText);
              uploadFailReason = parsed.error || `প্রক্সি আপলোড ব্যর্থ (HTTP ${proxyRes.status})`;
            } catch {
              uploadFailReason = `প্রক্সি আপলোড ব্যর্থ (HTTP ${proxyRes.status})`;
            }
          }
        } else {
          uploadFailReason = 'ফাইল আপলোড স্ট্রিম ব্যর্থ হয়েছে। স্টোরেজ CORS বা নেটওয়ার্ক যাচাই করুন।';
        }
      }

      if (!uploadOk) {
        setUploadError(uploadFailReason || 'ফাইল আপলোড সম্পন্ন করা যায়নি।');
        return;
      }

      setUploadProgress(99);

      // Step 3: Finalize resource metadata & verify magic bytes in storage
      const finRes = await fetch(
        `/api/admin/courses/${encodeURIComponent(targetCourseId)}/resources/finalize`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            uploadToken: authData.uploadToken,
            title: cleanTitle,
            description: uploadDescription.trim(),
            resourceType: uploadResourceType,
            lessonId: uploadLessonId || null,
            sortOrder: sortNum,
            isPublished: uploadIsPublished,
          }),
        }
      );

      if (finRes.status === 401 || finRes.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const finData = await finRes.json().catch(() => ({}));
      if (!finRes.ok || !finData.success) {
        setUploadError(finData.error || 'আপলোডকৃত ফাইল যাচাই ও সংরক্ষণ করা যায়নি।');
        return;
      }

      setUploadProgress(100);
      setSuccessMessage(
        `প্রাইভেট রিসোর্স "${finData.resource?.title || cleanTitle}" সফলভাবে আপলোড ও সংরক্ষণ হয়েছে।`
      );
      setUploadFile(null);
      setUploadTitle('');
      setUploadDescription('');
      setUploadLessonId('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadAll();
    } catch {
      setUploadError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন। পুনরায় চেষ্টা করুন।');
    } finally {
      setUploadingFile(false);
      setUploadProgress(0);
    }
  };

  // --- Replace Existing Resource File Handlers ---
  const handleOpenReplace = (resItem: CourseResource) => {
    setReplaceTarget(resItem);
    setReplaceFile(null);
    setReplaceProgress(0);
    setReplaceError('');
    setConfirmDeleteId(null);
  };

  const handleSubmitReplaceFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replaceTarget || replacingFile) return;

    setReplaceError('');
    setErrorNotice('');
    setSuccessMessage('');

    const token = getAuthToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }

    if (!replaceFile) {
      setReplaceError('প্রতিস্থাপনের জন্য একটি নতুন ফাইল নির্বাচন করুন।');
      return;
    }

    setReplacingFile(true);
    setReplaceProgress(5);
    const nextType = inferClientResourceType(replaceFile.name);

    try {
      const authRes = await fetch(
        `/api/admin/resources/${encodeURIComponent(replaceTarget.id)}/replace-authorize`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            resourceType: nextType !== 'other' ? nextType : replaceTarget.resourceType,
            fileName: replaceFile.name,
            mimeType: replaceFile.type || 'application/octet-stream',
            fileSize: replaceFile.size,
          }),
        }
      );

      if (authRes.status === 401 || authRes.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const authData = await authRes.json().catch(() => ({}));
      if (!authRes.ok || !authData.success || !authData.uploadToken || !authData.uploadTarget) {
        setReplaceError(authData.error || 'ফাইল প্রতিস্থাপনের অনুমোদন তৈরি করা যায়নি।');
        return;
      }

      const canonicalMime =
        authData.session?.canonicalMimeType ||
        authData.uploadTarget.headers?.['Content-Type'] ||
        replaceFile.type ||
        'application/octet-stream';

      let uploadOk = false;
      let uploadFailReason = '';
      try {
        const directRes = await uploadBinaryWithProgress(
          authData.uploadTarget.uploadUrl,
          replaceFile,
          canonicalMime,
          (pct) => setReplaceProgress(pct)
        );
        if (directRes.status >= 200 && directRes.status < 300) {
          uploadOk = true;
        } else {
          try {
            const parsed = JSON.parse(directRes.responseText);
            uploadFailReason = parsed.error || `আপলোড ব্যর্থ (HTTP ${directRes.status})`;
          } catch {
            uploadFailReason = `আপলোড ব্যর্থ (HTTP ${directRes.status})`;
          }
        }
      } catch {
        if (
          authData.uploadTarget.mode === 'cloud_storage' &&
          authData.proxyUploadUrl &&
          replaceFile.size <= 5 * 1024 * 1024
        ) {
          const proxyRes = await uploadBinaryWithProgress(
            authData.proxyUploadUrl,
            replaceFile,
            canonicalMime,
            (pct) => setReplaceProgress(pct)
          );
          if (proxyRes.status >= 200 && proxyRes.status < 300) {
            uploadOk = true;
          } else {
            uploadFailReason = `প্রক্সি আপলোড ব্যর্থ (HTTP ${proxyRes.status})`;
          }
        } else {
          uploadFailReason = 'ফাইল আপলোড ব্যর্থ হয়েছে। নেটওয়ার্ক বা স্টোরেজ CORS পরীক্ষা করুন।';
        }
      }

      if (!uploadOk) {
        setReplaceError(uploadFailReason || 'নতুন ফাইল আপলোড করা যায়নি।');
        return;
      }

      setReplaceProgress(99);

      const finRes = await fetch(
        `/api/admin/resources/${encodeURIComponent(replaceTarget.id)}/replace`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ uploadToken: authData.uploadToken }),
        }
      );

      if (finRes.status === 401 || finRes.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const finData = await finRes.json().catch(() => ({}));
      if (!finRes.ok || !finData.success) {
        setReplaceError(finData.error || 'রিসোর্স ফাইল প্রতিস্থাপন করা যায়নি।');
        return;
      }

      setSuccessMessage(`"${replaceTarget.title}" রিসোর্সের ফাইল সফলভাবে প্রতিস্থাপন হয়েছে।`);
      setReplaceTarget(null);
      setReplaceFile(null);
      await loadAll();
    } catch {
      setReplaceError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন। পুনরায় চেষ্টা করুন।');
    } finally {
      setReplacingFile(false);
      setReplaceProgress(0);
    }
  };

  // --- Permanent Delete Handler (uses two-step inline confirmation; never window.confirm) ---
  const handlePermanentDelete = async (resItem: CourseResource) => {
    setBusyId(resItem.id);
    setErrorNotice('');
    setSuccessMessage('');
    const token = getAuthToken();

    try {
      const res = await fetch(`/api/admin/resources/${encodeURIComponent(resItem.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorNotice(data.error || 'রিসোর্সটি স্থায়ীভাবে মুছে ফেলা যায়নি।');
      } else {
        setConfirmDeleteId(null);
        if (editingResource?.id === resItem.id) setEditingResource(null);
        if (replaceTarget?.id === resItem.id) setReplaceTarget(null);
        setSuccessMessage(`রিসোর্স "${resItem.title}" স্থায়ীভাবে মুছে ফেলা হয়েছে।`);
        await loadAll();
      }
    } catch {
      setErrorNotice('সার্ভারে সংযোগ সমস্যা হয়েছে।');
    } finally {
      setBusyId(null);
    }
  };

  // --- External Resource Link Draft Handlers ---
  const addLinkDraftRow = () => {
    const maxActive =
      activeResources.length > 0 ? Math.max(...activeResources.map((r) => r.sortOrder)) : 0;
    const maxDraft =
      linkDraftRows.length > 0
        ? Math.max(...linkDraftRows.map((r) => Number(r.sortOrder) || 0))
        : 0;
    const nextOrder = Math.max(maxActive, maxDraft) + 1;
    setLinkDraftRows((prev) => [...prev, createEmptyDraftRow(nextOrder)]);
  };

  const updateLinkDraftRow = (
    localId: string,
    patch: Partial<ExternalResourceDraftRow>
  ) => {
    setLinkDraftRows((prev) =>
      prev.map((row) =>
        row.localId === localId ? { ...row, ...patch, rowError: null } : row
      )
    );
  };

  const removeLinkDraftRow = (localId: string) => {
    if (savingLinks) return;
    setLinkDraftRows((prev) => {
      const remaining = prev.filter((row) => row.localId !== localId);
      if (remaining.length === 0) {
        const nextSort =
          activeResources.length > 0
            ? Math.max(...activeResources.map((r) => r.sortOrder)) + 1
            : 1;
        return [createEmptyDraftRow(nextSort)];
      }
      return remaining;
    });
  };

  const handleSubmitLinkResources = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingLinks) return;
    setErrorNotice('');
    setSuccessMessage('');

    const token = getAuthToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }

    // Client-side validation for every draft row
    let hasError = false;
    const validatedRows = linkDraftRows.map((row) => {
      const cleanTitle = row.title.trim();
      if (cleanTitle.length < 2) {
        hasError = true;
        return { ...row, rowError: 'রিসোর্স শিরোনাম কমপক্ষে ২ অক্ষরের হতে হবে।' };
      }
      const urlErr = validateClientGoogleDriveUrl(row.externalUrl);
      if (urlErr) {
        hasError = true;
        return { ...row, rowError: urlErr };
      }
      if (!Number.isInteger(Number(row.sortOrder)) || Number(row.sortOrder) < 1) {
        hasError = true;
        return { ...row, rowError: 'ক্রমিক নম্বর অবশ্যই ১ বা তার বেশি পূর্ণসংখ্যা হতে হবে।' };
      }
      return { ...row, rowError: null };
    });

    if (hasError) {
      setLinkDraftRows(validatedRows);
      setErrorNotice('অনুগ্রহ করে প্রতিটি রিসোর্স সারির ত্রুটি সংশোধন করুন।');
      return;
    }

    setSavingLinks(true);
    const targetCourseId = course?.id || courseIdOrSlug;

    try {
      const payload =
        linkDraftRows.length === 1
          ? {
              courseId: targetCourseId,
              title: linkDraftRows[0].title.trim(),
              externalUrl: linkDraftRows[0].externalUrl.trim(),
              resourceType: linkDraftRows[0].resourceType,
              lessonId: linkDraftRows[0].lessonId || null,
              sortOrder: Number(linkDraftRows[0].sortOrder) || 1,
              description: linkDraftRows[0].description.trim(),
              isPublished: linkDraftRows[0].isPublished,
            }
          : {
              resources: linkDraftRows.map((row) => ({
                courseId: targetCourseId,
                title: row.title.trim(),
                externalUrl: row.externalUrl.trim(),
                resourceType: row.resourceType,
                lessonId: row.lessonId || null,
                sortOrder: Number(row.sortOrder) || 1,
                description: row.description.trim(),
                isPublished: row.isPublished,
              })),
            };

      const res = await fetch(
        `/api/admin/courses/${encodeURIComponent(targetCourseId)}/resources`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        }
      );

      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        if (typeof data.rowIndex === 'number' && data.errors) {
          const firstErr = Object.values(data.errors as Record<string, string>)[0] || data.error;
          setLinkDraftRows((prev) =>
            prev.map((r, idx) => (idx === data.rowIndex ? { ...r, rowError: firstErr } : r))
          );
        } else if (data.errors) {
          const firstErr = Object.values(data.errors as Record<string, string>)[0] || data.error;
          setLinkDraftRows((prev) =>
            prev.map((r, idx) => (idx === 0 ? { ...r, rowError: firstErr } : r))
          );
        }
        setErrorNotice(data.error || 'রিসোর্স সংরক্ষণ করা যায়নি।');
        setSavingLinks(false);
        return;
      }

      const createdCount = Array.isArray(data.resources) ? data.resources.length : 1;
      setSuccessMessage(`${createdCount} টি Google Drive রিসোর্স সফলভাবে কোর্সে যুক্ত হয়েছে।`);
      const nextSort =
        activeResources.length > 0
          ? Math.max(...activeResources.map((r) => r.sortOrder)) + createdCount + 1
          : createdCount + 1;
      setLinkDraftRows([createEmptyDraftRow(nextSort)]);
      await loadAll();
    } catch {
      setErrorNotice('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন। পুনরায় চেষ্টা করুন।');
    } finally {
      setSavingLinks(false);
    }
  };

  // --- Edit Resource Panel Handlers ---
  const openEditModal = (res: CourseResource) => {
    setEditingResource(res);
    setEditTitle(res.title);
    setEditDescription(res.description || '');
    setEditResourceType(res.resourceType);
    setEditLessonId(res.lessonId || '');
    setEditExternalUrl(res.externalUrl || '');
    setEditSortOrder(String(res.sortOrder));
    setEditIsPublished(Boolean(res.isPublished));
    setEditFieldErrors({});
    setConfirmDeleteId(null);
    setErrorNotice('');
    setSuccessMessage('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingResource) return;

    const isStoredFile = Boolean(editingResource.hasStoredFile);
    const clientErrs: Record<string, string> = {};
    if (editTitle.trim().length < 2) {
      clientErrs.title = 'রিসোর্স শিরোনাম কমপক্ষে ২ অক্ষরের হতে হবে।';
    }
    if (!isStoredFile || editExternalUrl.trim()) {
      const urlErr = validateClientGoogleDriveUrl(editExternalUrl);
      if (urlErr) clientErrs.externalUrl = urlErr;
    }

    if (Object.keys(clientErrs).length > 0) {
      setEditFieldErrors(clientErrs);
      return;
    }

    setSavingEdit(true);
    setEditFieldErrors({});
    setErrorNotice('');
    setSuccessMessage('');

    const token = getAuthToken();
    try {
      const bodyPayload: Record<string, unknown> = {
        courseId: editingResource.courseId,
        title: editTitle.trim(),
        description: editDescription.trim(),
        resourceType: editResourceType,
        lessonId: editLessonId || null,
        sortOrder: editSortOrder === '' ? '' : Number(editSortOrder),
        isPublished: editIsPublished,
      };
      if (!isStoredFile || editExternalUrl.trim()) {
        bodyPayload.externalUrl = editExternalUrl.trim();
      }

      const res = await fetch(
        `/api/admin/resources/${encodeURIComponent(editingResource.id)}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(bodyPayload),
        }
      );

      if (res.status === 401 || res.status === 403) {
        clearAdminToken();
        navigate('/admin/login');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        if (data.errors) setEditFieldErrors(data.errors);
        setErrorNotice(data.error || 'রিসোর্স আপডেট করা যায়নি।');
        setSavingEdit(false);
        return;
      }

      setSuccessMessage('রিসোর্স তথ্য সফলভাবে আপডেট করা হয়েছে।');
      setEditingResource(null);
      await loadAll();
    } catch {
      setErrorNotice('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন। পুনরায় চেষ্টা করুন।');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleTogglePublish = async (resItem: CourseResource) => {
    setBusyId(resItem.id);
    setErrorNotice('');
    setSuccessMessage('');
    const token = getAuthToken();
    const endpoint = resItem.isPublished ? 'unpublish' : 'publish';

    try {
      const res = await fetch(
        `/api/admin/resources/${encodeURIComponent(resItem.id)}/${endpoint}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ isPublished: !resItem.isPublished }),
        }
      );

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
          !resItem.isPublished
            ? 'রিসোর্সটি প্রকাশিত (Published) হয়েছে।'
            : 'রিসোর্সটি অপ্রকাশিত (Unpublished) করা হয়েছে।'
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
    resItem: CourseResource,
    action: 'archive' | 'restore'
  ) => {
    setBusyId(resItem.id);
    setErrorNotice('');
    setSuccessMessage('');
    const token = getAuthToken();

    try {
      const res = await fetch(
        `/api/admin/resources/${encodeURIComponent(resItem.id)}/${action}`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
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
            ? 'রিসোর্সটি আর্কাইভ করা হয়েছে এবং স্বয়ংক্রিয়ভাবে আনপাবলিশ হয়েছে।'
            : 'রিসোর্সটি সফলভাবে রিস্টোর করা হয়েছে।'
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
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= activeResources.length || reordering) return;

    const reordered = [...activeResources];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    setReordering(true);
    setErrorNotice('');
    setSuccessMessage('');
    const token = getAuthToken();
    const targetCourseId = course?.id || courseIdOrSlug;

    try {
      const res = await fetch(
        `/api/admin/courses/${encodeURIComponent(targetCourseId)}/resources/reorder`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            orderedResourceIds: reordered.map((r) => r.id),
          }),
        }
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorNotice(data.error || 'রিসোর্স ক্রম পরিবর্তন করা যায়নি।');
      } else {
        setSuccessMessage('রিসোর্সের ক্রমিক অবস্থান আপডেট করা হয়েছে।');
        await loadAll();
      }
    } catch {
      setErrorNotice('সার্ভারে সংযোগ সমস্যা হয়েছে।');
    } finally {
      setReordering(false);
    }
  };

  const displaySectionName = activeCustomName?.name || course?.title || courseIdOrSlug;
  const selectorValue =
    showCustomNameInput && !editingCustomNameId
      ? '__custom__'
      : activeCustomName
      ? `custom:${activeCustomName.id}`
      : course?.id || courseIdOrSlug;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <AdminSubNav
        title={`Resources — ${displaySectionName}`}
        subtitle={
          course
            ? `কোর্স: ${course.title} (${course.id})${activeCustomName ? ` · ডিসপ্লে নাম: ${activeCustomName.name}` : ''} · প্রাইভেট ফাইল আপলোড ও Google Drive লিংক পরিচালনা`
            : 'কোর্স ও ক্লাস-ভিত্তিক প্রাইভেট ফাইল আপলোড ও Google Drive রিসোর্স ব্যবস্থাপনা'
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
              to={`/admin/courses/${encodeURIComponent(course?.id || courseIdOrSlug)}/edit`}
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition-colors whitespace-nowrap"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Course</span>
            </Link>
            <Link
              to={`/admin/courses/${encodeURIComponent(course?.id || courseIdOrSlug)}/lessons`}
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors whitespace-nowrap"
            >
              <Video className="w-4 h-4" />
              <span>Manage Lessons</span>
            </Link>
          </div>
        }
      />

      {/* Course Selector Dropdown with Custom Name Option */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5 text-sm font-bold text-slate-800">
            <FolderOpen className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>কোর্স / সেকশন নাম নির্বাচন করুন (Course Selector):</span>
            {activeCustomName && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                <span>{activeCustomName.name}</span>
                <button
                  type="button"
                  onClick={handleOpenEditCustomName}
                  className="text-indigo-700 hover:text-indigo-950 underline cursor-pointer ml-1"
                  title="কাস্টম নাম এডিট করুন"
                >
                  Edit
                </button>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="Select course for resource management"
              value={selectorValue}
              disabled={savingLinks || savingCustomName}
              onChange={(e) => handleCourseSelectorChange(e.target.value)}
              className="w-full sm:w-80 px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
            >
              <optgroup label="কোর্স / ক্লাস নাম (Existing Courses)">
                {coursesList.length === 0 ? (
                  <option value={courseIdOrSlug}>{course?.title || courseIdOrSlug}</option>
                ) : (
                  coursesList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.id})
                    </option>
                  ))
                )}
              </optgroup>
              {customNames.length > 0 && (
                <optgroup label="কাস্টম সেকশন নাম (Saved Custom Names)">
                  {customNames.map((cn) => (
                    <option key={cn.id} value={`custom:${cn.id}`}>
                      {cn.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <option value="__custom__">Custom name লিখুন</option>
            </select>
          </div>
        </div>

        {showCustomNameInput && (
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <label
              htmlFor="customSectionNameInput"
              className="block text-xs font-bold text-slate-800"
            >
              {editingCustomNameId
                ? 'কাস্টম সেকশন নাম এডিট করুন (Edit Custom Name) *'
                : 'নতুন কাস্টম সেকশন / রিসোর্স নাম লিখুন (Custom Name) *'}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="customSectionNameInput"
                type="text"
                value={customNameInput}
                disabled={savingCustomName}
                maxLength={120}
                onChange={(e) => {
                  setCustomNameInput(e.target.value);
                  if (customNameError) setCustomNameError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveCustomName();
                  }
                }}
                placeholder="যেমন: Premium Software, Bonus Files, Digital Marketing Resources, Special Class Materials"
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={savingCustomName}
                  onClick={handleSaveCustomName}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-bold cursor-pointer"
                >
                  {savingCustomName ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{editingCustomNameId ? 'নাম আপডেট করুন' : 'নাম Save করুন'}</span>
                </button>
                <button
                  type="button"
                  disabled={savingCustomName}
                  onClick={() => {
                    setShowCustomNameInput(false);
                    setEditingCustomNameId(null);
                    setCustomNameInput('');
                    setCustomNameError('');
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  বাতিল
                </button>
              </div>
            </div>
            {customNameError && (
              <p role="alert" className="text-xs font-semibold text-rose-700">
                {customNameError}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Storage & Sharing Security Notice */}
      <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-2xl text-xs sm:text-sm text-indigo-950 flex items-start space-x-3">
        <ShieldAlert className="w-5 h-5 text-indigo-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold flex flex-wrap items-center gap-2">
            <span>প্রাইভেট ফাইল আপলোড ও Google Drive নিরাপত্তা নির্দেশিকা</span>
            {storageStatus && (
              <span
                className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                  storageStatus.isCloudStorage
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-amber-100 text-amber-800 border-amber-300'
                }`}
              >
                <HardDrive className="w-3 h-3" />
                <span>
                  {storageStatus.isCloudStorage
                    ? 'Firebase Cloud Storage (Private Bucket)'
                    : 'অস্থায়ী ডেভ মেমোরি (Dev Memory Mode)'}
                </span>
              </span>
            )}
          </p>
          <p className="text-indigo-900 leading-relaxed">
            আপনি সরাসরি প্রাইভেট ফাইল (PDF, ZIP, নোট, টেমপ্লেট, স্ক্রিপ্ট, ডকুমেন্ট বা সফটওয়্যার) আপলোড করতে পারেন অথবা{' '}
            <code className="font-mono">drive.google.com</code> / <code className="font-mono">docs.google.com</code> HTTPS লিংক যুক্ত করতে পারেন।
            যে কোনো রিসোর্স পুরো কোর্সের জন্য অথবা নির্দিষ্ট একটি ক্লাসের (Lesson) সাথে সংযুক্ত করা যায়—এবং শুধুমাত্র পেমেন্ট-ভেরিফাইড শিক্ষার্থীরাই স্বাক্ষরিত অস্থায়ী ডাউনলোড বা অ্যাক্সেস পাবেন।
          </p>
        </div>
      </div>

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
            className="text-rose-700 hover:text-rose-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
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
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Private File Upload Card (Course-wide or Optional Lesson-Attached) */}
      <form
        onSubmit={handleUploadPrivateFile}
        className="bg-white rounded-2xl border border-emerald-200 p-5 sm:p-6 space-y-4 shadow-2xs"
        noValidate
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center space-x-2">
              <Upload className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>প্রাইভেট ফাইল আপলোড করুন — {displaySectionName}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              PDF, ZIP, ডকুমেন্ট, স্ক্রিপ্ট, টেমপ্লেট বা অনুমোদিত ফাইল সরাসরি প্রাইভেট স্টোরেজে আপলোড করুন (সর্বোচ্চ ৫০MB সাধারণ ফাইল / ২০০MB ZIP বা সফটওয়্যার)।
            </p>
          </div>
        </div>

        {uploadError && (
          <div
            role="alert"
            className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800 flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{uploadError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 text-xs">
          <div className="md:col-span-5 space-y-1">
            <label htmlFor="privateResourceFile" className="font-bold text-slate-800 block">
              ফাইল নির্বাচন করুন *
            </label>
            <input
              id="privateResourceFile"
              ref={fileInputRef}
              type="file"
              disabled={uploadingFile}
              onChange={handleSelectUploadFile}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-emerald-50 file:text-emerald-800 hover:file:bg-emerald-100 cursor-pointer"
            />
            {uploadFile && (
              <p className="text-[11px] text-emerald-800 font-semibold">
                নির্বাচিত: {uploadFile.name} ({formatFileSize(uploadFile.size)})
              </p>
            )}
          </div>

          <div className="md:col-span-4 space-y-1">
            <label htmlFor="privateResourceTitle" className="font-bold text-slate-800 block">
              রিসোর্স শিরোনাম *
            </label>
            <input
              id="privateResourceTitle"
              type="text"
              required
              disabled={uploadingFile}
              value={uploadTitle}
              onChange={(e) => {
                setUploadTitle(e.target.value);
                if (uploadError) setUploadError('');
              }}
              placeholder="যেমন: লেসন ১ - প্র্যাকটিস ওয়ার্কবুক PDF"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="md:col-span-3 space-y-1">
            <label htmlFor="privateResourceLesson" className="font-bold text-slate-800 block">
              ক্লাস সংযুক্তি (ঐচ্ছিক)
            </label>
            <select
              id="privateResourceLesson"
              disabled={uploadingFile}
              value={uploadLessonId}
              onChange={(e) => setUploadLessonId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">কোর্স-ওয়াইড (সব ক্লাসের জন্য)</option>
              {courseLessons.map((lesson) => (
                <option key={lesson.id} value={lesson.id}>
                  ক্লাস {lesson.sortOrder}: {lesson.title}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 space-y-1">
            <label htmlFor="privateResourceType" className="font-bold text-slate-800 block">
              রিসোর্স ধরন
            </label>
            <select
              id="privateResourceType"
              disabled={uploadingFile}
              value={uploadResourceType}
              onChange={(e) => setUploadResourceType(e.target.value as CourseResourceType)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {(Object.keys(RESOURCE_TYPE_LABELS) as CourseResourceType[]).map((t) => (
                <option key={t} value={t}>
                  {RESOURCE_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 space-y-1">
            <label htmlFor="privateResourceOrder" className="font-bold text-slate-800 block">
              ক্রম (Order)
            </label>
            <input
              id="privateResourceOrder"
              type="number"
              min={1}
              disabled={uploadingFile}
              value={uploadSortOrder}
              onChange={(e) => setUploadSortOrder(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="md:col-span-7 space-y-1">
            <label htmlFor="privateResourceDesc" className="font-bold text-slate-800 block">
              সংক্ষিপ্ত বিবরণ (Description)
            </label>
            <input
              id="privateResourceDesc"
              type="text"
              disabled={uploadingFile}
              value={uploadDescription}
              onChange={(e) => setUploadDescription(e.target.value)}
              placeholder="ফাইলের ভেতরে কী আছে তা সংক্ষেপে লিখুন..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {uploadingFile && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-800">
              <span>ফাইল আপলোড ও যাচাই চলছে...</span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
              <div
                className="h-full bg-emerald-600 transition-all duration-150"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <label className="inline-flex items-center space-x-2 text-xs font-bold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={uploadIsPublished}
              disabled={uploadingFile}
              onChange={(e) => setUploadIsPublished(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>আপলোডের পর সাথে সাথেই প্রকাশিত (Published) রাখুন</span>
          </label>

          <button
            type="submit"
            disabled={uploadingFile || !uploadFile}
            className="inline-flex items-center space-x-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            {uploadingFile ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            <span>{uploadingFile ? `আপলোড হচ্ছে (${uploadProgress}%)` : 'প্রাইভেট ফাইল আপলোড করুন'}</span>
          </button>
        </div>
      </form>

      {/* Secondary Section: Add One or Multiple Google Drive Resource Links */}
      <form
        onSubmit={handleSubmitLinkResources}
        className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-2xs"
        noValidate
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center space-x-2">
              <Link2 className="w-5 h-5 text-indigo-600 shrink-0" />
              <span>Google Drive HTTPS রিসোর্স লিংক যোগ করুন — {displaySectionName}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              একটি বা একাধিক Google Drive HTTPS রিসোর্স সারি যোগ করুন (<code className="font-mono">drive.google.com</code> বা <code className="font-mono">docs.google.com</code>) এবং চাইলে নির্দিষ্ট ক্লাসের সাথে যুক্ত করুন।
            </p>
          </div>
          <button
            type="button"
            disabled={savingLinks}
            onClick={addLinkDraftRow}
            className="inline-flex items-center space-x-1.5 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>+ আরেকটি রিসোর্স সারি যোগ করুন</span>
          </button>
        </div>

        <div className="space-y-4">
          {linkDraftRows.map((row, idx) => (
            <div
              key={row.localId}
              className={`p-4 rounded-xl border space-y-3 ${
                row.rowError ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200 bg-slate-50/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  রিসোর্স #{idx + 1}
                </span>
                {linkDraftRows.length > 1 && (
                  <button
                    type="button"
                    disabled={savingLinks}
                    onClick={() => removeLinkDraftRow(row.localId)}
                    className="inline-flex items-center space-x-1 text-xs font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>সারি সরান</span>
                  </button>
                )}
              </div>

              {row.rowError && (
                <p className="text-xs font-semibold text-rose-700">{row.rowError}</p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
                <div className="md:col-span-5 space-y-1">
                  <label className="font-bold text-slate-800 block">
                    রিসোর্স নাম (Custom Resource Name) *
                  </label>
                  <input
                    type="text"
                    required
                    value={row.title}
                    disabled={savingLinks}
                    onChange={(e) => updateLinkDraftRow(row.localId, { title: e.target.value })}
                    placeholder="যেমন: মডিউল ১ - কমপ্লিট SEO গাইড PDF"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="md:col-span-7 space-y-1">
                  <label className="font-bold text-slate-800 block">
                    Google Drive Link (HTTPS URL) *
                  </label>
                  <input
                    type="url"
                    required
                    value={row.externalUrl}
                    disabled={savingLinks}
                    onChange={(e) => updateLinkDraftRow(row.localId, { externalUrl: e.target.value })}
                    placeholder="https://drive.google.com/file/d/... অথবা https://docs.google.com/..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="md:col-span-3 space-y-1">
                  <label className="font-bold text-slate-800 block">রিসোর্স ধরন (Resource Type)</label>
                  <select
                    value={row.resourceType}
                    disabled={savingLinks}
                    onChange={(e) =>
                      updateLinkDraftRow(row.localId, {
                        resourceType: e.target.value as CourseResourceType,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {(Object.keys(RESOURCE_TYPE_LABELS) as CourseResourceType[]).map((t) => (
                      <option key={t} value={t}>
                        {RESOURCE_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3 space-y-1">
                  <label className="font-bold text-slate-800 block">ক্লাস সংযুক্তি (ঐচ্ছিক)</label>
                  <select
                    value={row.lessonId}
                    disabled={savingLinks}
                    onChange={(e) =>
                      updateLinkDraftRow(row.localId, { lessonId: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">কোর্স-ওয়াইড (সব ক্লাস)</option>
                    {courseLessons.map((lesson) => (
                      <option key={lesson.id} value={lesson.id}>
                        ক্লাস {lesson.sortOrder}: {lesson.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2 space-y-1">
                  <label className="font-bold text-slate-800 block">ক্রম (Order)</label>
                  <input
                    type="number"
                    min={1}
                    value={row.sortOrder}
                    disabled={savingLinks}
                    onChange={(e) =>
                      updateLinkDraftRow(row.localId, {
                        sortOrder: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="md:col-span-4 space-y-1">
                  <label className="font-bold text-slate-800 block">সংক্ষিপ্ত বিবরণ (Description)</label>
                  <input
                    type="text"
                    value={row.description}
                    disabled={savingLinks}
                    onChange={(e) =>
                      updateLinkDraftRow(row.localId, { description: e.target.value })
                    }
                    placeholder="শিক্ষার্থীরা এই রিসোর্সে কী পাবেন তা সংক্ষেপে লিখুন..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="md:col-span-12">
                  <label className="inline-flex items-center space-x-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={row.isPublished}
                      disabled={savingLinks}
                      onChange={(e) =>
                        updateLinkDraftRow(row.localId, { isPublished: e.target.checked })
                      }
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>সংরক্ষণের সাথে সাথেই প্রকাশিত (Published) রাখুন</span>
                  </label>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={savingLinks}
            onClick={addLinkDraftRow}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>আরও একটি সারি যোগ করুন</span>
          </button>

          <button
            type="submit"
            disabled={savingLinks}
            className="inline-flex items-center space-x-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
          >
            {savingLinks ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>
              {linkDraftRows.length > 1
                ? `সব রিসোর্স সংরক্ষণ করুন (${linkDraftRows.length} টি)`
                : 'রিসোর্স সংরক্ষণ করুন'}
            </span>
          </button>
        </div>
      </form>

      {/* Inline Metadata & Google Drive Link Edit Panel */}
      {editingResource && (
        <div className="bg-white rounded-2xl border-2 border-indigo-300 p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              রিসোর্স সম্পাদনা — {editingResource.title}
            </h2>
            <button
              type="button"
              onClick={() => setEditingResource(null)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-bold text-slate-800 block">রিসোর্স নাম (Rename / Title) *</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
                {editFieldErrors.title && (
                  <p className="text-xs text-rose-600">{editFieldErrors.title}</p>
                )}
              </div>

              {editingResource.hasStoredFile ? (
                <div className="sm:col-span-2 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center space-x-2 text-emerald-950">
                    <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                    <div>
                      <p className="font-bold">
                        সংরক্ষিত প্রাইভেট ফাইল: {editingResource.originalFileName || editingResource.safeFileName}
                      </p>
                      <p className="text-emerald-800">
                        আকার: {formatFileSize(editingResource.fileSize)} · টাইপ: {editingResource.mimeType || 'application/octet-stream'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const target = editingResource;
                      setEditingResource(null);
                      handleOpenReplace(target);
                    }}
                    className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 font-bold hover:bg-emerald-100 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>ফাইল বদলান</span>
                  </button>
                </div>
              ) : (
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-slate-800 block">
                    Google Drive Link (HTTPS URL) *
                  </label>
                  <input
                    type="url"
                    required
                    value={editExternalUrl}
                    onChange={(e) => setEditExternalUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm text-slate-900"
                  />
                  {editFieldErrors.externalUrl && (
                    <p className="text-xs text-rose-600">{editFieldErrors.externalUrl}</p>
                  )}
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800 block">ক্লাস সংযুক্তি (Lesson Attachment)</label>
                <select
                  value={editLessonId}
                  onChange={(e) => setEditLessonId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white"
                >
                  <option value="">কোর্স-ওয়াইড (কোনো নির্দিষ্ট ক্লাস নয়)</option>
                  {courseLessons.map((lesson) => (
                    <option key={lesson.id} value={lesson.id}>
                      ক্লাস {lesson.sortOrder}: {lesson.title}
                    </option>
                  ))}
                </select>
                {editFieldErrors.lessonId && (
                  <p className="text-xs text-rose-600">{editFieldErrors.lessonId}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800 block">রিসোর্স ধরন</label>
                <select
                  value={editResourceType}
                  onChange={(e) => setEditResourceType(e.target.value as CourseResourceType)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white"
                >
                  {(Object.keys(RESOURCE_TYPE_LABELS) as CourseResourceType[]).map((t) => (
                    <option key={t} value={t}>
                      {RESOURCE_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
                {editFieldErrors.resourceType && (
                  <p className="text-xs text-rose-600">{editFieldErrors.resourceType}</p>
                )}
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-bold text-slate-800 block">ক্রমিক নম্বর (Order) *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={editSortOrder}
                  onChange={(e) => setEditSortOrder(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-800 block">বিবরণ (Description)</label>
              <textarea
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                maxLength={2000}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900"
              />
            </div>

            <label className="inline-flex items-center space-x-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={editIsPublished}
                onChange={(e) => setEditIsPublished(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600"
              />
              <span>রিসোর্সটি প্রকাশিত (Published) রাখুন</span>
            </label>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingResource(null)}
                disabled={savingEdit}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center space-x-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                {savingEdit ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>পরিবর্তন সংরক্ষণ করুন</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('active')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'active'
              ? 'bg-emerald-600 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          সক্রিয় রিসোর্স ({activeResources.length})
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
          আর্কাইভড ({archivedResources.length})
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
          <span>রিসোর্স অডিট লগ ({auditEvents.length})</span>
        </button>
      </div>

      {/* Main Content Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            {displaySectionName}
          </h2>
          {activeCustomName && (
            <button
              type="button"
              onClick={handleOpenEditCustomName}
              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>নাম এডিট করুন</span>
            </button>
          )}
        </div>
        {loading ? (
          <div className="p-12 text-center space-y-2 text-sm text-slate-500">
            <Loader2 className="w-7 h-7 animate-spin text-emerald-600 mx-auto" />
            <p>রিসোর্স তথ্য লোড হচ্ছে...</p>
          </div>
        ) : activeTab === 'active' ? (
          activeResources.length === 0 ? (
            <div className="p-12 text-center space-y-2 text-sm text-slate-500">
              <FolderOpen className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="font-bold text-slate-800">এই কোর্সে এখনো কোনো সক্রিয় রিসোর্স নেই</p>
              <p className="text-xs">উপরের ফর্ম থেকে Google Drive HTTPS রিসোর্স লিংক যুক্ত করুন।</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {activeResources.map((resItem, idx) => {
                const isBusy = busyId === resItem.id || reordering;
                const shortTypeLabel =
                  RESOURCE_TYPE_SHORT_LABELS[resItem.resourceType] || resItem.resourceType;
                const isStoredFile = Boolean(resItem.hasStoredFile);
                const isReplacingThis = replaceTarget?.id === resItem.id;
                const isConfirmingDelete = confirmDeleteId === resItem.id;

                return (
                  <div key={resItem.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/70 transition-colors">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900">
                            {resItem.sortOrder}. {resItem.title}
                          </h3>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                            Type: {shortTypeLabel}
                          </span>
                          {isStoredFile ? (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                              প্রাইভেট ফাইল
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                              Google Drive লিংক
                            </span>
                          )}
                          {resItem.lessonId && (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
                              ক্লাস: {resItem.lessonTitleSnapshot || resItem.lessonId}
                            </span>
                          )}
                          {resItem.isPublished ? (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Published
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              Draft
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          {isStoredFile ? (
                            <span className="inline-flex items-center space-x-1 font-mono text-emerald-800 font-semibold">
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {resItem.originalFileName || resItem.safeFileName} ({formatFileSize(resItem.fileSize)})
                              </span>
                            </span>
                          ) : resItem.externalUrl ? (
                            <a
                              href={resItem.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center space-x-1 font-mono text-indigo-700 hover:underline break-all"
                            >
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              <span>{formatLinkPreview(resItem.externalUrl)}</span>
                            </a>
                          ) : (
                            <span className="text-amber-700 font-semibold">
                              ফাইল বা Google Drive লিংক যোগ করা হয়নি
                            </span>
                          )}
                          <span>আপডেট: {formatDate(resItem.updatedAt)}</span>
                        </div>

                        {resItem.description && (
                          <p className="text-xs text-slate-600 max-w-2xl">{resItem.description}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditModal(resItem)}
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            isReplacingThis ? setReplaceTarget(null) : handleOpenReplace(resItem)
                          }
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>ফাইল বদলান</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy || idx === 0}
                          onClick={() => handleMove(idx, -1)}
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                          <span>Up</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy || idx === activeResources.length - 1}
                          onClick={() => handleMove(idx, 1)}
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                          <span>Down</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleTogglePublish(resItem)}
                          className={`inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer ${
                            resItem.isPublished
                              ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                              : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                          }`}
                        >
                          {resItem.isPublished ? (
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
                          onClick={() => handleArchiveOrRestore(resItem, 'archive')}
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Archive</span>
                        </button>

                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handlePermanentDelete(resItem)}
                              className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>নিশ্চিত মুছুন</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              বাতিল
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setConfirmDeleteId(resItem.id);
                              setReplaceTarget(null);
                            }}
                            className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isReplacingThis && (
                      <form
                        onSubmit={handleSubmitReplaceFile}
                        className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-indigo-950">
                            নতুন ফাইল দিয়ে প্রতিস্থাপন করুন — {resItem.title}
                          </p>
                          <button
                            type="button"
                            disabled={replacingFile}
                            onClick={() => setReplaceTarget(null)}
                            className="text-indigo-700 hover:text-indigo-950 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {replaceError && (
                          <p role="alert" className="text-xs font-semibold text-rose-700">
                            {replaceError}
                          </p>
                        )}

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                          <input
                            type="file"
                            disabled={replacingFile}
                            onChange={(e) => {
                              setReplaceFile(e.target.files?.[0] || null);
                              setReplaceError('');
                            }}
                            className="flex-1 text-xs text-slate-800 bg-white px-3 py-2 rounded-lg border border-slate-300"
                          />
                          <button
                            type="submit"
                            disabled={replacingFile || !replaceFile}
                            className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-xs font-bold cursor-pointer shrink-0"
                          >
                            {replacingFile ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {replacingFile ? `আপলোড হচ্ছে (${replaceProgress}%)` : 'ফাইল আপলোড ও বদলান'}
                            </span>
                          </button>
                        </div>

                        {replacingFile && (
                          <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-indigo-200">
                            <div
                              className="h-full bg-indigo-600 transition-all duration-150"
                              style={{ width: `${replaceProgress}%` }}
                            />
                          </div>
                        )}
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : activeTab === 'archived' ? (
          archivedResources.length === 0 ? (
            <div className="p-12 text-center space-y-2 text-sm text-slate-500">
              <Archive className="w-9 h-9 text-slate-400 mx-auto" />
              <p className="font-semibold text-slate-700">কোনো আর্কাইভ করা রিসোর্স নেই</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {archivedResources.map((resItem) => {
                const isConfirmingDelete = confirmDeleteId === resItem.id;
                const isBusy = busyId === resItem.id;
                return (
                  <div
                    key={resItem.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/50"
                  >
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-slate-700">
                        {resItem.sortOrder}. {resItem.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span>Type: {RESOURCE_TYPE_SHORT_LABELS[resItem.resourceType] || resItem.resourceType}</span>
                        {resItem.hasStoredFile ? (
                          <span className="font-mono">
                            ফাইল: {resItem.originalFileName || resItem.safeFileName} ({formatFileSize(resItem.fileSize)})
                          </span>
                        ) : resItem.externalUrl ? (
                          <span className="font-mono break-all">{formatLinkPreview(resItem.externalUrl)}</span>
                        ) : null}
                        {resItem.lessonId && (
                          <span>ক্লাস: {resItem.lessonTitleSnapshot || resItem.lessonId}</span>
                        )}
                        <span>আপডেট: {formatDate(resItem.updatedAt)}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleArchiveOrRestore(resItem, 'restore')}
                        className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                      {isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handlePermanentDelete(resItem)}
                            className="inline-flex items-center space-x-1 px-3 py-2 rounded-lg text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>নিশ্চিত মুছুন</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            বাতিল
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(resItem.id)}
                          className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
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
                key={ev.eventId}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <span className="font-bold text-slate-900">
                    {AUDIT_ACTION_LABELS[ev.action] || ev.action}
                  </span>
                  <div className="text-slate-600">
                    রিসোর্স আইডি: <span className="font-mono">{ev.resourceId}</span> · অভিনেতা:{' '}
                    <span className="font-mono">
                      {ev.actorType}:{ev.actorId}
                    </span>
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

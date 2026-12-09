/**
 * Shared Client Types
 * Haidar Bhai 1 Digital Network
 */

export type PaymentStatus =
  | 'pending'
  | 'redirected'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'review_required'
  | 'expired';

export type PurchasePaymentStatus =
  | 'pending'
  | 'redirected'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'review_required';

export type EnrollmentStatus = 'not_enrolled' | 'active' | 'suspended' | 'completed';

export interface Course {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  imageUrl: string;
  category: string;
  features: string[];
  price: number;
  regularPrice: number;
  discountPrice: number | null;
  discountEnabled: boolean;
  offerStartAt: string | null;
  offerEndAt: string | null;
  offerLabel: string | null;
  currency: 'BDT';
  isPublished: boolean;
  isArchived: boolean;
  sortOrder: number;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];
  seoImageAlt?: string;
  createdAt: string;
  updatedAt: string;
}

export type LessonVideoProvider = 'youtube' | 'google_drive' | 'vimeo' | 'cloudflare' | 'mux' | 'other';

export interface CourseLesson {
  id: string;
  courseId: string;
  title: string;
  description: string;
  videoProvider: LessonVideoProvider;
  videoUrl: string;
  sortOrder: number;
  isPublished: boolean;
  isArchived: boolean;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentProfile {
  id: string;
  emailMasked: string;
  fullName: string;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface StudentUnlockedCourseSummary {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  imageUrl: string;
  category: string;
  currency: 'BDT';
  sortOrder?: number;
  enrollmentStatus: EnrollmentStatus;
  unlocked: true;
  publishedLessonCount: number;
  latestLessonTitle: string | null;
  latestLessonPublishedAt: string | null;
  hasNewLesson: boolean;
  publishedResourceCount?: number;
  publishedResources?: StudentCourseResourceItem[];
}

export interface StudentLockedCourseSummary {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  imageUrl: string;
  category: string;
  price: number;
  regularPrice: number;
  discountPrice: number | null;
  discountEnabled: boolean;
  offerStartAt?: string | null;
  offerEndAt: string | null;
  offerLabel?: string | null;
  currency: 'BDT';
  locked: true;
}

export interface StudentCourseUpdate {
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  publishedAt: string;
  isNew: boolean;
}

export interface StudentLessonPlaybackItem {
  id: string;
  courseId: string;
  title: string;
  description: string;
  videoProvider: LessonVideoProvider;
  embedUrl: string;
  playbackKind: 'iframe' | 'video' | 'external_link';
  fallbackUrl?: string;
  supportsEmbed?: boolean;
  sortOrder: number;
  publishedAt: string | null;
}

export type CourseLessonAuditAction =
  | 'lesson_created'
  | 'lesson_updated'
  | 'lesson_archived'
  | 'lesson_restored'
  | 'lesson_published'
  | 'lesson_unpublished'
  | 'lesson_reordered';

export interface CourseLessonAuditEvent {
  id: string;
  entityType: 'course_lesson';
  lessonId: string;
  courseId: string;
  action: CourseLessonAuditAction;
  actorEmail: string;
  timestamp: string;
  details?: Record<string, unknown>;
}

export type CourseResourceType =
  | 'pdf'
  | 'software'
  | 'text'
  | 'script'
  | 'template'
  | 'zip'
  | 'document'
  | 'other';

export type CourseResourceSourceKind = 'uploaded_file' | 'external_link';

export interface CourseResource {
  id: string;
  courseId: string;
  lessonId?: string | null;
  lessonTitleSnapshot?: string | null;
  sourceKind?: CourseResourceSourceKind;
  hasStoredFile?: boolean;
  title: string;
  description: string;
  resourceType: CourseResourceType;
  externalUrl: string;
  originalFileName: string;
  safeFileName: string;
  fileSize: number;
  mimeType: string;
  fileExtension: string;
  sortOrder: number;
  isPublished: boolean;
  isArchived: boolean;
  isFreePreview: boolean;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export interface StudentCourseResourceItem {
  id: string;
  courseId: string;
  lessonId?: string | null;
  lessonTitleSnapshot?: string | null;
  sourceKind?: CourseResourceSourceKind;
  hasStoredFile?: boolean;
  title: string;
  description: string;
  resourceType: CourseResourceType;
  externalUrl: string;
  originalFileName: string;
  fileSize: number;
  mimeType: string;
  fileExtension: string;
  sortOrder: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CourseResourceAuditAction =
  | 'resource_created'
  | 'resource_updated'
  | 'resource_file_replaced'
  | 'resource_published'
  | 'resource_unpublished'
  | 'resource_archived'
  | 'resource_restored'
  | 'resource_reordered'
  | 'resource_deleted'
  | 'resource_downloaded';

export interface CourseResourceAuditEvent {
  eventId: string;
  resourceId: string;
  courseId: string;
  action: CourseResourceAuditAction;
  actorType: 'admin' | 'student';
  actorId: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

export interface AdminResourceCustomName {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface CoursePurchaseEvent {
  timestamp: string;
  type: 'payment_status' | 'enrollment_status' | 'gateway_verification' | 'admin_note';
  fromStatus?: string;
  toStatus?: string;
  source: string;
  note?: string;
  metadata?: Record<string, unknown>;
}

export type BkashAccountType = 'personal' | 'merchant' | 'agent';

export interface BkashPublicInfo {
  receiveNumber: string;
  accountType: BkashAccountType;
  instructionNote: string;
  currency?: 'BDT';
  minAmount?: number;
  maxAmount?: number;
  isDatabaseReady?: boolean;
  updatedAt?: string;
}

export type BkashSmsReceiptStatus =
  | 'unmatched'
  | 'matched_paid'
  | 'short_payment'
  | 'review_required';

export interface BkashSmsReceipt {
  trxId: string;
  amount: number;
  senderPhone?: string;
  channel: 'send_money' | 'payment' | 'cash_in' | 'structured';
  source: 'android_webhook' | 'admin_batch_sync';
  rawPreview: string;
  status: BkashSmsReceiptStatus;
  matchedTranId?: string;
  expectedAmount?: number;
  shortAmount?: number;
  note?: string;
  receivedAt: string;
  updatedAt: string;
}

export interface BkashSmsWebhookStatus {
  autoVerifyEnabled: boolean;
  secretConfigured: boolean;
  secretPreview: string;
  secretSource: 'env' | 'admin_generated' | 'both' | 'none';
  updatedAt: string;
  updatedBy: string;
}

export interface AdminPurchaseDeviceLockInfo {
  hasStudentAccount: boolean;
  studentId?: string;
  boundDeviceId: string | null;
  deviceBoundAt: string | null;
  deviceResetCount: number;
  lastDeviceResetAt: string | null;
}

export interface CoursePurchase {
  purchaseId: string;
  courseId: string;
  courseTitleSnapshot: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  verifiedAmount: number;
  currency: 'BDT';
  tranId: string;
  paymentStatus: PurchasePaymentStatus;
  enrollmentStatus: EnrollmentStatus;
  gateway?: 'manual_bkash';
  paymentMethod?: string;
  bankTrxId?: string;
  bkashTrxId?: string;
  deviceId?: string;
  gatewayTrackId?: string;
  manualReviewedAt?: string;
  manualReviewedBy?: string;
  deviceLock?: AdminPurchaseDeviceLockInfo;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
  events: CoursePurchaseEvent[];
}

export interface CourseSalesSummaryItem {
  courseId: string;
  courseTitle: string;
  totalCount: number;
  paidCount: number;
  pendingCount: number;
  failedCount: number;
  reviewRequiredCount: number;
  revenue: number;
}

export interface CoursePurchaseStats {
  totalCourseSales: number;
  totalRevenue: number;
  pendingPurchases: number;
  paidPurchases: number;
  failedPurchases: number;
  reviewRequiredPurchases: number;
  totalCount: number;
  courseSummary: CourseSalesSummaryItem[];
}

export interface PublicPaymentInfo {
  tranId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  gateway?: 'manual_bkash';
  orderType?: 'service' | 'course';
  courseId?: string;
  courseTitleSnapshot?: string;
  enrollmentStatus?: EnrollmentStatus;
  hasStudentAccount?: boolean;
  requiresAccountSetup?: boolean;
  description?: string;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
  customerNameMasked?: string;
  paymentMethod?: string;
  bkashTrxId?: string;
  deviceId?: string;
  manualReceivedAmount?: number;
  shortPaymentAmount?: number;
  isShortPayment?: boolean;
  autoVerifiedViaSms?: boolean;
  failureReasonPublic?: string;
}

export interface PaymentEvent {
  timestamp: string;
  fromStatus: string;
  toStatus: string;
  source: string;
  note?: string;
  metadata?: Record<string, unknown>;
}

export interface FullPaymentOrder {
  tranId: string;
  amount: number;
  amountFormatted: string;
  currency: 'BDT';
  description?: string;
  orderType?: 'service' | 'course';
  courseId?: string;
  courseTitleSnapshot?: string;
  purchaseId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  status: PaymentStatus;
  gateway: string;
  gatewayMode: 'sandbox' | 'live';
  gatewayTrackId?: string;
  gatewayStatusCode?: string;
  verificationStatus?: string;
  paymentMethod?: string;
  bankTrxId?: string;
  bkashTrxId?: string;
  bkashAccountTarget?: string;
  deviceId?: string;
  manualReviewedAt?: string;
  manualReviewedBy?: string;
  manualReceivedAmount?: number;
  shortPaymentAmount?: number;
  isShortPayment?: boolean;
  autoVerifiedViaSms?: boolean;
  currentCoursePrice?: number | null;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
  failedAt?: string;
  failureReasonPublic?: string;
  events: PaymentEvent[];
}

export interface GatewayModeInfo {
  mode: 'sandbox' | 'live';
  isSandbox: boolean;
  isGatewayConfigured: boolean;
  isDatabaseReady?: boolean;
  manualBkash?: BkashPublicInfo;
  minAmount: number;
  maxAmount: number;
  currency: string;
}

export interface AdminStats {
  totalRevenue: number;
  totalCount: number;
  paidCount: number;
  pendingCount: number;
  failedCount: number;
  cancelledCount: number;
  reviewRequiredCount: number;
}

export type HeroDisplayMode = 'split_video' | 'video_showcase' | 'banner_only';

export interface HeroMediaSettings {
  bannerImageUrl: string;
  youtubeUrl: string;
  youtubeEmbedUrl: string;
  youtubeVideoId: string;
  displayMode: HeroDisplayMode;
  updatedAt: string | null;
}


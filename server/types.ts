/**
 * Payment, Course, and Enrollment Type Definitions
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

export interface StudentAccount {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  passwordSalt: string;
  passwordDigest: string;
  status: 'active' | 'suspended';
  boundDeviceId?: string | null;
  deviceBoundAt?: string | null;
  deviceResetCount?: number;
  lastDeviceResetAt?: string | null;
  lastDeviceResetBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentEnrollment {
  id: string;
  studentId: string | null;
  studentEmail: string;
  courseId: string;
  purchaseId: string;
  tranId: string;
  paymentStatus: PurchasePaymentStatus;
  enrollmentStatus: EnrollmentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StudentSetupTokenRecord {
  tokenHash: string;
  purchaseId: string;
  tranId: string;
  studentEmail: string;
  studentName: string;
  studentPhone: string;
  courseId: string;
  deviceId?: string | null;
  usedAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface StudentSafeEmbedInfo {
  provider: LessonVideoProvider;
  embedUrl: string;
  kind: 'iframe' | 'video' | 'external_link';
  externalUrl?: string;
  supportsEmbed?: boolean;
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

export interface StudentCourseUpdate {
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  publishedAt: string;
  isNew: boolean;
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
  title: string;
  description: string;
  resourceType: CourseResourceType;
  externalUrl: string;
  originalFileName: string;
  safeFileName: string;
  storagePath: string;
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
  lessonId: string | null;
  lessonTitleSnapshot: string | null;
  sourceKind: CourseResourceSourceKind;
  hasStoredFile: boolean;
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

export interface ResourceUploadSession {
  sessionId: string;
  tokenHash: string;
  mode: 'create' | 'replace';
  courseId: string;
  lessonId?: string | null;
  lessonTitleSnapshot?: string | null;
  resourceId: string;
  targetResourceId?: string | null;
  safeFileName: string;
  originalFileName: string;
  storagePath: string;
  resourceType: CourseResourceType;
  expectedExtension: string;
  expectedMimeType: string;
  declaredSize: number;
  maxAllowedBytes: number;
  title: string;
  description: string;
  sortOrder: number;
  isPublished: boolean;
  actorEmail: string;
  expiresAt: string;
  consumedAt: string | null;
  createdAt: string;
}

export interface CoursePurchaseEvent {
  timestamp: string;
  type: 'payment_status' | 'enrollment_status' | 'gateway_verification' | 'admin_note';
  fromStatus?: string;
  toStatus?: string;
  source:
    | 'customer_checkout'
    | 'gateway_verification'
    | 'system_sms_auto'
    | 'admin_action';
  note?: string;
  metadata?: Record<string, unknown>;
}

export type PaymentGatewayType = 'manual_bkash';

export type BkashAccountType = 'personal' | 'merchant' | 'agent';

export interface BkashSettings {
  receiveNumber: string;
  accountType: BkashAccountType;
  instructionNote: string;
  updatedAt: string;
  updatedBy: string;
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

export interface BkashSmsSettingsRecord {
  autoVerifyEnabled: boolean;
  secretHash: string;
  secretPreview: string;
  updatedAt: string;
  updatedBy: string;
}

export interface BkashSmsWebhookStatus {
  autoVerifyEnabled: boolean;
  secretConfigured: boolean;
  secretPreview: string;
  secretSource: 'env' | 'admin_generated' | 'both' | 'none';
  updatedAt: string;
  updatedBy: string;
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
  gateway?: PaymentGatewayType;
  paymentMethod?: string;
  bankTrxId?: string;
  bkashTrxId?: string;
  deviceId?: string;
  gatewayTrackId?: string;
  manualReviewedAt?: string;
  manualReviewedBy?: string;
  manualReceivedAmount?: number;
  shortPaymentAmount?: number;
  isShortPayment?: boolean;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
  events: CoursePurchaseEvent[];
}

export interface PaymentEvent {
  timestamp: string;
  fromStatus: PaymentStatus | 'none';
  toStatus: PaymentStatus;
  source:
    | 'customer_checkout'
    | 'gateway_verification'
    | 'system_sms_auto'
    | 'admin_action'
    | 'system_expiry';
  note?: string;
  metadata?: Record<string, unknown>;
}

export interface PaymentOrder {
  tranId: string;
  amount: number;
  amountFormatted: string;
  currency: 'BDT';
  description?: string;
  orderType?: 'service' | 'course';
  courseId?: string;
  courseSlugSnapshot?: string;
  courseTitleSnapshot?: string;
  purchaseId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  status: PaymentStatus;
  gateway: PaymentGatewayType;
  gatewayMode: 'sandbox' | 'live';
  gatewayTrackId?: string;
  gatewayStatusCode?: string;
  verificationStatus?: 'verified' | 'unverified' | 'mismatch' | 'pending';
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
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
  failedAt?: string;
  failureReasonPublic?: string;
  events: PaymentEvent[];
  clientIp?: string;
  userAgent?: string;
}

export interface PublicPaymentStatus {
  tranId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  gateway?: PaymentGatewayType;
  orderType?: 'service' | 'course';
  courseId?: string;
  courseTitleSnapshot?: string;
  enrollmentStatus?: EnrollmentStatus;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
  description?: string;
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

export interface SupportBoxSettings {
  url: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SupportBoxIntegrationSettings {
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

export type HeroDisplayMode = 'split_video' | 'video_showcase' | 'banner_only';

export interface HeroMediaSettings {
  bannerImageUrl: string;
  youtubeUrl: string;
  youtubeEmbedUrl: string;
  youtubeVideoId: string;
  displayMode: HeroDisplayMode;
  updatedAt: string;
  updatedBy: string;
}

export interface AdminCredentialOverride {
  email: string;
  passwordSalt: string;
  passwordDigest: string;
  envPasswordFingerprint: string;
  updatedAt: string;
  updatedBy: string;
}

export interface AdminPasswordResetChallenge {
  challengeId: string;
  email: string;
  salt: string;
  emailOtpHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: string;
  consumedAt: string | null;
  createdAt: string;
  requestedIp: string;
}

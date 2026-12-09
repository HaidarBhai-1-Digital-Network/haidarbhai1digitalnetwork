/**
 * External Support Box Outbound Course Webhook Dispatcher
 * Haidar Bhai 1 Digital Network
 *
 * Sends HMAC-SHA256 signed JSON course enrollment & student lifecycle events
 * to an optional configured Support Box HTTPS webhook URL.
 * Enforces strict SSRF validation on every dispatch and never blocks payment approvals.
 */

import crypto from 'crypto';
import { db } from './db.js';
import { validateExternalSupportBoxUrl } from './validation.js';
import { EnrollmentStatus } from './types.js';

export type SupportBoxCourseWebhookEvent =
  | 'enrollment.activated'
  | 'enrollment.updated'
  | 'student.created'
  | 'support_box.test';

export interface SupportBoxWebhookDispatchInput {
  event: SupportBoxCourseWebhookEvent;
  student: {
    email: string;
    fullName?: string;
    studentId?: string;
  };
  course?: {
    courseId: string;
    title?: string;
  };
  enrollmentStatus?: EnrollmentStatus | string;
  tranId?: string;
}

export async function sendSignedSupportBoxPayload(params: {
  webhookUrl: string;
  secret: string;
  payload: Record<string, unknown>;
  event: SupportBoxCourseWebhookEvent;
}): Promise<{ delivered: boolean; statusCode?: number; error?: string }> {
  const urlCheck = validateExternalSupportBoxUrl(params.webhookUrl);
  if (!urlCheck.isValid || !urlCheck.value) {
    return { delivered: false, error: urlCheck.error || 'অকার্যকর Webhook URL।' };
  }
  if (!params.secret || params.secret.trim().length < 12) {
    return { delivered: false, error: 'COURSE_WEBHOOK_SECRET কনফিগার করা নেই।' };
  }

  const timestamp = new Date().toISOString();
  const bodyString = JSON.stringify({
    ...params.payload,
    event: params.event,
    timestamp,
    source: 'haidar-bhai-1-digital-network',
  });

  const hmacHex = crypto
    .createHmac('sha256', params.secret.trim())
    .update(bodyString)
    .digest('hex');

  try {
    const response = await fetch(urlCheck.value, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': `sha256=${hmacHex}`,
        'X-Course-Webhook-Signature': `sha256=${hmacHex}`,
        'X-Course-Webhook-Timestamp': timestamp,
        'X-Course-Webhook-Event': params.event,
      },
      body: bodyString,
      signal: AbortSignal.timeout(4500),
    });

    if (!response.ok) {
      return {
        delivered: false,
        statusCode: response.status,
        error: `Support Box Webhook HTTP ${response.status} রিটার্ন করেছে।`,
      };
    }

    return { delivered: true, statusCode: response.status };
  } catch (err) {
    return {
      delivered: false,
      error: err instanceof Error ? err.message : 'Support Box Webhook-এ সংযোগ করা যায়নি।',
    };
  }
}

export async function dispatchSupportBoxCourseWebhook(
  input: SupportBoxWebhookDispatchInput
): Promise<void> {
  try {
    const { webhookUrl, secret } = await db.getSupportBoxWebhookSigningConfig();
    if (!webhookUrl || !secret) return;

    await sendSignedSupportBoxPayload({
      webhookUrl,
      secret,
      event: input.event,
      payload: {
        student: {
          email: input.student.email,
          fullName: input.student.fullName || '',
          studentId: input.student.studentId || null,
        },
        course: input.course
          ? {
              courseId: input.course.courseId,
              title: input.course.title || '',
            }
          : null,
        enrollmentStatus: input.enrollmentStatus || null,
        tranId: input.tranId || null,
      },
    });
  } catch {
    // Non-blocking: external support webhook failures never interrupt payments or enrollments
  }
}

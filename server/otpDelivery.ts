/**
 * Admin Email OTP & Security Notification Delivery Service (Gmail / SMTP)
 * Haidar Bhai 1 Digital Network
 *
 * Security rules:
 * - Reads SMTP credentials exclusively from server environment configuration.
 * - Never logs OTP codes or SMTP passwords.
 * - Never falls back to hardcoded or simulated OTP codes.
 */

import nodemailer from 'nodemailer';
import { config } from './config.js';
import { escapeHtml } from './validation.js';

export interface OtpDeliveryResult {
  success: boolean;
  error?: string;
}

function createSmtpTransporter() {
  const smtp = config.adminRecovery.smtp;
  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

export const otpDeliveryService = {
  isEmailReady(): boolean {
    return Boolean(config.adminRecovery.smtp.isConfigured);
  },

  async sendAdminEmailOtp(params: {
    toEmail: string;
    otp: string;
    expiresInMinutes: number;
  }): Promise<OtpDeliveryResult> {
    const smtp = config.adminRecovery.smtp;
    if (!smtp.isConfigured) {
      return {
        success: false,
        error: 'ইমেইল SMTP সার্ভার কনফিগার করা হয়নি (SMTP_HOST, SMTP_USER, SMTP_PASS)।',
      };
    }

    try {
      const transporter = createSmtpTransporter();
      const safeOtp = escapeHtml(params.otp);
      const mins = Math.max(1, Math.round(params.expiresInMinutes));

      await transporter.sendMail({
        from: smtp.from || smtp.user,
        to: params.toEmail,
        subject: 'Admin Password Reset OTP — Haidar Bhai 1 Digital Network',
        text: [
          'Haidar Bhai 1 Digital Network - Admin Password Reset',
          '',
          `Your Email OTP Code: ${params.otp}`,
          `This OTP will expire in ${mins} minutes.`,
          '',
          'If you did not request this reset, ignore this email immediately.',
        ].join('\n'),
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; color: #0f172a;">
            <h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">অ্যাডমিন পাসওয়ার্ড রিসেট ইমেইল OTP</h2>
            <p style="margin: 0 0 16px; font-size: 14px; color: #475569; line-height: 1.6;">
              Haidar Bhai 1 Digital Network অ্যাডমিন প্যানেলের পাসওয়ার্ড রিসেট করার জন্য আপনার ইমেইল ভেরিফিকেশন OTP নিচে দেওয়া হলো:
            </p>
            <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 16px;">
              <span style="font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #059669; font-family: monospace;">${safeOtp}</span>
            </div>
            <p style="margin: 0 0 8px; font-size: 12px; color: #64748b;">
              এই OTP কোডটি আগামী ${mins} মিনিটের মধ্যে কার্যকর থাকবে।
            </p>
            <p style="margin: 0; font-size: 12px; color: #b91c1c;">
              আপনি যদি এই অনুরোধ না করে থাকেন, তবে কারো সাথে এই কোড শেয়ার করবেন না।
            </p>
          </div>
        `,
      });

      return { success: true };
    } catch (err) {
      console.error(
        '[Admin OTP Email Error]',
        err instanceof Error ? err.message : 'SMTP delivery failed'
      );
      return {
        success: false,
        error: 'ইমেইলে OTP পাঠানো যায়নি। Gmail SMTP ও App Password সেটিংস যাচাই করুন।',
      };
    }
  },

  async sendAdminPasswordChangedNotification(params: {
    toEmail: string;
    changedAtIso: string;
  }): Promise<OtpDeliveryResult> {
    const smtp = config.adminRecovery.smtp;
    if (!smtp.isConfigured) {
      return { success: false, error: 'SMTP is not configured' };
    }

    try {
      const transporter = createSmtpTransporter();
      const safeTime = escapeHtml(params.changedAtIso);
      await transporter.sendMail({
        from: smtp.from || smtp.user,
        to: params.toEmail,
        subject: 'Admin Password Changed Notification — Haidar Bhai 1 Digital Network',
        text: [
          'Haidar Bhai 1 Digital Network - Security Notification',
          '',
          `Your admin panel password was successfully reset via Email OTP at ${params.changedAtIso}.`,
          'You can now log in with your new password.',
        ].join('\n'),
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; color: #0f172a;">
            <h2 style="margin: 0 0 12px; font-size: 18px; color: #059669;">অ্যাডমিন পাসওয়ার্ড পরিবর্তন নিশ্চিতকরণ</h2>
            <p style="margin: 0 0 12px; font-size: 14px; color: #334155; line-height: 1.6;">
              Haidar Bhai 1 Digital Network অ্যাডমিন প্যানেলের পাসওয়ার্ড ইমেইল OTP যাচাইকরণের মাধ্যমে সফলভাবে পরিবর্তন করা হয়েছে।
            </p>
            <p style="margin: 0 0 12px; font-size: 12px; color: #64748b;">
              সময় (UTC): <strong style="color: #0f172a;">${safeTime}</strong>
            </p>
            <p style="margin: 0; font-size: 12px; color: #475569;">
              এখন আপনার নতুন পাসওয়ার্ড দিয়ে অ্যাডমিন প্যানেলে লগইন করতে পারবেন।
            </p>
          </div>
        `,
      });
      return { success: true };
    } catch (err) {
      console.error(
        '[Admin Password Change Notification Error]',
        err instanceof Error ? err.message : 'SMTP notification failed'
      );
      return { success: false, error: 'Notification email failed' };
    }
  },
};

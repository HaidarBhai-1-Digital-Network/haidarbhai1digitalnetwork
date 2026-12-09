/**
 * Client-Side Validation Utilities
 * Haidar Bhai 1 Digital Network
 */

export interface FormErrors {
  fullName?: string;
  email?: string;
  phone?: string;
  amount?: string;
  description?: string;
  bkashTrxId?: string;
  deviceId?: string;
}

export function validateClientBkashTrxId(raw: string): string | undefined {
  const cleaned = (raw || '').trim().toUpperCase();
  if (!cleaned) return 'বিকাশ ট্রানজেকশন আইডি (TrxID) লিখুন';
  if (!/^[A-Z0-9]{6,24}$/.test(cleaned)) {
    return 'সঠিক ৬-২৪ অক্ষরের bKash TrxID লিখুন (যেমন: 9GB74KL91A)';
  }
  return undefined;
}

export function validateClientDeviceId(raw: string): string | undefined {
  const cleaned = (raw || '').trim().toUpperCase();
  if (!cleaned || !/^[A-Z0-9][A-Z0-9-]{4,30}[A-Z0-9]$/.test(cleaned)) {
    return 'ডিভাইস আইডি পাওয়া যায়নি। পেজ রিলোড করে চেষ্টা করুন।';
  }
  return undefined;
}

export function validateClientCheckout(data: {
  fullName: string;
  email: string;
  phone: string;
  amount: string | number;
  description?: string;
  bkashTrxId?: string;
  deviceId?: string;
  requireManualBkashFields?: boolean;
  minAmount?: number;
  maxAmount?: number;
}): { isValid: boolean; errors: FormErrors } {
  const errors: FormErrors = {};
  const min = data.minAmount ?? 10;
  const max = data.maxAmount ?? 500000;

  // Name validation
  const nameTrimmed = (data.fullName || '').trim();
  if (!nameTrimmed) {
    errors.fullName = 'আপনার নাম প্রদান করা আবশ্যক';
  } else if (nameTrimmed.length < 2) {
    errors.fullName = 'নামে কমপক্ষে ২ টি অক্ষর থাকতে হবে';
  } else if (nameTrimmed.length > 100) {
    errors.fullName = 'নাম ১০০ অক্ষরের বেশি হতে পারবে না';
  }

  // Email validation
  const emailTrimmed = (data.email || '').trim().toLowerCase();
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  if (!emailTrimmed) {
    errors.email = 'ইমেইল ঠিকানা প্রদান করা আবশ্যক';
  } else if (!emailRegex.test(emailTrimmed)) {
    errors.email = 'সঠিক ইমেইল ঠিকানা লিখুন (যেমন: name@example.com)';
  }

  // Phone validation (Bangladesh format)
  const phoneCleaned = (data.phone || '').replace(/[\s\-\(\)]/g, '');
  let digits = phoneCleaned;
  if (digits.startsWith('+88')) digits = digits.slice(3);
  else if (digits.startsWith('88')) digits = digits.slice(2);

  const bdPhoneRegex = /^01[3-9]\d{8}$/;
  if (!phoneCleaned) {
    errors.phone = 'মোবাইল নম্বর প্রদান করা আবশ্যক';
  } else if (!bdPhoneRegex.test(digits)) {
    errors.phone = 'সঠিক ১১ সংখ্যার মোবাইল নম্বর লিখুন (যেমন: 01712345678)';
  }

  // Amount validation
  const parsedAmount = typeof data.amount === 'number' ? data.amount : parseFloat(String(data.amount).replace(/,/g, '').trim());
  if (!data.amount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
    errors.amount = 'সঠিক পেমেন্টের পরিমাণ লিখুন';
  } else if (parsedAmount < min) {
    errors.amount = `সর্বনিম্ন পেমেন্টের পরিমাণ ৳ ${min}`;
  } else if (parsedAmount > max) {
    errors.amount = `সর্বোচ্চ পেমেন্টের পরিমাণ ৳ ${max.toLocaleString()}`;
  }

  if (data.requireManualBkashFields) {
    const trxErr = validateClientBkashTrxId(data.bkashTrxId || '');
    if (trxErr) errors.bkashTrxId = trxErr;
    const devErr = validateClientDeviceId(data.deviceId || '');
    if (devErr) errors.deviceId = devErr;
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}


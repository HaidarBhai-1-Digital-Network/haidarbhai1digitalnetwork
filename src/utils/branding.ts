/**
 * Site Branding Utilities & Blogger Direct Image URL Validator
 * Haidar Bhai 1 Digital Network
 */

import { useState, useEffect } from 'react';

export const COMPANY_BRAND_NAME = 'Haidar Bhai 1 Digital Network';
export const DEFAULT_LOGO_ALT_TEXT = 'Haidar Bhai 1 Digital Network logo';
export const BRANDING_STORAGE_KEY = 'hb_site_branding_logo_url';
export const BRANDING_UPDATED_EVENT = 'hb:branding-updated';

export interface BrandingUrlValidationResult {
  isValid: boolean;
  normalizedUrl?: string;
  error?: string;
}

const BLOGGER_DIRECT_IMAGE_HOST_REGEX =
  /^(?:blogger\.googleusercontent\.com|[1-4]\.bp\.blogspot\.com|lh[3-6]\.googleusercontent\.com)$/i;

const IMAGE_EXTENSION_REGEX = /\.(?:png|jpe?g|webp|gif|svg|avif)$/i;
const BLOGGER_SIZE_SEGMENT_REGEX = /\/(?:s\d+(?:-[a-z0-9]+)*|w\d+(?:-h\d+)?(?:-[a-z0-9]+)*)\//i;
const DISALLOWED_PAGE_EXT_REGEX = /\.(?:html?|php|aspx?|jsp|xml|json)$/i;

/**
 * Validates that a supplied URL is a direct public HTTPS image URL hosted on Blogger CDN,
 * strictly rejecting Blogger post/page URLs, non-HTTPS URLs, and HTML/script payloads.
 */
export function validateBloggerDirectImageUrl(rawUrl: string): BrandingUrlValidationResult {
  if (typeof rawUrl !== 'string') {
    return {
      isValid: false,
      error: 'সঠিক HTTPS Blogger ডিরেক্ট ইমেজ URL প্রদান করুন।',
    };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      isValid: false,
      error: 'লোগো ইমেজ URL খালি রাখা যাবে না।',
    };
  }

  if (/\s/.test(trimmed) || /[<>"']/.test(trimmed)) {
    return {
      isValid: false,
      error: 'URL-এ কোনো স্পেস বা অবৈধ HTML চিহ্ন (<, >, ", \') থাকতে পারবে না।',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      isValid: false,
      error: 'অনুগ্রহ করে একটি বৈধ HTTPS ইমেজ URL লিখুন।',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      isValid: false,
      error: 'শুধুমাত্র নিরাপদ HTTPS (https://) ইমেজ URL গ্রহণযোগ্য।',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      isValid: false,
      error: 'URL-এ ইউজারনেম বা পাসওয়ার্ড যুক্ত করা যাবে না।',
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname || '/';

  // Explicitly reject Blogger/Blogspot post, page, and admin URLs with tailored guidance
  if (
    hostname === 'blogger.com' ||
    hostname.endsWith('.blogger.com') ||
    (hostname.endsWith('.blogspot.com') && !/^[1-4]\.bp\.blogspot\.com$/i.test(hostname)) ||
    hostname === 'blogspot.com'
  ) {
    return {
      isValid: false,
      error:
        'Blogger পোস্ট বা পেজ URL গ্রহণযোগ্য নয়। শুধুমাত্র সরাসরি Blogger ইমেজ URL (যেমন: https://blogger.googleusercontent.com/img/...) ব্যবহার করুন।',
    };
  }

  if (!BLOGGER_DIRECT_IMAGE_HOST_REGEX.test(hostname)) {
    return {
      isValid: false,
      error:
        'বর্তমানে শুধুমাত্র Blogger-হোস্টেড সরাসরি পাবলিক ইমেজ URL (blogger.googleusercontent.com বা *.bp.blogspot.com) গ্রহণযোগ্য।',
    };
  }

  if (pathname === '/' || pathname.length <= 1 || pathname.endsWith('/')) {
    return {
      isValid: false,
      error: 'সরাসরি একটি পাবলিক ইমেজ ফাইলের পূর্ণাঙ্গ URL প্রদান করুন (রুট ডোমেন নয়)।',
    };
  }

  if (DISALLOWED_PAGE_EXT_REGEX.test(pathname)) {
    return {
      isValid: false,
      error: 'পোস্ট বা ওয়েবপেজ লিংক (.html/.php) গ্রহণযোগ্য নয়; সরাসরি ইমেজ URL দিন।',
    };
  }

  if (hostname === 'blogger.googleusercontent.com') {
    if (!pathname.startsWith('/img/') || pathname.length <= 5) {
      return {
        isValid: false,
        error: 'Blogger-এর সরাসরি /img/ ইমেজ URL (https://blogger.googleusercontent.com/img/...) প্রদান করুন।',
      };
    }
  } else if (/^[1-4]\.bp\.blogspot\.com$/i.test(hostname)) {
    const hasImageExt = IMAGE_EXTENSION_REGEX.test(pathname);
    const hasBloggerSizeSegment = BLOGGER_SIZE_SEGMENT_REGEX.test(pathname);
    if (!hasImageExt && !hasBloggerSizeSegment) {
      return {
        isValid: false,
        error: 'Blogger ইমেজের সরাসরি URL (.png, .jpg, .webp ইত্যাদি বা /s1600/ পাথসহ) প্রদান করুন।',
      };
    }
  } else if (/^lh[3-6]\.googleusercontent\.com$/i.test(hostname)) {
    const lowerPath = pathname.toLowerCase();
    if (lowerPath.includes('/posts/') || lowerPath.includes('/blog/')) {
      return {
        isValid: false,
        error: 'পোস্ট বা ব্লগ পেজের লিংক নয়, সরাসরি পাবলিক ইমেজ URL প্রদান করুন।',
      };
    }
  }

  return {
    isValid: true,
    normalizedUrl: parsed.toString(),
  };
}

export function getSavedBrandLogoUrl(): string {
  if (typeof window === 'undefined' || !window.localStorage) {
    return '';
  }
  try {
    const stored = window.localStorage.getItem(BRANDING_STORAGE_KEY) || '';
    if (!stored.trim()) return '';
    const check = validateBloggerDirectImageUrl(stored);
    return check.isValid && check.normalizedUrl ? check.normalizedUrl : '';
  } catch {
    return '';
  }
}

export function saveBrandLogoUrl(rawUrl: string): {
  success: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const check = validateBloggerDirectImageUrl(rawUrl);
  if (!check.isValid || !check.normalizedUrl) {
    return {
      success: false,
      error: check.error || 'অবৈধ লোগো URL।',
    };
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(BRANDING_STORAGE_KEY, check.normalizedUrl);
      window.dispatchEvent(new CustomEvent(BRANDING_UPDATED_EVENT, { detail: check.normalizedUrl }));
    } catch {
      return {
        success: false,
        error: 'ব্রাউজার স্টোরেজে লোগো সেটিংস সংরক্ষণ করা যায়নি।',
      };
    }
  }

  return {
    success: true,
    normalizedUrl: check.normalizedUrl,
  };
}

export function removeBrandLogoUrl(): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(BRANDING_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(BRANDING_UPDATED_EVENT, { detail: '' }));
    } catch {
      // Ignore storage removal errors
    }
  }
}

export function useBrandingLogo(): string {
  const [logoUrl, setLogoUrl] = useState<string>(() => getSavedBrandLogoUrl());

  useEffect(() => {
    const refresh = () => {
      setLogoUrl(getSavedBrandLogoUrl());
    };

    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.key === BRANDING_STORAGE_KEY) {
        refresh();
      }
    };

    window.addEventListener(BRANDING_UPDATED_EVENT, refresh);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(BRANDING_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return logoUrl;
}

export const HERO_MEDIA_UPDATED_EVENT = 'hb:hero-media-updated';

export function validateClientHeroBannerUrl(rawUrl: string): BrandingUrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { isValid: true, normalizedUrl: '' };
  }
  if (trimmed.length > 1000 || /\s/.test(trimmed) || /[<>"'`]/.test(trimmed)) {
    return {
      isValid: false,
      error: 'ব্যানার URL-এ ফাঁকা স্থান বা অবৈধ HTML চিহ্ন থাকতে পারবে না।',
    };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { isValid: false, error: 'অনুগ্রহ করে একটি বৈধ HTTPS ব্যানার ইমেজ URL লিখুন।' };
  }
  if (parsed.protocol !== 'https:') {
    return { isValid: false, error: 'ব্যানার ইমেজ লিংক অবশ্যই HTTPS (https://) হতে হবে।' };
  }
  if (parsed.username || parsed.password) {
    return { isValid: false, error: 'ব্যানার URL-এ ইউজারনেম বা পাসওয়ার্ড থাকতে পারবে না।' };
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local')) {
    return { isValid: false, error: 'লোকালহোস্ট লিংক ব্যানার হিসেবে ব্যবহার করা যাবে না।' };
  }
  const pathname = parsed.pathname || '/';
  if (pathname === '/' || pathname.length <= 1 || pathname.endsWith('/') || /\.(?:html?|php|aspx?|jsp|xml|json)$/i.test(pathname)) {
    return { isValid: false, error: 'সরাসরি ইমেজ ফাইলের পূর্ণাঙ্গ HTTPS URL দিন (.png, .jpg, .webp ইত্যাদি)।' };
  }
  return { isValid: true, normalizedUrl: parsed.toString() };
}

export function extractClientYouTubePreview(rawUrl: string): {
  isValid: boolean;
  videoId: string;
  embedUrl: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { isValid: true, videoId: '', embedUrl: '' };
  }
  if (/\s/.test(trimmed) || /[<>"'`]/.test(trimmed)) {
    return { isValid: false, videoId: '', embedUrl: '', error: 'YouTube URL-এ ফাঁকা স্থান বা HTML চিহ্ন থাকতে পারবে না।' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { isValid: false, videoId: '', embedUrl: '', error: 'বৈধ YouTube লিংক দিন (যেমন: https://www.youtube.com/watch?v=... বা https://youtu.be/...)।' };
  }
  if (parsed.protocol !== 'https:') {
    return { isValid: false, videoId: '', embedUrl: '', error: 'YouTube লিংক অবশ্যই HTTPS হতে হবে।' };
  }
  const host = parsed.hostname.toLowerCase();
  const allowedHosts = new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'youtu.be',
    'youtube-nocookie.com',
    'www.youtube-nocookie.com',
  ]);
  if (!allowedHosts.has(host)) {
    return { isValid: false, videoId: '', embedUrl: '', error: 'শুধুমাত্র YouTube (youtube.com / youtu.be) ভিডিও লিংক দিন।' };
  }

  const parts = parsed.pathname.split('/').filter(Boolean);
  let videoId = '';
  if (host === 'youtu.be') {
    videoId = parts[0] || '';
  } else if (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v') {
    videoId = parts[1] || '';
  } else {
    videoId = parsed.searchParams.get('v') || '';
  }

  if (/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
    return {
      isValid: true,
      videoId,
      embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0&modestbranding=1`,
    };
  }

  const listId = (parsed.searchParams.get('list') || '').trim();
  if (/^[A-Za-z0-9_-]{10,64}$/.test(listId)) {
    return {
      isValid: true,
      videoId: listId,
      embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(listId)}&rel=0&modestbranding=1`,
    };
  }

  if (parts[0] === 'channel' && /^UC[A-Za-z0-9_-]{20,30}$/.test(parts[1] || '')) {
    const uploadsListId = `UU${parts[1].slice(2)}`;
    return {
      isValid: true,
      videoId: uploadsListId,
      embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(uploadsListId)}&rel=0&modestbranding=1`,
    };
  }

  return {
    isValid: false,
    videoId: '',
    embedUrl: '',
    error: 'YouTube ভিডিও লিংক (watch?v= / youtu.be / shorts), প্লেলিস্ট (?list=) অথবা চ্যানেল আইডি (/channel/UC...) দিন।',
  };
}


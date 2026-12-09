/**
 * Client-Side SEO Manager, Dynamic Course Metadata & Schema.org Generator
 * Haidar Bhai 1 Digital Network Online Courses
 */

import { Course } from '../types/index.js';
import { getCourseDiscountState } from './courseDiscount.js';

export const OFFICIAL_BRAND_NAME = 'Haidar Bhai 1 Digital Network Online Courses';
export const SHORT_BRAND_NAME = 'Haidar Bhai 1 Digital Network';

export const OFFICIAL_SOCIAL_PROFILES: readonly string[] = [
  'https://www.facebook.com/HaidarBhai1DigitalNetworkOfficial/',
  'https://www.youtube.com/@HaidarBhai1H',
  'https://haidar-bhai-1-digital-network.blogspot.com/',
  'https://pin.it/4DvUmJvaS',
  'https://www.instagram.com/haiderstudiodesign/',
  'https://www.tiktok.com/@tshirtdesignstudio1',
];

export const GLOBAL_PRIMARY_KEYWORDS: readonly string[] = [
  'Haidar Bhai 1 Digital Network Online Courses',
  'Online Courses',
  'Online Learning Platform',
  'Learn New Skills Online',
  'Professional Online Training',
  'Global Online Education',
  'Skill Development Courses',
  'Practical Online Courses',
  'Learn Professional Skills',
  'Online Classes Worldwide',
];

export const HOMEPAGE_SEO = {
  title: `${OFFICIAL_BRAND_NAME} | Global Skill Training`,
  description:
    'Join Haidar Bhai 1 Digital Network Online Courses—a global online learning platform offering practical skill development courses and professional training worldwide.',
  keywords: [...GLOBAL_PRIMARY_KEYWORDS],
};

interface CourseSeoPreset {
  matchSlugs: string[];
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  imageAlt: string;
}

const CURATED_COURSE_SEO_PRESETS: CourseSeoPreset[] = [
  {
    matchSlugs: ['digital-marketing', 'digital-marketing-course'],
    seoTitle: `Digital Marketing Course Online | ${SHORT_BRAND_NAME}`,
    seoDescription:
      'Learn Digital Marketing online worldwide: Meta Ads, Google Search Ads, SEO, content strategy & analytics at Haidar Bhai 1 Digital Network Online Courses.',
    keywords: [
      'Digital Marketing Course',
      'Online Digital Marketing Training',
      'Learn Digital Marketing Online',
      'Facebook Ads Course',
      'Google Ads Training',
      'SEO Course Online',
      'Haidar Bhai 1 Digital Network Online Courses',
      'Practical Online Courses',
    ],
    imageAlt: `Digital Marketing Course cover - ${OFFICIAL_BRAND_NAME}`,
  },
  {
    matchSlugs: ['t-shirt-design', 't-shirt-design-course', 'tshirt-design'],
    seoTitle: `T-Shirt Design Course Online | ${SHORT_BRAND_NAME}`,
    seoDescription:
      'Master US-market T-Shirt Design & Print-on-Demand (POD) typography, vector graphics, color separation & mockups with Haidar Bhai 1 Digital Network Online Courses.',
    keywords: [
      'T-Shirt Design Course',
      'Print on Demand Course',
      'POD T-Shirt Design Training',
      'Custom Apparel Graphic Design',
      'Learn T-Shirt Design Online',
      'Haidar Bhai 1 Digital Network Online Courses',
      'Skill Development Courses',
    ],
    imageAlt: `T-Shirt Design Course cover - ${OFFICIAL_BRAND_NAME}`,
  },
  {
    matchSlugs: ['graphics-design', 'graphic-design', 'graphic-design-course', 'graphics-design-course'],
    seoTitle: `Graphic Design Course Online | ${SHORT_BRAND_NAME}`,
    seoDescription:
      'Learn Graphic Design online: Adobe Illustrator, Photoshop, logo branding, social media banners & print-ready layouts at Haidar Bhai 1 Digital Network Online Courses.',
    keywords: [
      'Graphic Design Course',
      'Graphics Design Course Online',
      'Learn Graphic Design Online',
      'Logo Design and Branding Course',
      'Adobe Illustrator and Photoshop Training',
      'Haidar Bhai 1 Digital Network Online Courses',
      'Professional Online Training',
    ],
    imageAlt: `Graphic Design Course cover - ${OFFICIAL_BRAND_NAME}`,
  },
  {
    matchSlugs: ['content-creator', 'content-creation', 'content-creation-course', 'content-creator-course'],
    seoTitle: `Content Creation Course Online | ${SHORT_BRAND_NAME}`,
    seoDescription:
      'Learn Content Creation online: scriptwriting, camera framing, audio, video editing & YouTube/Reels publishing at Haidar Bhai 1 Digital Network Online Courses.',
    keywords: [
      'Content Creation Course',
      'Content Creator Training Online',
      'Video Production and Editing Course',
      'YouTube and Short-Form Video Course',
      'Learn Content Creation Online',
      'Haidar Bhai 1 Digital Network Online Courses',
      'Online Classes Worldwide',
    ],
    imageAlt: `Content Creation Course cover - ${OFFICIAL_BRAND_NAME}`,
  },
  {
    matchSlugs: ['email-marketing', 'email-marketing-course'],
    seoTitle: `Email Marketing Course Online | ${SHORT_BRAND_NAME}`,
    seoDescription:
      'Master Email Marketing online: audience list building, automation sequences, copywriting & campaign analytics at Haidar Bhai 1 Digital Network Online Courses.',
    keywords: [
      'Email Marketing Course',
      'Learn Email Marketing Online',
      'Email Automation Training',
      'Newsletter Copywriting Course',
      'Haidar Bhai 1 Digital Network Online Courses',
      'Learn Professional Skills',
    ],
    imageAlt: `Email Marketing Course cover - ${OFFICIAL_BRAND_NAME}`,
  },
  {
    matchSlugs: ['web-development', 'web-development-course'],
    seoTitle: `Web Development Course Online | ${SHORT_BRAND_NAME}`,
    seoDescription:
      'Learn full-stack Web Development online: HTML5, CSS, JavaScript, TypeScript, React, REST APIs & cloud deployment at Haidar Bhai 1 Digital Network Online Courses.',
    keywords: [
      'Web Development Course',
      'Learn Web Development Online',
      'React and TypeScript Training',
      'Full Stack Web Development Course',
      'Haidar Bhai 1 Digital Network Online Courses',
      'Global Online Education',
    ],
    imageAlt: `Web Development Course cover - ${OFFICIAL_BRAND_NAME}`,
  },
  {
    matchSlugs: ['ai-automation', 'ai-automation-course'],
    seoTitle: `AI Automation Course Online | ${SHORT_BRAND_NAME}`,
    seoDescription:
      'Master AI Automation online: n8n, Make.com, Zapier, AI agents, REST webhooks & CRM workflow integration at Haidar Bhai 1 Digital Network Online Courses.',
    keywords: [
      'AI Automation Course',
      'n8n and Make Workflow Training',
      'Learn AI Automation Online',
      'Business Workflow Automation Course',
      'Haidar Bhai 1 Digital Network Online Courses',
      'Practical Online Courses',
    ],
    imageAlt: `AI Automation Course cover - ${OFFICIAL_BRAND_NAME}`,
  },
];

export function slugifyCourseTitleClient(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function cleanSingleLine(raw: string): string {
  return String(raw || '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateAtWordBoundary(text: string, maxLen: number): string {
  const clean = cleanSingleLine(text);
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, Math.max(0, maxLen - 1));
  const lastSpace = sliced.lastIndexOf(' ');
  const base = lastSpace > Math.floor(maxLen * 0.55) ? sliced.slice(0, lastSpace) : sliced;
  return `${base.replace(/[,:;.\-–|]+$/, '').trim()}…`;
}

export function normalizeKeywordsClient(raw: unknown): string[] {
  let items: string[] = [];
  if (Array.isArray(raw)) {
    items = raw.map((item) => (typeof item === 'string' ? cleanSingleLine(item) : ''));
  } else if (typeof raw === 'string') {
    items = raw
      .split(/[,\n]+/)
      .map((item) => cleanSingleLine(item));
  }

  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const item of items) {
    if (!item || item.length < 2) continue;
    const truncated = item.slice(0, 60);
    const key = truncated.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(truncated);
    }
    if (deduped.length >= 15) break;
  }
  return deduped;
}

export function resolveCourseSeoClient(input: {
  slug?: string;
  title: string;
  category?: string;
  shortDescription?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[] | string;
  seoImageAlt?: string;
}): {
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string[];
  seoImageAlt: string;
} {
  const cleanTitle = cleanSingleLine(input.title) || 'Online Course';
  const cleanCategory = cleanSingleLine(input.category || '');
  const cleanSlug = slugifyCourseTitleClient(input.slug || cleanTitle);
  const titleSlug = slugifyCourseTitleClient(cleanTitle);

  const preset =
    CURATED_COURSE_SEO_PRESETS.find(
      (p) => p.matchSlugs.includes(cleanSlug) || p.matchSlugs.includes(titleSlug)
    ) || null;

  const explicitTitle = typeof input.seoTitle === 'string' ? cleanSingleLine(input.seoTitle) : '';
  const explicitDesc = typeof input.seoDescription === 'string' ? cleanSingleLine(input.seoDescription) : '';
  const explicitAlt = typeof input.seoImageAlt === 'string' ? cleanSingleLine(input.seoImageAlt) : '';
  const explicitKeywords = normalizeKeywordsClient(input.seoKeywords);

  let seoTitle = explicitTitle;
  if (!seoTitle) {
    if (preset) {
      seoTitle = preset.seoTitle;
    } else {
      const hasCourseWord = /\bcourse\b/i.test(cleanTitle);
      const baseTitle = hasCourseWord ? `${cleanTitle} Online` : `${cleanTitle} Course Online`;
      const candidate = `${baseTitle} | ${SHORT_BRAND_NAME}`;
      seoTitle = candidate.length <= 75 ? candidate : truncateAtWordBoundary(`${baseTitle} | Haidar Bhai 1`, 75);
    }
  }

  let seoDescription = explicitDesc;
  if (!seoDescription) {
    if (preset) {
      seoDescription = preset.seoDescription;
    } else {
      const shortClean = cleanSingleLine(input.shortDescription || '');
      const hasAsciiWords = /[A-Za-z]{3,}/.test(shortClean);
      const categoryFragment = cleanCategory ? ` (${cleanCategory})` : '';
      const generated = hasAsciiWords
        ? `Learn ${cleanTitle}${categoryFragment} online. ${shortClean} Enroll at ${OFFICIAL_BRAND_NAME}.`
        : `Learn ${cleanTitle} online worldwide with practical lessons and project resources at ${OFFICIAL_BRAND_NAME}.`;
      seoDescription = truncateAtWordBoundary(generated, 160);
    }
  }

  let seoKeywords = explicitKeywords;
  if (seoKeywords.length === 0) {
    if (preset) {
      seoKeywords = [...preset.keywords];
    } else {
      const hasCourseWord = /\bcourse\b/i.test(cleanTitle);
      const coursePhrase = hasCourseWord ? cleanTitle : `${cleanTitle} Course`;
      seoKeywords = normalizeKeywordsClient([
        coursePhrase,
        `${cleanTitle} Online Course`,
        `Learn ${cleanTitle} Online`,
        cleanCategory,
        'Online Courses',
        'Skill Development Courses',
        'Practical Online Courses',
        OFFICIAL_BRAND_NAME,
      ]);
    }
  }

  const seoImageAlt =
    explicitAlt ||
    preset?.imageAlt ||
    `${cleanTitle} online training course cover - ${OFFICIAL_BRAND_NAME}`;

  return {
    seoTitle: seoTitle.slice(0, 120),
    seoDescription: seoDescription.slice(0, 300),
    seoKeywords,
    seoImageAlt: seoImageAlt.slice(0, 160),
  };
}

function getClientOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return 'https://haidarbhai1digitalnetwork.com';
}

function resolveClientSeoImageUrl(imageUrl?: string): string {
  const origin = getClientOrigin();
  const trimmed = (imageUrl || '').trim();
  if (trimmed.startsWith('https://')) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `${origin}${trimmed}`;
  }
  return `${origin}/courses/digital-marketing.jpg`;
}

export function buildClientHomepageSchemas(courses: Course[]): Array<Record<string, unknown>> {
  const origin = getClientOrigin();
  const schemas: Array<Record<string, unknown>> = [
    {
      '@context': 'https://schema.org',
      '@type': 'EducationalOrganization',
      name: OFFICIAL_BRAND_NAME,
      alternateName: SHORT_BRAND_NAME,
      url: origin,
      email: 'digitalmarketinhaidarbhai@gmail.com',
      areaServed: 'Worldwide',
      availableLanguage: ['English', 'Bengali'],
      sameAs: [...OFFICIAL_SOCIAL_PROFILES],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: OFFICIAL_BRAND_NAME,
      alternateName: SHORT_BRAND_NAME,
      url: origin,
      inLanguage: ['en', 'bn'],
      description: HOMEPAGE_SEO.description,
      publisher: {
        '@type': 'Organization',
        name: OFFICIAL_BRAND_NAME,
        url: origin,
      },
    },
  ];

  if (courses.length > 0) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `Online Courses - ${OFFICIAL_BRAND_NAME}`,
      itemListElement: courses.slice(0, 20).map((course, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: `${origin}/courses/${encodeURIComponent(course.slug)}`,
        name: course.title,
      })),
    });
  }

  return schemas;
}

export function buildClientCourseSchemas(course: Course): Array<Record<string, unknown>> {
  const origin = getClientOrigin();
  const seo = resolveCourseSeoClient(course);
  const canonicalPath = `/courses/${encodeURIComponent(course.slug)}`;
  const courseUrl = `${origin}${canonicalPath}`;
  const discountState = getCourseDiscountState(course);
  const activePrice =
    discountState.isActive && discountState.discountPrice !== null
      ? discountState.discountPrice
      : discountState.regularPrice;

  const courseSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title,
    description: seo.seoDescription,
    url: courseUrl,
    image: resolveClientSeoImageUrl(course.imageUrl),
    inLanguage: ['en', 'bn'],
    provider: {
      '@type': 'EducationalOrganization',
      name: OFFICIAL_BRAND_NAME,
      sameAs: origin,
    },
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'online',
      courseWorkload: 'Self-paced online video lessons and resources',
    },
  };

  if (Number.isFinite(activePrice) && activePrice > 0) {
    courseSchema.offers = {
      '@type': 'Offer',
      price: activePrice.toFixed(2),
      priceCurrency: 'BDT',
      availability: 'https://schema.org/InStock',
      url: courseUrl,
    };
  }

  const breadcrumbSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: 'Online Courses', item: `${origin}/` },
      { '@type': 'ListItem', position: 3, name: course.title, item: courseUrl },
    ],
  };

  return [courseSchema, breadcrumbSchema];
}

export function buildClientBreadcrumbSchema(
  items: Array<{ name: string; path: string }>
): Record<string, unknown> {
  const origin = getClientOrigin();
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${origin}${item.path}`,
    })),
  };
}

export interface ClientSeoPayload {
  title: string;
  description: string;
  keywords: string[];
  canonicalPath: string;
  robots: string;
  ogImage?: string;
  schemas?: Array<Record<string, unknown>>;
  googleSiteVerification?: string | null;
  bingSiteVerification?: string | null;
}

function upsertMetaByName(name: string, content: string | null | undefined) {
  if (typeof document === 'undefined') return;
  const existing = document.head.querySelector(`meta[name="${name}"]`);
  if (!content) {
    if (existing) existing.remove();
    return;
  }
  if (existing) {
    existing.setAttribute('content', content);
  } else {
    const meta = document.createElement('meta');
    meta.setAttribute('name', name);
    meta.setAttribute('content', content);
    document.head.appendChild(meta);
  }
}

function upsertMetaByProperty(property: string, content: string) {
  if (typeof document === 'undefined') return;
  const existing = document.head.querySelector(`meta[property="${property}"]`);
  if (existing) {
    existing.setAttribute('content', content);
  } else {
    const meta = document.createElement('meta');
    meta.setAttribute('property', property);
    meta.setAttribute('content', content);
    document.head.appendChild(meta);
  }
}

function upsertCanonicalLink(href: string) {
  if (typeof document === 'undefined') return;
  const existing = document.head.querySelector('link[rel="canonical"]');
  if (existing) {
    existing.setAttribute('href', href);
  } else {
    const link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    link.setAttribute('href', href);
    document.head.appendChild(link);
  }
}

export function applyDocumentSeoMetadata(payload: ClientSeoPayload): void {
  if (typeof document === 'undefined') return;

  const origin = getClientOrigin();
  const canonicalUrl = `${origin}${payload.canonicalPath.startsWith('/') ? payload.canonicalPath : `/${payload.canonicalPath}`}`;
  const ogImage = resolveClientSeoImageUrl(payload.ogImage);

  document.title = payload.title;
  upsertMetaByName('description', payload.description);
  upsertMetaByName('keywords', payload.keywords.join(', '));
  upsertMetaByName('robots', payload.robots);
  upsertCanonicalLink(canonicalUrl);

  upsertMetaByProperty('og:type', 'website');
  upsertMetaByProperty('og:site_name', OFFICIAL_BRAND_NAME);
  upsertMetaByProperty('og:locale', 'en_US');
  upsertMetaByProperty('og:locale:alternate', 'bn_BD');
  upsertMetaByProperty('og:title', payload.title);
  upsertMetaByProperty('og:description', payload.description);
  upsertMetaByProperty('og:url', canonicalUrl);
  upsertMetaByProperty('og:image', ogImage);

  upsertMetaByName('twitter:card', 'summary_large_image');
  upsertMetaByName('twitter:title', payload.title);
  upsertMetaByName('twitter:description', payload.description);
  upsertMetaByName('twitter:image', ogImage);

  if (payload.googleSiteVerification !== undefined) {
    upsertMetaByName('google-site-verification', payload.googleSiteVerification);
  }
  if (payload.bingSiteVerification !== undefined) {
    upsertMetaByName('msvalidate.01', payload.bingSiteVerification);
  }

  // Replace managed JSON-LD scripts cleanly
  document.head
    .querySelectorAll('script[type="application/ld+json"][data-seo-managed="true"]')
    .forEach((node) => node.remove());

  for (const schema of payload.schemas || []) {
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.setAttribute('data-seo-managed', 'true');
    script.textContent = JSON.stringify(schema);
    document.head.appendChild(script);
  }
}

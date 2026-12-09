/**
 * Authoritative Global & Dynamic Course SEO Engine
 * Haidar Bhai 1 Digital Network Online Courses
 *
 * Handles:
 * - Official brand identity & global primary keyword normalization
 * - Automatic SEO generation for existing and future courses
 * - XML Sitemap & robots.txt generation
 * - Accurate Schema.org JSON-LD (Organization/EducationalOrganization, WebSite, Course, BreadcrumbList)
 * - Safe HTML head injection & HTTP status resolution for SSR/static serving
 */

import { Request } from 'express';
import { config } from './config.js';
import { Course } from './types.js';
import { escapeHtml, resolveAuthoritativeCoursePrice, slugifyCourseTitle } from './validation.js';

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

export function findCuratedCoursePreset(slugOrTitle: string): CourseSeoPreset | null {
  const normalizedSlug = slugifyCourseTitle(slugOrTitle);
  if (!normalizedSlug) return null;
  for (const preset of CURATED_COURSE_SEO_PRESETS) {
    if (preset.matchSlugs.includes(normalizedSlug)) {
      return preset;
    }
  }
  return null;
}

export interface CourseSeoInput {
  id?: string;
  slug?: string;
  title: string;
  category?: string;
  shortDescription?: string;
  fullDescription?: string;
  features?: string[];
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[] | string;
  seoImageAlt?: string;
}

export interface ResolvedCourseSeo {
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string[];
  seoImageAlt: string;
}

export function normalizeKeywordsList(raw: unknown): string[] {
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

/**
 * Resolves complete SEO metadata for ANY course (existing or newly created in the future).
 * Explicit admin-provided fields take precedence; omitted fields are auto-generated cleanly.
 */
export function resolveCourseSeoFields(input: CourseSeoInput): ResolvedCourseSeo {
  const cleanTitle = cleanSingleLine(input.title) || 'Online Course';
  const cleanCategory = cleanSingleLine(input.category || '');
  const cleanSlug = slugifyCourseTitle(input.slug || cleanTitle);
  const preset = findCuratedCoursePreset(cleanSlug) || findCuratedCoursePreset(cleanTitle);

  const explicitTitle = typeof input.seoTitle === 'string' ? cleanSingleLine(input.seoTitle) : '';
  const explicitDesc = typeof input.seoDescription === 'string' ? cleanSingleLine(input.seoDescription) : '';
  const explicitAlt = typeof input.seoImageAlt === 'string' ? cleanSingleLine(input.seoImageAlt) : '';
  const explicitKeywords = normalizeKeywordsList(input.seoKeywords);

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
      seoKeywords = normalizeKeywordsList([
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

export function resolvePublicOrigin(req?: Request): string {
  if (config.isAppBaseUrlConfigured && config.appBaseUrl) {
    return config.appBaseUrl.replace(/\/+$/, '');
  }

  if (req) {
    const rawProto =
      (typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
        : '') ||
      (req.protocol || 'https').toLowerCase();
    const proto = rawProto === 'http' || rawProto === 'https' ? rawProto : 'https';

    const rawHost =
      (typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : '') ||
      (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');

    if (rawHost && /^[A-Za-z0-9.-]+(?::\d{1,5})?$/.test(rawHost)) {
      return `${proto}://${rawHost}`;
    }
  }

  return 'https://haidarbhai1digitalnetwork.com';
}

export function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function serializeJsonLdSafe(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function resolveSeoImageUrl(imageUrl: string | undefined, origin: string): string {
  const trimmed = (imageUrl || '').trim();
  if (trimmed.startsWith('https://')) {
    return trimmed;
  }
  if (trimmed.startsWith('/') && /^\/[A-Za-z0-9/_\-.]+$/.test(trimmed)) {
    return `${origin}${trimmed}`;
  }
  // Never emit data: URIs into og:image or Schema.org image; fall back to a crisp public course cover
  return `${origin}/courses/digital-marketing.jpg`;
}

export function generateSitemapXml(origin: string, publicCourses: Course[]): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const nowDate = new Date().toISOString().split('T')[0];

  const staticEntries = [
    { path: '/', changefreq: 'daily', priority: '1.0', lastmod: nowDate },
    { path: '/services', changefreq: 'weekly', priority: '0.8', lastmod: nowDate },
    { path: '/about', changefreq: 'monthly', priority: '0.7', lastmod: nowDate },
    { path: '/contact', changefreq: 'monthly', priority: '0.7', lastmod: nowDate },
    { path: '/privacy-policy', changefreq: 'yearly', priority: '0.4', lastmod: nowDate },
    { path: '/terms', changefreq: 'yearly', priority: '0.4', lastmod: nowDate },
    { path: '/refund-policy', changefreq: 'yearly', priority: '0.4', lastmod: nowDate },
  ];

  const courseEntries = publicCourses
    .filter((c) => c.isPublished && !c.isArchived && c.slug)
    .map((c) => {
      const updatedMs = Date.parse(c.updatedAt || '');
      const lastmod = Number.isFinite(updatedMs)
        ? new Date(updatedMs).toISOString().split('T')[0]
        : nowDate;
      return {
        path: `/courses/${encodeURIComponent(c.slug)}`,
        changefreq: 'weekly',
        priority: '0.9',
        lastmod,
      };
    });

  const allEntries = [...staticEntries, ...courseEntries];
  const urlNodes = allEntries
    .map(
      (entry) => `  <url>
    <loc>${escapeXml(`${cleanOrigin}${entry.path}`)}</loc>
    <lastmod>${escapeXml(entry.lastmod)}</lastmod>
    <changefreq>${escapeXml(entry.changefreq)}</changefreq>
    <priority>${escapeXml(entry.priority)}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlNodes}
</urlset>
`;
}

export function generateRobotsTxt(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `User-agent: *
Allow: /
Allow: /courses/
Allow: /services
Allow: /about
Allow: /contact
Allow: /privacy-policy
Allow: /terms
Allow: /refund-policy

Disallow: /admin
Disallow: /admin/
Disallow: /student
Disallow: /student/
Disallow: /checkout
Disallow: /payment/
Disallow: /api/

Sitemap: ${cleanOrigin}/sitemap.xml
`;
}

export function buildEducationalOrgSchema(origin: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: OFFICIAL_BRAND_NAME,
    alternateName: SHORT_BRAND_NAME,
    url: origin,
    email: 'digitalmarketinhaidarbhai@gmail.com',
    areaServed: 'Worldwide',
    availableLanguage: ['English', 'Bengali'],
    sameAs: [...OFFICIAL_SOCIAL_PROFILES],
  };
}

export function buildWebSiteSchema(origin: string): Record<string, unknown> {
  return {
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
  };
}

export function buildCourseSchema(
  course: Course,
  origin: string,
  nowMs: number = Date.now()
): Record<string, unknown> {
  const resolvedSeo = resolveCourseSeoFields(course);
  const courseUrl = `${origin}/courses/${encodeURIComponent(course.slug)}`;
  const activePrice = resolveAuthoritativeCoursePrice(course, nowMs);
  const imageUrl = resolveSeoImageUrl(course.imageUrl, origin);

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title,
    description: resolvedSeo.seoDescription,
    url: courseUrl,
    image: imageUrl,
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
    schema.offers = {
      '@type': 'Offer',
      price: activePrice.toFixed(2),
      priceCurrency: 'BDT',
      availability: 'https://schema.org/InStock',
      url: courseUrl,
    };
  }

  return schema;
}

export function buildBreadcrumbSchema(
  items: Array<{ name: string; path: string }>,
  origin: string
): Record<string, unknown> {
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

export interface ServerResolvedSeoHead {
  statusCode: number;
  title: string;
  description: string;
  keywords: string[];
  canonicalUrl: string;
  robots: string;
  ogType: 'website' | 'article';
  ogImage: string;
  schemas: Array<Record<string, unknown>>;
}

const KNOWN_PUBLIC_STATIC_ROUTES: Record<
  string,
  {
    canonicalPath: string;
    title: string;
    description: string;
    keywords: string[];
    breadcrumbName?: string;
  }
> = {
  '/': {
    canonicalPath: '/',
    title: HOMEPAGE_SEO.title,
    description: HOMEPAGE_SEO.description,
    keywords: [...HOMEPAGE_SEO.keywords],
  },
  '/courses': {
    canonicalPath: '/',
    title: HOMEPAGE_SEO.title,
    description: HOMEPAGE_SEO.description,
    keywords: [...HOMEPAGE_SEO.keywords],
  },
  '/services': {
    canonicalPath: '/services',
    title: `Digital Services & Training Packages | ${OFFICIAL_BRAND_NAME}`,
    description:
      'Explore digital network solutions, cloud hosting, digital marketing services, and online training packages from Haidar Bhai 1 Digital Network Online Courses.',
    keywords: ['Digital Services', 'Online Training Packages', ...GLOBAL_PRIMARY_KEYWORDS.slice(0, 5)],
    breadcrumbName: 'Services',
  },
  '/about': {
    canonicalPath: '/about',
    title: `About Us | ${OFFICIAL_BRAND_NAME}`,
    description:
      'Learn about Haidar Bhai 1 Digital Network Online Courses—our mission to empower students worldwide with practical online courses and digital skills.',
    keywords: ['About Haidar Bhai 1 Digital Network', 'Global Online Education', ...GLOBAL_PRIMARY_KEYWORDS.slice(0, 5)],
    breadcrumbName: 'About Us',
  },
  '/contact': {
    canonicalPath: '/contact',
    title: `Contact & Student Support | ${OFFICIAL_BRAND_NAME}`,
    description:
      'Contact Haidar Bhai 1 Digital Network Online Courses for course enrollment help, student support, or international training inquiries.',
    keywords: ['Contact Haidar Bhai 1 Digital Network', 'Student Support', 'Online Courses Help'],
    breadcrumbName: 'Contact',
  },
  '/privacy-policy': {
    canonicalPath: '/privacy-policy',
    title: `Privacy Policy | ${OFFICIAL_BRAND_NAME}`,
    description:
      'Read the Privacy Policy of Haidar Bhai 1 Digital Network Online Courses detailing data protection, privacy standards, and secure payment handling.',
    keywords: ['Privacy Policy', OFFICIAL_BRAND_NAME],
    breadcrumbName: 'Privacy Policy',
  },
  '/privacy': {
    canonicalPath: '/privacy-policy',
    title: `Privacy Policy | ${OFFICIAL_BRAND_NAME}`,
    description:
      'Read the Privacy Policy of Haidar Bhai 1 Digital Network Online Courses detailing data protection, privacy standards, and secure payment handling.',
    keywords: ['Privacy Policy', OFFICIAL_BRAND_NAME],
    breadcrumbName: 'Privacy Policy',
  },
  '/terms': {
    canonicalPath: '/terms',
    title: `Terms and Conditions | ${OFFICIAL_BRAND_NAME}`,
    description:
      'Review the Terms and Conditions for enrolling in courses and using digital services at Haidar Bhai 1 Digital Network Online Courses.',
    keywords: ['Terms and Conditions', OFFICIAL_BRAND_NAME],
    breadcrumbName: 'Terms and Conditions',
  },
  '/refund-policy': {
    canonicalPath: '/refund-policy',
    title: `Refund Policy | ${OFFICIAL_BRAND_NAME}`,
    description:
      'Understand the transparent refund and cancellation policy for courses and services at Haidar Bhai 1 Digital Network Online Courses.',
    keywords: ['Refund Policy', OFFICIAL_BRAND_NAME],
    breadcrumbName: 'Refund Policy',
  },
  '/refund': {
    canonicalPath: '/refund-policy',
    title: `Refund Policy | ${OFFICIAL_BRAND_NAME}`,
    description:
      'Understand the transparent refund and cancellation policy for courses and services at Haidar Bhai 1 Digital Network Online Courses.',
    keywords: ['Refund Policy', OFFICIAL_BRAND_NAME],
    breadcrumbName: 'Refund Policy',
  },
};

function isPrivateOrTransactionalSpaRoute(pathname: string): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
  if (normalized === '/checkout') return true;
  if (normalized === '/payment/processing' || normalized === '/payment/success' || normalized === '/payment/failed' || normalized === '/payment/cancelled' || normalized === '/payment/status') {
    return true;
  }
  if (/^\/payment\/status\/[^/]+$/.test(normalized)) return true;
  if (normalized === '/admin' || normalized === '/admin/login' || normalized === '/admin/payments' || normalized === '/admin/config' || normalized === '/admin/branding' || normalized === '/admin/support-box' || normalized === '/admin/courses' || normalized === '/admin/courses/new' || normalized === '/admin/purchases') {
    return true;
  }
  if (/^\/admin\/payments\/[^/]+$/.test(normalized)) return true;
  if (/^\/admin\/courses\/[^/]+\/(edit|lessons|resources)$/.test(normalized)) return true;
  if (/^\/admin\/purchases\/[^/]+$/.test(normalized)) return true;
  if (normalized === '/student' || normalized === '/student/login' || normalized === '/student/setup-account' || normalized === '/student/demo' || normalized === '/student/courses') {
    return true;
  }
  if (/^\/student\/courses\/[^/]+$/.test(normalized)) return true;
  return false;
}

export async function resolveServerRouteSeo(
  pathname: string,
  origin: string,
  lookupPublicCourse: (idOrSlug: string) => Promise<Course | null>,
  listPublicCourses: () => Promise<Course[]>
): Promise<ServerResolvedSeoHead> {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
  const defaultImage = `${origin}/courses/digital-marketing.jpg`;

  const staticMatch = KNOWN_PUBLIC_STATIC_ROUTES[normalized];
  if (staticMatch) {
    const schemas: Array<Record<string, unknown>> = [
      buildEducationalOrgSchema(origin),
      buildWebSiteSchema(origin),
    ];

    if (staticMatch.canonicalPath === '/') {
      try {
        const publicCourses = await listPublicCourses();
        if (publicCourses.length > 0) {
          schemas.push({
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: `Featured Online Courses - ${OFFICIAL_BRAND_NAME}`,
            itemListElement: publicCourses.slice(0, 20).map((course, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              url: `${origin}/courses/${encodeURIComponent(course.slug)}`,
              name: course.title,
            })),
          });
        }
      } catch {
        // Skip dynamic ItemList if DB is temporarily unavailable
      }
    } else if (staticMatch.breadcrumbName) {
      schemas.push(
        buildBreadcrumbSchema(
          [
            { name: 'Home', path: '/' },
            { name: staticMatch.breadcrumbName, path: staticMatch.canonicalPath },
          ],
          origin
        )
      );
    }

    return {
      statusCode: 200,
      title: staticMatch.title,
      description: staticMatch.description,
      keywords: staticMatch.keywords,
      canonicalUrl: `${origin}${staticMatch.canonicalPath}`,
      robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      ogType: 'website',
      ogImage: defaultImage,
      schemas,
    };
  }

  const courseMatch = /^\/courses\/([^/]+)$/.exec(normalized);
  if (courseMatch) {
    let decodedIdOrSlug = '';
    try {
      decodedIdOrSlug = decodeURIComponent(courseMatch[1]);
    } catch {
      decodedIdOrSlug = courseMatch[1];
    }

    let course: Course | null = null;
    try {
      course = await lookupPublicCourse(decodedIdOrSlug);
    } catch {
      course = null;
    }

    if (course) {
      const seo = resolveCourseSeoFields(course);
      const canonicalPath = `/courses/${encodeURIComponent(course.slug)}`;
      return {
        statusCode: 200,
        title: seo.seoTitle,
        description: seo.seoDescription,
        keywords: seo.seoKeywords,
        canonicalUrl: `${origin}${canonicalPath}`,
        robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
        ogType: 'website',
        ogImage: resolveSeoImageUrl(course.imageUrl, origin),
        schemas: [
          buildCourseSchema(course, origin),
          buildBreadcrumbSchema(
            [
              { name: 'Home', path: '/' },
              { name: 'Online Courses', path: '/' },
              { name: course.title, path: canonicalPath },
            ],
            origin
          ),
        ],
      };
    }

    return {
      statusCode: 404,
      title: `Course Not Found (404) | ${OFFICIAL_BRAND_NAME}`,
      description: `The requested online course could not be found on ${OFFICIAL_BRAND_NAME}.`,
      keywords: [...GLOBAL_PRIMARY_KEYWORDS.slice(0, 3)],
      canonicalUrl: `${origin}${normalized}`,
      robots: 'noindex, nofollow',
      ogType: 'website',
      ogImage: defaultImage,
      schemas: [],
    };
  }

  if (isPrivateOrTransactionalSpaRoute(normalized)) {
    return {
      statusCode: 200,
      title: `${SHORT_BRAND_NAME} Portal`,
      description: `Secure account and payment portal for ${OFFICIAL_BRAND_NAME}.`,
      keywords: [SHORT_BRAND_NAME],
      canonicalUrl: `${origin}${normalized}`,
      robots: 'noindex, nofollow',
      ogType: 'website',
      ogImage: defaultImage,
      schemas: [],
    };
  }

  return {
    statusCode: 404,
    title: `404 Page Not Found | ${OFFICIAL_BRAND_NAME}`,
    description: `The page you are looking for could not be found on ${OFFICIAL_BRAND_NAME}.`,
    keywords: [...GLOBAL_PRIMARY_KEYWORDS.slice(0, 3)],
    canonicalUrl: `${origin}${normalized}`,
    robots: 'noindex, nofollow',
    ogType: 'website',
    ogImage: defaultImage,
    schemas: [],
  };
}

export function injectServerSeoIntoHtml(htmlTemplate: string, seo: ServerResolvedSeoHead): string {
  const safeTitle = escapeHtml(seo.title);
  const safeDesc = escapeHtml(seo.description);
  const safeKeywords = escapeHtml(seo.keywords.join(', '));
  const safeCanonical = escapeHtml(seo.canonicalUrl);
  const safeRobots = escapeHtml(seo.robots);
  const safeOgImage = escapeHtml(seo.ogImage);
  const safeBrand = escapeHtml(OFFICIAL_BRAND_NAME);

  const verificationTags: string[] = [];
  if (config.seo.googleSiteVerification) {
    verificationTags.push(
      `<meta name="google-site-verification" content="${escapeHtml(config.seo.googleSiteVerification)}" />`
    );
  }
  if (config.seo.bingSiteVerification) {
    verificationTags.push(
      `<meta name="msvalidate.01" content="${escapeHtml(config.seo.bingSiteVerification)}" />`
    );
  }

  const schemaScripts = seo.schemas
    .map(
      (schema) =>
        `<script type="application/ld+json" data-seo-managed="true">${serializeJsonLdSafe(schema)}</script>`
    )
    .join('\n    ');

  const headBlock = `<title>${safeTitle}</title>
    <meta name="description" content="${safeDesc}" />
    <meta name="keywords" content="${safeKeywords}" />
    <meta name="robots" content="${safeRobots}" />
    <link rel="canonical" href="${safeCanonical}" />
    <meta property="og:type" content="${escapeHtml(seo.ogType)}" />
    <meta property="og:site_name" content="${safeBrand}" />
    <meta property="og:locale" content="en_US" />
    <meta property="og:locale:alternate" content="bn_BD" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDesc}" />
    <meta property="og:url" content="${safeCanonical}" />
    <meta property="og:image" content="${safeOgImage}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta name="twitter:image" content="${safeOgImage}" />${
      verificationTags.length > 0 ? `\n    ${verificationTags.join('\n    ')}` : ''
    }${schemaScripts ? `\n    ${schemaScripts}` : ''}`;

  const markerRegex = /<!-- SEO_HEAD_START -->[\s\S]*?<!-- SEO_HEAD_END -->/;
  if (markerRegex.test(htmlTemplate)) {
    return htmlTemplate.replace(
      markerRegex,
      `<!-- SEO_HEAD_START -->\n    ${headBlock}\n    <!-- SEO_HEAD_END -->`
    );
  }

  return htmlTemplate.replace(/<title>[\s\S]*?<\/title>/i, headBlock);
}

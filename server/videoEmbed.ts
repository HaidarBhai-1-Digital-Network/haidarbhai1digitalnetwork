/**
 * Provider-Specific Video Embed Sanitizer & Abstraction
 * Haidar Bhai 1 Digital Network
 *
 * Security Rules:
 * - Strictly converts stored external video URLs into safe, provider-specific embed URLs.
 * - Rejects raw iframe HTML strings, javascript:/data:/file:/http: schemes, and localhost/private hosts.
 * - Structured cleanly to support future signed/tokenized playback providers (e.g., Cloudflare Stream / Mux signed URLs).
 */

import { LessonVideoProvider, StudentSafeEmbedInfo } from './types.js';
import { validateLessonVideoUrl } from './validation.js';

export interface SafeEmbedResult {
  ok: boolean;
  info?: StudentSafeEmbedInfo;
  error?: string;
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const VIMEO_HOSTS = new Set([
  'vimeo.com',
  'www.vimeo.com',
  'player.vimeo.com',
]);

function extractYouTubeVideoId(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  let candidate = '';
  const pathParts = parsed.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') {
    candidate = pathParts[0] || '';
  } else if (pathParts[0] === 'embed' || pathParts[0] === 'shorts' || pathParts[0] === 'live' || pathParts[0] === 'v') {
    candidate = pathParts[1] || '';
  } else {
    candidate = parsed.searchParams.get('v') || '';
  }

  if (!/^[A-Za-z0-9_-]{6,20}$/.test(candidate)) {
    return null;
  }
  return candidate;
}

function extractVimeoVideoId(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase();
  if (!VIMEO_HOSTS.has(host)) {
    return null;
  }

  const pathParts = parsed.pathname.split('/').filter(Boolean);
  let candidate = '';
  if (host === 'player.vimeo.com' && pathParts[0] === 'video') {
    candidate = pathParts[1] || '';
  } else {
    // Handles vimeo.com/<id> or vimeo.com/channels/<name>/<id>
    for (let i = pathParts.length - 1; i >= 0; i--) {
      if (/^\d{4,15}$/.test(pathParts[i])) {
        candidate = pathParts[i];
        break;
      }
    }
  }

  return /^\d{4,15}$/.test(candidate) ? candidate : null;
}

function buildCloudflareEmbedUrl(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase();
  if (
    !host.endsWith('.videodelivery.net') &&
    host !== 'videodelivery.net' &&
    !host.endsWith('.cloudflarestream.com') &&
    host !== 'cloudflarestream.com'
  ) {
    return null;
  }

  const pathParts = parsed.pathname.split('/').filter(Boolean);
  if (pathParts.length === 0) return null;
  const videoToken = pathParts[0];
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(videoToken)) {
    return null;
  }

  if (host.startsWith('iframe.')) {
    return `https://${host}/${videoToken}`;
  }
  return `https://${host}/${videoToken}/iframe`;
}

function buildMuxEmbedUrl(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase();
  if (host !== 'stream.mux.com' && host !== 'player.mux.com' && !host.endsWith('.mux.com')) {
    return null;
  }

  const pathParts = parsed.pathname.split('/').filter(Boolean);
  if (pathParts.length === 0) return null;

  const rawId = pathParts[0].replace(/\.(m3u8|mp4)$/i, '');
  if (!/^[A-Za-z0-9_-]{6,128}$/.test(rawId)) {
    return null;
  }

  return `https://player.mux.com/${rawId}`;
}

function extractGoogleDriveFileId(parsed: URL): string | null {
  const host = parsed.hostname.trim().toLowerCase();
  if (host !== 'drive.google.com' && !host.endsWith('.drive.google.com')) {
    return null;
  }

  const path = parsed.pathname;
  // Matches /file/d/<ID>/view, /file/d/<ID>/preview, /u/0/file/d/<ID>/view
  const fileMatch = path.match(/\/file\/d\/([A-Za-z0-9_-]{10,120})(?:\/|$)/);
  if (fileMatch && fileMatch[1]) {
    return fileMatch[1];
  }

  // Matches /open?id=<ID> or /uc?id=<ID>
  if (path === '/open' || path.startsWith('/open/') || path === '/uc' || path.startsWith('/uc/')) {
    const idParam = (parsed.searchParams.get('id') || '').trim();
    if (/^[A-Za-z0-9_-]{10,120}$/.test(idParam)) {
      return idParam;
    }
  }

  return null;
}

export function buildSafeEmbedInfo(
  provider: LessonVideoProvider,
  rawVideoUrl: string
): SafeEmbedResult {
  if (typeof rawVideoUrl !== 'string') {
    return { ok: false, error: 'অকার্যকর ভিডিও লিংক।' };
  }

  const trimmed = rawVideoUrl.trim();
  if (!trimmed || /[<>"'`]/.test(trimmed) || /<iframe|srcdoc|javascript:|data:/i.test(trimmed)) {
    return { ok: false, error: 'অসুরক্ষিত HTML বা স্ক্রিপ্ট ভিডিও লিংক হিসেবে গ্রহণযোগ্য নয়।' };
  }

  const urlCheck = validateLessonVideoUrl(trimmed, provider);
  if (!urlCheck.isValid) {
    return { ok: false, error: urlCheck.error || 'অকার্যকর ভিডিও URL।' };
  }

  let parsed: URL;
  try {
    parsed = new URL(urlCheck.value);
  } catch {
    return { ok: false, error: 'অকার্যকর ভিডিও URL।' };
  }

  if (provider === 'youtube') {
    const id = extractYouTubeVideoId(parsed);
    if (!id) {
      return { ok: false, error: 'বৈধ YouTube ভিডিও URL বা ID পাওয়া যায়নি।' };
    }
    return {
      ok: true,
      info: {
        provider: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=0&modestbranding=1`,
        kind: 'iframe',
        supportsEmbed: true,
      },
    };
  }

  if (provider === 'google_drive') {
    const fileId = extractGoogleDriveFileId(parsed);
    const safeExternalUrl = parsed.toString();
    if (fileId) {
      return {
        ok: true,
        info: {
          provider: 'google_drive',
          embedUrl: `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`,
          kind: 'iframe',
          externalUrl: safeExternalUrl,
          supportsEmbed: true,
        },
      };
    }

    // Folder links, docs.google.com links, or Drive URLs without direct file preview support
    return {
      ok: true,
      info: {
        provider: 'google_drive',
        embedUrl: '',
        kind: 'external_link',
        externalUrl: safeExternalUrl,
        supportsEmbed: false,
      },
    };
  }

  if (provider === 'vimeo') {
    const id = extractVimeoVideoId(parsed);
    if (!id) {
      return { ok: false, error: 'বৈধ Vimeo ভিডিও URL বা ID পাওয়া যায়নি।' };
    }
    return {
      ok: true,
      info: {
        provider: 'vimeo',
        embedUrl: `https://player.vimeo.com/video/${encodeURIComponent(id)}?dnt=1`,
        kind: 'iframe',
      },
    };
  }

  if (provider === 'cloudflare') {
    const embedUrl = buildCloudflareEmbedUrl(parsed);
    if (!embedUrl) {
      return { ok: false, error: 'বৈধ Cloudflare Stream ভিডিও URL পাওয়া যায়নি।' };
    }
    return {
      ok: true,
      info: {
        provider: 'cloudflare',
        embedUrl,
        kind: 'iframe',
      },
    };
  }

  if (provider === 'mux') {
    const embedUrl = buildMuxEmbedUrl(parsed);
    if (!embedUrl) {
      return { ok: false, error: 'বৈধ Mux ভিডিও URL পাওয়া যায়নি।' };
    }
    return {
      ok: true,
      info: {
        provider: 'mux',
        embedUrl,
        kind: 'iframe',
      },
    };
  }

  // 'other': external HTTPS video file or HTTPS player link
  const lowerPath = parsed.pathname.toLowerCase();
  const isDirectVideo =
    lowerPath.endsWith('.mp4') || lowerPath.endsWith('.webm') || lowerPath.endsWith('.ogg');

  return {
    ok: true,
    info: {
      provider: 'other',
      embedUrl: parsed.toString(),
      kind: isDirectVideo ? 'video' : 'iframe',
    },
  };
}

export function parseHeroYouTubeUrl(rawUrl: unknown): {
  ok: boolean;
  youtubeUrl: string;
  youtubeEmbedUrl: string;
  youtubeVideoId: string;
  error?: string;
} {
  if (rawUrl === undefined || rawUrl === null) {
    return { ok: true, youtubeUrl: '', youtubeEmbedUrl: '', youtubeVideoId: '' };
  }

  if (typeof rawUrl !== 'string') {
    return {
      ok: false,
      youtubeUrl: '',
      youtubeEmbedUrl: '',
      youtubeVideoId: '',
      error: 'YouTube ভিডিও লিংক অবশ্যই টেক্সট URL হতে হবে।',
    };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: true, youtubeUrl: '', youtubeEmbedUrl: '', youtubeVideoId: '' };
  }

  if (/[<>"'`]/.test(trimmed) || /<iframe|srcdoc|javascript:|data:/i.test(trimmed)) {
    return {
      ok: false,
      youtubeUrl: '',
      youtubeEmbedUrl: '',
      youtubeVideoId: '',
      error: 'অসুরক্ষিত HTML বা স্ক্রিপ্ট YouTube লিংক হিসেবে গ্রহণযোগ্য নয়।',
    };
  }

  const urlCheck = validateLessonVideoUrl(trimmed);
  if (!urlCheck.isValid) {
    return {
      ok: false,
      youtubeUrl: '',
      youtubeEmbedUrl: '',
      youtubeVideoId: '',
      error:
        urlCheck.error ||
        'বৈধ YouTube ভিডিও, প্লেলিস্ট বা চ্যানেল লিংক দিন (যেমন: https://www.youtube.com/watch?v=... বা https://youtu.be/...)।',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(urlCheck.value);
  } catch {
    return {
      ok: false,
      youtubeUrl: '',
      youtubeEmbedUrl: '',
      youtubeVideoId: '',
      error: 'অকার্যকর YouTube ভিডিও URL।',
    };
  }

  if (!YOUTUBE_HOSTS.has(parsed.hostname.toLowerCase())) {
    return {
      ok: false,
      youtubeUrl: '',
      youtubeEmbedUrl: '',
      youtubeVideoId: '',
      error: 'শুধুমাত্র YouTube (youtube.com / youtu.be) ভিডিও, প্লেলিস্ট বা চ্যানেল লিংক দিন।',
    };
  }

  // 1. Standard video ID (watch?v=, youtu.be/, shorts/, live/, embed/)
  const videoId = extractYouTubeVideoId(parsed);
  if (videoId) {
    const embedRes = buildSafeEmbedInfo('youtube', trimmed);
    if (embedRes.ok && embedRes.info?.embedUrl) {
      return {
        ok: true,
        youtubeUrl: parsed.toString(),
        youtubeEmbedUrl: embedRes.info.embedUrl,
        youtubeVideoId: videoId,
      };
    }
  }

  // 2. Playlist URL (?list=PL... / ?list=UU...)
  const listId = (parsed.searchParams.get('list') || '').trim();
  if (/^[A-Za-z0-9_-]{10,64}$/.test(listId)) {
    return {
      ok: true,
      youtubeUrl: parsed.toString(),
      youtubeEmbedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(listId)}&rel=0&modestbranding=1`,
      youtubeVideoId: listId,
    };
  }

  // 3. YouTube Channel ID URL (youtube.com/channel/UC...) -> maps directly to channel uploads playlist (UU...)
  const pathParts = parsed.pathname.split('/').filter(Boolean);
  if (pathParts[0] === 'channel' && /^UC[A-Za-z0-9_-]{20,30}$/.test(pathParts[1] || '')) {
    const uploadsListId = `UU${pathParts[1].slice(2)}`;
    return {
      ok: true,
      youtubeUrl: parsed.toString(),
      youtubeEmbedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(uploadsListId)}&rel=0&modestbranding=1`,
      youtubeVideoId: uploadsListId,
    };
  }

  return {
    ok: false,
    youtubeUrl: '',
    youtubeEmbedUrl: '',
    youtubeVideoId: '',
    error:
      'অনুগ্রহ করে YouTube ভিডিও লিংক (watch?v=... / youtu.be/... / shorts/...), প্লেলিস্ট (?list=...) অথবা চ্যানেল আইডি (/channel/UC...) লিংক দিন।',
  };
}

/**
 * Resilient Course Thumbnail Component
 * Haidar Bhai 1 Digital Network
 *
 * Enforces Zero-Broken-Image Policy with automatic CSS/SVG discipline fallback
 * when an image is omitted or fails to load.
 */

import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Palette,
  Shirt,
  Video,
  Code2,
  BookOpen,
  Bot,
} from 'lucide-react';

interface CourseThumbnailProps {
  imageUrl?: string;
  title: string;
  slug?: string;
  category?: string;
  alt?: string;
  className?: string;
}

export function getCourseAccentTheme(slugOrTitle: string): {
  gradient: string;
  accentText: string;
  borderAccent: string;
  buttonBg: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  const key = slugOrTitle.toLowerCase();
  if (key.includes('marketing')) {
    return {
      gradient: 'from-emerald-600 to-teal-700',
      accentText: 'text-emerald-700',
      borderAccent: 'border-emerald-200',
      buttonBg: 'bg-emerald-600 hover:bg-emerald-700',
      Icon: TrendingUp,
    };
  }
  if (key.includes('graphic')) {
    return {
      gradient: 'from-blue-600 to-indigo-700',
      accentText: 'text-blue-700',
      borderAccent: 'border-blue-200',
      buttonBg: 'bg-blue-600 hover:bg-blue-700',
      Icon: Palette,
    };
  }
  if (key.includes('shirt')) {
    return {
      gradient: 'from-amber-600 to-orange-700',
      accentText: 'text-amber-700',
      borderAccent: 'border-amber-200',
      buttonBg: 'bg-amber-600 hover:bg-amber-700',
      Icon: Shirt,
    };
  }
  if (key.includes('content') || key.includes('creator')) {
    return {
      gradient: 'from-rose-600 to-pink-700',
      accentText: 'text-rose-700',
      borderAccent: 'border-rose-200',
      buttonBg: 'bg-rose-600 hover:bg-rose-700',
      Icon: Video,
    };
  }
  if (key.includes('web') || key.includes('dev')) {
    return {
      gradient: 'from-slate-800 to-indigo-900',
      accentText: 'text-indigo-700',
      borderAccent: 'border-indigo-200',
      buttonBg: 'bg-indigo-600 hover:bg-indigo-700',
      Icon: Code2,
    };
  }
  if (key.includes('ai') || key.includes('automation')) {
    return {
      gradient: 'from-violet-700 to-purple-900',
      accentText: 'text-violet-700',
      borderAccent: 'border-violet-200',
      buttonBg: 'bg-violet-600 hover:bg-violet-700',
      Icon: Bot,
    };
  }

  return {
    gradient: 'from-teal-700 to-emerald-800',
    accentText: 'text-teal-700',
    borderAccent: 'border-teal-200',
    buttonBg: 'bg-emerald-600 hover:bg-emerald-700',
    Icon: BookOpen,
  };
}

export const CourseThumbnail: React.FC<CourseThumbnailProps> = ({
  imageUrl,
  title,
  slug = '',
  category = '',
  alt,
  className = '',
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [imageUrl]);

  const theme = getCourseAccentTheme(slug || title);
  const Icon = theme.Icon;
  const trimmedUrl = (imageUrl || '').trim();
  const resolvedAlt =
    (alt && alt.trim()) ||
    `${title} online course cover - Haidar Bhai 1 Digital Network Online Courses`;

  if (!trimmedUrl || hasError) {
    return (
      <div
        className={`relative w-full aspect-[4/3] bg-gradient-to-br ${theme.gradient} flex flex-col items-center justify-center p-5 text-white select-none overflow-hidden ${className}`}
        role="img"
        aria-label={resolvedAlt}
      >
        <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center mb-3">
          <Icon className="w-7 h-7 text-white" />
        </div>
        <span className="font-bold text-base sm:text-lg text-center leading-snug tracking-tight">
          {title}
        </span>
        {category && (
          <span className="text-xs text-white/80 mt-1 text-center">{category}</span>
        )}
      </div>
    );
  }

  return (
    <div className={`relative w-full aspect-[4/3] bg-slate-100 overflow-hidden ${className}`}>
      <img
        src={trimmedUrl}
        alt={resolvedAlt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </div>
  );
};

/**
 * Brand Logo Mark Component
 * Haidar Bhai 1 Digital Network
 *
 * Displays the configured direct HTTPS logo image when valid and loaded,
 * and falls back cleanly to the icon + text logo when empty or broken.
 */

import React, { useState, useEffect } from 'react';
import { ShieldCheck } from 'lucide-react';
import { DEFAULT_LOGO_ALT_TEXT, useBrandingLogo } from '../utils/branding.js';

interface BrandLogoMarkProps {
  variant?: 'navbar' | 'footer';
  srcOverride?: string | null;
  onImageStatusChange?: (status: 'empty' | 'loaded' | 'error') => void;
}

export const BrandLogoMark: React.FC<BrandLogoMarkProps> = ({
  variant = 'navbar',
  srcOverride,
  onImageStatusChange,
}) => {
  const savedLogoUrl = useBrandingLogo();
  const activeUrl = srcOverride !== undefined ? (srcOverride || '') : savedLogoUrl;
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const hasValidImage = Boolean(activeUrl) && failedUrl !== activeUrl;

  useEffect(() => {
    if (!activeUrl) {
      setFailedUrl(null);
      onImageStatusChange?.('empty');
    } else if (failedUrl === activeUrl) {
      onImageStatusChange?.('error');
    }
  }, [activeUrl, failedUrl, onImageStatusChange]);

  if (hasValidImage) {
    return (
      <img
        src={activeUrl}
        alt={DEFAULT_LOGO_ALT_TEXT}
        referrerPolicy="no-referrer"
        onLoad={() => {
          setFailedUrl(null);
          onImageStatusChange?.('loaded');
        }}
        onError={() => {
          setFailedUrl(activeUrl);
          onImageStatusChange?.('error');
        }}
        className={
          variant === 'footer'
            ? 'w-8 h-8 rounded-lg object-contain bg-white p-0.5 shrink-0 border border-slate-700'
            : 'w-10 h-10 sm:w-12 sm:h-12 rounded-xl object-contain bg-white border border-slate-200 p-0.5 shadow-sm shrink-0 group-hover:scale-105 transition-transform'
        }
      />
    );
  }

  return variant === 'footer' ? (
    <div
      className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shrink-0"
      aria-hidden="true"
    >
      <ShieldCheck className="w-5 h-5" />
    </div>
  ) : (
    <div
      className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-700 flex items-center justify-center text-white shadow-md shadow-emerald-700/20 group-hover:scale-105 transition-transform shrink-0"
      aria-hidden="true"
    >
      <ShieldCheck className="w-6 h-6 sm:w-7 sm:h-7" />
    </div>
  );
};

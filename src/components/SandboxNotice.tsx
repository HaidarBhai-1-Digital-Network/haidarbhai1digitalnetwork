/**
 * Non-production Sandbox & Configuration Notice
 * Haidar Bhai 1 Digital Network
 */

import React from 'react';
import { AlertTriangle } from 'lucide-react';

export interface SandboxNoticeProps {
  isSandbox?: boolean;
  isAppBaseUrlConfigured?: boolean;
  isDatabaseReady?: boolean;
  configWarning?: string | null;
}

export const SandboxNotice: React.FC<SandboxNoticeProps> = ({
  isDatabaseReady = true,
}) => {
  if (isDatabaseReady) return null;

  return (
    <div className="w-full relative z-40">
      <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 lg:px-8 py-2 text-xs text-amber-950">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="font-semibold whitespace-nowrap shrink-0">
              ডাটাবেজ সতর্কতা:
            </span>
            <span>
              প্রোডাকশন ডাটাবেজ (Firebase Firestore) ক্রেডেনশিয়াল কনফিগার করা হয়নি।
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

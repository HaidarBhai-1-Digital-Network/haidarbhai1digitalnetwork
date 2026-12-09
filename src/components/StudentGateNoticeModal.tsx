/**
 * Unauthenticated Student Access Gate Modal
 * Haidar Bhai 1 Digital Network
 */

import React, { useEffect } from 'react';
import { BookOpen, GraduationCap, LogIn, X } from 'lucide-react';
import { useNavigate } from '../router.js';

interface StudentGateNoticeModalProps {
  open: boolean;
  onClose: () => void;
}

export const StudentGateNoticeModal: React.FC<StudentGateNoticeModalProps> = ({ open, onClose }) => {
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-gate-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-emerald-700 to-teal-700 px-6 py-5 text-white flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h2 id="student-gate-modal-title" className="text-base font-bold">
                Student Dashboard নির্দেশনা
              </h2>
              <p className="text-[11px] text-emerald-100">কোর্স এনরোলমেন্ট যাচাই</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-950 leading-relaxed font-medium">
            স্যার, প্রথমে আপনি যে কোর্সটি করতে চান সেটি নির্বাচন করুন। কোর্সের পেমেন্ট সফল হওয়ার পরে আপনি সাইন আপ অথবা লগইন করে Student Dashboard-এ যেতে পারবেন।
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/#courses');
              }}
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm transition-colors flex items-center justify-center space-x-2 shadow-sm cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>কোর্স নির্বাচন করুন</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/student/login');
              }}
              className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl text-xs sm:text-sm transition-colors flex items-center justify-center space-x-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4 text-slate-600" />
              <span>ইতোমধ্যে কোর্স কিনে থাকলে লগইন করুন</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

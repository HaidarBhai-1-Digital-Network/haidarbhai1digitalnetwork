/**
 * Application Footer
 * Haidar Bhai 1 Digital Network
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Lock,
  Phone,
  Mail,
  Clock,
  CheckCircle2,
  Zap,
  Layers,
  MessageCircle,
} from 'lucide-react';
import { Link, useNavigate } from '../router.js';
import { BrandLogoMark } from './BrandLogoMark.js';
import { StudentGateNoticeModal } from './StudentGateNoticeModal.js';
import { getStudentAuthHeaders, STUDENT_SESSION_EVENT } from '../utils/studentSession.js';

export const Footer: React.FC = () => {
  const navigate = useNavigate();
  const [isStudentAuthenticated, setIsStudentAuthenticated] = useState(false);
  const [gateModalOpen, setGateModalOpen] = useState(false);

  const checkStudentSession = useCallback(async () => {
    try {
      const res = await fetch('/api/student/session', {
        headers: getStudentAuthHeaders(),
        credentials: 'include',
      });
      if (!res.ok) {
        setIsStudentAuthenticated(false);
        return;
      }
      const data = await res.json().catch(() => null);
      setIsStudentAuthenticated(Boolean(data && data.authenticated));
    } catch {
      setIsStudentAuthenticated(false);
    }
  }, []);

  useEffect(() => {
    checkStudentSession();
    const handleChange = () => {
      checkStudentSession();
    };
    window.addEventListener(STUDENT_SESSION_EVENT, handleChange);
    return () => {
      window.removeEventListener(STUDENT_SESSION_EVENT, handleChange);
    };
  }, [checkStudentSession]);

  const handleStudentFooterClick = () => {
    if (isStudentAuthenticated) {
      navigate('/student');
    } else {
      setGateModalOpen(true);
    }
  };

  return (
    <>
    <footer className="bg-slate-900 text-slate-300 mt-auto border-t border-slate-800">
      {/* Trust & Payment Channels Banner */}
      <div className="border-b border-slate-800 bg-slate-950/60 py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row items-center justify-between gap-4">
            <div className="flex items-center space-x-3 text-slate-300 min-w-0">
              <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
              <div className="text-sm leading-relaxed">
                <span className="block font-semibold text-white">ডিজিটাল দুনিয়ায় আপনার ভবিষ্যৎ</span>
                <span className="block text-slate-400">
                  Automation Tools, Premium Software এবং আমাদের সহযোগিতার মাধ্যমে ডিজিটাল দুনিয়ায় নিজের অবস্থান তৈরি করুন।
                </span>
              </div>
            </div>

            {/* Payment & Security Badges */}
            <div className="flex flex-wrap md:flex-nowrap items-center justify-center lg:justify-end gap-2 text-xs font-semibold shrink-0">
              <span className="whitespace-nowrap bg-rose-900/60 text-rose-300 border border-rose-700/50 px-2.5 py-1 rounded-md">
                bKash বিকাশ
              </span>
              <span className="whitespace-nowrap bg-sky-900/60 text-sky-300 border border-sky-700/50 px-2.5 py-1 rounded-md">
                SMS অটো-ভেরিফিকেশন
              </span>
              <span className="whitespace-nowrap bg-emerald-900/60 text-emerald-300 border border-emerald-700/50 px-2.5 py-1 rounded-md">
                ডিভাইস লক সুরক্ষিত
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8">
          {/* Column 1: Company */}
          <div className="md:col-span-2 lg:col-span-4 space-y-3">
            <div className="flex items-center space-x-2">
              <BrandLogoMark variant="footer" />
              <span className="text-lg font-bold text-white">Haidar Bhai 1 Digital Network</span>
            </div>
            <p className="text-sm font-semibold text-emerald-400">
              শিখুন, দক্ষতা অর্জন করুন এবং নিজের ভবিষ্যৎ গড়ে তুলুন।
            </p>
            <p className="text-sm text-slate-400 leading-relaxed lg:pr-4">
              ডিজিটাল মার্কেটিং, গ্রাফিক্স ডিজাইন, কনটেন্ট ক্রিয়েশন এবং USA-targeted T-shirt Design শেখার জন্য আমাদের সঙ্গে যুক্ত হোন।
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-xs text-slate-400">
              <span className="flex items-center space-x-1">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>তাত্ক্ষণিক রসিদ</span>
              </span>
              <span className="flex items-center space-x-1">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>অটোমেটিক ভেরিফিকেশন</span>
              </span>
              <span className="flex items-center space-x-1">
                <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>সার্ভার-সাইড সিকিউরিটি</span>
              </span>
            </div>
          </div>

          {/* Column 2: আমাদের প্ল্যাটফর্ম */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider">আমাদের প্ল্যাটফর্ম</h3>
            <ul className="space-y-2 text-sm text-slate-400">
              <li>
                <Link to="/" className="hover:text-emerald-400 transition-colors">হোম পেজ</Link>
              </li>
              <li>
                <Link to="/#courses" className="hover:text-emerald-400 transition-colors">আমাদের কোর্সসমূহ</Link>
              </li>
              <li>
                <span className="text-slate-400">Automation Tools</span>
              </li>
              <li>
                <span className="text-slate-400">Premium Software</span>
              </li>
              <li>
                <span className="text-slate-400">Course Resources</span>
              </li>
              <li>
                <button
                  type="button"
                  onClick={handleStudentFooterClick}
                  className="hover:text-emerald-400 transition-colors cursor-pointer text-left"
                >
                  Student Dashboard
                </button>
              </li>
              <li>
                <Link to="/contact" className="hover:text-emerald-400 transition-colors">শিক্ষার্থী সহায়তা</Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-emerald-400 transition-colors">আমাদের সম্পর্কে</Link>
              </li>
            </ul>
          </div>

          {/* Column 3: নীতিমালা ও সহায়তা */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider">নীতিমালা ও সহায়তা</h3>
            <ul className="space-y-2 text-sm text-slate-400">
              <li>
                <Link to="/privacy-policy" className="hover:text-emerald-400 transition-colors">গোপনীয়তা নীতি</Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-emerald-400 transition-colors">ব্যবহারের শর্তাবলী</Link>
              </li>
              <li>
                <Link to="/refund-policy" className="hover:text-emerald-400 transition-colors">রিফান্ড ও ক্যান্সেলেশন নীতি</Link>
              </li>
              <li>
                <span className="text-slate-400">Course ও Resource ব্যবহারের নীতি</span>
              </li>
              <li>
                <span className="text-slate-400">Premium Software ব্যবহারের নীতি</span>
              </li>
              <li>
                <Link to="/contact" className="hover:text-emerald-400 transition-colors">যোগাযোগ ও হেল্পডেস্ক</Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Contact & Support */}
          <div className="md:col-span-2 lg:col-span-3 space-y-3">
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Contact &amp; Support</h3>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li className="flex items-center space-x-2">
                <Mail className="w-4 h-4 text-emerald-400 shrink-0" />
                <a
                  href="mailto:mdhaideralirangpur@gmail.com"
                  className="break-all hover:text-emerald-400 transition-colors"
                >
                  mdhaideralirangpur@gmail.com
                </a>
              </li>
              <li className="flex items-center space-x-2">
                <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
                <a
                  href="tel:01738138857"
                  className="hover:text-emerald-400 transition-colors tabular-nums"
                >
                  01738138857
                </a>
              </li>
              <li className="flex items-center space-x-2">
                <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                <a
                  href="https://wa.me/8801738138857"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-emerald-400 transition-colors"
                >
                  WhatsApp: 01738138857
                </a>
              </li>
              <li className="flex items-center space-x-2">
                <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>২৪/৭ অনলাইন পেমেন্ট সক্রিয়</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Automation Tools & Premium Software */}
        <div className="mt-8 pt-8 border-t border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="relative overflow-hidden bg-gradient-to-br from-[#072654] via-[#0B3B78]/95 to-[#062044] border border-sky-400/35 hover:border-sky-300/60 rounded-2xl p-5 sm:p-6 space-y-2.5 shadow-lg shadow-blue-950/40 transition-all duration-200 hover:-translate-y-0.5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-sky-400/20 blur-2xl"
            />
            <div className="relative flex items-center space-x-2.5 text-white font-bold text-sm sm:text-base">
              <div className="hb-icon-pulse w-8 h-8 rounded-lg bg-sky-400/20 border border-sky-300/40 text-sky-200 flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <h3>Automation Tools</h3>
            </div>
            <p className="relative text-xs sm:text-sm text-sky-100/90 leading-relaxed">
              সময় বাঁচিয়ে কাজকে আরও সহজ, দ্রুত এবং কার্যকর করতে আমাদের নিজস্ব Automation Tools ব্যবহার করুন।
            </p>
          </div>

          <div className="relative overflow-hidden bg-gradient-to-br from-[#04362C] via-[#065243]/95 to-[#032621] border border-emerald-400/35 hover:border-emerald-300/60 rounded-2xl p-5 sm:p-6 space-y-2.5 shadow-lg shadow-emerald-950/40 transition-all duration-200 hover:-translate-y-0.5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-emerald-400/20 blur-2xl"
            />
            <div
              style={{ animationDelay: '0.35s' }}
              className="relative flex items-center space-x-2.5 text-white font-bold text-sm sm:text-base"
            >
              <div
                style={{ animationDelay: '0.35s' }}
                className="hb-icon-pulse w-8 h-8 rounded-lg bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 flex items-center justify-center shrink-0"
              >
                <Layers className="w-4 h-4" />
              </div>
              <h3>Premium Software</h3>
            </div>
            <p className="relative text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
              কোর্সে ভর্তি হলেই পাবেন আমাদের Automation Tools-এর সঙ্গে শত শত Premium Software বিনামূল্যে।
            </p>
          </div>
        </div>

        {/* Bottom copyright */}
        <div className="mt-10 pt-6 border-t border-slate-800 text-xs text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <p className="leading-relaxed">© 2026 Haidar Bhai 1 Digital Network</p>
          <span className="text-slate-400 leading-relaxed sm:text-right">
            আপনার ডিজিটাল সাফল্যের যাত্রায় আমরা পাশে আছি
          </span>
        </div>
      </div>
    </footer>
    <StudentGateNoticeModal open={gateModalOpen} onClose={() => setGateModalOpen(false)} />
    </>
  );
};

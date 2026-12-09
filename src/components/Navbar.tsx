/**
 * Application Navigation Bar
 * Haidar Bhai 1 Digital Network
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Menu,
  X,
  CreditCard,
  Search,
  Lock,
  Home,
  Sparkles,
  Info,
  PhoneCall,
  BookOpen,
  GraduationCap,
} from 'lucide-react';
import { Link, useRouter, useNavigate } from '../router.js';
import { getStudentAuthHeaders, STUDENT_SESSION_EVENT } from '../utils/studentSession.js';
import { StudentGateNoticeModal } from './StudentGateNoticeModal.js';
import { BrandLogoMark } from './BrandLogoMark.js';

export const Navbar: React.FC<{ isSandbox: boolean }> = ({ isSandbox: _isSandbox }) => {
  const { path } = useRouter();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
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

  const isActive = (p: string) => path === p;

  const handleStudentNavClick = () => {
    setMobileOpen(false);
    if (isStudentAuthenticated) {
      navigate('/student');
    } else {
      setGateModalOpen(true);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 h-16 sm:h-20">
            {/* Logo & Identity */}
            <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
              <BrandLogoMark variant="navbar" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="hb-nav-brand-animate inline-block font-extrabold text-base sm:text-lg xl:text-xl tracking-tight leading-tight whitespace-nowrap">
                    Haidar Bhai 1
                  </span>
                  <span className="hb-nav-tag-pulse inline-block text-[11px] sm:text-xs xl:text-sm font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 whitespace-nowrap">
                    Digital Network
                  </span>
                </div>
                <p className="text-xs text-slate-600 hidden sm:block lg:hidden 2xl:block whitespace-nowrap">
                  ডিজিটাল দক্ষতা, স্মার্ট টুলস ও সাফল্যের এক প্ল্যাটফর্ম
                </p>
              </div>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden lg:flex items-center justify-end gap-1 xl:gap-1.5 min-w-0">
              <Link
                to="/"
                className={`h-9 px-2 xl:px-2.5 rounded-lg text-xs xl:text-[13px] font-medium transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  isActive('/') ? 'bg-slate-100 text-emerald-700 font-semibold' : 'text-slate-700 hover:text-emerald-700 hover:bg-slate-50'
                }`}
              >
                <Home className="w-3.5 h-3.5 xl:w-4 xl:h-4 hidden xl:block shrink-0" />
                <span>হোম</span>
              </Link>

              <Link
                to="/#courses"
                className={`h-9 px-2 xl:px-2.5 rounded-lg text-xs xl:text-[13px] font-medium transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  path.startsWith('/courses') ? 'bg-slate-100 text-emerald-700 font-semibold' : 'text-slate-700 hover:text-emerald-700 hover:bg-slate-50'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 xl:w-4 xl:h-4 hidden xl:block shrink-0" />
                <span>কোর্সসমূহ</span>
              </Link>

              <Link
                to="/services"
                className={`h-9 px-2 xl:px-2.5 rounded-lg text-xs xl:text-[13px] font-medium transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  isActive('/services') ? 'bg-slate-100 text-emerald-700 font-semibold' : 'text-slate-700 hover:text-emerald-700 hover:bg-slate-50'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 xl:w-4 xl:h-4 hidden xl:block shrink-0" />
                <span>সার্ভিসসমূহ</span>
              </Link>

              <Link
                to="/checkout"
                className={`h-9 px-2 xl:px-2.5 rounded-lg text-xs xl:text-[13px] font-medium transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  isActive('/checkout') ? 'bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200' : 'text-slate-700 hover:text-emerald-700 hover:bg-slate-50'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5 xl:w-4 xl:h-4 hidden xl:block shrink-0" />
                <span>পেমেন্ট</span>
              </Link>

              <Link
                to="/payment/status"
                className={`h-9 px-2 xl:px-2.5 rounded-lg text-xs xl:text-[13px] font-medium transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  path.startsWith('/payment/status') ? 'bg-slate-100 text-emerald-700 font-semibold' : 'text-slate-700 hover:text-emerald-700 hover:bg-slate-50'
                }`}
              >
                <Search className="w-3.5 h-3.5 xl:w-4 xl:h-4 hidden xl:block shrink-0" />
                <span>স্ট্যাটাস</span>
              </Link>

              <Link
                to="/about"
                className={`h-9 px-2 xl:px-2.5 rounded-lg text-xs xl:text-[13px] font-medium transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  isActive('/about') ? 'bg-slate-100 text-emerald-700 font-semibold' : 'text-slate-700 hover:text-emerald-700 hover:bg-slate-50'
                }`}
              >
                <Info className="w-3.5 h-3.5 xl:w-4 xl:h-4 hidden xl:block shrink-0" />
                <span>পরিচিতি</span>
              </Link>

              <Link
                to="/contact"
                className={`h-9 px-2 xl:px-2.5 rounded-lg text-xs xl:text-[13px] font-medium transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  isActive('/contact') ? 'bg-slate-100 text-emerald-700 font-semibold' : 'text-slate-700 hover:text-emerald-700 hover:bg-slate-50'
                }`}
              >
                <PhoneCall className="w-3.5 h-3.5 xl:w-4 xl:h-4 hidden xl:block shrink-0" />
                <span>যোগাযোগ</span>
              </Link>

              <button
                type="button"
                onClick={handleStudentNavClick}
                className={`h-9 px-2.5 rounded-lg text-xs xl:text-[13px] font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  path.startsWith('/student')
                    ? 'bg-emerald-700 text-white'
                    : 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5 xl:w-4 xl:h-4 shrink-0" />
                <span>{isStudentAuthenticated ? 'আমার ড্যাশবোর্ড' : 'Student Dashboard'}</span>
              </button>

              {path.startsWith('/admin') && (
                <Link
                  to="/admin/payments"
                  className="h-9 px-2.5 rounded-lg text-xs xl:text-[13px] font-medium transition-colors inline-flex items-center gap-1 bg-slate-900 text-white whitespace-nowrap shrink-0"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>অ্যাডমিন</span>
                </Link>
              )}
            </nav>

            {/* Mobile Hamburger Button */}
            <div className="flex items-center lg:hidden">
              <button
                onClick={() => setMobileOpen(!mobileOpen)}
                className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 focus:outline-none"
                aria-label="Toggle menu"
              >
                {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Menu Dropdown */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 pt-2 pb-4 space-y-1">
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              হোম পেজ (Home)
            </Link>
            <Link
              to="/#courses"
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              আমাদের কোর্সসমূহ (Courses)
            </Link>
            <button
              type="button"
              onClick={handleStudentNavClick}
              className="w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 flex items-center space-x-2 cursor-pointer"
            >
              <GraduationCap className="w-4 h-4" />
              <span>{isStudentAuthenticated ? 'আমার স্টুডেন্ট ড্যাশবোর্ড' : 'Student Dashboard / লগইন'}</span>
            </button>
            <Link
              to="/services"
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              সার্ভিস ও প্যাকেজসমূহ (Services)
            </Link>
            <Link
              to="/checkout"
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2 rounded-lg text-sm font-medium text-emerald-700 bg-emerald-50"
            >
              পেমেন্ট করুন (Pay Now)
            </Link>
            <Link
              to="/payment/status"
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              পেমেন্ট স্ট্যাটাস চেক (Payment Status)
            </Link>
            <Link
              to="/about"
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              আমাদের পরিচিতি (About Us)
            </Link>
            <Link
              to="/contact"
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              যোগাযোগ ও হেল্পলাইন (Contact)
            </Link>
            {path.startsWith('/admin') && (
              <Link
                to="/admin/payments"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                প্রশাসনিক ড্যাশবোর্ড (Admin)
              </Link>
            )}
          </div>
        )}
      </header>

      <StudentGateNoticeModal open={gateModalOpen} onClose={() => setGateModalOpen(false)} />
    </>
  );
};

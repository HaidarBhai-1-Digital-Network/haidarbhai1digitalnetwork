/**
 * Admin Navigation Sub-bar
 * Haidar Bhai 1 Digital Network
 */

import React from 'react';
import {
  CreditCard,
  ShoppingBag,
  BookOpen,
  Settings,
  Image as ImageIcon,
  LifeBuoy,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { Link, useRouter, useNavigate } from '../router.js';
import { clearAdminToken } from '../utils/adminSession.js';

interface AdminSubNavProps {
  title: string;
  subtitle: string;
  onRefresh?: () => void;
  rightActions?: React.ReactNode;
}

export const AdminSubNav: React.FC<AdminSubNavProps> = ({
  title,
  subtitle,
  onRefresh,
  rightActions,
}) => {
  const { path } = useRouter();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/logout', { method: 'POST', credentials: 'include' });
    } catch {
      // Ignore network errors on logout
    }
    clearAdminToken();
    navigate('/admin/login');
  };

  const navItems = [
    {
      to: '/admin/purchases',
      label: 'কোর্স ক্রয় ও এনরোলমেন্ট',
      icon: ShoppingBag,
      active: path.startsWith('/admin/purchases'),
    },
    {
      to: '/admin/courses',
      label: 'কোর্স ম্যানেজমেন্ট',
      icon: BookOpen,
      active: path.startsWith('/admin/courses'),
    },
    {
      to: '/admin/payments',
      label: 'সকল পেমেন্ট',
      icon: CreditCard,
      active: path === '/admin' || path.startsWith('/admin/payments'),
    },
    {
      to: '/admin/branding',
      label: 'ব্যানার ও ব্র্যান্ডিং',
      icon: ImageIcon,
      active: path === '/admin/branding',
    },
    {
      to: '/admin/support-box',
      label: 'সাপোর্ট বক্স লিংক',
      icon: LifeBuoy,
      active: path.startsWith('/admin/support-box'),
    },
    {
      to: '/admin/config',
      label: 'সিস্টেম কনফিগ',
      icon: Settings,
      active: path === '/admin/config',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {title}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rightActions}

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="p-2.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors cursor-pointer"
              title="রিফ্রেশ করুন"
              aria-label="তথ্য রিফ্রেশ করুন"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span>লগআউট</span>
          </button>
        </div>
      </div>

      {/* Admin Section Switcher */}
      <nav aria-label="অ্যাডমিন নেভিগেশন" className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                item.active
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${item.active ? 'text-emerald-600' : 'text-slate-500'}`} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
};

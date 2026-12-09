/**
 * Contact Us Page (/contact)
 * Haidar Bhai 1 Digital Network
 */

import React, { useState } from 'react';
import {
  Phone,
  Mail,
  MapPin,
  Clock,
  Send,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  MessageSquare,
} from 'lucide-react';
import { Link } from '../router.js';

export const ContactPage: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !message.trim()) return;
    setSubmitted(true);
  };

  return (
    <div className="space-y-12 sm:space-y-16 pb-16">
      {/* Header Banner */}
      <section className="bg-gradient-to-b from-emerald-900/10 via-slate-50 to-white pt-10 sm:pt-14 pb-12 border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4">
          <div className="inline-flex items-center space-x-2 bg-emerald-100 text-emerald-800 px-3.5 py-1.5 rounded-full text-xs font-semibold border border-emerald-200">
            <MessageSquare className="w-4 h-4 text-emerald-600" />
            <span>গ্রাহক সহায়তা ও যোগাযোগ</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            আমাদের সাথে যোগাযোগ করুন
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl mx-auto">
            যেকোনো পেমেন্ট কোয়েরি, বিলিং সাপোর্ট অথবা নতুন ইন্টারনেট কানেকশন ও ডিজিটাল সার্ভিসের জন্য আমাদের সাথে যোগাযোগ করুন।
          </p>
        </div>
      </section>

      {/* Main Grid */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Contact Details (Left) */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
              <h2 className="text-xl font-bold text-slate-900 border-b border-slate-100 pb-4">
                অফিস ও হেল্পলাইন তথ্য
              </h2>

              <ul className="space-y-4 text-sm">
                <li className="flex items-start space-x-3 text-slate-700">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 font-medium block">অফিসিয়াল ইমেইল সাপোর্ট</span>
                    <a
                      href="mailto:digitalmarketinhaidarbhai@gmail.com"
                      className="font-semibold text-slate-900 text-sm break-all hover:text-emerald-700"
                    >
                      digitalmarketinhaidarbhai@gmail.com 
                    </a>
                  </div>
                </li>

                <li className="flex items-start space-x-3 text-slate-700">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 font-medium block">কাস্টমার সাপোর্ট ও কলব্যাক</span>
                    <span className="font-semibold text-slate-900 text-sm">ইমেইল ও অফিসিয়াল যোগাযোগ সহায়তা</span>
                  </div>
                </li>

                <li className="flex items-start space-x-3 text-slate-700">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 font-medium block">অফিসের ঠিকানা</span>
                    <span className="font-semibold text-slate-900 text-sm">
                      Haidar Bhai 1 Digital Network, ঢাকা, বাংলাদেশ
                    </span>
                  </div>
                </li>

                <li className="flex items-start space-x-3 text-slate-700">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 font-medium block">সেবা প্রদানের সময়সূচী</span>
                    <span className="font-semibold text-slate-900 text-xs">
                      বিলিং ও পেমেন্ট পোর্টাল: ২৪/৭ সক্রিয়<br />
                      অফিসিয়াল সাপোর্ট: সকাল ৯:০০ - রাত ৯:০০
                    </span>
                  </div>
                </li>
              </ul>
            </div>

            {/* Quick Status Lookup Banner */}
            <div className="bg-slate-900 rounded-3xl p-6 text-white space-y-3 shadow-md">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 block">
                পেমেন্ট রসিদ প্রয়োজন?
              </span>
              <p className="text-xs text-slate-300">
                আপনার পূর্ববর্তী পেমেন্টের ট্রানজেকশন আইডি দিয়ে তাৎক্ষণিক স্ট্যাটাস ও রসিদ যাচাই করুন।
              </p>
              <Link
                to="/payment/status"
                className="inline-block text-xs font-bold text-emerald-400 hover:text-emerald-300 underline"
              >
                পেমেন্ট স্ট্যাটাস চেক করুন →
              </Link>
            </div>
          </div>

          {/* Inquiry Form (Right) */}
          <div className="lg:col-span-7">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs">
              <h2 className="text-xl font-bold text-slate-900 mb-2">
                বার্তা পাঠান (Send Message)
              </h2>
              <p className="text-xs text-slate-500 mb-6">
                নিচের ফর্মটি পূরণ করে আমাদের কাছে বার্তা পাঠান। দ্রুততম সময়ে আমাদের প্রতিনিধি আপনার সাথে যোগাযোগ করবেন।
              </p>

              {submitted ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <h3 className="text-base font-bold text-emerald-900">
                    আপনার বার্তাটি সফলভাবে পাঠানো হয়েছে!
                  </h3>
                  <p className="text-xs text-emerald-700">
                    ধন্যবাদ। আমাদের সাপোর্ট টিম খুব শীঘ্রই আপনার উল্লেখিত মোবাইল নম্বরে যোগাযোগ করবে।
                  </p>
                  <button
                    onClick={() => {
                      setSubmitted(false);
                      setName('');
                      setPhone('');
                      setEmail('');
                      setMessage('');
                    }}
                    className="mt-3 inline-block px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold hover:bg-emerald-700 transition-colors cursor-pointer"
                  >
                    আরেকটি বার্তা পাঠান
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="contactName" className="block text-xs font-semibold text-slate-700 mb-1">
                      আপনার নাম <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="contactName"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="মোঃ হায়দার আলী"
                      required
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contactPhone" className="block text-xs font-semibold text-slate-700 mb-1">
                        মোবাইল নম্বর <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="contactPhone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="01712345678"
                        required
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                      />
                    </div>

                    <div>
                      <label htmlFor="contactEmail" className="block text-xs font-semibold text-slate-700 mb-1">
                        ইমেইল (ঐচ্ছিক)
                      </label>
                      <input
                        id="contactEmail"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contactMessage" className="block text-xs font-semibold text-slate-700 mb-1">
                      বার্তার বিষয় ও বিবরণ <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      id="contactMessage"
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="আপনার প্রশ্ন বা বিলিং সম্পর্কিত তথ্য এখানে লিখুন..."
                      required
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-xl text-sm transition-colors shadow-md flex items-center justify-center space-x-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>বার্তা পাঠান (Submit Message)</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

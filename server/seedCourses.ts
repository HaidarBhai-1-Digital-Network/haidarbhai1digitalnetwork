/**
 * Authoritative Initial Course Catalog Seed Definitions
 * Haidar Bhai 1 Digital Network
 *
 * Used strictly for one-time idempotent initialization of Firestore `courses/{courseId}`
 * (or ephemeral dev memory outside production) without creating duplicates.
 */

import { Course } from './types.js';

export type SeedCourseDefinition = Omit<Course, 'createdAt' | 'updatedAt'>;

const ONE_MINUTE_MS = 60 * 1000;
const ONE_HOUR_MS = 60 * ONE_MINUTE_MS;
const ONE_DAY_MS = 24 * ONE_HOUR_MS;

function futureOfferIso(days: number, hours: number, minutes: number): string {
  return new Date(Date.now() + days * ONE_DAY_MS + hours * ONE_HOUR_MS + minutes * ONE_MINUTE_MS).toISOString();
}

function pastOfferIso(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * ONE_HOUR_MS).toISOString();
}

export const INITIAL_SEED_COURSES: SeedCourseDefinition[] = [
  {
    id: 'digital-marketing',
    slug: 'digital-marketing',
    title: 'Digital Marketing',
    shortDescription:
      'ফেসবুক এডস, গুগল সার্চ মার্কেটিং, কনটেন্ট স্ট্র্যাটেজি এবং আরওআই (ROI) বিশ্লেষণের মাধ্যমে বাস্তবমুখী ডিজিটাল ক্যাম্পেইন পরিচালনা শিখুন।',
    fullDescription:
      'ব্যবসা ও ব্র্যান্ডের অনলাইন প্রসার এবং কার্যকর বিক্রয় বৃদ্ধির জন্য একটি সম্পূর্ণ প্র্যাকটিক্যাল প্রশিক্ষণ। এই কোর্সে আপনি অডিয়েন্স রিসার্চ, মেটা এডস ম্যানেজার ও গুগল এডস সেটআপ, পিক্সেল ও কনভার্সন ট্র্যাকিং, সেলস ফানেল ডিজাইন এবং ক্যাম্পেইন বাজেট অপ্টিমাইজেশনের বাস্তব কৌশলগুলো ধাপে ধাপে শিখতে পারবেন।',
    imageUrl: '/courses/digital-marketing.jpg',
    category: 'মার্কেটিং ও গ্রোথ',
    features: [
      'মেটা (Facebook ও Instagram) পেইড ক্যাম্পেইন ও অডিয়েন্স টার্গেটিং',
      'পিক্সেল ও কনভার্সন API ভিত্তিক অ্যানালিটিক্স ট্র্যাকিং',
      'গুগল সার্চ এডস ও লোকাল এসইও (SEO) ফাউন্ডেশন',
      'সেলস ফানেল পরিকল্পনা এবং কপিরাইটিং ফ্রেমওয়ার্ক',
      'মাসিক রিপোর্টিং ও বিজ্ঞাপন বাজেট অপ্টিমাইজেশন',
    ],
    price: 2500,
    regularPrice: 3500,
    discountPrice: 2500,
    discountEnabled: true,
    offerStartAt: pastOfferIso(1),
    offerEndAt: futureOfferIso(2, 8, 35),
    offerLabel: 'অফার চলছে',
    currency: 'BDT',
    isPublished: true,
    isArchived: false,
    sortOrder: 1,
  },
  {
    id: 'graphics-design',
    slug: 'graphics-design',
    title: 'Graphics Design',
    shortDescription:
      'লোগো, ব্র্যান্ড আইডেন্টিটি, সোশ্যাল মিডিয়া ব্যানার এবং প্রিন্ট-রেডি ডিজাইনের আধুনিক নিয়ম ও ইন্ডাস্ট্রি স্ট্যান্ডার্ড ওয়ার্কফ্লো আয়ত্ত করুন।',
    fullDescription:
      'ভিজ্যুয়াল কমিউনিকেশন ও পেশাদার ব্র্যান্ডিংয়ে দক্ষ হয়ে ওঠার পূর্ণাঙ্গ কোর্স। কালার থিওরি, বাংলা ও ইংরেজি টাইপোগ্রাফি, লেআউট গ্রিড, অ্যাডোবি ইলাস্ট্রেটর ও ফটোশপের বাস্তব প্রজেক্টের মাধ্যমে লোগো ডিজাইন, সোশ্যাল মিডিয়া পোস্টার, ব্রোশিউর ও কর্পোরেট ব্র্যান্ড গাইড তৈরি করার সম্পূর্ণ প্রক্রিয়া শেখানো হয়।',
    imageUrl: '/courses/graphics-design.jpg',
    category: 'ডিজাইন ও ব্র্যান্ডিং',
    features: [
      'ভেক্টর ইলাস্ট্রেশন ও লোগো কনসেপ্ট ডেভেলপমেন্ট',
      'রঙের সমন্বয় (Color Harmony) ও আধুনিক টাইপোগ্রাফি',
      'সোশ্যাল মিডিয়া ক্যাম্পেইন ব্যানার ও থাম্বনেইল ডিজাইন',
      'প্রিন্ট-রেডি CMYK লেআউট, ফ্লায়ার ও বিজনেস কার্ড',
      'পোর্টফোলিও প্রেজেন্টেশন ও ক্লায়েন্ট ডেলিভারি ফরম্যাট',
    ],
    price: 3000,
    regularPrice: 4000,
    discountPrice: 3000,
    discountEnabled: true,
    offerStartAt: pastOfferIso(1),
    offerEndAt: futureOfferIso(4, 12, 15),
    offerLabel: 'অফার চলছে',
    currency: 'BDT',
    isPublished: true,
    isArchived: false,
    sortOrder: 2,
  },
  {
    id: 't-shirt-design',
    slug: 't-shirt-design',
    title: 'T-Shirt Design',
    shortDescription:
      'প্রিন্ট-অন-ডিমান্ড (POD), স্ক্রিন প্রিন্ট ও মার্চেন্ডাইজিংয়ের জন্য টাইপোগ্রাফিক, ভিন্টেজ ও ইলাস্ট্রেটিভ টি-শার্ট ডিজাইন তৈরি করা শিখুন।',
    fullDescription:
      'দেশীয় ও আন্তর্জাতিক প্রিন্ট-অন-ডিমান্ড মার্কেটপ্লেস এবং লোকাল অ্যাপারেল ব্র্যান্ডের চাহিদা অনুযায়ী পেশাদার টি-শার্ট ডিজাইন তৈরির হাতে-কলমে প্রশিক্ষণ। নিশ রিসার্চ, কাস্টম টাইপোগ্রাফি, কালার সেপারেশন, মকআপ উপস্থাপনা এবং প্রিন্ট ফাইলের কারিগরি স্পেসিফিকেশন নিয়ে বিস্তারিত গাইডলাইন।',
    imageUrl: '/courses/t-shirt-design.jpg',
    category: 'অ্যাপারেল ও প্রিন্ট ডিজাইন',
    features: [
      'ট্রেন্ডিং নিশ রিসার্চ ও কপিরাইট-সুরক্ষিত ডিজাইন ধারণা',
      'বোল্ড টাইপোগ্রাফি ও ভেক্টর গ্রাফিক কম্পোজিশন',
      'স্ক্রিন প্রিন্ট ও ডিটিজি (DTG) প্রিন্ট-রেডি ফাইল প্রস্তুতি',
      'বাস্তবসম্মত অ্যাপারেল মকআপ ও প্রেজেন্টেশন',
      'মার্কেটপ্লেস ও লোকাল ব্র্যান্ড ওয়ার্কফ্লো গাইডলাইন',
    ],
    price: 2000,
    regularPrice: 2800,
    discountPrice: 2000,
    discountEnabled: true,
    offerStartAt: pastOfferIso(1),
    offerEndAt: futureOfferIso(2, 14, 25),
    offerLabel: 'অফার চলছে',
    currency: 'BDT',
    isPublished: true,
    isArchived: false,
    sortOrder: 3,
  },
  {
    id: 'content-creator',
    slug: 'content-creator',
    title: 'Content Creator',
    shortDescription:
      'স্ক্রিপ্ট লেখা, ক্যামেরা ফ্রেমিং, অডিও রেকর্ডিং ও ভিডিও এডিটিংয়ের মাধ্যমে ইউটিউব, ফেসবুক ও রিলস কনটেন্ট প্রোডাকশন শিখুন।',
    fullDescription:
      'আধুনিক ডিজিটাল প্ল্যাটফর্মের জন্য মানসম্মত ভিডিও ও শর্ট-ফর্ম কনটেন্ট নির্মাণের সম্পূর্ণ রোডম্যাপ। স্টোরিটেলিং ও হুক রাইটিং, ঘরের পরিবেশে লাইটিং ও অডিও সেটআপ, ডাইনামিক ভিডিও এডিটিং, কালার গ্রেডিং এবং অ্যালগরিদম-বান্ধব থাম্বনেইল ও পাবলিশিং কৌশল এই কোর্সে অন্তর্ভুক্ত।',
    imageUrl: '/courses/content-creator.jpg',
    category: 'ভিডিও ও মিডিয়া প্রোডাকশন',
    features: [
      'কনটেন্ট প্ল্যানিং, স্ক্রিপ্ট ও শক্তিশালী হুক রাইটিং',
      'বাজেট-বান্ধব ক্যামেরা, লাইটিং ও পরিষ্কার অডিও সেটআপ',
      'টাইমলাইন ভিডিও এডিটিং, কাটিং ও সাউন্ড ডিজাইন',
      'শর্টস, রিলস ও লং-ফর্ম ভিডিওর কালার গ্রেডিং',
      'চ্যানেল অ্যানালিটিক্স বিশ্লেষণ ও ধারাবাহিক কনটেন্ট ক্যালেন্ডার',
    ],
    price: 2800,
    regularPrice: 3800,
    discountPrice: 2800,
    discountEnabled: true,
    offerStartAt: pastOfferIso(1),
    offerEndAt: futureOfferIso(3, 10, 40),
    offerLabel: 'অফার চলছে',
    currency: 'BDT',
    isPublished: true,
    isArchived: false,
    sortOrder: 4,
  },
  {
    id: 'web-development',
    slug: 'web-development',
    title: 'Web Development',
    shortDescription:
      'HTML, CSS, আধুনিক JavaScript, React এবং ব্যাকএন্ড API সমন্বয়ে দ্রুতগতির ও নিরাপদ ফুল-স্ট্যাক ওয়েব অ্যাপ্লিকেশন তৈরি শিখুন।',
    fullDescription:
      'শূন্য থেকে বাস্তবসম্মত ওয়েব অ্যাপ্লিকেশন নির্মাণের পূর্ণাঙ্গ ইঞ্জিনিয়ারিং প্রোগ্রাম। রেসপন্সিভ UI আর্কিটেকচার, আধুনিক টাইপস্ক্রিপ্ট ও React কম্পোনেন্ট ডিজাইন, REST API ইন্টিগ্রেশন, ডাটাবেজ মডেলিং, অথেনটিকেশন নিরাপত্তা এবং প্রোডাকশন ক্লাউড ডিপ্লয়মেন্টের প্রতিটি ধাপ প্রজেক্টসহ শেখানো হয়।',
    imageUrl: '/courses/web-development.jpg',
    category: 'সফটওয়্যার ও ওয়েব ইঞ্জিনিয়ারিং',
    features: [
      'রেসপন্সিভ লেআউট (HTML5, আধুনিক CSS ও Tailwind)',
      'JavaScript, TypeScript ও React কম্পোনেন্ট আর্কিটেকচার',
      'সার্ভার-সাইড API ডিজাইন ও ইনপুট ভ্যালিডেশন নিরাপত্তা',
      'ডাটাবেজ ইন্টিগ্রেশন ও নিরাপদ লেনদেন প্রবাহের ধারণা',
      'প্রোডাকশন বিল্ড, গিট ওয়ার্কফ্লো ও ক্লাউড ডিপ্লয়মেন্ট',
    ],
    price: 4500,
    regularPrice: 6000,
    discountPrice: 4500,
    discountEnabled: true,
    offerStartAt: pastOfferIso(1),
    offerEndAt: futureOfferIso(1, 18, 20),
    offerLabel: 'অফার চলছে',
    currency: 'BDT',
    isPublished: true,
    isArchived: false,
    sortOrder: 5,
  },
  {
    id: 'ai-automation',
    slug: 'ai-automation',
    title: 'AI Automation',
    shortDescription:
      'n8n, Make, Zapier, AI এজেন্ট ও ওয়েব-হুক API ইন্টিগ্রেশনের মাধ্যমে ব্যবসার দৈনন্দিন কাজ ও ক্লায়েন্ট ওয়ার্কফ্লো স্বয়ংক্রিয় করা শিখুন।',
    fullDescription:
      'আধুনিক ব্যবসা, ডিজিটাল এজেন্সি ও ফ্রিল্যান্সিং ক্যারিয়ারের জন্য পূর্ণাঙ্গ এআই অটোমেশন ও ওয়ার্কফ্লো ইঞ্জিনিয়ারিং কোর্স। এই কোর্সে আপনি n8n ও Make.com আর্কিটেকচার, REST API ও Webhook সংযোগ, কাস্টম AI এজেন্ট ও সাপোর্ট অটোমেশন, গুগল ওয়ার্কস্পেস ও সিআরএম (CRM) ডাটা সিঙ্ক এবং প্রোডাকশন-রেডি অটোমেশন প্রজেক্ট তৈরি করার বাস্তব কৌশলগুলো ধাপে ধাপে শিখতে পারবেন।',
    imageUrl: '/courses/ai-automation.jpg',
    category: 'এআই ও অটোমেশন',
    features: [
      'n8n ও Make.com ভিজ্যুয়াল ওয়ার্কফ্লো ডিজাইন এবং লজিক বিল্ডিং',
      'কাস্টম AI এজেন্ট, প্রম্পট পাইপলাইন ও মাল্টি-স্টেপ অটোমেশন',
      'Webhook, JSON পার্সিং ও REST API ইন্টিগ্রেশন',
      'মেসেঞ্জার, হোয়াটসঅ্যাপ ও সিআরএম লিড ম্যানেজমেন্ট অটোমেশন',
      'ক্লায়েন্ট প্রজেক্ট টেস্টিং, এরর হ্যান্ডলিং ও ডেলিভারি গাইডলাইন',
    ],
    price: 3500,
    regularPrice: 5000,
    discountPrice: 3500,
    discountEnabled: true,
    offerStartAt: pastOfferIso(1),
    offerEndAt: futureOfferIso(3, 6, 45),
    offerLabel: 'অফার চলছে',
    currency: 'BDT',
    isPublished: true,
    isArchived: false,
    sortOrder: 6,
  },
];

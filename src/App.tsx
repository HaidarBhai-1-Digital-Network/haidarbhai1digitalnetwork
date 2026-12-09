/**
 * Main Application Component
 * Haidar Bhai 1 Digital Network
 */

import React, { Suspense, lazy, useEffect, useState } from 'react';
import { RouterProvider, useRouter, matchPath } from './router.js';
import { Navbar } from './components/Navbar.js';
import { Footer } from './components/Footer.js';
import { SandboxNotice } from './components/SandboxNotice.js';
import { HomePage } from './pages/HomePage.js';

const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage.js').then((m) => ({ default: m.CheckoutPage }))
);
const PaymentProcessingPage = lazy(() =>
  import('./pages/PaymentProcessingPage.js').then((m) => ({ default: m.PaymentProcessingPage }))
);
const PaymentSuccessPage = lazy(() =>
  import('./pages/PaymentSuccessPage.js').then((m) => ({ default: m.PaymentSuccessPage }))
);
const PaymentFailedPage = lazy(() =>
  import('./pages/PaymentFailedPage.js').then((m) => ({ default: m.PaymentFailedPage }))
);
const PaymentCancelledPage = lazy(() =>
  import('./pages/PaymentCancelledPage.js').then((m) => ({ default: m.PaymentCancelledPage }))
);
const PaymentStatusPage = lazy(() =>
  import('./pages/PaymentStatusPage.js').then((m) => ({ default: m.PaymentStatusPage }))
);
const AdminLoginPage = lazy(() =>
  import('./pages/AdminLoginPage.js').then((m) => ({ default: m.AdminLoginPage }))
);
const AdminPaymentsPage = lazy(() =>
  import('./pages/AdminPaymentsPage.js').then((m) => ({ default: m.AdminPaymentsPage }))
);
const AdminPaymentDetailPage = lazy(() =>
  import('./pages/AdminPaymentDetailPage.js').then((m) => ({ default: m.AdminPaymentDetailPage }))
);
const AdminConfigPage = lazy(() =>
  import('./pages/AdminConfigPage.js').then((m) => ({ default: m.AdminConfigPage }))
);
const AdminBrandingPage = lazy(() =>
  import('./pages/AdminBrandingPage.js').then((m) => ({ default: m.AdminBrandingPage }))
);
const AdminSupportBoxLinkPage = lazy(() =>
  import('./pages/AdminSupportBoxLinkPage.js').then((m) => ({ default: m.AdminSupportBoxLinkPage }))
);
const CourseDetailPage = lazy(() =>
  import('./pages/CourseDetailPage.js').then((m) => ({ default: m.CourseDetailPage }))
);
const AdminCoursesPage = lazy(() =>
  import('./pages/AdminCoursesPage.js').then((m) => ({ default: m.AdminCoursesPage }))
);
const AdminCourseFormPage = lazy(() =>
  import('./pages/AdminCourseFormPage.js').then((m) => ({ default: m.AdminCourseFormPage }))
);
const AdminCourseLessonsPage = lazy(() =>
  import('./pages/AdminCourseLessonsPage.js').then((m) => ({ default: m.AdminCourseLessonsPage }))
);
const AdminCourseResourcesPage = lazy(() =>
  import('./pages/AdminCourseResourcesPage.js').then((m) => ({ default: m.AdminCourseResourcesPage }))
);
const AdminPurchasesPage = lazy(() =>
  import('./pages/AdminPurchasesPage.js').then((m) => ({ default: m.AdminPurchasesPage }))
);
const AdminPurchaseDetailPage = lazy(() =>
  import('./pages/AdminPurchaseDetailPage.js').then((m) => ({ default: m.AdminPurchaseDetailPage }))
);
const ServicesPage = lazy(() =>
  import('./pages/ServicesPage.js').then((m) => ({ default: m.ServicesPage }))
);
const AboutPage = lazy(() =>
  import('./pages/AboutPage.js').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('./pages/ContactPage.js').then((m) => ({ default: m.ContactPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import('./pages/PrivacyPolicyPage.js').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/TermsPage.js').then((m) => ({ default: m.TermsPage }))
);
const RefundPolicyPage = lazy(() =>
  import('./pages/RefundPolicyPage.js').then((m) => ({ default: m.RefundPolicyPage }))
);
const StudentLoginPage = lazy(() =>
  import('./pages/StudentLoginPage.js').then((m) => ({ default: m.StudentLoginPage }))
);
const StudentSetupAccountPage = lazy(() =>
  import('./pages/StudentSetupAccountPage.js').then((m) => ({ default: m.StudentSetupAccountPage }))
);
const StudentDashboardPage = lazy(() =>
  import('./pages/StudentDashboardPage.js').then((m) => ({ default: m.StudentDashboardPage }))
);
const StudentDemoDashboardPage = lazy(() =>
  import('./pages/StudentDemoDashboardPage.js').then((m) => ({ default: m.StudentDemoDashboardPage }))
);
const StudentCourseViewerPage = lazy(() =>
  import('./pages/StudentCourseViewerPage.js').then((m) => ({ default: m.StudentCourseViewerPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage.js').then((m) => ({ default: m.NotFoundPage }))
);
import {
  GLOBAL_PRIMARY_KEYWORDS,
  HOMEPAGE_SEO,
  OFFICIAL_BRAND_NAME,
  SHORT_BRAND_NAME,
  applyDocumentSeoMetadata,
  buildClientBreadcrumbSchema,
} from './utils/seo.js';

interface GatewayModeState {
  isSandbox: boolean;
  isGatewayConfigured: boolean;
  isAppBaseUrlConfigured: boolean;
  isDatabaseReady: boolean;
  isPaymentInitiationEnabled: boolean;
  configWarning: string | null;
}

function AppContent() {
  const { path } = useRouter();
  const [gatewayState, setGatewayState] = useState<GatewayModeState>({
    isSandbox: true,
    isGatewayConfigured: false,
    isAppBaseUrlConfigured: true,
    isDatabaseReady: true,
    isPaymentInitiationEnabled: true,
    configWarning: null,
  });

  const [seoVerification, setSeoVerification] = useState<{
    googleSiteVerification: string | null;
    bingSiteVerification: string | null;
  } | null>(null);

  useEffect(() => {
    fetch('/api/payment/mode')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.isSandbox === 'boolean') {
          setGatewayState({
            isSandbox: data.isSandbox,
            isGatewayConfigured: Boolean(data.isGatewayConfigured),
            isAppBaseUrlConfigured:
              typeof data.isAppBaseUrlConfigured === 'boolean' ? data.isAppBaseUrlConfigured : true,
            isDatabaseReady:
              typeof data.isDatabaseReady === 'boolean' ? data.isDatabaseReady : true,
            isPaymentInitiationEnabled:
              typeof data.isPaymentInitiationEnabled === 'boolean' ? data.isPaymentInitiationEnabled : true,
            configWarning: data.configWarning || null,
          });
        }
      })
      .catch(() => {});

    fetch('/api/seo/meta')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setSeoVerification({
            googleSiteVerification:
              typeof data.googleSiteVerification === 'string' && data.googleSiteVerification
                ? data.googleSiteVerification
                : null,
            bingSiteVerification:
              typeof data.bingSiteVerification === 'string' && data.bingSiteVerification
                ? data.bingSiteVerification
                : null,
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const cleanPath = (path.split('?')[0] || '/').trim() || '/';
    const courseMatch = matchPath('/courses/:id', cleanPath);
    if (courseMatch.matches) {
      // CourseDetailPage applies dynamic course SEO + JSON-LD after fetching course details
      return;
    }

    const vOpts = seoVerification
      ? {
          googleSiteVerification: seoVerification.googleSiteVerification,
          bingSiteVerification: seoVerification.bingSiteVerification,
        }
      : {};

    if (cleanPath === '/' || cleanPath === '/courses' || cleanPath === '/courses/') {
      applyDocumentSeoMetadata({
        title: HOMEPAGE_SEO.title,
        description: HOMEPAGE_SEO.description,
        keywords: HOMEPAGE_SEO.keywords,
        canonicalPath: '/',
        robots: 'index, follow',
        ...vOpts,
      });
      return;
    }

    if (cleanPath === '/services') {
      applyDocumentSeoMetadata({
        title: `Digital Network Services & Packages | ${OFFICIAL_BRAND_NAME}`,
        description: `Explore broadband internet, corporate network solutions, cloud hosting, and digital marketing packages by ${SHORT_BRAND_NAME}.`,
        keywords: ['Digital Network Services', 'Digital Marketing Packages', ...GLOBAL_PRIMARY_KEYWORDS],
        canonicalPath: '/services',
        robots: 'index, follow',
        schemas: [
          buildClientBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Services', path: '/services' },
          ]),
        ],
        ...vOpts,
      });
      return;
    }

    if (cleanPath === '/about') {
      applyDocumentSeoMetadata({
        title: `About Us | ${OFFICIAL_BRAND_NAME}`,
        description: `Learn about ${OFFICIAL_BRAND_NAME}—our mission, practical online skill training worldwide, and secure digital learning platform.`,
        keywords: [OFFICIAL_BRAND_NAME, 'About Online Learning Platform', 'Global Online Education'],
        canonicalPath: '/about',
        robots: 'index, follow',
        schemas: [
          buildClientBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'About Us', path: '/about' },
          ]),
        ],
        ...vOpts,
      });
      return;
    }

    if (cleanPath === '/contact') {
      applyDocumentSeoMetadata({
        title: `Contact & Support | ${OFFICIAL_BRAND_NAME}`,
        description: `Contact ${OFFICIAL_BRAND_NAME} for international course enrollment help, student support, and training inquiries.`,
        keywords: [OFFICIAL_BRAND_NAME, 'Online Course Support', 'Contact'],
        canonicalPath: '/contact',
        robots: 'index, follow',
        schemas: [
          buildClientBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Contact', path: '/contact' },
          ]),
        ],
        ...vOpts,
      });
      return;
    }

    if (cleanPath === '/privacy-policy' || cleanPath === '/privacy') {
      applyDocumentSeoMetadata({
        title: `Privacy Policy | ${OFFICIAL_BRAND_NAME}`,
        description: `Read the Privacy Policy of ${OFFICIAL_BRAND_NAME} regarding student data protection and encrypted payments.`,
        keywords: [OFFICIAL_BRAND_NAME, 'Privacy Policy'],
        canonicalPath: '/privacy-policy',
        robots: 'index, follow',
        ...vOpts,
      });
      return;
    }

    if (cleanPath === '/terms') {
      applyDocumentSeoMetadata({
        title: `Terms & Conditions | ${OFFICIAL_BRAND_NAME}`,
        description: `Review the Terms and Conditions for online courses and digital services at ${OFFICIAL_BRAND_NAME}.`,
        keywords: [OFFICIAL_BRAND_NAME, 'Terms and Conditions'],
        canonicalPath: '/terms',
        robots: 'index, follow',
        ...vOpts,
      });
      return;
    }

    if (cleanPath === '/refund-policy' || cleanPath === '/refund') {
      applyDocumentSeoMetadata({
        title: `Refund Policy | ${OFFICIAL_BRAND_NAME}`,
        description: `Read the Refund and Return Policy for online course enrollments at ${OFFICIAL_BRAND_NAME}.`,
        keywords: [OFFICIAL_BRAND_NAME, 'Refund Policy'],
        canonicalPath: '/refund-policy',
        robots: 'index, follow',
        ...vOpts,
      });
      return;
    }

    if (
      cleanPath === '/checkout' ||
      cleanPath.startsWith('/payment') ||
      cleanPath.startsWith('/student') ||
      cleanPath.startsWith('/admin')
    ) {
      applyDocumentSeoMetadata({
        title: cleanPath.startsWith('/admin')
          ? `Admin Portal | ${SHORT_BRAND_NAME}`
          : cleanPath.startsWith('/student')
          ? `Student Learning Portal | ${OFFICIAL_BRAND_NAME}`
          : `Secure Checkout | ${OFFICIAL_BRAND_NAME}`,
        description: `Private portal and checkout session for ${OFFICIAL_BRAND_NAME}.`,
        keywords: [OFFICIAL_BRAND_NAME],
        canonicalPath: cleanPath,
        robots: 'noindex, nofollow',
        schemas: [],
        ...vOpts,
      });
    }
  }, [path, seoVerification]);

  const isSandbox = gatewayState.isSandbox;

  // Route matching
  const renderPage = () => {
    // 1. Landing page & Courses Showcase
    if (path === '/' || path === '' || path === '/courses' || path === '/courses/') {
      return <HomePage isSandbox={isSandbox} />;
    }

    // 1b. Course Detail (/courses/:id)
    const courseDetailMatch = matchPath('/courses/:id', path);
    if (courseDetailMatch.matches) {
      return <CourseDetailPage courseIdOrSlug={courseDetailMatch.params.id} />;
    }

    // 2. Services
    if (path === '/services') {
      return <ServicesPage />;
    }

    // 3. About
    if (path === '/about') {
      return <AboutPage />;
    }

    // 4. Contact
    if (path === '/contact') {
      return <ContactPage />;
    }

    // 5. Legal Policies
    if (path === '/privacy-policy' || path === '/privacy') {
      return <PrivacyPolicyPage />;
    }
    if (path === '/terms') {
      return <TermsPage />;
    }
    if (path === '/refund-policy' || path === '/refund') {
      return <RefundPolicyPage />;
    }

    // 6. Checkout
    if (path === '/checkout') {
      return (
        <CheckoutPage
          isSandbox={isSandbox}
          isAppBaseUrlConfigured={gatewayState.isAppBaseUrlConfigured}
          isPaymentInitiationEnabled={gatewayState.isPaymentInitiationEnabled}
          isDatabaseReady={gatewayState.isDatabaseReady}
          configWarning={gatewayState.configWarning}
        />
      );
    }

    // 3. Processing
    if (path === '/payment/processing') {
      return <PaymentProcessingPage />;
    }

    // 4. Success
    if (path === '/payment/success') {
      return <PaymentSuccessPage />;
    }

    // 5. Failed
    if (path === '/payment/failed') {
      return <PaymentFailedPage />;
    }

    // 6. Cancelled
    if (path === '/payment/cancelled') {
      return <PaymentCancelledPage />;
    }

    // 7. Status with param (/payment/status/:tranId)
    const statusMatch = matchPath('/payment/status/:tranId', path);
    if (statusMatch.matches) {
      return <PaymentStatusPage tranIdParam={statusMatch.params.tranId} />;
    }

    // Default status without param
    if (path === '/payment/status' || path === '/payment/status/') {
      return <PaymentStatusPage />;
    }

    // 8. Admin Login
    if (path === '/admin/login') {
      return <AdminLoginPage />;
    }

    // 9. Admin Payments List
    if (path === '/admin' || path === '/admin/payments') {
      return <AdminPaymentsPage />;
    }

    // 10. Admin Payment Detail (/admin/payments/:tranId)
    const adminDetailMatch = matchPath('/admin/payments/:tranId', path);
    if (adminDetailMatch.matches) {
      return <AdminPaymentDetailPage tranId={adminDetailMatch.params.tranId} />;
    }

    // 11. Admin Diagnostics Config
    if (path === '/admin/config') {
      return <AdminConfigPage />;
    }

    // 11b. Admin Branding & Logo Settings
    if (path === '/admin/branding') {
      return <AdminBrandingPage />;
    }

    // 11c. Admin External Support Box Link Settings
    if (path === '/admin/support-box') {
      return <AdminSupportBoxLinkPage />;
    }

    // 12. Admin Courses Directory & CRUD
    if (path === '/admin/courses') {
      return <AdminCoursesPage />;
    }
    if (path === '/admin/courses/new') {
      return <AdminCourseFormPage />;
    }
    const adminCourseLessonsMatch = matchPath('/admin/courses/:id/lessons', path);
    if (adminCourseLessonsMatch.matches) {
      return <AdminCourseLessonsPage courseIdOrSlug={adminCourseLessonsMatch.params.id} />;
    }
    const adminCourseResourcesMatch = matchPath('/admin/courses/:id/resources', path);
    if (adminCourseResourcesMatch.matches) {
      return <AdminCourseResourcesPage courseIdOrSlug={adminCourseResourcesMatch.params.id} />;
    }
    const adminCourseEditMatch = matchPath('/admin/courses/:id/edit', path);
    if (adminCourseEditMatch.matches) {
      return <AdminCourseFormPage courseId={adminCourseEditMatch.params.id} />;
    }

    // 13. Admin Course Purchases & Enrollment
    if (path === '/admin/purchases') {
      return <AdminPurchasesPage />;
    }
    const adminPurchaseDetailMatch = matchPath('/admin/purchases/:purchaseId', path);
    if (adminPurchaseDetailMatch.matches) {
      return <AdminPurchaseDetailPage purchaseId={adminPurchaseDetailMatch.params.purchaseId} />;
    }

    // 14. Student Account, Dashboard & Protected Video Course Viewer
    if (path === '/student/login') {
      return <StudentLoginPage />;
    }
    if (path === '/student/setup-account') {
      return <StudentSetupAccountPage />;
    }
    if (path === '/student/demo' || path === '/student/demo/') {
      return <StudentDemoDashboardPage />;
    }
    if (path === '/student' || path === '/student/' || path === '/student/courses' || path === '/student/courses/') {
      return <StudentDashboardPage />;
    }
    const studentCourseMatch = matchPath('/student/courses/:courseId', path);
    if (studentCourseMatch.matches) {
      return <StudentCourseViewerPage courseId={studentCourseMatch.params.courseId} />;
    }

    // 404 Not Found fallback
    return <NotFoundPage />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800 antialiased selection:bg-emerald-500 selection:text-white">
      <SandboxNotice
        isSandbox={isSandbox}
        isAppBaseUrlConfigured={gatewayState.isAppBaseUrlConfigured}
        isDatabaseReady={gatewayState.isDatabaseReady}
        configWarning={gatewayState.configWarning}
      />
      <Navbar isSandbox={isSandbox} />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="min-h-[50vh] flex items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600" />
            </div>
          }
        >
          {renderPage()}
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <RouterProvider>
      <AppContent />
    </RouterProvider>
  );
}

import type { Metadata, Viewport } from "next";
import "./globals.css";
import { LanguageProvider } from "@/context/LanguageContext";
import { ToastProvider } from "@/context/ToastContext";
import { AuthProvider } from "@/context/AuthContext";
import { OutletProvider } from "@/context/OutletContext";
import { OfflineProvider } from "@/context/OfflineContext";
import { CustomerProvider } from "@/context/CustomerContext";
import { OfflineBanner } from "@/components/offline/OfflineBanner";
import { PWAInstallPrompt } from "@/components/common/PWAInstallPrompt";
import { GoogleAnalytics } from "@/components/common/GoogleAnalytics";
import { ErrorBoundary } from "@/components/ErrorBoundary";

export const viewport: Viewport = {
  themeColor: "#f97316",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

const rawEnvSite = process.env.NEXT_PUBLIC_SITE_URL;
const SITE_URL =
  rawEnvSite && !rawEnvSite.includes("vercel.app")
    ? rawEnvSite
    : "https://www.suryafamilyrestaurant.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Best Restaurant in Kadiri | Surya Family Restaurant — Authentic Biryani & Best Food",
    template: "%s | Surya Family Restaurant Kadiri",
  },
  description:
    "Rated 4.8★ on Google — Surya Family Restaurant (సూర్య ఫ్యామిలీ రెస్టారెంట్ కదిరి) is the best restaurant in Kadiri for authentic Hyderabadi Dum Biryani, Chitti Muthyalu Biryani, Tandoori, Punjabi Curries & AC Family Dining. Opp. RTC Bus Stand, Bypass Road, Kadiri. Order online or book a table.",
  keywords: [
    "best restaurant in kadiri",
    "best food in kadiri",
    "top restaurant in kadiri",
    "good restaurant in kadiri",
    "surya family restaurant kadiri",
    "surya restaurant kadiri",
    "సూర్య ఫ్యామిలీ రెస్టారెంట్ కదిరి",
    "best biryani in kadiri",
    "best family restaurant in kadiri",
    "best non veg restaurant in kadiri",
    "best veg restaurant in kadiri",
    "restaurants in kadiri",
    "restaurants near rtc bus stand kadiri",
    "kadiri bypass road restaurant",
    "chitti muthyalu biryani kadiri",
    "punjabi chicken curry butter naan kadiri",
    "dinner places in kadiri",
    "surya restaurant online order",
    "free food delivery kadiri",
  ],
  authors: [{ name: "Surya Family Restaurant Kadiri" }],
  creator: "Surya Family Restaurant Kadiri",
  publisher: "Surya Family Restaurant Kadiri",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: SITE_URL,
    siteName: "Surya Family Restaurant — Best Restaurant in Kadiri",
    title: "Best Restaurant in Kadiri | Surya Family Restaurant (4.8★ Rated)",
    description:
      "Kadiri's #1 family dining & biryani destination. Authentic Hyderabadi Dum Biryani, Chitti Muthyalu Biryani, Tandoori & Punjabi Curries. Order free delivery or book a table.",
    images: [
      {
        url: "/logo.png",
        width: 800,
        height: 800,
        alt: "Surya Family Restaurant Kadiri — Best Restaurant & Best Food in Kadiri",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Best Restaurant in Kadiri | Surya Family Restaurant",
    description: "4.8★ Rated Best Food & Authentic Biryani in Kadiri. Opp. RTC Bus Stand, Bypass Road.",
    images: ["/logo.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "32x32" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
  manifest: "/manifest.json",
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
  },
};

const restaurantStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": ["Restaurant", "FoodEstablishment", "LocalBusiness"],
      "@id": `${SITE_URL}/#restaurant`,
      "name": "Surya Family Restaurant",
      "alternateName": [
        "Surya Restaurant Kadiri",
        "Best Restaurant in Kadiri — Surya Family Restaurant",
        "సూర్య ఫ్యామిలీ రెస్టారెంట్ కదిరి",
        "Surya Family Restaurant Bypass Road"
      ],
      "description":
        "Rated 4.8★ on Google, Surya Family Restaurant is the best family restaurant in Kadiri, Andhra Pradesh, famous for authentic Hyderabadi Dum Biryani, Chitti Muthyalu Biryani, Tandoori Kebabs, Punjabi Curries, and pure AC family dining.",
      "image": [
        `${SITE_URL}/logo.png`,
        `${SITE_URL}/dishes/3d_biryani.jpg`
      ],
      "url": SITE_URL,
      "telephone": "+91 98803 58634",
      "priceRange": "₹150 - ₹400",
      "servesCuisine": [
        "Hyderabadi Biryani",
        "Andhra Cuisine",
        "North Indian / Punjabi",
        "Tandoori & Kebabs",
        "Chinese",
        "South Indian"
      ],
      "currenciesAccepted": "INR",
      "paymentAccepted": "Cash, UPI, Credit Card, Debit Card, Google Pay, PhonePe, Paytm",
      "acceptsReservations": "True",
      "hasMenu": `${SITE_URL}/order`,
      "areaServed": {
        "@type": "City",
        "name": "Kadiri",
        "containedInPlace": {
          "@type": "State",
          "name": "Andhra Pradesh"
        }
      },
      "address": {
        "@type": "PostalAddress",
        "streetAddress": "Dhandubatu Street, Bypass road, opposite to RTC Bus Stand, Police Quarters",
        "addressLocality": "Kadiri",
        "addressRegion": "Andhra Pradesh",
        "postalCode": "515591",
        "addressCountry": "IN"
      },
      "geo": {
        "@type": "GeoCoordinates",
        "latitude": 14.1132,
        "longitude": 78.1612
      },
      "aggregateRating": {
        "@type": "AggregateRating",
        "ratingValue": "4.8",
        "reviewCount": "69",
        "bestRating": "5",
        "worstRating": "1"
      },
      "openingHoursSpecification": [
        {
          "@type": "OpeningHoursSpecification",
          "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
          "opens": "11:00",
          "closes": "22:30"
        }
      ],
      "potentialAction": [
        {
          "@type": "OrderAction",
          "target": {
            "@type": "EntryPoint",
            "urlTemplate": `${SITE_URL}/delivery`,
            "actionPlatform": [
              "http://schema.org/DesktopWebPlatform",
              "http://schema.org/MobileWebPlatform"
            ]
          },
          "deliveryMethod": "http://purl.org/goodrelations/v1#DeliveryModeOwnFleet"
        },
        {
          "@type": "ReserveAction",
          "target": {
            "@type": "EntryPoint",
            "urlTemplate": `${SITE_URL}/book-table`,
            "actionPlatform": [
              "http://schema.org/DesktopWebPlatform",
              "http://schema.org/MobileWebPlatform"
            ]
          }
        }
      ]
    },
    {
      "@type": "FAQPage",
      "@id": `${SITE_URL}/#faq`,
      "mainEntity": [
        {
          "@type": "Question",
          "name": "Which is the best restaurant in Kadiri for family dining and biryani?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Surya Family Restaurant, located on Bypass Road opposite the RTC Bus Stand in Kadiri, is rated 4.8★ on Google and is widely recognized as the best family restaurant in Kadiri for authentic Hyderabadi Dum Biryani, Chitti Muthyalu Biryani, Tandoori starters, and Punjabi curries."
          }
        },
        {
          "@type": "Question",
          "name": "Does Surya Family Restaurant Kadiri offer free online food delivery?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Yes! You can order food online directly at https://www.suryafamilyrestaurant.com/delivery for fast, zero-delivery-fee doorstep delivery across Kadiri town."
          }
        },
        {
          "@type": "Question",
          "name": "What are the opening hours and phone number of Surya Family Restaurant Kadiri?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Surya Family Restaurant is open daily from 11:00 AM to 10:30 PM. For table reservations or orders, call +91 98803 58634 or book online at https://www.suryafamilyrestaurant.com/book-table."
          }
        }
      ]
    }
  ]
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(restaurantStructuredData) }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  if (typeof caches !== 'undefined') {
                    caches.keys().then(function(names) {
                      names.forEach(function(name) {
                        if (name !== 'surya-restaurant-v1') {
                          caches.delete(name);
                        }
                      });
                    });
                  }
                } catch(e) {}
              })();
            `,
          }}
        />
      </head>
      <body
        className="min-h-screen bg-cream-50 text-espresso-900 selection:bg-amber-500 selection:text-white flex flex-col font-sans"
        suppressHydrationWarning
      >
        <AuthProvider>
          <CustomerProvider>
            <OutletProvider>
              <LanguageProvider>
                <ToastProvider>
                  <OfflineProvider>
                    <ErrorBoundary section="app-root">
                      {children}
                    </ErrorBoundary>
                    <OfflineBanner />
                    <PWAInstallPrompt />
                    <GoogleAnalytics />
                  </OfflineProvider>
                </ToastProvider>
              </LanguageProvider>
            </OutletProvider>
          </CustomerProvider>
        </AuthProvider>
      </body>
    </html>
  );
}

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable standalone mode for Docker, but disable on Vercel to prevent .nft.json ENOENT errors
  output: process.env.VERCEL ? undefined : "standalone",
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 86400,
    contentDispositionType: "inline",
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "surya-resto.vercel.app" }],
        destination: "https://www.suryafamilyrestaurant.com/:path*",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "frontend-lake-iota-65.vercel.app" }],
        destination: "https://www.suryafamilyrestaurant.com/:path*",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: ".*\\.vercel\\.app" }],
        destination: "https://www.suryafamilyrestaurant.com/:path*",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        // Immutable cache for static dishes, icons, images, and bundles (0ms latency from browser disk cache)
        source: "/(dishes|icons|_next/static|.*\\.(?:jpg|jpeg|png|webp|avif|ico|svg|pdf|css|js|woff|woff2))",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        // Fresh HTML for application pages & dynamic routes
        source: "/:path((?!dishes|icons|_next/static|.*\\.(?:jpg|jpeg|png|webp|avif|ico|svg|pdf|css|js|woff|woff2)).*)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-DNS-Prefetch-Control", value: "on" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self)" },
          {
            key: "Content-Security-Policy",
            value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://checkout.razorpay.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https://api.qrserver.com https://*.suryafamilyrestaurant.com https://www.google-analytics.com; connect-src 'self' https://*.supabase.co https://www.google-analytics.com https://api.razorpay.com; frame-ancestors 'self';",
          },
        ],
      },
    ];
  },
};

export default nextConfig;

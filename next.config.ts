import type { NextConfig } from "next";

const API_ORIGIN =
  process.env.NEXT_PUBLIC_API_ORIGIN ??
  (process.env.NEXT_PUBLIC_API_URL
    ? new URL(process.env.NEXT_PUBLIC_API_URL).origin
    : "http://localhost:8080");
function normalizeOrigin(value: string): string {
  let origin = value;
  while (origin.endsWith("/")) {
    origin = origin.slice(0, -1);
  }
  return origin;
}
const WS_ORIGIN = API_ORIGIN.replace(/^http/, "ws");
const WSS_ORIGIN = API_ORIGIN.replace(/^http/, "wss");
const scriptPolicy = [
  "'self'",
  "'unsafe-inline'",
  ...(process.env.NODE_ENV === "development" ? ["'unsafe-eval'"] : []),
  "https://accounts.google.com",
  "https://connect.facebook.net",
  "https://js.stripe.com",
  "https://www.google.com",
  "https://www.gstatic.com",
].join(" ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      'camera=(self "https://app.shuftipro.com"), microphone=(self "https://app.shuftipro.com"), geolocation=(), interest-cohort=()',
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",

      `script-src ${scriptPolicy}`,
      "frame-src 'self' https://accounts.google.com https://www.facebook.com https://web.facebook.com https://js.stripe.com https://hooks.stripe.com https://www.google.com https://app.shuftipro.com https://*.shuftipro.com",
      `connect-src 'self' ${API_ORIGIN} ${WS_ORIGIN} ${WSS_ORIGIN} https://api.cloudinary.com https://res.cloudinary.com https://accounts.google.com https://graph.facebook.com https://api.stripe.com https://nominatim.openstreetmap.org`,
      "media-src 'self' https:",
      "worker-src 'self' blob:",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,

  images: {
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "cdn.dummyjson.com" },
      { protocol: "https", hostname: "upload.wikimedia.org" },
      { protocol: "https", hostname: "api.qrserver.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "platform-lookaside.fbsbx.com" },
    ],
    formats: ["image/avif", "image/webp"],
  },

  rewrites() {
    return [
      {
        source: "/.well-known/ucp",
        destination: `${normalizeOrigin(API_ORIGIN)}/.well-known/ucp`,
      },
    ];
  },

  async redirects() {
    return [
      {
        source: "/shops/:path*",
        destination: "/merchants/:path*",
        permanent: true,
      },
      {
        source: "/shops",
        destination: "/merchants",
        permanent: true,
      },
    ];
  },

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  typescript: {
    // BUG-016 closed (2026-10-15): `tsc --noEmit` is clean for all app
    // code (skills/.agents/.superdesign/db are tsconfig-excluded sandbox
    // dirs, not source). Type errors now fail the build in CI and Vercel.
    ignoreBuildErrors: false,
  },
  reactStrictMode: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  allowedDevOrigins: ["*.space-z.ai"],
  async redirects() {
    return [
      { source: "/aics-logo.svg", destination: "/aics-logo.png", permanent: true },
      { source: "/assets/student-id/id-front-template.png", destination: "/assets/student-id/id-front-template.webp", permanent: true },
    ]
  },
  async headers() {
    const publicImageCache = [{ key: "Cache-Control", value: "public, max-age=86400, s-maxage=86400" }]
    return [
      { source: "/aics-logo.png", headers: publicImageCache },
      { source: "/aics-campus.jpg", headers: publicImageCache },
      { source: "/assets/student-id/:image(id-front-template\\.webp|photo-placeholder\\.svg)", headers: publicImageCache },
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self)" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
    ]
  },
};

export default nextConfig;

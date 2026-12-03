import type { NextConfig } from "next";

/**
 * Security headers (audit H4). The staff app is never meant to be shown
 * inside another site, so framing is refused outright (stops a page
 * tricking a signed-in manager into clicking something). HSTS keeps
 * browsers on https. No full script policy yet: Next's own inline scripts
 * would need nonces first.
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  experimental: {
    // Logo and header photo uploads go through a server action; the 1MB
    // default turns away an ordinary phone photo.
    serverActions: { bodySizeLimit: "8mb" },
    // Railway's build cache mount doesn't survive between builds the way
    // Turbopack's persistent filesystem cache expects, and it corrupts
    // ("Invalid block type" / "Batch data restore failed" panics, exit
    // code 134) rather than just missing. Off is slower per-build but
    // deterministic, which matters far more on a deploy path.
    turbopackFileSystemCacheForBuild: false,
  },
};

export default nextConfig;

/** @type {import('next').NextConfig} */
const dev = process.env.NODE_ENV !== 'production';
// Content Security Policy. Next.js App Router emits inline bootstrap scripts, so
// script-src needs 'unsafe-inline' (no nonce middleware); everything else is
// restricted to the hosts the app actually talks to.
// Optional OSRM-compatible routing server (road distances for matching).
const routing = (() => {
  try {
    const u = process.env.NEXT_PUBLIC_ROUTING_URL;
    return u && u.startsWith('https://') ? ' ' + new URL(u).origin : '';
  } catch {
    return '';
  }
})();
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://*.supabase.co https://tiles.openfreemap.org",
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://tiles.openfreemap.org${routing}`,
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');
const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
];
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    // The original single-workspace routes now live under the isolated demo.
    return ['dashboard', 'inventory', 'requests', 'matching', 'compare', 'handoffs', 'audit'].map((p) => ({
      source: `/${p}`,
      destination: `/demo/${p}`,
      permanent: false,
    }));
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};
export default nextConfig;

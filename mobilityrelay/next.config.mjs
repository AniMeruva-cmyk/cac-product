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
// Supabase: only the configured project's origin (tighter than *.supabase.co,
// and works for a custom domain or a local test stack).
const supabase = (() => {
  try {
    const u = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname))) return null;
    return { http: u.origin, ws: u.origin.replace(/^http/, 'ws') };
  } catch {
    return null;
  }
})();
const sbHttp = supabase ? ' ' + supabase.http : '';
const sbWs = supabase ? ' ' + supabase.ws : '';
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  `img-src 'self' data: blob:${sbHttp} https://tiles.openfreemap.org`,
  `connect-src 'self'${sbHttp}${sbWs} https://tiles.openfreemap.org${routing}`,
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

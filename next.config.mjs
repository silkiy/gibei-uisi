import { SITE_FONTS } from './src/content/site-fonts.mjs';

/** @type {import('next').NextConfig} */
const nextConfig = {
  headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        // Browsers ignore HSTS over HTTP. Do not opt unrelated subdomains into it.
        { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
      ],
    }, ...SITE_FONTS.map(({ href }) => ({
      source: href,
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    }))];
  },
  // Preserve the actual authority for strict same-origin checks (including loopback hosts).
  skipProxyUrlNormalize: true,
  experimental: {
    agentUpgrade: 'security',
    // The proxy must not truncate approved 20 MiB files plus multipart overhead.
    // Asset routes enforce the smaller actual-byte limit before multipart parsing.
    proxyClientMaxBodySize: 21 * 1024 * 1024,
  },
};

export default nextConfig;

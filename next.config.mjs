/** @type {import('next').NextConfig} */
const nextConfig = {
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

import type { NextConfig } from 'next';
import { resolve } from 'node:path';

/** The numbers, names and the data contract come from the app (`../src/view`), so the repository is the root. */
const repo = resolve(import.meta.dirname, '..');
const database = process.env.TAPI_SUPABASE_URL ? new URL(process.env.TAPI_SUPABASE_URL) : null;

const config: NextConfig = {
  turbopack: { root: repo },
  outputFileTracingRoot: repo,
  outputFileTracingIncludes: { '/og/**': ['../src/view/assets/photos/*.{webp,avif}', './src/app/og/*.ttf'] },
  poweredByHeader: false,
  // The rules for whoever writes here are in the AGENTS.md of the repository.
  agentRules: false,
  reactStrictMode: true,
  images: {
    remotePatterns: database
      ? [{ protocol: database.protocol === 'http:' ? 'http' : 'https', hostname: database.hostname, port: database.port, pathname: '/storage/v1/object/public/**' }]
      : [],
    minimumCacheTTL: 86_400,
  },
  // The Content-Security-Policy is in proxy.ts: it carries a fresh nonce for every page.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
          },
        ],
      },
    ];
  },
  async redirects() {
    // The invitation to an evening is /p/ in the contract (`makeLink('room')`).
    return [
      { source: '/r/:code', destination: '/p/:code', permanent: true },
      { source: '/:locale(en|it)/r/:code', destination: '/:locale/p/:code', permanent: true },
    ];
  },
};

export default config;

import type { NextConfig } from 'next';
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';

initOpenNextCloudflareForDev();

// When building for Cloudflare Pages, stub out playwright-core so esbuild
// doesn't try to bundle the real package (which requires Node.js binaries).
const isCfBuild = process.env.CF_BUILD === '1';

const nextConfig: NextConfig = {
  typescript: { ignoreBuildErrors: true },
  experimental: { cpus: 2 },
  ...(isCfBuild ? {
    turbopack: {
      resolveAlias: {
        'playwright-core': './src/lib/_playwright-cf-stub.js',
        '@sparticuz/chromium-min': './src/lib/_playwright-cf-stub.js',
        'better-sqlite3': './src/lib/_playwright-cf-stub.js',
      },
    },
  } : {}),
  // Allow external images from news sources
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
    ],
  },
  // Put <title>, canonical, robots and hreflang in <head> for every request.
  // Streamed metadata lands at the end of <body>, where crawlers that read the
  // raw HTML ignore it; Google was choosing its own canonicals (?clang=1
  // duplicates, carissues.net for en.* pages). Pages are edge-cached, so the
  // cached copy must be crawler-safe whatever user agent rendered it.
  htmlLimitedBots: /.*/,
  // Compress output
  compress: true,
  // Production logging
  logging: {
    fetches: { fullUrl: false },
  },
};

export default nextConfig;

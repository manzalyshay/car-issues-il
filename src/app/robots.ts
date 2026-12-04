import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = (await headers()).get('host') ?? '';
  const isEn = host === 'carissues.net' || host === 'www.carissues.net' || host.startsWith('en.');
  const isNet = host === 'carissues.net' || host === 'www.carissues.net';
  // carissues.net lists its own sitemap of the old URLs (each 301s to en.carissues.co.il)
  const base = isNet ? 'https://carissues.net' : isEn ? 'https://en.carissues.co.il' : 'https://carissues.co.il';
  return {
    rules: { userAgent: '*', allow: '/' },
    // carissues.co.il also lists the Russian pilot sitemap
    sitemap: isEn ? `${base}/sitemap.xml` : [`${base}/sitemap.xml`, `${base}/sitemaps/ru.xml`],
  };
}

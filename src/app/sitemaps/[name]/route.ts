import { headers } from 'next/headers';
import { EN_CHILD_SITEMAPS, enChildSitemap, isEnHost, isLegacyNetHost, toLegacyNet, urlsetXml, xmlResponse, ruSitemapEntries, type EnChildSitemap } from '@/lib/sitemapData';

export const dynamic = 'force-dynamic';

/** Child sitemaps of the carissues.net sitemap index (/sitemaps/static.xml, makes.xml, models.xml, compare.xml). */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const child = name.replace(/\.xml$/, '') as EnChildSitemap;
  const host = (await headers()).get('host') ?? '';
  // carissues.co.il/sitemaps/ru.xml: the Russian pilot pages (listed in robots.txt)
  if (name === 'ru.xml' && !isEnHost(host)) return xmlResponse(urlsetXml(await ruSitemapEntries()));
  if (!isEnHost(host) || !name.endsWith('.xml') || !EN_CHILD_SITEMAPS.includes(child)) {
    return new Response('Not found', { status: 404 });
  }
  const entries = await enChildSitemap(child);
  return xmlResponse(urlsetXml(isLegacyNetHost(host) ? toLegacyNet(entries) : entries));
}

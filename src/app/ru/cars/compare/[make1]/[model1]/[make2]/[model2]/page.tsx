/**
 * Russian compare page: /ru/cars/compare/{make1}/{model1}/{make2}/{model2}, for any pair.
 * Pairs outside the indexing policy are noindex, as on the Hebrew page (lib/seoIndexing).
 * The page itself is the shared compare page (src/components/compare/ComparePageView.tsx)
 * in Russian; this route sets the Russian metadata, the 404 and the canonical redirect.
 */
import type { Metadata } from 'next';
import { permanentRedirect } from 'next/navigation';
import { getMakeBySlug, getModelBySlug } from '@/lib/carsDb';
import { getComparePolicy } from '@/lib/seoIndexing';
import { RU_COMPARE_PATHS } from '@/data/ru-compare-pairs';
import ComparePageView from '@/components/compare/ComparePageView';

export const revalidate = 3600;

interface Props { params: Promise<{ make1: string; model1: string; make2: string; model2: string }> }

const BASE = 'https://carissues.co.il';

function paths(make1: string, model1: string, make2: string, model2: string) {
  const [c1, c2] = [`${make1}/${model1}`, `${make2}/${model2}`].sort();
  const hePath = `/cars/compare/${c1}/${c2}`;
  return { c1, c2, hePath, ruPath: `/ru${hePath}`, isCanonical: `${make1}/${model1}` === c1 };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { make1, model1, make2, model2 } = await params;
  const { c1, c2, hePath, ruPath } = paths(make1, model1, make2, model2);
  const [mA, mB, modA, modB] = await Promise.all([
    getMakeBySlug(make1), getMakeBySlug(make2), getModelBySlug(make1, model1), getModelBySlug(make2, model2),
  ]);
  if (!mA || !mB || !modA || !modB) return { robots: { index: false, follow: true } };
  const nameA = `${mA.nameEn} ${modA.nameEn}`;
  const nameB = `${mB.nameEn} ${modB.nameEn}`;
  const url = `${BASE}${ruPath}`;
  const indexable = RU_COMPARE_PATHS.has(hePath) || await getComparePolicy().then((p) => p.isIndexable(c1, c2)).catch(() => true);
  return {
    title: { absolute: `${nameA} или ${nameB}: что лучше? Сравнение 2026 | CarIssues` },
    description: `${nameA} или ${nameB}? Сравнение для Израиля: цены по прайс-листу, расход, багажник, отзывы владельцев и отзывные кампании. Коротко о том, кому какой автомобиль подходит.`,
    robots: { index: indexable, follow: true },
    alternates: {
      canonical: url,
      languages: { 'he': `${BASE}${hePath}`, 'ru-IL': url, en: `https://en.carissues.co.il${hePath}`, 'x-default': `https://en.carissues.co.il${hePath}` },
    },
    openGraph: { title: `${nameA} или ${nameB}: что лучше?`, url, locale: 'ru_IL',
      // The English image: Latin car names, no Hebrew on a Russian share
      images: [{ url: `https://en.carissues.co.il${hePath}/opengraph-image`, width: 720, height: 378 }] },
  };
}

export default async function RuComparePage({ params }: Props) {
  const { make1, model1, make2, model2 } = await params;
  const { hePath, ruPath, isCanonical } = paths(make1, model1, make2, model2);
  if (!isCanonical) permanentRedirect(ruPath);
  return <ComparePageView make1={make1} model1={model1} make2={make2} model2={model2} locale="ru" />;
}

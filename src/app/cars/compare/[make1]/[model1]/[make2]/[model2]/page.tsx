import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getMakeBySlug, getModelBySlug } from '@/lib/carsDb';
import { getReviewsForModel } from '@/lib/reviewsDb';
import { getExpertReviews } from '@/lib/expertReviews';
import { getTrimSpecs } from '@/lib/trimSpecsDb';
import { getRecallsForPage } from '@/lib/recallsForPage';
import { subModels, subModelTrims, subModelRecalls, type SubModelSide } from '@/lib/compareSubModels';
import type { Recall } from '@/app/api/recalls/route';
import { compareSnippet, startingPriceOf, type CuratedPrice } from '@/lib/compareFacts';
import { getHostLocale, getBaseUrl } from '@/lib/hostLocale';
import { getComparePolicy } from '@/lib/seoIndexing';
import { RU_COMPARE_PATHS } from '@/data/ru-compare-pairs';
import ComparePageView from '@/components/compare/ComparePageView';

interface Props { params: Promise<{ make1: string; model1: string; make2: string; model2: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { make1, model1, make2, model2 } = await params;
  const [locale, mA, mB] = await Promise.all([getHostLocale(), getMakeBySlug(make1), getMakeBySlug(make2)]);
  if (!mA || !mB) return {};
  const [modA, modB] = await Promise.all([getModelBySlug(make1, model1), getModelBySlug(make2, model2)]);
  if (!modA || !modB) return {};
  const [c1, c2] = [`${make1}/${model1}`, `${make2}/${model2}`].sort();
  const isEn = locale === 'en';
  const base = getBaseUrl(locale);
  const canonical = `${base}/cars/compare/${c1}/${c2}`;
  const nameA = isEn ? `${mA.nameEn} ${modA.nameEn}` : `${mA.nameHe} ${modA.nameHe}`;
  const nameB = isEn ? `${mB.nameEn} ${modB.nameEn}` : `${mB.nameHe} ${modB.nameHe}`;

  // Snippet = the page's own concrete differences (price, fuel, recalls), not star ratings
  // from one or two reviews (see lib/compareFacts). Same data the page body renders.
  const [reviewsA, reviewsB, trimsA, trimsB, recallsA, recallsB, expertA, expertB, indexable] = await Promise.all([
    getReviewsForModel(make1, model1).catch(() => []),
    getReviewsForModel(make2, model2).catch(() => []),
    getTrimSpecs(make1, model1).catch(() => []),
    getTrimSpecs(make2, model2).catch(() => []),
    getRecallsForPage(mA.nameEn, modA.nameEn, modA.years, isEn ? 'en' : 'he').catch(() => []),
    getRecallsForPage(mB.nameEn, modB.nameEn, modB.years, isEn ? 'en' : 'he').catch(() => []),
    getExpertReviews(make1, model1).catch(() => []),
    getExpertReviews(make2, model2).catch(() => []),
    // Pairs outside the sitemap are noindex (same rule, see lib/seoIndexing).
    // Fail open so a D1 error never caches a stray noindex.
    getComparePolicy().then(p => p.isIndexable(c1, c2)).catch(() => true),
  ]);
  // Like-for-like sub-model pairs: the same versions and recall campaigns the page shows.
  const sub = subModels(make1, model1, make2, model2, trimsA, trimsB);
  const subA = sub.a, subB = sub.b;
  const side = (name: string, allTrims: typeof trimsA, allRecalls: Recall[], reviews: { rating: number }[], s: SubModelSide, curated: CuratedPrice) => {
    const trims = subModelTrims(allTrims, s);
    const recalls = subModelRecalls(allRecalls, s);
    return {
      name, trims, recalls: recalls.length, usRecalls: recalls.filter(r => r.source !== 'il').length, reviewCount: reviews.length,
      reviewAvg: reviews.length ? reviews.reduce((t, r) => t + r.rating, 0) / reviews.length : null,
      startingPrice: startingPriceOf(trims, curated, s.engineTypes != null),
    };
  };

  const title = isEn
    ? `${nameA} vs ${nameB}: Price, Fuel Economy & Problems (2026)`
    : `${nameA} מול ${nameB}: מחיר, צריכה ותקלות (2026)`;
  const description = compareSnippet(side(nameA, trimsA, recallsA, reviewsA, subA, expertA[0]?.curatedModelData), side(nameB, trimsB, recallsB, reviewsB, subB, expertB[0]?.curatedModelData), isEn);
  return {
    title,
    description,
    robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
    alternates: {
      canonical,
      languages: {
        he: `https://carissues.co.il/cars/compare/${c1}/${c2}`,
        // Russian pilot page exists for the 50 pairs in RU_COMPARE_PAIRS
        ...(RU_COMPARE_PATHS.has(`/cars/compare/${c1}/${c2}`) ? { 'ru-IL': `https://carissues.co.il/ru/cars/compare/${c1}/${c2}` } : {}),
        en: `https://en.carissues.co.il/cars/compare/${c1}/${c2}`,
        'x-default': `https://en.carissues.co.il/cars/compare/${c1}/${c2}`,
      },
    },
    // Share preview with both cars (./opengraph-image.tsx). Set explicitly: an `openGraph.images`
    // here would otherwise win over the file convention, and the layout's twitter image is generic.
    openGraph: { title, description, url: canonical, images: [{ url: `${canonical}/opengraph-image`, width: 720, height: 378, alt: title }] },
    twitter: { card: 'summary_large_image', title, description, images: [{ url: `${canonical}/opengraph-image`, alt: title }] },
  };
}

export const revalidate = 3600; // cache 1 hour


export default async function ComparePage({ params }: Props) {
  const { make1, model1, make2, model2 } = await params;

  // Block comparing a model to itself
  if (make1 === make2 && model1 === model2) {
    redirect(`/cars/${make1}/${model1}`);
  }

  // Enforce canonical slug order (alphabetical) to avoid duplicate pages
  const [c1, c2] = [`${make1}/${model1}`, `${make2}/${model2}`].sort();
  if (`${make1}/${model1}` !== c1) {
    redirect(`/cars/compare/${c1}/${c2}`);
  }

  return <ComparePageView make1={make1} model1={model1} make2={make2} model2={model2} locale={await getHostLocale()} />;
}

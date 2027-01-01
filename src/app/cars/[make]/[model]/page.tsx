import { getTr } from '@/lib/tr';
import type { Metadata } from 'next';
import { getMakeBySlug, getModelBySlug } from '@/lib/carsDb';
import { getReviewsForModel, getAverageRating } from '@/lib/reviewsDb';
import { getTrimSpecs } from '@/lib/trimSpecsDb';
import { getHostLocale, getBaseUrl } from '@/lib/hostLocale';
import { carShareImages } from '@/lib/ogShare';
import { englishModelTitle, hebrewModelTitle, ownerReviewsHe } from '@/lib/modelTitle';
import { getExpertReviews } from '@/lib/expertReviews';
import { fmtIlsEn, israelPriceFrom } from '@/lib/israelPrice';
import ModelPageView from './ModelPageView';

export const revalidate = 900; // cache 15 minutes

interface Props {
  params: Promise<{ make: string; model: string }>;
  searchParams: Promise<{ tab?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tr = await getTr();
  const { make: makeSlug, model: modelSlug } = await params;
  const [locale, make, model] = await Promise.all([
    getHostLocale(),
    getMakeBySlug(makeSlug),
    getModelBySlug(makeSlug, modelSlug),
  ]);
  if (!make || !model) return {};
  const base = getBaseUrl(locale);
  const url = `${base}/cars/${make.slug}/${model.slug}`;
  const [avgRating, reviews, trims] = await Promise.all([
    getAverageRating(makeSlug, modelSlug).catch(() => null),
    getReviewsForModel(makeSlug, modelSlug).catch(() => []),
    getTrimSpecs(makeSlug, modelSlug).catch(() => []),
  ]);
  // min-max, not first/last: car_models.years is not always sorted newest-first.
  const yearRange = model.years.length > 1
    ? `${Math.min(...model.years)}-${Math.max(...model.years)}`
    : model.years.length === 1 ? `${model.years[0]}` : '';
  const yearSuffix = yearRange ? ` ${yearRange}` : '';
  // Same photo the page itself shows as its default (getImagesForCar's first
  // result) - not the separate, independently-set leading_image_url field,
  // which can drift out of sync with what's actually displayed.
  const ogImages = await carShareImages({ makeSlug, modelSlug }, locale, `${make.nameEn} ${model.nameEn}`);

  if (locale === 'en') {
    const expert = await getExpertReviews(makeSlug, modelSlug).catch(() => []);
    const il = israelPriceFrom(expert[0]?.curatedModelData, trims);
    // Without an Israeli price the page has nothing local to promise: the general title below
    if (il) {
      const name = model.nameEn.toLowerCase().startsWith(make.nameEn.toLowerCase()) ? model.nameEn : `${make.nameEn} ${model.nameEn}`;
      const title = englishModelTitle(make.nameEn, model.nameEn);
      return {
        title: { absolute: title },
        description: `${name} price in Israel: from ${fmtIlsEn(il.price)}${il.year ? ` (${il.year} price list)` : ''}. Trims, common problems, recalls and reliability${avgRating ? `, owner rating ${avgRating.toFixed(1)}/5` : ''}.`.slice(0, 160),
        alternates: { canonical: url, languages: { he: `https://carissues.co.il/cars/${make.slug}/${model.slug}`, 'ru-IL': `https://carissues.co.il/ru/cars/${make.slug}/${model.slug}`, en: url, 'x-default': url } },
        openGraph: { title, description: `${name} in Israel: list price, owner reviews and common problems`, url, images: ogImages },
      };
    }
  }

  if (locale !== 'he') {
    const ratingStr = avgRating ? ` · ${avgRating.toFixed(1)}★` : '';
    // Search-facing title/description lead with the words people search for ("review",
    // "reliability", the current model year) rather than a small review count, and skip
    // the make when the model name already carries it ("Mazda3", not "Mazda Mazda3").
    const searchName = model.nameEn.toLowerCase().startsWith(make.nameEn.toLowerCase())
      ? model.nameEn
      : `${make.nameEn} ${model.nameEn}`;
    const latestYear = model.years.length > 0 ? Math.max(...model.years) : null;
    return {
      title: tr`${searchName} Reviews & Reliability${latestYear ? ` (${latestYear})` : ''} | Common Problems`,
      description: tr`${searchName} reliability and real owner reviews${yearRange ? ` (${yearRange})` : ''}: common problems, pros and cons${avgRating ? tr`. Average owner rating ${avgRating.toFixed(1)}/5` : ''}.`.slice(0, 160),
      alternates: { canonical: url, languages: { he: `https://carissues.co.il/cars/${make.slug}/${model.slug}`, 'ru-IL': `https://carissues.co.il/ru/cars/${make.slug}/${model.slug}`, en: `https://en.carissues.co.il/cars/${make.slug}/${model.slug}`, 'x-default': `https://en.carissues.co.il/cars/${make.slug}/${model.slug}` } },
      openGraph: {
        title: tr`${make.nameEn} ${model.nameEn}${ratingStr} | CarIssues`,
        description: tr`Owner reviews & common problems: ${make.nameEn} ${model.nameEn}${yearSuffix}`,
        url,
        images: ogImages,
      },
    };
  }

  const ratingStr = avgRating ? ` · ${avgRating.toFixed(1)}★` : '';
  const countStr = reviews.length > 0 ? ` · ${ownerReviewsHe(reviews.length)}` : '';
  const trimsWithPrice = trims.filter(t => t.priceIls);
  const minPrice = trimsWithPrice.length > 0 ? Math.min(...trimsWithPrice.map(t => t.priceIls!)) : null;
  const maxPrice = trimsWithPrice.length > 0 ? Math.max(...trimsWithPrice.map(t => t.priceIls!)) : null;
  const priceDesc = minPrice && maxPrice && minPrice !== maxPrice
    ? ` מחיר: ₪${Math.round(minPrice / 1000)}K-₪${Math.round(maxPrice / 1000)}K.`
    : minPrice ? ` מחיר מומלץ: ₪${minPrice.toLocaleString('he-IL')}.` : '';
  const nameHe = `${make.nameHe} ${model.nameHe} (${make.nameEn} ${model.nameEn})`;
  const ownersPart = reviews.length > 0
    ? ` ${ownerReviewsHe(reviews.length)}${avgRating ? `, דירוג ${avgRating.toFixed(1)}/5` : ''}.`
    : '';
  return {
    title: { absolute: hebrewModelTitle(make.nameHe, model.nameHe, make.nameEn, model.nameEn, minPrice != null) },
    description: `${nameHe}${yearRange ? `, שנים ${yearRange}` : ''}: בעיות נפוצות, יתרונות וחסרונות, ריקולים ואמינות.${priceDesc}${ownersPart}`.slice(0, 160),
    alternates: { canonical: url, languages: { he: `https://carissues.co.il/cars/${make.slug}/${model.slug}`, 'ru-IL': `https://carissues.co.il/ru/cars/${make.slug}/${model.slug}`, en: `https://en.carissues.co.il/cars/${make.slug}/${model.slug}`, 'x-default': `https://en.carissues.co.il/cars/${make.slug}/${model.slug}` } },
    openGraph: {
      title: `${make.nameHe} ${model.nameHe}${ratingStr}${countStr} | CarIssues IL`,
      description: `ביקורות ובעיות נפוצות: ${make.nameHe} ${model.nameHe}${yearSuffix}`,
      url,
      images: ogImages,
    },
  };
}

export default async function ModelPage({ params, searchParams }: Props) {
  const [{ make: makeSlug, model: modelSlug }, { tab: initialTab }] = await Promise.all([params, searchParams]);
  return <ModelPageView makeSlug={makeSlug} modelSlug={modelSlug} initialTab={initialTab} />;
}

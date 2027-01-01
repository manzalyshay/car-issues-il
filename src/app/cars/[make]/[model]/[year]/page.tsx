import { getTr } from '@/lib/tr';
import { trimNameEn } from '@/lib/trimLabels';
import type { Metadata } from 'next';
import Link from '@/components/LocaleLink';
import { notFound } from 'next/navigation';
import { getMakeBySlug, getModelBySlug, getCategoryLabel, getSimilarModels } from '@/lib/carsDb';
import { getHostLocale, getBaseUrl } from '@/lib/hostLocale';
import { uiStrings } from '@/lib/translationsAll';
import { getReviewsForModel } from '@/lib/reviewsDb';
import { getExpertReviews } from '@/lib/expertReviews';
import { getTrimSpecs, getReviewTrimsByYear } from '@/lib/trimSpecsDb';
import { getImportEstimate, importEstimateText } from '@/lib/importEstimate';
import EstimatedPrice from '@/components/EstimatedPrice';
import { getYearPageData } from '@/lib/yearPageData';
import { findCarModel } from '@/lib/sketchfab';
import { getImagesForYear } from '@/lib/carImages';
import { carShareImages } from '@/lib/ogShare';
import { getModelRepairCosts } from '@/lib/repairCostsDb';
import { getRecallsForPage } from '@/lib/recallsForPage';
import { isModelYearIndexable } from '@/lib/seoIndexing';
import { englishYearTitle, hebrewYearTitle, ownerReviewsHe } from '@/lib/modelTitle';
import { fmtIlsEn } from '@/lib/israelPrice';
import { getAiScore } from '@/lib/aiScore';
import { getProReviewScoreSets, scoreSetsForPageYear } from '@/lib/proReviewScores';
import SharePopup from '@/components/SharePopup';
import RecallsBadge from '@/components/RecallsBadge';
import HeroMedia from '@/components/HeroMedia';
import HeroYearPicker from '@/components/HeroYearPicker';
import CarSidebarLayout from '../CarSidebarLayout';
import KnownIssuesSection from '../KnownIssuesSection';
import { getKnownIssues } from '@/lib/knownIssuesDb';
import ModelReviewsSection from '../ModelReviewsSection';
import VerdictCard from '@/components/VerdictCard';
import RepairCostsSection from '@/components/RepairCostsSection';
import UsedPriceCard from '@/components/UsedPriceCard';
import { getUsedPrices } from '@/lib/usedPrices';
import RecallsBarChart from '@/components/RecallsBarChart';
import FollowButton from '@/components/FollowButton';
import WriteReviewButton from '@/components/WriteReviewButton';
import { ownerAggregateRating, ownerReviewsOnly } from '@/lib/ownerRating';

export const revalidate = 86400;

interface Props { params: Promise<{ make: string; model: string; year: string }> }

// New-car list prices below this are bad scraped data (e.g. monthly lease figures)
const MIN_PLAUSIBLE_PRICE_ILS = 20000;

function getPriceRange(trims: { priceIls?: number | null }[]): { minPrice: number | null; maxPrice: number | null } {
  const prices = trims
    .map(t => t.priceIls)
    .filter((p): p is number => typeof p === 'number' && p >= MIN_PLAUSIBLE_PRICE_ILS);
  if (prices.length === 0) return { minPrice: null, maxPrice: null };
  return { minPrice: Math.min(...prices), maxPrice: Math.max(...prices) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tr = await getTr();
  const { make: makeSlug, model: modelSlug, year } = await params;
  const [locale, make, model] = await Promise.all([
    getHostLocale(),
    getMakeBySlug(makeSlug),
    getModelBySlug(makeSlug, modelSlug),
  ]);
  if (!make || !model) return {};
  const yearNum = parseInt(year);
  const base = getBaseUrl(locale);
  const url = `${base}/cars/${make.slug}/${model.slug}/${year}`;

  const [allReviews, trims, metaExpertReviewsList, metaRecalls] = await Promise.all([
    getReviewsForModel(makeSlug, modelSlug).catch(() => []),
    getTrimSpecs(makeSlug, modelSlug, yearNum).catch(() => []),
    getExpertReviews(makeSlug, modelSlug).catch(() => []),
    // This year's recalls only, Israeli + US: US campaigns whose model years include it and
    // Israeli notices whose production window overlaps it.
    getRecallsForPage(make.nameEn, model.nameEn, [yearNum], locale).catch(() => []),
  ]);

  const metaExpertReview = Array.isArray(metaExpertReviewsList) ? (metaExpertReviewsList[0] ?? null) : null;

  const yearReviews = allReviews.filter(r => r.year === yearNum);
  const avgRating = yearReviews.length
    ? yearReviews.reduce((s, r) => s + r.rating, 0) / yearReviews.length
    : null;

  const { minPrice, maxPrice } = getPriceRange(trims);
  const priceDesc = minPrice && maxPrice && minPrice !== maxPrice
    ? ` מחיר ₪${Math.round(minPrice / 1000)}K–₪${Math.round(maxPrice / 1000)}K.`
    : minPrice ? ` מחיר מומלץ ₪${minPrice.toLocaleString('he-IL')}.` : '';
  const indexable = await isModelYearIndexable(makeSlug, modelSlug, yearNum, model.years ?? []);

  // Same photo YearHero itself shows as this year's default (getImagesForYear's
  // first result) - not the separate leading_image_url field, which is model-wide
  // and can be a different photo (even a different angle) than this year's pick.
  const ogImages = await carShareImages({ makeSlug, modelSlug, year: yearNum }, locale, `${make.nameEn} ${model.nameEn}`);

  if (locale !== 'he') {
    const ratingStr = avgRating ? ` ⭐ ${avgRating.toFixed(1)}` : '';
    const reviewPart = yearReviews.length > 0
      ? tr`${yearReviews.length} owner ${yearReviews.length === 1 ? tr('review') : tr('reviews')}${ratingStr}`
      : tr('Reviews & Reliability');
    const prosPart = metaExpertReview?.prosEn?.[0] ? tr` Pros: ${metaExpertReview.prosEn[0]}.` : '';
    const consPart = metaExpertReview?.consEn?.[0] ? tr` Cons: ${metaExpertReview.consEn[0]}.` : '';
    if (locale === 'en' && minPrice != null && trims.some(t => t.modelYear === yearNum)) {
      const name = model.nameEn.toLowerCase().startsWith(make.nameEn.toLowerCase()) ? model.nameEn : `${make.nameEn} ${model.nameEn}`;
      const title = englishYearTitle(make.nameEn, model.nameEn, yearNum);
      const price = maxPrice && maxPrice !== minPrice ? `${fmtIlsEn(minPrice)}-${fmtIlsEn(maxPrice)}` : fmtIlsEn(minPrice);
      const recalls = metaRecalls.length > 0 ? `, ${metaRecalls.length} recall${metaRecalls.length > 1 ? 's' : ''}` : '';
      return {
        title: { absolute: title },
        description: `${name} ${year} list price in Israel: ${price}. Trims and specs${recalls}, common problems and owner reviews.`.slice(0, 160),
        robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
        alternates: { canonical: url, languages: { he: `https://carissues.co.il/cars/${make.slug}/${model.slug}/${year}`, 'ru-IL': `https://carissues.co.il/ru/cars/${make.slug}/${model.slug}/${year}`, en: url, 'x-default': url } },
        openGraph: { title, description: `${name} ${year} in Israel: list prices, trims and common problems`, url, images: ogImages },
      };
    }
    const recallPart = metaRecalls.length > 0 ? tr` ${metaRecalls.length} recall${metaRecalls.length > 1 ? 's' : ''}.` : '';
    return {
      title: tr`${make.nameEn} ${model.nameEn} ${year} - ${reviewPart} | Specs & Price`,
      description: tr`${yearReviews.length > 0 ? tr`${yearReviews.length} real owner ${yearReviews.length === 1 ? tr('review') : tr('reviews')}` : tr('Real owner reviews')} for the ${make.nameEn} ${model.nameEn} ${year}${avgRating ? tr`. Average rating ${avgRating.toFixed(1)}/5` : ''}.${prosPart}${consPart}${recallPart} Common problems and reliability.`.slice(0, 160),
      robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
      alternates: { canonical: url, languages: { he: `https://carissues.co.il/cars/${make.slug}/${model.slug}/${year}`, 'ru-IL': `https://carissues.co.il/ru/cars/${make.slug}/${model.slug}/${year}`, en: `https://en.carissues.co.il/cars/${make.slug}/${model.slug}/${year}`, 'x-default': `https://en.carissues.co.il/cars/${make.slug}/${model.slug}/${year}` } },
      openGraph: { title: tr`${make.nameEn} ${model.nameEn} ${year} | CarIssues`, description: tr`Owner reviews & reliability - ${make.nameEn} ${model.nameEn} ${year}`, url, images: ogImages },
    };
  }

  const ratingStr = avgRating ? ` ⭐ ${avgRating.toFixed(1)}` : '';
  const ownersPart = yearReviews.length > 0
    ? ` ${ownerReviewsHe(yearReviews.length)}${avgRating ? `, דירוג ${avgRating.toFixed(1)}/5` : ''}.`
    : '';
  const recallPartHe = metaRecalls.length > 0 ? ` ${metaRecalls.length === 1 ? 'ריקול אחד' : `${metaRecalls.length} ריקולים`}.` : '';
  return {
    title: { absolute: hebrewYearTitle(make.nameHe, model.nameHe, make.nameEn, model.nameEn, yearNum, minPrice, maxPrice) },
    description: `${make.nameHe} ${model.nameHe} ${year} (${make.nameEn} ${model.nameEn}):${priceDesc || ' מפרט ומחיר.'}${ownersPart}${recallPartHe} יתרונות, חסרונות, בעיות נפוצות ואמינות.`.slice(0, 160),
    robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
    alternates: { canonical: url, languages: { he: `https://carissues.co.il/cars/${make.slug}/${model.slug}/${year}`, 'ru-IL': `https://carissues.co.il/ru/cars/${make.slug}/${model.slug}/${year}`, en: `https://en.carissues.co.il/cars/${make.slug}/${model.slug}/${year}`, 'x-default': `https://en.carissues.co.il/cars/${make.slug}/${model.slug}/${year}` } },
    openGraph: { title: `${make.nameHe} ${model.nameHe} ${year}${ratingStr} | CarIssues IL`, description: `ביקורות ואמינות - ${make.nameHe} ${model.nameHe} ${year}`, url, images: ogImages },
  };
}

export default async function CarYearPage({ params }: Props) {
  const tr = await getTr();
  const { make: makeSlug, model: modelSlug, year } = await params;
  const [locale, make, model] = await Promise.all([
    getHostLocale(), getMakeBySlug(makeSlug), getModelBySlug(makeSlug, modelSlug),
  ]);
  if (!make) notFound();
  if (!model) notFound();

  const yearNum = parseInt(year);
  if (!model.years.includes(yearNum)) notFound();

  const [allReviews, expertReviewsList, sketchfabModel, similarModels, carImages, modelRepairCosts, trimSpecs, aiScore, allProReviewScoreSets] = await Promise.all([
    getReviewsForModel(makeSlug, modelSlug).catch(() => []),
    getExpertReviews(makeSlug, modelSlug).catch(() => []),
    findCarModel(makeSlug, modelSlug, yearNum).catch(() => null),
    getSimilarModels(makeSlug, modelSlug, model.category, 4).catch(() => []),
    getImagesForYear(makeSlug, modelSlug, yearNum).catch(() => []),
    getModelRepairCosts(makeSlug, modelSlug).catch(() => []),
    getTrimSpecs(makeSlug, modelSlug, yearNum).catch(() => []),
    getAiScore(makeSlug, modelSlug).catch(() => null),
    getProReviewScoreSets(makeSlug, modelSlug).catch(() => null),
  ]);
  const knownIssues = await getKnownIssues(makeSlug, modelSlug, 40).catch(() => []);
  const usedPrices = await getUsedPrices(makeSlug, modelSlug, yearNum);
  const yearData = await getYearPageData(makeSlug, modelSlug, yearNum, locale, model.years.length ? Math.max(...model.years) : null).catch(() => null);
  const proReviewScoreSets = allProReviewScoreSets ? scoreSetsForPageYear(allProReviewScoreSets, yearNum, model.years.length ? Math.max(...model.years) : null) : null;
  const { minPrice: schemaMinPrice, maxPrice: schemaMaxPrice } = getPriceRange(trimSpecs);

  const expertReview = Array.isArray(expertReviewsList) ? (expertReviewsList[0] ?? null) : null;

  // Personal-import estimate (marked "*", never a list price), as on the model page:
  // only for the newest model year of a model with no Israeli list price.
  const curatedModelData = expertReview?.curatedModelData ?? null;
  const latestYear = model.years.length ? Math.max(...model.years) : null;
  const hasListPrice = curatedModelData?.on_sale_il !== false && (
    trimSpecs.some(t => (t.priceIls ?? 0) > 0)
    || (yearData?.trims ?? []).some(t => (t.priceIls ?? 0) > 0)
    || typeof curatedModelData?.price_from_ils === 'number');
  const importEstimate = hasListPrice || (latestYear !== null && yearNum < latestYear)
    ? null : await getImportEstimate(makeSlug, modelSlug).catch(() => null);
  const importEstimateUi = importEstimate ? importEstimateText(importEstimate, locale === 'he', tr) : null;
  // This model year's Israeli list price ("from"), shown in the hero whenever there is one.
  const yearPrices = (yearData?.trims ?? []).map(t => t.priceIls ?? 0).filter(p => p >= 20_000);
  const yearPriceFrom = curatedModelData?.on_sale_il !== false && yearPrices.length ? Math.min(...yearPrices) : null;

  // Year-specific stats for the hero - model page shows all-time avg
  const yearReviews = allReviews.filter(r => r.year === yearNum);
  const avgRating = yearReviews.length
    ? yearReviews.reduce((s, r) => s + r.rating, 0) / yearReviews.length
    : null;
  // JSON-LD stars: real owner reviews of this year only
  const schemaYearReviews = ownerReviewsOnly(yearReviews);
  const schemaYearRating = ownerAggregateRating(yearReviews);
  // All-time avg for VerdictCard (consistent with model page)
  const allAvgRating = allReviews.length
    ? allReviews.reduce((s, r) => s + r.rating, 0) / allReviews.length
    : null;

  const isEn = locale !== 'he';
  const base = getBaseUrl(locale);
  const cp = uiStrings(locale).carPage;
  const makeName = isEn ? make.nameEn : make.nameHe;
  const modelName = isEn ? model.nameEn : model.nameHe;
  // Client component props are serialized into the page HTML regardless of what's
  // actually rendered - never ship Hebrew-only fields to the English site.
  const makeNameHeForClient = isEn ? '' : make.nameHe;
  const modelNameHeForClient = isEn ? '' : model.nameHe;
  const safetyHeForClient = locale === 'en' ? null : expertReview?.safetyHe;
  const techComfortHeForClient = locale === 'en' ? null : expertReview?.techComfortHe;
  // ReviewList already hides Hebrew-only reviews on EN (no bodyEn) and shows the
  // translated text/an anonymized author - but the raw Hebrew title/body/author
  // still rode along in the client payload regardless. Strip it at the source.
  // Trims per model year for the review form (a 2019 owner sees only 2019 versions).
  const reviewTrimsByYear = isEn ? undefined : await getReviewTrimsByYear(makeSlug, modelSlug);
  const reviewsForClient = isEn
    ? allReviews.filter(r => r.bodyEn).map(r => ({
        ...r,
        title: r.titleEn ?? '',
        body: r.bodyEn ?? '',
        authorName: /[֐-׿]/.test(r.authorName) ? tr('Anonymous') : r.authorName,
        subModel: r.subModel && /[֐-׿]/.test(r.subModel) ? undefined : r.subModel,
      }))
    : allReviews;

  // 3D relevance: if year_from/year_to set, the lookup already returned the right model;
  // fall back to name-based year check for legacy entries without year range
  const relevantSketchfabModel = (() => {
    if (!sketchfabModel) return null;
    if (sketchfabModel.yearFrom != null) return sketchfabModel; // year-aware lookup handled it
    const m = sketchfabModel.name.match(/\b(19|20)\d{2}\b/);
    if (!m) return sketchfabModel;
    const fab3dYear = parseInt(m[0]);
    if (fab3dYear < yearNum - 12) return null;
    return sketchfabModel;
  })();

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh' }}>

      {/* ── MODEL HERO - same dark navy as model page ── */}
      <section style={{
        position: 'relative',
        background: 'linear-gradient(180deg,#0d1b2f,#12294a)',
        color: '#fff',
        padding: '8px clamp(16px,3vw,32px) 14px',
        overflow: 'hidden',
      }}>
        <div aria-hidden style={{ position: 'absolute', inset: 0, opacity: .5, background: 'radial-gradient(60% 70% at 82% 0%, rgba(23,64,143,.9), transparent 70%)', pointerEvents: 'none' }} />
        <div style={{ position: 'relative', maxWidth: 1280, margin: '0 auto' }}>

          {/* Breadcrumb */}
          <nav style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: '#9db1d4', paddingBottom: 8, flexWrap: 'wrap', direction: isEn ? 'ltr' : 'rtl' }}>
            <Link href="/" style={{ color: '#9db1d4', textDecoration: 'none' }}>{uiStrings(locale).carsPage.home}</Link>
            <span>›</span>
            <Link href="/cars" style={{ color: '#9db1d4', textDecoration: 'none' }}>{uiStrings(locale).carsPage.makes}</Link>
            <span>›</span>
            <Link href={`/cars/${make.slug}`} style={{ color: '#9db1d4', textDecoration: 'none' }}>{makeName}</Link>
            <span>›</span>
            <Link href={`/cars/${make.slug}/${model.slug}`} style={{ color: '#9db1d4', textDecoration: 'none' }}>{modelName}</Link>
            <span>›</span>
            <span style={{ color: '#fff', fontWeight: 600 }}>{year}</span>
          </nav>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 'clamp(14px,2vw,26px)', alignItems: 'center' }}>

            {/* Info column */}
            <div>
              <div style={{ fontSize: 12.5, color: '#9db1d4', fontWeight: 600 }}>
                {year} · {getCategoryLabel(model.category, locale)} · {uiStrings(locale).carsPage.countryNames[make.country] ?? make.country}
              </div>
              <h1 style={{ fontFamily: 'Heebo,sans-serif', fontWeight: 900, fontSize: 'clamp(21px,2.2vw,30px)', lineHeight: 1.1, letterSpacing: '-.04em', margin: '4px 0 2px', color: '#fff' }}>
                {isEn ? `${make.nameEn} ${model.nameEn} ${year}` : `${make.nameHe} ${model.nameHe} ${year}`}
              </h1>
              {!isEn && <div style={{ fontSize: 13.5, color: '#9db1d4' }}>{make.nameEn} {model.nameEn} {year}</div>}

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 9, flexWrap: 'wrap' }}>
                {avgRating !== null && (
                  <span style={{ display: 'flex', alignItems: 'baseline', gap: 3 }}>
                    <span style={{ fontFamily: 'Heebo,sans-serif', fontWeight: 900, fontSize: 27, letterSpacing: '-.05em', lineHeight: 1, color: '#fff' }}>
                      {(avgRating * 2).toFixed(1)}
                    </span>
                    <span style={{ fontSize: 12.5, color: '#9db1d4', fontWeight: 700 }}>/10</span>
                  </span>
                )}
                {avgRating !== null && avgRating >= 4 && (
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#0d1b2f', background: '#3ddc84', padding: '4px 11px', borderRadius: 999 }}>
                    {isEn ? tr('Recommended') : 'מומלץ'}
                  </span>
                )}
                {yearReviews.length > 0 && (
                  <span style={{ fontSize: 12.5, color: '#9db1d4' }}>
                    {isEn ? tr`${yearReviews.length} owner ${yearReviews.length === 1 ? tr('review') : tr('reviews')} (${year})` : `${yearReviews.length} ביקורות בעלים (${year})`}
                  </span>
                )}
                <RecallsBadge makeEn={make.nameEn} modelEn={model.nameEn} year={yearNum} />
              </div>

              {yearPriceFrom !== null && (
                <div style={{ fontSize: 14, color: '#aab6d4', marginTop: 8 }}>
                  {isEn ? tr`Price in ${year}: from ` : `מחיר ${year}: החל מ-`}
                  <span style={{ color: '#fff', fontWeight: 700 }}>{`${yearPriceFrom.toLocaleString('he-IL')} ₪`}</span>
                  {yearData?.trimsUndated && <span style={{ fontSize: 11, opacity: 0.7 }}>{isEn ? tr(' (current price list)') : ' (מחירון נוכחי)'}</span>}
                </div>
              )}

              {importEstimateUi && (
                <div style={{ fontSize: 14, color: '#aab6d4', marginTop: 8 }}>
                  {isEn ? tr('Estimated personal import: ') : 'הערכה ליבוא אישי: '}
                  <EstimatedPrice label={importEstimateUi.label} title={importEstimateUi.title} lines={importEstimateUi.lines}
                    source={importEstimateUi.source} style={{ color: '#fff', fontWeight: 700 }} />
                </div>
              )}

              {/* Year picker - segmented control (desktop only; mobile gets the strip under the hero) */}
              <div style={{ marginTop: 14 }}>
                <HeroYearPicker years={model.years} makeSlug={make.slug} modelSlug={model.slug} selected={yearNum} variant="hero" locale={locale} />
              </div>

              <div className="hero-actions" style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                <WriteReviewButton />
                <FollowButton makeSlug={make.slug} modelSlug={model.slug} isEn={isEn} dark />
                <Link
                  href={`/cars/compare?car1=${make.slug}/${model.slug}`}
                  style={{ height: 48, padding: '0 18px', border: '1px solid #3a4c78', borderRadius: 12, background: 'transparent', color: '#fff', fontWeight: 700, fontSize: 15, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', boxSizing: 'border-box' }}
                >
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 3h5v5M21 3l-7 7M8 21H3v-5M3 21l7-7" /></svg>
                  {isEn ? tr('Compare') : 'השוואה'}
                </Link>
                <SharePopup title={`${makeName} ${modelName} ${year} - ${cp.shareTitle}`} url={`${base}/cars/${make.slug}/${model.slug}/${year}`} dark iconOnly />
              </div>
            </div>

            {/* Hero media */}
            <HeroMedia
              images={carImages}
              sketchfabModel={relevantSketchfabModel}
              makeSlug={make.slug}
              modelSlug={model.slug}
              makeNameEn={make.nameEn}
              modelNameEn={model.nameEn}
              yearRange={year}
              categoryLabel={getCategoryLabel(model.category, locale)}
            />
          </div>
        </div>
      </section>

      {/* Year picker - scrolling pills under the hero (mobile only) */}
      <HeroYearPicker years={model.years} makeSlug={make.slug} modelSlug={model.slug} selected={yearNum} variant="strip" locale={locale} />

      {/* ── SIDEBAR + CONTENT ── */}
      <CarSidebarLayout
        makeSlug={makeSlug}
        modelSlug={modelSlug}
        makeNameHe={makeNameHeForClient}
        modelNameHe={modelNameHeForClient}
        makeNameEn={make.nameEn}
        modelNameEn={model.nameEn}
        makeEn={make.nameEn}
        modelEn={model.nameEn}
        modelYears={model.years}
        defaultYear={yearNum}
        hasSpecs={trimSpecs.length > 0}
        hasTrimEquipment={trimSpecs.some(trim => trim.features.length > 0)}
        hasImages={carImages.length > 0 || relevantSketchfabModel !== null}
        hasRepairCosts={modelRepairCosts.length > 0}
        sketchfabModel={relevantSketchfabModel}
        year={yearNum}
        issuesTop={knownIssues.length > 0
          ? <KnownIssuesSection issues={knownIssues} makeName={makeName} modelName={modelName} isEn={isEn} year={yearNum} />
          : undefined}
        safetyHe={safetyHeForClient}
        techComfortHe={techComfortHeForClient}
      >
        {/* ── "<model> <year>" summary: Israeli price per trim, changes vs last year,
             previous generation's known problems - each part only when we have the data ── */}
        {yearData && (() => {
          const priced = yearData.trims.filter(t => t.priceIls != null);
          const ch = yearData.changes;
          const showChanges = ch && (ch.added.length || ch.dropped.length || ch.priceChanges.length);
          if (!priced.length && !showChanges && !yearData.prevGen) return null;
          const ils = (n: number) => `₪${n.toLocaleString(isEn ? tr('en-US') : 'he-IL')}`;
          const h2: React.CSSProperties = { fontSize: '1rem', fontWeight: 800, margin: '0 0 8px' };
          return (
            <section className="card" style={{ padding: '16px 18px', marginBottom: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
              {priced.length > 0 && (
                <div>
                  <h2 style={h2}>{isEn ? tr`${make.nameEn} ${model.nameEn} ${year} list prices in Israel` : `מחירון ${make.nameHe} ${model.nameHe} ${year} בישראל`}</h2>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                      <thead>
                        <tr style={{ textAlign: 'start', color: 'var(--text-muted)' }}>
                          <th style={{ textAlign: 'start', padding: '4px 6px' }}>{isEn ? tr('Trim') : 'גרסה'}</th>
                          <th style={{ textAlign: 'start', padding: '4px 6px' }}>{isEn ? tr('hp') : 'כ"ס'}</th>
                          <th style={{ textAlign: 'start', padding: '4px 6px' }}>{isEn ? tr('List price') : 'מחיר מחירון'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {priced.map(t => (
                          <tr key={t.name} style={{ borderTop: '1px solid var(--border)' }}>
                            <td style={{ padding: '6px', fontWeight: 600 }}>{isEn ? trimNameEn(t.name) : t.name}</td>
                            <td style={{ padding: '6px' }}>{t.hp ?? '-'}</td>
                            <td style={{ padding: '6px', fontWeight: 700 }}>{ils(t.priceIls!)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '6px 0 0' }}>{isEn
                    ? (yearData.trimsUndated
                      ? tr('From the importer\'s current price list on file. The actual price can change.')
                      : tr`From the importer's ${year} price list on file. The actual price can change.`)
                    : yearData.trimsUndated
                    ? 'לפי מחירון היבואן הנוכחי שבמאגר האתר. המחיר בפועל יכול להשתנות.'
                    : `לפי מחירון היבואן שבמאגר האתר לשנת ${year}. המחיר בפועל יכול להשתנות.`}</p>
                </div>
              )}
              {showChanges && ch && (
                <div>
                  <h2 style={h2}>{isEn ? tr`What changed vs ${ch.prevYear}` : `מה השתנה לעומת ${ch.prevYear}`}</h2>
                  <ul style={{ margin: 0, paddingInlineStart: 18, fontSize: '0.86rem', lineHeight: 1.7 }}>
                    {ch.added.length > 0 && <li>{isEn ? tr('New trims: ') : 'גרסאות חדשות: '}{ch.added.map((n) => (isEn ? trimNameEn(n) : n)).join(', ')}</li>}
                    {ch.dropped.length > 0 && <li>{isEn ? tr('Trims no longer listed: ') : 'גרסאות שירדו מהמחירון: '}{ch.dropped.map((n) => (isEn ? trimNameEn(n) : n)).join(', ')}</li>}
                    {ch.priceChanges.map(pc => (
                      <li key={pc.name}>{isEn ? `${trimNameEn(pc.name)}: ${ils(pc.from)} → ${ils(pc.to)}` : `${pc.name}: ${ils(pc.from)} ← ${ils(pc.to)} (${pc.to > pc.from ? 'עלייה' : 'ירידה'} של ${ils(Math.abs(pc.to - pc.from))})`}</li>
                    ))}
                  </ul>
                </div>
              )}
              {yearData.prevGen && (
                <div>
                  <h2 style={h2}>{isEn
                    ? tr`Known problems of the previous generation (${yearData.prevGen.fromYear}-${yearData.prevGen.toYear})`
                    : `בעיות מוכרות בדור הקודם (${yearData.prevGen.fromYear}-${yearData.prevGen.toYear})`}</h2>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 6px' }}>{isEn
                    ? tr`The current generation starts in ${yearData.prevGen.genStart}. Owner reports for earlier model years:`
                    : `הדור הנוכחי מתחיל ב-${yearData.prevGen.genStart}. דיווחי בעלים על שנות דגם קודמות:`}</p>
                  <ul style={{ margin: 0, paddingInlineStart: 18, fontSize: '0.86rem', lineHeight: 1.7 }}>
                    {yearData.prevGen.items.map(it => <li key={it}>{it}</li>)}
                  </ul>
                  <Link href={`/cars/${make.slug}/${model.slug}/issues`} style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent)', textDecoration: 'none' }}>
                    {isEn ? tr('All common problems →') : 'כל הבעיות הנפוצות ←'}
                  </Link>
                </div>
              )}
            </section>
          );
        })()}

        {/* ── Owner reviews - pre-filtered to this year ── */}
        <div id="reviews" style={{ paddingTop: 0 }}>
          <ModelReviewsSection
            makeSlug={makeSlug}
            modelSlug={modelSlug}
            years={model.years}
            trims={isEn ? undefined : model.trims}
            trimsByYear={isEn ? undefined : reviewTrimsByYear}
            initialReviews={reviewsForClient}
            initialYear={yearNum}
          />
        </div>

        {/* ── AI Verdict Card ── */}
        <div style={{ marginTop: 28 }}>
          <div style={{ fontSize: 12, color: '#8595a6', background: '#f0f4f8', border: '1px solid #dde3ea', borderRadius: 8, padding: '6px 12px', marginBottom: 10, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span>ℹ️</span>
            <span>{isEn ? tr`AI summary covers the full ${make.nameEn} ${model.nameEn} model range, not ${year} only.` : `סיכום ה-AI מתייחס לדגם ${make.nameHe} ${model.nameHe} בכלל, לא רק לשנת ${year}.`}</span>
          </div>
          <VerdictCard
            expertReview={expertReview as Parameters<typeof VerdictCard>[0]['expertReview']}
            repairCosts={modelRepairCosts}
            trimSpecs={trimSpecs}
            makeSlug={makeSlug}
            modelSlug={modelSlug}
            makeNameHe={make.nameHe}
            modelNameHe={model.nameHe}
            makeNameEn={make.nameEn}
            modelNameEn={model.nameEn}
            isEn={isEn}
            avgRating={allAvgRating}
            reviewCount={allReviews.length}
            aiScore={aiScore}
            proReviewScoreSets={proReviewScoreSets}
          />
        </div>

        {/* ── Used asking price + recalls bar chart ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 480px))', gap: 16, marginTop: 40, marginBottom: 28 }}>
          <UsedPriceCard prices={usedPrices} />
          <RecallsBarChart
            makeEn={make.nameEn}
            modelEn={model.nameEn}
            years={model.years}
            isEn={isEn}
          />
        </div>

        {/* ── Repair costs ── */}
        <div id="repair" />
        <RepairCostsSection
          makeSlug={makeSlug}
          modelSlug={modelSlug}
          makeNameHe={make.nameHe}
          modelNameHe={model.nameHe}
          makeNameEn={make.nameEn}
          modelNameEn={model.nameEn}
          category={model.category}
        />

        {/* Similar models */}
        {similarModels.length > 0 && (
          <section style={{ marginTop: 40, paddingTop: 28, borderTop: '1px solid var(--border)' }}>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: 16 }}>
              {cp.similarModels}
            </h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
              {similarModels.map(({ makeSlug: ms, makeNameHe, makeNameEn, model: m }) => (
                <Link
                  key={`browse-${ms}/${m.slug}`}
                  href={`/cars/${ms}/${m.slug}`}
                  style={{ padding: '7px 14px', borderRadius: 20, fontSize: '0.85rem', background: 'var(--surface-2)', color: 'var(--text)', textDecoration: 'none', border: '1px solid var(--border)', whiteSpace: 'nowrap' }}
                >
                  {isEn ? `${makeNameEn} ${m.nameEn}` : `${makeNameHe} ${m.nameHe}`}
                </Link>
              ))}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 8, fontWeight: 600 }}>
              {cp.compareWith} {makeName} {modelName} {cp.compareVs}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {similarModels.slice(0, 6).map(({ makeSlug: ms, makeNameHe, makeNameEn, model: m }) => {
                const [s1, s2] = [`${makeSlug}/${modelSlug}`, `${ms}/${m.slug}`].sort();
                return (
                  <Link
                    key={`cmp-${ms}/${m.slug}`}
                    href={`/cars/compare/${s1}/${s2}`}
                    style={{ padding: '6px 12px', borderRadius: 20, fontSize: '0.8rem', background: 'transparent', color: 'var(--accent)', textDecoration: 'none', border: '1px solid var(--accent)', whiteSpace: 'nowrap' }}
                  >
                    {isEn ? `${makeNameEn} ${m.nameEn}` : `${makeNameHe} ${m.nameHe}`}
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* JSON-LD */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@graph': [
                // Google rejects Product without offers, review or aggregateRating
                ...((schemaMinPrice !== null || schemaYearRating !== null) ? [{
                  '@type': 'Product',
                  name: `${make.nameEn} ${model.nameEn} ${year}`,
                  brand: { '@type': 'Brand', name: make.nameEn },
                  url: `${base}/cars/${make.slug}/${model.slug}/${year}`,
                  ...(schemaMinPrice !== null && schemaMaxPrice !== null && {
                    offers: {
                      '@type': 'AggregateOffer',
                      priceCurrency: 'ILS',
                      lowPrice: schemaMinPrice,
                      highPrice: schemaMaxPrice,
                      offerCount: trimSpecs.filter(t => (t.priceIls ?? 0) >= MIN_PLAUSIBLE_PRICE_ILS).length,
                    },
                  }),
                  // Owner reviews only (D1 `reviews`), never site/AI/test scores
                  ...(schemaYearRating && { aggregateRating: schemaYearRating }),
                  review: schemaYearReviews.filter(r => !isEn || r.bodyEn).slice(0, 5).map(r => ({
                    '@type': 'Review',
                    reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 },
                    name: isEn ? (r.titleEn ?? '') : r.title,
                    reviewBody: isEn ? r.bodyEn : r.body,
                    author: { '@type': 'Person', name: r.authorName },
                    datePublished: r.createdAt.split('T')[0],
                  })),
                }] : []),
                {
                  '@type': 'BreadcrumbList',
                  itemListElement: [
                    { '@type': 'ListItem', position: 1, name: isEn ? tr('Home') : 'בית', item: base },
                    { '@type': 'ListItem', position: 2, name: isEn ? tr('Makes') : 'יצרנים', item: `${base}/cars` },
                    { '@type': 'ListItem', position: 3, name: makeName, item: `${base}/cars/${make.slug}` },
                    { '@type': 'ListItem', position: 4, name: modelName, item: `${base}/cars/${make.slug}/${model.slug}` },
                    { '@type': 'ListItem', position: 5, name: String(year), item: `${base}/cars/${make.slug}/${model.slug}/${year}` },
                  ],
                },
              ],
            }),
          }}
        />
      </CarSidebarLayout>
    </div>
  );
}

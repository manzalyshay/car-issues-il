import type { Metadata } from 'next';
import Link from '@/components/LocaleLink';
import { notFound } from 'next/navigation';
import { getHostLocale, getBaseUrl } from '@/lib/hostLocale';
import { getReviewsForModel } from '@/lib/reviewsDb';
import { ownerAggregateRating } from '@/lib/ownerRating';
import { ccLabel, getMotoModel, getMotoRecalls, motoCategoryLabel, motoKey } from '@/lib/motoDb';
import ModelReviewsSection from '@/app/cars/[make]/[model]/ModelReviewsSection';
import RecallsSection from '@/components/RecallsSection';
import FollowButton from '@/components/FollowButton';
import WriteReviewButton from '@/components/WriteReviewButton';
import ReviewNudge from '@/components/ReviewNudge';
import SharePopup from '@/components/SharePopup';
import MotoModelCard, { MOTO_ICON } from '@/components/moto/MotoModelCard';
import { getMotoSummary, summaryOwnerCount } from '@/lib/motoSummary';
import { hebrewMotoDescription, hebrewMotoTitle } from '@/lib/motoTitle';
import MotoAiSummary from '@/components/moto/MotoAiSummary';
import HeroMedia from '@/components/HeroMedia';
import { getImagesForCar } from '@/lib/carImages';
import { findCarModel } from '@/lib/sketchfab';

export const revalidate = 900;

interface Props { params: Promise<{ make: string; model: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { make: m, model: mo } = await params;
  const locale = await getHostLocale();
  const found = await getMotoModel(m, mo, locale);
  if (!found) return {};
  const { make, model } = found;
  const path = `/motorcycles/${make.slug}/${model.slug}`;
  const languages = { he: `${getBaseUrl('he')}${path}`, 'ru-IL': `${getBaseUrl('ru')}${path}` };
  const name = `${make.nameHe} ${model.nameHe}`;
  const reviews = await getReviewsForModel(motoKey(make.slug), model.slug).catch(() => []);
  if (locale === 'ru') return {
    title: `${name}: типичные проблемы, отзывные кампании и отзывы владельцев`,
    description: `${name}: ${reviews.length ? `отзывы владельцев (${reviews.length})` : 'отзывы владельцев'}, отзывные кампании Министерства транспорта${model.activeVehiclesIl ? ` и сколько их на дорогах Израиля (${model.activeVehiclesIl.toLocaleString('ru-RU')})` : ''}.`,
    alternates: { canonical: languages['ru-IL'], languages },
  };
  const summary = await getMotoSummary(make.slug, model.slug);
  const names = { makeHe: make.nameHe, modelHe: model.nameHe, makeEn: make.nameEn, modelEn: model.nameEn };
  return {
    title: { absolute: hebrewMotoTitle(names, reviews.length > 0 || !!summary) },
    description: hebrewMotoDescription(names, {
      siteReviews: reviews.length,
      summaryOwners: summary ? summaryOwnerCount(summary) : null,
      onRoad: model.activeVehiclesIl,
    }),
    alternates: { canonical: languages.he, languages },
  };
}

export default async function MotoModelPage({ params }: Props) {
  const locale = await getHostLocale();
  if (locale === 'en') notFound();
  const t = (he: string, ru: string) => (locale === 'ru' ? ru : he);
  const num = (n: number) => n.toLocaleString(t('he-IL', 'ru-RU'));
  const sep = t('‹', '›');
  const { make: m, model: mo } = await params;
  const found = await getMotoModel(m, mo, locale);
  if (!found) notFound();
  const { make, model } = found;
  const key = motoKey(make.slug);
  // Photos and 3D models live in car_images / car_3d_models under the same 'moto-<make>' key
  const [reviews, recalls, images, model3d] = await Promise.all([
    getReviewsForModel(key, model.slug, locale).catch(() => []),
    getMotoRecalls(make, model, locale),
    getImagesForCar(key, model.slug).catch(() => []),
    findCarModel(key, model.slug).catch(() => null),
  ]);

  const base = getBaseUrl(locale);
  const url = `${base}/motorcycles/${make.slug}/${model.slug}`;
  const name = `${make.nameHe} ${model.nameHe}`;
  const avg = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : null;
  const yearRange = model.years.length ? `${model.years[model.years.length - 1]}–${model.years[0]}` : null;
  const cc = ccLabel(model, locale);
  const ilRecalls = recalls.filter((r) => r.source === 'il').length;
  const usRecalls = recalls.length - ilRecalls;
  const stats = [
    model.activeVehiclesIl ? { label: t('על הכביש בישראל', 'На дорогах Израиля'), value: num(model.activeVehiclesIl) } : null,
    yearRange ? { label: t('שנות ייצור', 'Годы выпуска'), value: yearRange, ltr: true } : null,
    { label: cc ? t('סוג · נפח מנוע', 'Тип · объём') : t('סוג', 'Тип'), value: cc ? `${motoCategoryLabel(model.category, locale)} · ${cc}` : motoCategoryLabel(model.category, locale) },
  ].filter((s): s is { label: string; value: string; ltr?: boolean } => !!s);
  const others = make.models.filter((x) => x.slug !== model.slug).slice(0, 6);

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh' }}>
      <section className="mp-hero">
        <div className="model-hero-inner" style={{ maxWidth: 1200, margin: '0 auto', display: 'flex', flexWrap: 'wrap', gap: 'clamp(16px,3vw,40px)', alignItems: 'flex-start' }}>
          <div className="model-hero-info" style={{ flex: '1 1 420px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'clamp(16px,1.6vw,20px)' }}>
            <nav aria-label={t('פירורי לחם', 'Навигационная цепочка')} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#aab6d4', flexWrap: 'wrap' }}>
              <Link href="/" style={{ color: '#aab6d4', textDecoration: 'none' }}>{t('בית', 'Главная')}</Link>
              <span aria-hidden="true">{sep}</span>
              <Link href="/motorcycles" style={{ color: '#aab6d4', textDecoration: 'none' }}>{t('אופנועים', 'Мотоциклы')}</Link>
              <span aria-hidden="true">{sep}</span>
              <Link href={`/motorcycles/${make.slug}`} style={{ color: '#aab6d4', textDecoration: 'none' }}>{make.nameHe}</Link>
              <span aria-hidden="true">{sep}</span>
              <span style={{ color: '#fff' }}>{model.nameHe}</span>
            </nav>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <h1 style={{ fontFamily: 'Heebo,sans-serif', fontWeight: 800, fontSize: 'clamp(30px,3.4vw,46px)', lineHeight: 1.08, margin: 0, color: '#fff' }}>
                <span aria-hidden="true" style={{ marginInlineEnd: 10 }}>{MOTO_ICON[model.category] ?? '🏍️'}</span>{name}
              </h1>
              <p style={{ margin: 0, fontSize: 'clamp(15px,1.3vw,18px)', color: '#c3cde3' }}>
                {t('בעיות נפוצות, ריקולים וחוות דעת בעלים', 'Типичные проблемы, отзывные кампании и отзывы владельцев')}{locale === 'he' && <> · <span dir="ltr">{make.nameEn} {model.nameEn}</span></>}
              </p>
            </div>

            <div className="hero-stats" style={{ display: 'grid', gridTemplateColumns: `repeat(${stats.length},minmax(0,1fr))` }}>
              {stats.map((st) => (
                <div key={st.label} className="hero-stat" style={{ background: '#182a54', display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                  <span style={{ fontSize: 'clamp(12px,1vw,13px)', color: '#aab6d4' }}>{st.label}</span>
                  <span dir={st.ltr ? 'ltr' : undefined} style={{ fontSize: 'clamp(16px,1.6vw,22px)', fontWeight: 800, lineHeight: 1.2, textAlign: locale === 'he' ? 'right' : 'left' }}>{st.value}</span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 14, color: '#aab6d4' }}>
              {avg !== null ? (
                <>
                  <span style={{ display: 'flex', alignItems: 'baseline', gap: 3 }}>
                    <span style={{ fontWeight: 800, fontSize: 24, lineHeight: 1, color: '#fff' }}>{(avg * 2).toFixed(1)}</span>
                    <span style={{ fontSize: 13, fontWeight: 700 }}>/10</span>
                  </span>
                  <span>{t(`${reviews.length} ביקורות בעלים`, `Отзывов владельцев: ${reviews.length}`)}</span>
                </>
              ) : <span>{t('עדיין אין ביקורות בעלים - שתפו את הניסיון שלכם', 'Отзывов владельцев пока нет - поделитесь опытом')}</span>}
              <span>· {ilRecalls ? t(`${ilRecalls} קריאות שירות בישראל`, `Отзывных кампаний в Израиле: ${ilRecalls}`) : t('לא נמצאו קריאות שירות בישראל', 'Отзывных кампаний в Израиле не найдено')}</span>
              {usRecalls > 0 && <span>· {t(`${usRecalls} ריקולים בארה״ב`, `в США: ${usRecalls}`)}</span>}
            </div>

            <div className="hero-actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <WriteReviewButton />
              <FollowButton makeSlug={key} modelSlug={model.slug} isEn={locale !== 'he'} dark />
              <SharePopup title={`${name}: ${t('בעיות נפוצות וחוות דעת בעלים', 'типичные проблемы и отзывы владельцев')}`} url={url} dark iconOnly />
            </div>
          </div>

          {(images.length > 0 || model3d) && (
            <div className="model-hero-media" style={{ flex: '1 1 460px', minWidth: 0 }}>
              <HeroMedia
                images={images}
                sketchfabModel={model3d}
                makeSlug={key}
                modelSlug={model.slug}
                makeNameEn={make.nameEn}
                modelNameEn={model.nameEn}
                yearRange={yearRange ?? ''}
                categoryLabel={motoCategoryLabel(model.category, locale)}
              />
            </div>
          )}
        </div>
      </section>

      <div className="container" style={{ paddingTop: 28, paddingBottom: 48, maxWidth: 900 }}>
        <MotoAiSummary makeSlug={make.slug} modelSlug={model.slug} name={name} locale={locale} />

        <section id="reviews" style={{ marginBottom: 40 }}>
          <ModelReviewsSection
            makeSlug={key}
            modelSlug={model.slug}
            years={model.years}
            trims={model.trims.length ? model.trims.map((t) => `${model.nameEn} ${t}`) : undefined}
            initialReviews={reviews}
          />
        </section>

        <section id="recalls" style={{ marginBottom: 40 }}>
          <RecallsSection
            makeEn={make.nameEn}
            modelEn={model.nameEn}
            years={model.years}
            initialRecalls={recalls}
            hideDiagram
            intro={locale === 'ru' ? `Отзывные кампании Министерства транспорта для ${name}${usRecalls ? ' и кампании той же модели в США (NHTSA). Кампания в США не всегда касается мотоциклов, проданных в Израиле: уточните у импортёра' : ''}. Чтобы проверить конкретный мотоцикл, введите его номер в проверке мотоциклов.` : `קריאות שירות שפרסם משרד התחבורה ל${name}${usRecalls ? ', וריקולים של אותו דגם בארה״ב (רשות הבטיחות בדרכים האמריקאית, NHTSA). ריקול בארה״ב לא תמיד חל על אופנועים שנמכרו בישראל, כדאי לבדוק מול היבואן' : ''}. כדי לבדוק אופנוע מסוים, הזינו את מספר הרישוי שלו בבדיקת האופנוע.`}
          />
          <Link href="/motorcycle-check" style={{ display: 'inline-block', marginTop: 12, fontWeight: 700, color: 'var(--accent)', textDecoration: 'none' }}>
            🔎 {t('בדיקת אופנוע לפי מספר רישוי ←', 'Проверка мотоцикла по номеру →')}
          </Link>
        </section>

        {others.length > 0 && (
          <section style={{ marginBottom: 24 }}>
            <h2 style={{ fontSize: 18, fontWeight: 800, margin: '0 0 12px' }}>{t('עוד דגמים של', 'Другие модели')} {make.nameHe}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
              {others.map((o) => <MotoModelCard key={o.slug} make={make} model={o} locale={locale} />)}
            </div>
          </section>
        )}

        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 24 }}>
          {t('מספר הכלים על הכביש: מאגר כלי הרכב הדו-גלגליים של משרד התחבורה', 'Число мотоциклов на дорогах: реестр двухколёсного транспорта Министерства транспорта')}{model.activeVehiclesIlAsOf ? `, ${t('נכון ל-', 'данные на ')}${model.activeVehiclesIlAsOf.split('-').reverse().join('.')}` : ''}.
        </p>
      </div>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: t('בית', 'Главная'), item: base },
                { '@type': 'ListItem', position: 2, name: t('אופנועים', 'Мотоциклы'), item: `${base}/motorcycles` },
                { '@type': 'ListItem', position: 3, name: make.nameHe, item: `${base}/motorcycles/${make.slug}` },
                { '@type': 'ListItem', position: 4, name: model.nameHe, item: url },
              ],
            },
            (() => {
              const rating = ownerAggregateRating(reviews);
              return rating ? {
                '@context': 'https://schema.org',
                '@type': 'Product',
                name: `${make.nameEn} ${model.nameEn}`,
                brand: { '@type': 'Brand', name: make.nameEn },
                url,
                aggregateRating: rating,
              } : null;
            })(),
          ].filter(Boolean)),
        }}
      />

      <ReviewNudge
        makeSlug={key}
        modelSlug={model.slug}
        makeNameHe={make.nameHe}
        modelNameHe={model.nameHe}
        makeNameEn={make.nameEn}
        modelNameEn={model.nameEn}
      />
    </div>
  );
}

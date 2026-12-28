import type { Metadata } from 'next';
import Link from '@/components/LocaleLink';
import { notFound } from 'next/navigation';
import MakeLogo from '@/components/MakeLogo';
import MotoModelCard from '@/components/moto/MotoModelCard';
import { getHostLocale, getBaseUrl } from '@/lib/hostLocale';
import { getMotoMake, getMotoReviewStats, localizeMoto } from '@/lib/motoDb';

export const revalidate = 3600;

interface Props { params: Promise<{ make: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await getHostLocale();
  const found = await getMotoMake((await params).make);
  if (!found) return {};
  const make = localizeMoto(found, locale);
  const path = `/motorcycles/${make.slug}`;
  const languages = { he: `${getBaseUrl('he')}${path}`, 'ru-IL': `${getBaseUrl('ru')}${path}` };
  const names = make.models.slice(0, 4).map((m) => m.nameHe).join(', ');
  if (locale === 'ru') return {
    title: `Мотоциклы и скутеры ${make.nameEn}: проблемы, отзывные кампании и отзывы`,
    description: `Популярные в Израиле модели ${make.nameEn} (${names}): отзывы владельцев, отзывные кампании Министерства транспорта и сколько их на дорогах.`,
    alternates: { canonical: languages['ru-IL'], languages },
  };
  return {
    title: `אופנועים וקטנועים ${make.nameHe}${make.nameEn !== make.nameHe ? ` (${make.nameEn})` : ''}: בעיות, ריקולים וחוות דעת`,
    description: `כל דגמי ${make.nameHe} הנפוצים בישראל (${names}): ביקורות בעלים, ריקולים של משרד התחבורה וכמה מהם על הכביש.`,
    alternates: { canonical: languages.he, languages },
  };
}

export default async function MotoMakePage({ params }: Props) {
  const locale = await getHostLocale();
  if (locale === 'en') notFound();
  const t = (he: string, ru: string) => (locale === 'ru' ? ru : he);
  const [found, stats] = await Promise.all([getMotoMake((await params).make), getMotoReviewStats()]);
  if (!found) notFound();
  const make = localizeMoto(found, locale);
  const onRoad = make.models.reduce((s, m) => s + (m.activeVehiclesIl ?? 0), 0);
  const base = getBaseUrl(locale);

  return (
    <div className="page-section">
      <div className="container">
        <nav aria-label={t('פירורי לחם', 'Навигационная цепочка')} style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: 16 }}>
          <Link href="/" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{t('בית', 'Главная')}</Link>
          <span>{t('‹', '›')}</span>
          <Link href="/motorcycles" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{t('אופנועים', 'Мотоциклы')}</Link>
          <span>{t('‹', '›')}</span>
          <span>{make.nameHe}</span>
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
          <MakeLogo logoUrl={make.logoUrl} nameEn={make.nameEn} size={60} />
          <div>
            <h1 style={{ fontSize: 'clamp(1.6rem, 4vw, 2.3rem)', fontWeight: 800, margin: 0 }}>
              {t('אופנועים וקטנועים', 'Мотоциклы и скутеры')} {make.nameHe}
            </h1>
            <p style={{ color: 'var(--text-muted)', margin: '4px 0 0' }}>
              {make.nameEn !== make.nameHe && <span dir="ltr">{make.nameEn} · </span>}
              {make.country && `${make.country} · `}{t(`${make.models.length} דגמים · ${onRoad.toLocaleString('he-IL')} על הכביש בישראל`, `моделей: ${make.models.length} · на дорогах Израиля: ${onRoad.toLocaleString('ru-RU')}`)}
            </p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
          {make.models.map((model) => (
            <MotoModelCard key={model.slug} make={make} model={model} stats={stats.get(`${make.slug}/${model.slug}`)} locale={locale} />
          ))}
        </div>

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: t('בית', 'Главная'), item: base },
                { '@type': 'ListItem', position: 2, name: t('אופנועים', 'Мотоциклы'), item: `${base}/motorcycles` },
                { '@type': 'ListItem', position: 3, name: make.nameHe, item: `${base}/motorcycles/${make.slug}` },
              ],
            }),
          }}
        />
      </div>
    </div>
  );
}

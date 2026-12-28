import { getTr } from '@/lib/tr';
import { trimNameEn, trimValueLabel, driveKey, engineKey, transmissionKey } from '@/lib/trimLabels';
import type { Metadata } from 'next';
import Link from '@/components/LocaleLink';
import { notFound } from 'next/navigation';
import { getMakeBySlug, getModelBySlug } from '@/lib/carsDb';
import { getAllTrimSpecs, getIsraeliTrimHistory, type TrimSpecWithYear } from '@/lib/trimSpecsDb';
import { getKnownIssues, knownIssueSourceLabel } from '@/lib/knownIssuesDb';
import { visibleKnownIssues } from '@/lib/visibleKnownIssues';
import { issueYears } from '@/lib/issueYears';
import { faultFitsTrim, yearsLabel } from '@/lib/usedBuyerFacts';
import { TRIM_FEATURES } from '@/data/cars';
import { getBaseUrl, getHostLocale } from '@/lib/hostLocale';
import { carShareImages } from '@/lib/ogShare';

export const revalidate = 900; // cache 15 minutes

interface Props { params: Promise<{ make: string; model: string; trimSlug: string }> }

const ENGINE_TYPE_HE: Record<string, string> = {
  petrol: 'בנזין', hybrid: 'היברידי', phev: 'PHEV (תקע)', electric: 'חשמלי', diesel: 'דיזל',
};
const ENGINE_TYPE_EN: Record<string, string> = {
  petrol: 'Petrol', hybrid: 'Hybrid', phev: 'PHEV (Plug-in)', electric: 'Electric', diesel: 'Diesel',
};
const TRANSMISSION_HE: Record<string, string> = {
  manual: 'ידני', automatic: 'אוטומטי', cvt: 'CVT', dct: 'DCT (דו-מצמד)',
};
const TRANSMISSION_EN: Record<string, string> = {
  manual: 'Manual', automatic: 'Automatic', cvt: 'CVT', dct: 'DCT (Dual-clutch)',
};
const DRIVE_HE: Record<string, string> = { fwd: 'קדמית', rwd: 'אחורית', awd: '4×4 / AWD' };
const DRIVE_EN: Record<string, string> = { fwd: 'Front-wheel Drive', rwd: 'Rear-wheel Drive', awd: '4×4 / AWD' };
const SEATS_HE: Record<string, string> = { fabric: 'בד', leatherette: 'דמוי-עור', leather: 'עור אמיתי' };
const SEATS_EN: Record<string, string> = { fabric: 'Fabric', leatherette: 'Leatherette', leather: 'Leather' };

const FEATURE_GROUPS_HE = [
  { label: 'טכנולוגיה', icon: '📱', keys: ['apple_carplay','wireless_carplay','wireless_charging','digital_cluster','hud','premium_audio'] },
  { label: 'בטיחות', icon: '🛡️', keys: ['aeb','adaptive_cruise','lane_keep','blind_spot','traffic_sign','rear_camera','camera_360','parking_sensors'] },
  { label: 'נוחות', icon: '✨', keys: ['heated_seats_front','heated_seats_rear','ventilated_seats','electric_seats','memory_seats','heated_steering','sunroof','panoramic_roof','keyless_entry','push_start','ambient_lighting','led_lights','auto_lights'] },
] as const;
const FEATURE_GROUPS_EN = [
  { label: 'Technology', icon: '📱', keys: ['apple_carplay','wireless_carplay','wireless_charging','digital_cluster','hud','premium_audio'] },
  { label: 'Safety', icon: '🛡️', keys: ['aeb','adaptive_cruise','lane_keep','blind_spot','traffic_sign','rear_camera','camera_360','parking_sensors'] },
  { label: 'Comfort', icon: '✨', keys: ['heated_seats_front','heated_seats_rear','ventilated_seats','electric_seats','memory_seats','heated_steering','sunroof','panoramic_roof','keyless_entry','push_start','ambient_lighting','led_lights','auto_lights'] },
] as const;

function toTrimSlug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/**
 * The model years this trim name was sold in Israel (one car_trims row per name and year), e.g.
 * Corolla "EXCITE" 2019-2022. The page used to name only the newest year, so "Excite 2022" was
 * all it said about a trim most buyers now meet as a 2019-2021 car.
 */
function trimYears(history: TrimSpecWithYear[], name: string): TrimSpecWithYear[] {
  const seen = new Set<number>();
  return history
    .filter((t) => t.name === name && t.modelYear != null && !seen.has(t.modelYear) && !!seen.add(t.modelYear))
    .sort((a, b) => a.modelYear! - b.modelYear!);
}

/** Title year: "2019-2022" for a trim sold over several years, else its one year. */
function titleYears(rows: TrimSpecWithYear[], fallback: number): string {
  if (rows.length < 2) return String(rows[0]?.modelYear ?? fallback);
  return `${rows[0].modelYear}-${rows[rows.length - 1].modelYear}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tr = await getTr();
  const { make: makeSlug, model: modelSlug, trimSlug } = await params;
  const [locale, make, model, trims, history] = await Promise.all([
    getHostLocale(),
    getMakeBySlug(makeSlug),
    getModelBySlug(makeSlug, modelSlug),
    getAllTrimSpecs(makeSlug, modelSlug).catch(() => []),
    getIsraeliTrimHistory(makeSlug, modelSlug),
  ]);
  if (!make || !model) return {};
  const trim = trims.find(t => toTrimSlug(t.name) === trimSlug);
  if (!trim) return {};

  // Share image: the newest year. Title and description: every year the trim was sold.
  const year = trim.modelYear ?? model.years[0];
  const yearsStr = titleYears(trimYears(history, trim.name), year);
  const isEn = locale !== 'he';
  // Trim names are often Hebrew (Israeli price list): English pages show the translation
  const trimName = isEn ? trimNameEn(trim.name) : trim.name;
  const url = isEn
    ? `https://en.carissues.co.il/cars/${makeSlug}/${modelSlug}/trim/${trimSlug}`
    : `https://carissues.co.il/cars/${makeSlug}/${modelSlug}/trim/${trimSlug}`;

  const images = await carShareImages({ makeSlug, modelSlug, year }, locale, `${make.nameEn} ${model.nameEn}`);
  const trimLangs = { he: `https://carissues.co.il/cars/${makeSlug}/${modelSlug}/trim/${trimSlug}`, 'ru-IL': `https://carissues.co.il/ru/cars/${makeSlug}/${modelSlug}/trim/${trimSlug}`, en: `https://en.carissues.co.il/cars/${makeSlug}/${modelSlug}/trim/${trimSlug}`, 'x-default': `https://en.carissues.co.il/cars/${makeSlug}/${modelSlug}/trim/${trimSlug}` };
  if (isEn) {
    const hpStr = trim.engineHp ? tr` · ${trim.engineHp} hp` : '';
    return {
      title: tr`${make.nameEn} ${model.nameEn} ${trimName} ${yearsStr} - Specs & Features`,
      // carissues.net trim pages are bare spec sheets (the Israeli price and reviews live on
      // the Hebrew site): not indexed, links still followed. The .co.il trim pages are unchanged.
      robots: { index: false, follow: true },
      description: tr`Full specs for ${make.nameEn} ${model.nameEn} ${trimName} ${yearsStr}.${hpStr} Technology, safety, and comfort features.`,
      alternates: { canonical: url, languages: trimLangs },
      openGraph: {
        title: tr`${make.nameEn} ${model.nameEn} ${trimName} | CarIssues`,
        description: `${make.nameEn} ${model.nameEn} ${trimName} ${year}${hpStr}`,
        url,
        images,
      },
    };
  }

  const priceStr = trim.priceIls ? ` · מחיר מומלץ ₪${trim.priceIls.toLocaleString('he-IL')}` : '';
  const hpStr = trim.engineHp ? ` ${trim.engineHp} כ"ס` : '';
  // EV searches on these pages are mostly about range ("<model> טווח נסיעה"), so electric
  // trims lead with the WLTP figure in the title and description.
  const evRange = trim.engineType === 'electric' ? trim.evRangeKm : undefined;
  const evStr = evRange
    ? ` טווח נסיעה WLTP ${evRange} ק"מ${trim.batteryKwh ? `, סוללה ${trim.batteryKwh} קוט"ש` : ''}.`
    : '';
  return {
    title: evRange
      ? `${make.nameHe} ${model.nameHe} ${trimName} ${yearsStr} – טווח ${evRange} ק"מ, מפרט ומחיר`
      : `${make.nameHe} ${model.nameHe} ${trimName} ${yearsStr} – מפרט, ציוד ומחיר`,
    description: `מפרט מלא של ${make.nameHe} ${model.nameHe} גימור ${trimName} ${yearsStr}.${evStr}${hpStr}${priceStr}. ציוד, בטיחות, נוחות וטכנולוגיה.`,
    alternates: { canonical: url, languages: trimLangs },
    openGraph: {
      title: `${make.nameHe} ${model.nameHe} ${trimName} | CarIssues IL`,
      description: `${make.nameHe} ${model.nameHe} ${trimName} ${year}${priceStr}`,
      url,
      images,
    },
  };
}

export default async function TrimPage({ params }: Props) {
  const tr = await getTr();
  const { make: makeSlug, model: modelSlug, trimSlug } = await params;

  const [locale, make, model, trims, history, knownIssues] = await Promise.all([
    getHostLocale(),
    getMakeBySlug(makeSlug),
    getModelBySlug(makeSlug, modelSlug),
    getAllTrimSpecs(makeSlug, modelSlug).catch(() => []),
    getIsraeliTrimHistory(makeSlug, modelSlug),
    getKnownIssues(makeSlug, modelSlug, 60).catch(() => []),
  ]);

  if (!make || !model) notFound();

  const trim = trims.find(t => toTrimSlug(t.name) === trimSlug);
  if (!trim) notFound();

  const isEn = locale !== 'he';
  const trimName = isEn ? trimNameEn(trim.name) : trim.name;
  const makeName = isEn ? make.nameEn : make.nameHe;
  const modelName = isEn ? model.nameEn : model.nameHe;
  const year = trim.modelYear ?? model.years[0];
  const yearRows = trimYears(history, trim.name);
  const soldYears = yearRows.map((t) => t.modelYear!);
  // Reported faults that fit this trim's years and engine (see faultFitsTrim), with their sources.
  const trimFaults = visibleKnownIssues(knownIssues, isEn)
    .filter((i) => faultFitsTrim(i.title, issueYears(i.title), { years: soldYears.length ? soldYears : [year], engine: engineKey(trim.engineType), engineCc: trim.engineCc }))
    .slice(0, 6);
  // The price column only when some year has a sourced list price (a column of dashes says nothing).
  const showIls = locale !== 'en';
  const showYearPrices = showIls && yearRows.some((t) => t.priceIls);
  const yearsText = soldYears.length > 1 ? yearsLabel(soldYears) : String(year);
  const trimIndex = trims.findIndex(t => t.id === trim.id);
  const prevTrim = trimIndex > 0 ? trims[trimIndex - 1] : null;
  const nextTrim = trimIndex < trims.length - 1 ? trims[trimIndex + 1] : null;
  const FEATURE_GROUPS = isEn ? FEATURE_GROUPS_EN : FEATURE_GROUPS_HE;

  const pageUrl = `${getBaseUrl(locale)}/cars/${makeSlug}/${modelSlug}/trim/${trimSlug}`;
  // Google rejects a Product without offers, review or aggregateRating (Search Console
  // "product snippets" critical issue). Trims have no owner reviews, so a Product is only
  // emitted when the trim has a sourced list price; otherwise the page is a plain WebPage.
  const trimTitle = `${make.nameEn} ${model.nameEn} ${trimName} ${year}`;
  const isEv = trim.engineType === 'electric';
  const evRangeKm = isEv ? trim.evRangeKm : undefined;
  const trimDescription = isEn
    ? tr`${make.nameEn} ${model.nameEn} ${trimName} ${year} - ${evRangeKm ? tr`${evRangeKm} km WLTP range, ` : ''}specs, features and equipment`
    : `${make.nameHe} ${model.nameHe} גימור ${trimName} ${year} - ${evRangeKm ? `טווח WLTP ${evRangeKm} ק"מ, ` : ''}מפרט ציוד ומחיר`;
  const jsonLd = showIls && trim.priceIls
    ? {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: trimTitle,
        brand: { '@type': 'Brand', name: make.nameEn },
        url: pageUrl,
        description: trimDescription,
        offers: {
          '@type': 'Offer',
          priceCurrency: 'ILS',
          price: trim.priceIls,
          priceValidUntil: `${year + 1}-12-31`,
          availability: 'https://schema.org/InStock',
          url: pageUrl,
        },
      }
    : {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: trimTitle,
        url: pageUrl,
        description: trimDescription,
      };

  const specs: { label: string; value: string }[] = [];
  // EV consumption is stored in fuel_consumption as kWh/100km; only plausible values are shown.
  const evKwh100 = isEv && trim.fuelConsumption && trim.fuelConsumption >= 8 && trim.fuelConsumption <= 40 ? trim.fuelConsumption : null;
  if (isEn) {
    const engineEn = trimValueLabel(trim.engineType, engineKey(trim.engineType), ENGINE_TYPE_EN, 'en');
    if (engineEn) specs.push({ label: tr('Engine Type'), value: engineEn });
    if (trim.engineCc) specs.push({ label: tr('Displacement'), value: tr`${trim.engineCc} cc` });
    if (trim.engineHp) specs.push({ label: tr('Power'), value: tr`${trim.engineHp} hp` });
    const transmissionEn = trimValueLabel(trim.transmission, transmissionKey(trim.transmission), TRANSMISSION_EN, 'en');
    if (transmissionEn) specs.push({ label: tr('Transmission'), value: transmissionEn });
    const driveEn = trimValueLabel(trim.drive, driveKey(trim.drive), DRIVE_EN, 'en');
    if (driveEn) specs.push({ label: tr('Drive'), value: driveEn });
    const seatsEn = trimValueLabel(trim.seats, trim.seats ?? null, SEATS_EN, 'en');
    if (seatsEn) specs.push({ label: tr('Upholstery'), value: seatsEn });
    if (trim.seatCount) specs.push({ label: tr('Seats'), value: String(trim.seatCount) });
    if (trim.screenSize) specs.push({ label: tr('Multimedia Screen'), value: `${trim.screenSize}"` });
    if (trim.evRangeKm) specs.push({ label: isEv ? tr('Range (WLTP)') : tr('Electric range (WLTP)'), value: tr`${trim.evRangeKm} km` });
    if (trim.batteryKwh) specs.push({ label: tr('Battery'), value: tr`${trim.batteryKwh} kWh` });
    if (isEv && evKwh100) specs.push({ label: tr('Energy use'), value: tr`${evKwh100} kWh/100 km` });
  } else {
    if (trim.engineType) specs.push({ label: 'סוג מנוע', value: ENGINE_TYPE_HE[trim.engineType] ?? trim.engineType });
    if (trim.engineCc) specs.push({ label: 'נפח מנוע', value: `${trim.engineCc} סמ"ק` });
    if (trim.engineHp) specs.push({ label: 'הספק', value: `${trim.engineHp} כ"ס` });
    if (trim.transmission) specs.push({ label: 'תיבת הילוכים', value: TRANSMISSION_HE[trim.transmission] ?? trim.transmission });
    if (trim.drive) specs.push({ label: 'הנעה', value: DRIVE_HE[trim.drive] ?? trim.drive });
    if (trim.seats) specs.push({ label: 'ריפוד', value: SEATS_HE[trim.seats] ?? trim.seats });
    if (trim.seatCount) specs.push({ label: 'מושבים', value: String(trim.seatCount) });
    if (trim.screenSize) specs.push({ label: 'מסך מולטימדיה', value: `${trim.screenSize}"` });
    if (trim.evRangeKm) specs.push({ label: isEv ? 'טווח נסיעה (WLTP)' : 'טווח חשמלי (WLTP)', value: `${trim.evRangeKm} ק"מ` });
    if (trim.batteryKwh) specs.push({ label: 'קיבולת סוללה', value: `${trim.batteryKwh} קוט"ש` });
    if (isEv && evKwh100) specs.push({ label: 'צריכת חשמל', value: `${evKwh100} קוט"ש ל-100 ק"מ` });
  }

  return (
    <div dir={isEn ? 'ltr' : 'rtl'} className="page-section">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="container" style={{ maxWidth: 800 }}>

        {/* Breadcrumb */}
        <nav style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: 24, flexWrap: 'wrap' }}>
          <Link href="/" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{isEn ? tr('Home') : 'בית'}</Link>
          <span>›</span>
          <Link href="/cars" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{isEn ? tr('Makes') : 'יצרנים'}</Link>
          <span>›</span>
          <Link href={`/cars/${make.slug}`} style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{makeName}</Link>
          <span>›</span>
          <Link href={`/cars/${make.slug}/${model.slug}`} style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{modelName}</Link>
          <span>›</span>
          <span style={{ color: 'var(--text)' }}>{isEn ? tr('Trim') : 'גימור'} {trimName}</span>
        </nav>

        {/* Title */}
        <h1 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: 8 }}>
          {makeName} {modelName} - {isEn ? tr('Trim') : 'גימור'} {trimName}
        </h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: 32 }}>
          {make.nameEn} {model.nameEn} {trimName} · {soldYears.length > 1 ? (isEn ? tr('Model years') : 'שנות דגם') : (isEn ? tr('Model year') : 'דגם')} {yearsText}
        </p>

        {/* Price - Israeli shekel list price, Hebrew and Russian pages */}
        {showIls && trim.priceIls && (
          <div style={{
            background: 'var(--surface-2)',
            border: '2px solid var(--accent)',
            borderRadius: 12,
            padding: '16px 24px',
            marginBottom: 32,
            display: 'inline-flex',
            flexDirection: 'column',
          }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 4 }}>{isEn ? tr('Suggested retail price') : 'מחיר מומלץ לצרכן'}</span>
            <span style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--accent)' }}>
              ₪{trim.priceIls.toLocaleString('he-IL')}
            </span>
          </div>
        )}

        {/* Specs grid */}
        <section style={{ marginBottom: 36 }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 16 }}>{isEn ? tr('Technical Specifications') : 'מפרט טכני'}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
            {specs.map(s => (
              <div key={s.label} style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '12px 16px' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>{s.label}</div>
                <div style={{ fontWeight: 600 }}>{s.value}</div>
              </div>
            ))}
          </div>
        </section>

        {/* EV range - the figure most EV searches on trim pages ask about */}
        {evRangeKm && (
          <section style={{ marginBottom: 36 }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 12 }}>
              {isEn ? tr`${makeName} ${modelName} ${trimName} range` : `טווח נסיעה של ${makeName} ${modelName} ${trimName}`}
            </h2>
            <p style={{ color: 'var(--text-muted)', lineHeight: 1.7, margin: 0 }}>
              {isEn
                ? tr`Under the WLTP test, the ${makeName} ${modelName} ${trimName} has a range of ${evRangeKm} km on a full charge${trim.batteryKwh ? tr` from a ${trim.batteryKwh} kWh battery` : ''}${evKwh100 ? tr`, using ${evKwh100} kWh per 100 km` : ''}. Real-world range depends on speed, temperature and air-conditioning use, and at highway speeds it is usually below the WLTP figure.`
                : `לפי תקן WLTP, ${/^[A-Za-z0-9]/.test(makeName) ? 'ל-' : 'ל'}${makeName} ${modelName} בגימור ${trimName} טווח נסיעה של ${evRangeKm} ק"מ בטעינה מלאה${trim.batteryKwh ? `, מסוללה בקיבולת ${trim.batteryKwh} קוט"ש` : ''}${evKwh100 ? `, וצריכת חשמל של ${evKwh100} קוט"ש ל-100 ק"מ` : ''}. הטווח בפועל משתנה לפי המהירות, הטמפרטורה והשימוש במיזוג, ובנסיעה בינעירונית מהירה הוא נמוך בדרך כלל מנתון ה-WLTP.`}
            </p>
          </section>
        )}

        {/* Model years this trim was sold, with the list price and declared consumption of each */}
        {yearRows.length > 1 && (
          <section style={{ marginBottom: 36 }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 12 }}>
              {isEn ? tr`${trimName}: model years sold in Israel` : `${trimName}: שנות הדגם שנמכרו בישראל`}
            </h2>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.92rem' }}>
              <thead>
                <tr style={{ textAlign: isEn ? 'left' : 'right', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                  <th style={{ padding: '6px 8px', fontWeight: 600 }}>{isEn ? tr('Model year') : 'שנת דגם'}</th>
                  {showYearPrices && <th style={{ padding: '6px 8px', fontWeight: 600 }}>מחיר מחירון כחדש</th>}
                  <th style={{ padding: '6px 8px', fontWeight: 600 }}>{isEn ? tr('Power') : 'הספק'}</th>
                  <th style={{ padding: '6px 8px', fontWeight: 600 }}>{isEn ? tr('Declared consumption') : 'צריכה מוצהרת'}</th>
                </tr>
              </thead>
              <tbody>
                {yearRows.map((t) => {
                  const kmL = t.engineType !== 'electric' && t.fuelConsumption && t.fuelConsumption >= 2 && t.fuelConsumption <= 20
                    ? Math.round((100 / t.fuelConsumption) * 10) / 10 : null;
                  return (
                    <tr key={t.id} style={{ borderTop: '1px solid var(--border)' }}>
                      <td style={{ padding: '8px' }}>
                        <Link href={`/cars/${make.slug}/${model.slug}/${t.modelYear}`} style={{ color: 'var(--accent)', textDecoration: 'none', fontWeight: 600 }}>{t.modelYear}</Link>
                      </td>
                      {showYearPrices && <td style={{ padding: '8px' }}>{t.priceIls ? `₪${t.priceIls.toLocaleString('he-IL')}` : '—'}</td>}
                      <td style={{ padding: '8px' }}>{t.engineHp ? (isEn ? tr`${t.engineHp} hp` : `${t.engineHp} כ"ס`) : '—'}</td>
                      <td style={{ padding: '8px' }}>{kmL ? (isEn ? tr`${kmL} km/L` : `${kmL} ק"מ לליטר`) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p style={{ margin: '8px 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {isEn
                ? tr('From the Israeli price lists of each year.')
                : `לפי מחירוני הדגם בישראל בכל שנה.${showYearPrices ? ' מחיר מוצג רק כשיש לו מקור מתועד.' : ''}`}
            </p>
          </section>
        )}

        {/* Faults reported for the years and engine of this trim */}
        {trimFaults.length > 0 && (
          <section style={{ marginBottom: 36 }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 8 }}>
              {isEn ? tr`Faults reported for the ${modelName} of these years` : `תקלות שדווחו ב${modelName} של השנים האלה`}
            </h2>
            <p style={{ margin: '0 0 12px', fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
              {isEn
                ? tr`Faults the sources date to model years ${yearsText} and that fit this trim's engine. Reported abroad; the cars sold in Israel may differ.`
                : `תקלות שהמקורות משייכים לשנות הדגם ${yearsText} ושמתאימות למנוע של הגימור הזה. דווחו בחו״ל; הדגמים שנמכרו בישראל עשויים להיות שונים.`}
            </p>
            <ul style={{ margin: 0, paddingInlineStart: 18, display: 'flex', flexDirection: 'column', gap: 8, lineHeight: 1.55 }}>
              {trimFaults.map((f) => (
                <li key={f.id}>
                  {f.label}{' '}
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    ({isEn ? tr('source: ') : 'מקור: '}
                    {f.sourceUrl
                      ? <a href={f.sourceUrl} target="_blank" rel="noopener nofollow" style={{ color: 'var(--accent)' }}><bdi>{knownIssueSourceLabel(f.source, isEn)}</bdi></a>
                      : <bdi>{knownIssueSourceLabel(f.source, isEn)}</bdi>})
                  </span>
                </li>
              ))}
            </ul>
            <Link href={`/cars/${make.slug}/${model.slug}/issues`} style={{ display: 'inline-block', marginTop: 10, color: 'var(--accent)', fontWeight: 700, textDecoration: 'none', fontSize: '0.9rem' }}>
              {isEn ? tr`All ${modelName} faults and recalls →` : `כל התקלות והריקולים של ${modelName} ←`}
            </Link>
          </section>
        )}

        {/* Features */}
        {FEATURE_GROUPS.map(group => {
          const featuresInGroup = group.keys.filter(k => trim.features.includes(k));
          if (featuresInGroup.length === 0) return null;
          return (
            <section key={group.label} style={{ marginBottom: 28 }}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 600, marginBottom: 12 }}>{group.icon} {group.label}</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {featuresInGroup.map(k => (
                  <span key={k} style={{
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    borderRadius: 20,
                    padding: '6px 14px',
                    fontSize: '0.85rem',
                    color: 'var(--text)',
                  }}>
                    {isEn
                      ? tr(TRIM_FEATURES[k as keyof typeof TRIM_FEATURES]?.labelEn ?? k)
                      : (TRIM_FEATURES[k as keyof typeof TRIM_FEATURES]?.labelHe ?? k)}
                  </span>
                ))}
              </div>
            </section>
          );
        })}

        {/* Missing features note */}
        {(() => {
          const allKeys = FEATURE_GROUPS.flatMap(g => [...g.keys] as string[]);
          const missing = allKeys.filter(k => !trim.features.includes(k));
          if (missing.length === 0) return null;
          return (
            <section style={{ marginBottom: 28 }}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 600, marginBottom: 12, color: 'var(--text-muted)' }}>
                {isEn ? tr('Not included in this trim') : 'לא כלול בגימור זה'}
              </h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {missing.map(k => (
                  <span key={k} style={{
                    background: 'transparent',
                    border: '1px solid var(--border)',
                    borderRadius: 20,
                    padding: '6px 14px',
                    fontSize: '0.85rem',
                    color: 'var(--text-muted)',
                    textDecoration: 'line-through',
                    opacity: 0.6,
                  }}>
                    {isEn
                      ? tr(TRIM_FEATURES[k as keyof typeof TRIM_FEATURES]?.labelEn ?? k)
                      : (TRIM_FEATURES[k as keyof typeof TRIM_FEATURES]?.labelHe ?? k)}
                  </span>
                ))}
              </div>
            </section>
          );
        })()}

        {/* All trims nav */}
        <section style={{ marginTop: 40, paddingTop: 24, borderTop: '1px solid var(--border)' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 16 }}>{isEn ? tr`All ${modelName} Trims` : `כל גימורי ${modelName}`}</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {trims.map(t => {
              const slug = toTrimSlug(t.name);
              const active = slug === trimSlug;
              return (
                <Link
                  key={t.id}
                  href={`/cars/${make.slug}/${model.slug}/trim/${slug}`}
                  style={{
                    padding: '8px 16px',
                    borderRadius: 20,
                    fontSize: '0.9rem',
                    fontWeight: active ? 700 : 400,
                    background: active ? 'var(--accent)' : 'var(--surface-2)',
                    color: active ? '#fff' : 'var(--text)',
                    textDecoration: 'none',
                    border: active ? '1px solid var(--accent)' : '1px solid var(--border)',
                  }}
                >
                  {isEn ? trimNameEn(t.name) : t.name}
                  {showIls && t.priceIls && (
                    <span style={{ fontSize: '0.75rem', opacity: 0.8, marginRight: 6 }}>
                      ₪{Math.round(t.priceIls / 1000)}K
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </section>

        {/* Prev / Next */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 32 }}>
          {prevTrim ? (
            <Link href={`/cars/${make.slug}/${model.slug}/trim/${toTrimSlug(prevTrim.name)}`} style={{ color: 'var(--accent)', textDecoration: 'none', fontSize: '0.9rem' }}>
              ← {isEn ? tr('Trim') : 'גימור'} {isEn ? trimNameEn(prevTrim.name) : prevTrim.name}
            </Link>
          ) : <span />}
          {nextTrim ? (
            <Link href={`/cars/${make.slug}/${model.slug}/trim/${toTrimSlug(nextTrim.name)}`} style={{ color: 'var(--accent)', textDecoration: 'none', fontSize: '0.9rem' }}>
              {isEn ? tr('Trim') : 'גימור'} {isEn ? trimNameEn(nextTrim.name) : nextTrim.name} →
            </Link>
          ) : <span />}
        </div>

        {/* Back link */}
        <div style={{ marginTop: 32, textAlign: 'center' }}>
          <Link
            href={`/cars/${make.slug}/${model.slug}`}
            style={{ color: 'var(--text-muted)', textDecoration: 'none', fontSize: '0.9rem' }}
          >
            ← {isEn ? tr`Back to ${makeName} ${modelName}` : `חזרה ל${makeName} ${modelName}`}
          </Link>
        </div>

      </div>
    </div>
  );
}

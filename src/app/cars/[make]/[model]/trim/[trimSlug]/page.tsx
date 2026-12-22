import { trimNameEn, trimValueLabel, driveKey, engineKey, transmissionKey } from '@/lib/trimLabels';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getMakeBySlug, getModelBySlug } from '@/lib/carsDb';
import { getAllTrimSpecs } from '@/lib/trimSpecsDb';
import { TRIM_FEATURES } from '@/data/cars';
import { getHostLocale } from '@/lib/hostLocale';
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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { make: makeSlug, model: modelSlug, trimSlug } = await params;
  const [locale, make, model, trims] = await Promise.all([
    getHostLocale(),
    getMakeBySlug(makeSlug),
    getModelBySlug(makeSlug, modelSlug),
    getAllTrimSpecs(makeSlug, modelSlug).catch(() => []),
  ]);
  if (!make || !model) return {};
  const trim = trims.find(t => toTrimSlug(t.name) === trimSlug);
  if (!trim) return {};

  const year = trim.modelYear ?? model.years[0];
  const isEn = locale === 'en';
  // Trim names are often Hebrew (Israeli price list): English pages show the translation
  const trimName = isEn ? trimNameEn(trim.name) : trim.name;
  const url = isEn
    ? `https://en.carissues.co.il/cars/${makeSlug}/${modelSlug}/trim/${trimSlug}`
    : `https://carissues.co.il/cars/${makeSlug}/${modelSlug}/trim/${trimSlug}`;

  const images = await carShareImages({ makeSlug, modelSlug, year }, isEn ? 'en' : 'he', `${make.nameEn} ${model.nameEn}`);
  const trimLangs = { he: `https://carissues.co.il/cars/${makeSlug}/${modelSlug}/trim/${trimSlug}`, en: `https://en.carissues.co.il/cars/${makeSlug}/${modelSlug}/trim/${trimSlug}`, 'x-default': `https://en.carissues.co.il/cars/${makeSlug}/${modelSlug}/trim/${trimSlug}` };
  if (isEn) {
    const hpStr = trim.engineHp ? ` · ${trim.engineHp} hp` : '';
    return {
      title: `${make.nameEn} ${model.nameEn} ${trimName} ${year} - Specs & Features`,
      // carissues.net trim pages are bare spec sheets (the Israeli price and reviews live on
      // the Hebrew site): not indexed, links still followed. The .co.il trim pages are unchanged.
      robots: { index: false, follow: true },
      description: `Full specs for ${make.nameEn} ${model.nameEn} ${trimName} ${year}.${hpStr} Technology, safety, and comfort features.`,
      alternates: { canonical: url, languages: trimLangs },
      openGraph: {
        title: `${make.nameEn} ${model.nameEn} ${trimName} | CarIssues`,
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
      ? `${make.nameHe} ${model.nameHe} ${trimName} ${year} – טווח ${evRange} ק"מ, מפרט ומחיר`
      : `${make.nameHe} ${model.nameHe} ${trimName} ${year} – מפרט, ציוד ומחיר`,
    description: `מפרט מלא של ${make.nameHe} ${model.nameHe} גימור ${trimName} ${year}.${evStr}${hpStr}${priceStr}. ציוד, בטיחות, נוחות וטכנולוגיה.`,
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
  const { make: makeSlug, model: modelSlug, trimSlug } = await params;

  const [locale, make, model, trims] = await Promise.all([
    getHostLocale(),
    getMakeBySlug(makeSlug),
    getModelBySlug(makeSlug, modelSlug),
    getAllTrimSpecs(makeSlug, modelSlug).catch(() => []),
  ]);

  if (!make || !model) notFound();

  const trim = trims.find(t => toTrimSlug(t.name) === trimSlug);
  if (!trim) notFound();

  const isEn = locale === 'en';
  const trimName = isEn ? trimNameEn(trim.name) : trim.name;
  const makeName = isEn ? make.nameEn : make.nameHe;
  const modelName = isEn ? model.nameEn : model.nameHe;
  const year = trim.modelYear ?? model.years[0];
  const trimIndex = trims.findIndex(t => t.id === trim.id);
  const prevTrim = trimIndex > 0 ? trims[trimIndex - 1] : null;
  const nextTrim = trimIndex < trims.length - 1 ? trims[trimIndex + 1] : null;
  const FEATURE_GROUPS = isEn ? FEATURE_GROUPS_EN : FEATURE_GROUPS_HE;

  const pageUrl = isEn
    ? `https://en.carissues.co.il/cars/${makeSlug}/${modelSlug}/trim/${trimSlug}`
    : `https://carissues.co.il/cars/${makeSlug}/${modelSlug}/trim/${trimSlug}`;
  // Google rejects a Product without offers, review or aggregateRating (Search Console
  // "product snippets" critical issue). Trims have no owner reviews, so a Product is only
  // emitted when the trim has a sourced list price; otherwise the page is a plain WebPage.
  const trimTitle = `${make.nameEn} ${model.nameEn} ${trimName} ${year}`;
  const isEv = trim.engineType === 'electric';
  const evRangeKm = isEv ? trim.evRangeKm : undefined;
  const trimDescription = isEn
    ? `${make.nameEn} ${model.nameEn} ${trimName} ${year} - ${evRangeKm ? `${evRangeKm} km WLTP range, ` : ''}specs, features and equipment`
    : `${make.nameHe} ${model.nameHe} גימור ${trimName} ${year} - ${evRangeKm ? `טווח WLTP ${evRangeKm} ק"מ, ` : ''}מפרט ציוד ומחיר`;
  const jsonLd = !isEn && trim.priceIls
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
    if (engineEn) specs.push({ label: 'Engine Type', value: engineEn });
    if (trim.engineCc) specs.push({ label: 'Displacement', value: `${trim.engineCc} cc` });
    if (trim.engineHp) specs.push({ label: 'Power', value: `${trim.engineHp} hp` });
    const transmissionEn = trimValueLabel(trim.transmission, transmissionKey(trim.transmission), TRANSMISSION_EN, 'en');
    if (transmissionEn) specs.push({ label: 'Transmission', value: transmissionEn });
    const driveEn = trimValueLabel(trim.drive, driveKey(trim.drive), DRIVE_EN, 'en');
    if (driveEn) specs.push({ label: 'Drive', value: driveEn });
    const seatsEn = trimValueLabel(trim.seats, trim.seats ?? null, SEATS_EN, 'en');
    if (seatsEn) specs.push({ label: 'Upholstery', value: seatsEn });
    if (trim.seatCount) specs.push({ label: 'Seats', value: String(trim.seatCount) });
    if (trim.screenSize) specs.push({ label: 'Multimedia Screen', value: `${trim.screenSize}"` });
    if (trim.evRangeKm) specs.push({ label: isEv ? 'Range (WLTP)' : 'Electric range (WLTP)', value: `${trim.evRangeKm} km` });
    if (trim.batteryKwh) specs.push({ label: 'Battery', value: `${trim.batteryKwh} kWh` });
    if (isEv && evKwh100) specs.push({ label: 'Energy use', value: `${evKwh100} kWh/100 km` });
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
          <Link href="/" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{isEn ? 'Home' : 'בית'}</Link>
          <span>›</span>
          <Link href="/cars" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{isEn ? 'Makes' : 'יצרנים'}</Link>
          <span>›</span>
          <Link href={`/cars/${make.slug}`} style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{makeName}</Link>
          <span>›</span>
          <Link href={`/cars/${make.slug}/${model.slug}`} style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{modelName}</Link>
          <span>›</span>
          <span style={{ color: 'var(--text)' }}>{isEn ? 'Trim' : 'גימור'} {trimName}</span>
        </nav>

        {/* Title */}
        <h1 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: 8 }}>
          {makeName} {modelName} - {isEn ? 'Trim' : 'גימור'} {trimName}
        </h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: 32 }}>
          {make.nameEn} {model.nameEn} {trimName} · {isEn ? 'Model year' : 'דגם'} {year}
        </p>

        {/* Price - Israeli shekel list price, Hebrew site only */}
        {!isEn && trim.priceIls && (
          <div style={{
            background: 'var(--surface-2)',
            border: '2px solid var(--accent)',
            borderRadius: 12,
            padding: '16px 24px',
            marginBottom: 32,
            display: 'inline-flex',
            flexDirection: 'column',
          }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 4 }}>{isEn ? 'Suggested retail price' : 'מחיר מומלץ לצרכן'}</span>
            <span style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--accent)' }}>
              ₪{trim.priceIls.toLocaleString('he-IL')}
            </span>
          </div>
        )}

        {/* Specs grid */}
        <section style={{ marginBottom: 36 }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 16 }}>{isEn ? 'Technical Specifications' : 'מפרט טכני'}</h2>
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
              {isEn ? `${makeName} ${modelName} ${trimName} range` : `טווח נסיעה של ${makeName} ${modelName} ${trimName}`}
            </h2>
            <p style={{ color: 'var(--text-muted)', lineHeight: 1.7, margin: 0 }}>
              {isEn
                ? `Under the WLTP test, the ${makeName} ${modelName} ${trimName} has a range of ${evRangeKm} km on a full charge${trim.batteryKwh ? ` from a ${trim.batteryKwh} kWh battery` : ''}${evKwh100 ? `, using ${evKwh100} kWh per 100 km` : ''}. Real-world range depends on speed, temperature and air-conditioning use, and at highway speeds it is usually below the WLTP figure.`
                : `לפי תקן WLTP, ${/^[A-Za-z0-9]/.test(makeName) ? 'ל-' : 'ל'}${makeName} ${modelName} בגימור ${trimName} טווח נסיעה של ${evRangeKm} ק"מ בטעינה מלאה${trim.batteryKwh ? `, מסוללה בקיבולת ${trim.batteryKwh} קוט"ש` : ''}${evKwh100 ? `, וצריכת חשמל של ${evKwh100} קוט"ש ל-100 ק"מ` : ''}. הטווח בפועל משתנה לפי המהירות, הטמפרטורה והשימוש במיזוג, ובנסיעה בינעירונית מהירה הוא נמוך בדרך כלל מנתון ה-WLTP.`}
            </p>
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
                      ? (TRIM_FEATURES[k as keyof typeof TRIM_FEATURES]?.labelEn ?? k)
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
                {isEn ? 'Not included in this trim' : 'לא כלול בגימור זה'}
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
                      ? (TRIM_FEATURES[k as keyof typeof TRIM_FEATURES]?.labelEn ?? k)
                      : (TRIM_FEATURES[k as keyof typeof TRIM_FEATURES]?.labelHe ?? k)}
                  </span>
                ))}
              </div>
            </section>
          );
        })()}

        {/* All trims nav */}
        <section style={{ marginTop: 40, paddingTop: 24, borderTop: '1px solid var(--border)' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 16 }}>{isEn ? `All ${modelName} Trims` : `כל גימורי ${modelName}`}</h2>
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
                  {!isEn && t.priceIls && (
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
              ← {isEn ? 'Trim' : 'גימור'} {isEn ? trimNameEn(prevTrim.name) : prevTrim.name}
            </Link>
          ) : <span />}
          {nextTrim ? (
            <Link href={`/cars/${make.slug}/${model.slug}/trim/${toTrimSlug(nextTrim.name)}`} style={{ color: 'var(--accent)', textDecoration: 'none', fontSize: '0.9rem' }}>
              {isEn ? 'Trim' : 'גימור'} {isEn ? trimNameEn(nextTrim.name) : nextTrim.name} →
            </Link>
          ) : <span />}
        </div>

        {/* Back link */}
        <div style={{ marginTop: 32, textAlign: 'center' }}>
          <Link
            href={`/cars/${make.slug}/${model.slug}`}
            style={{ color: 'var(--text-muted)', textDecoration: 'none', fontSize: '0.9rem' }}
          >
            ← {isEn ? `Back to ${makeName} ${modelName}` : `חזרה ל${makeName} ${modelName}`}
          </Link>
        </div>

      </div>
    </div>
  );
}

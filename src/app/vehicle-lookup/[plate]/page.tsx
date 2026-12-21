import type { Metadata } from 'next';
import { cache } from 'react';
import { getHostLocale, getBaseUrl } from '@/lib/hostLocale';
import { bannerImages, carShareImages, carSharePhoto } from '@/lib/ogShare';
import { lookupVehicle, detectCountry } from '@/lib/vehicleLookup';
import { lookupUkVehicle } from '@/lib/vehicleLookupUk';
import { getModelInfo } from '@/lib/modelInfo';
import VehicleLookupClient from '@/components/VehicleLookupClient';
import { getAllMakes, getMakeBySlug, getModelBySlug } from '@/lib/carsDb';
import { COLOR_EN, FUEL_EN, translateValue } from '@/lib/vehicleLookupLabels';

interface Props { params: Promise<{ plate: string }> }

function fmtPlate(raw: string): string {
  const p = raw.replace(/\D/g, '');
  if (!p) return raw.toUpperCase();
  return p.length === 7
    ? `${p.slice(0, 2)}-${p.slice(2, 5)}-${p.slice(5)}`
    : `${p.slice(0, 3)}-${p.slice(3, 5)}-${p.slice(5)}`;
}

// One lookup per request: the share preview and the page read the same result, so the
// registry is asked once instead of twice in parallel.
const lookupByPlate = cache(async (plate: string) => {
  const country = detectCountry(plate);
  if (country === 'uk') return lookupUkVehicle(plate);
  return lookupVehicle(plate);
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { plate } = await params;
  const locale = await getHostLocale();
  const base = getBaseUrl(locale);
  const displayPlate = fmtPlate(plate);
  const result = await lookupByPlate(plate);
  const isHe = locale === 'he';

  const langs = {
    he: `https://carissues.co.il/vehicle-lookup/${plate}`,
    'ru-IL': `https://carissues.co.il/ru/vehicle-lookup/${plate}`,
    en: `https://en.carissues.co.il/vehicle-lookup/${plate}`,
    'x-default': `https://en.carissues.co.il/vehicle-lookup/${plate}`,
  };

  if (result.status !== 'found') {
    return {
      title: isHe ? `בדיקת רכב ${displayPlate} | CarIssues` : `Vehicle Check ${displayPlate} | CarIssues`,
      robots: { index: false, follow: true },
      alternates: { canonical: `${base}/vehicle-lookup/${plate}`, languages: langs },
      openGraph: {
        title: isHe ? `בדיקת רכב ${displayPlate}` : `Vehicle Check ${displayPlate}`,
        url: `${base}/vehicle-lookup/${plate}`,
        images: bannerImages('plate', isHe ? 'he' : 'en'),
      },
    };
  }

  const v = result.vehicle;
  // The registry's make name is Hebrew; English uses the catalogue's English make name
  // (or the Latin commercial name alone when the car isn't in the catalogue).
  const makeEn = !isHe && v.dbMatch
    ? (await getAllMakes().catch(() => [])).find((m) => m.slug === v.dbMatch!.makeSlug)?.nameEn ?? null
    : null;
  const name = isHe
    ? ([v.makeHe, v.name].filter(Boolean).join(' ') || v.makeHe)
    : ([makeEn && !v.name?.toLowerCase().includes(makeEn.toLowerCase()) ? makeEn : null, v.name].filter(Boolean).join(' ') || makeEn || v.makeHe);
  const fuel = isHe ? v.fuel : translateValue(v.fuel ?? '', FUEL_EN);
  const color = isHe ? v.color : translateValue(v.color ?? '', COLOR_EN);
  const yearStr = v.year ? ` ${v.year}` : '';
  const damageStr = isHe
    ? (v.hasAccident === true ? ' נרשם נזק.' : v.hasAccident === false ? ' ללא נזק רשום.' : '')
    : (v.hasAccident === true ? ' Damage recorded.' : v.hasAccident === false ? ' No damage recorded.' : '');
  const kmStr = v.odometer ? (isHe ? ` ${v.odometer.toLocaleString()} ק"מ.` : ` ${v.odometer.toLocaleString()} km.`) : '';

  // Share title: the catalogue's name ("טויוטה קורולה"). The registry's make carries the country
  // of manufacture ("טויוטה טורקיה COROLLA"), which reads as noise in a chat.
  const [make, model] = v.dbMatch
    ? await Promise.all([getMakeBySlug(v.dbMatch.makeSlug), getModelBySlug(v.dbMatch.makeSlug, v.dbMatch.modelSlug)]).catch(() => [])
    : [];
  const [makeName, modelName] = isHe ? [make?.nameHe, model?.nameHe] : [make?.nameEn, model?.nameEn];
  const shareName = makeName && modelName
    ? (modelName.toLowerCase().startsWith(makeName.toLowerCase()) ? modelName : `${makeName} ${modelName}`)
    : name;

  // What a person sees under the photo in WhatsApp/SMS: facts about this car, not "vehicle check"
  const owners = v.ownershipAnalysis?.periodCount ?? 0;
  const testUntil = v.validUntil?.match(/^(\d{4})-(\d{2})/);
  const testExpired = !!testUntil && v.validUntil.slice(0, 10) < new Date().toISOString().slice(0, 10);
  const recalls = v.openRecalls?.length;
  const shareFacts = [
    v.odometer ? (isHe ? `${v.odometer.toLocaleString()} ק"מ` : `${v.odometer.toLocaleString()} km`) : null,
    owners > 0 ? (isHe ? (owners === 1 ? 'בעלות אחת' : `${owners} בעלויות`) : `${owners} owner${owners === 1 ? '' : 's'}`) : null,
    testUntil
      ? `${isHe ? (testExpired ? 'הטסט פג' : 'טסט עד') : (testExpired ? 'Test expired' : 'Test valid to')} ${testUntil[2]}/${testUntil[1]}`
      : null,
    recalls === undefined ? null
      : recalls === 0 ? (isHe ? 'אין ריקול פתוח' : 'No open recalls')
        : (isHe ? (recalls === 1 ? 'ריקול פתוח אחד' : `${recalls} ריקולים פתוחים`) : `${recalls} open recall${recalls === 1 ? '' : 's'}`),
  ].filter(Boolean).join(' · ');

  const shareImages = await carShareImages(v.dbMatch, isHe ? 'he' : 'en', `${shareName}${yearStr}`, 'plate');
  // A model photo, not this car: say so, as the page does under the same photo
  const photoNote = shareImages[0]?.url.startsWith('/og/') ? null : (isHe ? 'תמונה להמחשה' : 'Illustrative photo');

  return {
    title: isHe
      ? `${name}${yearStr} - בדיקת רכב ${displayPlate}`
      : `${name}${yearStr} - Vehicle Check ${displayPlate}`,
    description: isHe
      ? `פרטי הרכב ${displayPlate}: ${name}${yearStr}. דלק: ${v.fuel}. צבע: ${v.color}.${kmStr}${damageStr} תוקף טסט ועוד.`
      : `Vehicle ${displayPlate}: ${name}${yearStr}. Fuel: ${fuel}. Color: ${color}.${kmStr}${damageStr} MOT status and more.`,
    alternates: { canonical: `${base}/vehicle-lookup/${plate}`, languages: langs },
    openGraph: {
      title: `${shareName}${yearStr} - ${displayPlate}`,
      description: [shareFacts, photoNote].filter(Boolean).join(' · '),
      url: `${base}/vehicle-lookup/${plate}`,
      images: shareImages,
    },
  };
}

export default async function VehiclePlatePage({ params }: Props) {
  const { plate } = await params;
  const locale = await getHostLocale();
  const isHe = locale === 'he';
  const base = getBaseUrl(locale);
  const result = await lookupByPlate(plate);
  const dbMatch = result.status === 'found' ? result.vehicle.dbMatch : null;
  const baseModelInfo = dbMatch
    ? await getModelInfo(dbMatch.makeSlug, dbMatch.modelSlug, locale, dbMatch.year, result.status === 'found' ? result.vehicle.fuel : null).catch(() => null)
    : null;
  // The photo next to the car is the one its share preview shows (front view, closest year)
  const sharePhoto = baseModelInfo && dbMatch ? await carSharePhoto(dbMatch) : null;
  const modelInfo = baseModelInfo && sharePhoto ? { ...baseModelInfo, leadingImageUrl: sharePhoto.url } : baseModelInfo;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: isHe ? 'בית' : 'Home', item: base },
          { '@type': 'ListItem', position: 2, name: isHe ? 'בדיקת רכב' : 'Vehicle Check', item: `${base}/vehicle-lookup` },
          { '@type': 'ListItem', position: 3, name: fmtPlate(plate), item: `${base}/vehicle-lookup/${plate}` },
        ],
      },
      ...(result.status === 'found' ? [{
        '@type': 'Car',
        name: result.vehicle.name || result.vehicle.makeHe,
        ...(result.vehicle.year ? { modelDate: String(result.vehicle.year) } : {}),
        ...(result.vehicle.color ? { color: result.vehicle.color } : {}),
        ...(result.vehicle.vin ? { vehicleIdentificationNumber: result.vehicle.vin } : {}),
      }] : []),
    ],
  };

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <VehicleLookupClient
        initialPlate={plate}
        initialVehicle={result.status === 'found' ? result.vehicle : null}
        initialStatus={result.status === 'found' ? 'found' : result.status === 'not_found' ? 'not_found' : 'error'}
        isHe={isHe}
        base={base}
        initialModelInfo={modelInfo}
      />
    </div>
  );
}

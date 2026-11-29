import type { Metadata } from 'next';
import { getHostLocale, getBaseUrl } from '@/lib/hostLocale';
import { lookupVehicle, detectCountry } from '@/lib/vehicleLookup';
import { lookupUkVehicle } from '@/lib/vehicleLookupUk';
import { getModelInfo } from '@/lib/modelInfo';
import VehicleLookupClient from '@/components/VehicleLookupClient';
import { getAllMakes } from '@/lib/carsDb';
import { COLOR_EN, FUEL_EN, translateValue } from '@/lib/vehicleLookupLabels';

interface Props { params: Promise<{ plate: string }> }

function fmtPlate(raw: string): string {
  const p = raw.replace(/\D/g, '');
  if (!p) return raw.toUpperCase();
  return p.length === 7
    ? `${p.slice(0, 2)}-${p.slice(2, 5)}-${p.slice(5)}`
    : `${p.slice(0, 3)}-${p.slice(3, 5)}-${p.slice(5)}`;
}

async function lookupByPlate(plate: string) {
  const country = detectCountry(plate);
  if (country === 'uk') return lookupUkVehicle(plate);
  return lookupVehicle(plate);
}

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

  return {
    title: isHe
      ? `${name}${yearStr} - בדיקת רכב ${displayPlate}`
      : `${name}${yearStr} - Vehicle Check ${displayPlate}`,
    description: isHe
      ? `פרטי הרכב ${displayPlate}: ${name}${yearStr}. דלק: ${v.fuel}. צבע: ${v.color}.${kmStr}${damageStr} תוקף טסט ועוד.`
      : `Vehicle ${displayPlate}: ${name}${yearStr}. Fuel: ${fuel}. Color: ${color}.${kmStr}${damageStr} MOT status and more.`,
    alternates: { canonical: `${base}/vehicle-lookup/${plate}`, languages: langs },
    openGraph: {
      title: `${name}${yearStr} - ${displayPlate}`,
      description: isHe ? `בדיקת רכב ${displayPlate}` : `Vehicle check for plate ${displayPlate}`,
      url: `${base}/vehicle-lookup/${plate}`,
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
  const modelInfo = dbMatch
    ? await getModelInfo(dbMatch.makeSlug, dbMatch.modelSlug, locale, dbMatch.year, result.status === 'found' ? result.vehicle.fuel : null).catch(() => null)
    : null;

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

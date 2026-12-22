import type { Metadata } from 'next';
import { cache } from 'react';
import { lookupVehicle, detectCountry } from '@/lib/vehicleLookup';
import { lookupUkVehicle } from '@/lib/vehicleLookupUk';
import { getModelInfo } from '@/lib/modelInfo';
import { bannerImages, carSharePhoto } from '@/lib/ogShare';
import { AR_LANDING as t } from '@/lib/vehicleLookupAr';
import VehicleLookupClient from '@/components/VehicleLookupClient';

interface Props { params: Promise<{ plate: string }> }

const lookupByPlate = cache(async (plate: string) =>
  detectCountry(plate) === 'uk' ? lookupUkVehicle(plate) : lookupVehicle(plate));

/** Result pages stay out of search engines: only the Arabic landing page is meant to rank. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { plate } = await params;
  const url = `https://carissues.co.il/ar/vehicle-lookup/${plate}`;
  return {
    title: { absolute: t.metaTitle },
    description: t.metaDescription,
    robots: { index: false, follow: true },
    alternates: { canonical: url },
    openGraph: { title: t.shareTitle, description: t.shareDescription, url, locale: 'ar_IL', images: bannerImages('plate', 'ar') },
  };
}

export default async function ArVehiclePlatePage({ params }: Props) {
  const { plate } = await params;
  const result = await lookupByPlate(plate);
  const m = result.status === 'found' ? result.vehicle.dbMatch : null;
  // English model info (Latin names, English problem titles): never Hebrew on this page
  const info = m
    ? await getModelInfo(m.makeSlug, m.modelSlug, 'en', m.year, result.status === 'found' ? result.vehicle.fuel : null).catch(() => null)
    : null;
  const photo = info && m ? await carSharePhoto(m) : null;

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', direction: 'rtl' }}>
      <VehicleLookupClient
        initialPlate={plate}
        initialVehicle={result.status === 'found' ? result.vehicle : null}
        initialStatus={result.status === 'found' ? 'found' : result.status === 'not_found' ? 'not_found' : 'error'}
        isHe={false}
        lang="ar"
        base="https://carissues.co.il/ar"
        initialModelInfo={info && photo ? { ...info, leadingImageUrl: photo.url } : info}
      />
    </div>
  );
}

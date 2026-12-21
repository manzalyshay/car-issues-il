import type { Metadata } from 'next';
import { bannerImages } from '@/lib/ogShare';
import { AR_LANDING as t } from '@/lib/vehicleLookupAr';
import VehicleLookupLanding, { VEHICLE_LOOKUP_LANGS as LANGS } from '@/components/vehicle-lookup/VehicleLookupLanding';

export const revalidate = 3600;

const URL_AR = 'https://carissues.co.il/ar/vehicle-lookup';

export const metadata: Metadata = {
  title: { absolute: t.metaTitle },
  description: t.metaDescription,
  alternates: { canonical: URL_AR, languages: LANGS },
  openGraph: { title: t.shareTitle, description: t.shareDescription, url: URL_AR, locale: 'ar_IL', images: bannerImages('plate', 'ar') },
};

/** Arabic plate-lookup landing (/ar/vehicle-lookup): the shared landing page in Arabic. */
export default function ArVehicleLookupPage() {
  return <VehicleLookupLanding locale="ar" />;
}

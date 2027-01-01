import type { Metadata } from 'next';
import { getHostLocale, getBaseUrl } from '@/lib/hostLocale';
import { bannerImages } from '@/lib/ogShare';
import VehicleLookupLanding, { VEHICLE_LOOKUP_LANGS as LANGS } from '@/components/vehicle-lookup/VehicleLookupLanding';

export const revalidate = 3600;


export async function generateMetadata(): Promise<Metadata> {
  const locale = await getHostLocale();
  const base = getBaseUrl(locale);
  return locale === 'en' ? {
    title: { absolute: 'Israel License Plate Check: Free Car History in English' },
    description: 'Enter an Israeli plate number and see, in English: annual test date, ownership history, mileage at the last test, open recalls and VIN. Free, no sign-up.',
    alternates: { canonical: `${base}/vehicle-lookup`, languages: LANGS },
    openGraph: {
      title: 'Israeli License Plate Lookup | CarIssues',
      description: 'Instant vehicle history by Israeli license plate. Test date, ownership history, odometer and more.',
      url: `${base}/vehicle-lookup`,
      images: bannerImages('plate', 'en'),
    },
  } : {
    // Absolute: the " | CarIssues" suffix would push it past what Google shows. The H1 carries
    // the other common wording ("לפי מספר רישוי").
    title: { absolute: 'בדיקת רכב לפי מספר חינם – היסטוריית רכב, בעלויות וטסט' },
    description: 'הזינו מספר רישוי וקבלו מיד, בלי הרשמה: היסטוריית בעלויות, קילומטראז׳ בטסט האחרון, תוקף טסט, ריקולים פתוחים ובעיות נפוצות בדגם. נתוני משרד התחבורה.',
    alternates: { canonical: `${base}/vehicle-lookup`, languages: LANGS },
    openGraph: {
      title: 'בדיקת רכב לפי מספר רישוי | CarIssues',
      description: 'בדיקת רכב מהירה לפי לוחית רישוי - טסט, בעלות, קילומטראז׳ ועוד.',
      url: `${base}/vehicle-lookup`,
      images: bannerImages('plate', 'he'),
    },
  };
}

export default async function VehicleLookupPage() {
  return <VehicleLookupLanding locale={await getHostLocale()} />;
}

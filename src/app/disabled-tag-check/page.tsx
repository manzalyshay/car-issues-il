import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getHostLocale } from '@/lib/hostLocale';
import PlateCheckLanding, { plateCheckMetadata } from '@/components/PlateCheckLanding';

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  return plateCheckMetadata('disabled-tag', await getHostLocale());
}

export default async function Page() {
  // Israeli-plate checks exist in Hebrew and Russian only
  const locale = await getHostLocale();
  if (locale === 'en') redirect('/');
  return <PlateCheckLanding kind="disabled-tag" locale={locale} />;
}

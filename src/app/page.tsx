import { getHostLocale } from '@/lib/hostLocale';
import HomePage from '@/components/home/HomePage';

export const revalidate = 300; // cache home page for 5 minutes

// Hreflang for the home page only: it is the one page with a Russian counterpart (/ru)
// besides the pilot pages themselves, which set their own.
export async function generateMetadata(): Promise<import('next').Metadata> {
  const locale = await getHostLocale();
  const canonical = locale === 'en' ? 'https://en.carissues.co.il' : 'https://carissues.co.il';
  return {
    ...(locale === 'en' && {
      title: { absolute: 'Cars in Israel: Prices, Problems & Free Plate Check' },
      description: 'New car list prices in Israel, common problems, recalls and owner reviews by model, side-by-side comparisons and a free Israeli license plate check. In English.',
    }),
    alternates: {
      canonical,
      languages: { he: 'https://carissues.co.il', 'ru-IL': 'https://carissues.co.il/ru', en: 'https://en.carissues.co.il', 'x-default': 'https://en.carissues.co.il' },
    },
  };
}

export default async function Page() {
  const locale = await getHostLocale().catch(() => 'he' as const);
  return <HomePage locale={locale} />;
}

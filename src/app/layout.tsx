import { bannerImages } from '@/lib/ogShare';
import type { Metadata } from 'next';
import { headers, cookies } from 'next/headers';
import Script from 'next/script';
// next/font/google downloads these fonts from Google Fonts at build time. If a deploy fails
// with "next/font/google queries have exactly one entry" in this file, Google returned a bad
// response during that build - it is transient; re-run the deploy, no code change needed.
import { Heebo, Rubik, Assistant } from 'next/font/google';
import './globals.css';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { ArHeader, ArFooter } from '@/components/ar/ArChrome';
import { AR_CHROME } from '@/lib/vehicleLookupAr';
import LangBoundary from '@/components/ru/LangBoundary';
import { AuthProvider } from '@/lib/authContext';
import { LocaleProvider } from '@/lib/localeContext';
import NavigationProgress from '@/components/NavigationProgress';
import PageViewTracker from '@/components/PageViewTracker';
import CollapsibleCards from '@/components/CollapsibleCards';
import { getUsdRate } from '@/lib/usdRate';
import { UsdRateProvider } from '@/lib/usdRateContext';
import RuStringsLoader from '@/components/ru/RuStringsLoader';

const heebo = Heebo({
  subsets: ['latin', 'hebrew'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-heebo',
  preload: true,
});

const rubik = Rubik({
  // cyrillic: the /ru pages use Rubik (Heebo has no Cyrillic letters)
  subsets: ['latin', 'hebrew', 'cyrillic'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-rubik',
  preload: false,
});

const assistant = Assistant({
  subsets: ['latin', 'hebrew'],
  weight: ['400', '600', '700'],
  display: 'swap',
  variable: '--font-assistant',
  preload: false,
});

const GA4_HE = 'G-5YR8RTYL8T';
const GA4_EN = 'G-QE080JL7Z0';

const HE_URL = 'https://carissues.co.il';
const EN_URL = 'https://en.carissues.co.il';

function isEnglishHost(host: string) {
  return host === 'carissues.net' || host === 'www.carissues.net' || host.startsWith('en.');
}

export async function generateMetadata(): Promise<Metadata> {
  const host = (await headers()).get('host') ?? '';
  const isEn = isEnglishHost(host);
  const isRu = !isEn && (await headers()).get('x-locale') === 'ru';
  const baseUrl = isEn ? EN_URL : HE_URL;

  return {
    title: {
      default: isEn ? 'CarIssues - Car Reviews, Problems & Reliability' : isRu ? 'CarIssues - сравнение автомобилей, отзывы и типичные проблемы' : 'CarIssues - השוואת רכבים, חוות דעת ובעיות נפוצות',
      template: '%s | CarIssues',
    },
    metadataBase: new URL(baseUrl),
    icons: {
      icon: [
        { url: isEn ? '/favicon-net.svg' : '/favicon.svg', type: 'image/svg+xml' },
        { url: '/favicon-32.png', type: 'image/png', sizes: '32x32' },
        { url: '/favicon-16.png', type: 'image/png', sizes: '16x16' },
      ],
      apple: '/apple-touch-icon.png',
    },
    manifest: '/manifest.webmanifest',
    description: isEn
      ? 'Real car owner reviews, common problems, recalls and reliability data - by make, model and year.'
      : isRu
      ? 'Сравнение автомобилей, цены и отзывы владельцев по каждой модели в Израиле: типичные проблемы, отзывные кампании, стоимость ремонта и бесплатная проверка авто по номеру.'
      : 'השוואת רכבים, מחירון וחוות דעת בעלים על כל דגם בישראל - בעיות נפוצות, ריקולים, עלויות תיקון ובדיקת רכב לפי מספר רישוי, בחינם.',
    keywords: isEn
      ? ['car reviews', 'car problems', 'car reliability', 'car recalls', 'car issues', 'owner reviews']
      : isRu
      ? ['отзывы об автомобилях', 'проблемы автомобилей', 'надёжность автомобилей', 'проверка авто по номеру', 'Израиль']
      : ['car issues israel', 'israel car reviews', 'car problems', 'recall israel', 'בעיות רכב', 'ביקורות רכב', 'ישראל'],
    authors: [{ name: 'CarIssues' }],
    openGraph: {
      type: 'website',
      locale: isEn ? 'en_US' : isRu ? 'ru_IL' : 'he_IL',
      alternateLocale: isEn ? 'he_IL' : 'en_US',
      siteName: 'CarIssues',
      url: isRu ? `${baseUrl}/ru` : baseUrl,
      images: bannerImages('default', isEn ? 'en' : isRu ? 'ru' : 'he'),
    },
    twitter: { card: 'summary_large_image' },
    // No canonical/hreflang here: every page inherits this object, so a page that couldn't load its
    // own metadata (a car page during a D1 error, still HTTP 200) told Google it was a copy of the
    // home page. Each page sets its own; without one, Google uses the page's URL.
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, 'max-image-preview': 'large' },
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const host = (await headers()).get('host') ?? '';
  const usdRate = await getUsdRate();
  const isEnHost = isEnglishHost(host);
  const isHeHost = host === 'carissues.co.il' || host === 'www.carissues.co.il';
  // On unknown hosts (localhost/dev), fall back to the clang preference cookie
  let isEn = isEnHost;
  if (!isEnHost && !isHeHost) {
    const cookieStore = await cookies();
    const pref = cookieStore.get('clang')?.value;
    if (pref === 'en') isEn = true;
  }
  const siteUrl = isEn ? EN_URL : HE_URL;
  const isEmbed = (await headers()).get('x-is-embed') === '1';
  // Set by the middleware for /ru paths on carissues.co.il
  const isRu = !isEn && (await headers()).get('x-locale') === 'ru';
  const baseUrl = isRu ? `${HE_URL}/ru` : siteUrl;
  // Same for /ar (Arabic pilot: the plate check only)
  const isAr = !isEn && (await headers()).get('x-locale') === 'ar';
  // Only fire GA4 on real production hosts - keeps localhost/dev traffic out of Analytics
  const isProdHost = isEnHost || isHeHost;

  const orgJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${siteUrl}/#organization`,
        name: 'CarIssues',
        url: baseUrl,
        logo: { '@type': 'ImageObject', url: `${siteUrl}/favicon.svg` },
        description: isEn
          ? 'Real car owner reviews, common problems, recalls and reliability data - by make, model and year.'
          : isRu
          ? 'Информация о моделях автомобилей, отзывы владельцев, типичные проблемы и отзывные кампании в Израиле.'
          : 'מידע על דגמי רכב, ביקורות בעלים, בעיות נפוצות וריקולים בישראל',
      },
      {
        '@type': 'WebSite',
        '@id': `${baseUrl}/#website`,
        url: baseUrl,
        name: 'CarIssues',
        publisher: { '@id': `${siteUrl}/#organization` },
        inLanguage: isEn ? 'en' : isRu ? 'ru' : isAr ? 'ar' : 'he',
        potentialAction: {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: `${baseUrl}/cars?q={search_term_string}` },
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };

  const page = (
      <UsdRateProvider rate={usdRate}>
      <AuthProvider>
        {!isEmbed && !isEn && <LangBoundary serverLang={isRu ? 'ru' : isAr ? 'ar' : null} />}
        {!isEmbed && <NavigationProgress />}
        {!isEmbed && <PageViewTracker />}
        {!isEmbed && (
          <a href="#main-content" className="skip-link">{isEn ? 'Skip to main content' : isRu ? 'Перейти к содержанию' : isAr ? AR_CHROME.skip : 'דלגו לתוכן הראשי'}</a>
        )}
        {!isEmbed && (isAr ? <ArHeader /> : <Header />)}
        <main id="main-content" tabIndex={-1} className={isEmbed ? '' : 'flex-1'}>{children}</main>
        {!isEmbed && <CollapsibleCards />}
        {!isEmbed && (isAr ? <ArFooter /> : <Footer />)}
      </AuthProvider>
      </UsdRateProvider>
  );

  return (
    <html lang={isEn ? 'en' : isRu ? 'ru' : isAr ? 'ar' : 'he'} dir={isEn || isRu ? 'ltr' : 'rtl'} className={`${heebo.variable} ${rubik.variable} ${assistant.variable}`}>
      <body className="flex flex-col min-h-screen">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }} />
        {isProdHost && !isEmbed && (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${isEn ? GA4_EN : GA4_HE}`} strategy="afterInteractive" />
            <Script id="ga4-init" strategy="afterInteractive">{`
              // Automated browsers (screenshot and test tools) set navigator.webdriver.
              // Google's opt-out flag stops them from counting as visitors.
              if (navigator.webdriver) window['ga-disable-${isEn ? GA4_EN : GA4_HE}'] = true;
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${isEn ? GA4_EN : GA4_HE}', {
                page_location: window.location.href,
                page_title: document.title,
              });
            `}</Script>
          </>
        )}
        <LocaleProvider arabic={isAr} initialLocale={isEn || isAr ? 'en' : isRu ? 'ru' : 'he'}>
          {isRu ? <RuStringsLoader>{page}</RuStringsLoader> : page}
        </LocaleProvider>
      </body>
    </html>
  );
}

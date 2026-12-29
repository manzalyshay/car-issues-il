import { getTr } from '@/lib/tr';
import type { Metadata } from 'next';
import TcoCalculator from './TcoCalculator';
import { getHostLocale, getBaseUrl } from '@/lib/hostLocale';

export const revalidate = 3600; // cache 1 hour

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const locale = await getHostLocale();
  const base = getBaseUrl(locale);
  return locale !== 'he' ? {
    title: tr('Car Ownership Cost Calculator'),
    description: tr('Calculate your real annual car ownership cost: fuel, insurance, maintenance, depreciation and registration.'),
    alternates: { canonical: `${base}/tco`, languages: { he: 'https://carissues.co.il/tco', 'ru-IL': 'https://carissues.co.il/ru/tco', en: 'https://en.carissues.co.il/tco', 'x-default': 'https://en.carissues.co.il/tco' } },
  } : {
    title: 'מחשבון עלות בעלות על רכב',
    description: 'כמה עולה להחזיק רכב בישראל לשנה? חשב דלק, ביטוח, טיפולים, פחת ורישוי - עלות החזקה מלאה לכל דגם.',
    alternates: { canonical: `${base}/tco`, languages: { he: 'https://carissues.co.il/tco', 'ru-IL': 'https://carissues.co.il/ru/tco', en: 'https://en.carissues.co.il/tco', 'x-default': 'https://en.carissues.co.il/tco' } },
  };
}

export default async function TcoPage() {
  const [tr, locale] = await Promise.all([getTr(), getHostLocale()]);
  const isHe = locale === 'he';
  const base = getBaseUrl(locale);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: isHe ? 'בית' : tr('Home'), item: base },
          { '@type': 'ListItem', position: 2, name: isHe ? 'מחשבון עלות בעלות' : tr('Car Ownership Cost Calculator'), item: `${base}/tco` },
        ],
      },
      // The questions are written in Hebrew, so only the Hebrew page carries them.
      isHe && {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'כמה עולה להחזיק רכב בישראל לשנה?',
            acceptedAnswer: { '@type': 'Answer', text: 'עלות החזקת רכב ממוצע בישראל עומדת על ₪25,000-₪45,000 לשנה, כולל דלק, ביטוח מקיף, טיפולים שוטפים, רישוי ופחת.' },
          },
          {
            '@type': 'Question',
            name: 'מה הפחת השנתי על רכב בישראל?',
            acceptedAnswer: { '@type': 'Answer', text: 'פחת ממוצע של 15% בשנה הראשונה, 10% בשנים 2-5, ו-7% לאחר מכן. רכב חדש מאבד כ-30% מערכו בשלוש השנים הראשונות.' },
          },
          {
            '@type': 'Question',
            name: 'כמה עולה ביטוח מקיף לרכב בישראל?',
            acceptedAnswer: { '@type': 'Answer', text: 'ביטוח מקיף לרכב ממוצע בישראל עולה ₪3,000-₪8,000 לשנה, תלוי בגיל הנהג, וותק נהיגה, דגם הרכב ומיקום.' },
          },
        ],
      },
    ].filter(Boolean),
  };

  return (
    <div className="page-section">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="container" style={{ maxWidth: 860 }}>
        <TcoCalculator />
      </div>
    </div>
  );
}

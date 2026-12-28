import { getTr } from '@/lib/tr';
import type { Metadata } from 'next';
import { getHostLocale, getBaseUrl } from '@/lib/hostLocale';
import ContactForm from './ContactForm';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const locale = await getHostLocale();
  const base = getBaseUrl(locale);
  const langs = { he: 'https://carissues.co.il/contact', 'ru-IL': 'https://carissues.co.il/ru/contact', en: 'https://en.carissues.co.il/contact', 'x-default': 'https://en.carissues.co.il/contact' };
  return locale !== 'he' ? {
    title: tr('Contact Us'),
    description: tr('Contact the CarIssues team - questions, feedback, or report an issue.'),
    alternates: { canonical: `${base}/contact`, languages: langs },
  } : {
    title: 'צור קשר',
    description: 'צור קשר עם צוות CarIssues - שאלות, משוב או דיווח על בעיה.',
    alternates: { canonical: `${base}/contact`, languages: langs },
  };
}

export default function ContactPage() {
  return <ContactForm />;
}

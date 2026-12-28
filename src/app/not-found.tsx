import { getTr } from '@/lib/tr';
import Link from '@/components/LocaleLink';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { translations } from '@/lib/translations';
import { ru } from '@/lib/translations.ru';

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const host = (await headers()).get('host') ?? '';
  const isRu = (await headers()).get('x-locale') === 'ru';
  const isEn = host.includes('.net') || host.startsWith('en.') || isRu;
  return {
    title: isEn ? tr('Page Not Found') : 'דף לא נמצא',
    robots: { index: false },
  };
}

export default async function NotFound() {
  const host = (await headers()).get('host') ?? '';
  const isRu = (await headers()).get('x-locale') === 'ru';
  const isEn = host.includes('.net') || host.startsWith('en.');
  const nf = isRu ? ru.notFound : translations[isEn ? 'en' : 'he'].notFound;

  return (
    <div style={{ padding: '80px 0', textAlign: 'center' }}>
      <div className="container">
        <div style={{ fontSize: '4rem', marginBottom: 16 }}>🚗</div>
        <h1 style={{ fontSize: 'clamp(1.5rem,4vw,2.5rem)', fontWeight: 900, marginBottom: 12 }}>
          404 - {nf.title}
        </h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: 32, fontSize: '1.0625rem' }}>
          {nf.body}
        </p>
        <Link href="/" className="btn btn-primary" style={{ textDecoration: 'none', padding: '12px 28px' }}>
          {nf.home}
        </Link>
      </div>
    </div>
  );
}

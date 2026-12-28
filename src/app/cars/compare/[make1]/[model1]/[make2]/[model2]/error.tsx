'use client';

import Link from '@/components/LocaleLink';
import { useEffect } from 'react';
import { useLocale } from '@/lib/localeContext';

export default function CompareError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  const { tr, locale } = useLocale();
  const isEn = locale !== 'he';
  return (
    <div style={{
      minHeight: '60vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      padding: '48px 24px', textAlign: 'center',
    }}>
      <div style={{ fontSize: '3rem', marginBottom: 16 }}>⚖️</div>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: 12 }}>
        {isEn ? tr('Comparison Unavailable') : 'ההשוואה אינה זמינה כרגע'}
      </h1>
      <p style={{ color: 'var(--text-muted)', maxWidth: 400, lineHeight: 1.7, marginBottom: 28, fontSize: '0.9375rem' }}>
        {isEn ? tr("We couldn't load this comparison right now. Please try again or choose a different pair.") : 'לא הצלחנו לטעון את ההשוואה. נסו שוב או בחרו זוג אחר.'}
      </p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
        <button
          onClick={reset}
          style={{
            padding: '10px 24px', borderRadius: 999,
            background: 'var(--accent)', color: '#fff',
            border: 'none', fontWeight: 700, cursor: 'pointer', fontSize: '0.9375rem',
          }}
        >
          {isEn ? tr('Try Again') : 'נסו שוב'}
        </button>
        <Link
          href="/cars/compare"
          style={{
            padding: '10px 24px', borderRadius: 999,
            background: 'var(--surface)', color: 'var(--text-muted)',
            border: '1px solid var(--border)', fontWeight: 600,
            fontSize: '0.9375rem', textDecoration: 'none',
          }}
        >
          {isEn ? tr('All Comparisons') : 'כל ההשוואות'}
        </Link>
        <Link
          href="/"
          style={{
            padding: '10px 24px', borderRadius: 999,
            background: 'var(--surface)', color: 'var(--text-muted)',
            border: '1px solid var(--border)', fontWeight: 600,
            fontSize: '0.9375rem', textDecoration: 'none',
          }}
        >
          {isEn ? tr('Home') : 'עמוד הבית'}
        </Link>
      </div>
    </div>
  );
}

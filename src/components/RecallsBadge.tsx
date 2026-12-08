'use client';

import { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useLocale } from '@/lib/localeContext';

interface Props {
  makeEn: string;
  modelEn: string;
  year?: number;
  years?: number[];
}

export default function RecallsBadge({ makeEn, modelEn, year, years }: Props) {
  const { locale } = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    // Israeli notices (Ministry of Transport) and US recalls, the same count as the recalls tab.
    const params = new URLSearchParams({ make: makeEn, model: modelEn, locale: locale === 'en' ? 'en' : 'he', il: '1' });
    if (year) params.set('year', String(year));
    else if (years?.length) params.set('years', years.join(','));
    fetch(`/api/recalls?${params}`)
      .then(r => r.json())
      .then(d => setCount((d.recalls ?? []).length))
      .catch(() => setCount(0));
  }, [makeEn, modelEn, year, locale]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!count) return null;

  return (
    <a
      href={`${pathname}?tab=recalls`}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 5,
        padding: '3px 10px', borderRadius: 999,
        background: 'rgba(220,38,38,0.1)', color: '#dc2626',
        fontSize: '0.8125rem', fontWeight: 700,
        textDecoration: 'none', border: '1px solid rgba(220,38,38,0.2)',
        transition: 'background 0.15s',
      }}
      onClick={e => {
        e.preventDefault();
        router.push(`${pathname}?tab=recalls`);
      }}
    >
      ⚠️ {count} {locale === 'en' ? (count === 1 ? 'Recall' : 'Recalls') : `ריקול${count > 1 ? 'ים' : ''}`}
    </a>
  );
}

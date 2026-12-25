'use client';

import { useEffect, useState } from 'react';
import { useLocale } from '@/lib/localeContext';
import { driveCar } from '@/lib/arDrive/cars';
import { isDevHostname } from '@/lib/devHost';

/** "Drive it" next to the AR button, dev only, for the few cars prepared for /ar-drive. */
export default function ARDriveButton({ makeSlug, modelSlug }: { makeSlug?: string; modelSlug?: string }) {
  const { locale } = useLocale();
  const [dev, setDev] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the host is known only in the browser
  useEffect(() => { setDev(isDevHostname(window.location.hostname)); }, []);

  const key = `${makeSlug}/${modelSlug}`;
  if (!dev || !driveCar(key)) return null;
  // A full page load, not <Link>: it frees the memory of the 3D viewer before the camera starts.
  return (
    <a
      href={`/ar-drive?car=${key}`}
      onClick={e => e.stopPropagation()}
      style={{
        position: 'absolute', bottom: 14, left: 10, zIndex: 20, padding: '7px 15px', borderRadius: 999,
        background: '#ffd43b', color: '#14181f', fontSize: 14, fontWeight: 800, textDecoration: 'none',
        boxShadow: '0 4px 10px rgba(0,0,0,.5)',
      }}
    >
      {locale === 'he' ? 'קח סיבוב' : locale === 'ru' ? 'Прокатись' : 'Drive it'}
    </a>
  );
}

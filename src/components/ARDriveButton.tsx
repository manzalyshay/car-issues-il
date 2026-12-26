'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useLocale } from '@/lib/localeContext';
import { DEFAULT_CAR, driveCar } from '@/lib/arDrive/cars';
import { carPagePath } from '@/lib/arDrive/backPath';
import { isDevHostname } from '@/lib/devHost';

const TEXT = {
  he: { title: 'נהיגה בסלון עם AR', car: 'הרכב: ' },
  en: { title: 'Drive a car in your room with AR', car: 'The car: ' },
  ru: { title: 'Прокатитесь по комнате в AR', car: 'Машина: ' },
} as const;

/** Entry card to /ar-drive under the media of every car model page, dev only. It names the car driven there. */
export default function ARDriveButton() {
  const { locale } = useLocale();
  const from = carPagePath(usePathname());
  const [dev, setDev] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the host is known only in the browser
  useEffect(() => { setDev(isDevHostname(window.location.hostname)); }, []);

  const car = driveCar(DEFAULT_CAR);
  if (!dev || !from || !car) return null;
  const t = locale === 'he' ? TEXT.he : locale === 'ru' ? TEXT.ru : TEXT.en;
  // A full page load, not <Link>: it frees the memory of the 3D viewer before the camera starts.
  return (
    <a href={`/ar-drive?car=${DEFAULT_CAR}&from=${from}`} className="ar-drive-card">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={car.thumb} alt="" width={84} height={52} />
      <span className="ar-drive-card-text">
        <strong>{t.title}</strong>
        <span>{t.car}<bdi>{locale === 'he' ? car.nameHe : car.name}</bdi></span>
      </span>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5l7 7-7 7" /></svg>
    </a>
  );
}

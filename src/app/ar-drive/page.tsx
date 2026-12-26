import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import ARDrive from '@/components/ARDrive';
import { carPagePath } from '@/lib/arDrive/backPath';
import { DEFAULT_CAR, driveCar } from '@/lib/arDrive/cars';
import { isDevHostname } from '@/lib/devHost';

export const metadata: Metadata = { title: 'AR drive (prototype)', robots: { index: false, follow: false } };

/** /ar-drive?car=hyundai/tucson&from=/cars/kia/sportage - prototype, 404 outside localhost and the dev worker. */
export default async function ARDrivePage({ searchParams }: { searchParams: Promise<{ car?: string | string[]; from?: string | string[] }> }) {
  const host = ((await headers()).get('host') ?? '').split(':')[0];
  if (!isDevHostname(host)) notFound();
  const { car: key, from } = await searchParams;
  const slug = typeof key === 'string' ? key : DEFAULT_CAR;
  const car = driveCar(slug);
  if (!car) notFound();
  return <ARDrive car={car} backHref={carPagePath(from) ?? `/cars/${slug}`} />;
}

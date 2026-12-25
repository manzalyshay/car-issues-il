import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import ARDrive from '@/components/ARDrive';
import { driveCar } from '@/lib/arDrive/cars';
import { isDevHostname } from '@/lib/devHost';

export const metadata: Metadata = { title: 'AR drive (prototype)', robots: { index: false, follow: false } };

/** /ar-drive?car=kia/sportage - prototype, 404 outside localhost and the dev worker. */
export default async function ARDrivePage({ searchParams }: { searchParams: Promise<{ car?: string | string[] }> }) {
  const host = ((await headers()).get('host') ?? '').split(':')[0];
  if (!isDevHostname(host)) notFound();
  const key = (await searchParams).car;
  const slug = typeof key === 'string' ? key : 'kia/sportage';
  const car = driveCar(slug);
  if (!car) notFound();
  return <ARDrive car={car} backHref={`/cars/${slug}`} />;
}

/**
 * Share-preview images (WhatsApp, iMessage/SMS, Facebook, X).
 * A page that sets its own `openGraph` loses the layout's default image, so every such page
 * must pass `images` - use these helpers: the car's photo when there is one, else a banner.
 */
import { getOgImage } from './carImages';

export type ShareLocale = 'he' | 'en' | 'ru' | 'ar';
export interface ShareImage { url: string; width: number; height: number; alt?: string }

const BANNERS = {
  default: { he: '/og/default-he.png', en: '/og/default-en.png', ru: '/og/plate-ru.png', ar: '/og/plate-ar.png' },
  plate: { he: '/og/plate-he.png', en: '/og/plate-en.png', ru: '/og/plate-ru.png', ar: '/og/plate-ar.png' },
} as const;

export function bannerImages(kind: keyof typeof BANNERS, locale: ShareLocale): ShareImage[] {
  return [{ url: BANNERS[kind][locale], width: 1200, height: 630, alt: 'CarIssues' }];
}

/** The photo of this model year, else of the model, else a banner. */
export async function carShareImages(
  car: { makeSlug: string; modelSlug: string; year?: number | null } | null | undefined,
  locale: ShareLocale,
  alt: string,
  fallback: keyof typeof BANNERS = 'default',
): Promise<ShareImage[]> {
  if (!car) return bannerImages(fallback, locale);
  const photo = await carSharePhoto(car);
  return photo ? [{ ...photo, alt }] : bannerImages(fallback, locale);
}

/** The photo a share preview of this car shows, so a page can show the same one. */
export async function carSharePhoto(car: { makeSlug: string; modelSlug: string; year?: number | null }) {
  return (car.year ? await getOgImage(car.makeSlug, car.modelSlug, car.year).catch(() => null) : null)
    ?? await getOgImage(car.makeSlug, car.modelSlug).catch(() => null);
}

/** First model of the make that has a photo (tries a few), else a banner. */
export async function makeShareImages(
  make: { slug: string; nameEn: string; models: { slug: string }[] },
  locale: ShareLocale,
): Promise<ShareImage[]> {
  const photos = await Promise.all(make.models.slice(0, 3).map(m => getOgImage(make.slug, m.slug).catch(() => null)));
  const photo = photos.find(Boolean);
  return photo ? [{ ...photo, alt: make.nameEn }] : bannerImages('default', locale);
}

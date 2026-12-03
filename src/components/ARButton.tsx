'use client';

import { useEffect, useState } from 'react';
import { useLocale } from '@/lib/localeContext';

/**
 * "View in AR" for a Sketchfab model, on phones only. Nothing is downloaded until tap:
 * on mount it asks /api/ar/{uid}/check (no file) whether this device's AR format exists;
 * the tap then opens the native AR viewer, which fetches the file from /api/ar/{uid}/model.*.
 *   - iOS: AR Quick Look via <a rel="ar"> pointing at the .usdz
 *   - Android: Google Scene Viewer intent pointing at the .glb
 * Desktop and other devices render nothing.
 */

type Platform = 'ios' | 'android';

function detectPlatform(): Platform | null {
  const a = document.createElement('a');
  if (a.relList?.supports?.('ar')) return 'ios';
  if (/android/i.test(navigator.userAgent)) return 'android';
  return null;
}

// Quick Look only treats <a rel="ar"> as AR when its sole child is an <img>, so the whole
// button is one SVG image.
const BADGE_SVG = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="76" height="32" viewBox="0 0 76 32">` +
  `<rect width="76" height="32" rx="16" fill="rgba(0,0,0,0.65)" stroke="rgba(255,255,255,0.3)"/>` +
  `<g fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round">` +
  `<path d="M24 9l-8 4.5v9L24 27l8-4.5v-9z"/><path d="M16 13.5l8 4.5 8-4.5M24 18v9"/></g>` +
  `<text x="40" y="21.5" fill="#fff" font-family="-apple-system,Roboto,sans-serif" font-size="13" font-weight="700">AR</text>` +
  `</svg>`,
)}`;

export default function ARButton({ uid, modelName }: { uid: string; modelName: string }) {
  const { t } = useLocale();
  const [platform, setPlatform] = useState<Platform | null>(null);

  useEffect(() => {
    const p = detectPlatform();
    if (!p) return;
    let cancelled = false;
    fetch(`/api/ar/${uid}/check`)
      .then(r => (r.ok ? r.json() as Promise<{ glb: boolean; usdz: boolean }> : null))
      .then(formats => {
        if (cancelled || !formats) return;
        if ((p === 'ios' && formats.usdz) || (p === 'android' && formats.glb)) setPlatform(p);
      })
      .catch(() => { /* no AR button */ });
    return () => { cancelled = true; };
  }, [uid]);

  if (!platform) return null;

  const base = `${window.location.origin}/api/ar/${uid}`;
  const href = platform === 'ios'
    ? `${base}/model.usdz`
    : `intent://arvr.google.com/scene-viewer/1.0?file=${encodeURIComponent(`${base}/model.glb`)}` +
      `&mode=ar_preferred&title=${encodeURIComponent(modelName)}` +
      `#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;` +
      `S.browser_fallback_url=${encodeURIComponent(window.location.href)};end;`;

  return (
    <a
      href={href}
      rel={platform === 'ios' ? 'ar' : undefined}
      aria-label={`${t.viewer3d.viewAr}: ${modelName}`}
      title={t.viewer3d.viewAr}
      onClick={e => e.stopPropagation()}
      style={{ position: 'absolute', bottom: 10, right: 10, zIndex: 20, lineHeight: 0 }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={BADGE_SVG} alt={t.viewer3d.viewAr} width={76} height={32} />
    </a>
  );
}

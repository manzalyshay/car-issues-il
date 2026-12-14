'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLocale } from '@/lib/localeContext';

/**
 * "View in AR" for a Sketchfab model, on phones only. Nothing is downloaded until tap:
 * on mount it asks /api/ar/{uid}/check (no file) whether this device's AR format exists;
 * the tap then opens the native AR viewer, which fetches the file from /api/ar/{uid}/model.*.
 *   - iOS: AR Quick Look via <a rel="ar"> pointing at the .usdz
 *   - Android: Google Scene Viewer intent pointing at the .glb
 * Desktop and other devices render nothing.
 *
 * Dev-only for now: shown on the Cloudflare dev worker (car-issues-il-dev.*.workers.dev and its
 * preview URLs) and on localhost, never on the production domains.
 */

type Platform = 'ios' | 'android';

function isDevHost(): boolean {
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h.includes('car-issues-il-dev');
}

function detectPlatform(): Platform | null {
  const ua = navigator.userAgent;
  const a = document.createElement('a');
  if (a.relList?.supports?.('ar')) return 'ios';
  // Chrome, Edge, Firefox, the Google app and DuckDuckGo on iPhone/iPad run on WKWebView,
  // which answers no to relList.supports('ar') yet still opens AR Quick Look for rel="ar"
  // links (the same exception Google's <model-viewer> makes).
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS && /CriOS\/|EdgiOS\/|FxiOS\/|GSA\/|DuckDuckGo\//.test(ua)) return 'ios';
  if (/android/i.test(ua)) return 'android';
  return null;
}

// Quick Look only treats <a rel="ar"> as AR when its sole child is an <img>, so the whole
// button is one SVG image: a hand-drawn ("sketchy") pill, "AR" circled on the left and the
// localized label on the right. The outlines wobble via a turbulence filter whose seed
// steps, like a pen sketch that "boils".
const FONT = '700 14px -apple-system, Roboto, "Noto Sans Hebrew", Arial, sans-serif';
const AR_FONT = '900 13px -apple-system, Roboto, Arial, sans-serif';
const H = 42;

function escapeXml(s: string) {
  return s.replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`);
}

function buildBadge(label: string): { src: string; width: number } {
  const ctx = document.createElement('canvas').getContext('2d');
  if (ctx) ctx.font = FONT;
  const textW = Math.ceil(ctx?.measureText(label).width ?? label.length * 8);
  const circle = 30, padL = 7, gap = 10, padR = 18;
  const width = padL + circle + gap + textW + padR;
  const cy = H / 2, arX = padL + circle / 2, textX = padL + circle + gap + textW / 2;
  const r = (H - 8) / 2;
  const pill = (inset: number) =>
    `<rect x="${3 + inset}" y="${4 + inset}" width="${width - 6 - inset * 2}" height="${H - 8 - inset * 2}" rx="${r - inset}"`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${H}" viewBox="0 0 ${width} ${H}">` +
    `<defs><filter id="s" x="-5%" y="-20%" width="110%" height="140%">` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="1">` +
    `<animate attributeName="seed" values="1;4;7" dur="0.5s" calcMode="discrete" repeatCount="indefinite"/></feTurbulence>` +
    `<feDisplacementMap in="SourceGraphic" scale="2.6"/></filter></defs>` +
    `${pill(0)} fill="rgba(12,14,24,0.82)"/>` +
    `<g filter="url(#s)" fill="none" stroke-linecap="round">` +
    `${pill(0)} stroke="#fff" stroke-width="2"/>` +
    `${pill(1.5)} stroke="#fff" stroke-opacity="0.45" stroke-width="1.2" transform="rotate(-0.6 ${width / 2} ${cy})"/>` +
    `<ellipse cx="${arX}" cy="${cy}" rx="${circle / 2 - 1}" ry="${circle / 2 - 3}" stroke="#ffd43b" stroke-width="2.2"/>` +
    `<ellipse cx="${arX + 0.8}" cy="${cy - 0.5}" rx="${circle / 2 - 2}" ry="${circle / 2 - 4}" stroke="#ffd43b" stroke-opacity="0.5" stroke-width="1.2" transform="rotate(-8 ${arX} ${cy})"/>` +
    `</g>` +
    `<text x="${arX}" y="${cy + 4.6}" fill="#ffd43b" style='font:${AR_FONT}' text-anchor="middle" direction="ltr">AR</text>` +
    `<text x="${textX}" y="${cy + 5}" fill="#fff" style='font:${FONT}' text-anchor="middle">${escapeXml(label)}</text>` +
    `</svg>`;
  return { src: `data:image/svg+xml,${encodeURIComponent(svg)}`, width };
}

export default function ARButton({ uid, modelName }: { uid: string; modelName: string }) {
  const { t } = useLocale();
  const [platform, setPlatform] = useState<Platform | null>(null);
  const badge = useMemo(
    () => (platform ? buildBadge(t.viewer3d.arBadge) : null),
    [platform, t.viewer3d.arBadge],
  );

  useEffect(() => {
    if (!isDevHost()) return;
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

  if (!platform || !badge) return null;

  const base = `${window.location.origin}/api/ar/${uid}`;
  // ?v=2: real-size files; phones may hold the old toy-size ones under the plain URL.
  const href = platform === 'ios'
    ? `${base}/model.usdz?v=2`
    : `intent://arvr.google.com/scene-viewer/1.0?file=${encodeURIComponent(`${base}/model.glb?v=2`)}` +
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
      style={{
        position: 'absolute', bottom: 10, right: 10, zIndex: 20, lineHeight: 0,
        filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.5))',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={badge.src} alt={t.viewer3d.viewAr} width={badge.width} height={H} />
    </a>
  );
}

'use client';

/**
 * Shows a car's 3D model from our own copy (the GLB stored in R2 by the AR route) instead of
 * the Sketchfab embed, so the model stays on the page even if Sketchfab removes it.
 * It loads by itself once the viewer is on screen and the page has finished loading (the
 * parent sets autoStart then, as it did for the Sketchfab embed); the car photo fills the
 * slot meanwhile. A failed load shows a retry button. The viewer is Google's <model-viewer>, loaded on that tap from a
 * pinned CDN build (it bundles its own three.js, so it doesn't clash with the site's).
 */
import { createElement, useEffect, useState } from 'react';

const MODEL_VIEWER_SRC = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@4.4.0/dist/model-viewer.min.js';
let loading: Promise<void> | null = null;

function loadModelViewer(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (customElements.get('model-viewer')) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.type = 'module';
    s.src = MODEL_VIEWER_SRC;
    s.onload = () => customElements.whenDefined('model-viewer').then(() => resolve());
    s.onerror = () => { loading = null; reject(new Error('model-viewer failed to load')); };
    document.head.appendChild(s);
  });
  return loading;
}

interface Props {
  uid: string;
  modelName: string;
  author: string | null;
  posterUrl: string | null;
  isHe: boolean;
  /** Start loading (the parent sets it when the viewer is on screen after page load). */
  autoStart: boolean;
}

export default function OwnModelViewer({ uid, modelName, author, posterUrl, isHe, autoStart }: Props) {
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');

  const start = () => {
    setState('loading');
    loadModelViewer().then(() => setState('ready'), () => setState('error'));
  };

  useEffect(() => {
    if (!autoStart) return;
    let cancelled = false;
    loadModelViewer().then(() => !cancelled && setState('ready'), () => !cancelled && setState('error'));
    return () => { cancelled = true; };
  }, [autoStart]);

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      {state === 'ready' && createElement('model-viewer', {
        src: `/api/ar/${uid}/model.glb`,
        alt: `${modelName} 3D`,
        // The car photo stays up while the 10-15MB model downloads
        ...(posterUrl ? { poster: posterUrl } : {}),
        'camera-controls': true,
        'auto-rotate': true,
        'touch-action': 'pan-y',
        'shadow-intensity': '1',
        exposure: '1',
        style: { width: '100%', height: '100%', display: 'block', background: '#111' },
      })}

      {state !== 'ready' && (
        <button
          type="button"
          onClick={start}
          disabled={state !== 'error'}
          aria-label={isHe ? `הצג את ${modelName} בתלת מימד` : `View ${modelName} in 3D`}
          style={{
            position: 'absolute', inset: 0, width: '100%', height: '100%', padding: 0,
            border: 'none', cursor: state === 'error' ? 'pointer' : 'default', background: '#111',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          {posterUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={posterUrl} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.8 }} />
          )}
          <span style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.15) 100%)' }} />
          <span style={{
            position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '10px 18px', borderRadius: 999, background: 'rgba(0,0,0,0.65)',
            border: '1px solid rgba(255,255,255,0.25)', color: '#fff', fontWeight: 700, fontSize: '0.9rem',
          }}>
            {state === 'error'
              ? (isHe ? 'לא נטען, נסו שוב' : "Couldn't load, try again")
              : `🔷 ${modelName}`}
          </span>
        </button>
      )}

      {author && (
        <span style={{
          position: 'absolute', bottom: 6, insetInlineStart: 8, zIndex: 5, pointerEvents: 'none',
          fontSize: '0.65rem', color: 'rgba(255,255,255,0.75)', textShadow: '0 1px 2px rgba(0,0,0,0.8)',
        }}>
          {isHe ? `מודל: ${author} (CC BY)` : `Model: ${author} (CC BY)`}
        </span>
      )}
    </div>
  );
}

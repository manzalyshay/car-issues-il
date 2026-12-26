'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale } from '@/lib/localeContext';
import type { DriveCar } from '@/lib/arDrive/cars';
import type { DriveScene } from '@/lib/arDrive/scene';
import { ENGINE_CREDIT, askMotionPermission, startTracker, type Tracker } from '@/lib/arDrive/tracker';

/**
 * Prototype (dev only): drive a toy-size car on the floor in front of you. On phones the camera
 * runs in the page (lib/arDrive/tracker), on iPhone too; without a camera the same car drives in
 * a plain 3D room. Nothing heavy is downloaded before the visitor picks one of the two.
 */

const TEXT = {
  he: {
    title: 'נוהגים בסלון', intro: 'כוון את המצלמה לרצפה, הקש כדי להניח את הרכב, וסע עם הג׳ויסטיק.',
    start: 'התחל עם המצלמה', plain: 'נסיעה בלי מצלמה', loading: 'טוען...', scan: 'הזז את הטלפון לאט מצד לצד',
    tap: 'כוון לרצפה והקש כדי להניח את הרכב', lost: 'קשה לזהות את הרצפה. כוון לאזור מואר עם פרטים',
    noCamera: 'אין גישה למצלמה. אפשר לאשר אותה בהגדרות הדפדפן ולנסות שוב.',
    noMotion: 'צריך לאשר גישה לתנועת הטלפון. טען את הדף מחדש ונסה שוב.',
    failed: 'ה-AR לא עלה במכשיר הזה.', retry: 'נסה שוב', close: 'סגירה', again: 'הנח מחדש',
    smaller: 'הקטנת הרכב', bigger: 'הגדלת הרכב', stick: 'ג׳ויסטיק נהיגה', about: 'כ-',
    privacy: 'תמונת המצלמה מעובדת בטלפון ולא נשמרת.', phone: 'נהיגה ב-AR עובדת בטלפון. כאן אפשר לנסוע בלי מצלמה, גם עם מקשי החצים.',
    model: 'מודל', changes: 'עם שינויים', cm: 'ס״מ', m: 'מ׳',
  },
  en: {
    title: 'Drive it at home', intro: 'Point the camera at the floor, tap to place the car, and drive with the joystick.',
    start: 'Start with the camera', plain: 'Drive without a camera', loading: 'Loading...', scan: 'Move your phone slowly from side to side',
    tap: 'Aim at the floor and tap to place the car', lost: 'Having trouble finding the floor. Aim at a bright, detailed area',
    noCamera: 'No camera access. Allow it in your browser settings and try again.',
    noMotion: 'Motion access is needed. Reload the page and try again.',
    failed: 'AR did not start on this device.', retry: 'Try again', close: 'Close', again: 'Place again',
    smaller: 'Smaller car', bigger: 'Bigger car', stick: 'Driving joystick', about: '~',
    privacy: 'The camera image is processed on your phone and is not saved.', phone: 'AR driving works on a phone. Here you can drive without a camera, with the arrow keys too.',
    model: 'Model', changes: 'modified', cm: 'cm', m: 'm',
  },
} as const;

const SIZES = [0.2, 0.3, 0.45, 0.7, 1.2, 0]; // metres; 0 = real size
const DEFAULT_SIZE = 1;
const STICK_R = 62, KNOB_R = 27;

type Phase = 'intro' | 'starting' | 'running' | 'error';
type Failure = 'noCamera' | 'noMotion' | 'failed';

const isPhone = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const button: React.CSSProperties = {
  border: '1px solid rgba(255,255,255,.28)', borderRadius: 14, padding: '13px 20px', fontSize: 16, fontWeight: 700,
  color: '#fff', background: 'rgba(12,14,24,.72)', cursor: 'pointer', fontFamily: 'inherit',
};
const small: React.CSSProperties = { ...button, minWidth: 44, height: 44, padding: '0 12px', fontSize: 15 };

export default function ARDrive({ car, backHref }: { car: DriveCar; backHref: string }) {
  const { locale } = useLocale();
  const t = locale === 'he' ? TEXT.he : TEXT.en;
  const carName = locale === 'he' ? car.nameHe : car.name;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<DriveScene | null>(null);
  const trackerRef = useRef<Tracker | null>(null);
  const cleanup = useRef<(() => void) | null>(null);
  const sizeRef = useRef(DEFAULT_SIZE);

  const [phase, setPhase] = useState<Phase>('intro');
  const [failure, setFailure] = useState<Failure>('failed');
  const [phone, setPhone] = useState<boolean | null>(null);
  const [ar, setAr] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [tracking, setTracking] = useState<'starting' | 'ok' | 'lost'>('starting');
  const [size, setSize] = useState(DEFAULT_SIZE);
  // A canvas keeps its first WebGL context, so every start gets a new one.
  const [run, setRun] = useState(0);

  const metres = useCallback((i: number) => SIZES[i] || car.length, [car.length]);

  useEffect(() => { setPhone(isPhone()); return () => cleanup.current?.(); }, []);

  const fail = useCallback((why: Failure, err?: unknown) => {
    if (err) console.error('AR drive', err);
    cleanup.current?.();
    setFailure(why);
    setPhase('error');
  }, []);

  const begin = async (withCamera: boolean) => {
    // Straight from the tap: iPhone refuses the motion question otherwise.
    const motion = withCamera ? askMotionPermission() : Promise.resolve(true);
    cleanup.current?.();
    setRun(r => r + 1);
    setAr(withCamera); setPlaced(false); setTracking('starting'); setPhase('starting');
    if (!(await motion)) return fail('noMotion');

    const abort = new AbortController();
    let raf = 0;
    const fit = () => {
      const c = canvasRef.current;
      if (!c) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
      if (withCamera) { c.width = w; c.height = h; } else sceneRef.current?.resize(w, h);
    };
    cleanup.current = () => {
      cleanup.current = null;
      abort.abort();
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      try { trackerRef.current?.stop(); } catch { /* it may have failed before it ran */ }
      trackerRef.current = null;
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };

    try {
      const { DriveScene } = await import('@/lib/arDrive/scene');
      const canvas = canvasRef.current;
      if (abort.signal.aborted || !canvas) return;
      const length = () => metres(sizeRef.current);
      window.addEventListener('resize', fit);

      const ready = async (scene: DriveScene) => {
        sceneRef.current = scene;
        (window as unknown as { __arDrive?: DriveScene }).__arDrive = scene; // for checks from the console
        await scene.load();
        if (!abort.signal.aborted) setPhase('running');
      };

      if (!withCamera) {
        const scene = new DriveScene(car, false, canvas, 1, 1, length());
        sceneRef.current = scene;
        fit();
        await ready(scene);
        if (abort.signal.aborted) return;
        scene.camera.position.set(0, 1, 1);
        scene.camera.lookAt(0, 0, 0);
        scene.camera.updateMatrixWorld(true);
        scene.place(0, 0);
        setPlaced(true);
        const loop = (now: number) => { scene.frame(now); raf = requestAnimationFrame(loop); };
        raf = requestAnimationFrame(loop);
        return;
      }

      fit();
      const tracker = await startTracker(canvas, {
        onStart: (gl, w, h) => { ready(new DriveScene(car, true, canvas, w, h, length(), gl)).catch(e => fail('failed', e)); },
        onResize: (w, h) => sceneRef.current?.resize(w, h),
        onPose: p => sceneRef.current?.setPose(p),
        onRender: () => sceneRef.current?.frame(performance.now()),
        onTracking: ok => setTracking(prev => (ok ? 'ok' : prev === 'starting' ? 'starting' : 'lost')),
        onError: (kind, err) => fail(kind === 'camera' ? 'noCamera' : 'failed', err),
      }, abort.signal);
      if (abort.signal.aborted) tracker?.stop(); else trackerRef.current = tracker;
    } catch (err) {
      if (!abort.signal.aborted) fail('failed', err);
    }
  };

  // Arrow keys / WASD on a computer
  useEffect(() => {
    const held = new Set<string>();
    const KEYS: Record<string, string> = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
    const apply = () => {
      const i = sceneRef.current?.input;
      if (i) { i.throttle = +held.has('u') - +held.has('d'); i.steer = +held.has('r') - +held.has('l'); }
    };
    const down = (e: KeyboardEvent) => { const k = KEYS[e.code]; if (k && sceneRef.current) { held.add(k); apply(); e.preventDefault(); } };
    const up = (e: KeyboardEvent) => { const k = KEYS[e.code]; if (k && held.delete(k)) apply(); };
    const drop = () => { if (held.size) { held.clear(); apply(); } };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', drop);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', drop); };
  }, []);

  const tapFloor = (e: React.PointerEvent) => {
    if (phase !== 'running' || !ar || placed) return;
    const x = (e.clientX / window.innerWidth) * 2 - 1, y = 1 - (e.clientY / window.innerHeight) * 2;
    if (sceneRef.current?.place(x, y)) setPlaced(true);
  };

  const resizeCar = (step: number) => {
    const i = Math.min(SIZES.length - 1, Math.max(0, size + step));
    sizeRef.current = i;
    setSize(i);
    if (sceneRef.current) sceneRef.current.length = metres(i);
  };

  const placeAgain = () => {
    if (sceneRef.current) sceneRef.current.placed = false;
    trackerRef.current?.recenter(); // also puts the floor back if it drifted
    setPlaced(false);
  };

  const len = metres(size);
  const sizeLabel = `${t.about}${len < 1 ? `${Math.round(len * 100)} ${t.cm}` : `${len.toFixed(1)} ${t.m}`}`;
  const hint = phase !== 'running' || !ar ? null
    : tracking === 'lost' ? t.lost : tracking === 'starting' ? t.scan : placed ? null : t.tap;

  return (
    <div
      role="dialog" aria-modal="true" aria-label={`${t.title}: ${carName}`}
      style={{ position: 'fixed', inset: 0, zIndex: 10000, background: '#0c1220', color: '#fff', overflow: 'hidden', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
    >
      <canvas
        key={run} ref={canvasRef} onPointerDown={tapFloor}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', visibility: phase === 'intro' || phase === 'error' ? 'hidden' : 'visible' }}
      />

      <a href={backHref} aria-label={t.close} style={{ ...small, position: 'absolute', top: 'calc(12px + env(safe-area-inset-top))', insetInlineEnd: 12, zIndex: 3, display: 'grid', placeItems: 'center', textDecoration: 'none' }}>✕</a>

      {(phase === 'intro' || phase === 'error') && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 24, overflowY: 'auto', touchAction: 'auto' }}>
          <div style={{ maxWidth: 380, display: 'grid', gap: 14, textAlign: 'center' }}>
            <h1 style={{ fontSize: 30, fontWeight: 800, margin: 0 }}>{t.title}</h1>
            <p style={{ margin: 0, color: '#ffd43b', fontWeight: 700 }}><bdi>{carName}</bdi></p>
            <p role={phase === 'error' ? 'alert' : undefined} style={{ margin: 0, fontSize: 16, lineHeight: 1.6, color: '#d5dceb' }}>
              {phase === 'error' ? t[failure] : phone === false ? t.phone : t.intro}
            </p>
            {phone && (
              <button type="button" onClick={() => void begin(true)} style={{ ...button, background: '#ffd43b', color: '#14181f', border: 'none' }}>
                {phase === 'error' ? t.retry : t.start}
              </button>
            )}
            {phone !== null && (
              <button type="button" onClick={() => void begin(false)} style={phone ? button : { ...button, background: '#ffd43b', color: '#14181f', border: 'none' }}>{t.plain}</button>
            )}
            {phone && <p style={{ margin: 0, fontSize: 13, color: '#a9b4c9' }}>{t.privacy}</p>}
            <p dir="ltr" style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: '#a9b4c9' }}>
              <bdi>{t.model}</bdi>: <a href={car.credit.url} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>{car.credit.title}</a>, {car.credit.author},{' '}
              <a href={car.credit.licenseUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>{car.credit.license}</a>, <bdi>{t.changes}</bdi><br />
              <a href={ENGINE_CREDIT.licenseUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>{ENGINE_CREDIT.text} License, no warranty</a>
            </p>
          </div>
        </div>
      )}

      {(phase === 'starting' || hint) && (
        <p role="status" style={{ position: 'absolute', top: 'calc(70px + env(safe-area-inset-top))', left: 20, right: 20, margin: '0 auto', width: 'fit-content', maxWidth: 340, padding: '10px 16px', borderRadius: 12, background: 'rgba(12,14,24,.78)', fontSize: 16, fontWeight: 600, textAlign: 'center', pointerEvents: 'none' }}>
          {phase === 'starting' ? t.loading : hint}
        </p>
      )}

      {phase === 'running' && (
        <div dir="ltr" style={{ position: 'absolute', left: 0, right: 0, bottom: 'calc(22px + env(safe-area-inset-bottom))', padding: '0 20px', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', pointerEvents: 'none' }}>
          <div style={{ display: 'grid', gap: 8, justifyItems: 'start', pointerEvents: 'auto' }}>
            {ar && placed && <button type="button" onClick={placeAgain} style={small}>{t.again}</button>}
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button type="button" aria-label={t.smaller} disabled={size === 0} onClick={() => resizeCar(-1)} style={{ ...small, opacity: size === 0 ? 0.45 : 1 }}>−</button>
              <bdi aria-live="polite" style={{ minWidth: 66, textAlign: 'center', fontSize: 14, fontWeight: 700, textShadow: '0 1px 3px #000' }}>{sizeLabel}</bdi>
              <button type="button" aria-label={t.bigger} disabled={size === SIZES.length - 1} onClick={() => resizeCar(1)} style={{ ...small, opacity: size === SIZES.length - 1 ? 0.45 : 1 }}>+</button>
            </div>
          </div>
          {placed && <Joystick label={t.stick} onMove={(steer, throttle) => { const i = sceneRef.current?.input; if (i) { i.steer = steer; i.throttle = throttle; } }} />}
        </div>
      )}
    </div>
  );
}

function Joystick({ label, onMove }: { label: string; onMove: (x: number, y: number) => void }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const finger = useRef<number | null>(null);

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (finger.current !== e.pointerId) return;
    const b = e.currentTarget.getBoundingClientRect(), max = STICK_R - KNOB_R / 2;
    let x = (e.clientX - b.left - b.width / 2) / max, y = (e.clientY - b.top - b.height / 2) / max;
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    setKnob({ x: x * max, y: y * max });
    const dead = (v: number) => (Math.abs(v) < 0.12 ? 0 : v);
    onMove(dead(x), dead(-y));
  };
  const release = (e: React.PointerEvent) => {
    if (finger.current !== e.pointerId) return;
    finger.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div
      role="application" aria-label={label}
      onPointerDown={e => { if (finger.current !== null) return; finger.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
      onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      style={{ position: 'relative', width: STICK_R * 2, height: STICK_R * 2, borderRadius: '50%', background: 'rgba(12,14,24,.45)', border: '3px solid rgba(255,255,255,.85)', touchAction: 'none', pointerEvents: 'auto', cursor: 'grab' }}
    >
      <div style={{ position: 'absolute', left: '50%', top: '50%', width: KNOB_R * 2, height: KNOB_R * 2, margin: -KNOB_R, borderRadius: '50%', background: '#ffd43b', transform: `translate(${knob.x}px, ${knob.y}px)`, boxShadow: '0 3px 10px rgba(0,0,0,.4)' }} />
    </div>
  );
}

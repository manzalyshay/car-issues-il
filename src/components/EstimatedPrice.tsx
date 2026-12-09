'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  /** The price as shown, e.g. "כ-₪260K". */
  label: string;
  /** Tooltip heading and lines. */
  title: string;
  lines: string[];
  source?: { name: string; url: string } | null;
  style?: React.CSSProperties;
}

/** An estimated price with a "*" that opens an explanation on hover, tap or keyboard focus. */
export default function EstimatedPrice({ label, title, lines, source, style }: Props) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  // Fixed position, clamped inside the screen: the price can sit at the edge of a card
  // with overflow hidden, in either text direction.
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const measure = () => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const margin = 12;
    const width = Math.min(300, vw - margin * 2);
    const centre = r.left + r.width / 2 - width / 2;
    setPos({ top: r.bottom + 6, left: Math.max(margin, Math.min(centre, vw - width - margin)), width });
  };
  // Hover opens it; leaving closes it after a moment, so the pointer can reach the tooltip.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = () => { if (timer.current) clearTimeout(timer.current); measure(); setOpen(true); };
  const hideSoon = () => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(false), 200); };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  });

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || document.getElementById(id)?.contains(t)) return;
      setOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open, id]);

  return (
    <span ref={ref} style={{ position: 'relative', display: 'inline-flex', alignItems: 'baseline', ...style }}
      onMouseEnter={show} onMouseLeave={hideSoon}>
      <span>{label}</span>
      <button type="button" aria-expanded={open} aria-describedby={open ? id : undefined} aria-label={title}
        onClick={show} onFocus={show}
        style={{ background: 'none', border: 'none', padding: '0 2px', margin: 0, cursor: 'help', color: 'inherit', font: 'inherit', lineHeight: 1 }}>
        *
      </button>
      {open && pos && createPortal(
        <span id={id} role="tooltip" dir="auto" onMouseEnter={show} onMouseLeave={hideSoon} style={{
          position: 'fixed', top: pos.top, left: pos.left, zIndex: 1000,
          width: pos.width, padding: '10px 12px', borderRadius: 10,
          background: '#ffffff', color: '#1a2233', border: '1px solid #d0d7e2', opacity: 1,
          boxShadow: '0 6px 20px rgba(0,0,0,0.35)', fontSize: 12.5, fontWeight: 400, lineHeight: 1.5,
          textAlign: 'start', whiteSpace: 'normal', textTransform: 'none', letterSpacing: 0,
        }}>
          <strong style={{ display: 'block', marginBottom: 4 }}>{title}</strong>
          {lines.map((l, i) => <span key={i} dir="auto" style={{ display: 'block' }}>{l}</span>)}
          {source && (
            <a href={source.url} target="_blank" rel="noopener noreferrer nofollow" style={{ display: 'block', marginTop: 4, color: '#2563eb' }}>
              {source.name}
            </a>
          )}
        </span>,
        document.body,
      )}
    </span>
  );
}

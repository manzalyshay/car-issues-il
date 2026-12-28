'use client';

import { useState, useRef, useEffect } from 'react';
import StarRating from './StarRating';
import type { Review } from '@/data/reviews';
import { useAuth, displayName } from '@/lib/authContext';
import { useLocale } from '@/lib/localeContext';
import { trackEvent } from '@/lib/analytics';

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id: string) => void;
      remove: (id: string) => void;
    };
  }
}

interface Props {
  makeSlug: string;
  modelSlug: string;
  year?: number;           // if omitted, a year selector is shown
  years?: number[];        // available years for selector
  trims?: string[];        // sub-model options from DB (not year-specific)
  trimsByYear?: Record<number, string[]>; // when given, only the chosen year's trims are offered
  initialRating?: number;  // pre-selected star rating (from star picker before form)
  onSuccess: (review: Review) => void;
}

const CATEGORY_KEYS: Review['category'][] = ['mechanical', 'electrical', 'comfort', 'safety', 'general'];

const CLOUDINARY_CLOUD  = 'leash';
const CLOUDINARY_PRESET = 'leash_upload';
const CLOUDINARY_URL    = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`;

async function uploadToCloudinary(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', CLOUDINARY_PRESET);
  const res = await fetch(CLOUDINARY_URL, { method: 'POST', body: formData });
  if (!res.ok) throw new Error('upload_error');
  const data = await res.json();
  return data.secure_url as string;
}

function newSubmitKey(): string {
  // randomUUID needs a secure context; the fallback still gives a 32-hex-char key.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

export default function ReviewForm({ makeSlug, modelSlug, year: yearProp, years, trims, trimsByYear, initialRating, onSuccess }: Props) {
  const { user } = useAuth();
  const { tr, t, locale } = useLocale();
  const rf = t.reviewForm;

  const [authorName, setAuthorName] = useState('');
  const [selectedYear, setSelectedYear] = useState<number | ''>(yearProp ?? '');
  const [rating, setRating]         = useState(initialRating ?? 5);
  const [title, setTitle]           = useState('');
  const [body, setBody]             = useState('');
  const [category, setCategory]     = useState<Review['category']>('general');
  const [subModel, setSubModel]     = useState('');
  const [mileage, setMileage]       = useState('');
  const [images, setImages]         = useState<string[]>([]);
  const [uploading, setUploading]   = useState(false);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');
  const [success, setSuccess]       = useState(false);
  const fileInputRef                = useRef<HTMLInputElement>(null);
  const captchaRef                  = useRef<HTMLDivElement>(null);
  const captchaWidgetId             = useRef<string | null>(null);
  const captchaToken                = useRef<string>('');
  // One key per fill, sent with every attempt: if a submit was saved but its response
  // failed, the retry gets the saved review back instead of publishing a second one.
  const submitKey                   = useRef<string>('');

  // Load Turnstile widget (only for guests; logged-in users are trusted)
  useEffect(() => {
    if (user || !TURNSTILE_SITE_KEY) return;
    const scriptId = 'cf-turnstile-script';
    const load = () => {
      if (!captchaRef.current || !window.turnstile) return;
      captchaWidgetId.current = window.turnstile.render(captchaRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: 'auto',
        language: 'he',
        callback: (token: string) => { captchaToken.current = token; },
        'expired-callback': () => { captchaToken.current = ''; },
      });
    };
    if (window.turnstile) { load(); return; }
    if (!document.getElementById(scriptId)) {
      const s = document.createElement('script');
      s.id = scriptId;
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      s.async = true;
      s.defer = true;
      s.onload = load;
      document.head.appendChild(s);
    } else {
      const interval = setInterval(() => { if (window.turnstile) { clearInterval(interval); load(); } }, 200);
    }
    return () => {
      if (captchaWidgetId.current && window.turnstile) {
        window.turnstile.remove(captchaWidgetId.current);
      }
    };
  }, [user]);

  const year = yearProp ?? (selectedYear !== '' ? selectedYear : undefined);
  // Year-specific trims when we have them (no year chosen yet -> no list); otherwise the model-wide list.
  const trimOptions = trimsByYear ? (year ? trimsByYear[year] ?? [] : []) : (trims ?? []);

  const effectiveName = user ? displayName(user) : authorName;

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    if (images.length + files.length > 4) {
      setError(rf.errUploadLimit);
      return;
    }
    setUploading(true);
    setError('');
    try {
      const urls = await Promise.all(files.map(uploadToCloudinary));
      setImages((prev) => [...prev, ...urls]);
    } catch {
      setError(rf.errUpload);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveName.trim()) { setError(rf.errName); return; }
    if (!body.trim()) { setError(rf.errBody); return; }
    if (!year) { setError(rf.errYear); return; }

    // CAPTCHA check for guests only
    if (!user && TURNSTILE_SITE_KEY && !captchaToken.current) {
      setError(rf.errCaptcha);
      return;
    }

    setLoading(true);
    setError('');
    if (!submitKey.current) submitKey.current = newSubmitKey();

    try {
      const resp = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          makeSlug, modelSlug, year,
          authorName: effectiveName.trim(),
          userId: user?.id,
          rating,
          title: title.trim(),
          body: body.trim(),
          category,
          subModel: subModel.trim() || undefined,
          mileage: mileage ? parseInt(mileage) : undefined,
          images,
          captchaToken: captchaToken.current || undefined,
          clientKey: submitKey.current,
        }),
      });

      if (!resp.ok) throw new Error(locale !== 'he' ? tr('Error saving review') : 'שגיאה בשמירת הביקורת');
      const data = await resp.json();
      submitKey.current = ''; // the next review from this form is a new submission
      setSuccess(true);
      trackEvent('review_submitted', { car: `${makeSlug}/${modelSlug}` });
      onSuccess(data.review);
      setAuthorName(''); setTitle(''); setBody(''); setMileage(''); setSubModel('');
      setRating(5); setCategory('general'); setImages([]);
      if (!yearProp) setSelectedYear('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : (locale !== 'he' ? tr('Unknown error') : 'שגיאה לא ידועה'));
      // Turnstile tokens are single-use: get a fresh one so the retry isn't rejected.
      if (captchaWidgetId.current && window.turnstile) {
        captchaToken.current = '';
        window.turnstile.reset(captchaWidgetId.current);
      }
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="card" style={{ padding: 24, textAlign: 'center', background: 'rgba(34,197,94,.05)', borderColor: 'rgba(34,197,94,.2)' }}>
        <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
        <h3 style={{ fontWeight: 700, marginBottom: 8, color: '#16a34a' }}>{rf.successTitle}</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9375rem' }}>{rf.successBody}</p>
        <button onClick={() => setSuccess(false)} className="btn btn-outline" style={{ marginTop: 16 }}>{rf.addAnother}</button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="card" style={{ padding: '18px 20px' }}>
      <h3 style={{ fontWeight: 700, fontSize: '1rem', marginBottom: 16 }}>{rf.title}</h3>

      {/* Year selector - only when year not fixed by page */}
      {!yearProp && years && years.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>{rf.yearLabel} <span style={{ color: 'var(--accent)' }}>{rf.required}</span></label>
          <select
            value={selectedYear}
            onChange={(e) => { setSelectedYear(e.target.value ? Number(e.target.value) : ''); setSubModel(''); }}
            style={{ ...inputStyle, cursor: 'pointer' }}
            required
          >
            <option value="">{rf.selectYear}</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      )}

      {/* Sub-model / trim */}
      {trimOptions.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>{rf.trimLabel} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>{rf.trimOptional}</span></label>
          <select
            value={subModel}
            onChange={(e) => setSubModel(e.target.value)}
            style={{ ...inputStyle, cursor: 'pointer' }}
          >
            <option value="">{rf.selectTrim}</option>
            {trimOptions.map((trim) => <option key={trim} value={trim}>{trim}</option>)}
          </select>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 14 }}>
        {/* Author - shown only for guests */}
        {!user && (
          <div>
            <label style={labelStyle}>{rf.nameLabel} <span style={{ color: 'var(--accent)' }}>{rf.required}</span></label>
            <input
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder={rf.namePlaceholder}
              maxLength={50}
              style={inputStyle}
              required
            />
          </div>
        )}

        {/* Category */}
        <div>
          <label style={labelStyle}>{rf.categoryLabel}</label>
          <select value={category} onChange={(e) => setCategory(e.target.value as Review['category'])} style={{ ...inputStyle, cursor: 'pointer' }}>
            {CATEGORY_KEYS.map((key) => <option key={key} value={key}>{rf.categories[key]}</option>)}
          </select>
        </div>

        {/* Mileage */}
        <div>
          <label style={labelStyle}>{rf.mileageLabel}</label>
          <input
            type="number"
            value={mileage}
            onChange={(e) => setMileage(e.target.value)}
            placeholder={rf.mileagePlaceholder}
            min={0}
            max={500000}
            style={inputStyle}
          />
        </div>
      </div>

      {/* Rating - compact, since star was already picked before opening the form */}
      <div style={{ marginBottom: 14 }}>
        <label style={labelStyle}>{rf.ratingLabel}</label>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <StarRating rating={rating} size={22} interactive onChange={setRating} />
          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{rf.ratingLabels[rating as keyof typeof rf.ratingLabels]}</span>
        </div>
      </div>

      {/* Title */}
      <div style={{ marginBottom: 16 }}>
        <label style={labelStyle}>{rf.titleLabel} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>{rf.titleOptional}</span></label>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={rf.titlePlaceholder}
          maxLength={100}
          style={inputStyle}
        />
      </div>

      {/* Body */}
      <div style={{ marginBottom: 16 }}>
        <label style={labelStyle}>
          {rf.bodyLabel} <span style={{ color: 'var(--accent)' }}>{rf.required}</span>
          <span style={{ color: 'var(--text-muted)', fontWeight: 400, marginRight: 8 }}>({body.length}/2000)</span>
        </label>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={rf.bodyPlaceholder}
          maxLength={2000}
          rows={3}
          style={{ ...inputStyle, resize: 'vertical', height: 'auto', paddingTop: 10, paddingBottom: 10 }}
          required
        />
      </div>

      {/* Images */}
      <div style={{ marginBottom: 20 }}>
        <label style={labelStyle}>{rf.photosLabel}</label>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: images.length ? 8 : 0 }}>
          {images.map((url, i) => (
            <div key={i} style={{ position: 'relative', width: 80, height: 80 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" style={{ width: 80, height: 80, objectFit: 'cover', borderRadius: 8, border: '1.5px solid var(--border)' }} />
              <button
                type="button"
                onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                style={{
                  position: 'absolute', top: -6, right: -6,
                  width: 20, height: 20, borderRadius: '50%',
                  background: 'var(--accent)', color: '#fff',
                  border: 'none', cursor: 'pointer', fontSize: 12,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >
                ✕
              </button>
            </div>
          ))}
          {images.length < 4 && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              style={{
                width: 80, height: 80, borderRadius: 8,
                border: '1.5px dashed var(--border)',
                background: 'var(--bg)', cursor: 'pointer',
                display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center',
                gap: 4, color: 'var(--text-muted)', fontSize: '0.75rem',
              }}
            >
              {uploading ? '...' : <><span style={{ fontSize: 22 }}>📷</span>{rf.addPhoto}</>}
            </button>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          style={{ display: 'none' }}
          onChange={handleImageChange}
        />
      </div>

      {/* Turnstile CAPTCHA - only for guests when site key is configured */}
      {!user && TURNSTILE_SITE_KEY && (
        <div style={{ marginBottom: 16 }}>
          <div ref={captchaRef} />
        </div>
      )}

      {error && <p style={{ color: 'var(--accent)', fontSize: '0.875rem', marginBottom: 12 }}>⚠️ {error}</p>}

      <button
        type="submit"
        className="btn btn-primary"
        disabled={loading || uploading}
        style={{ width: '100%', height: 42, fontSize: '0.9rem' }}
      >
        {loading ? rf.saving : rf.submitLabel}
      </button>
    </form>
  );
}

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: '0.8125rem', fontWeight: 600,
  color: 'var(--text-muted)', marginBottom: 6,
};

const inputStyle: React.CSSProperties = {
  width: '100%', height: 42, padding: '0 12px',
  border: '1.5px solid var(--border)', borderRadius: 10,
  background: 'var(--bg)', color: 'var(--text)',
  fontSize: '0.9375rem', fontFamily: 'inherit', outline: 'none',
  transition: 'border-color 0.2s', direction: 'rtl',
};


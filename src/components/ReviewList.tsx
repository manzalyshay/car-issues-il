'use client';

import { useState, useEffect } from 'react';
import StarRating from './StarRating';
import SharePopup from './SharePopup';
import type { Review } from '@/data/reviews';
import { useAuth } from '@/lib/authContext';
import { useLocale } from '@/lib/localeContext';
import type { Tr } from '@/lib/ru/makeTr';
import { vehiclePath } from '@/lib/motoKeys';

interface Props {
  reviews: Review[];
  onHelpful?: (id: string, delta: number) => void;
  onDislike?: (id: string, delta: number) => void;
  /** Reviews beyond this index stay in the DOM (crawlable) but are visually hidden until expanded. */
  visibleCount?: number;
}

const FILTER_VALUES = ['all', 'mechanical', 'electrical', 'comfort', 'safety', 'general'] as const;

const isHebrew = (s: string) => /[\u0590-\u05FF]/.test(s);
const safeDisplayName = (name: string, locale: string, tr: Tr) =>
  locale !== 'he' && isHebrew(name) ? tr('Anonymous') : name;
const CYRILLIC = /[\u0400-\u04FF]/;

const LS_KEY = 'car_liked_reviews';
const LS_DISLIKE_KEY = 'car_disliked_reviews';

function getLocalSet(key: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(key) ?? '[]')); }
  catch { return new Set(); }
}
function saveLocalItem(key: string, id: string) {
  const set = getLocalSet(key);
  set.add(id);
  localStorage.setItem(key, JSON.stringify([...set]));
}
function removeLocalItem(key: string, id: string) {
  const set = getLocalSet(key);
  set.delete(id);
  localStorage.setItem(key, JSON.stringify([...set]));
}
const getLocalLikes = () => getLocalSet(LS_KEY);
const saveLocalLike = (id: string) => saveLocalItem(LS_KEY, id);
const removeLocalLike = (id: string) => removeLocalItem(LS_KEY, id);
const getLocalDislikes = () => getLocalSet(LS_DISLIKE_KEY);
const saveLocalDislike = (id: string) => saveLocalItem(LS_DISLIKE_KEY, id);
const removeLocalDislike = (id: string) => removeLocalItem(LS_DISLIKE_KEY, id);

interface Reply {
  id: string;
  author_name: string;
  user_id: string | null;
  body: string;
  created_at: string;
}

function ReplySection({ reviewId, user }: { reviewId: string; user: { id: string; email?: string } | null }) {
  const { tr, t, locale } = useLocale();
  const rl = t.reviewList;
  const [open, setOpen]         = useState(false);
  const [replies, setReplies]   = useState<Reply[]>([]);
  const [loading, setLoading]   = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [name, setName]         = useState('');
  const [body, setBody]         = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [count, setCount]       = useState<number | null>(null);

  // Fetch count (light) on mount
  useEffect(() => {
    fetch(`/api/reviews/${reviewId}/replies`)
      .then(r => r.json())
      .then(d => setCount((d.replies ?? []).length))
      .catch(() => {});
  }, [reviewId]);

  const load = async () => {
    if (open) { setOpen(false); return; }
    setLoading(true);
    try {
      const r = await fetch(`/api/reviews/${reviewId}/replies`);
      const d = await r.json();
      setReplies(d.replies ?? []);
      setCount((d.replies ?? []).length);
    } catch { /* ignore */ }
    setLoading(false);
    setOpen(true);
  };

  const submit = async () => {
    const authorName = (user ? (user.email?.split('@')[0] ?? name) : name).trim();
    if (!authorName || !body.trim()) return;
    setSubmitting(true);
    try {
      const r = await fetch(`/api/reviews/${reviewId}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ authorName, userId: user?.id ?? null, replyBody: body }),
      });
      const d = await r.json();
      if (d.reply) {
        setReplies(prev => [...prev, d.reply]);
        setCount(c => (c ?? 0) + 1);
        setBody('');
        setShowForm(false);
        setOpen(true);
      }
    } catch { /* ignore */ }
    setSubmitting(false);
  };

  const replyCount = count ?? 0;

  return (
    <div style={{ marginTop: 8 }}>
      {/* Toggle button */}
      <button
        onClick={load}
        disabled={loading}
        style={{
          background: 'none', border: 'none', cursor: loading ? 'default' : 'pointer',
          color: 'var(--text-muted)', fontSize: '0.8125rem', padding: '4px 8px',
          borderRadius: 6, fontFamily: 'inherit', transition: 'color 0.15s',
          display: 'flex', alignItems: 'center', gap: 4,
        }}
        onMouseEnter={e => { if (!loading) (e.currentTarget as HTMLElement).style.color = 'var(--text)'; }}
        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'var(--text-muted)'; }}
      >
        💬 {loading ? '...' : replyCount > 0 ? `${replyCount} ${rl.replies}` : rl.reply}
      </button>

      {/* Replies + form */}
      {open && (
        <div style={{ marginTop: 10, paddingRight: 16, borderRight: '2px solid var(--border)' }}>
          {replies.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
              {replies.map(reply => (
                <div key={reply.id} style={{ fontSize: '0.85rem', lineHeight: 1.6 }}>
                  <span style={{ fontWeight: 700, color: 'var(--text)', marginLeft: 6 }}>{safeDisplayName(reply.author_name, locale, tr)}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                    {new Date(reply.created_at).toLocaleDateString(locale !== 'he' ? tr('en-US') : 'he-IL', { year: 'numeric', month: 'short', day: 'numeric' })}
                  </span>
                  <p style={{ margin: '3px 0 0', color: 'var(--text-muted)' }}>{reply.body}</p>
                </div>
              ))}
            </div>
          )}

          {showForm ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {!user && (
                <input
                  placeholder={rl.namePlaceholder}
                  value={name}
                  onChange={e => setName(e.target.value)}
                  maxLength={50}
                  style={{
                    height: 34, padding: '0 10px', borderRadius: 8,
                    border: '1.5px solid var(--border)', background: 'var(--bg)',
                    color: 'var(--text)', fontSize: '0.875rem', fontFamily: 'inherit',
                  }}
                />
              )}
              <textarea
                placeholder={rl.replyPlaceholder}
                value={body}
                onChange={e => setBody(e.target.value)}
                maxLength={1000}
                rows={3}
                style={{
                  padding: '8px 10px', borderRadius: 8,
                  border: '1.5px solid var(--border)', background: 'var(--bg)',
                  color: 'var(--text)', fontSize: '0.875rem', fontFamily: 'inherit',
                  resize: 'vertical', lineHeight: 1.5,
                }}
              />
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button
                  onClick={submit}
                  disabled={submitting || !body.trim() || (!user && !name.trim())}
                  style={{
                    height: 30, padding: '0 16px', borderRadius: 8, border: 'none',
                    background: 'var(--accent)', color: '#fff',
                    fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                    opacity: (submitting || !body.trim() || (!user && !name.trim())) ? 0.5 : 1,
                  }}
                >
                  {submitting ? '...' : rl.send}
                </button>
                <button
                  onClick={() => { setShowForm(false); setBody(''); }}
                  style={{
                    height: 30, padding: '0 12px', borderRadius: 8,
                    border: '1px solid var(--border)', background: 'transparent',
                    fontSize: '0.8125rem', cursor: 'pointer', fontFamily: 'inherit',
                    color: 'var(--text-muted)',
                  }}
                >
                  {rl.cancel}
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowForm(true)}
              style={{
                background: 'none', border: '1px dashed var(--border)', cursor: 'pointer',
                color: 'var(--text-muted)', fontSize: '0.8rem', padding: '5px 12px',
                borderRadius: 8, fontFamily: 'inherit', width: '100%', textAlign: 'center',
              }}
            >
              {rl.addReply}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const REPORT_REASON_VALUES = ['spam', 'fake', 'offensive', 'wrong_car', 'other'] as const;

function ReportButton({ reviewId }: { reviewId: string }) {
  const { t } = useLocale();
  const rl = t.reviewList;
  const [open, setOpen]   = useState(false);
  const [reason, setReason] = useState('spam');
  const [sent, setSent]   = useState(false);
  const [busy, setBusy]   = useState(false);

  const submit = async () => {
    setBusy(true);
    await fetch(`/api/reviews/${reviewId}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    setSent(true);
    setBusy(false);
  };

  if (sent) return <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{rl.reportSent}</span>;

  return (
    <div style={{ position: 'relative', marginRight: 'auto' }}>
      <button
        onClick={() => setOpen((v) => !v)}
        style={{
          background: 'none', border: 'none', cursor: 'pointer',
          color: 'var(--text-muted)', fontSize: '0.75rem', padding: '4px 8px',
          borderRadius: 6, fontFamily: 'inherit',
          transition: 'color 0.15s',
        }}
        onMouseEnter={(e) => ((e.target as HTMLElement).style.color = 'var(--accent)')}
        onMouseLeave={(e) => ((e.target as HTMLElement).style.color = 'var(--text-muted)')}
        title={rl.reportTitle}
      >
        {rl.reportButton}
      </button>
      {open && (
        <div style={{
          position: 'absolute', bottom: '100%', right: 0, zIndex: 50,
          background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 10, padding: 12, minWidth: 180,
          boxShadow: 'var(--shadow-md)',
        }}>
          <p style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8 }}>{rl.reportReason}</p>
          <select
            aria-label={rl.reportReason}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            style={{
              width: '100%', height: 34, padding: '0 8px', marginBottom: 8,
              border: '1px solid var(--border)', borderRadius: 6,
              background: 'var(--bg)', color: 'var(--text)',
              fontSize: '0.8125rem', fontFamily: 'inherit',
            }}
          >
            {REPORT_REASON_VALUES.map((v) => <option key={v} value={v}>{rl.reportReasons[v]}</option>)}
          </select>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              onClick={submit}
              disabled={busy}
              style={{
                flex: 1, height: 30, borderRadius: 6, border: 'none',
                background: 'var(--accent)', color: '#fff',
                fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
              }}
            >
              {busy ? '...' : rl.send}
            </button>
            <button
              onClick={() => setOpen(false)}
              style={{
                height: 30, padding: '0 10px', borderRadius: 6,
                border: '1px solid var(--border)', background: 'transparent',
                fontSize: '0.8125rem', cursor: 'pointer', fontFamily: 'inherit',
                color: 'var(--text-muted)',
              }}
            >
              {rl.cancel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReviewList({ reviews, onHelpful, onDislike, visibleCount }: Props) {
  const { user } = useAuth();
  const { tr, locale, t } = useLocale();
  const rl = t.reviewList;
  const [filter, setFilter]     = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<number | 'all'>('all');
  const [subModelFilter, setSubModelFilter] = useState<string | 'all'>('all');
  const [sort, setSort]         = useState<'newest' | 'helpful' | 'rating'>('newest');

  const availableYears = Array.from(new Set(reviews.map((r) => r.year))).sort((a, b) => b - a);
  const hasHebrew = (s: string) => /[\u0590-\u05FF]/.test(s);
  const availableSubModels = Array.from(new Set(reviews.map((r) => r.subModel).filter(Boolean) as string[]))
    .filter(sm => locale === 'he' || !hasHebrew(sm))
    .sort();
  const [liked, setLiked]       = useState<Set<string>>(new Set());
  const [disliked, setDisliked] = useState<Set<string>>(new Set());
  const [lightbox, setLightbox] = useState<string | null>(null);

  // Initialise liked/disliked state from localStorage
  useEffect(() => {
    setLiked(getLocalLikes());
    setDisliked(getLocalDislikes());
  }, []);

  useEffect(() => {
    if (!user) return;
    fetch(`/api/reviews/likes?userId=${user.id}`)
      .then(r => r.json())
      .then(d => {
        if (d.liked) setLiked(prev => new Set([...prev, ...d.liked]));
        if (d.disliked) setDisliked(prev => new Set([...prev, ...d.disliked]));
      })
      .catch(() => {});
  }, [user]);

  const handleLike = (review: Review) => {
    const alreadyLiked = liked.has(review.id);
    const hadDislike = disliked.has(review.id);

    // Optimistic update - apply immediately
    if (hadDislike) {
      setDisliked((prev) => { const s = new Set(prev); s.delete(review.id); return s; });
      onDislike?.(review.id, -1);
      if (!user) removeLocalDislike(review.id);
    }
    if (alreadyLiked) {
      setLiked((prev) => { const s = new Set(prev); s.delete(review.id); return s; });
      onHelpful?.(review.id, -1);
      if (!user) removeLocalLike(review.id);
    } else {
      setLiked((prev) => new Set([...prev, review.id]));
      onHelpful?.(review.id, 1);
      if (!user) saveLocalLike(review.id);
    }

    // Fire API calls in background; revert on failure
    const revert = () => {
      if (hadDislike) { setDisliked((prev) => new Set([...prev, review.id])); onDislike?.(review.id, 1); }
      if (alreadyLiked) { setLiked((prev) => new Set([...prev, review.id])); onHelpful?.(review.id, 1); }
      else { setLiked((prev) => { const s = new Set(prev); s.delete(review.id); return s; }); onHelpful?.(review.id, -1); }
    };

    const run = async () => {
      try {
        if (hadDislike) {
          const r1 = await fetch(`/api/reviews/${review.id}/dislike`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ delta: -1, userId: user?.id }) });
          if (!r1.ok) { revert(); return; }
        }
        const delta = alreadyLiked ? -1 : 1;
        const r2 = await fetch(`/api/reviews/${review.id}/helpful`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ delta, userId: user?.id }) });
        if (!r2.ok) revert();
      } catch { revert(); }
    };
    run();
  };

  const handleDislike = (review: Review) => {
    const alreadyDisliked = disliked.has(review.id);
    const hadLike = liked.has(review.id);

    // Optimistic update - apply immediately
    if (hadLike) {
      setLiked((prev) => { const s = new Set(prev); s.delete(review.id); return s; });
      onHelpful?.(review.id, -1);
      if (!user) removeLocalLike(review.id);
    }
    if (alreadyDisliked) {
      setDisliked((prev) => { const s = new Set(prev); s.delete(review.id); return s; });
      onDislike?.(review.id, -1);
      if (!user) removeLocalDislike(review.id);
    } else {
      setDisliked((prev) => new Set([...prev, review.id]));
      onDislike?.(review.id, 1);
      if (!user) saveLocalDislike(review.id);
    }

    const revert = () => {
      if (hadLike) { setLiked((prev) => new Set([...prev, review.id])); onHelpful?.(review.id, 1); }
      if (alreadyDisliked) { setDisliked((prev) => new Set([...prev, review.id])); onDislike?.(review.id, 1); }
      else { setDisliked((prev) => { const s = new Set(prev); s.delete(review.id); return s; }); onDislike?.(review.id, -1); }
    };

    const run = async () => {
      try {
        if (hadLike) {
          const r1 = await fetch(`/api/reviews/${review.id}/helpful`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ delta: -1, userId: user?.id }) });
          if (!r1.ok) { revert(); return; }
        }
        const delta = alreadyDisliked ? -1 : 1;
        const r2 = await fetch(`/api/reviews/${review.id}/dislike`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ delta, userId: user?.id }) });
        if (!r2.ok) revert();
      } catch { revert(); }
    };
    run();
  };

  const filtered = reviews.filter((r) =>
    (filter === 'all' || r.category === filter) &&
    (yearFilter === 'all' || r.year === yearFilter) &&
    (subModelFilter === 'all' || r.subModel === subModelFilter)
  );
  const sorted = [...filtered].sort((a, b) => {
    if (sort === 'newest')  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    if (sort === 'helpful') return (b.helpful || 0) - (a.helpful || 0);
    return b.rating - a.rating;
  });

  return (
    <>
      <div>
        {/* Controls */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {FILTER_VALUES.map((v) => (
              <button
                key={v}
                onClick={() => setFilter(v)}
                style={{
                  height: 32, padding: '0 14px', borderRadius: 9999, border: '1.5px solid',
                  borderColor: filter === v ? 'var(--accent)' : 'var(--border)',
                  background: filter === v ? 'rgba(27,79,138,.06)' : 'transparent',
                  color: filter === v ? 'var(--accent)' : 'var(--text-muted)',
                  fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s',
                }}
              >
                {rl[v]}
              </button>
            ))}
            {availableSubModels.length > 0 && (
              <>
                <span style={{ width: 1, background: 'var(--border)', alignSelf: 'stretch', margin: '4px 2px' }} />
                {availableSubModels.map((sm) => (
                  <button
                    key={sm}
                    onClick={() => setSubModelFilter(subModelFilter === sm ? 'all' : sm)}
                    style={{
                      height: 32, padding: '0 14px', borderRadius: 9999, border: '1.5px solid',
                      borderColor: subModelFilter === sm ? '#7c3aed' : 'var(--border)',
                      background: subModelFilter === sm ? 'rgba(124,58,237,.08)' : 'transparent',
                      color: subModelFilter === sm ? '#7c3aed' : 'var(--text-muted)',
                      fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s',
                    }}
                  >
                    {sm}
                  </button>
                ))}
              </>
            )}
          </div>
          <select
            aria-label={locale !== 'he' ? tr('Sort reviews') : 'מיון ביקורות'}
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            style={{
              height: 32, padding: '0 12px', borderRadius: 8, border: '1.5px solid var(--border)',
              background: 'var(--bg)', color: 'var(--text-muted)',
              fontSize: '0.8125rem', fontFamily: 'inherit', cursor: 'pointer',
            }}
          >
            <option value="newest">{rl.sortNewest}</option>
            <option value="helpful">{rl.sortHelpful}</option>
            <option value="rating">{rl.sortRating}</option>
          </select>
        </div>

        {sorted.length === 0 ? (
          <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>📝</div>
            <p style={{ fontSize: '0.9375rem' }}>
              {filter === 'all' ? rl.noReviews : rl.noReviewsCategory}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {sorted.map((review, index) => {
              const isLiked = liked.has(review.id);
              // A review just sent from the Russian site has no bodyEn yet: it is Russian as written.
              const ownRussian = locale === 'ru' && !review.bodyEn && CYRILLIC.test(review.body);
              // English and Russian sites: skip reviews with no translation yet
              if (locale !== 'he' && !review.bodyEn && !ownRussian) return null;
              const showEn = locale !== 'he' && Boolean(review.bodyEn);
              const displayTitle = showEn ? review.titleEn : review.title;
              const displayBody  = showEn ? (review.bodyEn  || review.body)  : review.body;
              const starsFull = Math.min(5, Math.round(review.rating));
              const starsStr = '★'.repeat(starsFull) + '☆'.repeat(5 - starsFull);
              // Direction follows the text: the Hebrew site can show a review still in Russian.
              const ltr = !hasHebrew(displayBody);
              const initial = safeDisplayName(review.authorName, locale, tr).charAt(0).toUpperCase() || '?';
              const dateStr = new Date(review.createdAt).toLocaleDateString(locale !== 'he' ? tr('en-US') : 'he-IL', { year: 'numeric', month: 'short', day: 'numeric' });
              // Hidden (not omitted) past the fold - keeps full review text in the
              // initial server-rendered HTML so crawlers see it, while the UI still
              // only shows the first page until "show more" is clicked.
              const hiddenPastFold = visibleCount != null && index >= visibleCount;
              return (
                <article key={review.id} id={`review-${review.id}`} style={{ background: '#ffffff', border: '1px solid #e3e8ee', borderRadius: 13, padding: '15px 17px', display: hiddenPastFold ? 'none' : undefined }}>
                  {/* Header row: avatar + author/meta + stars */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginBottom: 9, flexWrap: 'wrap' }}>
                    <span style={{ width: 32, height: 32, borderRadius: '50%', background: '#eef3f9', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 800, color: '#1b4f8a', flexShrink: 0 }}>
                      {initial}
                    </span>
                    <span style={{ flex: '1 1 120px', minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700, color: '#1c2733' }}>{safeDisplayName(review.authorName, locale, tr)}</span>
                      <span style={{ display: 'block', fontFamily: 'monospace', fontSize: 9.5, color: '#a8b5c4' }}>
                        {dateStr}{review.year ? ` · ${review.year}` : ''}
                        {review.mileage ? ` · ${review.mileage.toLocaleString(locale !== 'he' ? tr('en-US') : 'he-IL')} ${rl.km}` : ''}
                      </span>
                    </span>
                    <span style={{ fontSize: 12.5, color: '#e8a33d', letterSpacing: 1, flexShrink: 0 }}>{starsStr}</span>
                  </div>

                  {/* Title */}
                  {displayTitle && <h3 style={{ fontWeight: 700, fontSize: '0.9375rem', marginBottom: 6, color: '#1c2733', direction: ltr ? 'ltr' : 'rtl', textAlign: ltr ? 'left' : 'right' }}>{displayTitle}</h3>}

                  {/* Body */}
                  <p style={{ color: '#3d4c5c', lineHeight: 1.65, fontSize: 13.5, marginBottom: 10, direction: ltr ? 'ltr' : 'rtl', textAlign: ltr ? 'left' : 'right' }}>
                    {displayBody}
                  </p>

                  {/* Tags row */}
                  <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 10 }}>
                    {review.year && <span style={{ fontSize: 11, fontWeight: 700, color: '#4a5b6d', background: '#f2f5f8', borderRadius: 999, padding: '3px 9px' }}>{review.year}</span>}
                    {review.subModel && (locale === 'he' || !hasHebrew(review.subModel)) && <span style={{ fontSize: 11, fontWeight: 700, color: '#4a5b6d', background: '#f2f5f8', borderRadius: 999, padding: '3px 9px' }}>{review.subModel}</span>}
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#4a5b6d', background: '#f2f5f8', borderRadius: 999, padding: '3px 9px' }}>{t.reviewForm.categories[review.category]}</span>
                    {review.translatedFrom && <span style={{ fontSize: 11, fontWeight: 700, color: '#d97706', background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.35)', borderRadius: 999, padding: '3px 9px' }}>🌐 {locale !== 'he' ? tr('Translated') : review.translatedFrom === 'ru' ? 'תורגם מרוסית' : 'תורגם'}</span>}
                  </div>

                  {/* Images */}
                  {review.images && review.images.length > 0 && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
                      {review.images.map((url, i) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={i}
                          src={url}
                          alt=""
                          onClick={() => setLightbox(url)}
                          style={{ width: 80, height: 80, objectFit: 'cover', borderRadius: 8, border: '1.5px solid var(--border)', cursor: 'pointer' }}
                        />
                      ))}
                    </div>
                  )}

                  {/* Footer */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      onClick={() => handleLike(review)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 5,
                        height: 30, padding: '0 12px', borderRadius: 9999,
                        border: `1.5px solid ${isLiked ? 'rgba(34,197,94,.4)' : 'var(--border)'}`,
                        background: isLiked ? 'rgba(34,197,94,.08)' : 'transparent',
                        color: isLiked ? '#16a34a' : 'var(--text-muted)',
                        fontSize: '0.8125rem', cursor: 'pointer',
                        fontFamily: 'inherit', transition: 'all 0.15s',
                      }}
                    >
                      👍 <span style={{ fontWeight: 600 }}>{review.helpful ?? 0}</span>
                    </button>
                    <button
                      onClick={() => handleDislike(review)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 5,
                        height: 30, padding: '0 12px', borderRadius: 9999,
                        border: `1.5px solid ${disliked.has(review.id) ? 'rgba(230,57,70,.4)' : 'var(--border)'}`,
                        background: disliked.has(review.id) ? 'rgba(27,79,138,.06)' : 'transparent',
                        color: disliked.has(review.id) ? 'var(--accent)' : 'var(--text-muted)',
                        fontSize: '0.8125rem', cursor: 'pointer',
                        fontFamily: 'inherit', transition: 'all 0.15s',
                      }}
                    >
                      👎 <span style={{ fontWeight: 600 }}>{review.dislikes ?? 0}</span>
                    </button>
                    <ReportButton reviewId={review.id} />
                    <span style={{ flex: 1 }} />
                    <SharePopup
                      compact
                      label={rl.share}
                      title={`${review.title || `${review.makeSlug} ${review.modelSlug}`} - CarIssues`}
                      url={`https://${locale === 'en' ? 'en.carissues.co.il' : locale === 'ru' ? 'carissues.co.il/ru' : 'carissues.co.il'}${vehiclePath(review.makeSlug, review.modelSlug)}#review-${review.id}`}
                    />
                  </div>

                  {/* Replies */}
                  <ReplySection reviewId={review.id} user={user} />
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Lightbox */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 2000,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'zoom-out',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox} alt="" style={{ maxWidth: '90vw', maxHeight: '90vh', borderRadius: 12, objectFit: 'contain' }} />
        </div>
      )}
    </>
  );
}

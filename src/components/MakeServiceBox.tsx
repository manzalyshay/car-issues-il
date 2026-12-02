import { MAKE_SERVICE_INFO } from '@/data/make-service-info';

/** Warranty and service centres of a make. Hebrew only; renders nothing for makes without the info. */
export default function MakeServiceBox({ makeSlug, isEn }: { makeSlug: string; isEn: boolean }) {
  const info = isEn ? undefined : MAKE_SERVICE_INFO[makeSlug];
  if (!info) return null;
  return (
    <section style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '16px 18px', marginBottom: 28 }}>
      <h2 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 8px' }}>אחריות ושירות</h2>
      <p style={{ margin: '0 0 8px', fontSize: '0.9rem', lineHeight: 1.6, color: 'var(--text-muted)' }}>{info.warrantyHe}</p>
      <a href={info.serviceUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--accent)' }}>
        {info.serviceLabelHe} ←
      </a>
    </section>
  );
}

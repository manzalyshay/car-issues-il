/** Header and footer of the Arabic plate check (/ar). The rest of the site is linked, marked as Hebrew. */
import Link from 'next/link';
import { AR_CHROME as t } from '@/lib/vehicleLookupAr';

const pill: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', minHeight: 32, padding: '4px 12px', borderRadius: 8,
  border: '1.5px solid currentColor', fontSize: '0.8rem', fontWeight: 700, textDecoration: 'none',
};

function Languages({ color }: { color: string }) {
  return (
    <div style={{ display: 'flex', gap: 8, color }}>
      <Link href="/vehicle-lookup" lang="he" hrefLang="he" style={{ ...pill, color }}>עברית</Link>
      <Link href="/ru/vehicle-lookup" lang="ru" hrefLang="ru" style={{ ...pill, color }}>Русский</Link>
    </div>
  );
}

export function ArHeader() {
  return (
    <header style={{ background: '#fff', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, zIndex: 100 }}>
      <div className="container" style={{ minHeight: 66, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Link href="/ar/vehicle-lookup" aria-label={t.home} style={{ display: 'flex' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-light.png" alt="carissues.co.il" style={{ height: 30, width: 'auto', display: 'block' }} />
        </Link>
        <Languages color="#17408f" />
      </div>
    </header>
  );
}

export function ArFooter() {
  const links = [
    { href: '/ar/vehicle-lookup', label: t.plate },
    { href: '/cars/compare', label: t.compare },
    { href: '/cars', label: t.models },
    { href: '/privacy', label: t.privacy },
    { href: '/accessibility', label: t.accessibility },
  ];
  return (
    <footer style={{ background: '#08131f', color: '#93a5c0', padding: '32px 16px' }}>
      <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <p style={{ margin: 0, fontSize: 14 }}>{t.about}</p>
          <Languages color="#93a5c0" />
        </div>
        <nav style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 24px', fontSize: 14 }}>
          {links.map((l) => (
            <Link key={l.href} href={l.href} hrefLang={l.href.startsWith('/ar') ? undefined : 'he'} style={{ color: '#93a5c0', textDecoration: 'none' }}>{l.label}</Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}

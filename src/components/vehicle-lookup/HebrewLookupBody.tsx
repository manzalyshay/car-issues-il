/**
 * Everything below the plate form on the Hebrew /vehicle-lookup page: what the check shows, where to
 * check the rest and what it costs, how to read the result, FAQ and sources.
 *
 * Facts verified 22 Dec 2026: both ministry history datasets cover active private cars from 2017
 * (gov.il), and the INFOCAR report costs 12 ₪ and is ordered by the owner or someone on their behalf
 * (infocar.co.il). The 12 ₪ online pledge search was confirmed by the site owner. The registry has no
 * accident or lien data, so say so plainly - never imply the check shows it.
 */
import Link from '@/components/LocaleLink';
import {
  ArrowUp, BadgeCheck, Ban, Bike, CalendarCheck, CarFront, ChevronDown, FileSearch, Gauge, Globe,
  IdCard, Landmark, Megaphone, PaintBucket, Star, UserRoundX, Zap, type LucideIcon,
} from 'lucide-react';

const INFOCAR_URL = 'https://infocar.co.il/';
const PLEDGE_URL = 'https://www.gov.il/he/service/pawn_perusal';
/** Shown on the page. Change it only when the content below was really re-checked. */
const UPDATED = { iso: '2026-12-22', label: '22 בדצמבר 2026' };

interface Source { url: string; label: string; desc: string }
interface Props {
  features: { title: string; desc: string }[];
  steps: { n: string | number; title: string; desc: string }[];
  faqs: { q: string; a: string }[];
  sources: { title: string; how: string; scope: string; links: Source[]; limits: string };
}

/** Same order as the Hebrew `features` list in VehicleLookupLanding. */
const FEATURE_ICONS: LucideIcon[] = [CarFront, CalendarCheck, PaintBucket, Gauge, IdCard, Globe, Megaphone, Bike, Ban, Star];

const WHERE: { what: string; where: string; note?: string; href?: string; cost: string; here?: boolean }[] = [
  { what: 'פרטי הרכב, טסט ורישיון', where: 'כאן, לפי מספר הרכב', cost: 'חינם', here: true },
  { what: 'היסטוריית בעלויות', where: 'כאן, לפי מספר הרכב', note: 'רכב פרטי פעיל משנת 2017 והלאה', cost: 'חינם', here: true },
  { what: 'קילומטראז׳ בטסט האחרון ושינוי צבע', where: 'כאן, לפי מספר הרכב', note: 'רכב פרטי פעיל משנת 2017 והלאה', cost: 'חינם', here: true },
  { what: 'ריקול פתוח לרכב', where: 'כאן, לפי מספר הרכב', cost: 'חינם', here: true },
  { what: 'תאונות ותביעות ביטוח', where: 'דוח INFOCAR', href: INFOCAR_URL, note: 'מזמין בעל הרכב או מי מטעמו', cost: '12 ₪' },
  { what: 'שעבוד', where: 'עיון ברשם המשכונות', href: PLEDGE_URL, note: 'שירות מקוון של משרד המשפטים', cost: '12 ₪' },
  { what: 'עיקול', where: 'רשות האכיפה והגבייה', note: 'מבקשים מהמוכר להראות', cost: 'דרך המוכר' },
  { what: 'מצב מכני, שלדה ופחחות', where: 'מכון בדיקה', cost: 'לפי המכון' },
];

const FLAGS: { title: string; action: string; stop?: boolean }[] = [
  { stop: true, title: 'הקילומטראז׳ במודעה נמוך מזה שנרשם בטסט', action: 'מד אוץ לא חוזר אחורה. מבקשים קבלות טיפולים עם קריאת קילומטראז׳, ובלי הסבר מתועד לא ממשיכים.' },
  { stop: true, title: 'הרישום בוטל או שהרכב ירד מהכביש', action: 'מבררים מה קרה ומה נדרש כדי להחזיר אותו לכביש, לפני שמשלמים מקדמה.' },
  { title: 'נכתב ״יד פרטית״, וברישום מופיע ליסינג או השכרה', action: 'זה לא פוסל את הרכב, אבל זה צריך להשפיע על המחיר. מבקשים את היסטוריית הטיפולים מהחברה.' },
  { title: 'כמה החלפות בעלות בתוך זמן קצר', action: 'שואלים למה הרכב נמכר שוב כל כך מהר, ומתעקשים על בדיקה במכון.' },
  { title: 'יש ריקול פתוח', action: 'אפשר לקנות, אבל קובעים תור אצל היבואן ומוודאים שהתיקון בוצע.' },
];

/** Made-up car. Keep the summary under the timeline in step with these rows. */
const TIMELINE: { when: string; type: string; note: string; warn?: boolean }[] = [
  { when: 'רבעון 1, 2019', type: 'ליסינג', note: 'הרכב עלה לכביש ברכב חברה. שלוש שנים של נסיעות.', warn: true },
  { when: 'רבעון 1, 2022', type: 'סוחר', note: 'תחנת מעבר לפני המכירה.' },
  { when: 'רבעון 2, 2022', type: 'פרטי', note: 'הבעלים הפרטי הראשון, קצת יותר משנתיים.' },
  { when: 'רבעון 3, 2024', type: 'סוחר', note: 'שוב תחנת מעבר.' },
  { when: 'רבעון 4, 2024', type: 'פרטי', note: 'המוכר של היום.' },
];

const WHY: { icon: LucideIcon; title: string; desc: string }[] = [
  { icon: BadgeCheck, title: 'חינם לחלוטין', desc: 'אין תשלום ואין מנוי' },
  { icon: Ban, title: 'ללא פרסומות', desc: 'בלי חלונות קופצים' },
  { icon: UserRoundX, title: 'ללא הרשמה', desc: 'לא מוסרים פרטים אישיים' },
  { icon: Zap, title: 'תוצאות מיידיות', desc: 'ישירות ממשרד התחבורה' },
];

const MORE = [
  { href: '/recall-check', label: 'בדיקת ריקול לפי מספר רכב' },
  { href: '/motorcycle-check', label: 'בדיקת אופנוע לפי מספר רישוי' },
  { href: '/disabled-tag-check', label: 'בדיקת תו נכה לפי מספר רכב' },
  { href: '/checklist', label: 'רשימת בדיקה לקניית רכב יד שנייה' },
  { href: '/cars', label: 'בעיות נפוצות לפי דגם' },
];

const CSS = `
.vlh { font-size: 1rem; line-height: 1.65; color: var(--text); }
.vlh-in { max-width: 1072px; margin: 0 auto; padding: 0 16px; }
.vlh-sec { padding: 34px 0; }
.vlh-band { background: var(--surface); border-block: 1px solid var(--border); }
.vlh h2 { font-family: var(--font-display); font-size: 1.4rem; font-weight: 800; line-height: 1.3; margin: 0 0 8px; text-wrap: balance; }
.vlh h3 { font-size: 1rem; font-weight: 700; line-height: 1.45; margin: 0; }
.vlh p { margin: 0; }
.vlh-lead { color: var(--text-muted); max-width: 90ch; text-wrap: pretty; }
.vlh p { text-wrap: pretty; }
.vlh a:not(.vlh-btn) { color: var(--accent); font-weight: 700; text-underline-offset: 3px; }
.vlh p a, .vlh td a, .vlh-src a { text-decoration: underline; }
.vlh-box { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r); }
.vlh-ico { flex: none; width: 40px; height: 40px; border-radius: 10px; background: var(--accent-soft); color: var(--accent); display: grid; place-items: center; }
.vlh-small { color: var(--text-muted); font-size: .9rem; line-height: 1.55; }
.vlh-feats { list-style: none; margin: 20px 0 0; padding: 4px 16px; }
.vlh-feats li { display: flex; gap: 14px; padding: 11px 0; border-top: 1px solid var(--divider); }
.vlh-feats li:first-child { border-top: 0; }
.vlh-steps { list-style: none; margin: 20px 0 0; padding: 0; display: grid; gap: 18px; }
.vlh-steps li { display: flex; gap: 14px; }
.vlh-num { flex: none; width: 36px; height: 36px; border-radius: 50%; background: var(--accent); color: #fff; font-weight: 800; display: grid; place-items: center; }
.vlh-table { width: 100%; border-collapse: separate; border-spacing: 0; margin-top: 20px; overflow: clip; text-align: start; }
.vlh-table th, .vlh-table td { text-align: start; vertical-align: top; }
.vlh-cost { display: inline-block; white-space: nowrap; border-radius: 99px; padding: 2px 12px; font-size: .9rem; font-weight: 700; background: var(--divider); color: var(--ink-soft); }
.vlh-cost[data-here] { background: var(--good-bg); color: var(--good-ink); }
.vlh-read { display: grid; gap: 20px; margin-top: 20px; }
.vlh-flags { list-style: none; margin: 0; padding: 0 16px; }
.vlh-flags li { padding: 16px 0; border-top: 1px solid var(--divider); }
.vlh-flags li:first-child { border-top: 0; }
.vlh-tag { display: inline-block; border-radius: 6px; padding: 1px 9px; font-size: .82rem; font-weight: 700; margin-bottom: 6px; background: var(--warn-bg); color: var(--warn-ink); }
.vlh-tag[data-stop] { background: var(--bad-bg); color: #a32c20; }
.vlh-ex { padding: 20px 16px; align-self: start; }
.vlh-tl { list-style: none; margin: 18px 0; padding: 0; }
.vlh-tl li { position: relative; padding: 0 26px 18px 0; }
.vlh-tl li:last-child { padding-bottom: 0; }
.vlh-tl li::before { content: ''; position: absolute; right: 0; top: 7px; width: 12px; height: 12px; border-radius: 50%; background: var(--accent); }
.vlh-tl li[data-warn]::before { background: var(--warn-deep); }
.vlh-tl li:not(:last-child)::after { content: ''; position: absolute; right: 5px; top: 23px; bottom: -3px; width: 2px; background: var(--border-strong); }
.vlh-sum { background: var(--accent-soft); border-radius: 10px; padding: 14px 16px; }
.vlh-cta { background: var(--ink); color: #fff; border-radius: var(--r); padding: 24px 20px; margin-top: 24px; display: flex; flex-wrap: wrap; gap: 16px 24px; align-items: center; justify-content: space-between; }
.vlh-cta p { color: #c6d1e4; }
.vlh-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; padding: 0 22px; border-radius: 10px; background: #fff; color: var(--ink); font-weight: 800; text-decoration: none; }
.vlh-btn:focus-visible { outline: 3px solid var(--accent-on-dark); outline-offset: 3px; }
.vlh-else { display: grid; gap: 16px; margin-top: 20px; }
.vlh-else > div { padding: 20px 16px; }
.vlh-else p { margin-top: 8px; }
.vlh-why { list-style: none; margin: 20px 0 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 20px 14px; }
.vlh-why svg { color: var(--accent); margin-bottom: 6px; }
.vlh-faq { margin-top: 20px; }
.vlh-faq details { border-top: 1px solid var(--divider); }
.vlh-faq details:first-child { border-top: 0; }
.vlh-faq summary { list-style: none; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 56px; padding: 10px 16px; }
.vlh-faq summary::-webkit-details-marker { display: none; }
.vlh-faq summary:focus-visible { outline: 2px solid var(--accent); outline-offset: -3px; border-radius: 12px; }
.vlh-faq summary svg { flex: none; color: var(--accent); transition: transform .18s; }
.vlh-faq details[open] summary svg { transform: rotate(180deg); }
.vlh-faq details p { padding: 0 16px 18px; color: var(--ink-soft); max-width: 100ch; }
.vlh-more { list-style: none; margin: 14px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 10px; }
.vlh-more a { display: flex; align-items: center; min-height: 44px; padding: 0 16px; border: 1px solid var(--border-strong); border-radius: 99px; background: var(--surface); text-decoration: none; font-size: .95rem; }
.vlh-src { font-size: .92rem; color: var(--ink-soft); display: grid; gap: 12px; max-width: 110ch; }
.vlh-src ul { margin: 0; padding-inline-start: 20px; list-style: disc; display: grid; gap: 8px; }
@media (max-width: 719px) {
  .vlh-table, .vlh-table tbody, .vlh-table tr { display: block; }
  .vlh-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .vlh-table tr { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; padding: 14px 16px; border-top: 1px solid var(--divider); }
  .vlh-table tbody tr:first-child { border-top: 0; }
  .vlh-table tbody th { grid-column: 1; grid-row: 1; }
  .vlh-table td:nth-child(2) { grid-column: 1; grid-row: 2; }
  .vlh-table td:nth-child(3) { grid-column: 2; grid-row: 1 / span 2; }
  .vlh-cta .vlh-btn { width: 100%; }
}
@media (min-width: 720px) {
  .vlh-in { padding: 0 24px; }
  .vlh-sec { padding: 60px 0; }
  .vlh h2 { font-size: 1.75rem; }
  .vlh-feats { padding: 8px 24px; display: grid; grid-template-columns: 1fr 1fr; column-gap: 40px; }
  .vlh-feats li { padding: 18px 0; }
  .vlh-feats li:nth-child(2) { border-top: 0; }
  .vlh-steps { grid-template-columns: repeat(3, 1fr); gap: 28px; }
  .vlh-table th, .vlh-table td { padding: 14px 24px; border-top: 1px solid var(--divider); }
  .vlh-table thead th { border-top: 0; background: var(--surface-tint); color: var(--text-muted); font-size: .9rem; }
  .vlh-flags { padding: 4px 24px; }
  .vlh-ex { padding: 24px; }
  .vlh-cta { padding: 28px 32px; }
  .vlh-else { grid-template-columns: 1fr 1fr; gap: 20px; }
  .vlh-else > div { padding: 24px; }
  .vlh-why { grid-template-columns: repeat(4, 1fr); }
  .vlh-faq summary { padding: 12px 24px; }
  .vlh-faq details p { padding: 0 24px 20px; }
}
@media (min-width: 960px) { .vlh-read { grid-template-columns: 1.25fr 1fr; gap: 24px; } }
@media (prefers-reduced-motion: reduce) { .vlh-faq summary svg { transition: none; } }
`;

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;

export default function HebrewLookupBody({ features, steps, faqs, sources }: Props) {
  return (
    <div className="vlh">
      <style>{CSS}</style>

      <section className="vlh-sec"><div className="vlh-in">
        <h2>בדיקת היסטוריית רכב לפי מספר: מה תראו בדוח</h2>
        <p className="vlh-lead">מזינים את מספר הרכב ורואים את מה שרשום עליו במשרד התחבורה. זה צעד ראשון טוב לפני קניית רכב יד שנייה, אבל הוא לא מחליף בדיקה במכון.</p>
        <ul className="vlh-feats vlh-box">
          {features.map((f, i) => {
            const Icon = FEATURE_ICONS[i] ?? CarFront;
            return (
              <li key={f.title}>
                <span className="vlh-ico"><Icon size={20} aria-hidden /></span>
                <div><h3>{f.title}</h3><p className="vlh-small">{f.desc}</p></div>
              </li>
            );
          })}
        </ul>
      </div></section>

      <section className="vlh-sec vlh-band"><div className="vlh-in">
        <h2>איך זה עובד?</h2>
        <ol className="vlh-steps">
          {steps.map(s => (
            <li key={s.n}>
              <span className="vlh-num" aria-hidden>{s.n}</span>
              <div><h3>{s.title}</h3><p className="vlh-small">{s.desc}</p></div>
            </li>
          ))}
        </ol>
      </div></section>

      <section className="vlh-sec"><div className="vlh-in">
        <h2>מה בודקים לפי מספר רכב, ומה צריך לבדוק במקום אחר</h2>
        <p className="vlh-lead">חלק מהמידע מוצג כאן בחינם. את השאר בודקים אצל גופים אחרים, ולפעמים צריך את המוכר.</p>
        <table className="vlh-table vlh-box">
          <thead><tr><th scope="col">מה בודקים</th><th scope="col">איפה</th><th scope="col">עלות</th></tr></thead>
          <tbody>
            {WHERE.map(r => (
              <tr key={r.what}>
                <th scope="row">{r.what}</th>
                <td>
                  {r.href ? <a href={r.href} {...ext}>{r.where}</a> : r.where}
                  {r.note && <div className="vlh-small">{r.note}</div>}
                </td>
                <td><span className="vlh-cost" data-here={r.here || undefined}>{r.cost}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></section>

      <section className="vlh-sec vlh-band"><div className="vlh-in">
        <h2>איך קוראים את התוצאה: 5 דגלים אדומים</h2>
        <p className="vlh-lead">קודם מוודאים שהיצרן, הדגם, השנה והצבע מתאימים לרכב שמולכם. אחר כך מחפשים את אלה:</p>
        <div className="vlh-read">
          {/* The box wraps the list: CollapsibleCards would fold a boxed list whose first item has a heading */}
          <div className="vlh-box"><ul className="vlh-flags">
            {FLAGS.map(f => (
              <li key={f.title}>
                <span className="vlh-tag" data-stop={f.stop || undefined}>{f.stop ? 'עוצרים ומבררים' : 'שואלים את המוכר'}</span>
                <h3>{f.title}</h3>
                <p className="vlh-small">{f.action}</p>
              </li>
            ))}
          </ul></div>
          <div className="vlh-ex vlh-box">
            {/* Not a heading: CollapsibleCards would turn the card into a toggle */}
            <p><strong>דוגמה: במודעה כתוב ״יד 2, פרטי״</strong></p>
            <p className="vlh-small">רכב לדוגמה, לא רכב אמיתי. כך נראות הבעלויות שלו ברישום:</p>
            <ol className="vlh-tl">
              {TIMELINE.map(t => (
                <li key={t.when} data-warn={t.warn || undefined}>
                  <strong>{t.type}</strong> <span className="vlh-small">· {t.when}</span>
                  <p className="vlh-small">{t.note}</p>
                </li>
              ))}
            </ol>
            <p className="vlh-sum">המודעה נכונה חלקית: היו שני בעלים פרטיים, אבל הרכב התחיל בליסינג. שואלים על הקילומטראז׳ והטיפולים בשלוש השנים האלה.</p>
          </div>
        </div>
        <div className="vlh-cta">
          <div><strong>מצאתם רכב? בדקו אותו לפני שאתם נוסעים לראות</strong><p>חינם, בלי הרשמה</p></div>
          <a className="vlh-btn" href="#plate-check"><ArrowUp size={18} aria-hidden />לבדיקת הרכב</a>
        </div>
      </div></section>

      <section className="vlh-sec"><div className="vlh-in">
        <h2>תאונות, שעבוד ועיקול: איך בודקים?</h2>
        <p className="vlh-lead">במאגרים הפתוחים של משרד התחבורה אין את הנתונים האלה, ולכן הם לא מופיעים בבדיקה כאן.</p>
        <div className="vlh-else">
          <div className="vlh-box">
            <span className="vlh-ico"><FileSearch size={20} aria-hidden /></span>
            <div>
              <h3 style={{ marginTop: 12 }}>היסטוריית תאונות של רכב</h3>
              <p>מבקשים מהמוכר להזמין <a href={INFOCAR_URL} {...ext}>דוח INFOCAR</a> של מרכז הסליקה של חברות הביטוח. הוא עולה 12 ₪ ומציג תביעות ששולמו, אובדן גמור, גניבה וירידת ערך.</p>
              <p>תיקון ששולם מהכיס, בלי ביטוח, לא יופיע בו. לכן צריך גם בדיקה במכון, שמאתרת תיקוני שלדה ופחחות. שינוי צבע שמופיע בבדיקה כאן לא מוכיח שהייתה תאונה, אבל הוא סיבה טובה לשאול.</p>
            </div>
          </div>
          <div className="vlh-box">
            <span className="vlh-ico"><Landmark size={20} aria-hidden /></span>
            <div>
              <h3 style={{ marginTop: 12 }}>שעבוד ועיקול על רכב</h3>
              <p>שעבוד בודקים ב<a href={PLEDGE_URL} {...ext}>עיון ברשם המשכונות</a>, ב־12 ₪. עיקול בודקים מול רשות האכיפה והגבייה, ומבקשים מהמוכר להראות שאין עיקול על הרכב.</p>
              <p>עושים את זה לפני שמשלמים, גם מקדמה. את יתר המסמכים שכדאי לבקש ריכזנו ב<Link href="/checklist">רשימת הבדיקה לקניית רכב יד שנייה</Link>.</p>
            </div>
          </div>
        </div>
      </div></section>

      <section className="vlh-sec vlh-band"><div className="vlh-in">
        <h2>למה לבדוק ב־CarIssues?</h2>
        <p className="vlh-lead">באותה בדיקה רואים גם מה רשום על הרכב וגם <Link href="/cars">מה ידוע על הדגם</Link>: בעיות נפוצות, ביקורות בעלים ומחיר מחירון, כשהם קיימים באתר.</p>
        <ul className="vlh-why">
          {WHY.map(w => (
            <li key={w.title}><w.icon size={24} aria-hidden /><h3>{w.title}</h3><p className="vlh-small">{w.desc}</p></li>
          ))}
        </ul>
      </div></section>

      <section className="vlh-sec"><div className="vlh-in">
        <h2>שאלות נפוצות</h2>
        <div className="vlh-faq vlh-box">
          {faqs.map(({ q, a }) => (
            <details key={q}>
              <summary><h3>{q}</h3><ChevronDown size={20} aria-hidden /></summary>
              <p>{a}</p>
            </details>
          ))}
        </div>

        <nav aria-label="בדיקות נוספות" style={{ marginTop: 40 }}>
          <h3>בדיקות נוספות</h3>
          <ul className="vlh-more">
            {MORE.map(m => <li key={m.href}><Link href={m.href}>{m.label}</Link></li>)}
          </ul>
        </nav>
      </div></section>

      <section aria-labelledby="official-sources" className="vlh-sec vlh-band"><div className="vlh-in">
        <h2 id="official-sources" style={{ fontSize: '1.15rem' }}>{sources.title}</h2>
        <div className="vlh-src">
          <p>{sources.how}</p>
          <p>{sources.scope}</p>
          <ul>
            {sources.links.map(l => <li key={l.url}><a href={l.url} {...ext}>{l.label}</a><div>{l.desc}</div></li>)}
            <li><a href={INFOCAR_URL} {...ext}>INFOCAR: מרכז הסליקה של חברות הביטוח</a><div>היסטוריית ביטוח ותביעות, לא חלק מהבדיקה כאן.</div></li>
            <li><a href={PLEDGE_URL} {...ext}>משרד המשפטים: עיון בשעבודים ומשכונות</a><div>שעבודים, לא חלק מהבדיקה כאן.</div></li>
          </ul>
          <p>{sources.limits}</p>
          <p>המחירים נכונים לדצמבר 2026 ונקבעים על ידי הגופים עצמם. העמוד עודכן ב־<time dateTime={UPDATED.iso}>{UPDATED.label}</time>.</p>
        </div>
      </div></section>
    </div>
  );
}

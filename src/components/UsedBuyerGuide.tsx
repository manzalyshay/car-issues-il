import { getTr } from '@/lib/tr';
import Link from '@/components/LocaleLink';
import type { KnownIssue } from '@/lib/knownIssuesDb';
import { knownIssueSourceLabel } from '@/lib/knownIssuesDb';
import { visibleKnownIssues } from '@/lib/visibleKnownIssues';
import type { ArticleFinding } from '@/lib/modelSynthesis';
import type { IlRecallSummary } from '@/lib/issuesSummary';
import { IL_FAULT_TYPE_EN } from '@/lib/issuesSummary';
import { versionGroups, yearsLabel, type VersionGroup } from '@/lib/usedBuyerFacts';
import { engineKey, transmissionKey } from '@/lib/trimLabels';
import type { TrimSpecWithYear } from '@/lib/trimSpecsDb';

/**
 * "Buying used" summary for models no longer sold in Israel (Toyota Verso, Avensis...). Search
 * Console shows these pages found for the bare model name at positions 25-45: the people searching
 * are used-car buyers, and the page said little to them above the fold. Every line here is a stored
 * fact with its source - registry count, Israeli trims, Ministry recalls, reported faults, road
 * tests - and a line with no data is left out rather than filled in.
 */
export default async function UsedBuyerGuide(props: {
  isEn: boolean;
  makeSlug: string;
  modelSlug: string;
  makeName: string;
  modelName: string;
  modelYears: number[];
  activeVehicles: number | null;
  activeVehiclesAsOf: string | null;
  trims: TrimSpecWithYear[];
  il: IlRecallSummary;
  knownIssues: KnownIssue[];
  roadTest: ArticleFinding[];
  reviewCount: number;
}) {
  const tr = await getTr();
  const { isEn, makeSlug, modelSlug, makeName, modelName, il } = props;
  const name = `${makeName} ${modelName}`;
  const versions = versionGroups(props.trims.map((t) => ({
    modelYear: t.modelYear, engine: engineKey(t.engineType), gearbox: transmissionKey(t.transmission),
    engineCc: t.engineCc, engineHp: t.engineHp, fuelConsumption: t.fuelConsumption,
  })));
  const faults = visibleKnownIssues(props.knownIssues, isEn).slice(0, 3);
  const roadTest = props.roadTest.slice(0, 3);
  const years = yearsLabel(props.modelYears);
  if (!years && !versions.length && !il.total && !faults.length) return null;

  const fmt = (n: number) => n.toLocaleString(isEn ? tr('en-US') : 'he-IL');
  const asOf = props.activeVehiclesAsOf
    ? new Date(`${props.activeVehiclesAsOf}T12:00:00Z`).toLocaleDateString(isEn ? tr('en-US') : 'he-IL', { month: 'long', year: 'numeric', timeZone: 'Asia/Jerusalem' })
    : null;
  const issuesHref = `/cars/${makeSlug}/${modelSlug}/issues`;
  const h3: React.CSSProperties = { margin: '16px 0 6px', fontSize: '0.95rem', fontWeight: 800 };
  const muted: React.CSSProperties = { fontSize: '0.8rem', color: 'var(--text-muted)' };
  const ul: React.CSSProperties = { margin: 0, paddingInlineStart: 18, display: 'flex', flexDirection: 'column', gap: 6, lineHeight: 1.55, fontSize: '0.9rem' };

  const versionLine = (v: VersionGroup) => {
    const fuel = isEn
      ? { petrol: tr('petrol'), diesel: tr('diesel'), hybrid: tr('hybrid'), phev: tr('plug-in hybrid'), electric: tr('electric') }
      : { petrol: 'בנזין', diesel: 'דיזל', hybrid: 'היברידי', phev: 'היברידי נטען', electric: 'חשמלי' };
    const box = isEn
      ? { automatic: tr('automatic'), manual: tr('manual'), cvt: tr('CVT'), dct: tr('dual-clutch') }
      : { automatic: 'אוטומטית', manual: 'ידנית', cvt: 'CVT', dct: 'רובוטית כפולת מצמד' };
    const engine = [
      isEn ? `${v.liters.toFixed(1)} L` : `${v.liters.toFixed(1)} ליטר`,
      v.engine ? fuel[v.engine] : null,
    ].filter(Boolean).join(' ');
    const parts = [
      `${engine}, ${fmt(v.hp)} ${isEn ? tr('hp') : 'כ״ס'}${v.gearbox ? (isEn ? tr`, ${box[v.gearbox]} gearbox` : `, תיבה ${box[v.gearbox]}`) : ''}`,
      isEn ? tr`model years ${yearsLabel(v.years)}` : `שנות דגם ${yearsLabel(v.years)}`,
      v.kmPerLiter ? (isEn ? tr`declared ${v.kmPerLiter} km/L` : `צריכה מוצהרת ${v.kmPerLiter} ק״מ לליטר`) : null,
    ];
    return parts.filter(Boolean).join(' · ');
  };

  const systems = il.systems.slice(0, 3)
    .map((s) => (isEn ? tr(IL_FAULT_TYPE_EN[s.label] ?? s.label) : s.label) + (il.total > 1 ? ` (${s.count})` : ''))
    .join(isEn ? ', ' : ', ');

  return (
    <section className="card" aria-labelledby="used-buyer-title" style={{ padding: '18px 20px', marginBottom: 20 }}>
      <h2 id="used-buyer-title" style={{ margin: '0 0 8px', fontSize: '1.15rem', fontWeight: 800 }}>
        {isEn ? tr`Buying a used ${name}: what to know` : `קניית ${name} יד שנייה: מה כדאי לדעת`}
      </h2>
      <p style={{ margin: 0, fontSize: '0.92rem', lineHeight: 1.65 }}>
        {isEn
          ? tr`The ${name} was sold in Israel for model years ${years} and is no longer sold here officially.`
          : `הדגם נמכר בישראל בשנות הדגם ${years} ואינו משווק כיום באופן רשמי.`}
        {props.activeVehicles != null && props.activeVehicles > 0 && (isEn
          ? tr` The Ministry of Transport registry lists ${fmt(props.activeVehicles)} of them still active${asOf ? ` (${asOf})` : ''}, so there is a real used market.`
          : ` לפי מאגר הרכב של משרד התחבורה, ${fmt(props.activeVehicles)} רכבים מהדגם עדיין פעילים${asOf ? ` (${asOf})` : ''}, כך שיש שוק יד שנייה של ממש.`)}
      </p>

      {versions.length > 0 && (
        <>
          <h3 style={h3}>{isEn ? tr('Versions sold in Israel') : 'הגרסאות שנמכרו בישראל'}</h3>
          <ul style={ul}>
            {versions.map((v) => <li key={`${v.engine}-${v.liters}-${v.hp}-${v.gearbox}`}>{versionLine(v)}</li>)}
          </ul>
          <div style={{ ...muted, marginTop: 4 }}>{isEn ? tr('From the Israeli price lists of those years.') : 'לפי מחירוני הדגם בישראל באותן שנים.'}</div>
        </>
      )}

      <h3 style={h3}>{isEn ? tr('Recalls in Israel') : 'קריאות שירות בישראל'}</h3>
      <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.6 }}>
        {il.total > 0
          ? (isEn
            ? tr`${il.total} Ministry of Transport recall notice${il.total === 1 ? tr(' covers') : tr('s cover')} these model years${systems ? `: ${systems}` : ''}. Before buying, ask the importer whether ${il.total === 1 ? tr('it was') : tr('they were')} carried out on the car (by VIN).`
            : `${il.total === 1 ? 'קריאת שירות רשמית אחת' : `${il.total} קריאות שירות רשמיות`} של משרד התחבורה ${il.total === 1 ? 'חלה' : 'חלות'} על שנות הדגם האלה${systems ? `: ${systems}` : ''}. לפני קנייה כדאי לברר מול היבואן, לפי מספר השלדה, ש${il.total === 1 ? 'היא בוצעה' : 'הן בוצעו'} ברכב.`)
          : (isEn
            ? tr('We found no Ministry of Transport recall notice for these model years.')
            : 'לא מצאנו במאגר משרד התחבורה קריאות שירות לשנות הדגם האלה.')}
        {' '}
        <Link href={issuesHref} style={{ color: 'var(--accent)', fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap' }}>
          {isEn ? tr('Recall details →') : 'פרטי הריקולים ←'}
        </Link>
      </p>

      {faults.length > 0 && (
        <>
          <h3 style={h3}>{isEn ? tr('Faults reported for this model') : 'תקלות שדווחו בדגם'}</h3>
          <ul style={ul}>
            {faults.map((f) => (
              <li key={f.id}>
                {f.label}{' '}
                <span style={muted}>
                  ({isEn ? tr('source: ') : 'מקור: '}
                  {f.sourceUrl
                    ? <a href={f.sourceUrl} target="_blank" rel="noopener nofollow" style={{ color: 'var(--accent)' }}><bdi>{knownIssueSourceLabel(f.source, isEn)}</bdi></a>
                    : <bdi>{knownIssueSourceLabel(f.source, isEn)}</bdi>})
                </span>
              </li>
            ))}
          </ul>
          <div style={{ ...muted, marginTop: 4 }}>
            {isEn ? tr('Reported abroad; the cars sold in Israel may differ. ') : 'דווחו בחו״ל; הדגמים שנמכרו בישראל עשויים להיות שונים. '}
            <Link href={issuesHref} style={{ color: 'var(--accent)', fontWeight: 700, textDecoration: 'none' }}>
              {isEn ? tr('All faults →') : 'כל התקלות ←'}
            </Link>
          </div>
        </>
      )}

      {roadTest.length > 0 && (
        <>
          <h3 style={h3}>{isEn ? tr('Weaknesses raised in road tests') : 'חולשות שעלו במבחני דרכים'}</h3>
          <ul style={ul}>
            {roadTest.map((f) => (
              <li key={f.text}>
                {f.text}{' '}
                <span style={muted}>
                  ({f.url
                    ? <a href={f.url} target="_blank" rel="noopener nofollow" style={{ color: 'var(--accent)' }}><bdi>{f.site}</bdi></a>
                    : <bdi>{f.site}</bdi>})
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {props.reviewCount === 0 && (
        <p style={{ margin: '16px 0 0', fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
          {isEn
            ? tr`There are no owner reviews of the ${name} on the site yet. If you have owned one, a short review below helps the next buyer.`
            : `עדיין אין באתר ביקורות של בעלי ${name}. אם היה לכם כזה, ביקורת קצרה כאן למטה תעזור לקונים הבאים.`}
        </p>
      )}
    </section>
  );
}

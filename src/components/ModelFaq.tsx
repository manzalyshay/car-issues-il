import { isRuTr } from '@/lib/ru/makeTr';
import { getTr } from '@/lib/tr';
import type { Tr } from '@/lib/ru/makeTr';
import type { TrimSpecWithYear } from '@/lib/trimSpecsDb';
import type { ExpertReview } from '@/lib/expertReviews';
import { currentIsraeliTrims, realItems, within, PLAUSIBLE } from '@/lib/faqData';

interface Props {
  trimSpecs: TrimSpecWithYear[];
  expertReview: ExpertReview | null;
  avgRating: number | null;
  reviewCount: number;
  recallCount: number;
  makeNameHe: string;
  modelNameHe: string;
  makeNameEn: string;
  modelNameEn: string;
  category: string;
  isEn: boolean;
  /** Set false when the FAQPage JSON-LD is emitted elsewhere (e.g. inside a page-level @graph). */
  includeJsonLd?: boolean;
}

interface FaqItem {
  q: string;
  a: string;
}

function range(vals: number[], toFixed = 0): string {
  const mn = Math.min(...vals);
  const mx = Math.max(...vals);
  if (mn === mx) return toFixed > 0 ? mn.toFixed(toFixed) : String(mn);
  return `${toFixed > 0 ? mn.toFixed(toFixed) : mn}-${toFixed > 0 ? mx.toFixed(toFixed) : mx}`;
}

export function buildFaqs(props: Props, tr: Tr): FaqItem[] {
  const {
    trimSpecs, expertReview, avgRating, reviewCount, recallCount,
    makeNameHe, modelNameHe, makeNameEn, modelNameEn, category, isEn,
  } = props;

  const carHe = `${makeNameHe} ${modelNameHe}`;
  const carEn = `${makeNameEn} ${modelNameEn}`;
  const car = isEn ? carEn : carHe;

  const catHe: Record<string, string> = { suv: 'SUV', crossover: 'קרוסאובר', sedan: 'סדאן', hatchback: "האצ'בק", minivan: 'מיניוואן', van: 'ואן', coupe: 'קופה', convertible: 'קבריולט', sports: 'ספורט', pickup: 'טנדר', electric: 'חשמלי' };
  const catLabel = catHe[category] || category.toUpperCase();

  const faqs: FaqItem[] = [];

  // Spec answers use only trims currently sold in Israel, with implausible values
  // (data-entry outliers) dropped. No data -> the question is omitted.
  const cur = currentIsraeliTrims(trimSpecs);

  // ── HP ──────────────────────────────────────────────────────────────────────
  const hpVals = cur.map(t => t.engineHp).filter((v): v is number => within(v, PLAUSIBLE.hp));
  if (hpVals.length) {
    const val = range(hpVals);
    faqs.push(isEn
      ? { q: tr`How much horsepower does the ${carEn} have?`, a: tr`The ${carEn} is available with ${val} HP depending on trim level.` }
      : { q: `כמה כוחות סוס יש ל${carHe}?`, a: `ל${carHe} יש ${val} כ"ס בהתאם לגרסה.` }
    );
  }

  // ── 0–100 ────────────────────────────────────────────────────────────────────
  const accVals = cur.map(t => t.acceleration).filter((v): v is number => within(v, PLAUSIBLE.accel));
  if (accVals.length) {
    const val = range(accVals, 1);
    faqs.push(isEn
      ? { q: tr`What is the 0-100 km/h acceleration of the ${carEn}?`, a: tr`The ${carEn} accelerates from 0 to 100 km/h in ${val} seconds.` }
      : { q: `כמה שניות לוקח ל${carHe} מ-0 ל-100 קמ"ש?`, a: `ה${carHe} מאיץ מ-0 ל-100 קמ"ש ב-${val} שניות.` }
    );
  }

  // ── Fuel / Energy ────────────────────────────────────────────────────────────
  // Electric: kWh/100km. Fuel: L/100km (plug-in hybrids excluded - their official figure is mostly electric driving).
  const electricTrims = cur.filter(t => t.engineType === 'electric' && within(t.fuelConsumption, PLAUSIBLE.electricKwh));
  const fuelTrims = cur.filter(t => t.engineType !== 'electric' && String(t.engineType ?? '') !== 'phev' && within(t.fuelConsumption, PLAUSIBLE.fuelL100));
  // ── EV range (WLTP) - the most-searched EV question ("<model> טווח נסיעה") ─────
  const evTrims = cur.filter(t => t.engineType === 'electric');
  // Hebrew prefix letters take a maqaf before a Latin name: "ל-BYD", but "לטסלה".
  const pre = (letter: string, name: string) => (/^[A-Za-z0-9]/.test(name) ? `${letter}-${name}` : `${letter}${name}`);
  const rangeVals = evTrims.map(t => t.evRangeKm).filter((v): v is number => typeof v === 'number');
  if (rangeVals.length) {
    const mixed = evTrims.length < cur.length; // also sold with a combustion engine
    const batt = evTrims.map(t => t.batteryKwh).filter((v): v is number => typeof v === 'number');
    const rangeStr = range(rangeVals);
    const battStr = batt.length ? range(batt, 1) : null;
    faqs.push(isEn
      ? {
          q: tr`What is the range of the ${mixed ? tr`electric ${carEn}` : carEn}?`,
          a: tr`The ${mixed ? tr`electric ${carEn}` : carEn} sold in Israel has a WLTP range of ${rangeStr} km depending on version${battStr ? tr`, with a ${battStr} kWh battery` : ''}. Real-world range is usually lower at highway speeds and in hot weather with the air conditioning on.`,
        }
      : {
          q: mixed ? `מה טווח הנסיעה של גרסת החשמל של ${pre('ה', carHe)}?` : `מה טווח הנסיעה של ${pre('ה', carHe)}?`,
          a: `${mixed ? `לגרסת החשמל של ${pre('ה', carHe)}` : pre('ל', carHe)} הנמכרת בישראל טווח נסיעה של ${rangeStr} ק"מ לפי תקן WLTP, בהתאם לגרסה${battStr ? `, עם סוללה בקיבולת ${battStr} קוט"ש` : ''}. בנסיעה בינעירונית מהירה ובקיץ עם מיזוג הטווח בפועל נמוך בדרך כלל מהנתון הרשמי.`,
        }
    );
  }

  if (electricTrims.length) {
    const vals = electricTrims.map(t => t.fuelConsumption!);
    const val = range(vals, 1);
    faqs.push(isEn
      ? { q: tr`What is the energy consumption of the ${carEn}?`, a: tr`The ${carEn} consumes ${val} kWh/100km on average.` }
      : { q: `מה צריכת החשמל של ה${carHe}?`, a: `צריכת החשמל של ה${carHe} היא ${val} קוט״ש/100 ק"מ בממוצע.` }
    );
  }
  if (fuelTrims.length) {
    const l100Vals = fuelTrims.map(t => t.fuelConsumption!);
    const kmLVals = l100Vals.map(v => parseFloat((100 / v).toFixed(1)));
    const val = range(kmLVals, 1);
    faqs.push(isEn
      ? { q: tr`What is the fuel consumption of the ${carEn}?`, a: tr`The ${carEn} averages ${val} km/L.` }
      : { q: `מה צריכת הדלק של ה${carHe}?`, a: `צריכת הדלק של ה${carHe} היא ${val} ק"מ/ל׳ בממוצע.` }
    );
  }

  // ── Cargo ────────────────────────────────────────────────────────────────────
  // Stated per seat count: a 7-seater's listed trunk is the space behind the third row
  // (e.g. 120 L) while a 5-seat version lists the full boot (e.g. 575 L).
  const cargoTrims = cur.filter(t => within(t.cargoLiters, PLAUSIBLE.cargoLiters));
  const cargoVals = cargoTrims.map(t => t.cargoLiters!);
  /** 6+ seats and under 300 L: measured with every seat in use. */
  const isAllSeatsUp = (seats: number | undefined, liters: number) => (seats ?? 0) >= 6 && liters < 300;
  if (cargoVals.length) {
    const bySeats = new Map<number | null, number[]>();
    for (const t of cargoTrims) {
      const k = t.seatCount ?? null;
      bySeats.set(k, [...(bySeats.get(k) ?? []), t.cargoLiters!]);
    }
    const groups = [...bySeats.entries()].sort((x, y) => (y[0] ?? 0) - (x[0] ?? 0));
    const part = ([seats, vals]: [number | null, number[]]) => {
      const val = range(vals);
      if (seats == null) return isEn ? tr`${val} liters` : `${val} ליטר`;
      if (vals.every(v => isAllSeatsUp(seats, v))) return isEn ? tr`${val} liters with all ${seats} seats in use` : `${val} ליטר כשכל ${seats} המושבים בשימוש`;
      return isEn ? tr`${val} liters in the ${seats}-seat versions` : `${val} ליטר בגרסאות ${seats} המושבים`;
    };
    const parts = groups.map(part);
    const joined = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')}${isEn ? tr(' and ') : ' ו-'}${parts[parts.length - 1]}`;
    faqs.push(isEn
      ? { q: tr`What is the trunk/cargo size of the ${carEn}?`, a: tr`The ${carEn} has a cargo capacity of ${joined}.` }
      : { q: `מה גודל תא המטען של ה${carHe}?`, a: `נפח תא המטען של ה${carHe} הוא ${joined}.` }
    );
  }

  // ── Price (Israeli shekel pricing - Hebrew site only) ─────────────────────────
  const priceVals = cur.map(t => t.priceIls).filter((v): v is number => v != null && v >= 50000);
  if (priceVals.length && isRuTr(tr)) {
    const mn = Math.min(...priceVals);
    const mx = Math.max(...priceVals);
    faqs.push({
      q: tr`How much does the ${carEn} cost in Israel?`,
      a: mn === mx
        ? tr`The list price of the ${carEn} in Israel is ₪${mn.toLocaleString(tr('en-US'))}.`
        : tr`List prices of the ${carEn} in Israel run from ₪${mn.toLocaleString(tr('en-US'))} to ₪${mx.toLocaleString(tr('en-US'))}.`,
    });
  }
  if (priceVals.length && !isEn) {
    const mn = Math.min(...priceVals);
    const mx = Math.max(...priceVals);
    const fmtHe = (v: number) => `₪${v.toLocaleString('he-IL')}`;
    const a = mn === mx
      ? `מחיר ה${carHe} בישראל הוא ${fmtHe(mn)} (מחירון).`
      : `מחיר ה${carHe} בישראל נע בין ${fmtHe(mn)} ל-${fmtHe(mx)}.`;
    faqs.push({ q: `מה המחיר של ה${carHe} בישראל?`, a });
  }

  // ── Recommended ──────────────────────────────────────────────────────────────
  if (avgRating !== null && reviewCount >= 3) {
    const score = (avgRating * 2).toFixed(1);
    const recommended = avgRating >= 3.8;
    faqs.push(isEn
      ? {
          q: tr`Is the ${carEn} a reliable car?`,
          a: recommended
            ? tr`Yes, the ${carEn} is rated ${score}/10 by ${reviewCount} reviewers on this site.`
            : tr`The ${carEn} has a mixed reputation, rated ${score}/10 by ${reviewCount} reviewers. Check the reviews section for details.`,
        }
      : {
          q: `האם ה${carHe} רכב אמין?`,
          a: recommended
            ? `כן, ה${carHe} קיבל ציון ${score}/10 מתוך ${reviewCount} ביקורות באתר.`
            : `ל${carHe} יש ביקורות מעורבות, ציון ${score}/10 מתוך ${reviewCount} ביקורות. מומלץ לעיין בחוות הדעת לפרטים.`,
        }
    );
  }

  // ── Common problems ──────────────────────────────────────────────────────────
  const cons = realItems(isEn ? expertReview?.consEn : expertReview?.cons); // drop "no data found" filler
  if (cons.length >= 2) {
    const top = cons.slice(0, 3).join(isEn ? '; ' : '; ');
    const hasOwnerReviews = reviewCount > 0;
    faqs.push(isEn
      ? { q: tr`What are the common problems with the ${carEn}?`, a: hasOwnerReviews ? tr`Common owner complaints include: ${top}.` : tr`Known drawbacks include: ${top}.` }
      : { q: `מה הבעיות הנפוצות של ה${carHe}?`, a: hasOwnerReviews ? `תלונות נפוצות של בעלים כוללות: ${top}.` : `חסרונות ידועים כוללים: ${top}.` }
    );
  }

  // ── Family suitability ───────────────────────────────────────────────────────
  const familyCats = ['suv', 'minivan', 'van', 'crossover'];
  const notFamilyCats = ['coupe', 'convertible', 'sports'];
  const isFamily = familyCats.includes(category);
  const notFamily = notFamilyCats.includes(category);
  // A 7-seater's all-seats-up figure says nothing about its 5-seat boot: no trunk figure then
  const hasThirdRowFigure = cargoTrims.some(t => isAllSeatsUp(t.seatCount, t.cargoLiters!));
  const minCargo = cargoVals.length && !hasThirdRowFigure ? Math.min(...cargoVals) : null;

  if (isFamily || notFamily || minCargo !== null) {
    let answer: string;
    if (isEn) {
      const smallCargo = minCargo !== null && minCargo < 200;
      if (isFamily && !smallCargo) answer = tr`Yes, the ${carEn} is well-suited for families with children thanks to its spacious ${category} body style${minCargo ? tr` and ${minCargo}+ liters of trunk space` : ''}.`;
      else if (isFamily && smallCargo) answer = tr`The ${carEn} is a ${category} but has only ${minCargo} liters of trunk space, which may be tight for families. Best suited for couples or small families.`;
      else if (notFamily) answer = tr`The ${carEn} is a ${category} and is less practical for families with children. Consider a larger SUV or sedan.`;
      else answer = tr`The ${carEn} can work for a family: it has ${minCargo} liters of trunk space. Check the full specs for passenger and cargo dimensions.`;
    } else {
      const smallCargo = minCargo !== null && minCargo < 200;
      if (isFamily && !smallCargo) answer = `כן, ה${carHe} מתאים למשפחות עם ילדים הודות למבנה ה-${catLabel} המרווח${minCargo ? ` ו-${minCargo} ליטר תא מטען ומעלה` : ''}.`;
      else if (isFamily && smallCargo) answer = `ה${carHe} הוא ${catLabel} אבל עם תא מטען של ${minCargo} ליטר בלבד, מה שעלול להיות צפוף למשפחות. מתאים יותר לזוגות או משפחות קטנות.`;
      else if (notFamily) answer = `ה${carHe} הוא ${catLabel} ופחות פרקטי למשפחות עם ילדים. מומלץ לשקול SUV או סדאן מרווח יותר.`;
      else answer = `ה${carHe} יכול להתאים למשפחה: יש לו ${minCargo} ליטר תא מטען. מומלץ לבדוק את נתוני המרווח המלאים.`;
    }
    faqs.push(isEn
      ? { q: tr`Is the ${carEn} suitable for a family with children?`, a: answer }
      : { q: `האם ה${carHe} מתאים למשפחה עם ילדים?`, a: answer }
    );
  }

  // ── Recalls ──────────────────────────────────────────────────────────────────
  faqs.push(isEn
    ? {
        q: tr`Have there been any recalls for the ${carEn}?`,
        a: recallCount > 0
          ? tr`Yes, there ${recallCount === 1 ? tr('is') : tr('are')} ${recallCount} recorded ${recallCount === 1 ? tr('recall') : tr('recalls')} for the ${carEn}. See the Recalls section on this page for details.`
          : tr`No recalls have been recorded for the ${carEn} in our database. Always check the manufacturer's official recall portal for the latest information.`,
      }
    : {
        q: `האם היו קריאות חזרה ל${carHe}?`,
        a: recallCount > 0
          ? `כן, נמצאו ${recallCount === 1 ? 'קריאת חזרה אחת' : `${recallCount} קריאות חזרה`} ל${carHe}. ראו את סעיף הקריאות חזרה בדף זה לפרטים.`
          : `לא נמצאו קריאות חזרה ל${carHe} במסד הנתונים שלנו. מומלץ לבדוק בפורטל הרשמי של היצרן.`,
      }
  );

  return faqs;
}

export default async function ModelFaq(props: Props) {
  const tr = await getTr();
  const { isEn, includeJsonLd = true } = props;
  const faqs = buildFaqs(props, tr);
  if (faqs.length === 0) return null;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };

  return (
    <section style={{ marginTop: 28, marginBottom: 8 }} dir={isEn ? 'ltr' : 'rtl'}>
      {includeJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}

      <div style={{
        background: '#fff', border: '1px solid #e3e8ee', borderRadius: 18,
        overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
      }}>
        <div style={{
          padding: '14px clamp(16px,3vw,28px)', background: '#f8fafc',
          borderBottom: '1px solid #e3e8ee',
          display: 'flex', alignItems: 'center', gap: 10,
        }}>
          <span style={{ fontSize: 16 }}>❓</span>
          <span style={{ fontSize: 14, fontWeight: 800, color: '#1c2733', letterSpacing: '-0.01em' }}>
            {isEn ? tr('Frequently Asked Questions') : 'שאלות נפוצות'}
          </span>
        </div>

        <div>
          {faqs.map(({ q, a }, i) => (
            <details
              key={i}
              style={{ borderBottom: i < faqs.length - 1 ? '1px solid #eef1f5' : 'none' }}
            >
              <summary style={{
                padding: '13px clamp(16px,3vw,28px)',
                cursor: 'pointer',
                fontSize: 14, fontWeight: 700, color: '#1c2733',
                listStyle: 'none',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                userSelect: 'none',
              }}>
                <span>{q}</span>
                <span style={{ fontSize: 18, color: '#8595a6', flexShrink: 0, fontWeight: 400 }}>+</span>
              </summary>
              <div style={{
                padding: '0 clamp(16px,3vw,28px) 14px',
                fontSize: 13.5, color: '#4a5b6d', lineHeight: 1.65,
              }}>
                {a}
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

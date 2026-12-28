import type { Metadata } from 'next';
import Link from '@/components/LocaleLink';
import AboutRu from '@/components/ru/AboutRu';
import { redirect } from 'next/navigation';
import { getHostLocale } from '@/lib/hostLocale';
import { MAX_TEST_DRIFT, TEST_SCORE_WEIGHT } from '@/lib/proReviewScoreLabels';

export const revalidate = 86400;

const CONTACT_EMAIL = 'contact@carissues.co.il';
const UPDATED = 'דצמבר 2026';

const LANGUAGES = { he: 'https://carissues.co.il/about', 'ru-IL': 'https://carissues.co.il/ru/about' };

export async function generateMetadata(): Promise<Metadata> {
  if ((await getHostLocale()) === 'ru') return {
    title: 'О сайте и как считается балл',
    description: 'Что такое CarIssues IL, откуда берётся информация на сайте и как считается балл каждой модели автомобиля.',
    alternates: { canonical: LANGUAGES['ru-IL'], languages: LANGUAGES },
  };
  return {
    title: 'אודות האתר ואיך מחושב הציון',
    description: 'מה זה CarIssues IL, מאיפה מגיע המידע באתר ואיך מחושב הציון של כל דגם רכב.',
    alternates: { canonical: LANGUAGES.he, languages: LANGUAGES },
  };
}

const SECTION = { marginBottom: 36 };
const H2 = { fontSize: '1.2rem', fontWeight: 800, marginBottom: 12, color: 'var(--text)' };
const P = { color: 'var(--text-muted)', lineHeight: 1.8, marginBottom: 12, fontSize: '0.9375rem' };
const UL = { color: 'var(--text-muted)', lineHeight: 1.8, paddingInlineStart: 20, marginBottom: 12, fontSize: '0.9375rem' };
const A = { color: 'var(--primary, #2563eb)' };

export default async function AboutPage() {
  // Hebrew and Russian only
  const locale = await getHostLocale();
  if (locale === 'en') redirect('/');
  if (locale === 'ru') return <AboutRu email={CONTACT_EMAIL} />;

  const testPct = Math.round(TEST_SCORE_WEIGHT * 100);

  return (
    <div style={{ padding: '48px 0 80px' }}>
      <div className="container" style={{ maxWidth: 780 }}>
        <nav aria-label="פירורי לחם" style={{ display: 'flex', gap: 8, color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: 32 }}>
          <Link href="/" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>בית</Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">אודות</span>
        </nav>

        <h1 style={{ fontSize: 'clamp(1.6rem,3vw,2.2rem)', fontWeight: 900, marginBottom: 8, color: 'var(--text)' }}>
          אודות CarIssues IL
        </h1>
        <p style={{ ...P, marginBottom: 36 }}>עודכן לאחרונה: {UPDATED}</p>

        <section style={SECTION}>
          <h2 style={H2}>מה יש באתר</h2>
          <p style={P}>
            CarIssues IL מרכז מידע על דגמי רכב לנהגים בישראל: ביקורות בעלים, תקלות נפוצות, קריאות חזרה (ריקול),
            עלויות תיקון, השוואות ובדיקת רכב לפי מספר רישוי. האתר אינו קשור ליצרני הרכב.
          </p>
        </section>

        <section style={SECTION}>
          <h2 style={H2}>מי עומד מאחורי האתר</h2>
          <p style={P}>האתר נכתב ומנוהל על ידי צוות CarIssues.</p>
        </section>

        <section style={SECTION}>
          <h2 style={H2}>מאיפה מגיע המידע</h2>
          <ul style={UL}>
            <li><strong>ביקורות בעלים:</strong> ביקורות ודירוגים שגולשים כותבים באתר.</li>
            <li><strong>בדיקת רכב לפי מספר:</strong> נתוני משרד התחבורה מהמאגר הממשלתי data.gov.il.</li>
            <li><strong>ריקולים:</strong> נתוני משרד התחבורה, ונתוני רשות הבטיחות בדרכים של ארה&quot;ב (NHTSA).</li>
            <li><strong>מבחני רכב:</strong> ציונים מאתרי מבחנים חיצוניים. כשיש ציונים כאלה לדגם, המקורות והקישורים מוצגים בסימן ⓘ ליד הציון בדף הדגם.</li>
            <li><strong>עלויות תיקון:</strong> טווחי מחירים ודיווחים של בעלי רכב.</li>
            <li><strong>חדשות:</strong> ידיעות מכלי תקשורת בתחום הרכב בעולם, שנכתבות מחדש בעברית בעזרת בינה מלאכותית. המקור מצוין בכל כתבה.</li>
          </ul>
          <p style={P}>חלק מהסיכומים והתרגומים באתר נוצרים בעזרת בינה מלאכותית, ולכן ייתכנו בהם טעויות.</p>
        </section>

        <section style={SECTION} id="score">
          <h2 style={H2}>איך מחושב הציון</h2>
          <p style={P}>הציון של דגם הוא מספר בסולם של 1 עד 10, והוא מבוסס על ריקולים, מבחנים חיצוניים וביקורות גולשים. הוא מחושב בשלושה שלבים:</p>
          <ol style={{ ...UL, listStyle: 'decimal' }}>
            <li>
              <strong>ציון בסיס:</strong>{' '}לכל דגם נשמר ציון AI קבוע שמשקף את המוניטין שלו, כולל ריקולים. זו הערכה, לא מדידה.
              כשרמת הביטחון בה נמוכה, מוצג ליד הציון הסימון &quot;ציון משוער&quot;.
            </li>
            <li>
              <strong>ביקורות גולשים:</strong>{' '}נכנסות לחישוב החל מ-3 ביקורות לדגם. המשקל שלהן עולה עם מספר הביקורות:
              10% ב-3 ביקורות, 20% ב-4, 30% ב-5 ו-40% מ-6 ביקורות ומעלה. דירוג של 1 עד 5 כוכבים מוכפל ב-2.
            </li>
            <li>
              <strong>מבחני רכב חיצוניים:</strong>{' '}אם יש לדגם ציוני מבחנים, הממוצע שלהם מקבל משקל של {testPct}%, והציון הסופי
              לא יתרחק ממנו ביותר מ-{MAX_TEST_DRIFT} נקודות.
            </li>
          </ol>
        </section>

        <section style={SECTION}>
          <h2 style={H2}>מה הציון לא אומר</h2>
          <ul style={UL}>
            <li>מבחני רכב אינם מודדים אמינות לטווח ארוך.</li>
            <li>הציון מתאר דגם, לא רכב מסוים, ואינו תחליף לבדיקה לפני קנייה.</li>
          </ul>
        </section>

        <section style={SECTION}>
          <h2 style={H2}>תיקונים ויצירת קשר</h2>
          <p style={P}>
            מצאתם טעות או שיש לכם שאלה? כתבו ל-<a href={`mailto:${CONTACT_EMAIL}`} style={A}>{CONTACT_EMAIL}</a> או
            דרך <Link href="/contact" style={A}>טופס יצירת הקשר</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}

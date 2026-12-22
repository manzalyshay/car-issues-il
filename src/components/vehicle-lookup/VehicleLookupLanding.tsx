/**
 * Plate-lookup landing page for every language: /vehicle-lookup on carissues.co.il (he)
 * and carissues.net (en), /ru/vehicle-lookup (ru) and /ar/vehicle-lookup (ar). Each route sets its own metadata.
 */
import Link from 'next/link';
import { getBaseUrl } from '@/lib/hostLocale';
import PlateSearch from '@/components/PlateSearch';
import type { Locale } from '@/lib/i18n';
import { AR_LANDING as AR } from '@/lib/vehicleLookupAr';

type LandingLocale = Locale | 'ar';
type ByLocale<T = string> = Record<LandingLocale, T>;
const pick = <T,>(locale: LandingLocale, v: ByLocale<T>): T => v[locale];

/**
 * hreflang map shared by /vehicle-lookup (he + en) and /ru/vehicle-lookup so every version
 * lists the same set and points back to the others. 'ru' (no region) is listed too: Russian
 * searches like "как проверить историю авто в израиле" were landing on the Hebrew page.
 */
export const VEHICLE_LOOKUP_LANGS = {
  he: 'https://carissues.co.il/vehicle-lookup',
  ru: 'https://carissues.co.il/ru/vehicle-lookup',
  'ru-IL': 'https://carissues.co.il/ru/vehicle-lookup',
  en: 'https://en.carissues.co.il/vehicle-lookup',
  'x-default': 'https://en.carissues.co.il/vehicle-lookup',
};

const RU = {
  features: [
    { icon: '📋', title: 'Данные автомобиля', desc: 'Марка, модель, год выпуска, цвет, тип топлива' },
    { icon: '🔧', title: 'Техосмотр и лицензия', desc: 'Дата последнего техосмотра («теста») и срок действия лицензии' },
    { icon: '⚠️', title: 'Зарегистрированные изменения', desc: 'Изменение цвета или размера шин, если есть запись в базе Министерства' },
    { icon: '🔢', title: 'Пробег', desc: 'Пробег на последнем техосмотре, если он есть в базе Министерства' },
    { icon: '🪪', title: 'VIN и тип владения', desc: 'Номер шасси (VIN) и тип владения: частное, лизинг, прокат или компания' },
    { icon: '🌍', title: 'Происхождение', desc: 'Официальный импорт, параллельный импорт из Европы, США или другой страны — если есть запись' },
    { icon: '📢', title: 'Отзывные кампании', desc: 'Отзывные кампании по модели в Израиле и США' },
    { icon: '⭐', title: 'Проблемы и отзывы', desc: 'Типичные проблемы модели и отзывы владельцев, если они есть на сайте (на иврите)' },
  ],
  steps: [
    { n: '1', title: 'Введите номер', desc: 'Номер автомобиля с номерного знака: 7 или 8 цифр' },
    { n: '2', title: 'Мгновенный поиск', desc: 'Мы ищем запись в открытой базе Министерства транспорта' },
    { n: '3', title: 'Получите отчёт', desc: 'Все данные сразу на экране — без регистрации и бесплатно' },
  ],
  why: [
    { icon: '🆓', title: 'Полностью бесплатно', desc: 'Без оплаты, подписки и «бесплатных проверок с ограничением»' },
    { icon: '🚫', title: 'Без рекламы', desc: 'Чистый интерфейс — без всплывающих окон и баннеров' },
    { icon: '🔓', title: 'Без регистрации', desc: 'Не нужно создавать аккаунт или оставлять личные данные' },
    { icon: '⚡', title: 'Мгновенный результат', desc: 'Данные Министерства транспорта — за несколько секунд' },
  ],
  faqs: [
    { q: 'Как проверить автомобиль по номеру в Израиле?', a: 'Введите номер автомобиля (7 или 8 цифр) в поле выше и нажмите «Проверить». Вы сразу увидите данные из базы Министерства транспорта: модель и год, техосмотр, тип владения и пробег на последнем техосмотре.' },
    { q: 'Как проверить историю авто в Израиле?', a: 'Историю автомобиля проверяют по израильскому номеру: введите его в поле выше. Отчёт покажет историю владения (частное, лизинг, прокат), пробег на последнем техосмотре, срок техосмотра и открытые отзывные кампании по данным Министерства транспорта.' },
    { q: 'Проверка бесплатная?', a: 'Да. Проверка по номеру на CarIssues полностью бесплатная, без регистрации и без подписки.' },
    { q: 'Откуда берутся данные?', a: 'Из открытой базы data.gov.il, которую ведёт Министерство транспорта Израиля. Данные обновляются раз в сутки.' },
    { q: 'Можно ли узнать, был ли автомобиль в аварии?', a: 'Нет. В базах Министерства транспорта, которые мы используем, нет данных об авариях и повреждениях, поэтому проверка по номеру этого не покажет. Перед покупкой стоит проверить автомобиль в гараже или в институте проверки.' },
    { q: 'Как узнать, сколько было владельцев?', a: 'В отчёте есть история владения: периоды частного владения, лизинга, проката или компании по данным Министерства. Это регистрационные записи, а не обязательно фактическая продажа автомобиля.' },
    { q: 'Что проверить перед покупкой подержанного автомобиля?', a: 'Сравните пробег с возрастом автомобиля, проверьте срок техосмотра и историю владения (бывший лизинговый или прокатный автомобиль обычно ездил больше), посмотрите отзывные кампании по модели и обязательно сделайте осмотр в гараже до сделки.' },
  ],
};

/** The two Ministry of Transport datasets behind the mileage, change and ownership fields. */
const HISTORY_1_URL = 'https://www.gov.il/he/departments/dynamiccollectors/private_vehicle_history_1';
const HISTORY_2_URL = 'https://www.gov.il/he/departments/dynamiccollectors/private_vehicle_history_2';

/**
 * "Official sources" section at the bottom of the page. The Ministry's change flags
 * (structure, LPG, color, tires) are not accident data - never describe them as such.
 * The example values are fictional and the same in all three languages.
 */
const SOURCES: ByLocale<{
  title: string; how: string; scope: string;
  links: { url: string; label: string; note?: string; desc: string }[];
  limits: string; exampleTitle: string; example: { label: string; value: string }[];
}> = {
  he: {
    title: 'המקורות הרשמיים ומה הם כוללים',
    how: 'מזינים מספר רישוי ישראלי בטופס שבראש העמוד, לוחצים על "בדוק רכב" ועוברים על הרשומות הרשמיות הזמינות. שדה חסר אומר שלא התקבל מידע, לא שהאירוע לא קרה.',
    scope: 'הקילומטראז׳, השינויים הרשומים והיסטוריית הבעלות מגיעים משני מאגרים של משרד התחבורה על רכבים פרטיים פעילים שנכללים בהם. המאגרים מכסים רישומים ישראליים בלבד, לא לוחיות בריטיות או זרות אחרות.',
    links: [
      { url: HISTORY_1_URL, label: 'משרד התחבורה: היסטוריית רכב פרטי, חלק 1 - קילומטראז׳ ושינויים רשומים', desc: 'הקילומטראז׳ שנרשם בטסט האחרון (לא מד האוץ של היום), ושינויי צבע או מידת צמיגים והוספת גפ״מ, כשהם רשומים.' },
      { url: HISTORY_2_URL, label: 'משרד התחבורה: היסטוריית רכב פרטי, חלק 2 - היסטוריית בעלות', desc: 'רישומי הבעלות הזמינים וסוג הבעלות, לפי רבעון.' },
    ],
    limits: 'אלה רישומים מוגבלים: הם לא כוללים שמות בעלים, בדיקה מכנית או היסטוריה כללית של תאונות וביטוח. סימון של שינוי מבנה אינו ראיה לתאונה, ושדה ריק או שלילי לא מוכיח שלא הייתה תאונה.',
    exampleTitle: 'דוגמה להמחשה, לא רכב אמיתי',
    example: [
      { label: 'קילומטראז׳ בטסט האחרון', value: '84,300 ק״מ' },
      { label: 'מידת צמיגים', value: 'נרשם שינוי' },
      { label: 'גפ״מ', value: 'אין מידע' },
      { label: 'רישומי בעלות', value: 'רבעון 2, 2021: ליסינג · רבעון 3, 2023: פרטי' },
    ],
  },
  en: {
    title: 'Official sources and what they cover',
    how: 'Enter an Israeli plate in the form at the top of the page, click "Check Vehicle", and review the official records that are available. A missing field means no information was returned, not that the event never happened.',
    scope: 'Mileage, recorded changes and ownership history come from two Israeli Ministry of Transport datasets on eligible active private cars. These sources cover Israeli records only, not UK or other plates.',
    links: [
      { url: HISTORY_1_URL, label: 'Ministry of Transport: private vehicle history, part 1 - mileage and recorded changes', note: 'government page in Hebrew', desc: 'Mileage as recorded at the last roadworthiness test (not today\'s odometer), plus recorded changes to color or tire size and LPG additions, where available.' },
      { url: HISTORY_2_URL, label: 'Ministry of Transport: private vehicle history, part 2 - ownership history', note: 'government page in Hebrew', desc: 'The available ownership entries and ownership types, by quarter.' },
    ],
    limits: 'These are limited registry records. They don\'t include owner names, a mechanical inspection, or a general accident or insurance history. A structural-change flag is not evidence of a collision, and an empty or negative field doesn\'t prove there was no accident.',
    exampleTitle: 'Illustrative example, not a real vehicle',
    example: [
      { label: 'Mileage at last recorded test', value: '84,300 km' },
      { label: 'Tire size', value: 'Change recorded' },
      { label: 'LPG status', value: 'Unavailable' },
      { label: 'Ownership entries', value: 'Q2 2021: leasing · Q3 2023: private' },
    ],
  },
  ru: {
    title: 'Официальные источники и что в них есть',
    how: 'Введите израильский номер в форму вверху страницы, нажмите «Проверить» и посмотрите доступные официальные записи. Если поля нет, значит, данные не получены, а не что события не было.',
    scope: 'Пробег, зарегистрированные изменения и история владения берутся из двух баз Министерства транспорта Израиля по действующим частным автомобилям, которые в них включены. Эти источники содержат только израильские записи и не охватывают британские и другие иностранные номера.',
    links: [
      { url: HISTORY_1_URL, label: 'Министерство транспорта: история частных автомобилей, часть 1 — пробег и зарегистрированные изменения', note: 'государственная страница на иврите', desc: 'Пробег, записанный на последнем техосмотре (не сегодняшние показания одометра), а также изменение цвета или размера шин и установка газового оборудования (LPG), если есть запись.' },
      { url: HISTORY_2_URL, label: 'Министерство транспорта: история частных автомобилей, часть 2 — история владения', note: 'государственная страница на иврите', desc: 'Доступные записи о владении и тип владения по кварталам.' },
    ],
    limits: 'Это ограниченные регистрационные записи: в них нет имён владельцев, результатов технического осмотра в гараже и общей истории аварий или страховых случаев. Отметка об изменении конструкции не доказывает, что было столкновение, а пустое или отрицательное поле не доказывает, что аварии не было.',
    exampleTitle: 'Условный пример, не реальный автомобиль',
    example: [
      { label: 'Пробег на последнем техосмотре', value: '84 300 км' },
      { label: 'Размер шин', value: 'Зарегистрировано изменение' },
      { label: 'Газовое оборудование (LPG)', value: 'Нет данных' },
      { label: 'Записи о владении', value: '2-й квартал 2021: лизинг · 3-й квартал 2023: частное' },
    ],
  },
  ar: AR.sources,
};

/**
 * Hebrew only: which pre-purchase question is answered by the plate check and where to check the
 * rest. Search Console (20 Nov - 19 Dec 2026) shows this page for "בדיקת תאונות לפי מספר רכב",
 * "היסטוריית תאונות רכב" and "בדיקת עיקול רכב חינם" (~450 impressions together, no clicks). The
 * registry has no accident or lien data, so say so plainly - never imply the check shows it.
 */
const CHECK_GUIDE: { what: string; here: string; next: string }[] = [
  { what: 'יצרן, דגם, שנה, צבע וסוג דלק', here: 'כן', next: 'להשוות לרכב עצמו ולרישיון הרכב' },
  { what: 'תוקף טסט ורישיון', here: 'כן', next: 'לבקש מהמוכר את הרישיון המקורי' },
  { what: 'היסטוריית בעלויות (פרטי, ליסינג, השכרה)', here: 'כן, כשרשומה', next: 'לשאול את המוכר על מספר הידיים' },
  { what: 'קילומטראז׳ בטסט האחרון', here: 'כן, כשרשום', next: 'להשוות למד האוץ ולחשבוניות הטיפולים' },
  { what: 'ריקול פתוח לרכב', here: 'כן', next: 'לתאם תיקון במוסך של היבואן' },
  { what: 'תאונות ונזקי עבר', here: 'לא', next: 'בדיקה במכון, ועבר ביטוחי מהמוכר' },
  { what: 'שעבוד', here: 'לא', next: 'רשם המשכונות במשרד המשפטים' },
  { what: 'עיקול', here: 'לא', next: 'רשות האכיפה והגבייה' },
];

function HebrewCheckGuide() {
  const h2 = { fontSize: '1.25rem', fontWeight: 800, marginBottom: 10 } as const;
  const p = { color: 'var(--text-muted)', fontSize: '0.9375rem', lineHeight: 1.7, margin: '0 0 16px' } as const;
  const cell = { padding: '10px 12px', textAlign: 'start', verticalAlign: 'top', borderBottom: '1px solid var(--border)' } as const;
  const link = { color: 'var(--accent)', fontWeight: 600 } as const;
  return (
    <div className="container" style={{ maxWidth: 760, padding: '48px 16px 0' }}>
      <h2 style={h2}>מה בודקים לפי מספר רכב, ומה צריך לבדוק במקום אחר</h2>
      <p style={p}>לפני שקונים רכב יד שנייה כדאי לדעת מה מספר הרישוי מגלה ומה לא. חלק מהמידע רשום במשרד התחבורה ומוצג כאן בחינם, וחלק נמצא אצל גופים אחרים.</p>
      <div style={{ overflowX: 'auto', marginBottom: 40 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem', lineHeight: 1.5 }}>
          <thead>
            <tr>
              <th scope="col" style={cell}>מה בודקים</th>
              <th scope="col" style={cell}>מופיע בבדיקה כאן?</th>
              <th scope="col" style={cell}>מה עוד כדאי לעשות</th>
            </tr>
          </thead>
          <tbody>
            {CHECK_GUIDE.map((r) => (
              <tr key={r.what}>
                <th scope="row" style={{ ...cell, fontWeight: 600 }}>{r.what}</th>
                <td style={cell}>{r.here}</td>
                <td style={{ ...cell, color: 'var(--text-muted)' }}>{r.next}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 style={h2}>היסטוריית תאונות של רכב: איך בודקים?</h2>
      <p style={p}>במאגרים הפתוחים של משרד התחבורה אין נתוני תאונות, ולכן הבדיקה שלנו לא מציגה אותם. מה שאפשר לעשות: להזמין בדיקה במכון, שמאתרת תיקוני שלדה ופחחות, ולבקש מהמוכר אישור על העבר הביטוחי של הרכב. שינוי צבע שרשום במשרד התחבורה מופיע בבדיקה כאן. הוא לא מוכיח שהייתה תאונה, אבל הוא סיבה טובה לשאול את המוכר.</p>

      <h2 style={{ ...h2, marginTop: 40 }}>יש לכם מספר רכב? כך קוראים את התוצאה</h2>
      <p style={{ ...p, marginBottom: 0 }}>מתחילים בזיהוי הרכב: היצרן, הדגם, השנה והצבע צריכים להתאים למה שעומד מולכם. אחר כך בודקים את סוג הבעלות, כי רכב שהיה בליסינג או בהשכרה נוסע בדרך כלל יותר. לבסוף משווים את הקילומטראז׳ מהטסט האחרון למד האוץ: אם המספר היום נמוך יותר, עוצרים ומבררים. משם ממשיכים ל<Link href="/checklist" style={link}>רשימת הבדיקה לקניית רכב יד שנייה</Link> ול<Link href="/cars" style={link}>בעיות הנפוצות בדגם</Link>.</p>
    </div>
  );
}

export default function VehicleLookupLanding({ locale }: { locale: LandingLocale }) {
  const isHe = locale === 'he';
  const isRu = locale === 'ru';
  const isAr = locale === 'ar';
  // Russian and Arabic pages live under /ru and /ar on the Hebrew host
  const base = isRu ? 'https://carissues.co.il/ru' : isAr ? 'https://carissues.co.il/ar' : getBaseUrl(locale);
  const tr = (v: ByLocale) => pick(locale, v);
  const sources = pick(locale, SOURCES);

  const features = pick(locale, { he: [
    { icon: '📋', title: 'פרטי רכב מלאים', desc: 'יצרן, דגם, שנת ייצור, צבע, סוג דלק' },
    { icon: '🔧', title: 'בדיקת תוקף טסט ורישיון', desc: 'תאריך הטסט האחרון ותאריך פקיעת הרישיון לפי מספר הרכב' },
    { icon: '⚠️', title: 'שינויים רשומים ברכב', desc: 'שינוי צבע או מידת צמיגים - כשהשינוי רשום במאגר משרד התחבורה' },
    { icon: '🔢', title: 'בדיקת קילומטר (קילומטראז׳)', desc: 'הקילומטר שנרשם בטסט האחרון - כשקיים במאגר משרד התחבורה' },
    { icon: '🪪', title: 'מספר שלדה והיסטוריית בעלות', desc: 'מספר שלדה (VIN), סוג הבעלות (פרטי, ליסינג, השכרה) והיסטוריית הבעלות הרשומה' },
    { icon: '🌍', title: 'מקור הרכב', desc: 'רכב מקורי, מיובא מאירופה, ארה"ב או אחר - כשקיים' },
    { icon: '📢', title: 'ריקול פתוח לרכב הזה', desc: 'האם לרכב עצמו רשום ריקול שלא בוצע - ובנוסף כל הריקולים שפורסמו לדגם' },
    { icon: '🏍️', title: 'גם אופנועים ומשאיות', desc: 'דו-גלגליים, רכב כבד, רכב ציבורי ויבוא אישי - לא רק רכב פרטי' },
    { icon: '🚫', title: 'רכב שירד מהכביש', desc: 'אם הרישום בוטל או שהרכב לא פעיל, תראו את זה מיד - כולל תאריך הביטול' },
    { icon: '⭐', title: 'בעיות נפוצות וביקורות', desc: 'הבעיות הנפוצות בדגם, ביקורות בעלים ומחיר מחירון - כשקיימים באתר' },
  ], en: [
    { icon: '📋', title: 'Full Vehicle Details', desc: 'Make, model, year, color, fuel type' },
    { icon: '🔧', title: 'Test & License Status', desc: 'Last test date and license expiry - instantly' },
    { icon: '⚠️', title: 'Recorded Changes', desc: 'Color or tire-size change - when available in Ministry records' },
    { icon: '🔢', title: 'Odometer Reading', desc: 'Mileage at last test - when available in Ministry of Transport records' },
    { icon: '🪪', title: 'VIN & Ownership Type', desc: 'Vehicle frame number and ownership type (private / business)' },
    { icon: '🌍', title: 'Vehicle Origin', desc: 'Original, European import, US or other - when recorded' },
    { icon: '📢', title: 'Model Recalls', desc: 'Recall campaigns published for the model, in Israel and the US' },
    { icon: '⭐', title: 'Common Problems & Reviews', desc: 'The model\'s common problems and owner reviews - when we have them' },
  ], ru: RU.features, ar: AR.features });

  const steps = pick(locale, { he: [
    { n: '1', title: 'הזן מספר רישוי', desc: 'הקלד את מספר הלוחית של הרכב (7 או 8 ספרות לרכב ישראלי)' },
    { n: '2', title: 'בדיקה מיידית', desc: 'המערכת מחפשת ברשומות משרד התחבורה בזמן אמת' },
    { n: '3', title: 'קבל את הדו"ח', desc: 'צפה בכל הנתונים מיד - ללא הרשמה, ללא עלות' },
  ], en: [
    { n: '1', title: 'Enter the plate number', desc: 'Type the vehicle\'s license plate (7 or 8 digits for Israeli plates, or a UK plate such as AB12 CDE)' },
    { n: '2', title: 'Instant lookup', desc: 'We query the Ministry of Transport records in real time' },
    { n: '3', title: 'Get the full report', desc: 'View all details immediately - no registration, no cost' },
  ], ru: RU.steps, ar: AR.steps });

  const faqs = pick(locale, { he: [
    {
      q: 'מה ניתן לבדוק לפי מספר רישוי?',
      a: 'ניתן לבדוק: שם הרכב (יצרן + דגם), שנת ייצור, צבע, סוג דלק, תוקף טסט ורישיון, מסגרת (VIN), בעלות, קילומטראז׳ בטסט האחרון ומקור הרכב - ישירות ממשרד התחבורה. בנוסף מוצגים ריקולים לדגם, בעיות נפוצות וביקורות בעלים, כשהם קיימים באתר.',
    },
    {
      q: 'האם השירות בחינם?',
      a: 'כן, בדיקת רכב לפי מספר רישוי היא חינמית לחלוטין באתר CarIssues. אין צורך בהרשמה, אין מנוי ואין פרסומות. המידע מוצג מיד, בחינם.',
    },
    {
      q: 'איך לבדוק עבר רכב לפני קנייה?',
      a: 'לפני רכישת רכב יד שנייה מומלץ לבדוק: מה היסטוריית הבעלות (פרטי, ליסינג, השכרה), מה הקילומטראז׳ בטסט האחרון, והאם תוקף הטסט תקף. הכניסו את מספר הרישוי בשדה למעלה וכל המידע יוצג מיד. אחרי הבדיקה כדאי לעבור על רשימת הבדיקה לקניית יד שנייה ולבדוק את הרכב במכון.',
    },
    {
      q: 'האם אפשר לבדוק תאונות לפי מספר רכב?',
      a: 'לא כאן. מאגרי משרד התחבורה שבהם אנחנו משתמשים לא כוללים נתוני תאונות או נזק, ולכן הבדיקה לא יכולה להראות אם הרכב עבר תאונה. לפני קנייה כדאי לבדוק אותו במכון בדיקה.',
    },
    {
      q: 'כמה ידיים היו לרכב - איך בודקים?',
      a: 'הדו"ח מציג את היסטוריית הבעלות הרשומה במשרד התחבורה: מתי הרכב היה בבעלות פרטית, ליסינג, השכרה או חברה, עם תאריכים. אלה רשומות רישום ולא בהכרח כל מכירה בפועל, ולכן את מספר הידיים המדויק כדאי לאמת גם מול המוכר. רכב שהיה בליסינג או בהשכרה נסע בדרך כלל יותר מרכב פרטי באותו גיל.',
    },
    {
      q: 'אפשר לגלות מי בעל הרכב לפי מספר רישוי?',
      a: 'לא. מאגר משרד התחבורה הפתוח לא כולל את שם הבעלים או את פרטיו, ולכן אף בדיקה חינמית לפי מספר רכב לא מציגה אותם. מה שכן מוצג הוא סוג הבעלות (פרטי, ליסינג, השכרה, חברה) והיסטוריית הבעלות הרשומה.',
    },
    {
      q: 'מה הבדיקה כאן מוסיפה על נתוני משרד התחבורה?',
      a: 'לצד הרישום הרשמי של הרכב, הדו"ח מקשר לבעיות הנפוצות בדגם, לביקורות של בעלים ולמחיר המחירון, כשהם קיימים באתר. כך רואים גם מה רשום על הרכב המסוים וגם ממה כדאי להיזהר בדגם הזה.',
    },
    {
      q: 'אפשר לבדוק גם אופנוע, משאית או רכב שירד מהכביש?',
      a: 'כן. אם המספר לא נמצא במאגר הרכב הפרטי, הבדיקה ממשיכה למאגרי הדו-גלגליים, הרכב הכבד, הרכב הציבורי, היבוא האישי והרכבים שירדו מהכביש. לרכב שירד מהכביש מוצג תאריך ביטול הרישום.',
    },
    {
      q: 'האם רואים ריקול פתוח לרכב עצמו?',
      a: 'כן. הדו"ח מציג קריאות שירות שלפי משרד התחבורה עדיין לא בוצעו ברכב המסוים הזה, עם תיאור התקלה, וגם אם לרכב רשום תג חניה לנכה.',
    },
    {
      q: 'איך מאתרים רכב לפי מספר רישוי?',
      a: 'איתור רכב לפי מספר רישוי פשוט: מקלידים את המספר מלוחית הרישוי (7 או 8 ספרות) בשדה למעלה. החיפוש מזהה את הרכב במאגר משרד התחבורה ומציג יצרן, דגם, שנה, צבע וסוג דלק, יחד עם תוקף הטסט, הבעלות וההיסטוריה הרשומה.',
    },
    {
      q: 'איך בודקים תוקף טסט לפי מספר רכב?',
      a: 'מזינים את מספר הרכב בשדה למעלה. הדו"ח מציג את תאריך הטסט האחרון ואת תאריך פקיעת רישיון הרכב, כך שרואים מיד אם לרכב יש טסט בתוקף.',
    },
    {
      q: 'האם אפשר לבדוק עיקול או שעבוד על רכב?',
      a: 'לא כאן. מאגר משרד התחבורה לא כולל עיקולים ושעבודים, ולכן הבדיקה שלנו לא מציגה אותם. עיקול בודקים מול רשות האכיפה והגבייה, ושעבוד בודקים ברשם המשכונות. לפני קנייה כדאי לבדוק את שניהם, יחד עם בדיקת הרכב לפי מספר רישוי.',
    },
    {
      q: 'מאיפה המידע?',
      a: 'הנתונים מגיעים ישירות מ-data.gov.il - מסד הנתונים הפתוח של ממשלת ישראל ומשרד התחבורה.',
    },
    {
      q: 'האם ניתן לבדוק רכב אנגלי (בריטי)?',
      a: 'כן! ניתן להזין לוחית רישוי בריטית (למשל AB12 CDE) כדי לבדוק רכב בריטי מול מסד הנתונים של DVLA.',
    },
  ], en: [
    {
      q: 'What information can I check by license plate?',
      a: 'You can check: vehicle name (make + model), year, color, fuel type, MOT and license expiry, VIN/frame number, ownership count, odometer at last test and vehicle origin - all directly from Israel\'s Ministry of Transport.',
    },
    {
      q: 'Is this service free?',
      a: 'Yes, completely free. No registration, no subscription, no ads. Enter a plate number and get the full report instantly - no strings attached.',
    },
    {
      q: 'How do I check a vehicle\'s history before buying?',
      a: 'Enter the license plate in the search box above. You\'ll instantly see ownership count, odometer at last MOT, and whether the MOT is still valid - a useful first step before having the car inspected.',
    },
    {
      q: 'How accurate is the data?',
      a: 'The data comes directly from Israel\'s official government database (data.gov.il) and is updated in real time. The information reflects what is officially registered with the Ministry of Transport.',
    },
    {
      q: 'Can I check a UK vehicle?',
      a: 'Yes. Enter a UK registration plate (e.g. AB12 CDE) and we\'ll look it up via the DVLA database, showing MOT status, tax status, make, year and fuel type.',
    },
    {
      q: 'Can I check whether a car was in an accident?',
      a: 'Not here. The Ministry of Transport records we use don\'t include accident or damage data, so the check can\'t show whether a car was in an accident. Have the car inspected before you buy.',
    },
  ], ru: RU.faqs, ar: AR.faqs });

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: tr({ he: 'בדיקת רכב לפי מספר רישוי - CarIssues', en: 'Israeli License Plate Lookup - CarIssues', ru: 'Проверка авто по номеру — CarIssues', ar: AR.appName }),
        inLanguage: locale,
        url: `${base}/vehicle-lookup`,
        applicationCategory: 'UtilityApplication',
        operatingSystem: 'Any',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'ILS' },
        description: tr({
          he: 'כלי חינמי לבדיקת רכב ישראלי לפי מספר רישוי - נתונים ממשרד התחבורה',
          en: 'Free tool to check any Israeli vehicle by license plate - live data from Ministry of Transport',
          ru: 'Бесплатная проверка израильского автомобиля по номеру: данные Министерства транспорта.', ar: AR.appDescription,
        }),
      },
      {
        '@type': 'FAQPage',
        inLanguage: locale,
        mainEntity: faqs.map(({ q, a }) => ({
          '@type': 'Question',
          name: q,
          acceptedAnswer: { '@type': 'Answer', text: a },
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: tr({ he: 'בית', en: 'Home', ru: 'Главная', ar: 'CarIssues' }), item: isAr ? `${base}/vehicle-lookup` : base },
          { '@type': 'ListItem', position: 2, name: tr({ he: 'בדיקת רכב', en: 'Vehicle Check', ru: 'Проверка авто по номеру', ar: AR.crumb }), item: `${base}/vehicle-lookup` },
        ],
      },
    ],
  };

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', direction: isHe || isAr ? 'rtl' : 'ltr' }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ── HERO ── */}
      <div style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 100%)', padding: '48px 0 40px' }}>
        <div className="container" style={{ maxWidth: 680 }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.1em', color: '#60a5fa', textTransform: 'uppercase', marginBottom: 10 }}>
            {tr({ he: 'כלי חינמי', en: 'Free Tool', ru: 'Бесплатно · без регистрации', ar: AR.badge })}
          </div>
          <h1 style={{ fontSize: 'clamp(1.6rem, 4vw, 2.4rem)', fontWeight: 900, color: '#f1f5f9', lineHeight: 1.2, marginBottom: 20 }}>
            {tr({ he: 'בדיקת רכב לפי מספר רישוי', en: 'Israeli License Plate Lookup', ru: 'Проверка авто по номеру и истории в Израиле', ar: AR.h1 })}
          </h1>
          {/* Plate input first - it's what visitors come here for */}
          <PlateSearch isHe={isHe} lang={locale} navigateOnSearch />
          <p style={{ color: '#94a3b8', fontSize: '1rem', lineHeight: 1.7, marginTop: 20, marginBottom: 0, maxWidth: 560 }}>
            {tr({
              he: 'חיפוש רכב לפי מספר רישוי - רכב, אופנוע, משאית או רכב שירד מהכביש. בדיקה אחת מציגה הכל: תוקף טסט ורישיון, היסטוריית בעלות, קילומטראז׳, ריקולים פתוחים לרכב ותג חניה לנכה, ישירות ממשרד התחבורה.',
              en: 'Enter any Israeli license plate and instantly get full vehicle details - MOT status, ownership history, odometer reading and more, live from Israel\'s Ministry of Transport.',
              ru: 'Введите номер израильского автомобиля и сразу получите данные Министерства транспорта: техосмотр, историю владения, пробег и технические данные.', ar: AR.intro,
            })}
          </p>
          <p style={{ color: '#475569', fontSize: '0.72rem', marginTop: 14 }}>
            {tr({ he: 'מקור: משרד התחבורה (data.gov.il)', en: 'Source: Israel Ministry of Transport (data.gov.il)', ru: 'Источник: Министерство транспорта Израиля (data.gov.il)', ar: AR.sourceLine })}
          </p>
          {/* The Hebrew and Russian versions link to each other (alongside hreflang) */}
          {isHe && (
            <p style={{ fontSize: '0.8rem', marginTop: 6 }}>
              <Link href="/ru/vehicle-lookup" hrefLang="ru" lang="ru" style={{ color: '#93c5fd', textDecoration: 'none' }}>Проверка авто по номеру на русском ←</Link>
            </p>
          )}
          {isRu && (
            <p style={{ fontSize: '0.8rem', marginTop: 6 }}>
              <Link href="/vehicle-lookup" hrefLang="he" lang="he" dir="rtl" style={{ color: '#93c5fd', textDecoration: 'none' }}>בדיקת רכב לפי מספר רישוי בעברית</Link>
            </p>
          )}
        </div>
      </div>

      {/* ── WHAT YOU GET ── */}
      <div className="container" style={{ maxWidth: 760, padding: '48px 16px' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: 10 }}>
          {tr({ he: 'בדיקת היסטוריית רכב לפי מספר, בחינם', en: 'Check a car\'s history by plate number, free', ru: 'Бесплатная проверка истории автомобиля по номеру', ar: AR.historyTitle })}
        </h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9375rem', lineHeight: 1.7, marginBottom: 40 }}>
          {tr({
            he: 'בדיקת רכב לפי מספר רישוי היא צעד ראשון טוב לפני קניית רכב יד שנייה. מזינים את מספר הרכב ורואים את מה שרשום במשרד התחבורה: תוקף טסט, קילומטראז׳ בטסט האחרון והיסטוריית בעלות, כשהם מופיעים במאגר. הבדיקה מראה מה נרשם, לא את מצבו המכני של הרכב, ולכן היא לא מחליפה בדיקה במכון.',
            en: 'Checking a car by its plate number is a good first step before buying used. Enter the plate to see what the Ministry of Transport has on record: test validity, odometer at the last test and ownership history, when they appear in the database. The check shows what was recorded, not the car\'s mechanical condition, so it doesn\'t replace an inspection at a garage.',
            ru: 'Проверка по номеру — хороший первый шаг перед покупкой подержанного автомобиля. Она показывает то, что зарегистрировано в Министерстве транспорта: техосмотр, пробег на последнем техосмотре и историю владения, если они есть в базе. Это записи, а не техническое состояние машины, поэтому проверка не заменяет осмотр в гараже.', ar: AR.historyText,
          })}
        </p>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: 6 }}>
          {tr({ he: 'מה מראה בדיקת לוחית רישוי?', en: 'What does the check include?', ru: 'Что показывает проверка', ar: AR.includesTitle })}
        </h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: 28 }}>
          {tr({ he: 'כל הנתונים מגיעים ישירות ממאגרי ממשלת ישראל בזמן אמת', en: 'All data is pulled in real time from official Israeli government databases', ru: 'Все данные берутся из официальных баз правительства Израиля', ar: AR.includesText })}
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
          {features.map(f => (
            <div key={f.title} className="card" style={{ padding: '16px 18px', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <span style={{ fontSize: 22, flexShrink: 0 }}>{f.icon}</span>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: 3 }}>{f.title}</div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', lineHeight: 1.5 }}>{f.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── HOW IT WORKS ── */}
      <div style={{ background: 'var(--surface)', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
        <div className="container" style={{ maxWidth: 760, padding: '40px 16px' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: 28 }}>
            {tr({ he: 'איך זה עובד?', en: 'How it works', ru: 'Как это работает', ar: AR.howTitle })}
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 20 }}>
            {steps.map(s => (
              <div key={s.n} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <div style={{
                  width: 36, height: 36, borderRadius: '50%', background: 'var(--accent)',
                  color: '#fff', fontWeight: 900, fontSize: '1rem',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                }}>{s.n}</div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: 4 }}>{s.title}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', lineHeight: 1.5 }}>{s.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {isHe && <HebrewCheckGuide />}

      {/* ── WHY CARISSUES ── */}
      <div className="container" style={{ maxWidth: 760, padding: '48px 16px 0' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: 20 }}>
          {tr({ he: 'למה CarIssues ולא אתרים אחרים?', en: 'Why CarIssues over other services?', ru: 'Почему CarIssues', ar: AR.whyTitle })}
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          {pick(locale, { he: [
            { icon: '🆓', title: 'חינם לחלוטין', desc: 'אין תשלום, אין מנוי, אין "בדיקות מוגבלות בחינם"' },
            { icon: '🚫', title: 'ללא פרסומות', desc: 'ממשק נקי - בלי פרסומות מסיחות ובלי חלונות קופצים' },
            { icon: '🔓', title: 'ללא הרשמה', desc: 'אין צורך ליצור חשבון או למסור פרטים אישיים' },
            { icon: '⚡', title: 'תוצאות מיידיות', desc: 'הנתונים מגיעים ישירות ממשרד התחבורה - בשניות' },
          ], en: [
            { icon: '🆓', title: 'Completely free', desc: 'No payment, no subscription, no "limited free checks"' },
            { icon: '🚫', title: 'No ads', desc: 'Clean interface - no pop-ups, no banner ads, no distractions' },
            { icon: '🔓', title: 'No registration', desc: 'No account needed, no personal details required' },
            { icon: '⚡', title: 'Instant results', desc: 'Data pulled directly from Ministry of Transport in seconds' },
          ], ru: RU.why, ar: AR.why }).map(item => (
            <div key={item.title} className="card" style={{ padding: '16px 18px', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <span style={{ fontSize: 22, flexShrink: 0 }}>{item.icon}</span>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: 3 }}>{item.title}</div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', lineHeight: 1.5 }}>{item.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── FAQ ── */}
      <div className="container" style={{ maxWidth: 760, padding: '48px 16px 40px' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: 28 }}>
          {tr({ he: 'שאלות נפוצות', en: 'Frequently Asked Questions', ru: 'Частые вопросы', ar: AR.faqTitle })}
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {faqs.map(({ q, a }) => (
            <div key={q} className="card" style={{ padding: '18px 20px' }}>
              <h3 style={{ fontWeight: 700, fontSize: '0.9375rem', marginBottom: 8 }}>{q}</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', lineHeight: 1.7, margin: 0 }}>{a}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── More checks (Hebrew): the same search, explained for one specific need ── */}
      {isHe && (
        <nav aria-label="בדיקות נוספות" className="container" style={{ maxWidth: 760, padding: '0 16px 40px' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: 12 }}>בדיקות נוספות ובדיקת רכב יד שנייה</h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '10px 22px', fontSize: '0.9rem', fontWeight: 600 }}>
            <li><Link href="/recall-check" style={{ color: 'var(--accent)', textDecoration: 'none' }}>בדיקת ריקול לפי מספר רכב</Link></li>
            <li><Link href="/motorcycle-check" style={{ color: 'var(--accent)', textDecoration: 'none' }}>בדיקת אופנוע לפי מספר רישוי</Link></li>
            <li><Link href="/disabled-tag-check" style={{ color: 'var(--accent)', textDecoration: 'none' }}>בדיקת תו נכה לפי מספר רכב</Link></li>
            <li><Link href="/checklist" style={{ color: 'var(--accent)', textDecoration: 'none' }}>רשימת בדיקה לקניית רכב יד שנייה</Link></li>
            <li><Link href="/cars" style={{ color: 'var(--accent)', textDecoration: 'none' }}>בעיות נפוצות לפי דגם</Link></li>
          </ul>
        </nav>
      )}

      {/* ── OFFICIAL SOURCES (secondary, always last) ── */}
      <section aria-labelledby="official-sources" className="container" style={{ maxWidth: 760, padding: '0 16px 64px', fontSize: '0.875rem', lineHeight: 1.7, color: 'var(--text-muted)' }}>
        <h2 id="official-sources" style={{ fontSize: '1rem', fontWeight: 800, marginBottom: 12, color: 'var(--text)' }}>{sources.title}</h2>
        <p style={{ margin: '0 0 10px' }}>{sources.how}</p>
        <p style={{ margin: '0 0 10px' }}>{sources.scope}</p>
        <ul style={{ margin: '0 0 10px', paddingInlineStart: 20, listStyle: 'disc', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {sources.links.map(l => (
            <li key={l.url}>
              <a href={l.url} target="_blank" rel="noopener noreferrer" hrefLang="he" style={{ color: 'var(--accent)', fontWeight: 600 }}>{l.label}</a>
              {l.note && <> ({l.note})</>}
              <div>{l.desc}</div>
            </li>
          ))}
        </ul>
        <p style={{ margin: '0 0 16px' }}>{sources.limits}</p>
        <div className="card" style={{ padding: '14px 18px' }}>
          {/* Not a heading: CollapsibleCards would turn the card into a toggle */}
          <p style={{ fontWeight: 700, margin: '0 0 8px', color: 'var(--text)' }}>{sources.exampleTitle}</p>
          <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {sources.example.map(e => <li key={e.label}>{e.label}: {e.value}</li>)}
          </ul>
        </div>
      </section>
    </div>
  );
}

/**
 * Small in-memory cache for translating short English automotive phrases
 * (known-issue titles, etc.) to Hebrew for display on the Hebrew site.
 * Keyed by the English string itself so repeated titles across models/vehicles
 * reuse one translation per Worker isolate lifetime instead of re-calling the
 * model every time.
 */
import { readStored, writeStoredLater, storeKey, textId } from './r2Store';

// Read env at call time: on Cloudflare Workers process.env isn't populated when the module loads.
const geminiUrl = (key: string) => `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`;
const MISTRAL_URL = 'https://api.mistral.ai/v1/chat/completions';

// Every known_issues title currently in D1, translated once by hand (reviewed automotive
// Hebrew). These are served directly - no AI call - so fault lists never fall back to
// English. Only a title added after this list falls through to the AI translators below.
// When new known_issues titles are scraped, add their translations here.
const STATIC_TITLES_HE: Record<string, string> = {
  // Most-searched models (scripts/data-changes/2026-12-19-add-most-searched-model-known-issues.sql)
  "1.6 Petrol (1ZR-FE): Water Pump Leaks (2013-2019)": "מנוע בנזין 1.6 (1ZR-FE): דליפה ממשאבת המים (2013-2019)",
  "1.6 Petrol: Timing Chain May Need Replacing From About 100,000 km, A Long Job (2013-2019)": "מנוע בנזין 1.6: ייתכן שיהיה צורך להחליף את שרשרת התזמון כבר מ-100,000 ק\"מ, עבודה ארוכה (2013-2019)",
  "1.33 Petrol (1NR-FE): EGR Valve Clogs And The Engine Starts Burning Oil (2013-2019)": "מנוע בנזין 1.33 (1NR-FE): שסתום ה-EGR נסתם והמנוע מתחיל לשרוף שמן (2013-2019)",
  "1.33 Petrol: Water Pump And Ignition Coils Wear Out Early (2013-2019)": "מנוע בנזין 1.33: משאבת המים וסלילי ההצתה נשחקים מוקדם (2013-2019)",
  "1.8 Petrol (2ZR-FAE): Oil Consumption From Stuck Piston Rings, Weak Timing Chain (2013-2019)": "מנוע בנזין 1.8 (2ZR-FAE): צריכת שמן בגלל טבעות בוכנה תקועות, ושרשרת תזמון חלשה (2013-2019)",
  "CVT: Wear Limit Around 150,000 km, Often Not Worth Repairing After That; City Driving Shortens It (2013-2019)": "תיבת CVT: גבול שחיקה סביב 150,000 ק\"מ, ולעתים קרובות לא משתלם לתקן אחר כך; נסיעה עירונית מקצרת (2013-2019)",
  "Front Struts, Anti-Roll Bar Bushings And Strut Mounts Wear Quickly On Bad Roads (2013-2019)": "בולמים קדמיים, תותבי מייצב ומיסבי בולמים נשחקים מהר בכבישים גרועים (2013-2019)",
  "Rear Brakes Squeal At Low Speed And Pads Stick; Calipers Need Cleaning At Each Service (2013-2019)": "הבלמים האחוריים חורקים במהירות נמוכה והרפידות נתקעות; צריך לנקות את הקליפרים בכל טיפול (2013-2019)",
  "Body Has Weak Corrosion Resistance; Cheap Upholstery Wears (2013-2019)": "עמידות חלשה של המרכב בפני חלודה; ריפוד זול שנשחק (2013-2019)",
  "12V Battery Is The Most Common Fault: 5% Of Owners In A UK Survey (2019 Onwards)": "מצבר 12V הוא התקלה הנפוצה ביותר: 5% מהבעלים בסקר בבריטניה (2019 ואילך)",
  "Bodywork (3%), Non-Engine Electrics (3%) And Interior Trim (2%) Faults In A UK Owner Survey (2019 Onwards)": "תקלות במרכב (3%), בחשמל שאינו מנוע (3%) ובחיפויי הפנים (2%) בסקר בעלים בבריטניה (2019 ואילך)",
  "High-Pressure Fuel Pump May Wear Or Be Damaged, Dealer Inspects Or Replaces It (Recall In The UK, Built Up To Oct 2019)": "משאבת הדלק בלחץ גבוה עלולה להישחק או להינזק, המוסך בודק או מחליף אותה (ריקול בבריטניה, יוצרו עד 10/2019)",
  "Brake Pedal Bracket Bolt May Not Be Tightened Correctly (Recall In The UK, 2019 Onwards)": "בורג תושבת דוושת הבלם אולי לא הודק כראוי (ריקול בבריטניה, 2019 ואילך)",
  "eCall Emergency Call System May Not Activate (Recall In The UK, Built Oct 2018-Apr 2019)": "מערכת החיוג האוטומטי לחירום (eCall) עלולה לא לפעול (ריקול בבריטניה, יוצרו 10/2018-4/2019)",
  "Panoramic Roof Wind Deflector May Not Be Secured (Recall In The UK, Built Jan-Feb 2019)": "מסיט הרוח של גג הפנורמה עלול לא להיות מקובע (ריקול בבריטניה, יוצרו 1-2/2019)",
  "Soft Paint: The Front Of The Body Chips Quickly, And Rust Starts Where Chips Reach Metal (2019 Onwards)": "צבע רך: חזית המרכב מתמלאת בשבבים מהר, וחלודה מתחילה במקומות שהשבב הגיע למתכת (2019 ואילך)",
  "LED Headlights Fog Up Inside (2019 Onwards)": "אדים בתוך פנסי ה-LED הקדמיים (2019 ואילך)",
  "Creaks Around The Front Pillars, Centre Console And Media Screen After 80,000-100,000 km (2019 Onwards)": "חריקות באזור העמודים הקדמיים, הקונסולה המרכזית ומסך המולטימדיה אחרי 80,000-100,000 ק\"מ (2019 ואילך)",
  "1.6 Petrol: Water Pump Often Fails Around 100,000-150,000 km (2019 Onwards)": "מנוע בנזין 1.6: משאבת המים מתקלקלת לעתים קרובות סביב 100,000-150,000 ק\"מ (2019 ואילך)",
  "1.2 Turbo Petrol: Carbon Builds Up On The Intake Valves, From About 80,000 km In City Use (2019)": "מנוע טורבו בנזין 1.2: הצטברות פחם על שסתומי היניקה, מסביב ל-80,000 ק\"מ בנסיעה עירונית (2019)",
  "Hybrid: At High Mileage The Traction Battery, Inverter And Their Cooling Need Checking; Battery Air Intake Clogs With Dust (2019 Onwards)": "היברידי: בקילומטראז' גבוה צריך לבדוק את סוללת ההנעה, הממיר ומערכת הקירור שלהם; פתח האוויר של הסוללה נסתם באבק (2019 ואילך)",
  "Anti-Roll Bar Links May Need Replacing By 40,000-60,000 km On Bad Roads (2019 Onwards)": "מוטות המייצב עשויים לדרוש החלפה כבר ב-40,000-60,000 ק\"מ בכבישים גרועים (2019 ואילך)",
  "Steering Rack Can Develop Play And Noises After About 100,000 km On Rough Roads (2019 Onwards)": "בתיבת ההגה עלולים להופיע חופש ורעשים אחרי כ-100,000 ק\"מ בכבישים משובשים (2019 ואילך)",
  "Brake Caliper Guide Pins Can Seize; Clean Them Every 30,000-40,000 km (2019 Onwards)": "פיני ההחלקה של קליפרי הבלם עלולים להיתקע; יש לנקות אותם כל 30,000-40,000 ק\"מ (2019 ואילך)",
  "Steering Wheel And Gear Selector Coating Wears By About 100,000 km (2019 Onwards)": "הציפוי של גלגל ההגה ושל ידית ההילוכים נשחק עד כ-100,000 ק\"מ (2019 ואילך)",
  "Upper Joint Of The Steering Intermediate Shaft May Crack, Risking Loss Of Steering (Recall In Australia, 2023-2024)": "המפרק העליון בציר ההגה המתווך עלול להיסדק, עם סכנה לאובדן שליטה בהגה (ריקול באוסטרליה, 2023-2024)",
  "Parking Brake May Fail And The Car Can Roll Away When Parked (Recall In Australia, 2022-2023)": "בלם החניה עלול לא להחזיק והרכב עלול להתגלגל כשהוא חונה (ריקול באוסטרליה, 2022-2023)",
  "1.2 Turbo Petrol: Oil Consumption From Low Mileage, EGR Valve Clogs Quickly (2016-2023)": "מנוע טורבו בנזין 1.2: צריכת שמן כבר בקילומטראז' נמוך, ושסתום ה-EGR נסתם מהר (2016-2023)",
  "1.8 Hybrid: High Oil Consumption By 80,000-100,000 km, Piston Rings Need Replacing (2016-2023)": "היברידי 1.8: צריכת שמן גבוהה עד 80,000-100,000 ק\"מ, וצריך להחליף טבעות בוכנה (2016-2023)",
  "1.8 Hybrid: Exhaust Heat Exchanger Often Leaks, Water Pump Life Varies (2016-2023)": "היברידי 1.8: מחליף החום של הפליטה דולף לעתים קרובות, ואורך החיים של משאבת המים משתנה (2016-2023)",
  "CVT (1.2 Turbo): After 100,000 km The Cone Bearings Fail First; Repair Is Very Expensive (2016-2023)": "תיבת CVT (טורבו 1.2): אחרי 100,000 ק\"מ מסבי הקונוסים מתקלקלים ראשונים; התיקון יקר מאוד (2016-2023)",
  "Rain Sensor, Washer Pump Or Rear Camera Failures; Driver Assists Glitch, Usually Fixed By A Software Update (2016-2023)": "תקלות בחיישן הגשם, משאבת המתזים או מצלמת הרוורס; מערכות העזר לנהג משתבשות, בדרך כלל מתוקן בעדכון תוכנה (2016-2023)",
  "12V Battery: 8% Of Owners Had A Failure In A UK Survey, The Most Common Fault (2016-2023)": "מצבר 12V: ל-8% מהבעלים הייתה תקלה בסקר בבריטניה, התקלה הנפוצה ביותר (2016-2023)",
  "12V Battery: 15% Of Owners Had A Failure In A UK Survey; 24% Reported Some Fault (2021 Onwards)": "מצבר 12V: ל-15% מהבעלים הייתה תקלה בסקר בבריטניה; 24% דיווחו על תקלה כלשהי (2021 ואילך)",
  "Bodywork (3%), Non-Engine Electrics And Hybrid Battery Pack (1%) Faults In A UK Owner Survey (2021 Onwards)": "תקלות במרכב (3%), בחשמל שאינו מנוע ובסוללת ההנעה ההיברידית (1%) בסקר בעלים בבריטניה (2021 ואילך)",
  "Hybrid System May Lose Power While Driving (Recall In Australia, 2020-2021)": "המערכת ההיברידית עלולה לאבד כוח בזמן נסיעה (ריקול באוסטרליה, 2020-2021)",
  "Hybrid: 12V Battery Failed On 15% Of Cars In A UK Owner Survey; 20% Had Some Fault (2020 Onwards)": "היברידי: מצבר 12V התקלקל ב-15% מהרכבים בסקר בעלים בבריטניה; ל-20% הייתה תקלה כלשהי (2020 ואילך)",
  "Hybrid Battery Pack (3%), Bodywork (2%) And Brakes (2%) Faults In A UK Owner Survey (2020 Onwards)": "תקלות בסוללת ההנעה ההיברידית (3%), במרכב (2%) ובבלמים (2%) בסקר בעלים בבריטניה (2020 ואילך)",
  "Possible Fault That Could Reduce Braking Ability, 20,781 Cars (Recall In The UK, 2019-2020)": "תקלה אפשרית שעלולה להפחית את יכולת הבלימה, 20,781 רכבים (ריקול בבריטניה, 2019-2020)",
  "Engine Warning Light Comes On Unexpectedly; 1 In 4 Owners Reported A Fault In A UK Survey (2017 Onwards)": "נורת אזהרת מנוע נדלקת בלי סיבה ברורה; אחד מכל ארבעה בעלים דיווח על תקלה בסקר בבריטניה (2017 ואילך)",
  "7-Speed Dual-Clutch Gearbox May Lose Drive (Recall In Australia, 2020-2022)": "תיבת הילוכים כפולת מצמדים עלולה לאבד הנעה (ריקול באוסטרליה, 2020-2022)",
  "Defective Piston Rings Can Cause Early Engine Wear And Possibly A Fire (Recall In Australia)": "טבעות בוכנה פגומות עלולות לגרום לשחיקה מוקדמת של המנוע ואף לשריפה (ריקול באוסטרליה)",
  "Instrument Cluster May Not Show The Vehicle Speed, Software Fix (Recall In Australia, 2025)": "לוח המחוונים עלול לא להציג את מהירות הנסיעה, תיקון בעדכון תוכנה (ריקול באוסטרליה, 2025)",
  "17% Of Owners Had A Fault In A UK Survey, Mostly Bodywork, Gearbox/Clutch And Interior Trim (2015-2020)": "ל-17% מהבעלים הייתה תקלה בסקר בבריטניה, בעיקר במרכב, בתיבה/מצמד ובחיפויי הפנים (2015-2020)",
  "Suspension Faults Most Common By Far; 47% Of Owners Had A Fault In A UK Survey (2013-2016)": "תקלות מתלים הן הנפוצות ביותר בפער; ל-47% מהבעלים הייתה תקלה בסקר בבריטניה (2013-2016)",
  "Engine Electrics The Most Common Fault; 28% Had A Fault In A UK Owner Survey (2014-2019)": "חשמל המנוע הוא התקלה הנפוצה ביותר; ל-28% הייתה תקלה בסקר בעלים בבריטניה (2014-2019)",
  "Engine Problems The Main Fault; 29% Had A Fault In A UK Owner Survey (2013-2019)": "בעיות מנוע הן התקלה העיקרית; ל-29% הייתה תקלה בסקר בעלים בבריטניה (2013-2019)",
  "Air-Con And Brakes The Most Common Faults; 22% Had A Fault In A UK Owner Survey (2013-2019)": "מיזוג האוויר והבלמים הם התקלות הנפוצות ביותר; ל-22% הייתה תקלה בסקר בעלים בבריטניה (2013-2019)",
  "31% Had A Fault In A UK Owner Survey, Across Air-Con, Battery, Bodywork, Brakes, Engine And Gearbox (2013-2017)": "ל-31% הייתה תקלה בסקר בעלים בבריטניה, במיזוג, במצבר, במרכב, בבלמים, במנוע ובתיבה (2013-2017)",
  "22% Had A Fault In A UK Owner Survey; 26% Of Faults Left The Car Undriveable (2013-2014)": "ל-22% הייתה תקלה בסקר בעלים בבריטניה; 26% מהתקלות השביתו את הרכב (2013-2014)",
  "Petrol: 27% Had A Fault In A UK Owner Survey, Across All 14 Fault Areas (2013-2017)": "בנזין: ל-27% הייתה תקלה בסקר בעלים בבריטניה, בכל 14 תחומי התקלות (2013-2017)",
  "Diesel: Air-Con And Suspension The Most Common Faults; About A Third Had A Fault (2013-2017)": "דיזל: מיזוג האוויר והמתלים הם התקלות הנפוצות ביותר; לכשליש הייתה תקלה (2013-2017)",
  "1.3 Petrol: Oil Burning Rises By 150,000 km (Valve Stem Seals), Timing Chain Stretches At 180,000-200,000 km (2013-2018)": "מנוע בנזין 1.3: שריפת השמן עולה עד 150,000 ק\"מ (אטמי גבעולי שסתומים), ושרשרת התזמון נמתחת ב-180,000-200,000 ק\"מ (2013-2018)",
  "5-Speed Manual Can Be Worn Out By 100,000 km On Cars Used Off-Road; Bearings Go By About 150,000 km (2013-2018)": "תיבה ידנית 5 הילוכים עלולה להישחק עד 100,000 ק\"מ ברכבים שנסעו בשטח; המסבים מתבלים בסביבות 150,000 ק\"מ (2013-2018)",
  "Transfer Case, Axles And Driveshafts Need Repair Sooner Or Later; Suspension Rubber Bushings Wear First (2013-2018)": "תיבת ההעברה, הסרנים וגלי ההנעה דורשים תיקון במוקדם או במאוחר; תותבי הגומי של המתלים נשחקים ראשונים (2013-2018)",
  "Weak Paint: Chips On Bonnet And Roof, Rust On Door Bottoms, Tailgate Hinges, Wheel Arches And Body Mounts (2013-2018)": "צבע חלש: שבבים במכסה המנוע ובגג, חלודה בתחתית הדלתות, בצירי הדלת האחורית, בקשתות הגלגלים ובתושבות המרכב (2013-2018)",
  "Front Wheel Play After 100,000 km, Often From Worn Kingpin Bearings; Steering Box Can Leak And Knock (2013-2018)": "חופש בגלגלים הקדמיים אחרי 100,000 ק\"מ, לעתים קרובות ממסבי ציר היגוי שחוקים; תיבת ההגה עלולה לדלוף ולדפוק (2013-2018)",
  "Hum And Vibration At Speed After 120,000 km From Worn Rear-Axle Or Transfer-Case Bearings; Transfer Case Oil Leaks (2013-2018)": "זמזום ורעידות במהירות אחרי 120,000 ק\"מ ממסבים שחוקים בסרן האחורי או בתיבת ההעברה; דליפות שמן מתיבת ההעברה (2013-2018)",
  "Rear Suspension Knocks Over Bumps From 80,000 km (Worn Shock Absorbers And Hub Bearings) (2013-2018)": "דפיקות במתלה האחורי במהמורות כבר מ-80,000 ק\"מ (בולמים ומסבי גלגל שחוקים) (2013-2018)",
  "\"Death Wobble\": Vibration At Speed That Grows Into A Violent Steering Shake, Often After Lift Kits Or Worn Parts (2013-2018)": "\"רעד מוות\": רעידה במהירות שהופכת לטלטול חזק בהגה, לעתים קרובות אחרי הגבהה או מחלקים שחוקים (2013-2018)",
  "Substandard Fuel Pump Parts Can Starve The Engine Of Fuel, 510 Cars Built May-Nov 2018 (Recall In The UK)": "חלקים לא תקניים במשאבת הדלק עלולים למנוע אספקת דלק למנוע, 510 רכבים שיוצרו 5-11/2018 (ריקול בבריטניה)",
  "Substandard Wiring Loom Could Stop The Airbags Deploying In A Crash, Cars Built May 2018-Dec 2020 (Recall In The UK)": "רתמת חיווט לא תקנית עלולה למנוע את פתיחת כריות האוויר בתאונה, רכבים שיוצרו 5/2018-12/2020 (ריקול בבריטניה)",
  "12V Battery Can Go Flat If The Car Is Left For As Little As A Week (2021 Onwards)": "מצבר 12V עלול להתרוקן אם הרכב עומד אפילו שבוע (2021 ואילך)",
  "Faulty eCall Emergency Call Software, Over 27,000 Cars Built To July 2023, Fixed Over The Air (Recall In The UK)": "תוכנה תקולה במערכת החיוג האוטומטי לחירום (eCall), יותר מ-27,000 רכבים שיוצרו עד 7/2023, תוקן בעדכון מרחוק (ריקול בבריטניה)",
  "Wheel Nuts May Not Be Tightened Enough, A Few Cars Built June 2023 (Recall In The UK)": "ייתכן שאומי הגלגלים לא הודקו מספיק, מספר רכבים שיוצרו ב-6/2023 (ריקול בבריטניה)",
  "Faulty eCall Emergency Call Software, Fixed Over The Air (Recall In The UK, Built To July 2023)": "תוכנה תקולה במערכת החיוג האוטומטי לחירום (eCall), תוקן בעדכון מרחוק (ריקול בבריטניה, יוצרו עד 7/2023)",
  "1.2 Turbo: Turbocharger Can Fail Long Before The Engine, Especially With Poor Oil Service Or Cold Starts (2021 Onwards)": "טורבו 1.2: מגדש הטורבו עלול להתקלקל הרבה לפני המנוע, בעיקר עם טיפולי שמן לקויים או התנעות קרות (2021 ואילך)",
  // Popular models (scripts/data-changes/2026-12-19-add-popular-model-known-issues.sql)
  "2.0/2.4 Petrol: Piston Slap And Cylinder Bore Scoring, Ticking Noise Or Oil Use (2016-2021)": "מנועי בנזין 2.0/2.4: שחיקת בוכנות ושריטות בצילינדרים, רעש תקתוק או צריכת שמן (2016-2021)",
  "Diesel Versions: 56% Had A Fault In A UK Owner Survey, Mostly Engine And Gearbox (Petrol: 20%) (2018-2022)": "גרסאות דיזל: ל-56% הייתה תקלה בסקר בעלים בבריטניה, בעיקר במנוע ובתיבה (בנזין: 20%) (2018-2022)",
  "Front Brake Pads And Discs Wear Fast, Sometimes By 10,000 km (Early Builds, Fixed Autumn 2016)": "רפידות ודיסקים קדמיים נשחקים מהר, לפעמים כבר אחרי 10,000 ק\"מ (ייצור מוקדם, תוקן בסתיו 2016)",
  "Knock In The Steering From A Worn Power-Steering Motor Damper (Early Builds, Revised Spring 2016)": "דפיקות בהגה בגלל שחיקה בבולם של מנוע ההגה החשמלי (ייצור מוקדם, שופר באביב 2016)",
  "Soft Paint Chips And Scratches Quickly, Chrome Trim Peels (2016-2021)": "צבע רך שמקבל שבבים ושריטות מהר, וקישוטי הכרום מתקלפים (2016-2021)",
  "Headlights Fog Up Inside": "אדים בתוך הפנסים הקדמיים",
  "4x4: Rear-Axle Coupling Wears Out, Especially On Cars Driven Off-Road (2016-2021)": "הנעה כפולה: מצמד ההנעה האחורית נשחק, בעיקר ברכבים שנסעו בשטח (2016-2021)",
  "2.0 Petrol: Pistons And Cylinder Walls Scored, Sometimes Before 100,000 km (2010-2015)": "מנוע בנזין 2.0: שריטות בבוכנות ובדפנות הצילינדרים, לפעמים לפני 100,000 ק\"מ (2010-2015)",
  "6-Speed Automatic Starts Shifting With Jerks Or Delays, Sometimes Before 100,000 km (2010-2015)": "תיבת 6 הילוכים אוטומטית מתחילה להעביר בטלטולים או בעיכוב, לפעמים לפני 100,000 ק\"מ (2010-2015)",
  "4x4: Rear Coupling Fails And The Car Drives Only The Front Wheels, By 150,000 km (2010-2015)": "הנעה כפולה: מצמד ההנעה האחורית מתקלקל והרכב נשאר עם הנעה קדמית בלבד, עד 150,000 ק\"מ (2010-2015)",
  "Steering Shaft Or Rack Knocks From 30,000-50,000 km (2010-2015, Improved After The 2015 Facelift)": "דפיקות בציר ההגה או בתיבת ההגה כבר מ-30,000-50,000 ק\"מ (2010-2015, שופר אחרי מתיחת הפנים ב-2015)",
  "Rear Springs Sag After 25,000-30,000 km And Can Break Under Full Load (2010-2015)": "הקפיצים האחוריים שוקעים אחרי 25,000-30,000 ק\"מ ועלולים להישבר בעומס מלא (2010-2015)",
  "Anti-Roll Bar Bushings And Links Last Only 30,000-40,000 km (2010-2015)": "תותבים ומוטות מייצב נשחקים כבר אחרי 30,000-40,000 ק\"מ (2010-2015)",
  "Rear Camera And Parking Sensors Fail After Moisture Gets In (2010-2015)": "מצלמה אחורית וחיישני חניה מפסיקים לעבוד אחרי שחודרת אליהם לחות (2010-2015)",
  "Gearbox Hesitates Or Jerks When Pulling Away, Mostly The 1.6 Turbo Dual-Clutch (2016-2018)": "התיבה מהססת או מטלטלת בזינוק, בעיקר בגרסת 1.6 טורבו עם תיבה רובוטית כפולת מצמד (2016-2018)",
  "Rear Door Latches Stop Opening From Inside And Outside (2016-2017)": "מנעולי הדלתות האחוריות מפסיקים להיפתח, מבפנים ומבחוץ (2016-2017)",
  "Dual-Clutch Gearbox Shudders And Is Slow To Engage A Gear (2021 On; Hyundai Issued A Software Update)": "תיבה רובוטית כפולת מצמד רועדת ואיטית בשילוב הילוך (מ-2021; יונדאי הוציאה עדכון תוכנה)",
  "Manual Gearbox Shifts Hard And Can Jump Out Of Third (Redesigned Late 2014)": "תיבה ידנית משלבת בקושי ועלולה לקפוץ מהילוך שלישי (תוכננה מחדש בסוף 2014)",
  "Some Early Cars Needed A Replacement Automatic Gearbox (2014)": "חלק מהרכבים המוקדמים נזקקו להחלפת תיבה אוטומטית (2014)",
  "2.2 Diesel: Turbo Failures, And Diesel Diluting The Engine Oil During Filter Regeneration (2014-2016)": "דיזל 2.2: תקלות טורבו, ודלק שמדלל את שמן המנוע בזמן ניקוי מסנן החלקיקים (2014-2016)",
  "Paint Fades Or Peels On Some Colours, Especially Black And Metallics (2014-2019)": "הצבע דוהה או מתקלף בחלק מהגוונים, בעיקר שחור ומטאלי (2014-2019)",
  "2.0/2.5 Petrol: Oil Leaks After 100,000-120,000 km (Valve Cover, Front Cover, Oil-Pressure Sensor) (2017 On)": "מנועי בנזין 2.0/2.5: דליפות שמן אחרי 100,000-120,000 ק\"מ (מכסה שסתומים, מכסה קדמי, חיישן לחץ שמן) (מ-2017)",
  "2.5 Petrol: Cracked Cylinder Head On Some Early Second-Generation Cars, Some Recalled": "בנזין 2.5: ראש מנוע סדוק בחלק מהרכבים המוקדמים של הדור השני, וחלקם נקראו לתיקון",
  "Automatic Jerks On The 2-3 Shift When Cold; Mazda Bulletin, Software Fix (2017 On)": "התיבה האוטומטית מטלטלת במעבר מהילוך 2 ל-3 כשהיא קרה; עלון שירות של מאזדה ותיקון בתוכנה (מ-2017)",
  "Front Lower-Arm Rear Bushings And Wheel Bearings Need Replacing By 80,000-100,000 km (2017 On)": "תותבים אחוריים של זרועות התחתונות הקדמיות ומיסבי גלגלים דורשים החלפה עד 80,000-100,000 ק\"מ (מ-2017)",
  "2.2 Diesel: Sump Fills With Diesel, Risking Engine Damage (Early Cars, 2012-2016)": "דיזל 2.2: אגן השמן מתמלא בסולר, עם סכנה לנזק למנוע (רכבים מוקדמים, 2012-2016)",
  "Mazda Connect Screen Intermittently Will Not Pair With Phones (2023)": "מערכת המולטימדיה Mazda Connect לא מתחברת לטלפון לסירוגין (2023)",
  "CVT Automatic: Jerks, Droning And Delayed Acceleration (2014-2021)": "תיבה רציפה (CVT): טלטולים, זמזום ועיכוב בהאצה (2014-2021)",
  "1.2 Turbo: Oil Consumption, Carbon On The Intake Valves, Timing Chain Stretch By 60,000-80,000 km (2014-2021)": "מנוע 1.2 טורבו: צריכת שמן, פחמן על שסתומי היניקה ומתיחת שרשרת תזמון עד 60,000-80,000 ק\"מ (2014-2021)",
  "Water Drops Form On The Interior Light In Cold Weather (Condensation Under The Roof Lining) (2014-2021)": "טיפות מים על מנורת התקרה במזג אוויר קר (עיבוי מתחת לריפוד הגג) (2014-2021)",
  "Squeaking Anti-Roll Bar Bushings And Links (2014-2021)": "חריקות מתותבי המייצב וממוטות המייצב (2014-2021)",
  "Steering Knock From A Worn Steering-Rack Support Bushing (2014-2021)": "דפיקות בהגה בגלל שחיקה בתותב התמיכה של תיבת ההגה (2014-2021)",
  "Brake Hoses Age And Can Burst If Neglected (2014-2021)": "צינורות הבלמים מתבלים ועלולים להתפוצץ אם לא מטפלים בהם (2014-2021)",
  "Gearbox/Clutch: The Only Fault Area In A UK Owner Survey (6% Of Cars Up To 5 Years Old) (2017 On)": "תיבה ומצמד: תחום התקלות היחיד בסקר בעלים בבריטניה (ל-6% מהרכבים עד גיל 5) (מ-2017)",
  "Minor Air-Conditioning Faults (Rare) (2017 On)": "תקלות קלות במזגן (נדירות) (מ-2017)",
  "Door Rattles On Early Cars (2017 On)": "רעשי טרטור מהדלתות ברכבים המוקדמים (מ-2017)",
  "Windshield Cracks With Nothing Hitting It (Mostly 2017-2021)": "השמשה הקדמית נסדקת בלי שום פגיעה (בעיקר 2017-2021)",
  "2.0/2.5 Petrol: High Oil Consumption, Some Cars Needed A New Engine (2013-2014)": "מנועי בנזין 2.0/2.5: צריכת שמן גבוהה, וחלק מהרכבים קיבלו מנוע חדש (2013-2014)",
  "Badly Set Camshaft-Position Sensors Cause A Check-Engine Light And Rough Idle (2013-2018)": "חיישני מיקום גל זיזים שלא כוונו במדויק גורמים לנורת מנוע ולסרק לא יציב (2013-2018)",
  "CVT Automatic Leaks Fluid (2013-2018)": "דליפת שמן מהתיבה הרציפה (CVT) (2013-2018)",
  "CVT Slow To Engage, Surging Or Stumbling At Low Speed (2013-2025)": "התיבה הרציפה (CVT) איטית בשילוב, עם משיכות או גמגום במהירות נמוכה (2013-2025)",
  "e-Boxer Hybrid: Battery Life Can Be A Concern (2019 On)": "היברידי e-Boxer: אורך החיים של הסוללה עלול להוות בעיה (מ-2019)",
  "Air Conditioning Stops Cooling: Refrigerant Leaks From The Condenser, Evaporator Or Compressor (2017-2020)": "המזגן מפסיק לקרר: דליפת גז מהמעבה, מהמאייד או מהמדחס (2017-2020)",
  "Steering Sticks Or Feels Notchy At Highway Speed (2017-2019)": "ההגה נתקע או מרגיש \"מדרגות\" במהירות גבוהה (2017-2019)",
  "Steering Sticks Or Feels Heavy At Speed (2022-2023)": "ההגה נתקע או כבד במהירות (2022-2023)",
  "1.5 Turbo CVT: Judder Pulling Away, Whine And Slipping, Usually Fixed With A Fluid Change (2017-2021)": "1.5 טורבו עם תיבה רציפה: רעידות בזינוק, יבבה והחלקה, בדרך כלל נפתר בהחלפת שמן תיבה (2017-2021)",
  "Headlights Or High Beams Stop Working (2019-2020)": "הפנסים הקדמיים או האורות הגבוהים מפסיקים לעבוד (2019-2020)",
  "Rainwater Leaks In Through The Roof Rack Into The Pillars And Cabin (2019-2020)": "מי גשם חודרים דרך גגון המטען לתוך העמודים ולתא הנוסעים (2019-2020)",
  "CVT Automatic Can Fail; Replacement Can Cost More Than The Car Is Worth (2013-2021)": "התיבה הרציפה (CVT) עלולה להתקלקל, והחלפה עלולה לעלות יותר משווי הרכב (2013-2021)",
  "2.4 Petrol: Oil Leak From The Rocker Cover On One Batch (2014-2016)": "בנזין 2.4: דליפת שמן ממכסה השסתומים בסדרת ייצור אחת (2014-2016)",
  "PHEV: Petrol Engine Stops For No Reason, Sometimes Traced To The ECU (2014-2021)": "פלאג-אין: מנוע הבנזין נכבה בלי סיבה, לפעמים בגלל מחשב המנוע (2014-2021)",
  "PHEV: Battery-Degradation Warnings, Battery Wear On High-Mileage Cars (2014-2021)": "פלאג-אין: התראות על בלאי סוללה, ושחיקת סוללה ברכבים עם קילומטראז' גבוה (2014-2021)",
  "2.2 Diesel: Temperature Sensor Gives A False Overheating Warning On Start-Up (2013-2021)": "דיזל 2.2: חיישן הטמפרטורה מתריע בטעות על התחממות בהתנעה (2013-2021)",
  "DSG Gearbox: \"Reverse Gear Not Available\" Error Or Loss Of Drive (Mechatronic Unit) (2013-2020)": "תיבת DSG: הודעת \"הילוך אחורי לא זמין\" או אובדן הנעה (יחידת המכטרוניקה) (2013-2020)",
  "TSI Petrol: Coolant Pump/Thermostat Housing Leaks Or The Thermostat Sticks, From 60,000-90,000 km (2017 On)": "מנועי TSI: דליפה מבית משאבת המים/התרמוסטט או תרמוסטט תקוע, כבר מ-60,000-90,000 ק\"מ (מ-2017)",
  "DSG Gearbox: Pressure Sensors In The Mechatronic Unit Fail, Gearbox Goes Into Limp Mode (2017 On)": "תיבת DSG: חיישני לחץ ביחידת המכטרוניקה מתקלקלים והתיבה נכנסת למצב חירום (מ-2017)",
  "4x4: Rear Angle-Gear Seal Leaks, Leading To Bearing And Gear Wear (2017 On)": "הנעה כפולה: אטם התמסורת האחורית דולף, וזה מוביל לשחיקת מיסבים וגלגלי שיניים (מ-2017)",
  "Steering Knock Over Bumps From A Worn Steering-Shaft Bearing, Usually After 50,000-70,000 km (2017 On)": "דפיקות בהגה במהמורות בגלל מיסב שחוק בציר ההגה, בדרך כלל אחרי 50,000-70,000 ק\"מ (מ-2017)",
  "1.4 TSI: Oil Consumption With Age (Turbo, Rings, Valve-Stem Seals) (2018 On)": "1.4 TSI: צריכת שמן עם הגיל (טורבו, טבעות, אטמי שסתומים) (מ-2018)",
  "1.4 TSI: Coolant Pump Leaks From The Plastic Pump/Thermostat Housing (2018 On)": "1.4 TSI: משאבת המים דולפת מבית הפלסטיק של המשאבה/התרמוסטט (מ-2018)",
  "1.4 TSI: Turbo Wastegate Rod Sticks, Metallic Rattle And Loss Of Power (2018 On)": "1.4 TSI: מוט שסתום העקיפה של הטורבו נתקע, טרטור מתכתי ואובדן כוח (מ-2018)",
  "4x4 With 7-Speed Wet DSG: Jerky Pull-Away, Delayed Shifts, Lost Gears, Limp Mode (2018 On)": "4X4 עם DSG רטובה בת 7 הילוכים: זינוק מטלטל, העברות מאוחרות, הילוכים שנעלמים ומצב חירום (מ-2018)",
  "Front Suspension Squeaks From The Rear Bushings Of The Lower Arms (2018 On)": "חריקות מהמתלה הקדמי בגלל התותבים האחוריים של הזרועות התחתונות (מ-2018)",
  "Turbo Petrol: Timing Chain Can Stretch By 100,000-120,000 km (2020 On)": "בנזין טורבו: שרשרת התזמון עלולה להימתח עד 100,000-120,000 ק\"מ (מ-2020)",
  "Turbo With 7-Speed Dry-Clutch Gearbox: Shudder And Jerking When Pulling Away In Traffic, Clutch Overheat Warning (2020 On)": "טורבו עם תיבה רובוטית יבשה בת 7 הילוכים: רעידות וטלטולים בזינוק בפקקים והתראת התחממות מצמד (מ-2020)",
  "CVT Automatic: Whine Under Acceleration, Jerks And Sluggish Response (2020 On)": "תיבה רציפה (CVT): יבבה בהאצה, טלטולים ותגובה איטית (מ-2020)",
  "Front Shock Absorbers Wear Out Early: Knocking And Oil Seepage (2020 On)": "הבולמים הקדמיים נשחקים מוקדם: דפיקות ודליפת שמן (מ-2020)",
  "4x4: Hum Or Failure Of The 4WD System, Rear Wheels Do Not Engage (2020 On)": "הנעה כפולה: זמזום או תקלה במערכת ההנעה הכפולה, הגלגלים האחוריים לא נכנסים לפעולה (מ-2020)",
  "Catalytic Converter Breaks Up; Ceramic Dust Can Score The Cylinders And Raise Oil Use (2017-2023)": "הממיר הקטליטי מתפרק; אבק קרמי עלול לשרוט את הצילינדרים ולהעלות את צריכת השמן (2017-2023)",
  "1.4/1.6 Petrol: Timing Chain Stretches, Rattle On Cold Start (2017-2023)": "בנזין 1.4/1.6: שרשרת התזמון נמתחת, רעש טרטור בהתנעה קרה (2017-2023)",
  "6-Speed Automatic: Valve Body Clogs, Lag And Harsh Shifts (2017-2023)": "תיבה אוטומטית 6 הילוכים: גוף השסתומים נסתם, עיכוב והעברות קשות (2017-2023)",
  "Thin Metal And Soft Paint: Chips And Rust Around The Windscreen Frame And Roof Edge (2017-2023)": "פח דק וצבע רך: שבבים וחלודה סביב מסגרת השמשה ושולי הגג (2017-2023)",
  "Catalytic Converter Breaks Up; Ceramic Dust Can Score The Cylinders And Raise Oil Use (2019-2023)": "הממיר הקטליטי מתפרק; אבק קרמי עלול לשרוט את הצילינדרים ולהעלות את צריכת השמן (2019-2023)",
  "1.4/1.6 Petrol: Oil Consumption Often Rises By 150,000 km (2019-2023)": "בנזין 1.4/1.6: צריכת השמן עולה לעיתים קרובות עד 150,000 ק\"מ (2019-2023)",
  "1.4/1.6 Petrol: Timing Chain Stretches, Rattle On Cold Start (2019-2023)": "בנזין 1.4/1.6: שרשרת התזמון נמתחת, רעש טרטור בהתנעה קרה (2019-2023)",
  "6-Speed Manual: Input-Shaft Seal Leaks Oil Onto The Clutch, Clutch Slips (2019-2023)": "תיבה ידנית 6 הילוכים: אטם הציר הראשי דולף שמן על המצמד, והמצמד מחליק (2019-2023)",
  "Brake Hoses Weaken: Spongy Pedal, Uneven Braking (2019-2023)": "צינורות הבלמים נחלשים: דוושה רכה ובלימה לא אחידה (2019-2023)",
  "Bumpers Sag Over Time, Leaving Gaps And Paint Damage (2019-2023)": "הפגושים שוקעים עם הזמן, עם מרווחים ונזק לצבע (2019-2023)",
  "1.4/1.6 Petrol: Catalytic Converter Breaks Up, Scoring The Cylinders, Then Rising Oil Use (2014-2018)": "בנזין 1.4/1.6: הממיר הקטליטי מתפרק ושורט את הצילינדרים, ואז צריכת השמן עולה (2014-2018)",
  "6-Speed Manual: Clutch Release Bearing, Pedal Judder After 100,000 km (2014-2018)": "תיבה ידנית 6 הילוכים: מיסב השחרור של המצמד, רעידות בדוושה אחרי 100,000 ק\"מ (2014-2018)",
  "6-Speed Automatic: Jerky Shifts, Often A Gearbox Temperature Sensor Or Old Fluid (2014-2018)": "תיבה אוטומטית 6 הילוכים: העברות מטלטלות, לרוב חיישן טמפרטורה בתיבה או שמן ישן (2014-2018)",
  "Front Suspension Knocks: Anti-Roll Bar Links, Shocks, Ball Joints, Before 80,000 km (2014-2018)": "דפיקות במתלה הקדמי: מוטות מייצב, בולמים ומפרקים כדוריים, עוד לפני 80,000 ק\"מ (2014-2018)",
  "2.0/2.4 Petrol: Cylinder Scoring And Oil Use Up To 1 L Per 1,000 km, Cold-Start Knock, Sometimes After 100,000 km (2015-2019)": "בנזין 2.0/2.4: שריטות בצילינדרים וצריכת שמן עד ליטר ל-1,000 ק\"מ, דפיקות בהתנעה קרה, לפעמים אחרי 100,000 ק\"מ (2015-2019)",
  "2.0 Petrol: Timing Chain Stretch, Metallic Rattle On Cold Start After 150,000 km (2015-2019)": "בנזין 2.0: מתיחת שרשרת תזמון, טרטור מתכתי בהתנעה קרה אחרי 150,000 ק\"מ (2015-2019)",
  "Rear Springs Sag At 100,000-150,000 km; Rear Alignment Bolts Seize (2015-2019)": "הקפיצים האחוריים שוקעים ב-100,000-150,000 ק\"מ; ברגי כיוון הגלגלים האחוריים נתפסים (2015-2019)",
  "Knocks And Clicks From The Electric Power-Steering Coupling, Sometimes After 60,000 km (2015-2019)": "דפיקות ונקישות מהמצמד של ההגה החשמלי, לפעמים כבר אחרי 60,000 ק\"מ (2015-2019)",
  "Water Pump Seeps Coolant, Sometimes By 50,000 km (2018-2020 Pre-Facelift)": "משאבת המים מחלחלת נוזל קירור, לפעמים כבר עד 50,000 ק\"מ (2018-2020, לפני מתיחת הפנים)",
  "2.0/2.5 Petrol: Timing Chain Noise Around 120,000 km (2018-2020 Pre-Facelift)": "בנזין 2.0/2.5: רעש משרשרת התזמון סביב 120,000 ק\"מ (2018-2020, לפני מתיחת הפנים)",
  "Growing Hum From The Automatic Gearbox Under Load (Output-Shaft Bearing) (2018 On)": "זמזום שהולך וגובר מהתיבה האוטומטית בעומס (מיסב הציר המשני) (מ-2018)",
  "Steering Shaft Joints Bind: Wheel Turns Jerkily Or Catches (2018 On)": "המפרקים בציר ההגה נתפסים: ההגה מסתובב בקפיצות או נתקע (מ-2018)",
  "Thin Bonnet Vibrates At High Speed; Paint Chips Easily (2018 On)": "מכסה המנוע הדק רוטט במהירות גבוהה; הצבע מקבל שבבים בקלות (מ-2018)",
  "After 100,000 km: Steering-Wheel Buttons, Dashboard Errors, Central Locking, Windows Or Wipers (2013-2021)": "אחרי 100,000 ק\"מ: תקלות בכפתורי ההגה, שגיאות בלוח המחוונים, בנעילה המרכזית, בחלונות או במגבים (2013-2021)",
  "2.0/2.4 Petrol: Crankshaft Seal Often Leaks After 100,000 km (2013-2021)": "בנזין 2.0/2.4: אטם גל הארכובה דולף לעיתים קרובות אחרי 100,000 ק\"מ (2013-2021)",
  "Jatco CVT: Belt Slips Under Load, Noise Or Vibration, From 150,000 km (2013-2021)": "תיבה רציפה Jatco: הרצועה מחליקה בעומס, רעש או רעידות, החל מ-150,000 ק\"מ (2013-2021)",
  "Thin Paint Wears Through At The Door Seals; Corrosion On Sills And Door Edges (2013-2021)": "צבע דק שנשחק במגע עם גומיות הדלתות; חלודה בספים ובשולי הדלתות (2013-2021)",
  "1.6 Petrol: Starts Burning Oil After 100,000 km (2.0: Nearer 200,000 km)": "בנזין 1.6: מתחיל לשרוף שמן אחרי 100,000 ק\"מ (2.0: קרוב יותר ל-200,000 ק\"מ)",
  "CVT Automatic: Belt Rarely Lasts Beyond 150,000 km; Slip, Lost Power, Noise": "תיבה רציפה (CVT): הרצועה מחזיקה לעיתים רחוקות יותר מ-150,000 ק\"מ; החלקה, אובדן כוח ורעש",
  "Accessory Drive Belt And Pulleys Rarely Last Beyond 100,000 km": "רצועת האביזרים והגלגלות מחזיקות לעיתים רחוקות יותר מ-100,000 ק\"מ",
  "Weak Rust Protection: Corrosion On Sills, Tailgate And Wheel Arches": "הגנה חלשה מחלודה: קורוזיה בספים, בדלת תא המטען ובקשתות הגלגלים",
  "1.4/2.0 TSI: Coolant Pump/Thermostat Module Leaks, Often By 60,000-90,000 km (2016 On)": "1.4/2.0 TSI: דליפה ממודול משאבת המים/התרמוסטט, לעיתים קרובות עד 60,000-90,000 ק\"מ (מ-2016)",
  "1.4/2.0 TSI: Turbo Wastegate Rod Corrodes And Sticks, Loss Of Power, Limp Mode (2016 On)": "1.4/2.0 TSI: מוט שסתום העקיפה של הטורבו מחליד ונתקע, אובדן כוח ומצב חירום (מ-2016)",
  "2.0 TSI: Two-Stage Oil Pump Can Malfunction, Low Oil-Pressure Warning (2016 On)": "2.0 TSI: משאבת השמן הדו-שלבית עלולה להתקלקל, התראת לחץ שמן נמוך (מ-2016)",
  "DSG Gearbox: Mechatronic Pressure Sensors Or Control Board Fail, Jerks And Limp Mode (2016 On)": "תיבת DSG: חיישני לחץ או לוח הבקרה במכטרוניקה מתקלקלים, טלטולים ומצב חירום (מ-2016)",
  "Front Lower-Arm Rear Bushings Wear First: Wandering In Corners, Clicks And Squeaks (2016 On)": "התותבים האחוריים של הזרועות התחתונות הקדמיות נשחקים ראשונים: חוסר יציבות בפניות, נקישות וחריקות (מ-2016)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2015-2019 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2019)",
  "Spark Plug Failures: Above-Average Breakdowns In Germany (2017-2022 Builds)": "תקלות במצתים: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2017-2022)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2015-2018, 2020-2022 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2018, 2020-2022)",
  "Spark Plug Failures: Above-Average Breakdowns In Germany (2015-2018 Builds)": "תקלות במצתים: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2018)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2018-2021 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2018-2021)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2015-2016 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2016)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2015-2017 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2017)",
  "Spark Plug Failures: Above-Average Breakdowns In Germany (2015-2017, 2021-2022 Builds)": "תקלות במצתים: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2017, 2021-2022)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2015-2017, 2022 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2017, 2022)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2018, 2021-2022 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2018, 2021-2022)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2020-2021 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2020-2021)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2018-2020, 2022 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2018-2020, 2022)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2016 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2016)",
  "Spark Plug Failures: Above-Average Breakdowns In Germany (2015 Builds)": "תקלות במצתים: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015)",
  "Clutch Failures: Above-Average Breakdowns In Germany (2015 Builds)": "תקלות במצמד: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2017 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2017)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2017-2022 Builds) (Toyota Now Fits A Stronger Battery)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2017-2022) (טויוטה מתקינה כעת מצבר חזק יותר)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2019-2022 Builds) (Toyota Now Fits A Stronger Battery)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2019-2022) (טויוטה מתקינה כעת מצבר חזק יותר)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2015-2022 Builds) (Toyota Now Fits A Stronger Battery)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2022) (טויוטה מתקינה כעת מצבר חזק יותר)",
  "General Electrical Faults: Above-Average Breakdowns In Germany (2019 Builds)": "תקלות חשמל כלליות: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2019)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2022 Builds) (Toyota Now Fits A Stronger Battery)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2022) (טויוטה מתקינה כעת מצבר חזק יותר)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2019-2021 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2019-2021)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2020-2022 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2020-2022)",
  "Oil Pressure Faults: Above-Average Breakdowns In Germany (2015-2016 Builds)": "תקלות בלחץ השמן: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2016)",
  "Key Transponder/Immobiliser Faults (Car Will Not Start): Above-Average Breakdowns In Germany (2016 Builds)": "תקלות בשבב המפתח/אימובילייזר (הרכב לא מתניע): יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2016)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2015-2018, 2020 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2018, 2020)",
  "Key Transponder/Immobiliser Faults (Car Will Not Start): Above-Average Breakdowns In Germany (2015 Builds)": "תקלות בשבב המפתח/אימובילייזר (הרכב לא מתניע): יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015)",
  "Spark Plug Failures: Above-Average Breakdowns In Germany (2015-2020 Builds)": "תקלות במצתים: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2020)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2015, 2017-2019 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015, 2017-2019)",
  "Spark Plug Failures: Above-Average Breakdowns In Germany (2015-2016 Builds)": "תקלות במצתים: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2016)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2015-2022 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2022)",
  "Thermostat Failures: Above-Average Breakdowns In Germany (2019 Builds)": "תקלות בתרמוסטט: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2019)",
  "Brake Pad Problems: Above-Average Breakdowns In Germany (2015-2016 Builds)": "בעיות ברפידות הבלמים: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2016)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2018 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2018)",
  "Ignition Lock Failures: Above-Average Breakdowns In Germany (2016-2017 Builds)": "תקלות במתג ההתנעה: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2016-2017)",
  "Oil Pressure Faults: Above-Average Breakdowns In Germany (2017 Builds)": "תקלות בלחץ השמן: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2017)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2015 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015)",
  "Spark Plug Failures: Above-Average Breakdowns In Germany (2016 Builds)": "תקלות במצתים: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2016)",
  "Ignition Coil Failures: Above-Average Breakdowns In Germany (2016 Builds)": "תקלות בסליל ההצתה: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2016)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2015-2018 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2018)",
  "Fuel Pump Failures: Above-Average Breakdowns In Germany (2017 Builds)": "תקלות במשאבת הדלק: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2017)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2016-2018 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2016-2018)",
  "12V Battery Goes Flat Or Fails: Above-Average Breakdowns In Germany (2015-2017, 2020-2022 Builds)": "מצבר 12V מתרוקן או מתקלקל: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2017, 2020-2022)",
  "Starter Motor Failures: Above-Average Breakdowns In Germany (2015-2016 Builds)": "תקלות במתנע: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2015-2016)",
  "Timing Belt Failures: Above-Average Breakdowns In Germany (2016 Builds)": "תקלות ברצועת התזמון: יותר קריאות שירות דרך מהממוצע בגרמניה (ייצור 2016)",
  // Chinese-brand models (scripts/data-changes/2026-12-16-add-chinese-car-known-issues.sql)
  "Rear Axle Weld May Crack Or Tear (Recall In Australia And China, 2023 Builds)": "ריתוך בסרן האחורי עלול להיסדק או להיקרע (ריקול באוסטרליה ובסין, ייצור 2023)",
  "Brake Pipe Bolt May Be Loose, Brake Fluid Can Leak (Recall In Australia, 2022-2023)": "בורג צינור הבלמים עלול להיות רופף ונוזל הבלמים עלול לדלוף (ריקול באוסטרליה, 2022-2023)",
  "Brake Pipe May Chafe Against The Engine (Recall In Australia, 2023-2026)": "צינור בלמים עלול להשתפשף במנוע ולהיפגע (ריקול באוסטרליה, 2023-2026)",
  "AEB Warning Alarm May Not Sound (Recall, 2024 Builds)": "התרעת הקול של הבלימה האוטונומית (AEB) עלולה לא להישמע (ריקול, ייצור 2024)",
  "ECU Wiring Harness May Chafe And Stall The Engine (Recall In China, 1.6T, 2025 Builds)": "צמת החיווט של מחשב המנוע עלולה להישחק ולגרום לדום מנוע בנסיעה (ריקול בסין, מנוע 1.6 טורבו, ייצור 2025)",
  "Non-Engine Electrical Faults (17% Of Cars In What Car? Survey)": "תקלות חשמל שאינן במנוע (17% מהרכבים בסקר What Car?‎)",
  "Infotainment And Sat-Nav Faults (13% Of Cars In What Car? Survey)": "תקלות במערכת המולטימדיה והניווט (13% מהרכבים בסקר What Car?‎)",
  "Bodywork Faults (13% Of Cars In What Car? Survey)": "תקלות במרכב (13% מהרכבים בסקר What Car?‎)",
  "Long Repair Waits: 65% Of Faulty Cars Off The Road Over A Week": "המתנה ארוכה לתיקון: 65% מהרכבים התקולים עמדו במוסך יותר משבוע",
  "Hybrid+: Power Drops Sharply When The Hybrid Battery Runs Low": "בגרסה ההיברידית: ההספק יורד בחדות כשסוללת ההיברידית מתרוקנת",
  "Steering Control Unit May Crack And Catch Fire (Recall In China, Nov 2022-Dec 2023 Builds)": "יחידת הבקרה של ההגה החשמלי עלולה להיסדק ולהתלקח (ריקול בסין, ייצור 11/2022-12/2023)",
  "A/C Fan Resistor Connector May Overheat, Fire Risk (Recall In Australia)": "מחבר הנגד של מאוורר המיזוג עלול להתחמם ולגרום לשריפה (ריקול באוסטרליה)",
  "Sudden Heavy Steering From Under-Lubricated Power Steering (Recall In Australia, 2022-2025)": "ההגה עלול להתכבד פתאום בנסיעה בגלל שימון חסר בהגה החשמלי (ריקול באוסטרליה, 2022-2025)",
  "Airbags May Deploy Unexpectedly While Driving (Recall In Australia, 2024-2026)": "כריות האוויר עלולות להיפתח בנסיעה ללא סיבה (ריקול באוסטרליה, 2024-2026)",
  // EV known issues (scripts/data-changes/2026-12-15-add-ev-known-issues.sql)
  "Phantom Braking On Cruise Control/Autopilot": "בלימת פאנטום (בלימה פתאומית ללא סיבה) בשיוט אדפטיבי/Autopilot",
  "Front Suspension Control Arm Wear/Failure": "בלאי או כשל בזרועות המתלה הקדמי",
  "Steering Assist Reduced/Lost While Driving": "סיוע ההגה נחלש או נעלם בזמן נסיעה",
  "ICCU Failure: 12V Battery Drains, Car Won't Start Or Charge": "תקלה ביחידת הטעינה ICCU: מצבר 12V מתרוקן, הרכב לא מתניע ולא נטען",
  "Sudden Loss Of Power While Driving (Reduced-Power Mode)": "איבוד כוח פתאומי בנסיעה (מצב הספק מוגבל)",
  "Flat Or Failed 12V Battery (18.8% Of Cars Aged 0-4)": "מצבר 12V ריק או תקול (18.8% מהרכבים בגיל 0-4)",
  "Kona Electric: Flat Or Failed 12V Battery (16.7% Of Cars Aged 0-4)": "קונה חשמלית: מצבר 12V ריק או תקול (16.7% מהרכבים בגיל 0-4)",
  "Lane Keep Assist Steers The Car Unexpectedly": "מערכת שמירת הנתיב מסיטה את ההגה באופן לא צפוי",
  "Electrical Faults, Software Glitches And Warning Lights": "תקלות חשמל, באגים בתוכנה ונוריות אזהרה",
  "Warning Lights Without A Clear Cause": "נוריות אזהרה שנדלקות ללא סיבה ברורה",
  "Charging Issues And Infotainment Glitches": "בעיות טעינה ותקלות במערכת המולטימדיה",
  "\"Check Hybrid Engine System\" Error": "שגיאת \"בדוק מערכת הנעה היברידית\"",
  "'Change Oil' Warning Repeatedly Sounds": "התראת החלפת שמן חוזרת שוב ושוב",
  "A/C Leakage": "דליפה במזגן",
  "A/C Stopped Working": "המזגן הפסיק לעבוד",
  "A/C Works Intermitently": "המזגן עובד לסירוגין",
  "All The Electronics Are Faulty": "תקלות בכל מערכות החשמל",
  "Back Lights": "תקלה בפנסים האחוריים",
  "Bad Pressure Plate": "תקלה בצלחת המצמד",
  "Blind Collision Warning Shuts Down": "התרעת השטח המת מפסיקה לפעול",
  "Blown Head Gasket, Main Bearing Failure": "אטם ראש שרוף וכשל במסבים הראשיים",
  "Bluetooth Phone": "תקלה בחיבור הבלוטות' לטלפון",
  "Bouncy Suspension": "מתלים קופצניים",
  "Brake Light Not Working": "פנס הבלם לא עובד",
  "Brake Replacement Light (Early)": "נורית החלפת בלמים נדלקת מוקדם",
  "Bright, Misaligned Headlights": "פנסים קדמיים מסנוורים ולא מכוונים",
  "Broken Head Bolts": "ברגי ראש מנוע שבורים",
  "Broken Timing Chain Guide": "מוביל שרשרת תזמון שבור",
  "Built-In Bluetooth Problem": "תקלה בבלוטות' המובנה",
  "Cam Shaft Bolts Sheared Off": "ברגי גל הזיזים נקטעו",
  "Car Caught Fire": "הרכב עלה באש",
  "Car Stalls Out Randomly": "הרכב נכבה באופן אקראי",
  "Car Will Not Engage Awd, Stuck In Rwd Only": "ההנעה הכפולה לא משתלבת, הרכב תקוע בהנעה אחורית",
  "Catastrophic Engine Failure": "קריסה מוחלטת של המנוע",
  "Charger Cable Fried": "כבל הטעינה נשרף",
  "Condensation In Head Lights": "עיבוי לחות בפנסים הקדמיים",
  "Control Arm /Bushing Failure": "בלאי בזרועות המתלה ובתותבים",
  "Coolant Hose Slip": "צינור נוזל הקירור משתחרר",
  "Coolant Pump Failure": "כשל במשאבת המים",
  "Crack In Passenger Engine Mount": "סדק בתושבת המנוע בצד הנוסע",
  "Cracked Rim": "חישוק סדוק",
  "Cracked Rims": "חישוקים סדוקים",
  "Cvt Transmission Overheated": "התחממות יתר של תיבת ה-CVT",
  "Death Wobble": "רעידות חזקות בהגה במהירות (Death Wobble)",
  "Defective Cam Belt": "רצועת תזמון פגומה",
  "Design Flaw - Rigidity": "פגם תכנוני בקשיחות המרכב",
  "Died While Driving": "הרכב נכבה תוך כדי נסיעה",
  "Dies While Driving": "הרכב נכבה תוך כדי נסיעה",
  "Doesn't Accelerate From Low Speed": "הרכב לא מאיץ ממהירות נמוכה",
  "Door Handle Broke Off": "ידית הדלת נשברה",
  "Drive Shaft Broke": "גל ההנעה נשבר",
  "Driver Attention Warning (Daw) Too Sensitive, Can't Disable": "התרעת עייפות הנהג רגישה מדי ולא ניתנת לכיבוי",
  "Drivers Side Mirror Is Melted/Melting": "מראת הצד של הנהג נמסה",
  "Engine Blew Due To \"Oil Consuption\"": "המנוע נהרס בגלל צריכת שמן",
  "Engine Failure": "כשל במנוע",
  "Engine Overheating": "התחממות יתר של המנוע",
  "Engine Seized": "המנוע ננעל",
  "Engine Sputtered And Stalled Out While Driving": "המנוע גמגם ונכבה תוך כדי נסיעה",
  "Engine Stalls/Shuts Off While Driving": "המנוע נכבה תוך כדי נסיעה",
  "Engine Uses Excessive Oil": "המנוע צורך שמן מוגבר",
  "Evaporator/Condenser Failure": "כשל במאייד או במעבה של המזגן",
  "Excessive Oil Consumption": "צריכת שמן מוגברת",
  "Excessive Oil Consumption, Destroyed The Turbo": "צריכת שמן מוגברת שהרסה את הטורבו",
  "Foggy Substance On Windshield": "משקע ערפילי על השמשה הקדמית",
  "Front Windows Vibrate Even If Opened Only Slightly": "החלונות הקדמיים רועדים גם כשהם פתוחים מעט",
  "Fuel Gauge Not Working": "מד הדלק לא עובד",
  "Fuel Pump Leak": "דליפה במשאבת הדלק",
  "Gearbox Failure": "כשל בתיבת ההילוכים",
  "Glow Light Appears, Cruise Control Lost": "נורית חימום מוקדם נדלקת ובקרת השיוט מתנתקת",
  "Glow Light Comes On And Cruise Control Cancelled": "נורית חימום מוקדם נדלקת ובקרת השיוט מתבטלת",
  "Head Cracked All Cylenders Near Sparkplug": "סדקים בראש המנוע ליד המצתים בכל הצילינדרים",
  "Head Has To Be Replaced": "נדרשה החלפת ראש מנוע",
  "Hesitation At Acceleration": "היסוס בהאצה",
  "Hev Code": "קוד תקלה במערכת ההיברידית",
  "Hood Shakes": "מכסה המנוע רועד",
  "Horn No Longer Functioning": "הצופר הפסיק לעבוד",
  "Hub Failure": "כשל ברכזת הגלגל",
  "Intake Cam Valve Control Solenoid Problem_engine Light Came": "תקלה בסולנואיד בקרת שסתום גל הזיזים, נורית מנוע נדלקה",
  "Intermittent Shudder When Taking Off": "רעידות לסירוגין בזינוק",
  "Jerking/Shuddering/Hesitation When Accelerating": "טלטולים, רעידות והיסוס בהאצה",
  "Leaking Coolant": "דליפת נוזל קירור",
  "Leaking Coolant, Cracked Intake Manifold Gasket": "דליפת נוזל קירור ואטם סעפת יניקה סדוק",
  "Leaking Sunroof. Water Everywhere": "גג נפתח דולף, מים בכל הרכב",
  "Limited Transmission Function": "תיבת ההילוכים עוברת למצב חירום",
  "Long Crank Time When Starting": "התנעה ארוכה",
  "Loss Of Power Steering": "אובדן הגה כוח",
  "Loss Of Power While Accelerating": "אובדן כוח בהאצה",
  "Lost All Power While Driving": "אובדן כוח מוחלט תוך כדי נסיעה",
  "Noisy Interior": "רעש בתא הנוסעים",
  "Noisy Seat": "רעשים מהמושב",
  "Not Shifting Properly": "החלפת הילוכים לא תקינה",
  "Not Working Properly": "לא פועל כראוי",
  "Oil Consumption -- Defective Pistons And Piston Rings": "צריכת שמן בגלל בוכנות וטבעות בוכנה פגומות",
  "Paint Chipping": "צבע מתקלף בשבבים",
  "Paint Fading": "דהיית צבע",
  "Paint Work Peeling": "קילוף צבע",
  "Personal Settings (Door Locks)": "תקלה בהגדרות האישיות של נעילת הדלתות",
  "Poor Tow Bar Design": "תכנון לקוי של וו הגרירה",
  "Power Steering Failure": "כשל בהגה הכוח",
  "Power Steering Going Out Intermittently": "הגה הכוח מתנתק לסירוגין",
  "Premature Ball Joint Wear": "בלאי מוקדם במפרקים הכדוריים",
  "Premature Brake Wear": "בלאי מוקדם בבלמים",
  "Premature Clutch Wear": "בלאי מוקדם במצמד",
  "Premature Tire Wear": "בלאי מוקדם בצמיגים",
  "Problem With Fuel Injectors And Ecm": "תקלה במזרקי הדלק ובמחשב המנוע",
  "Radiator Blew": "הרדיאטור התפוצץ",
  "Radiator Leak": "דליפה ברדיאטור",
  "Radiator Leaks Into Transmission": "הרדיאטור דולף לתוך תיבת ההילוכים",
  "Radiator Pump Defective": "משאבת המים פגומה",
  "Radio Presets Are Erased After A Few Days": "תחנות הרדיו השמורות נמחקות אחרי כמה ימים",
  "Rear Axle Corroded": "קורוזיה בסרן האחורי",
  "Rear Hatchdoor Stays Unlocked Up To 20' Away": "הדלת האחורית נשארת לא נעולה כשמתרחקים מהרכב",
  "Safety Mode": "מצב בטיחות",
  "Shudder, Vibration": "רעידות",
  "Slipping": "החלקה בתיבת ההילוכים",
  "Spontaneous Acceleration": "האצה ספונטנית",
  "Squealing From Brakes": "חריקות מהבלמים",
  "Steering Defective Warning": "התראת תקלה בהגה",
  "Stick Shifter Sticks": "ידית ההילוכים נתקעת",
  "Strong Fuel Odor": "ריח דלק חזק",
  "Sudden Unintended Acceleration": "האצה פתאומית לא רצונית",
  "Sunroof Jammed": "הגג הנפתח נתקע",
  "Sunroof Leaks Into Comfort Control Module": "הגג הנפתח דולף לתוך מודול הבקרה",
  "TIPM Failure": "כשל במודול החשמל המרכזי (TIPM)",
  "Tensoner Belt Failing": "כשל במותחן הרצועה",
  "Thermostat Failure": "כשל בתרמוסטט",
  "Thermostat Unit Is Broken": "התרמוסטט שבור",
  "Throttle Body Needs Replacement": "נדרשה החלפת מצערת",
  "Timing Belt Broke, Engine Was Destroyed": "רצועת התזמון נקרעה והמנוע נהרס",
  "Timing Chain Broke": "שרשרת התזמון נקרעה",
  "Timing Chain Failed": "כשל בשרשרת התזמון",
  "Timing Chain Failure": "כשל בשרשרת התזמון",
  "Timing Chain, Cylinder Zero Compression": "תקלה בשרשרת התזמון ואפס דחיסה בצילינדר",
  "Tipm Failure": "כשל במודול החשמל המרכזי (TIPM)",
  "Tire Pressure Monitoring System Warning": "התראת מערכת ניטור לחץ האוויר בצמיגים",
  "Transmission Failed": "כשל בתיבת ההילוכים",
  "Transmission Failure": "כשל בתיבת ההילוכים",
  "Transmission Failure (4L60E)": "כשל בתיבת ההילוכים (4L60E)",
  "Transmission Malfunction Service Now": "התראת תקלה בתיבת ההילוכים, נדרש טיפול",
  "Transmission Stopped Shifting Properly": "תיבת ההילוכים הפסיקה להחליף הילוכים כראוי",
  "Transmission Stopped Working": "תיבת ההילוכים הפסיקה לעבוד",
  "Transmission Warning Light": "נורית אזהרה של תיבת ההילוכים",
  "Trim Around Doors (Bronze) Discoloring/Tarnishing": "הקישוט סביב הדלתות דוהה ומשנה צבע",
  "Turbo Charger Failed": "כשל במגדש הטורבו",
  "Turbo Charger Not Working": "מגדש הטורבו לא עובד",
  "Turbo Compressor Came Apart": "מדחס הטורבו התפרק",
  "Unintended Acceleration": "האצה לא רצונית",
  "V-Belt Went Into Cambelt": "רצועת האביזרים נכנסה לרצועת התזמון",
  "Warning Parking Sensor Error See Owners Manual": "התראת תקלה בחיישני החניה",
  "Warped Brakes": "דיסקיות בלם מעוותות",
  "Water Pump Leak": "דליפה במשאבת המים",
  "Wheel Falling Off": "גלגל משתחרר מהרכב",
  "Windshield Breaks": "השמשה הקדמית נסדקת",
  "Won't Start": "הרכב לא מתניע",
};

const g = globalThis as typeof globalThis & {
  _heTitleCache?: Map<string, string>;
};
function cache(): Map<string, string> {
  if (!g._heTitleCache) {
    g._heTitleCache = new Map(Object.entries(STATIC_TITLES_HE));
  }
  return g._heTitleCache;
}

function buildPrompt(items: string[]): string {
  return `Translate each of the following short car-fault/issue titles from English to concise, natural Hebrew automotive terminology. Return ONLY a JSON array of strings in the same order, no extra text.\n\nInput: ${JSON.stringify(items)}`;
}

async function translateViaGemini(items: string[]): Promise<string[] | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const res = await fetch(geminiUrl(key), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: buildPrompt(items) }] }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 2048 },
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const json = await res.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? '';
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const parsed = JSON.parse(cleaned) as string[];
  return Array.isArray(parsed) && parsed.length === items.length ? parsed : null;
}

async function translateViaMistral(items: string[]): Promise<string[] | null> {
  const apiKey = process.env.MISTRAL_API_KEY;
  if (!apiKey) return null;
  const res = await fetch(MISTRAL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: 'mistral-small-latest',
      temperature: 0.1,
      max_tokens: 1200,
      messages: [{ role: 'user', content: buildPrompt(items) }],
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return null;
  const json = await res.json() as { choices?: { message?: { content?: string } }[] };
  const raw = json.choices?.[0]?.message?.content?.trim() ?? '';
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const parsed = JSON.parse(cleaned) as string[];
  return Array.isArray(parsed) && parsed.length === items.length ? parsed : null;
}

/** Translates via Gemini first, falling back to Mistral (e.g. when Gemini's free-tier
 * daily quota is exhausted) - both are existing, already-configured capabilities in
 * this codebase, not a new translation source. */
/** Synchronous lookup in the reviewed translation list; returns null when there's none. */
export function staticHebrewTitle(en: string): string | null {
  return STATIC_TITLES_HE[en] ?? null;
}

export async function translateTitlesToHebrew(items: string[]): Promise<string[]> {
  const c = cache();
  // Translations saved by earlier requests (any Worker instance)
  const notInMemory = [...new Set(items.filter((it) => it && !c.has(it)))];
  await Promise.all(notInMemory.map(async (it) => {
    const saved = await readStored<string>(storeKey('translations', 'he', await textId(it)));
    if (saved) c.set(it, saved);
  }));
  const missing = items.filter((it) => it && !c.has(it));
  if (missing.length) {
    let translated: string[] | null = null;
    try { translated = await translateViaGemini(missing); } catch { /* try next */ }
    if (!translated) {
      try { translated = await translateViaMistral(missing); } catch { /* fall through - untranslated items keep their English title below */ }
    }
    if (translated) {
      await Promise.all(missing.map(async (orig, i) => {
        const he = translated![i];
        c.set(orig, he);
        if (he && he !== orig) writeStoredLater(storeKey('translations', 'he', await textId(orig)), he);
      }));
    }
  }
  return items.map((it) => c.get(it) ?? it);
}

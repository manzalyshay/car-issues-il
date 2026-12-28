/**
 * Warranty and service-centre info per make (Hebrew and Russian pages), shown by MakeServiceBox on each
 * model page, each model's issues page, and the make's problems page.
 * Note in a code comment where each claim came from and whether it was verified.
 */
export interface MakeServiceInfo { warrantyHe: string; warrantyRu: string; serviceUrl: string; serviceLabelHe: string; serviceLabelRu: string }

export const MAKE_SERVICE_INFO: Record<string, MakeServiceInfo> = {
  // From an email on behalf of Jaecoo Israel, 2 Dec 2026. The warranty is also published for the
  // Jaecoo 5 and 7 PHEV (queenoftheroad.co.il/?p=83535, ?p=82227); centres and parts % unverified.
  jaecoo: {
    warrantyHe: 'אחריות של 6 שנים או 150,000 ק"מ, 26 מרכזי שירות בארץ ו-95% זמינות חלפים. כדאי לוודא את תנאי האחריות לדגם שלכם מול היבואן.',
    warrantyRu: 'Гарантия 6 лет или 150 000 км, 26 сервисных центров в Израиле и 95% наличие запчастей. Условия гарантии для вашей модели уточните у импортёра.',
    serviceUrl: 'https://jaecoo.co.il/service-centers/',
    serviceLabelHe: 'רשימת מרכזי השירות באתר ג׳קו ישראל',
    serviceLabelRu: 'Список сервисных центров на сайте Jaecoo Israel (на иврите)',
  },
};

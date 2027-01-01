'use client';

import { localHref } from '@/lib/i18n';
import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from '@/components/LocaleLink';
import type { Vehicle } from '@/lib/vehicleLookup';
import { detectCountry, westernDigits } from '@/lib/vehicleLookup';
import { COLOR_EN, FUEL_EN, ORIGIN_EN, translateValue, normalizeOwnership } from '@/lib/vehicleLookupLabels';
import { AR_SEARCH } from '@/lib/vehicleLookupAr';

interface Props {
  isHe: boolean;
  /** UI language when it isn't Hebrew/English: 'ru' on /ru, 'ar' on /ar (isHe is false there). */
  lang?: 'he' | 'en' | 'ru' | 'ar';
  navigateOnSearch?: boolean;
  initialVehicle?: Vehicle | null;
  initialPlate?: string;
}

const RU_STRINGS = {
  fieldLabel: 'Номер автомобиля',
  placeholder: 'Введите номер авто',
  btn: 'Проверить',
  loading: 'Ищем...',
  notFound: 'Автомобиль с таким номером не найден',
  apiError: 'Ошибка проверки, попробуйте ещё раз',
  invalidInput: 'Введите номер из 7 или 8 цифр',
  testValid: 'Техосмотр действителен до',
  testExpired: 'Техосмотр просрочен',
  validUntil: 'Лицензия действительна до',
  expired: 'Лицензия просрочена',
  firstRoad: 'Первая регистрация',
  fuel: 'Топливо',
  color: 'Цвет',
  ownership: 'Владение',
  tires: 'Шины',
  vin: 'VIN',
  viewModel: 'Отзывы и типичные проблемы →',
  viewMake: 'Все модели',
  yearPage: 'Год',
  source: 'Данные обновляются раз в сутки',
  sourceUk: 'Данные обновляются раз в сутки',
  odometer: 'Пробег на последнем техосмотре',
  accident: 'Повреждения',
  accidentYes: '⚠ Зарегистрировано повреждение',
  accidentNo: '✓ Повреждений не зарегистрировано',
  repaint: 'Цвет',
  repaintYes: 'Автомобиль перекрашен',
  origin: 'Происхождение',
  hint: 'Например: 1234567 или 12-345-67',
  motValid: 'MOT valid until',
  motExpired: 'MOT expired',
  taxValid: 'Road tax paid',
  taxExpired: 'Tax not paid',
  engine: 'Двигатель',
};

function fmtDate(raw: string, locale?: string) {
  if (!raw) return '-';
  // Handle YYYY-MM format (UK monthOfFirstRegistration)
  if (/^\d{4}-\d{2}$/.test(raw)) {
    const [y, m] = raw.split('-');
    return `${m}/${y}`;
  }
  const d = new Date(raw);
  if (isNaN(d.getTime())) return raw;
  return d.toLocaleDateString(locale === 'en' ? 'en-GB' : 'he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function isExpired(raw: string) {
  if (!raw) return false;
  return new Date(raw) < new Date();
}

/** Format a slug like "corolla-cross" -> "Corolla Cross" */
function slugToDisplay(slug: string): string {
  return slug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

export default function PlateSearch({ isHe, lang, navigateOnSearch, initialVehicle, initialPlate }: Props) {
  const isAr = lang === 'ar';
  const locale = isAr ? 'en' : lang ?? (isHe ? 'he' : 'en');
  const resultHref = (p: string) => (isAr ? `/ar/vehicle-lookup/${encodeURIComponent(p)}` : localHref(locale, `/vehicle-lookup/${encodeURIComponent(p)}`));
  const router                  = useRouter();
  const [plate, setPlate]       = useState(initialPlate ?? '');
  const [loading, setLoading]   = useState(false);
  const [vehicle, setVehicle]   = useState<Vehicle | null>(initialVehicle ?? null);
  const [error, setError]       = useState<string | null>(null);
  const inputRef                = useRef<HTMLInputElement>(null);

  // Auto-focus on mount
  useEffect(() => { inputRef.current?.focus(); }, []);

  const labels = locale === 'ru' ? RU_STRINGS : isHe ? {
    fieldLabel: 'מספר רכב',
    placeholder: 'הזן מספר רכב',
    btn: 'בדוק רכב',
    loading: 'מחפש...',
    notFound: 'לא נמצא רכב עם מספר זה',
    apiError: 'שגיאה בבדיקת הרכב, נסה שוב',
    invalidInput: 'הזן מספר רישוי של 7 או 8 ספרות',
    testValid: 'טסט בתוקף עד',
    testExpired: 'טסט פג תוקף',
    validUntil: 'רישיון בתוקף עד',
    expired: 'רישיון פג תוקף',
    firstRoad: 'עלייה לכביש',
    fuel: 'דלק',
    color: 'צבע',
    ownership: 'בעלות',
    tires: 'צמיגים',
    vin: 'מסגרת',
    viewModel: 'לביקורות ובעיות נפוצות →',
    viewMake: 'לכל דגמי',
    yearPage: 'לשנת',
    source: 'הנתונים מתעדכנים אחת ליום',
    sourceUk: 'הנתונים מתעדכנים אחת ליום',
    odometer: 'ק"מ בטסט אחרון',
    accident: 'היסטוריית נזק',
    accidentYes: '⚠ נרשם נזק',
    accidentNo: '✓ ללא נזק רשום',
    repaint: 'צבע',
    repaintYes: 'הרכב נצבע מחדש',
    origin: 'מקור',
    hint: 'לדוגמה: 1234567 או 12-345-67',
    motValid: 'MOT valid until',
    motExpired: 'MOT expired',
    taxValid: 'Road tax paid',
    taxExpired: 'Tax not paid',
    engine: 'Engine',
  } : {
    fieldLabel: 'License plate number',
    placeholder: 'Enter license plate',
    btn: 'Check Vehicle',
    loading: 'Searching...',
    notFound: 'No vehicle found with this plate number',
    apiError: 'Error checking vehicle, please try again',
    invalidInput: 'Enter a license plate with 7 or 8 digits',
    testValid: 'Last test',
    testExpired: 'Test expired',
    validUntil: 'License valid until',
    expired: 'License expired',
    firstRoad: 'First registered',
    fuel: 'Fuel',
    color: 'Color',
    ownership: 'Ownership',
    tires: 'Tires',
    vin: 'VIN/Frame',
    viewModel: 'View reviews & common issues →',
    viewMake: 'View all',
    yearPage: 'Year',
    source: 'Data updates once a day',
    sourceUk: 'Data updates once a day',
    odometer: 'Odometer (last test)',
    accident: 'Damage history',
    accidentYes: '⚠ Damage recorded',
    accidentNo: '✓ No damage recorded',
    repaint: 'Color',
    repaintYes: 'Vehicle was repainted',
    origin: 'Origin',
    hint: 'e.g. 1234567 (IL) or AB12 CDE (UK)',
    motValid: 'MOT valid until',
    motExpired: 'MOT expired',
    taxValid: 'Road tax paid',
    taxExpired: 'Tax not paid',
    engine: 'Engine',
  };
  // The Arabic page only searches (navigateOnSearch): it never shows the inline result card
  const t = isAr ? { ...labels, ...AR_SEARCH } : labels;

  async function search(e: React.FormEvent) {
    e.preventDefault();
    const country = detectCountry(plate);
    const cleaned = country === 'uk'
      ? plate.replace(/[\s\-]/g, '').toUpperCase()
      : plate.replace(/\D/g, '');
    if (cleaned.length < 2) return;
    if (country !== 'uk' && (cleaned.length < 7 || cleaned.length > 8)) {
      setError(t.invalidInput);
      return;
    }
    if (navigateOnSearch) {
      // Go straight to the result page: it shows a loading screen with progress while the
      // data loads, and handles not-found itself (no double wait).
      setLoading(true);
      window.dispatchEvent(new Event('carissues:nav-start'));
      router.push(resultHref(cleaned));
      return;
    }
    setLoading(true);
    setVehicle(null);
    setError(null);
    try {
      const res = await fetch(`/api/vehicle-lookup?plate=${encodeURIComponent(cleaned)}`);
      const d = await res.json() as { vehicle?: Vehicle; error?: string };
      if (!res.ok || d.error) {
        setError(res.status === 404 ? t.notFound : res.status === 400 ? t.invalidInput : t.apiError);
      } else if (d.vehicle) {
        if (navigateOnSearch) {
          router.push(resultHref(cleaned));
        } else {
          setVehicle(d.vehicle);
        }
      }
    } catch {
      setError(t.apiError);
    } finally {
      setLoading(false);
    }
  }

  const detectedCountry = detectCountry(plate);
  const isUk = vehicle?.country === 'uk' || detectedCountry === 'uk';

  const testExpired  = vehicle && !isUk ? isExpired(vehicle.lastTestDate) : false;
  const licExpired   = vehicle && !isUk ? isExpired(vehicle.validUntil) : false;
  const motExpired   = vehicle?.motExpiryDate ? isExpired(vehicle.motExpiryDate) : false;
  const taxOk        = vehicle?.taxStatus ? vehicle.taxStatus.toLowerCase() === 'taxed' : false;
  const match        = vehicle?.dbMatch;

  return (
    <div>
      <style>{`
        .plate-form { display: flex; gap: 8px; width: 100%; max-width: 420px; }
        .plate-submit { height: 54px; padding: 0 22px; border-radius: 12px; background: var(--accent); color: #fff; border: none; font-weight: 700; font-size: 0.9rem; cursor: pointer; flex-shrink: 0; transition: opacity 0.15s; white-space: nowrap; }
        .plate-result-card { margin-top: 16px; border-radius: 14px; border: 1px solid var(--border); background: var(--surface); overflow: hidden; max-width: 480px; }
        @media (max-width: 480px) {
          .plate-form { max-width: 100%; }
          .plate-submit { padding: 0 14px; font-size: 0.82rem; }
          .plate-result-card { max-width: 100%; border-radius: 10px; }
        }
      `}</style>
      {/* Input */}
      <form onSubmit={search} className="plate-form">
        <div className="focus-box" style={{
          flex: 1, display: 'flex', alignItems: 'center',
          height: 54, borderRadius: 12,
          background: detectedCountry === 'uk' ? '#fff' : '#fefce8',
          border: `2px solid ${detectedCountry === 'uk' ? '#f59e0b' : '#ca8a04'}`,
          overflow: 'hidden',
          direction: 'ltr',
          transition: 'background 0.2s, border-color 0.2s',
        }}>
          {detectedCountry === 'uk' ? (
            /* UK plate flag strip */
            <div style={{
              width: 28, height: '100%', flexShrink: 0,
              background: '#003399',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <span style={{ fontSize: 8, color: '#fff', fontWeight: 700, letterSpacing: 0 }}>🇬🇧</span>
            </div>
          ) : (
            /* Israeli plate strip: blue band with the Israeli flag and "IL", as on real plates */
            <div style={{
              width: 28, height: '100%', flexShrink: 0,
              background: '#003399',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              gap: 4,
            }}>
              <svg width="18" height="13" viewBox="0 0 22 16" aria-hidden="true" style={{ display: 'block', borderRadius: 1 }}>
                <rect width="22" height="16" fill="#fff" />
                <rect y="1.5" width="22" height="2.4" fill="#0038b8" />
                <rect y="12.1" width="22" height="2.4" fill="#0038b8" />
                <g fill="none" stroke="#0038b8" strokeWidth="0.9">
                  <polygon points="11,4.9 13.6,9.4 8.4,9.4" />
                  <polygon points="11,11.1 8.4,6.6 13.6,6.6" />
                </g>
              </svg>
              <span style={{ fontSize: 9, color: '#fff', fontWeight: 800, lineHeight: 1, letterSpacing: 0 }}>IL</span>
            </div>
          )}
          <input
            ref={inputRef}
            className="input-in-box"
            value={plate}
            onChange={e => setPlate((isAr ? westernDigits(e.target.value) : e.target.value).toUpperCase())}
            aria-label={t.fieldLabel}
            placeholder={t.placeholder}
            inputMode={detectedCountry === 'uk' ? 'text' : 'numeric'}
            maxLength={10}
            style={{
              flex: 1, minWidth: 0, border: 'none', outline: 'none',
              background: 'transparent',
              fontSize: '1.1rem', fontWeight: 700,
              color: '#1a1a1a', letterSpacing: '0.08em',
              padding: '0 12px',
              fontFamily: 'monospace',
              direction: 'ltr', textAlign: 'center',
            }}
          />
        </div>
        <button
          type="submit"
          disabled={loading || plate.replace(/[\s\-]/g, '').length < 2}
          className="plate-submit"
          style={{ opacity: loading || plate.replace(/[\s\-]/g, '').length < 2 ? 0.5 : 1 }}
        >
          {loading ? t.loading : t.btn}
        </button>
      </form>

      <div style={{ fontSize: '0.8rem', color: '#a9b6ca', marginTop: 6, paddingInlineStart: 4 }}>
        {t.hint}
      </div>

      {/* Error */}
      {error && (
        <div style={{ marginTop: 16, padding: '12px 16px', borderRadius: 10, background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.2)', color: '#dc2626', fontSize: '0.875rem' }}>
          {error}
        </div>
      )}

      {/* Result card */}
      {vehicle && (
        <div className="plate-result-card">
          {/* Header */}
          <div style={{
            padding: '14px 18px',
            background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          }}>
            <div>
              <div style={{ color: '#f1f5f9', fontWeight: 800, fontSize: '1.05rem', lineHeight: 1.2 }}>
                {isHe || isUk
                  ? ([vehicle.makeHe, vehicle.name].filter(Boolean).join(' ') || vehicle.makeHe)
                  : [
                      vehicle.dbMatch?.makeSlug ? slugToDisplay(vehicle.dbMatch.makeSlug) : null,
                      vehicle.dbMatch?.modelSlug ? slugToDisplay(vehicle.dbMatch.modelSlug) : null,
                    ].filter(Boolean).join(' ') || vehicle.makeHe}
              </div>
              {vehicle.year && (
                <div style={{ color: '#94a3b8', fontSize: '0.8rem', marginTop: 2 }}>{vehicle.year}</div>
              )}
            </div>
            {/* Plate badge */}
            <div style={{
              background: isUk ? '#fff' : '#fefce8',
              border: `2px solid ${isUk ? '#f59e0b' : '#ca8a04'}`,
              borderRadius: 6, padding: '4px 10px',
              fontFamily: 'monospace', fontWeight: 800, fontSize: '0.85rem',
              color: '#1a1a1a', letterSpacing: '0.06em', flexShrink: 0,
              direction: 'ltr',
            }}>
              {vehicle.displayPlate}
            </div>
          </div>

          <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {isUk ? (
              /* UK: MOT + Tax status */
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div style={{
                  padding: '8px 12px', borderRadius: 8,
                  background: motExpired ? 'rgba(220,38,38,0.08)' : 'rgba(22,163,74,0.08)',
                  border: `1px solid ${motExpired ? 'rgba(220,38,38,0.2)' : 'rgba(22,163,74,0.2)'}`,
                }}>
                  <div style={{ fontSize: '0.65rem', fontWeight: 700, color: motExpired ? '#dc2626' : '#16a34a', textTransform: 'uppercase', marginBottom: 2 }}>
                    {motExpired ? '⚠ ' + t.motExpired : '✓ ' + t.motValid}
                  </div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text)' }}>
                    {vehicle.motExpiryDate ? fmtDate(vehicle.motExpiryDate, isHe ? 'he' : 'en') : '-'}
                  </div>
                </div>
                <div style={{
                  padding: '8px 12px', borderRadius: 8,
                  background: taxOk ? 'rgba(22,163,74,0.08)' : 'rgba(220,38,38,0.08)',
                  border: `1px solid ${taxOk ? 'rgba(22,163,74,0.2)' : 'rgba(220,38,38,0.2)'}`,
                }}>
                  <div style={{ fontSize: '0.65rem', fontWeight: 700, color: taxOk ? '#16a34a' : '#dc2626', textTransform: 'uppercase', marginBottom: 2 }}>
                    {taxOk ? '✓ ' + t.taxValid : '⚠ ' + t.taxExpired}
                  </div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text)' }}>
                    {vehicle.taxDueDate ? fmtDate(vehicle.taxDueDate, isHe ? 'he' : 'en') : (vehicle.taxStatus ?? '-')}
                  </div>
                </div>
              </div>
            ) : (
              /* IL: test + license */
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div style={{
                  padding: '8px 12px', borderRadius: 8,
                  background: testExpired ? 'rgba(220,38,38,0.08)' : 'rgba(22,163,74,0.08)',
                  border: `1px solid ${testExpired ? 'rgba(220,38,38,0.2)' : 'rgba(22,163,74,0.2)'}`,
                }}>
                  <div style={{ fontSize: '0.65rem', fontWeight: 700, color: testExpired ? '#dc2626' : '#16a34a', textTransform: 'uppercase', marginBottom: 2 }}>
                    {testExpired ? '⚠ ' + t.testExpired : '✓ ' + t.testValid}
                  </div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text)' }}>
                    {fmtDate(vehicle.lastTestDate)}
                  </div>
                </div>
                <div style={{
                  padding: '8px 12px', borderRadius: 8,
                  background: licExpired ? 'rgba(220,38,38,0.08)' : 'rgba(22,163,74,0.08)',
                  border: `1px solid ${licExpired ? 'rgba(220,38,38,0.2)' : 'rgba(22,163,74,0.2)'}`,
                }}>
                  <div style={{ fontSize: '0.65rem', fontWeight: 700, color: licExpired ? '#dc2626' : '#16a34a', textTransform: 'uppercase', marginBottom: 2 }}>
                    {licExpired ? '⚠ ' + t.expired : '✓ ' + t.validUntil}
                  </div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text)' }}>
                    {fmtDate(vehicle.validUntil)}
                  </div>
                </div>
              </div>
            )}

            {/* Details grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 12px' }}>
              {(isUk ? [
                { label: t.color,     value: vehicle.color },
                { label: t.fuel,      value: vehicle.fuel },
                { label: t.firstRoad, value: vehicle.firstRoad },
                { label: t.engine,    value: vehicle.engineCapacity ? `${vehicle.engineCapacity}cc` : '' },
              ] : [
                { label: t.color,     value: isHe ? vehicle.color : translateValue(vehicle.color, COLOR_EN) },
                { label: t.fuel,      value: isHe ? vehicle.fuel : translateValue(vehicle.fuel, FUEL_EN) },
                { label: t.ownership, value: normalizeOwnership(vehicle.ownership, isHe) },
                { label: t.firstRoad, value: vehicle.firstRoad },
                { label: t.tires,     value: vehicle.frontTire && vehicle.rearTire && vehicle.frontTire !== vehicle.rearTire ? `${vehicle.frontTire} / ${vehicle.rearTire}` : vehicle.frontTire },
                { label: t.vin,       value: vehicle.vin ? vehicle.vin.slice(-8) : '' },
              ]).filter(r => r.value).map(({ label, value }) => (
                <div key={label} style={{ padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text)', marginTop: 1 }}>{value}</div>
                </div>
              ))}
            </div>

            {/* IL extra data: odometer, damage, repaint, origin */}
            {!isUk && (vehicle.odometer !== null || vehicle.hasAccident !== null || vehicle.wasRepainted !== null || vehicle.origin) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {vehicle.odometer !== null && vehicle.odometer > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', borderRadius: 8, background: 'var(--bg-muted)' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700 }}>{t.odometer}</span>
                    <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>{vehicle.odometer.toLocaleString()} km</span>
                  </div>
                )}
                {vehicle.hasAccident !== null && (
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '6px 10px', borderRadius: 8,
                    background: vehicle.hasAccident ? 'rgba(220,38,38,0.08)' : 'rgba(22,163,74,0.08)',
                    border: `1px solid ${vehicle.hasAccident ? 'rgba(220,38,38,0.2)' : 'rgba(22,163,74,0.2)'}`,
                  }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: vehicle.hasAccident ? '#dc2626' : '#16a34a' }}>{t.accident}</span>
                    <span style={{ fontSize: '0.85rem', fontWeight: 700, color: vehicle.hasAccident ? '#dc2626' : '#16a34a' }}>
                      {vehicle.hasAccident ? t.accidentYes : t.accidentNo}
                    </span>
                  </div>
                )}
                {vehicle.wasRepainted && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', borderRadius: 8, background: 'rgba(234,179,8,0.08)', border: '1px solid rgba(234,179,8,0.2)' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#ca8a04' }}>{t.repaint}</span>
                    <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#ca8a04' }}>{t.repaintYes}</span>
                  </div>
                )}
                {vehicle.origin && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', borderRadius: 8, background: 'var(--bg-muted)' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700 }}>{t.origin}</span>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{isHe ? vehicle.origin : translateValue(vehicle.origin, ORIGIN_EN)}</span>
                  </div>
                )}
              </div>
            )}

            {/* CTA to model/make page */}
            {match && (
              <div style={{ marginTop: 4, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {match.modelSlug ? (
                  <Link
                    href={`/cars/${match.makeSlug}/${match.modelSlug}`}
                    style={{
                      display: 'inline-flex', alignItems: 'center',
                      padding: '9px 16px', borderRadius: 9999,
                      background: 'var(--accent)', color: '#fff',
                      textDecoration: 'none', fontWeight: 700, fontSize: '0.85rem',
                      flex: 1, justifyContent: 'center',
                    }}
                  >
                    {t.viewModel}
                  </Link>
                ) : (
                  <Link
                    href={`/cars/${match.makeSlug}`}
                    style={{
                      display: 'inline-flex', alignItems: 'center',
                      padding: '9px 16px', borderRadius: 9999,
                      background: 'var(--accent)', color: '#fff',
                      textDecoration: 'none', fontWeight: 700, fontSize: '0.85rem',
                      flex: 1, justifyContent: 'center',
                    }}
                  >
                    {t.viewMake} {isHe ? vehicle.name : slugToDisplay(match.makeSlug)} →
                  </Link>
                )}
                {match.modelSlug && match.year && (
                  <Link
                    href={`/cars/${match.makeSlug}/${match.modelSlug}/${match.year}`}
                    style={{
                      display: 'inline-flex', alignItems: 'center',
                      padding: '9px 14px', borderRadius: 9999,
                      background: 'transparent', color: 'var(--accent)',
                      textDecoration: 'none', fontWeight: 700, fontSize: '0.85rem',
                      border: '1px solid var(--accent)', flexShrink: 0,
                    }}
                  >
                    {t.yearPage} {match.year}
                  </Link>
                )}
              </div>
            )}

            <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)', textAlign: 'center', marginTop: 2 }}>
              {isUk ? t.sourceUk : t.source}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

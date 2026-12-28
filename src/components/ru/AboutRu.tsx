import Link from '@/components/LocaleLink';
import { MAX_TEST_DRIFT, TEST_SCORE_WEIGHT } from '@/lib/proReviewScoreLabels';

/** Russian text of /about. Keep in step with src/app/about/page.tsx. */

const SECTION = { marginBottom: 36 };
const H2 = { fontSize: '1.2rem', fontWeight: 800, marginBottom: 12, color: 'var(--text)' };
const P = { color: 'var(--text-muted)', lineHeight: 1.8, marginBottom: 12, fontSize: '0.9375rem' };
const UL = { color: 'var(--text-muted)', lineHeight: 1.8, paddingInlineStart: 20, marginBottom: 12, fontSize: '0.9375rem' };
const A = { color: 'var(--primary, #2563eb)' };

export default function AboutRu({ email }: { email: string }) {
  const testPct = Math.round(TEST_SCORE_WEIGHT * 100);
  return (
    <div style={{ padding: '48px 0 80px' }}>
      <div className="container" style={{ maxWidth: 780 }}>
        <nav aria-label="Навигационная цепочка" style={{ display: 'flex', gap: 8, color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: 32 }}>
          <Link href="/" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>Главная</Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">О сайте</span>
        </nav>

        <h1 style={{ fontSize: 'clamp(1.6rem,3vw,2.2rem)', fontWeight: 900, marginBottom: 8, color: 'var(--text)' }}>О CarIssues IL</h1>
        <p style={{ ...P, marginBottom: 36 }}>Последнее обновление: декабрь 2026</p>

        <section style={SECTION}>
          <h2 style={H2}>Что есть на сайте</h2>
          <p style={P}>
            CarIssues IL собирает информацию о моделях автомобилей для водителей в Израиле: отзывы владельцев, типичные неисправности,
            отзывные кампании, стоимость ремонта, сравнения и проверку автомобиля по номеру. Сайт не связан с автопроизводителями.
          </p>
        </section>

        <section style={SECTION}>
          <h2 style={H2}>Кто делает сайт</h2>
          <p style={P}>Сайт пишет и ведёт команда CarIssues.</p>
        </section>

        <section style={SECTION}>
          <h2 style={H2}>Откуда берётся информация</h2>
          <ul style={UL}>
            <li><strong>Отзывы владельцев:</strong> отзывы и оценки, которые посетители пишут на сайте.</li>
            <li><strong>Проверка автомобиля по номеру:</strong> данные Министерства транспорта из государственной базы data.gov.il.</li>
            <li><strong>Отзывные кампании:</strong> данные Министерства транспорта Израиля и Управления безопасности дорожного движения США (NHTSA).</li>
            <li><strong>Тесты автомобилей:</strong> оценки с внешних сайтов с тестами. Если у модели есть такие оценки, источники и ссылки показаны по значку ⓘ рядом с баллом на странице модели.</li>
            <li><strong>Стоимость ремонта:</strong> диапазоны цен и сообщения владельцев.</li>
            <li><strong>Новости:</strong> сообщения мировых автомобильных СМИ, пересказанные с помощью искусственного интеллекта. Источник указан в каждой статье.</li>
          </ul>
          <p style={P}>
            Часть обзоров и переводов на сайте создана с помощью искусственного интеллекта, поэтому в них возможны ошибки.
            Русские тексты переведены с иврита и английского; отзывы, написанные на другом языке, отмечены как переведённые.
          </p>
        </section>

        <section style={SECTION} id="score">
          <h2 style={H2}>Как считается балл</h2>
          <p style={P}>Балл модели - число от 1 до 10. Он учитывает отзывные кампании, внешние тесты и отзывы посетителей и считается в три шага:</p>
          <ol style={{ ...UL, listStyle: 'decimal' }}>
            <li>
              <strong>Базовый балл:</strong>{' '}у каждой модели есть постоянный AI-балл, который отражает её репутацию, включая отзывные кампании.
              Это оценка, а не измерение. Если уверенность в ней низкая, рядом с баллом стоит пометка «оценочный балл».
            </li>
            <li>
              <strong>Отзывы посетителей:</strong>{' '}учитываются начиная с 3 отзывов на модель. Их вес растёт вместе с числом отзывов:
              10% при 3 отзывах, 20% при 4, 30% при 5 и 40% от 6 отзывов. Оценка от 1 до 5 звёзд умножается на 2.
            </li>
            <li>
              <strong>Внешние тесты:</strong>{' '}если у модели есть оценки в тестах, их среднее получает вес {testPct}%, а итоговый балл
              не отклоняется от него больше чем на {MAX_TEST_DRIFT} балла.
            </li>
          </ol>
        </section>

        <section style={SECTION}>
          <h2 style={H2}>О чём балл не говорит</h2>
          <ul style={UL}>
            <li>Тесты автомобилей не измеряют надёжность на долгом сроке.</li>
            <li>Балл описывает модель, а не конкретную машину, и не заменяет проверку перед покупкой.</li>
          </ul>
        </section>

        <section style={SECTION}>
          <h2 style={H2}>Исправления и связь</h2>
          <p style={P}>
            Нашли ошибку или есть вопрос? Напишите на <a href={`mailto:${email}`} style={A}>{email}</a> или
            через <Link href="/contact" style={A}>форму обратной связи</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}

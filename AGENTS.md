<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Data source of truth

The production database is **Cloudflare D1** (`src/lib/db.ts`); read and write data there (e.g. `car_3d_models`). Ignore Supabase for now — it is not the source of truth.

# Russian

The site has a full Russian edition at `carissues.co.il/ru`. Everything added to the site gets its Russian **in the same change, written by Claude**. Never use a translation service or another model's API for it.

- **UI strings**: write `isEn ? tr('English') : 'עברית'` (`isEn = locale !== 'he'`; `getTr()` on the server, `useLocale().tr` in client components) and add the Russian to `src/lib/ru/strings.ts`. English labels kept in data tables also need a line in `DATA` in `scripts/ru/ui-keys.mjs`. `tests/ruStrings.test.mjs` fails when Russian is missing.
- **Database content** (summaries, pros/cons, issues, recalls, news, reviews and so on): after inserting or changing rows in D1, run `node scripts/ru/pending.mjs <kind> <limit> <file.json>`, write the Russian for each numbered text as `number|text` lines, then `node scripts/ru/apply.mjs <file.json> <file.txt>`. Translations live in `text_translations`, keyed by the source text; **the Russian site shows only what has its Russian**: a text with none is left out (the item, sentence or section disappears), never replaced by English or Hebrew. A new data loader follows the same rule: `getRuMap` gives the Russian, and what is missing from it is dropped.
- **Owner reviews** are stored as written, in any language. `pending.mjs reviews_to_he` lists the ones not in Hebrew for translation into Hebrew, `reviews` for Russian, and `reviews_to_en` the ones with no English (stored in `reviews.title_en`/`body_en`). A translated review is always shown with its "translated" label.
- Terms: recall = отзывная кампания, trim = комплектация, owner review = отзыв владельца, used = с пробегом. No em dashes.
- API routes do not get `x-locale` (the middleware skips `/api/`), so pass the locale explicitly.

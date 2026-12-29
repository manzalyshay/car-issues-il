/**
 * Stored translations of database content (D1 table text_translations), looked up by the
 * source text. The rows are written by hand (scripts/ru/), never by a translation service,
 * so a text with no row is simply not translated yet. The Russian site shows only text that
 * has its Russian: callers leave out what is missing, never put English or Hebrew in its place.
 */
import { cache } from 'react';
import { dbAll } from './db';
import { textId } from './r2Store';
import { getHostLocale } from './hostLocale';

export type TranslationLang = 'ru' | 'he';

// D1 allows 100 bound parameters per query.
const CHUNK = 90;

// One lookup per text per request, however many components ask for it.
const requestMemo = cache(() => new Map<string, string | null>());

/** source text -> translation, for the texts that have one. Never throws. */
export async function getTranslations(lang: TranslationLang, sources: (string | null | undefined)[]): Promise<Map<string, string>> {
  const memo = requestMemo();
  const wanted = [...new Set(sources.filter((s): s is string => !!s?.trim()))];
  const missing = wanted.filter((s) => !memo.has(`${lang}:${s}`));
  if (missing.length) {
    const byHash = new Map<string, string[]>();
    await Promise.all(missing.map(async (s) => {
      const h = await textId(s.trim());
      byHash.set(h, [...(byHash.get(h) ?? []), s]);
    }));
    const hashes = [...byHash.keys()];
    const chunks: string[][] = [];
    for (let i = 0; i < hashes.length; i += CHUNK) chunks.push(hashes.slice(i, i + CHUNK));
    await Promise.all(chunks.map(async (part) => {
      const read = () => dbAll<{ source_hash: string; text: string }>(
        `SELECT source_hash, text FROM text_translations WHERE lang = ? AND source_hash IN (${part.map(() => '?').join(',')})`,
        lang, ...part,
      );
      // A failed read would leave text out of a page that is then cached, so try twice.
      const rows = await read().catch(read).catch(() => []);
      const found = new Map(rows.map((r) => [r.source_hash, r.text]));
      for (const h of part) for (const s of byHash.get(h) ?? []) memo.set(`${lang}:${s}`, found.get(h) ?? null);
    }));
  }
  const out = new Map<string, string>();
  for (const s of wanted) {
    const t = memo.get(`${lang}:${s}`);
    if (t) out.set(s, t);
  }
  return out;
}

/**
 * Russian texts for a data loader: null on the Hebrew and English sites, otherwise a map of
 * the sources that have a translation. The loaders call it themselves, so every page that
 * shows their data gets Russian without passing a locale around. API routes, which have no
 * page language of their own, pass the `lang` they were asked for.
 */
export async function getRuMap(sources: () => (string | null | undefined)[], locale?: string): Promise<Map<string, string> | null> {
  if ((locale ?? await getHostLocale().catch(() => 'he')) !== 'ru') return null;
  return getTranslations('ru', sources());
}

const HEBREW = /[\u05D0-\u05EA]/;
const CYRILLIC = /[\u0400-\u04FF]/;

/**
 * Which language a user wrote in. Hebrew wins in mixed text (a Hebrew review quoting Russian).
 * 'en' means any text in another script, so a Spanish review is 'en' too.
 */
export function writtenIn(text: string): 'he' | 'ru' | 'en' {
  return HEBREW.test(text) ? 'he' : CYRILLIC.test(text) ? 'ru' : 'en';
}

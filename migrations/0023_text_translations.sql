-- Translations of stored content, one row per (target language, source text). Keyed by the
-- source text, so one translation serves every row that repeats it, and editing the source
-- makes its old translation stop matching instead of showing something stale.
-- Written by scripts/ru/apply.mjs. No row = not translated yet (scripts/ru/pending.mjs lists them).
CREATE TABLE IF NOT EXISTS text_translations (
  lang        TEXT NOT NULL,              -- target language: 'ru', or 'he' for texts written in Russian
  source_hash TEXT NOT NULL,              -- SHA-1 of the trimmed source text (hex)
  source      TEXT NOT NULL,
  text        TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (lang, source_hash)
);

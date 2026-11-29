-- Applied to production D1 on 2026-11-29 (do not re-run; ALTER ADD COLUMN is not idempotent).
-- English translations of Israeli content for en.carissues.co.il, filled by
-- /api/cron/translate-il-content. NULL means not translated yet: the English site
-- leaves that notice / those chips out rather than show Hebrew.
ALTER TABLE recalls_il ADD COLUMN fault_description_en TEXT;
ALTER TABLE expert_reviews ADD COLUMN chips_json_en TEXT;

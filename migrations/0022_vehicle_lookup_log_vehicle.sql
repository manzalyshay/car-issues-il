-- Applied to production D1 on 2026-12-02 (do not re-run).
-- Car details returned by each plate search (see /api/vehicle-lookup/log). NULL when the
-- plate was not found, the registry did not answer, or the row predates this migration.
-- Same 90-day retention as the rest of the row. ALTER ADD COLUMN is not idempotent.
ALTER TABLE vehicle_lookup_log ADD COLUMN vehicle_make TEXT;
ALTER TABLE vehicle_lookup_log ADD COLUMN vehicle_model TEXT;
ALTER TABLE vehicle_lookup_log ADD COLUMN vehicle_year INTEGER;
ALTER TABLE vehicle_lookup_log ADD COLUMN vehicle_json TEXT;

-- Parallel-import list prices are what a parallel importer registered with the Ministry of Transport for a
-- new car; they are not what buyers pay and skew the used-value estimate and the "from" price. Applied
-- 2026-12-19 with Shay's approval.
-- 1) govpar-* trims keep price_ils for reference but lose price_source, so the site treats them as unpriced.
-- 2) expert_reviews curated "last price in Israel" taken from a parallel importer (10 models: born, kuga, i20,
--    cerato, eqc, glb, leaf, kadjar, prius, passat) is removed; status_note stays. mazda2 is official, untouched.
-- ROLLBACK: scripts/data-changes/2026-12-19-remove-parallel-import-prices.rollback.sql
UPDATE car_trims SET price_source = NULL WHERE id LIKE 'govpar-%';
UPDATE expert_reviews SET model_data_json = json_remove(model_data_json, '$.price_from_ils', '$.price_year', '$.price_note') WHERE json_extract(model_data_json, '$.price_note') LIKE '%יבוא מקביל%';

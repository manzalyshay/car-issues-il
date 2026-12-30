-- Pilot: median asking prices from Facebook listings, 7 model years with 10+ listings each.
-- Prepared 2026-12-30. NOT APPLIED - awaiting shay's approval. Run migrations/0024_used_price_stats.sql first.
-- Source: summary report supplied by shay (collected 2026-12-30, 100 km around Tel Aviv, rounded to 1,000 ILS).
-- The listings themselves were not supplied, so the figures were not checked against them.
--
-- ROLLBACK:
-- DELETE FROM used_price_stats WHERE source = 'facebook' AND collected_at = '2026-12-30';

INSERT INTO used_price_stats (make_slug, model_slug, year, ads, median_ils, p25_ils, p75_ils, source, collected_at) VALUES
  ('toyota',  'corolla', 2019, 11, 65000, 62000, 76000, 'facebook', '2026-12-30'),
  ('toyota',  'corolla', 2021, 14, 70000, 66000, 73000, 'facebook', '2026-12-30'),
  ('kia',     'picanto', 2016, 13, 26000, 24000, 29000, 'facebook', '2026-12-30'),
  ('kia',     'picanto', 2017, 13, 32000, 30000, 36000, 'facebook', '2026-12-30'),
  ('hyundai', 'i10',     2015, 17, 22000, 18000, 25000, 'facebook', '2026-12-30'),
  ('skoda',   'octavia', 2018, 14, 47000, 45000, 65000, 'facebook', '2026-12-30'),
  ('skoda',   'octavia', 2021, 14, 79000, 63000, 94000, 'facebook', '2026-12-30');

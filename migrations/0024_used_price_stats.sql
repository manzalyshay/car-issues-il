-- Median asking prices of used cars by model year, summarised from real listings.
-- Totals only: no listing, link, seller name, phone or ad text is stored here.
-- Rows under MIN_ADS listings (src/lib/usedPrices.ts) are never shown.
CREATE TABLE IF NOT EXISTS used_price_stats (
  make_slug    TEXT    NOT NULL,
  model_slug   TEXT    NOT NULL,
  year         INTEGER NOT NULL,
  ads          INTEGER NOT NULL,   -- listings behind the figures, after cleaning
  median_ils   INTEGER NOT NULL,
  p25_ils      INTEGER NOT NULL,
  p75_ils      INTEGER NOT NULL,
  source       TEXT    NOT NULL,   -- 'facebook'
  collected_at TEXT    NOT NULL,   -- YYYY-MM-DD
  PRIMARY KEY (make_slug, model_slug, year)
);

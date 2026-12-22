-- Known issues for Chinese-brand models sold in Israel. Prepared 2026-12-16 at Shay's request;
-- NOT APPLIED - awaiting his review and explicit approval before running against the live D1 database.
--
-- Chinese brands are not sold in the US, so NHTSA has nothing on them, and the Israeli recall table
-- (recalls_il) holds no Chery, BYD, Omoda, Xpeng, Leapmotor or Deepal recall at all. What is here:
--   * Recalls issued abroad (Australia, China), as reported by CarExpert, CarsGuide and CarNewsChina.
--     Titles say "Recall In <country>": Israeli cars may or may not be covered (check with the importer).
--     ids start with "recall-"; the page names these as recalls abroad.
--     Recalls already in recalls_il were left out (Jaecoo 7 wiring-harness stall, MG3 seat, MG HS/EHS earth).
--   * One owner survey: What Car? Reliability Survey (UK), Jaecoo 7 - the only Chinese model in Israel
--     with a model-level owner fault breakdown.
--   * One test finding: CarExpert, MG3 Hybrid+ power loss once the hybrid battery is depleted.
-- Every source was read on 2026-12-16; the comment above each row gives the figures it states.
-- report_count stays NULL: no source counts owner complaints.
--
-- Not covered - no model-specific defect from a reputable source was found (searched Drive, CarExpert,
-- CarsGuide, What Car?, Which?, CarNewsChina): Jaecoo 5/8, Geely Geometry C/EX5/Starray, Xpeng G6/G9/P7
-- (G6 is in China's door-handle recall, remedy is warning labels only), BYD Sealion 6/Atto 2/Seal/
-- Sealion 7/Tang/Han, MG ZS/EHS/HS/S9/MG5, Chery Arrizo 8/Tiggo 9, Deepal S05/S07, Lynk & Co 01/02/08
-- (01 timing-belt recall seen only on one unverified German site), Omoda 7/9, Skywell ET5, Leapmotor
-- C10/T03, GAC AION Y, Xpeng X9/L03/P7+, and the models not yet on Israeli roads.
-- Unreadable: Drive (HTTP 403), What Car? used-review pages (402 paywall), Australian and UK government
-- recall registers (block automated reads).
--
-- Hebrew titles: src/lib/translateCache.ts (STATIC_TITLES_HE), same branch.

-- chery/omoda-fx
-- Chery FX = Omoda 5. CarExpert 12 Nov 2026: 7,285 AU cars built 11 Jan-31 Dec 2023; 53,882 in a separate China recall.
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('recall-chery-omoda-fx-1-rear-axle-weld', 'chery', 'omoda-fx', NULL, 'Rear Axle Weld May Crack Or Tear (Recall In Australia And China, 2023 Builds)', 'suspension', 1, NULL, NULL, NULL, 'carexpert', 'https://www.carexpert.com.au/car-news/chery-omoda-5-recall-to-fix-detaching-rear-axle-expands-to-australia', '2026-12-16 09:00:00');
-- CarExpert 9 Feb 2024: 5,901 AU cars, "the bolt securing the brake pipe union may not have been tightened sufficiently".
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('recall-chery-omoda-fx-2-brake-pipe-bolt', 'chery', 'omoda-fx', NULL, 'Brake Pipe Bolt May Be Loose, Brake Fluid Can Leak (Recall In Australia, 2022-2023)', 'brakes', 2, NULL, NULL, NULL, 'carexpert', 'https://www.carexpert.com.au/car-news/chery-omoda-5-recalled', '2026-12-16 09:00:00');

-- chery/tiggo8
-- CarsGuide 24 Jun 2026: 5,556 AU Tiggo 8, MY2023-2026, "the brake pipe may chafe against the engine and become damaged".
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('recall-chery-tiggo8-1-brake-pipe-chafe', 'chery', 'tiggo8', NULL, 'Brake Pipe May Chafe Against The Engine (Recall In Australia, 2023-2026)', 'brakes', 1, NULL, NULL, NULL, 'carsguide', 'https://www.carsguide.com.au/chery/tiggo-8/problems', '2026-12-16 09:00:00');

-- chery/tiggo4
-- CarsGuide Q&A 27 Mar 2026: almost 2,000 2024 Tiggo 4s; country not stated (AU site).
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('recall-chery-tiggo4-1-aeb-alarm', 'chery', 'tiggo4', NULL, 'AEB Warning Alarm May Not Sound (Recall, 2024 Builds)', 'driver-assist', 1, NULL, NULL, NULL, 'carsguide', 'https://www.carsguide.com.au/chery/tiggo-4/problems', '2026-12-16 09:00:00');

-- chery/tiggo7
-- CarNewsChina 25 Jan 2026: SAMR recall S2026M0007V, 1,108 Tiggo 7 1.6T / Jaecoo J7 built 1 Apr-8 Dec 2025. Jaecoo 7 left out: its stall recall is already in recalls_il.
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('recall-chery-tiggo7-1-ecu-harness', 'chery', 'tiggo7', NULL, 'ECU Wiring Harness May Chafe And Stall The Engine (Recall In China, 1.6T, 2025 Builds)', 'powertrain', 1, NULL, NULL, NULL, 'carnewschina', 'https://carnewschina.com/2026/01/25/chery-recalls-jaecoo-j7-and-tiggo-7-suvs-over-potential-stalling-risk-in-china/', '2026-12-16 09:00:00');

-- jaecoo/jaecoo7
-- What Car? Reliability Survey (updated 30 Sep 2026), Jaecoo 7 (2024-present): rating 71.9%, 30% had a fault.
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('whatcar-jaecoo-jaecoo7-1-electrics', 'jaecoo', 'jaecoo7', NULL, 'Non-Engine Electrical Faults (17% Of Cars In What Car? Survey)', 'electrical', 1, NULL, NULL, NULL, 'whatcar', 'https://www.whatcar.com/news/most-reliable-cars/n27337', '2026-12-16 09:00:00');
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('whatcar-jaecoo-jaecoo7-2-infotainment', 'jaecoo', 'jaecoo7', NULL, 'Infotainment And Sat-Nav Faults (13% Of Cars In What Car? Survey)', 'electrical', 2, NULL, NULL, NULL, 'whatcar', 'https://www.whatcar.com/news/most-reliable-cars/n27337', '2026-12-16 09:00:00');
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('whatcar-jaecoo-jaecoo7-3-bodywork', 'jaecoo', 'jaecoo7', NULL, 'Bodywork Faults (13% Of Cars In What Car? Survey)', 'body', 3, NULL, NULL, NULL, 'whatcar', 'https://www.whatcar.com/news/most-reliable-cars/n27337', '2026-12-16 09:00:00');
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('whatcar-jaecoo-jaecoo7-4-repair-waits', 'jaecoo', 'jaecoo7', NULL, 'Long Repair Waits: 65% Of Faulty Cars Off The Road Over A Week', 'other', 4, NULL, NULL, NULL, 'whatcar', 'https://www.whatcar.com/news/most-reliable-cars/n27337', '2026-12-16 09:00:00');

-- mg/mg3
-- CarExpert 29 Apr 2025, own testing (not a recall): could not reach 60km/h on a steep grade once depleted. MG3 seat recall already in recalls_il.
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('carexpert-mg-mg3-1-hybrid-power-loss', 'mg', 'mg3', NULL, 'Hybrid+: Power Drops Sharply When The Hybrid Battery Runs Low', 'powertrain', 1, NULL, NULL, NULL, 'carexpert', 'https://www.carexpert.com.au/car-news/mg-3-hybrid-to-miss-out-on-fix-for-performance-issue', '2026-12-16 09:00:00');

-- byd/atto3
-- CarExpert 30 Sep 2024: SAMR recall of 96,714 Yuan Plus (Atto 3) and Dolphin, CEPS controller board microcracks; does not apply to Australia.
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('recall-byd-atto3-1-steering-unit-fire', 'byd', 'atto3', NULL, 'Steering Control Unit May Crack And Catch Fire (Recall In China, Nov 2022-Dec 2023 Builds)', 'steering', 1, NULL, NULL, NULL, 'carexpert', 'https://www.carexpert.com.au/car-news/byd-atto-3-dolphin-recalled-due-to-fire-risk-australian-impact-unknown', '2026-12-16 09:00:00');

-- byd/dolphin
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('recall-byd-dolphin-1-steering-unit-fire', 'byd', 'dolphin', NULL, 'Steering Control Unit May Crack And Catch Fire (Recall In China, Nov 2022-Dec 2023 Builds)', 'steering', 1, NULL, NULL, NULL, 'carexpert', 'https://www.carexpert.com.au/car-news/byd-atto-3-dolphin-recalled-due-to-fire-risk-australian-impact-unknown', '2026-12-16 09:00:00');

-- maxus/mifa9
-- Sold in Australia as LDV. CarExpert (Dec 2026): 1,096 Mifa + 37 Mifa 9 delivered 2022-2026.
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('recall-maxus-mifa9-1-ac-resistor-fire', 'maxus', 'mifa9', NULL, 'A/C Fan Resistor Connector May Overheat, Fire Risk (Recall In Australia)', 'electrical', 1, NULL, NULL, NULL, 'carexpert', 'https://www.carexpert.com.au/car-news/ldv-mifa-and-mifa-9-recalled-for-fire-risk', '2026-12-16 09:00:00');
-- CarExpert 13 Mar 2026: 1,133 Mifa/Mifa 9 produced 2022-2025, EPS worm wheel insufficiently lubricated.
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('recall-maxus-mifa9-2-steering-lubrication', 'maxus', 'mifa9', NULL, 'Sudden Heavy Steering From Under-Lubricated Power Steering (Recall In Australia, 2022-2025)', 'steering', 2, NULL, NULL, NULL, 'carexpert', 'https://www.carexpert.com.au/car-news/ldv-mifa-and-mifa-9-recalled', '2026-12-16 09:00:00');

-- maxus/edeliver9
-- CarsGuide 24 Feb 2026: 4,027 Deliver 9/eDeliver 9, MY2024-2026, airbag control unit software too sensitive.
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('recall-maxus-edeliver9-1-airbags', 'maxus', 'edeliver9', NULL, 'Airbags May Deploy Unexpectedly While Driving (Recall In Australia, 2024-2026)', 'airbags', 1, NULL, NULL, NULL, 'carsguide', 'https://www.carsguide.com.au/car-news/thousands-with-unsafe-airbags-ldv-deliver-9-and-edeliver-9-vans-from-recent-model-years', '2026-12-16 09:00:00');

-- ROLLBACK:
DELETE FROM known_issues WHERE scraped_at = '2026-12-16 09:00:00';

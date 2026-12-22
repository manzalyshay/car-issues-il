-- EV-specific known issues for electric models sold in Israel. Prepared 2026-12-15 at Shay's request;
-- NOT APPLIED - awaiting his review and explicit approval before running against the live D1 database.
--
-- Every row has a source that was read in full on 2026-12-15. Nothing is estimated: report_count is
-- set only where the source gives a count; avg_cost_usd and avg_mileage stay NULL (no source gives them).
--
-- NHTSA rows (US owner complaints, api.nhtsa.gov complaintsByVehicle, all model years and every NHTSA
-- name variant, de-duplicated by ODI number): report_count = complaints whose narrative matches the
-- fault, checked against random samples of the matched narratives.
--   Tesla Model 3: 4,476 complaints (MY2017-2026). Tesla Model Y: 4,016 (MY2020-2025).
--   Hyundai Ioniq 5: 1,395 (MY2022-2026).
-- Themes under ~20 complaints were left out (touchscreen/MCU, Ioniq 5 charge-port overheating).
-- nhtsa.gov blocks automated fetches from the build machine (HTTP 403); the source_url pages are the
-- standard public NHTSA vehicle pages - click-check before applying.
--
-- Which? rows: "Revealed: the surprising fault affecting new hybrids and EVs", 29 May 2026 (survey of
-- 63,334 UK owners, Apr-Jun 2025, cars aged 0-4): Ioniq 5 27.3%, Kia EV6 18.8%, Kona Electric 16.7%
-- had a flat or failed 12V battery. "MG responds to reports of lane-assist concerns from MG4 owners",
-- 28 Jul 2024.
-- What Car? rows: used-review reliability pages, MG4 (updated 29 Apr 2026) and Skoda Enyaq (updated
-- 29 Oct 2025).
--
-- Not covered - no reputable source could be read: BYD Atto 3/Dolphin/Seal, Geely Geometry C/EX5,
-- Xpeng G6/G9/P7, Deepal S05/S07, Lynk & Co 02, Skywell ET5, Leapmotor C10, Mercedes EQA (What Car?
-- paywalled), Toyota bZ4X (only 37 NHTSA complaints in total). Atto 3 12V-battery reports exist only
-- on owner forums (carsforum.co.il blocks automated reads).
--
-- Hebrew titles: src/lib/translateCache.ts (STATIC_TITLES_HE), same branch.

-- tesla/model-3
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('nhtsa-tesla-model-3-1-phantom-braking', 'tesla', 'model-3', NULL, 'Phantom Braking On Cruise Control/Autopilot', 'driver-assist', 1, 837, NULL, NULL, 'nhtsa', 'https://www.nhtsa.gov/vehicle/2022/TESLA/MODEL%203', '2026-12-15 16:00:00');
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('nhtsa-tesla-model-3-2-front-control-arms', 'tesla', 'model-3', NULL, 'Front Suspension Control Arm Wear/Failure', 'suspension', 2, 265, NULL, NULL, 'nhtsa', 'https://www.nhtsa.gov/vehicle/2022/TESLA/MODEL%203', '2026-12-15 16:00:00');
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('nhtsa-tesla-model-3-3-steering-assist', 'tesla', 'model-3', NULL, 'Steering Assist Reduced/Lost While Driving', 'steering', 3, 70, NULL, NULL, 'nhtsa', 'https://www.nhtsa.gov/vehicle/2022/TESLA/MODEL%203', '2026-12-15 16:00:00');

-- tesla/model-y
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('nhtsa-tesla-model-y-1-phantom-braking', 'tesla', 'model-y', NULL, 'Phantom Braking On Cruise Control/Autopilot', 'driver-assist', 1, 825, NULL, NULL, 'nhtsa', 'https://www.nhtsa.gov/vehicle/2022/TESLA/MODEL%20Y', '2026-12-15 16:00:00');
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('nhtsa-tesla-model-y-2-front-control-arms', 'tesla', 'model-y', NULL, 'Front Suspension Control Arm Wear/Failure', 'suspension', 2, 244, NULL, NULL, 'nhtsa', 'https://www.nhtsa.gov/vehicle/2022/TESLA/MODEL%20Y', '2026-12-15 16:00:00');
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('nhtsa-tesla-model-y-3-steering-assist', 'tesla', 'model-y', NULL, 'Steering Assist Reduced/Lost While Driving', 'steering', 3, 94, NULL, NULL, 'nhtsa', 'https://www.nhtsa.gov/vehicle/2022/TESLA/MODEL%20Y', '2026-12-15 16:00:00');

-- hyundai/ioniq-5 (Which? independently: 27.3% of 0-4-year-old Ioniq 5s had a flat or failed 12V battery)
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('nhtsa-hyundai-ioniq-5-1-iccu-12v', 'hyundai', 'ioniq-5', NULL, 'ICCU Failure: 12V Battery Drains, Car Won''t Start Or Charge', 'electrical', 1, 869, NULL, NULL, 'nhtsa', 'https://www.nhtsa.gov/vehicle/2023/HYUNDAI/IONIQ%205', '2026-12-15 16:00:00');
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('nhtsa-hyundai-ioniq-5-2-loss-of-power', 'hyundai', 'ioniq-5', NULL, 'Sudden Loss Of Power While Driving (Reduced-Power Mode)', 'powertrain', 2, 202, NULL, NULL, 'nhtsa', 'https://www.nhtsa.gov/vehicle/2023/HYUNDAI/IONIQ%205', '2026-12-15 16:00:00');

-- kia/ev6
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('which-kia-ev6-1-12v-battery', 'kia', 'ev6', NULL, 'Flat Or Failed 12V Battery (18.8% Of Cars Aged 0-4)', 'electrical', 1, NULL, NULL, NULL, 'which', 'https://www.which.co.uk/news/article/revealed-the-surprising-fault-affecting-new-hybrids-and-evs-aWHWT7y2J77y', '2026-12-15 16:00:00');

-- hyundai/kona (mixed petrol/hybrid/EV model: the title names the Electric; ranks 1-3 are existing CarComplaints rows)
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('which-hyundai-kona-4-12v-battery-ev', 'hyundai', 'kona', NULL, 'Kona Electric: Flat Or Failed 12V Battery (16.7% Of Cars Aged 0-4)', 'electrical', 4, NULL, NULL, NULL, 'which', 'https://www.which.co.uk/news/article/revealed-the-surprising-fault-affecting-new-hybrids-and-evs-aWHWT7y2J77y', '2026-12-15 16:00:00');

-- mg/mg4
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('which-mg-mg4-1-lane-assist', 'mg', 'mg4', NULL, 'Lane Keep Assist Steers The Car Unexpectedly', 'driver-assist', 1, NULL, NULL, NULL, 'which', 'https://www.which.co.uk/news/article/mg-responds-to-reports-of-shocking-lane-assist-concerns-from-mg4-owners-a8rUj5d7sZrF', '2026-12-15 16:00:00');
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('whatcar-mg-mg4-2-electrics-software', 'mg', 'mg4', NULL, 'Electrical Faults, Software Glitches And Warning Lights', 'electrical', 2, NULL, NULL, NULL, 'whatcar', 'https://www.whatcar.com/mg-motor-uk/mg4/hatchback/used-review/n26329/reliability', '2026-12-15 16:00:00');

-- skoda/enyaq
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('whatcar-skoda-enyaq-1-warning-lights', 'skoda', 'enyaq', NULL, 'Warning Lights Without A Clear Cause', 'electrical', 1, NULL, NULL, NULL, 'whatcar', 'https://www.whatcar.com/skoda/enyaq/4x4/used-review/n25767/reliability', '2026-12-15 16:00:00');
INSERT INTO known_issues (id, make_slug, model_slug, model_year, title, category, rank, report_count, avg_cost_usd, avg_mileage, source, source_url, scraped_at) VALUES ('whatcar-skoda-enyaq-2-charging-infotainment', 'skoda', 'enyaq', NULL, 'Charging Issues And Infotainment Glitches', 'electrical', 2, NULL, NULL, NULL, 'whatcar', 'https://www.whatcar.com/skoda/enyaq/4x4/used-review/n25767/reliability', '2026-12-15 16:00:00');

-- ROLLBACK:
DELETE FROM known_issues WHERE scraped_at = '2026-12-15 16:00:00';

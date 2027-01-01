-- English text for Chinese models sold in Israel whose Israeli summary, pros and cons existed only in Hebrew.
-- NOT APPLIED. Run only after approval: npx wrangler d1 execute <db> --remote --file <this file>
-- Translated by hand from summary_he / local_summary_he / global_summary_he / pros / cons of the same rows
-- (D1, 2027-01-01). Prices are left out on purpose: the page shows the current list price itself.
-- Each row is changed only while its English is still empty, so nothing newer is overwritten.
--
-- ROLLBACK: UPDATE expert_reviews SET pros_en = NULL, cons_en = NULL, local_summary_en = NULL WHERE id IN (
--   '4f6680d5-a44e-4005-849b-c818a1a1281d', 'curated-geely-geometry-c-20261019', 'curated-jaecoo-jaecoo5-20261019', 'curated-chery-tiggo4-20261019', 'e1a4db90-7848-49bc-a7c9-1ce8167708ea', 'curated-mg-mg3-20261019', 'curated-mg-mgs9-20261019', 'curated-geely-starray-20261019', 'curated-byd-atto2-20261019', 'curated-geely-ex5-20261019', 'curated-deepal-s05-20261019', 'curated-chery-arrizo8-20261019', 'curated-lynk-co-02-20261019', 'curated-skywell-et5-20261019', 'curated-deepal-s07-20261019', 'ebd8bb1b-990c-4366-b42f-7143b1c6b3ec', '213e3942-dcf4-4a38-9636-e7bf159879af');

-- jaecoo/jaecoo7
UPDATE expert_reviews SET local_summary_en = 'Jaecoo''s compact SUV, on sale in Israel since 2024, with petrol, hybrid and plug-in hybrid versions. 5 stars in the Euro NCAP crash test (2025, plug-in version). The plug-in claims about 91 km of electric range; about 20 km/L was measured with an empty battery.',
  pros_en = '["Striking looks, rich equipment, many safety systems and a roomy, well-finished cabin", "Warranty and price"]',
  cons_en = '["Road manners, ride comfort and fuel consumption in the petrol version", "Climate controls are all in the touchscreen"]'
WHERE id = '4f6680d5-a44e-4005-849b-c818a1a1281d' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- geely/geometry-c
UPDATE expert_reviews SET local_summary_en = 'Geely''s first electric car in Israel (2021) and one of the brand''s best sellers here. Sold with 53 or 70 kWh batteries and a claimed consumption of 16.5 kWh/100 km. No Euro NCAP rating has been published.',
  pros_en = '["Good range at a competitive price", "Strong sales record in Israel", "8-year battery warranty"]',
  cons_en = '["Conservative interior and interface", "Not yet tested by Euro NCAP", "Average fast-charging speed"]'
WHERE id = 'curated-geely-geometry-c-20261019' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- jaecoo/jaecoo5
UPDATE expert_reviews SET local_summary_en = 'A small crossover on sale in Israel since 2025, in turbo-petrol and electric versions. Large for its class, with a 480-liter trunk. Claimed combined consumption is 14.3 km/L for the turbo-petrol; the electric version has a 58.9 kWh battery. No Euro NCAP rating has been published.',
  pros_en = '["Large body and trunk for the class", "Competitive starting price", "Choice of petrol or electric"]',
  cons_en = '["New brand in Israel with no local reliability record", "Not yet tested by Euro NCAP", "The dual-clutch gearbox can be less smooth in town"]'
WHERE id = 'curated-jaecoo-jaecoo5-20261019' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- chery/tiggo4
UPDATE expert_reviews SET local_summary_en = 'A small crossover sold in Israel as a petrol (Pro) and a hybrid (HEV). The petrol version is among the cheapest new crossovers in the country. Claimed combined consumption of the petrol version is 12.8 km/L. No Euro NCAP rating has been published.',
  pros_en = '["Very low starting price for a new crossover", "Choice of petrol or hybrid", "Well equipped for the price"]',
  cons_en = '["Relatively high fuel consumption in the petrol version", "Not yet tested by Euro NCAP", "Basic engine in the petrol version"]'
WHERE id = 'curated-chery-tiggo4-20261019' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- jaecoo/jaecoo8
UPDATE expert_reviews SET local_summary_en = 'A seven-seat plug-in hybrid SUV, on sale in Israel since November 2025. In real driving it covered 105-110 km on electricity alone (134 km claimed), and about 15-16 km/L in relaxed driving with an empty battery. Not tested by Euro NCAP as of October 2026.',
  pros_en = '["7 seats", "Strong performance for a plug-in hybrid", "Competitive price against European rivals"]',
  cons_en = '["Young brand", "Long-term durability is unknown"]'
WHERE id = 'e1a4db90-7848-49bc-a7c9-1ce8167708ea' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- mg/mg3
UPDATE expert_reviews SET local_summary_en = 'A small hybrid hatchback. The current generation (Hybrid+) is sold in Israel with a combined 194 hp and a 7-year manufacturer warranty; earlier generations were also sold here. 4 out of 5 stars in the Euro NCAP crash test (2025), with an unusual seat fault noted in the official report.',
  pros_en = '["Strong performance for the class (194 hp)", "7-year manufacturer warranty", "Competitive price for a full hybrid"]',
  cons_en = '["Only 4 stars in the crash test, with an unusual published seat fault", "Average trunk", "Basic materials on some surfaces"]'
WHERE id = 'curated-mg-mg3-20261019' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- mg/mgs9
UPDATE expert_reviews SET local_summary_en = 'A large seven-seat plug-in hybrid crossover, the biggest MG sold in Israel. Consumption and electric-range figures for Israel were not found in the sources checked. No Euro NCAP rating has been published.',
  pros_en = '["7 seats with a plug-in hybrid system", "Generous size for the class, per the importer", "Competitive price for 7 seats"]',
  cons_en = '["Not yet tested by Euro NCAP", "New model with no reliability record", "Resale value not yet proven"]'
WHERE id = 'curated-mg-mgs9-20261019' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- geely/starray
UPDATE expert_reviews SET local_summary_en = 'A plug-in hybrid crossover (EM-i) sold in Israel in PRO and TECH trims. It combines daily electric driving with a very long combined range. No Euro NCAP rating has been published.',
  pros_en = '["Combined range of up to 996 km", "Daily electric driving with petrol backup", "8-year battery warranty"]',
  cons_en = '["Young brand in Israel", "Not yet tested by Euro NCAP", "Resale value not yet proven"]'
WHERE id = 'curated-geely-starray-20261019' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- byd/atto2
UPDATE expert_reviews SET local_summary_en = 'A small electric crossover launched in Israel in November 2025, also sold as a plug-in hybrid (DM-i). No Euro NCAP crash rating has been published; its 5-star rating is for energy efficiency, not crash safety.',
  pros_en = '["Large trunk for the class (451 liters)", "Fast charging up to 155 kW", "Proven electric platform from the manufacturer"]',
  cons_en = '["Average claimed range for the battery size", "Not yet crash-tested by Euro NCAP", "The central screen menus take getting used to"]'
WHERE id = 'curated-byd-atto2-20261019' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- geely/ex5
UPDATE expert_reviews SET local_summary_en = 'A compact electric crossover on sale in Israel since May 2025, also marketed as the Geely E5. Claimed range is up to 475 km, with consumption of 15.8-16 kWh/100 km. 5 out of 5 stars in the Euro NCAP crash test (2025).',
  pros_en = '["5 stars in the Euro NCAP crash test", "Claimed range of up to 475 km", "8-year battery warranty"]',
  cons_en = '["Young Chinese brand in the Israeli market", "Fast charging is less proven than that of established rivals", "Resale value not yet proven"]'
WHERE id = 'curated-geely-ex5-20261019' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- deepal/s05
UPDATE expert_reviews SET local_summary_en = 'A compact crossover from Deepal, a Changan brand, launched in Israel in October 2025. Roomy for its class, with a large trunk, and available with all-wheel drive. No Euro NCAP rating has been published.',
  pros_en = '["Generous size and trunk for the class", "Competitive starting price", "Wide choice of versions, including all-wheel drive"]',
  cons_en = '["New brand in Israel (launched 2024-2025)", "Not yet tested by Euro NCAP", "Resale value not yet proven"]'
WHERE id = 'curated-deepal-s05-20261019' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- chery/arrizo8
UPDATE expert_reviews SET local_summary_en = 'Chery''s flagship sedan in Israel: a plug-in hybrid with a combined output of about 347 hp and a multi-link rear suspension. Exact consumption figures for Israel were not found in the sources checked. No Euro NCAP rating has been published.',
  pros_en = '["High combined output (about 347 hp)", "Rich luxury equipment at a competitive price", "Multi-link rear suspension"]',
  cons_en = '["The large-sedan class is shrinking", "Not yet tested by Euro NCAP", "Resale value not yet proven"]'
WHERE id = 'curated-chery-arrizo8-20261019' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- lynk-co/02
UPDATE expert_reviews SET local_summary_en = 'An electric crossover officially imported to Israel, a platform twin of the Zeekr X, with an emphasis on cabin materials and sound. 5 out of 5 stars in the Euro NCAP crash test (2025).',
  pros_en = '["5 stars in the Euro NCAP crash test", "High-quality materials and finish", "Advanced sound system in the top trim"]',
  cons_en = '["Relatively small trunk (350 liters)", "New brand in Israel", "Average range in some versions"]'
WHERE id = 'curated-lynk-co-02-20261019' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- skywell/et5
UPDATE expert_reviews SET local_summary_en = 'A midsize electric crossover, in Israel since late 2021 in small official-import numbers. For 2026 it got a larger 86 kWh battery and a lower price. Claimed range is about 489-500 km. No Euro NCAP rating has been published.',
  pros_en = '["Large battery and long range at a reduced price", "Roomy cabin with a flat rear floor", "Household power socket in the car"]',
  cons_en = '["Small brand with a limited service network", "Not yet tested by Euro NCAP", "Relatively high electricity consumption"]'
WHERE id = 'curated-skywell-et5-20261019' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- deepal/s07
UPDATE expert_reviews SET local_summary_en = 'A midsize electric crossover with a near-coupe shape, Deepal''s first model in Israel (December 2024). Claimed range is 475 km; a local road test measured about 300 km. Rated by Euro NCAP (2024).',
  pros_en = '["Premium design and a low drag coefficient", "Rich comfort and multimedia equipment", "Extra front trunk (125 liters)"]',
  cons_en = '["Real range below the claimed figure in local tests", "New brand in Israel", "Costs more than smaller Chinese rivals"]'
WHERE id = 'curated-deepal-s07-20261019' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- gac/aion-y
UPDATE expert_reviews SET local_summary_en = 'A compact electric crossover from GAC Aion. GAC was relaunched in Israel around September 2025. A theoretical range of 410 km from a 63 kWh battery. The model has not been crash-tested by Euro NCAP.',
  pros_en = '["Very roomy interior for the class", "Good performance from a strong electric motor, and a long warranty"]',
  cons_en = '["Clumsy user interface and a low safety score, which make it a niche model"]'
WHERE id = 'ebd8bb1b-990c-4366-b42f-7143b1c6b3ec' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

-- geely/monjaro
UPDATE expert_reviews SET local_summary_en = 'Geely''s midsize-to-large crossover, sold in Israel from the 2026 model year as a plug-in hybrid (EM-i). Built on the CMA platform that Geely shares with Volvo.'
WHERE id = '213e3942-dcf4-4a38-9636-e7bf159879af' AND local_summary_en IS NULL AND pros_en IS NULL AND cons_en IS NULL;

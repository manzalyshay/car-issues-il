# EV content gaps — carissues.co.il (December 2026)

Source: Search Console, `sc-domain:carissues.co.il`, 2026-09-15 → 2026-12-13, and the production D1 tables (read only).

## Where EVs stand

- Pages of the 83 models with Israeli electric versions got **133 clicks / 13,465 impressions**. That is 2.6% of the site's clicks (5,198) and 5.9% of its impressions (228,951). Their average position is 27.7.
- By page type: `/issues` pages do best (position 16, CTR 3.5%). Year pages are at position 22, trim pages at 32 and model hubs at 36.
- The head EV queries all land on `/cars/category/electric`, which ranks between 54 and 94:
  - "רכב חשמלי" at position 91
  - "רכבים חשמליים מומלצים" at 75
  - "רכב חשמלי זול" at 94
  - "כמה עולה רכב חשמלי" at 74
  - "רכבים חשמליים בישראל" at 62
- Range queries ("<model> טווח נסיעה") land on trim pages ranking 34–80, and those pages never showed the range.
- Some models get many impressions but almost no clicks:
  - Tesla Model X: 871 impressions at position 11, 0 clicks
  - BMW iX: 635 at position 20, 0 clicks
  - Polestar 2: 412 at position 12, 0 clicks
  - Tesla Model S: 389 at position 13
  - "פורשה חשמלית": 172 impressions at position 61

## Fixed in this branch (code only, no data writes)

1. **WLTP range and battery size are now read.** auto.co.il trims store them in `features` under `טווח נסיעה חשמלי WLTP (ק"מ)` and `קיבולת סוללה (קוט"ש)`. 979 of the 1,039 Israeli EV trims have both. `rowToTrimSpec` used to drop them, so range appeared nowhere on the site.
2. **Trim pages**:
   - Range, battery and kWh/100 km in the spec grid.
   - A "טווח נסיעה של …" section.
   - For EVs, the title and description lead with the range.
3. **Model pages**: a "מה טווח הנסיעה של …?" FAQ, which also goes into the FAQPage JSON-LD.
4. **Electric hub** (`/cars/category/electric`):
   - It now lists every model with Israeli EV trims. Before, it only listed models with `category='electric'`, which left out Geely EX5, Deepal S05/S07, Lynk & Co 02, Skywell ET5, BYD Atto 2, Mercedes EQA/EQE/EQS and the EV versions of Kona, Niro, 2008, etc.
   - New title: "רכבים חשמליים בישראל 2026 – מחירים, טווח נסיעה ובעיות".
   - An intro built from the data.
   - Three top-5 tables: cheapest, longest range, and most common on the road.
   - Four FAQs, with FAQPage and ItemList JSON-LD.
   - Each row shows the starting price and range.
5. Category page titles no longer end in "| CarIssues | CarIssues".

## Not done: needs a decision or a D1 write

- **Known issues are almost empty for EVs.** `known_issues` has rows for only 7 of the 110 EV models, all of them petrol-or-EV mixes or rarely bought EVs (Niro, Kona, Fiat 500/500e, Doblo, Macan, G80).
  - Correction: until this branch, `known_issues` was not shown on the model page or on `/issues` at all, only in the plate-lookup result and the brand summary. This branch adds a "reported faults" (תקלות מדווחות) section to the `/issues` view, with source and complaint count. Hebrew pages list only issues that have a Hebrew title in `STATIC_TITLES_HE`.
  - `scripts/data-changes/2026-12-15-add-ev-known-issues.sql` holds 14 rows for Model 3, Model Y, Ioniq 5, EV6, Kona Electric, MG4 and Enyaq, from NHTSA complaint counts, Which? and What Car?. It has a rollback and is **not applied**: it is a D1 write and needs approval.
  - Still missing: Atto 3, Geometry C, G6, Dolphin, EX5 and S05. There is no NHTSA data for these, and the UK sources are paywalled or have no fault list.
- **No DC charging data.** There is no column or `features` key for maximum DC kW or 10–80% charge time. A new column would be needed, plus a source.
- **Missing brands and models** (check that each is still imported, then add rows to D1):
  - Zeekr (X, 7X, 001)
  - Smart (#1, #3, #5). We already rank at positions 7–10 for "לינק אנד קו 02 או סמארט #1" with no Smart page.
  - Ford Mustang Mach-E. "ford mustang mach-e price" ranks at position 6, but only via a news item.
  - Others: VW ID.7 and ID.Buzz, Nissan Ariya, Renault Megane/Scenic E-Tech, Volvo EX40/EC40/EX90, Fiat 600e, Opel Frontera, Hyundai Inster, Kia EV4, BMW i5/iX2, Audi Q6 e-tron, Polestar 3/4 (Polestar 3 has no trims), Leapmotor B10, Xpeng G7/Mona, BYD Seal U EV.
- **Data quality:**
  - Leapmotor T03/C10 and GAC AION Y have no range.
  - `mini/cooper` and `mini/mini-electric` share the same EV trims (duplicate content).
  - EQC, EQS, Polestar 2, Cupra Born, ID.3 and AION S have no verified price.
  - Mercedes C-Class and GLA show 2026 EV trims (762 km / 657 km). These look like the new electric generation, but they should be checked.
- **Brand EV pages**: "סקודה חשמלית" (position 17), "אאודי חשמלית", "פורשה חשמלית" and "סיטרואן חשמלית" have no page that fits. A `/cars/<make>/electric` page or a hub filter would match them.

# Project: the most complete fault information for cars in Israel

Shay's goal (25 Dec 2026): the site should hold more information and more documented faults than anyone else,
including findings published elsewhere, credited with a link, the way outside road tests are shown.

## Where it stands (25 Dec 2026)

| | Models with documented faults | Share of the cars on Israeli roads |
|---|---|---|
| Before | 72 of 402 | 57% (2.23M of 3.90M) |
| Live since the 2026-12-25 batch | 83 of 402 | 60% |
| Live since the 2026-12-26 batch | 91 of 402 | 69% |
| Live since the 2026-12-27 batches | 111 of 402 | 80% |
| Live since the 2026-12-28 batches | 365 of 402 | 99% |

Milestones: 75% of the cars, then 90%, then at least 5 faults per covered model.

## Who comes first

Models without faults, by vehicles on the road in Israel (`car_models.active_vehicles_il`). Search Console
impressions of the model's `/issues` page break ties. Top of the list on 25 Dec 2026: Kia Niro, Mazda2, Hyundai Ioniq,
Suzuki SX4, Citroen Berlingo, Subaru XV, Chevrolet Spark, VW Golf, Toyota Land Cruiser, Seat Arona, Renault Megane,
Toyota Hilux, Isuzu D-Max, Hyundai Venue, Nissan Juke, Suzuki Vitara, Peugeot 3008, Toyota Prius, Honda Jazz.

```sql
SELECT m.make_slug, m.slug, m.active_vehicles_il FROM car_models m
WHERE NOT EXISTS (SELECT 1 FROM known_issues k WHERE k.make_slug = m.make_slug AND k.model_slug = m.slug
                  AND k.source <> 'carcomplaints')
ORDER BY m.active_vehicles_il DESC LIMIT 20;
```

## Rules for every fault

1. **Read the source itself.** A search snippet is not a source. No source, no fault: leave the model out and say so.
2. **Right car.** Compare with the Israeli rows of `car_trims` (`is_israel = 1`): engine, gearbox, years. Leave out faults
   of engines or gearboxes not sold here, and cars that only share the name.
3. **Years in the title, always**, clipped to the years sold here; engine or gearbox too when the source names one.
   The year filter reads them from the English title (`src/lib/issueYears.ts`).
4. **Credit and link.** Write the finding in our own words. Never copy sentences, photos or tables. Each row carries
   `source` and `source_url`; a new source needs a label in `knownIssueSourceLabel` and, for car press, a place in
   `hasTest` in `KnownIssuesSection.tsx`.
5. **Respect blocks.** If a site refuses automated reading (403, captcha, or robots.txt naming Claude), use another source.
   Not allowed: car-recalls.eu, carwiki.de, cnevpost.com, daihatsu-club.net, australiancar.reviews,
   carsforum.co.il, autolyze.co.il, kalcar.co.il. For European recalls use
   the official EU Safety Gate weekly reports (source `safetygate`), matched by case number, model and production dates.
6. **Owner complaints** (NHTSA): read samples before stating a pattern; keep `report_count` NULL unless counted properly.
7. **Recalls abroad** get an id starting with `recall-`, which adds the check-by-VIN note.
8. **Hebrew title** by hand in `STATIC_TITLES_HE`; without it the Hebrew page hides the fault.

Sources that worked: zr.ru, What Car?, Auto Express, Autocar, CarExpert, NHTSA, ADAC, Canberra Times, autokatalog.pl.

**Source order (Shay, 26 Dec 2026):** Israeli and English sources first. Then Russian and French, to fill what the first
two do not cover. The aim is documented faults, so existing Russian-sourced rows stay.
L'argus (largus.fr) buying guides list faults with production dates.
Israeli pages that can be read: thecar.co.il, ynet.co.il, walla.co.il, icar.co.il. auto.co.il and calcalist.co.il refuse
automated reading. Shay (26 Dec 2026) is fine with linking to auto.co.il; a row resting only on a search excerpt says so in
its SQL comment. ice.co.il can be read too (class actions). carsforum.co.il is still never read automatically: rows with source
`carsforum` rest on lists Shay supplies, need a model year, and say "One Owner Reports" in the title when one owner wrote it.
Recalls published in Israel do not get the `recall-` id prefix (that note is about recalls abroad).

## Models left without faults (28 Dec 2026)

No source that can be read and that fits the cars sold here was found for these 37 models, mostly new Chinese ones:
jaecoo/jaecoo5, mg/mgs9, geely/starray, daihatsu/terios, byd/atto2, deepal/s05, lynk-co/02, omoda/omoda7, kgm/torres, xpeng/p7, byd/sealion7, byd/tang, gac/aion-y, xpeng/p7plus, kia/cerato, byd/han, volkswagen/tayron, xpeng/l03, xpeng/x9, mitsubishi/pajero-sport, chery/arrizo6, geely/monjaro, lynk-co/05, haval/jolion, haval/h6, isuzu/mu-x, jetour/dashing, jetour/t2, jetour/x90plus, gac/emkoo, gac/gs4, gac/aion-s, changan/unit, changan/lamore, changan/eado-plus, maxus/t60, byd/sealion5.
The recalls found for Kia Cerato, VW Tayron and Mitsubishi Pajero Sport cover cars built in other years than those sold here.

## How a batch ships

1. SQL file in `scripts/data-changes/` (header, a comment per row saying what the source states, rollback line,
   "NOT APPLIED"), Hebrew titles, `npm test`. Example: `2026-12-25-add-indexed-model-known-issues.sql`.
2. Push to a `claude/issues-<date>` branch and give Shay a short list per model with sources.
3. **Only after Shay approves:** code to main first, then the SQL on production D1.
4. Update the table above.

## Later, each needs Shay's go-ahead

- Date the live faults whose titles state no years (27 rows on 25 Dec 2026).
- Repair cost next to a fault, where `repair_costs` has one.
- What to check before buying, per model, from the documented faults.

## How the faults tab is laid out

- Faults are grouped by car system from `known_issues.category` (`src/lib/issueDisplay.ts`). A category not listed there shows under "Other faults", so give new rows one of the listed categories.
- The last brackets of a title, when they hold a 20xx year, are shown as the years column. "One Owner Reports" becomes a tag.
- Order inside a group: newest cars first, then faults without years, then single-owner reports.

## When a deploy fails on fonts

The build downloads its fonts from Google. If it stops with "next/font/google queries have exactly one entry", the download failed, not our code (4 of the last 50 deploys). The deploy retries the build up to 3 times for this error only. If all 3 fail, run the deploy again. Do not apply the prepared SQL until a deploy succeeds: the Hebrew titles must be live first.

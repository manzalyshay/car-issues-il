# 2026-11-23: Motorcycles (/motorcycles)

New D1 tables `moto_makes` (15 rows) and `moto_models` (74 rows), created with
`migrations/0020_motorcycles.sql` and filled by `scripts/moto/seed.py` from
`scripts/moto/models.json` plus fleet counts from `scripts/moto/fleet.py`.

- Source of models and counts: Ministry of Transport two-wheeler registry on data.gov.il
  (resource bf9df4e2-d90d-4c0a-a400-19e15af8e95f, 193,913 vehicles). The registry names most
  models by factory code (Honda "NF13", Yamaha "SH14"); codes were matched to models by engine
  size, tyre sizes, VIN prefix and production years. The 74 models cover 118,592 vehicles (61%).
- The registry renamed SYM ("סאן יאנג" -> "אס ווי אמ") and Kymco ("קואנג יאנג" -> "קימקו");
  both names are matched.
- Counts that run low: Yamaha MT-07 / MT-09 only count rows that name the MT, because the
  700/900 platform codes are shared with Tracer and XSR.
- Recalls: each model lists regex patterns on `recalls_il.degem` (`recall_patterns`), e.g.
  Honda "ADV750" = X-ADV, "NSS750" = Forza 750, "CRF1100" = Africa Twin.
- Reviews / follows for a bike are stored in `reviews` / `model_follows` under make key
  `moto-<make>` (src/lib/motoKeys.ts) so car queries never see them.

Not mapped yet (largest groups): SYM XHB3, XEA3, TE30, LJ30W, LY30, FDA12, Honda Italy MF14/MF16,
Talaria TL6000GY, Yamaha RM/RN platform codes. Run `fleet.py` for the full list (unmatched.txt).

Rollback:

```sql
DROP TABLE moto_models;
DROP TABLE moto_makes;
```

## 2026-11-24: photos, 3D models and AI summaries

All stored in the existing car tables under make key `moto-<make>`:

- `car_images`: 224 Wikimedia Commons photos for 57 models (`scripts/moto/images.py`), every one checked by eye on
  contact sheets. Rejected: old generations sharing a name (1960s Vespa Sprint/Primavera, 1970s Kawasaki Z650/Z900,
  1990s Africa Twin, CB600/900 Hornet), other variants (Tracer, Z900RS, Joyride 16, Cruisym 400), police/ambulance
  bikes, group shots, close-ups and parts. `moto_models.leading_image_url` = the main photo.
  Second pass (the Commons API was rate-limiting this machine, so Commons category and search pages were read
  directly): 33 more photos for 13 models (PCX, NMAX, Tricity 125/300, Forza 125, XMAX 125, Joyride, Joymax Z, Movie,
  AK 550, 390 Adventure, X-Evo, CFMOTO 700MT); licences read from each file's Licensing section. PCX and NMAX
  photos include the 160/155 versions, which share the 125's body. 257 photos for 70 of 74 models in all; none on
  Commons for Sur-Ron Ultra Bee, XMAX 400, CFMOTO 450MT and 800MT.
- `car_3d_models`: 15 Sketchfab models (`scripts/moto/models3d.py`), checked by eye; skipped riders, untextured
  scans, parts and anything over ~1.2M faces (X-ADV, 390 Duke and Vespa Sprint candidates were 1.5-2.3M).
- `expert_reviews`: 48 Hebrew AI summaries (year NULL), written from MCN (motorcyclenews.com) expert road tests and
  963 owners' reviews collected by `scripts/moto/mcn.py`; text in `scripts/moto/summaries.json`, loaded by
  `scripts/moto/load_summaries.py`. Each row keeps the MCN source links, owner/expert ratings and per-area scores
  (`model_data_json`). Reviews MCN filed under the wrong bike (e.g. a Transalp on the X-ADV page) are dropped.

Rollback:

```sql
DELETE FROM car_images WHERE make_slug LIKE 'moto-%';
DELETE FROM car_3d_models WHERE make_slug LIKE 'moto-%';
DELETE FROM expert_reviews WHERE make_slug LIKE 'moto-%';
UPDATE moto_models SET leading_image_url = NULL;
```

## US recalls (NHTSA), 2026-11-25

- 73 US recall campaigns added to `recalls_cache` (make `moto-<make>`), linked to 28 bikes through
  80 `recalls_cache_models` rows. Source: NHTSA `recallsByVehicle`, by the US names in
  `scripts/moto/nhtsa_map.json` (only the same bike: MT-07 = FZ-07, MT-09 = FZ-09, 800MT = Ibex 800),
  for the model years the site covers. Fetched with `scripts/moto/nhtsa.py`, raw data in
  `scripts/moto/nhtsa_recalls.json`.
- Hebrew text written by Claude from NHTSA's English (`scripts/moto/nhtsa_he.json`); English kept in the `_en` columns.
- Left out: 06V104000 and 18V830000 and 20V165000 (bikes never reached owners), 20E013000 (accessory
  duplicate of 20V166000), 08E052000 (aftermarket brake lever).
- Loaded with `scripts/moto/load_nhtsa.py` (`INSERT ... ON CONFLICT DO NOTHING`).

Rollback:
```sql
DELETE FROM recalls_cache_models WHERE make LIKE 'moto-%';
DELETE FROM recalls_cache WHERE make LIKE 'moto-%';
```

## 2026-12-28: more registry codes matched, 12 new bikes, Talaria (NOT APPLIED)

SQL: `scripts/data-changes/2026-12-28-moto-registry-matches.sql` (rollback:
`2026-12-28-moto-registry-matches-rollback.sql`), then `2026-12-28-moto-photos.sql` (rollback in its header).
Built from a fresh registry download (194,564 two-wheelers): matched rows 131,649, up from 118,768.
`seed.py` now upserts instead of DELETE + INSERT, so re-running it keeps `leading_image_url`
(the old SQL would have wiped all 70 main photos). `fleet.py` can also match by VIN prefix (`vins`),
for factory codes shared by several bikes. Both SQL files were run on a copy of the D1 rows; the rollback
restores them exactly.

Sources for the codes: Louis bike database (type codes per model), owner manuals (SYM type codes),
sibling registry rows with the same VIN prefix that name the bike, and engine size / tyre sizes / years.

Codes added to existing bikes:
- Honda PCX 125: JF83 and WW125* (JF47/JF57/JF64, Louis "PCX 125 JF64-JF83"). Vision 110: JF67 (rows named NSC110).
  Forza 125: JF69. CB500X: PC59 (rows named CB500XAH). X-ADV: ADV750H (VIN RC95). Africa Twin: CRF1000 / SD04 / SD06
  (the 2016-19 CRF1000L, same nameplate).
- Yamaha MT-07: RM17, RM18, RM33, RM34 (Louis "MT-07 Euro 5 RM33-34"). MT-09: RN69, RN87 (Louis), and RN43 by VIN
  JYARN435 / JYARN43T. The MT-07 / MT-09 name patterns now skip "TRACER" rows, which they used to count.
- SYM Joyride: LJ30W / LJ = Joyride 300 (278 cc, 110/70-16 front), trim 300 added.
- Kawasaki Z900 ("Z900 ABS"), Versys 650 ("VERSYS 650 ABS"), Versys 1000 (KLZ1000). KTM 390 Adventure: JGJ40.

New bikes (counts as of 2026-12-28):
- Honda Forza 250 (MF14, MF16; Italy-built, sold here as 250, walla.co.il review) 989; Rebel 500 (PC56, CMX500) 400.
- Yamaha Tracer 9 / 900 (RN70 per Louis, RN57, RN43 by VIN JYARN438) 634; Tracer 7 / 700 (RM14, RM15, RM30, RM31,
  Louis) 919; YZF-R7 (RM39, RM40, Louis) 309; XMAX 250 (2007-17, rows named X-MAX 250) 891.
- SYM ADX (TE30 = ADX 300, Louis code TEA30; TE12 = ADX 125) 1,114; Jet X (XHB3, XH12; manual "XH12W Jet X") 929;
  Symphony (XBA3 rows named Symphony ST, AZ12W = Symphony SR per manual) 493.
- New brand Talaria (registry "תאלאריה"): Komodo (TL6000GY; Komodo is the TL6000, 21/18 wheels) 1,071;
  XXX (TL2500, VIN R73TL2E0) 472; Sting R MX4 (TL4000, VIN R73TL4E0, 19/19 wheels) 369.
  No logo, no recall make (none in recalls_il).

Photos: 28 Wikimedia Commons photos for 9 of the new bikes, checked by eye, CC BY / CC BY-SA. None usable for
XMAX 250 (Commons only has the 2017+ body), Talaria XXX and Sting R MX4 (the "Sting X" photo is another bike).
Still none on Commons for Sur-Ron Ultra Bee, XMAX 400, CFMOTO 450MT and 800MT. The Commons API and Openverse
rate-limited this machine, so category pages were read directly.

Not matched, not sure enough (largest groups): SYM XEA3 708 (maybe X-Pro 125), FDA12 573, LU 552 (399 cc, maybe
ADX TG 400), LY30 469, AEA3 221 (maybe Crox 125), FY12, HV12W VS125, Mio FSA2 / HU10W; Yamaha SEK8 (India, 125 cc),
RN83 / RN90 / RN99 (890 cc), RH12 / RH21 (R3 or MT-03 share the code); Husqvarna TE/FE (brand not on the site);
Honda PC62 / PC63 (CBR500R / CB500F, not on the site yet), SC84 (probably NT1100). Run `fleet.py` for the full list.

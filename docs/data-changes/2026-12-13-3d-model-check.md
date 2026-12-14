# 2026-12-13: scheduled 3D model check

Vehicle counts: refreshed by the il-fleet-counts workflow on 2026-12-13 (now 402 models).

Changes (car_3d_models):

| Car | Change | uid |
|---|---|---|
| audi/a7 (2019-, model page) | hidden: deleted on Sketchfab (API 404, three tries) | b0162d0493ad4f9aaa65d38c2aea55b5 |

The A7 model page and 2019+ year pages now show "Audi A7 Sportback 2018 55 TFSI" (8a045bc6d5744992828026d7ff78c735),
the same (C8) generation.

```sql
UPDATE car_3d_models SET hidden = 1, hidden_reason = 'deleted on Sketchfab (404) - 2026-12-13 check' WHERE make_slug = 'audi' AND model_slug = 'a7' AND sketchfab_uid = 'b0162d0493ad4f9aaa65d38c2aea55b5' AND hidden IS NOT 1;
```

Rollback: `UPDATE car_3d_models SET hidden = NULL, hidden_reason = NULL WHERE sketchfab_uid = 'b0162d0493ad4f9aaa65d38c2aea55b5';`

Kept (reviewed.json uids): geely/monjaro 71741774af5446aea92ffab7307afd01, 20.4 MB, just over the limit but the newest
and best Monjaro model; the 12.4 MB alternative is older and rougher. No Monjaros on the road yet.

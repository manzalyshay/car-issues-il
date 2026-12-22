# 2026-12-22: spell Jaecoo the way Israelis search for it

**Why:** Search Console (20 Nov – 19 Dec 2026) shows the brand is searched with an א: "גאקו 8" (313
impressions, position 7.7) and "גאקו 5" (256, position 8.6), plus dozens of "ג'אקו ..." searches. The
spelling the site used, "ג׳קו", got about 20 impressions in total. Same case as Pajero
(2026-11-05-pajero-hebrew-spelling.md). The Ministry of Transport registry also writes "גאקו".

**Change (one row, applied to production D1 on 2026-12-22):**

```sql
UPDATE car_makes SET name_he = 'ג׳אקו' WHERE slug = 'jaecoo' AND name_he = 'ג׳קו';
```

**Effect:** titles, headings, breadcrumbs and compare pages of all Jaecoo models. URLs don't change.

**Rollback:**

```sql
UPDATE car_makes SET name_he = 'ג׳קו' WHERE slug = 'jaecoo' AND name_he = 'ג׳אקו';
```

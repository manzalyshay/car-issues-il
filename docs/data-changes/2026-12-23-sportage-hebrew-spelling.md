# 2026-12-23: spell Sportage the way Israelis search for it

**Status:** applied to production D1 on 2026-12-23, approved by the owner.

**Why:** in Search Console (1 Oct – 21 Dec 2026) nearly all Hebrew searches for the model are written
"ספורטאז", with an א ("קיה ספורטאז תקלות נפוצות", "קיה ספורטאז 2020"). The spelling the site uses,
"ספורטז'", appears in only a handful. Same case as Pajero and Jaecoo.

**Change (one row, production D1):**

```sql
UPDATE car_models SET name_he = 'ספורטאז׳' WHERE make_slug = 'kia' AND slug = 'sportage' AND name_he = 'ספורטז''';
```

**Effect:** titles, headings, breadcrumbs and compare pages of the model. URLs don't change, and the
site search finds both spellings. The seed scripts are updated to match.

**Rollback:**

```sql
UPDATE car_models SET name_he = 'ספורטז''' WHERE make_slug = 'kia' AND slug = 'sportage' AND name_he = 'ספורטאז׳';
```

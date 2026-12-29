-- Four owner reports to take down. Approved by Shay and APPLIED 2026-12-28.
-- atto3: equipment, not a fault. kona: the price of a battery. ibiza: the garage called it normal.
-- clio: the owner's car was a 2013, not a year on the site; 2014-2019 was our assumption.
-- To restore: the rows are in 2026-12-28-add-israeli-owner-reports.sql.
DELETE FROM known_issues WHERE id IN ('carsforum-byd-atto3-751168', 'carsforum-hyundai-kona-731747', 'carsforum-seat-ibiza-746913', 'carsforum-renault-clio-621919');

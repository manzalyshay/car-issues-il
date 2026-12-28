-- Point the 10 live European recall rows at the official EU Safety Gate alert instead of car-recalls.eu,
-- whose robots.txt asks automated tools not to read it. Titles and years stay the same.
-- Prepared 2026-12-28. Applied to production D1 on 2026-12-28 after approval.
-- ROLLBACK: restore source 'carrecalls' and the source_url from the 2026-12-26 and 2026-12-27 files.

-- alert A12/00177/22: The impeller in the low-pressure fuel pump may become deformed causing fuel pomping failure. This may result in the engine no start and/or stall, increasing the
UPDATE known_issues SET source = 'safetygate', source_url = 'https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/10005403' WHERE id = 'recall-mazda-mazda2-c1-low-pressure-fuel-pump-can-fail' AND source = 'carrecalls';
-- alert A12/00429/23: The auxiliary battery terminal may be faulty. This can disable the power steering support. Moreover, the battery terminal can overheat at low speeds, increasing
UPDATE known_issues SET source = 'safetygate', source_url = 'https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/10007932' WHERE id = 'recall-toyota-hilux-d4-battery-terminal-can-overheat-and-cut' AND source = 'carrecalls';
-- alert A12/00391/21: Due to an error in the driver's airbag folding process, the heat shield may not move fully into position around the inflator when the airbag is activated.Conseq
UPDATE known_issues SET source = 'safetygate', source_url = 'https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/10003377' WHERE id = 'recall-nissan-juke-d6-driver-airbag-may-tear-when-it' AND source = 'carrecalls';
-- alert A12/01430/21: Due to a design change introducing an internal chamfer in the rear seat back lock button, the latch actuation rod can catch on this chamfer, preventing its upwa
UPDATE known_issues SET source = 'safetygate', source_url = 'https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/10004559' WHERE id = 'recall-nissan-juke-d7-rear-seat-back-may-not-lock' AND source = 'carrecalls';
-- alert A12/01906/24: The fuel pump impeller's defective molding can cause the impeller to have low density, which can lead to cracking. This can result in the impeller absorbing too
UPDATE known_issues SET source = 'safetygate', source_url = 'https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/10013403' WHERE id = 'recall-honda-jazz-d2-fuel-pump-can-stop-working-recall' AND source = 'carrecalls';
-- alert A12/01047/20: Due to improper adjustment of the assembling equipment, some springs were installed in the rear seat belt retractor locking mechanisms in a bent state. As a res
UPDATE known_issues SET source = 'safetygate', source_url = 'https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/10001677' WHERE id = 'recall-honda-jazz-d3-rear-seat-belt-may-not-lock' AND source = 'carrecalls';
-- alert A12/00482/20: The seams of the seat covers can be defective.This may impair the protective function of the side airbags, increasing the risk of injuries in the event of an ac
UPDATE known_issues SET source = 'safetygate', source_url = 'https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/10000888' WHERE id = 'recall-skoda-kamiq-d5-seat-cover-seams-can-hinder-the' AND source = 'carrecalls';
-- alert A12/00787/23: The airbag may deteriorate over time and if deployed, excessive internal pressure may cause the inflator body to burst and metal fragments could pass through th
UPDATE known_issues SET source = 'safetygate', source_url = 'https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/10008407' WHERE id = 'recall-skoda-rapid-d5w-driver-airbag-can-throw-metal-fragments' AND source = 'carrecalls';
-- alert SR/02865/25: If the front passenger airbag is deployed as a result of an accident, the gas generator housing may burst or components of the gas generator housing may come lo
UPDATE known_issues SET source = 'safetygate', source_url = 'https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/10095347' WHERE id = 'recall-volkswagen-polo-d5w-passenger-airbag-housing-can-burst-in' AND source = 'carrecalls';
-- alert A12/00482/20: The seams of the seat covers can be defective.This may impair the protective function of the side airbags, increasing the risk of injuries in the event of an ac
UPDATE known_issues SET source = 'safetygate', source_url = 'https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/10000888' WHERE id = 'recall-skoda-scala-d3w-seat-cover-seams-can-hinder-the' AND source = 'carrecalls';

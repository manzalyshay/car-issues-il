/**
 * First production year of each model's current generation (the one in the current Israeli
 * lineup), for like-for-like compare pages (lib/compareSubModels): a Ministry of Transport
 * recall counts only when its production window reaches this year.
 *
 * Covers every model in the compare pair lists (src/data/*compare-pairs.ts). Checked by hand
 * against pro_review_scores generations and car_models years; facelifts do not start a
 * generation (Tucson NX4 2021, Corolla Cross 2021, Tesla Model 3 2017). Whether the Israeli
 * lineup has moved to a just-launched generation was checked against the priced auto.co.il
 * versions (marked "(דור חדש)": RAV4, CX-5, Outback; new engines: Q5, Q3, iX3, Compass); where
 * the lineup mixes both (BMW 3 Series, Chery Tiggo 7/8), the earlier start is kept.
 * The Israeli CR-V, XV and Prius rows (latest 2022-2023) are still the previous generation
 * (5th-gen CR-V hybrid, XV 2.0, 1.8 Prius), so their starts are those generations'.
 * Models not listed are compared with all their recalls, as before.
 */
export const CURRENT_GENERATION_START: Record<string, number> = {
  'audi/a3': 2020, 'audi/a4': 2016, 'audi/etron': 2019, 'audi/q3': 2025, 'audi/q5': 2024,
  'bmw/i4': 2021, 'bmw/ix3': 2025, 'bmw/series1': 2019, 'bmw/series3': 2019, 'bmw/x1': 2022,
  'bmw/x3': 2024, 'bmw/x4': 2018, 'bmw/x5': 2018,
  'byd/atto2': 2024, 'byd/atto3': 2022, 'byd/dolphin': 2023, 'byd/seal': 2023, 'byd/sealion6': 2024, 'byd/sealion7': 2024,
  'chery/omoda5': 2022, 'chery/tiggo4': 2020, 'chery/tiggo7': 2020, 'chery/tiggo8': 2020,
  'chevrolet/captiva': 2011, 'chevrolet/equinox': 2017, 'chevrolet/spark': 2016, 'chevrolet/trailblazer': 2020,
  'citroen/c3': 2024, 'citroen/c4': 2020,
  'cupra/born': 2021, 'cupra/formentor': 2020,
  'dacia/duster': 2024, 'dacia/sandero': 2021, 'dacia/spring': 2021,
  'deepal/s05': 2025, 'deepal/s07': 2024,
  'fiat/500': 2007, 'fiat/500e': 2020, 'fiat/500x': 2015, 'fiat/panda': 2012, 'fiat/tipo': 2016,
  'ford/focus': 2018, 'ford/kuga': 2020, 'ford/puma': 2019, 'ford/ranger': 2022,
  'geely/coolray': 2019, 'geely/emgrand': 2021, 'geely/starray': 2024,
  'honda/civic': 2021, 'honda/crv': 2017, 'honda/hrv': 2021, 'honda/jazz': 2020,
  'hyundai/bayon': 2021, 'hyundai/elantra': 2020, 'hyundai/i20': 2020, 'hyundai/i30': 2017, 'hyundai/ioniq-5': 2021,
  'hyundai/ioniq-9': 2025, 'hyundai/kona': 2023, 'hyundai/santa-fe': 2023, 'hyundai/sonata': 2019, 'hyundai/staria': 2021,
  'hyundai/tucson': 2021, 'hyundai/venue': 2019,
  'isuzu/d-max': 2020,
  'jaecoo/jaecoo7': 2023, 'jaecoo/jaecoo8': 2024,
  'jeep/avenger': 2022, 'jeep/compass': 2025, 'jeep/grand-cherokee': 2021, 'jeep/renegade': 2014, 'jeep/wrangler': 2018,
  'kia/carnival': 2020, 'kia/ceed': 2018, 'kia/cerato': 2018, 'kia/ev3': 2024, 'kia/ev9': 2023, 'kia/niro': 2022,
  'kia/picanto': 2017, 'kia/seltos': 2019, 'kia/sorento': 2020, 'kia/sportage': 2021, 'kia/stonic': 2017,
  'land-rover/discovery': 2017, 'land-rover/discovery-sport': 2015, 'land-rover/range-rover': 2022,
  'land-rover/range-rover-evoque': 2019, 'land-rover/range-rover-sport': 2022,
  'lexus/nx': 2021, 'lexus/rx': 2022, 'lexus/rz': 2023, 'lexus/ux': 2018,
  'mazda/cx3': 2015, 'mazda/cx30': 2019, 'mazda/cx5': 2025, 'mazda/mazda3': 2019,
  'mercedes/c200': 2021, 'mercedes/eqb': 2021, 'mercedes/gla': 2020, 'mercedes/glb': 2019, 'mercedes/glc': 2022,
  'mg/ehs': 2019, 'mg/hs': 2023, 'mg/mg-zs': 2024, 'mg/mg4': 2022, 'mg/mg5': 2021,
  'mitsubishi/asx': 2010, 'mitsubishi/eclipse-cross': 2017, 'mitsubishi/l200': 2015, 'mitsubishi/outlander': 2021,
  'mitsubishi/pajero': 2006, 'mitsubishi/space-star': 2012,
  'nissan/juke': 2019, 'nissan/leaf': 2018, 'nissan/navara': 2015, 'nissan/note': 2013, 'nissan/qashqai': 2021, 'nissan/x-trail': 2021,
  'omoda/omoda5': 2022, 'omoda/omoda9': 2025,
  'opel/astra': 2021, 'opel/corsa': 2019, 'opel/crossland': 2017, 'opel/grandland': 2024, 'opel/mokka': 2020,
  'peugeot/2008': 2019, 'peugeot/208': 2019, 'peugeot/3008': 2023, 'peugeot/308': 2021, 'peugeot/5008': 2024, 'peugeot/e208': 2019,
  'polestar/polestar-2': 2020,
  'porsche/macan': 2014,
  'renault/arkana': 2019, 'renault/clio': 2019, 'renault/kadjar': 2015, 'renault/zoe': 2012,
  'seat/arona': 2017, 'seat/ateca': 2016, 'seat/ibiza': 2017, 'seat/leon': 2020,
  'skoda/enyaq': 2020, 'skoda/fabia': 2021, 'skoda/kamiq': 2019, 'skoda/karoq': 2017, 'skoda/kodiaq': 2023,
  'skoda/octavia': 2020, 'skoda/scala': 2019, 'skoda/superb': 2023,
  'ssangyong/rexton': 2017,
  'subaru/forester': 2024, 'subaru/outback': 2025, 'subaru/xv': 2017,
  'suzuki/jimny': 2018, 'suzuki/scross': 2021, 'suzuki/swift': 2023, 'suzuki/vitara': 2015,
  'tesla/model-3': 2017, 'tesla/model-y': 2020,
  'toyota/bz4x': 2022, 'toyota/camry': 2024, 'toyota/chr': 2023, 'toyota/corolla': 2018, 'toyota/corolla-cross': 2021,
  'toyota/hilux': 2015, 'toyota/land-cruiser': 2024, 'toyota/prius': 2016, 'toyota/rav4': 2025, 'toyota/yaris': 2020,
  'toyota/yaris-cross': 2021,
  'volkswagen/golf': 2019, 'volkswagen/id3': 2019, 'volkswagen/passat': 2023, 'volkswagen/polo': 2017,
  'volkswagen/tiguan': 2023, 'volkswagen/troc': 2017,
  'volvo/ex30': 2023, 'volvo/xc40': 2017, 'volvo/xc60': 2017, 'volvo/xc90': 2014,
};

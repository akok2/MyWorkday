import { addDays, makeISO, type ISODate } from './dates'
import type { Holiday, HolidayKind } from './types'

export interface HolidaySeed {
  date: ISODate
  name: string
  halfDay: boolean
  kind: HolidayKind
}

/**
 * Dini bayramların ilk günleri (Diyanet İşleri Başkanlığı takvimi).
 * Yalnızca açıklanmış / kesinleşmiş yıllar yer alır; sonraki yıllar için tarihler
 * uygulamadaki "Resmi Tatiller" ekranından eklenir.
 */
export const RELIGIOUS_FIRST_DAYS: Record<number, { ramazan: ISODate; kurban: ISODate }> = {
  2015: { ramazan: '2015-07-17', kurban: '2015-09-24' },
  2016: { ramazan: '2016-07-05', kurban: '2016-09-12' },
  2017: { ramazan: '2017-06-25', kurban: '2017-09-01' },
  2018: { ramazan: '2018-06-15', kurban: '2018-08-21' },
  2019: { ramazan: '2019-06-04', kurban: '2019-08-11' },
  2020: { ramazan: '2020-05-24', kurban: '2020-07-31' },
  2021: { ramazan: '2021-05-13', kurban: '2021-07-20' },
  2022: { ramazan: '2022-05-02', kurban: '2022-07-09' },
  2023: { ramazan: '2023-04-21', kurban: '2023-06-28' },
  2024: { ramazan: '2024-04-10', kurban: '2024-06-16' },
  2025: { ramazan: '2025-03-30', kurban: '2025-06-06' },
  2026: { ramazan: '2026-03-20', kurban: '2026-05-27' },
  2027: { ramazan: '2027-03-09', kurban: '2027-05-16' }
}

/** 2429 sayılı Kanun'daki sabit tarihli ulusal bayram ve genel tatiller. */
export function fixedHolidays(year: number): HolidaySeed[] {
  const list: HolidaySeed[] = [
    { date: makeISO(year, 1, 1), name: 'Yılbaşı', halfDay: false, kind: 'official' },
    { date: makeISO(year, 4, 23), name: 'Ulusal Egemenlik ve Çocuk Bayramı', halfDay: false, kind: 'official' },
    { date: makeISO(year, 5, 1), name: 'Emek ve Dayanışma Günü', halfDay: false, kind: 'official' },
    { date: makeISO(year, 5, 19), name: "Atatürk'ü Anma, Gençlik ve Spor Bayramı", halfDay: false, kind: 'official' }
  ]
  if (year >= 2017) {
    list.push({ date: makeISO(year, 7, 15), name: 'Demokrasi ve Millî Birlik Günü', halfDay: false, kind: 'official' })
  }
  list.push(
    { date: makeISO(year, 8, 30), name: 'Zafer Bayramı', halfDay: false, kind: 'official' },
    { date: makeISO(year, 10, 28), name: 'Cumhuriyet Bayramı Arifesi', halfDay: true, kind: 'official' },
    { date: makeISO(year, 10, 29), name: 'Cumhuriyet Bayramı', halfDay: false, kind: 'official' }
  )
  return list
}

/** Ramazan Bayramı: arife (yarım gün) + 3 gün */
export function ramazanBayrami(firstDay: ISODate): HolidaySeed[] {
  return [
    { date: addDays(firstDay, -1), name: 'Ramazan Bayramı Arifesi', halfDay: true, kind: 'religious' },
    { date: firstDay, name: 'Ramazan Bayramı 1. Gün', halfDay: false, kind: 'religious' },
    { date: addDays(firstDay, 1), name: 'Ramazan Bayramı 2. Gün', halfDay: false, kind: 'religious' },
    { date: addDays(firstDay, 2), name: 'Ramazan Bayramı 3. Gün', halfDay: false, kind: 'religious' }
  ]
}

/** Kurban Bayramı: arife (yarım gün) + 4 gün */
export function kurbanBayrami(firstDay: ISODate): HolidaySeed[] {
  return [
    { date: addDays(firstDay, -1), name: 'Kurban Bayramı Arifesi', halfDay: true, kind: 'religious' },
    { date: firstDay, name: 'Kurban Bayramı 1. Gün', halfDay: false, kind: 'religious' },
    { date: addDays(firstDay, 1), name: 'Kurban Bayramı 2. Gün', halfDay: false, kind: 'religious' },
    { date: addDays(firstDay, 2), name: 'Kurban Bayramı 3. Gün', halfDay: false, kind: 'religious' },
    { date: addDays(firstDay, 3), name: 'Kurban Bayramı 4. Gün', halfDay: false, kind: 'religious' }
  ]
}

export function hasReligiousData(year: number): boolean {
  return year in RELIGIOUS_FIRST_DAYS
}

/** Bir yılın varsayılan tatil listesi. Dini bayram tarihleri bilinmiyorsa yalnızca sabit tatiller döner. */
export function defaultHolidays(year: number): HolidaySeed[] {
  const list = fixedHolidays(year)
  const rel = RELIGIOUS_FIRST_DAYS[year]
  if (rel) {
    list.push(...ramazanBayrami(rel.ramazan), ...kurbanBayrami(rel.kurban))
  }
  // Hicri yıl miladi yıldan kısa olduğundan nadiren bir bayramın günleri yıl sınırını aşabilir; yalnızca bu yıla ait günleri tut.
  return list.filter((h) => h.date.startsWith(String(year))).sort((a, b) => a.date.localeCompare(b.date))
}

export interface HolidayInfo {
  name: string
  halfDay: boolean
}

/** Aynı güne denk gelen tatilleri birleştirir; tam gün tatil yarım güne üstün gelir. */
export function buildHolidayMap(holidays: Pick<Holiday, 'date' | 'name' | 'halfDay'>[]): Map<ISODate, HolidayInfo> {
  const map = new Map<ISODate, HolidayInfo>()
  for (const h of holidays) {
    const prev = map.get(h.date)
    if (!prev) {
      map.set(h.date, { name: h.name, halfDay: h.halfDay })
    } else {
      const names = prev.name.split(' / ')
      map.set(h.date, {
        name: names.includes(h.name) ? prev.name : `${prev.name} / ${h.name}`,
        halfDay: prev.halfDay && h.halfDay
      })
    }
  }
  return map
}

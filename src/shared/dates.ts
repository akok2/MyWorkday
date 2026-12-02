/** Tarihler uygulama genelinde 'YYYY-AA-GG' metni olarak taşınır; saat dilimi sorunlarını önlemek için tüm aritmetik UTC üzerinden yapılır. */
export type ISODate = string

const DAY_MS = 86_400_000

export function toUTC(iso: ISODate): number {
  const y = Number(iso.slice(0, 4))
  const m = Number(iso.slice(5, 7))
  const d = Number(iso.slice(8, 10))
  return Date.UTC(y, m - 1, d)
}

export function fromUTC(ms: number): ISODate {
  return new Date(ms).toISOString().slice(0, 10)
}

export function makeISO(y: number, m: number, d: number): ISODate {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function isValidISO(s: unknown): s is ISODate {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const ms = toUTC(s)
  return Number.isFinite(ms) && fromUTC(ms) === s
}

export function addDays(iso: ISODate, n: number): ISODate {
  return fromUTC(toUTC(iso) + n * DAY_MS)
}

/** b - a (gün). */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toUTC(b) - toUTC(a)) / DAY_MS)
}

/** 0 = Pazar … 6 = Cumartesi */
export function weekday(iso: ISODate): number {
  return new Date(toUTC(iso)).getUTCDay()
}

export function yearOf(iso: ISODate): number {
  return Number(iso.slice(0, 4))
}

export function monthOf(iso: ISODate): number {
  return Number(iso.slice(5, 7))
}

export function dayOf(iso: ISODate): number {
  return Number(iso.slice(8, 10))
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** Yıl dönümü: 29 Şubat'ın karşılığı olmayan yıllarda ayın son günü (28 Şubat) alınır. */
export function addYears(iso: ISODate, n: number): ISODate {
  const y = yearOf(iso) + n
  const m = monthOf(iso)
  const d = Math.min(dayOf(iso), daysInMonth(y, m))
  return makeISO(y, m, d)
}

export function addMonths(iso: ISODate, n: number): ISODate {
  const total = yearOf(iso) * 12 + (monthOf(iso) - 1) + n
  const y = Math.floor(total / 12)
  const m = (total % 12) + 1
  const d = Math.min(dayOf(iso), daysInMonth(y, m))
  return makeISO(y, m, d)
}

/** from → to arasında dolan tam yıl sayısı (yaş / kıdem yılı). */
export function fullYearsBetween(from: ISODate, to: ISODate): number {
  if (to < from) return 0
  let years = yearOf(to) - yearOf(from)
  if (addYears(from, years) > to) years--
  return Math.max(0, years)
}

export interface YMD {
  years: number
  months: number
  days: number
}

export function ymdBetween(from: ISODate, to: ISODate): YMD {
  if (to < from) return { years: 0, months: 0, days: 0 }
  const years = fullYearsBetween(from, to)
  let cursor = addYears(from, years)
  let months = 0
  while (months < 11 && addMonths(addYears(from, years), months + 1) <= to) months++
  cursor = addMonths(addYears(from, years), months)
  return { years, months, days: diffDays(cursor, to) }
}

export function todayISO(now: Date = new Date()): ISODate {
  return makeISO(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

export function eachDay(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = []
  if (end < start) return out
  const n = diffDays(start, end)
  for (let i = 0; i <= n; i++) out.push(addDays(start, i))
  return out
}

export function minISO(a: ISODate, b: ISODate): ISODate {
  return a <= b ? a : b
}

export function maxISO(a: ISODate, b: ISODate): ISODate {
  return a >= b ? a : b
}

export const MONTHS_TR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık'
]

export const WEEKDAYS_TR = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi']
export const WEEKDAYS_SHORT_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']

/** 02.12.2026 */
export function formatTR(iso: ISODate | null | undefined): string {
  if (!iso) return ''
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`
}

/** 2 Aralık 2026 Çarşamba */
export function formatLongTR(iso: ISODate, withWeekday = true): string {
  const s = `${dayOf(iso)} ${MONTHS_TR[monthOf(iso) - 1]} ${yearOf(iso)}`
  return withWeekday ? `${s} ${WEEKDAYS_TR[weekday(iso)]}` : s
}

/** Kullanıcının yazdığı / Excel'den gelen tarih metinlerini çözer: 07.09.2026, 7/9/2026, 2026-09-07 */
export function parseLooseDate(input: unknown): ISODate | null {
  if (input == null) return null
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return null
    return makeISO(input.getUTCFullYear(), input.getUTCMonth() + 1, input.getUTCDate())
  }
  const s = String(input).trim()
  if (!s) return null
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)
  if (m) {
    const iso = makeISO(Number(m[1]), Number(m[2]), Number(m[3]))
    return isValidISO(iso) ? iso : null
  }
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/.exec(s)
  if (m) {
    let y = Number(m[3])
    if (y < 100) y += y < 50 ? 2000 : 1900
    const iso = makeISO(y, Number(m[2]), Number(m[1]))
    return isValidISO(iso) ? iso : null
  }
  return null
}

/** Sayıları Türkçe biçimde, gereksiz ondalık olmadan yazar: 14 · 1,5 · 0,27 */
export function fmtDays(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return ''
  const r = Math.round(n * 100) / 100
  return String(r).replace('.', ',')
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100
}

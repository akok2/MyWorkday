import { addDays, eachDay, round2, weekday, type ISODate } from './dates'
import type { HolidayInfo } from './holidays'
import type { CountMode, LeaveRecord, LeaveType, Settings } from './types'

export interface CalcContext {
  holidays: Map<ISODate, HolidayInfo>
  settings: Settings
}

export type DayKind = 'work' | 'weeklyRest' | 'saturdayOff' | 'holiday' | 'halfHoliday'

export interface DayClass {
  kind: DayKind
  holidayName?: string
}

/**
 * Bir takvim gününün niteliği.
 * `saturdayOff` yalnızca çağıran taraf cumartesiyi çalışılmayan gün saydığında döner.
 */
export function classifyDay(date: ISODate, ctx: CalcContext, saturdayOff: boolean): DayClass {
  const h = ctx.holidays.get(date)
  if (h && !h.halfDay) return { kind: 'holiday', holidayName: h.name }
  const wd = weekday(date)
  if (wd === ctx.settings.weeklyRestDay) return { kind: 'weeklyRest', holidayName: h?.name }
  if (saturdayOff && wd === 6) return { kind: 'saturdayOff', holidayName: h?.name }
  if (h && h.halfDay) return { kind: 'halfHoliday', holidayName: h.name }
  return { kind: 'work' }
}

export interface DayAllocation {
  date: ISODate
  /** İzinden sayılan miktar (0, 0,5, 1 …) */
  value: number
  kind: DayKind
  holidayName?: string
}

/**
 * Tarih aralığındaki her günün izinden kaç gün sayıldığını döndürür.
 * - workdays: ulusal bayram, genel tatil ve hafta tatili günleri izin süresinden sayılmaz (İş K. md. 56).
 * - calendar: her takvim günü sayılır (rapor vb.).
 */
export function leaveBreakdown(start: ISODate, end: ISODate, mode: CountMode, ctx: CalcContext): DayAllocation[] {
  const out: DayAllocation[] = []
  for (const date of eachDay(start, end)) {
    const cls = classifyDay(date, ctx, !ctx.settings.saturdayCountsAsLeave)
    let value = 1
    if (mode === 'workdays') {
      if (cls.kind === 'holiday' || cls.kind === 'weeklyRest' || cls.kind === 'saturdayOff') value = 0
      else if (cls.kind === 'halfHoliday') value = ctx.settings.halfDayHolidayLeaveValue
    }
    out.push({ date, value, kind: cls.kind, holidayName: cls.holidayName })
  }
  return out
}

export function sumAllocations(list: { value: number }[]): number {
  return round2(list.reduce((s, a) => s + a.value, 0))
}

export function countLeaveDays(start: ISODate, end: ISODate, mode: CountMode, ctx: CalcContext): number {
  return sumAllocations(leaveBreakdown(start, end, mode, ctx))
}

export function hoursToDays(hours: number, settings: Settings): number {
  const perDay = settings.dailyWorkHours > 0 ? settings.dailyWorkHours : 7.5
  return round2(hours / perDay)
}

type RecordAmount = Pick<LeaveRecord, 'startDate' | 'endDate' | 'amountMode' | 'manualDays' | 'hours'>

/**
 * Bir izin kaydının günlere dağılımı. Aylık raporlar, puantaj ve bakiye hep bu dağılımı kullanır.
 * Elle girilen gün sayısı, otomatik hesaptaki günlere orantılı dağıtılır.
 */
export function recordAllocations(rec: RecordAmount, type: Pick<LeaveType, 'countMode'>, ctx: CalcContext): DayAllocation[] {
  if (rec.amountMode === 'half') {
    const cls = classifyDay(rec.startDate, ctx, false)
    return [{ date: rec.startDate, value: 0.5, kind: cls.kind, holidayName: cls.holidayName }]
  }
  if (rec.amountMode === 'hours') {
    const cls = classifyDay(rec.startDate, ctx, false)
    return [{ date: rec.startDate, value: hoursToDays(rec.hours ?? 0, ctx.settings), kind: cls.kind, holidayName: cls.holidayName }]
  }
  const end = rec.endDate < rec.startDate ? rec.startDate : rec.endDate
  const auto = leaveBreakdown(rec.startDate, end, type.countMode, ctx)
  if (rec.amountMode === 'manual' && rec.manualDays != null) {
    const total = sumAllocations(auto)
    if (total <= 0) {
      return auto.map((a, i) => ({ ...a, value: i === 0 ? rec.manualDays! : 0 }))
    }
    const factor = rec.manualDays / total
    return auto.map((a) => ({ ...a, value: a.value * factor }))
  }
  return auto
}

export function recordDays(rec: RecordAmount, type: Pick<LeaveType, 'countMode'>, ctx: CalcContext): number {
  if (rec.amountMode === 'manual' && rec.manualDays != null) return round2(rec.manualDays)
  return sumAllocations(recordAllocations(rec, type, ctx))
}

/** İzin bitiminden sonraki ilk çalışma günü (işe başlama tarihi). */
export function returnDate(end: ISODate, ctx: CalcContext): ISODate {
  let d = addDays(end, 1)
  for (let i = 0; i < 60; i++) {
    const cls = classifyDay(d, ctx, !ctx.settings.saturdayIsWorkday)
    if (cls.kind === 'work' || cls.kind === 'halfHoliday') return d
    d = addDays(d, 1)
  }
  return d
}

/** Başlangıç tarihinden itibaren istenen gün sayısını dolduran son izin günü. */
export function endDateForDays(start: ISODate, days: number, mode: CountMode, ctx: CalcContext): ISODate {
  if (days <= 0) return start
  let d = start
  let acc = 0
  let last = start
  for (let i = 0; i < 800; i++) {
    const [a] = leaveBreakdown(d, d, mode, ctx)
    if (a.value > 0) {
      acc += a.value
      last = d
    }
    if (acc >= days - 1e-9) return last
    d = addDays(d, 1)
  }
  return last
}

export function rangesOverlap(aStart: ISODate, aEnd: ISODate, bStart: ISODate, bEnd: ISODate): boolean {
  return aStart <= bEnd && bStart <= aEnd
}

/** "4 SAAT", "YARIM GÜN", "1,5 GÜN", "7" gibi Excel hücre metinlerini çözer. */
export function parseAmountText(raw: string): { mode: 'days'; days: number } | { mode: 'hours'; hours: number } | null {
  const s = raw.trim().toLocaleUpperCase('tr-TR')
  if (!s) return null
  const isHour = /SAAT|\bSA\b/.test(s)
  let num: number | null = null
  const m = /(\d+(?:[.,]\d+)?)/.exec(s)
  if (m) num = Number(m[1].replace(',', '.'))
  if (num == null && /YARIM|BUÇUK/.test(s)) num = 0.5
  else if (num != null && /BUÇUK/.test(s)) num += 0.5
  if (num == null || !Number.isFinite(num)) return null
  return isHour ? { mode: 'hours', hours: num } : { mode: 'days', days: num }
}

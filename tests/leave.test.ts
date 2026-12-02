import { describe, expect, it } from 'vitest'
import { buildHolidayMap } from '../src/shared/holidays'
import { countLeaveDays, endDateForDays, leaveBreakdown, parseAmountText, recordDays, returnDate, type CalcContext } from '../src/shared/leave'
import { DEFAULT_SETTINGS, type Settings } from '../src/shared/types'
import { holidaysFor } from './helpers'

const ctxWith = (s: Partial<Settings> = {}): CalcContext => ({
  holidays: buildHolidayMap(holidaysFor(2025, 2026, 2027)),
  settings: { ...DEFAULT_SETTINGS, ...s }
})

describe('izin gün sayımı', () => {
  const ctx = ctxWith()

  it('Pazar sayılmaz, Cumartesi sayılır', () => {
    // 7–13 Aralık 2026: Pzt–Paz
    expect(countLeaveDays('2026-12-07', '2026-12-13', 'workdays', ctx)).toBe(6)
    expect(countLeaveDays('2026-12-07', '2026-12-20', 'workdays', ctx)).toBe(12)
  })

  it('izin içine denk gelen resmi tatil düşülür', () => {
    // 13–19 Temmuz 2026: 15 Temmuz (Çar) tatil, 19 Temmuz Pazar
    expect(countLeaveDays('2026-07-13', '2026-07-19', 'workdays', ctx)).toBe(5)
    const b = leaveBreakdown('2026-07-13', '2026-07-19', 'workdays', ctx)
    expect(b.find((d) => d.date === '2026-07-15')).toMatchObject({ value: 0, kind: 'holiday' })
    expect(b.find((d) => d.date === '2026-07-19')).toMatchObject({ value: 0, kind: 'weeklyRest' })
  })

  it('izin başında ya da sonunda kalan tatil de düşülür', () => {
    // 29 Ekim 2026 Perşembe
    expect(countLeaveDays('2026-10-29', '2026-10-31', 'workdays', ctx)).toBe(2)
    expect(countLeaveDays('2026-10-26', '2026-10-29', 'workdays', ctx)).toBe(2.5)
  })

  it('yarım gün tatil (arife, 28 Ekim) yarım gün sayılır; ayar değiştirilebilir', () => {
    // 26–31 Ekim 2026: Pzt 1, Sal 1, Çar 0,5, Per 0, Cum 1, Cmt 1
    expect(countLeaveDays('2026-10-26', '2026-10-31', 'workdays', ctx)).toBe(4.5)
    expect(countLeaveDays('2026-10-26', '2026-10-31', 'workdays', ctxWith({ halfDayHolidayLeaveValue: 1 }))).toBe(5)
    expect(countLeaveDays('2026-10-26', '2026-10-31', 'workdays', ctxWith({ halfDayHolidayLeaveValue: 0 }))).toBe(4)
  })

  it('Kurban Bayramı haftası: arife yarım, bayram günleri ve Pazar sayılmaz', () => {
    // 25 Mayıs (Pzt) – 1 Haziran (Pzt) 2026
    expect(countLeaveDays('2026-05-25', '2026-06-01', 'workdays', ctx)).toBe(2.5)
  })

  it('Cumartesi izinden sayılmayacak şekilde ayarlanabilir', () => {
    const c = ctxWith({ saturdayCountsAsLeave: false })
    expect(countLeaveDays('2026-12-07', '2026-12-13', 'workdays', c)).toBe(5)
  })

  it('hafta tatili günü değiştirilebilir', () => {
    const c = ctxWith({ weeklyRestDay: 1 }) // Pazartesi
    expect(countLeaveDays('2026-12-07', '2026-12-13', 'workdays', c)).toBe(6)
    expect(leaveBreakdown('2026-12-07', '2026-12-07', 'workdays', c)[0].value).toBe(0)
  })

  it('rapor takvim günü olarak sayılır', () => {
    expect(countLeaveDays('2026-07-13', '2026-07-19', 'calendar', ctx)).toBe(7)
  })

  it('işe dönüş tarihi tatil ve hafta tatilini atlar', () => {
    expect(returnDate('2026-12-12', ctx)).toBe('2026-12-14') // Cmt → Pzt
    expect(returnDate('2026-05-26', ctx)).toBe('2026-06-01') // bayram + Pazar sonrası
    expect(returnDate('2026-12-11', ctxWith({ saturdayIsWorkday: false }))).toBe('2026-12-14')
  })

  it('gün sayısından bitiş tarihi bulunur', () => {
    expect(endDateForDays('2025-10-30', 5, 'workdays', ctx)).toBe('2025-11-04')
    expect(endDateForDays('2026-07-13', 5, 'workdays', ctx)).toBe('2026-07-18')
    expect(endDateForDays('2026-07-13', 7, 'calendar', ctx)).toBe('2026-07-19')
  })

  it('yarım gün, saatlik ve elle girilen kayıtlar', () => {
    const t = { countMode: 'workdays' as const }
    const base = { startDate: '2026-02-10', endDate: '2026-02-10', manualDays: null, hours: null }
    expect(recordDays({ ...base, amountMode: 'half' }, t, ctx)).toBe(0.5)
    expect(recordDays({ ...base, amountMode: 'hours', hours: 3 }, t, ctx)).toBe(0.4)
    expect(recordDays({ ...base, amountMode: 'hours', hours: 4 }, t, ctxWith({ dailyWorkHours: 8 }))).toBe(0.5)
    expect(recordDays({ ...base, endDate: '2026-02-12', amountMode: 'manual', manualDays: 1.5 }, t, ctx)).toBe(1.5)
  })

  it('Excel gün metinleri çözülür', () => {
    expect(parseAmountText('4 SAAT')).toEqual({ mode: 'hours', hours: 4 })
    expect(parseAmountText('YARIM SAAT')).toEqual({ mode: 'hours', hours: 0.5 })
    expect(parseAmountText('YARIM GÜN')).toEqual({ mode: 'days', days: 0.5 })
    expect(parseAmountText('1,5 GÜN')).toEqual({ mode: 'days', days: 1.5 })
    expect(parseAmountText('7')).toEqual({ mode: 'days', days: 7 })
    expect(parseAmountText('')).toBeNull()
    expect(parseAmountText('belirsiz')).toBeNull()
  })
})

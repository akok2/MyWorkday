import { describe, expect, it } from 'vitest'
import { addMonths, addYears, diffDays, formatTR, fullYearsBetween, parseLooseDate, weekday, ymdBetween } from '../src/shared/dates'
import { buildHolidayMap, defaultHolidays, hasReligiousData } from '../src/shared/holidays'

describe('tarih yardımcıları', () => {
  it('yıl dönümü 29 Şubat için 28 Şubat alınır', () => {
    expect(addYears('2024-02-29', 1)).toBe('2025-02-28')
    expect(addYears('2024-02-29', 4)).toBe('2028-02-29')
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
  })

  it('tam yıl (yaş / kıdem) hesabı doğum gününe duyarlıdır', () => {
    expect(fullYearsBetween('1975-04-12', '2025-04-11')).toBe(49)
    expect(fullYearsBetween('1975-04-12', '2025-04-12')).toBe(50)
    expect(fullYearsBetween('2026-09-07', '2026-12-02')).toBe(0)
  })

  it('yıl-ay-gün farkı', () => {
    expect(ymdBetween('2024-05-20', '2026-12-02')).toEqual({ years: 2, months: 6, days: 12 })
    expect(ymdBetween('2025-09-08', '2026-09-08')).toEqual({ years: 1, months: 0, days: 0 })
  })

  it('biçimlendirme ve ayrıştırma', () => {
    expect(formatTR('2026-12-02')).toBe('02.12.2026')
    expect(parseLooseDate('07.09.2026')).toBe('2026-09-07')
    expect(parseLooseDate('7/9/26')).toBe('2026-09-07')
    expect(parseLooseDate(new Date(Date.UTC(1975, 3, 12)))).toBe('1975-04-12')
    expect(parseLooseDate('31.02.2026')).toBeNull()
    expect(parseLooseDate('          ')).toBeNull()
    expect(diffDays('2026-01-01', '2026-01-31')).toBe(30)
    expect(weekday('2026-12-02')).toBe(3) // Çarşamba
  })
})

describe('resmi tatiller', () => {
  it('2026 takvimi: sabit tatiller, bayramlar ve arifeler', () => {
    const list = defaultHolidays(2026)
    const byDate = buildHolidayMap(list)
    expect(byDate.get('2026-01-01')).toEqual({ name: 'Yılbaşı', halfDay: false })
    expect(byDate.get('2026-03-19')).toEqual({ name: 'Ramazan Bayramı Arifesi', halfDay: true })
    expect(byDate.get('2026-03-20')?.name).toBe('Ramazan Bayramı 1. Gün')
    expect(byDate.get('2026-03-22')?.name).toBe('Ramazan Bayramı 3. Gün')
    expect(byDate.get('2026-05-26')).toEqual({ name: 'Kurban Bayramı Arifesi', halfDay: true })
    expect(byDate.get('2026-05-30')?.name).toBe('Kurban Bayramı 4. Gün')
    expect(byDate.get('2026-10-28')?.halfDay).toBe(true)
    expect(byDate.get('2026-10-29')?.halfDay).toBe(false)
    expect(list).toHaveLength(8 + 4 + 5)
  })

  it('aynı güne denk gelen tatiller birleştirilir, tam gün yarım güne üstün gelir', () => {
    // 2027'de Kurban Bayramı'nın 4. günü 19 Mayıs'a denk gelir.
    const map = buildHolidayMap(defaultHolidays(2027))
    expect(map.get('2027-05-19')?.halfDay).toBe(false)
    expect(map.get('2027-05-19')?.name).toContain('Kurban Bayramı 4. Gün')
    expect(map.get('2027-05-19')?.name).toContain('Gençlik ve Spor')
    const merged = buildHolidayMap([
      { date: '2029-04-23', name: 'Kurban Bayramı Arifesi', halfDay: true },
      { date: '2029-04-23', name: 'Ulusal Egemenlik ve Çocuk Bayramı', halfDay: false }
    ])
    expect(merged.get('2029-04-23')?.halfDay).toBe(false)
  })

  it('tarihi açıklanmamış yıllarda dini bayram eklenmez', () => {
    expect(hasReligiousData(2027)).toBe(true)
    expect(hasReligiousData(2031)).toBe(false)
    expect(defaultHolidays(2031).every((h) => h.kind === 'official')).toBe(true)
    expect(defaultHolidays(2031)).toHaveLength(8)
  })
})

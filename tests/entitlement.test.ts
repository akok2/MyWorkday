import { describe, expect, it } from 'vitest'
import { computeEntitlements, describeEntitlement, nextEntitlement, tierDaysFor } from '../src/shared/entitlement'
import { DEFAULT_SETTINGS } from '../src/shared/types'
import { emp } from './helpers'

const S = DEFAULT_SETTINGS
const TODAY = '2026-12-02'

describe('yıllık izin hak edişi (İş K. md. 53–54)', () => {
  it('kıdem basamakları: 1–5 yıl 14, 5–15 yıl 20, 15+ yıl 26', () => {
    expect(tierDaysFor(0, S)).toBe(0)
    expect(tierDaysFor(1, S)).toBe(14)
    expect(tierDaysFor(5, S)).toBe(14)
    expect(tierDaysFor(6, S)).toBe(20)
    expect(tierDaysFor(14, S)).toBe(20)
    expect(tierDaysFor(15, S)).toBe(26)
    expect(tierDaysFor(30, S)).toBe(26)
  })

  it('bir yılını doldurmayan personelin hakkı doğmaz; sonraki hak ediş gösterilir', () => {
    const e = emp({ hireDate: '2026-09-14', birthDate: '1988-03-22' })
    expect(computeEntitlements(e, [], S, TODAY)).toEqual([])
    expect(nextEntitlement(e, [], S, TODAY)).toMatchObject({ date: '2027-09-14', days: 14, index: 1 })
  })

  it('her yıl dönümünde o tarihteki kıdeme göre hak doğar', () => {
    const e = emp({ hireDate: '2020-03-10', birthDate: '1990-01-01' })
    const list = computeEntitlements(e, [], S, TODAY)
    expect(list.map((x) => x.date)).toEqual(['2021-03-10', '2022-03-10', '2023-03-10', '2024-03-10', '2025-03-10', '2026-03-10'])
    expect(list.map((x) => x.days)).toEqual([14, 14, 14, 14, 14, 20])
    expect(nextEntitlement(e, [], S, TODAY)).toMatchObject({ date: '2027-03-10', days: 20 })
  })

  it('15. yılda 26 güne çıkar', () => {
    const e = emp({ hireDate: '2010-01-01', birthDate: '1985-01-01' })
    const list = computeEntitlements(e, [], S, TODAY)
    expect(list.find((x) => x.index === 14)?.days).toBe(20)
    expect(list.find((x) => x.index === 15)?.days).toBe(26)
    expect(list.reduce((s, x) => s + x.days, 0)).toBe(5 * 14 + 9 * 20 + 2 * 26)
  })

  it('50 yaş kuralı hak ediş tarihindeki yaşa göre uygulanır', () => {
    const e = emp({ hireDate: '2024-01-15', birthDate: '1975-06-01' })
    const list = computeEntitlements(e, [], S, TODAY)
    expect(list.map((x) => [x.date, x.age, x.days, x.ageRuleApplied])).toEqual([
      ['2025-01-15', 49, 14, false],
      ['2026-01-15', 50, 20, true]
    ])
    expect(describeEntitlement(list[1], S)).toContain('50 yaş')
  })

  it('50 yaşında olsa bile bir yıl dolmadan hak doğmaz', () => {
    const e = emp({ hireDate: '2026-11-16', birthDate: '1971-02-09' })
    expect(computeEntitlements(e, [], S, TODAY)).toEqual([])
    expect(nextEntitlement(e, [], S, TODAY)).toMatchObject({ date: '2027-11-16', days: 20, ageRuleApplied: true })
  })

  it('18 ve daha küçük yaşta en az 20 gün', () => {
    const e = emp({ hireDate: '2025-02-01', birthDate: '2008-05-01' })
    expect(computeEntitlements(e, [], S, TODAY)[0]).toMatchObject({ age: 17, days: 20, ageRuleApplied: true })
    const e18 = emp({ hireDate: '2025-02-01', birthDate: '2007-06-01' })
    expect(computeEntitlements(e18, [], S, TODAY)[0]).toMatchObject({ age: 18, days: 20 })
    const e19 = emp({ hireDate: '2025-02-01', birthDate: '2007-01-01' })
    expect(computeEntitlements(e19, [], S, TODAY)[0]).toMatchObject({ age: 19, days: 14 })
  })

  it('doğum tarihi yoksa yaş kuralı uygulanamaz', () => {
    const e = emp({ hireDate: '2025-02-01' })
    expect(computeEntitlements(e, [], S, TODAY)[0]).toMatchObject({ age: null, days: 14 })
  })

  it('kıdeme göre süre zaten 20 ve üzeriyse yaş kuralı bir şey değiştirmez', () => {
    const e = emp({ hireDate: '2010-01-01', birthDate: '1960-01-01' })
    const last = computeEntitlements(e, [], S, TODAY).at(-1)!
    expect(last).toMatchObject({ days: 26, ageRuleApplied: false })
  })

  it('yer altı işçisi ve sözleşmeyle eklenen günler', () => {
    const e = emp({ hireDate: '2025-02-01', birthDate: '1990-01-01', underground: true, extraDaysPerYear: 2 })
    expect(computeEntitlements(e, [], S, TODAY)[0]).toMatchObject({ days: 20, tierDays: 14, undergroundDays: 4, extraDays: 2 })
  })

  it('ücretsiz izin hak ediş tarihini öteler', () => {
    const e = emp({ hireDate: '2025-01-01', birthDate: '1990-01-01' })
    const unpaid = Array.from({ length: 10 }, (_, i) => ({ date: `2025-06-${String(i + 1).padStart(2, '0')}`, value: 1 }))
    const list = computeEntitlements(e, unpaid, S, TODAY)
    expect(list[0]).toMatchObject({ date: '2026-01-11', shiftDays: 10 })
    expect(computeEntitlements(e, unpaid, { ...S, unpaidShiftsAnniversary: false }, TODAY)[0].date).toBe('2026-01-01')
    // Öteleme sırasında araya giren ücretsiz izin de hesaba katılır.
    const more = [...unpaid, { date: '2026-01-05', value: 1 }]
    expect(computeEntitlements(e, more, S, TODAY)[0]).toMatchObject({ date: '2026-01-12', shiftDays: 11 })
  })

  it('kıdem başlangıç tarihi işe girişin önüne geçer', () => {
    const e = emp({ hireDate: '2026-01-01', seniorityStart: '2019-01-01', birthDate: '1990-01-01' })
    const list = computeEntitlements(e, [], S, TODAY)
    expect(list).toHaveLength(7)
    expect(list.at(-1)).toMatchObject({ date: '2026-01-01', days: 20 })
  })

  it('işten ayrılan personel için ayrılış sonrası hak doğmaz', () => {
    const e = emp({ hireDate: '2023-05-01', terminationDate: '2025-04-30', birthDate: '1990-01-01' })
    expect(computeEntitlements(e, [], S, TODAY).map((x) => x.date)).toEqual(['2024-05-01'])
    expect(nextEntitlement(e, [], S, TODAY)).toBeNull()
  })

  it('devir tarihinden önceki hak edişler işaretlenir', () => {
    const e = emp({ hireDate: '2020-03-10', birthDate: '1990-01-01', openingDate: '2026-01-01', openingBalance: 9 })
    const list = computeEntitlements(e, [], S, TODAY)
    expect(list.filter((x) => !x.beforeOpening).map((x) => x.date)).toEqual(['2026-03-10'])
  })

  it('işe giriş tarihi olmayan personel için hesap yapılmaz', () => {
    expect(computeEntitlements(emp({}), [], S, TODAY)).toEqual([])
    expect(nextEntitlement(emp({}), [], S, TODAY)).toBeNull()
  })
})

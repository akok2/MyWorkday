import { describe, expect, it } from 'vitest'
import { buildEngine } from '../src/shared/engine'
import { buildTimesheet } from '../src/shared/timesheet'
import { appData, emp, leave } from './helpers'

const TODAY = '2026-12-02'

describe('bakiye', () => {
  it('hak edilen − onaylı yıllık izin = kalan; bekleyen ve iptal düşmez', () => {
    const e = emp({ hireDate: '2024-05-20', birthDate: '1991-02-17' })
    const eng = buildEngine(
      appData(
        [e],
        [
          leave(e.id, 'Yıllık İzin', '2026-07-13', '2026-07-19'), // 5 gün (15 Temmuz + Pazar düşer)
          leave(e.id, 'Yıllık İzin', '2026-03-16', '2026-03-18'), // 3 gün
          leave(e.id, 'Yıllık İzin', '2026-11-02', '2026-11-03', { status: 'pending' }),
          leave(e.id, 'Yıllık İzin', '2026-09-07', '2026-09-12', { status: 'cancelled' }),
          leave(e.id, 'Rapor', '2026-02-02', '2026-02-06'),
          leave(e.id, 'Babalık İzni', '2025-11-10', '2025-11-14'),
          leave(e.id, 'Yıllık İzin', '2026-02-10', '2026-02-10', { amountMode: 'half' })
        ]
      ),
      TODAY
    )
    const b = eng.balance(e.id)
    expect(b.entitlements.map((x) => x.days)).toEqual([14, 14])
    expect(b.earned).toBe(28)
    expect(b.used).toBe(8.5)
    expect(b.pending).toBe(2)
    expect(b.remaining).toBe(19.5)
    expect(b.annualDays).toBe(14)
    expect(b.next?.date).toBe('2027-05-20')
    expect(b.age).toBe(35)
    expect(b.seniority).toEqual({ years: 2, months: 6, days: 12 })
  })

  it('hak doğmadan kullanılan izin eksi bakiye verir (avans izin)', () => {
    const e = emp({ hireDate: '2026-05-18', birthDate: '1975-10-09' })
    const eng = buildEngine(appData([e], [leave(e.id, 'Yıllık İzin', '2026-11-02', '2026-11-03')]), TODAY)
    const b = eng.balance(e.id)
    expect(b.earned).toBe(0)
    expect(b.remaining).toBe(-2)
    expect(b.next).toMatchObject({ date: '2027-05-18', days: 20 })
  })

  it('devreden izin tarihsiz girilirse bakiyeye eklenir', () => {
    const e = emp({ hireDate: '2025-09-08', birthDate: '1979-06-14', openingBalance: 3 })
    const eng = buildEngine(appData([e], [leave(e.id, 'Yıllık İzin', '2026-08-25', '2026-08-27')]), TODAY)
    expect(eng.balance(e.id)).toMatchObject({ earned: 14, opening: 3, used: 3, remaining: 14 })
  })

  it('devir tarihi girilirse önceki hak ediş ve kullanımlar sayılmaz', () => {
    const e = emp({ hireDate: '2015-04-01', birthDate: '1980-01-01', openingDate: '2026-01-01', openingBalance: 12 })
    const eng = buildEngine(
      appData([e], [leave(e.id, 'Yıllık İzin', '2025-08-04', '2025-08-09'), leave(e.id, 'Yıllık İzin', '2026-08-03', '2026-08-08')]),
      TODAY
    )
    // 01.04.2026: 11. hizmet yılı → 20 gün
    expect(eng.balance(e.id)).toMatchObject({ opening: 12, earned: 20, used: 6, remaining: 26 })
  })

  it('onaylı ücretsiz izin sonraki hak edişi öteler', () => {
    const e = emp({ hireDate: '2026-01-01', birthDate: '1990-01-01' })
    const eng = buildEngine(appData([e], [leave(e.id, 'Ücretsiz İzin', '2026-06-01', '2026-06-10')]), TODAY)
    expect(eng.balance(e.id).next).toMatchObject({ date: '2027-01-11', shiftDays: 10 })
  })

  it('yıllık özet: devreden + yıl içinde hak edilen − kullanılan', () => {
    const e = emp({ hireDate: '2023-03-01', birthDate: '1990-01-01' })
    const eng = buildEngine(
      appData(
        [e],
        [leave(e.id, 'Yıllık İzin', '2024-08-05', '2024-08-10'), leave(e.id, 'Yıllık İzin', '2025-12-29', '2026-01-03'), leave(e.id, 'Yıllık İzin', '2026-08-03', '2026-08-08')],
        {},
        [2024, 2025, 2026]
      ),
      TODAY
    )
    // 2025: devreden 14 − 6 = 8; hak edilen 14; kullanılan 29, 30, 31 Aralık = 3
    expect(eng.yearSummary(e.id, 2025)).toEqual({ carried: 8, earned: 14, used: 3, remaining: 19 })
    // 2026: 1 Ocak tatil, 2 ve 3 Ocak izin → 2 gün; Ağustos 6 gün
    expect(eng.yearSummary(e.id, 2026)).toEqual({ carried: 19, earned: 14, used: 8, remaining: 25 })
    expect(eng.balance(e.id).remaining).toBe(25)
  })

  it('aylık rapor aya düşen günleri sayar (ay aşan kayıtlar bölünür)', () => {
    const e = emp({ hireDate: '2023-03-01', birthDate: '1990-01-01' })
    const eng = buildEngine(
      appData([e], [leave(e.id, 'Yıllık İzin', '2026-07-27', '2026-08-02'), leave(e.id, 'Rapor', '2026-07-30', '2026-08-03'), leave(e.id, 'Yıllık İzin', '2026-08-20', '2026-08-20', { status: 'pending' })]),
      TODAY
    )
    // (çakışan kayıtlar yalnızca sayım örneği içindir)
    expect(eng.monthSummary(e.id, 2026, 7)).toMatchObject({ totals: { annual: 5, sick: 2 }, records: 2 })
    expect(eng.monthSummary(e.id, 2026, 8)).toMatchObject({ totals: { annual: 1, sick: 3 }, records: 2 })
  })
})

describe('puantaj', () => {
  const e1 = emp({ code: '1', fullName: 'Tam Ay', hireDate: '2024-01-01', birthDate: '1990-01-01' })
  const e2 = emp({ code: '2', fullName: 'Ay Ortası', hireDate: '2026-10-15', birthDate: '1990-01-01' })
  const e3 = emp({ code: '3', fullName: 'Sonra Başlayan', hireDate: '2026-11-16', birthDate: '1990-01-01' })
  const data = appData(
    [e1, e2, e3],
    [
      leave(e1.id, 'Yıllık İzin', '2026-10-26', '2026-10-31'),
      leave(e1.id, 'Rapor', '2026-10-05', '2026-10-06'),
      leave(e1.id, 'Yıllık İzin', '2026-10-12', '2026-10-12', { amountMode: 'half' }),
      leave(e1.id, 'Mazeret İzni', '2026-10-13', '2026-10-13', { amountMode: 'hours', hours: 2 }),
      leave(e1.id, 'Yıllık İzin', '2026-10-20', '2026-10-21', { status: 'pending' })
    ]
  )
  const eng = buildEngine(data, TODAY)

  it('günleri otomatik kodlar: izin, rapor, tatil, hafta tatili', () => {
    const rows = buildTimesheet(eng, 2026, 10, [])
    expect(rows.map((r) => r.employee.fullName)).toEqual(['Tam Ay', 'Ay Ortası'])
    const cells = rows[0].cells
    const code = (d: number): string => cells[d - 1].code
    expect(code(1)).toBe('Ç')
    expect(code(4)).toBe('HT') // Pazar
    expect(code(5)).toBe('R')
    expect(code(12)).toBe('Yİ')
    expect(cells[11].fraction).toBe(0.5)
    expect(cells[12]).toMatchObject({ code: 'Ç', hourlyLeave: true })
    expect(code(20)).toBe('Ç') // bekleyen izin puantaja yansımaz
    expect(code(26)).toBe('Yİ')
    expect(code(28)).toBe('Yİ') // yarım gün tatil, izinli
    expect(code(29)).toBe('RT')
    expect(code(31)).toBe('Yİ') // Cumartesi
    expect(rows[0].summary).toMatchObject({ annual: 5.5, sick: 2, holiday: 1, weeklyRest: 4, worked: 18.5, employedDays: 31, paidDays: 29 })
  })

  it('ay içinde işe giren personel için öncesi boş kalır', () => {
    const row = buildTimesheet(eng, 2026, 10, [])[1]
    expect(row.cells[13].category).toBe('none')
    expect(row.cells[14].code).toBe('Ç')
    expect(row.summary).toMatchObject({ employedDays: 17, paidDays: 17 })
  })

  it('eksiği olmayan tam ay 30 gün sayılır', () => {
    const row = buildTimesheet(eng, 2026, 12, [])[0]
    expect(row.summary).toMatchObject({ employedDays: 31, paidDays: 30 })
    const feb = buildTimesheet(eng, 2026, 2, [])[0]
    expect(feb.summary).toMatchObject({ employedDays: 28, paidDays: 30 })
  })

  it('elle girilen kod, fazla mesai ve tatilde çalışma', () => {
    const rows = buildTimesheet(eng, 2026, 10, [
      { employeeId: e1.id, date: '2026-10-07', code: 'D', overtime: 0, note: 'Habersiz' },
      { employeeId: e1.id, date: '2026-10-04', code: 'Ç', overtime: 3, note: '' },
      { employeeId: e1.id, date: '2026-10-08', code: '', overtime: 1.5, note: '' }
    ])
    const s = rows[0].summary
    expect(rows[0].cells[6]).toMatchObject({ code: 'D', manual: true, note: 'Habersiz' })
    expect(rows[0].cells[3]).toMatchObject({ code: 'Ç', workedOnRest: true })
    expect(rows[0].cells[7]).toMatchObject({ code: 'Ç', manual: false, overtime: 1.5 })
    expect(s).toMatchObject({ absent: 1, overtime: 4.5, workedOnRest: 1, weeklyRest: 3, paidDays: 28 })
  })

  it('Cumartesi çalışılmıyorsa çalışılmayan gün olarak işaretlenir', () => {
    const eng2 = buildEngine({ ...data, settings: { ...data.settings, saturdayIsWorkday: false } }, TODAY)
    const row = buildTimesheet(eng2, 2026, 12, [])[0]
    expect(row.cells[4].code).toBe('CT') // 5 Aralık Cumartesi
    expect(row.summary).toMatchObject({ saturdayOff: 4, weeklyRest: 4, worked: 23, paidDays: 30 })
  })
})

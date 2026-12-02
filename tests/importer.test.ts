import { describe, expect, it } from 'vitest'
import { buildHolidayMap } from '../src/shared/holidays'
import { guessType, planLeave } from '../src/shared/importer'
import type { CalcContext } from '../src/shared/leave'
import { DEFAULT_SETTINGS, type ImportLeaveRow } from '../src/shared/types'
import { TYPES, holidaysFor, typeId } from './helpers'

const ctx: CalcContext = { holidays: buildHolidayMap(holidaysFor(2025, 2026)), settings: DEFAULT_SETTINGS }
const row = (p: Partial<ImportLeaveRow>): ImportLeaveRow => ({
  rowNo: 2,
  fullName: 'ÖRNEK KİŞİ',
  startDate: null,
  endDate: null,
  typeText: '',
  description: '',
  daysRaw: '',
  statusText: '',
  ...p
})
const keep = { dayMode: 'keep' as const }

describe('Excel içe aktarma planı', () => {
  it('tarihi olmayan satırlar atlanır', () => {
    expect(planLeave(row({}), TYPES, ctx, keep)).toMatchObject({ skip: true, skipReason: 'Tarih girilmemiş' })
  })

  it('gün sayısı tarihlerle uyuşuyorsa otomatik hesap kullanılır', () => {
    const p = planLeave(row({ startDate: '2026-03-16', endDate: '2026-03-18', daysRaw: '3' }), TYPES, ctx, keep)
    expect(p).toMatchObject({ skip: false, amountMode: 'auto', endDate: '2026-03-18', days: 3, differs: false, status: 'approved', typeId: typeId('Yıllık İzin') })
  })

  it('bitiş tarihi işe dönüş günü olarak girilmişse düzeltilir', () => {
    const p = planLeave(row({ startDate: '2026-08-18', endDate: '2026-08-19', daysRaw: '1' }), TYPES, ctx, keep)
    expect(p).toMatchObject({ amountMode: 'auto', endDate: '2026-08-18', days: 1, differs: false })
    expect(p.note).toContain('işe dönüş')
  })

  it("uyuşmayan gün sayısında Excel'deki değer korunur ya da yeniden hesaplanır", () => {
    const r = row({ startDate: '2026-07-13', endDate: '2026-07-19', daysRaw: '7' })
    expect(planLeave(r, TYPES, ctx, keep)).toMatchObject({ amountMode: 'manual', manualDays: 7, days: 7, differs: true })
    expect(planLeave(r, TYPES, ctx, { dayMode: 'recalc' })).toMatchObject({ amountMode: 'auto', manualDays: null, days: 5, differs: true })
  })

  it('saatlik ve yarım günlük kayıtlar', () => {
    expect(planLeave(row({ startDate: '2025-12-17', daysRaw: '4 SAAT', description: 'HASTANE' }), TYPES, ctx, keep)).toMatchObject({
      amountMode: 'hours',
      hours: 4,
      endDate: '2025-12-17',
      typeId: typeId('Mazeret İzni')
    })
    expect(planLeave(row({ startDate: '2026-02-10', endDate: '2026-02-10', daysRaw: 'YARIM GÜN' }), TYPES, ctx, keep)).toMatchObject({ amountMode: 'half', days: 0.5 })
    expect(planLeave(row({ startDate: '2026-06-25', endDate: '2026-06-27', daysRaw: '1,5 GÜN' }), TYPES, ctx, keep)).toMatchObject({ amountMode: 'manual', manualDays: 1.5 })
  })

  it('bitiş tarihi yoksa gün sayısından bulunur', () => {
    const p = planLeave(row({ startDate: '2025-10-30', daysRaw: '5', description: 'ÜCRETLİ BABALIK İZNİ' }), TYPES, ctx, keep)
    expect(p).toMatchObject({ typeId: typeId('Babalık İzni'), endDate: '2025-11-04', amountMode: 'auto', days: 5 })
  })

  it('tür ve durum metinleri eşleştirilir', () => {
    expect(guessType(TYPES, 'Rapor', '').name).toBe('Rapor')
    expect(guessType(TYPES, 'ücretsiz izin', '').name).toBe('Ücretsiz İzin')
    expect(guessType(TYPES, '', '').name).toBe('Yıllık İzin')
    expect(planLeave(row({ startDate: '2026-01-05', endDate: '2026-01-05', statusText: 'Beklemede' }), TYPES, ctx, keep).status).toBe('pending')
    expect(planLeave(row({ startDate: '2026-01-05', endDate: '2026-01-05', statusText: 'İptal' }), TYPES, ctx, keep).status).toBe('cancelled')
  })
})

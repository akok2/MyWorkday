import { addDays, fmtDays, type ISODate } from './dates'
import { countLeaveDays, endDateForDays, hoursToDays, parseAmountText, type CalcContext } from './leave'
import type { AmountMode, Employee, ImportCommit, ImportEmployeeRow, ImportLeaveRow, ImportPreview, LeaveStatus, LeaveType } from './types'

export function normalizeName(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLocaleUpperCase('tr-TR')
}

export interface PlannedLeave {
  row: ImportLeaveRow
  skip: boolean
  skipReason: string
  employeeName: string
  typeId: number
  startDate: ISODate
  endDate: ISODate
  amountMode: AmountMode
  manualDays: number | null
  hours: number | null
  status: LeaveStatus
  description: string
  /** Kayda yazılacak gün sayısı */
  days: number
  /** Excel'deki değer ile uygulamanın hesabı farklıysa açıklama */
  note: string
  /** Excel'deki gün sayısı uygulamanın hesabından farklı */
  differs: boolean
}

export interface ImportOptions {
  /** keep: Excel'deki gün sayılarını koru · recalc: uygulama tarihlerden yeniden hesaplasın */
  dayMode: 'keep' | 'recalc'
}

function findType(types: LeaveType[], name: string): LeaveType | undefined {
  const n = normalizeName(name)
  return types.find((t) => normalizeName(t.name) === n)
}

/** Excel'deki "Kayıt Türü" ve açıklamadan izin türünü kestirir. */
export function guessType(types: LeaveType[], typeText: string, description: string): LeaveType {
  const fallback = types.find((t) => t.category === 'annual') ?? types[0]
  const direct = typeText ? findType(types, typeText) : undefined
  if (direct) return direct
  const d = normalizeName(`${typeText} ${description}`)
  const pick = (name: string): LeaveType | undefined => findType(types, name)
  if (/BABALIK/.test(d)) return pick('Babalık İzni') ?? pick('Mazeret İzni') ?? fallback
  if (/EVLİLİK|DÜĞÜN|NİKAH/.test(d)) return pick('Evlilik İzni') ?? pick('Mazeret İzni') ?? fallback
  if (/ÖLÜM|CENAZE|VEFAT/.test(d)) return pick('Ölüm İzni') ?? pick('Mazeret İzni') ?? fallback
  if (/ÜCRETSİZ/.test(d)) return pick('Ücretsiz İzin') ?? fallback
  if (/RAPOR|İSTİRAHAT/.test(d)) return pick('Rapor') ?? fallback
  if (/HASTANE|DOKTOR|MUAYENE|MAZERET/.test(d)) return pick('Mazeret İzni') ?? fallback
  return fallback
}

function parseStatus(text: string): LeaveStatus {
  const t = normalizeName(text)
  if (t.startsWith('BEKLE')) return 'pending'
  if (t.startsWith('İPTAL') || t.startsWith('IPTAL') || t.startsWith('RED')) return 'cancelled'
  return 'approved'
}

export function planLeave(row: ImportLeaveRow, types: LeaveType[], ctx: CalcContext, opts: ImportOptions, forcedType?: LeaveType): PlannedLeave {
  const type = forcedType ?? guessType(types, row.typeText, row.description)
  const plan: PlannedLeave = {
    row,
    skip: false,
    skipReason: '',
    employeeName: row.fullName.trim(),
    typeId: type.id,
    startDate: row.startDate ?? '',
    endDate: row.endDate ?? row.startDate ?? '',
    amountMode: 'auto',
    manualDays: null,
    hours: null,
    status: parseStatus(row.statusText),
    description: row.description.trim(),
    days: 0,
    note: '',
    differs: false
  }
  if (!row.fullName.trim()) return { ...plan, skip: true, skipReason: 'Personel adı yok' }
  if (!row.startDate) return { ...plan, skip: true, skipReason: 'Tarih girilmemiş' }

  const start = row.startDate
  let end = row.endDate && row.endDate >= start ? row.endDate : null
  if (row.endDate && row.endDate < start) plan.note = 'Bitiş tarihi başlangıçtan önce; tek gün olarak alındı. '
  const amount = parseAmountText(row.daysRaw)

  if (amount?.mode === 'hours') {
    plan.amountMode = 'hours'
    plan.hours = amount.hours
    plan.endDate = start
    plan.days = hoursToDays(amount.hours, ctx.settings)
    return plan
  }

  if (amount?.mode === 'days') {
    const n = amount.days
    if (n === 0.5 && (!end || end === start)) {
      plan.amountMode = 'half'
      plan.endDate = start
      plan.days = 0.5
      return plan
    }
    if (!end) {
      end = endDateForDays(start, n, type.countMode, ctx)
      const auto = countLeaveDays(start, end, type.countMode, ctx)
      plan.endDate = end
      if (auto === n) {
        plan.days = n
        plan.note += 'Bitiş tarihi gün sayısından hesaplandı.'
      } else {
        plan.amountMode = 'manual'
        plan.manualDays = n
        plan.days = n
      }
      return plan
    }
    const auto = countLeaveDays(start, end, type.countMode, ctx)
    if (auto === n) {
      plan.endDate = end
      plan.days = n
      return plan
    }
    if (end > start && countLeaveDays(start, addDays(end, -1), type.countMode, ctx) === n) {
      plan.endDate = addDays(end, -1)
      plan.days = n
      plan.note += 'Bitiş tarihi işe dönüş günü olarak yorumlandı.'
      return plan
    }
    plan.endDate = end
    plan.differs = true
    plan.note += `Excel: ${fmtDays(n)} gün · uygulamanın hesabı: ${fmtDays(auto)} gün.`
    if (opts.dayMode === 'keep') {
      plan.amountMode = 'manual'
      plan.manualDays = n
      plan.days = n
    } else {
      plan.days = auto
    }
    return plan
  }

  if (row.daysRaw.trim()) plan.note += `Gün sayısı okunamadı ("${row.daysRaw.trim()}"); tarihlerden hesaplandı. `
  plan.endDate = end ?? start
  plan.days = countLeaveDays(start, plan.endDate, type.countMode, ctx)
  return plan
}

export function planEmployee(row: ImportEmployeeRow): Omit<Employee, 'id'> {
  return {
    code: row.code.trim(),
    fullName: row.fullName.trim().replace(/\s+/g, ' '),
    nationalId: '',
    department: '',
    title: '',
    phone: '',
    hireDate: row.hireDate,
    birthDate: row.birthDate,
    terminationDate: null,
    seniorityStart: null,
    underground: false,
    extraDaysPerYear: 0,
    openingDate: null,
    openingBalance: row.carryOver || 0,
    notes: ''
  }
}

export function buildCommit(preview: ImportPreview, plans: PlannedLeave[], existingHolidayDates: Set<ISODate>): ImportCommit {
  return {
    employees: preview.employees.filter((e) => e.fullName.trim()).map(planEmployee),
    leaves: plans
      .filter((p) => !p.skip)
      .map((p) => ({
        employeeName: p.employeeName,
        typeId: p.typeId,
        startDate: p.startDate,
        endDate: p.endDate,
        amountMode: p.amountMode,
        manualDays: p.manualDays,
        hours: p.hours,
        status: p.status,
        description: p.description
      })),
    holidays: preview.holidays
      .filter((h) => !existingHolidayDates.has(h.date))
      .map((h) => ({ date: h.date, name: h.name || 'Tatil', halfDay: false, kind: 'custom' as const }))
  }
}

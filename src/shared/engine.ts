import { fullYearsBetween, makeISO, daysInMonth, minISO, round2, ymdBetween, type ISODate, type YMD } from './dates'
import { computeEntitlements, nextEntitlement, seniorityBase, type DatedValue, type Entitlement } from './entitlement'
import { buildHolidayMap } from './holidays'
import { recordAllocations, recordDays, type CalcContext, type DayAllocation } from './leave'
import type { AppData, Employee, LeaveCategory, LeaveRecord, LeaveType } from './types'

export interface ComputedLeave {
  record: LeaveRecord
  type: LeaveType
  days: number
  allocations: DayAllocation[]
}

export interface Balance {
  entitlements: Entitlement[]
  /** Bakiyeye giren hak edişlerin toplamı */
  earned: number
  /** Devreden izin */
  opening: number
  /** Onaylanmış yıllık izin kullanımı */
  used: number
  /** Onay bekleyen yıllık izin */
  pending: number
  remaining: number
  /** En son hak edişteki yıllık süre (henüz hak ediş yoksa 0) */
  annualDays: number
  next: Entitlement | null
  seniority: YMD | null
  age: number | null
}

export interface YearSummary {
  carried: number
  earned: number
  used: number
  remaining: number
}

export type CategoryTotals = Record<LeaveCategory, number>

export interface MonthSummary {
  totals: CategoryTotals
  /** Bu aya değen onaylı kayıt sayısı */
  records: number
}

const emptyTotals = (): CategoryTotals => ({ annual: 0, paid: 0, unpaid: 0, sick: 0, absent: 0 })

export interface Engine {
  today: ISODate
  ctx: CalcContext
  data: AppData
  typesById: Map<number, LeaveType>
  employeesById: Map<number, Employee>
  computed: Map<number, ComputedLeave>
  leavesOf(employeeId: number): ComputedLeave[]
  balance(employeeId: number, asOf?: ISODate): Balance
  yearSummary(employeeId: number, year: number): YearSummary
  monthSummary(employeeId: number, year: number, month: number): MonthSummary
}

export function buildEngine(data: AppData, today: ISODate): Engine {
  const ctx: CalcContext = { holidays: buildHolidayMap(data.holidays), settings: data.settings }
  const typesById = new Map(data.leaveTypes.map((t) => [t.id, t]))
  const employeesById = new Map(data.employees.map((e) => [e.id, e]))
  const computed = new Map<number, ComputedLeave>()
  const byEmployee = new Map<number, ComputedLeave[]>()

  for (const record of data.leaves) {
    const type = typesById.get(record.typeId)
    if (!type) continue
    const allocations = recordAllocations(record, type, ctx)
    const c: ComputedLeave = { record, type, days: recordDays(record, type, ctx), allocations }
    computed.set(record.id, c)
    const list = byEmployee.get(record.employeeId)
    if (list) list.push(c)
    else byEmployee.set(record.employeeId, [c])
  }
  for (const list of byEmployee.values()) {
    list.sort((a, b) => a.record.startDate.localeCompare(b.record.startDate) || a.record.id - b.record.id)
  }

  const leavesOf = (employeeId: number): ComputedLeave[] => byEmployee.get(employeeId) ?? []

  const unpaidOf = (employeeId: number): DatedValue[] => {
    const out: DatedValue[] = []
    for (const c of leavesOf(employeeId)) {
      if (c.record.status !== 'approved' || c.type.category !== 'unpaid') continue
      for (const a of c.allocations) if (a.value > 0) out.push({ date: a.date, value: a.value })
    }
    return out
  }

  const annualUsage = (employeeId: number, status: 'approved' | 'pending'): DatedValue[] => {
    const out: DatedValue[] = []
    for (const c of leavesOf(employeeId)) {
      if (c.record.status !== status || c.type.category !== 'annual') continue
      for (const a of c.allocations) if (a.value > 0) out.push({ date: a.date, value: a.value })
    }
    return out
  }

  const balanceCache = new Map<string, Balance>()

  const balance = (employeeId: number, asOf: ISODate = today): Balance => {
    const key = `${employeeId}|${asOf}`
    const hit = balanceCache.get(key)
    if (hit) return hit
    const emp = employeesById.get(employeeId)
    if (!emp) {
      return { entitlements: [], earned: 0, opening: 0, used: 0, pending: 0, remaining: 0, annualDays: 0, next: null, seniority: null, age: null }
    }
    const unpaid = unpaidOf(employeeId)
    const entitlements = computeEntitlements(emp, unpaid, data.settings, asOf)
    const from = emp.openingDate ?? ''
    const earned = entitlements.reduce((s, e) => s + (e.beforeOpening ? 0 : e.days), 0)
    const used = annualUsage(employeeId, 'approved').reduce((s, u) => s + (u.date >= from ? u.value : 0), 0)
    const pending = annualUsage(employeeId, 'pending').reduce((s, u) => s + (u.date >= from ? u.value : 0), 0)
    const opening = emp.openingBalance || 0
    const base = seniorityBase(emp)
    const refDate = emp.terminationDate ? minISO(emp.terminationDate, asOf) : asOf
    const result: Balance = {
      entitlements,
      earned: round2(earned),
      opening: round2(opening),
      used: round2(used),
      pending: round2(pending),
      remaining: round2(opening + earned - used),
      annualDays: entitlements.length ? entitlements[entitlements.length - 1].days : 0,
      next: nextEntitlement(emp, unpaid, data.settings, asOf),
      seniority: base && base <= refDate ? ymdBetween(base, refDate) : null,
      age: emp.birthDate ? fullYearsBetween(emp.birthDate, asOf) : null
    }
    balanceCache.set(key, result)
    return result
  }

  const yearSummary = (employeeId: number, year: number): YearSummary => {
    const emp = employeesById.get(employeeId)
    if (!emp) return { carried: 0, earned: 0, used: 0, remaining: 0 }
    const yearStart = makeISO(year, 1, 1)
    const yearEnd = makeISO(year, 12, 31)
    const from = emp.openingDate ?? ''
    const limit = minISO(today, yearEnd)
    const ents = computeEntitlements(emp, unpaidOf(employeeId), data.settings, limit).filter((e) => !e.beforeOpening)
    const usage = annualUsage(employeeId, 'approved').filter((u) => u.date >= from)
    let carried = !emp.openingDate || emp.openingDate <= yearEnd ? emp.openingBalance || 0 : 0
    let earned = 0
    let used = 0
    for (const e of ents) {
      if (e.date < yearStart) carried += e.days
      else earned += e.days
    }
    for (const u of usage) {
      if (u.date < yearStart) carried -= u.value
      else if (u.date <= yearEnd) used += u.value
    }
    return { carried: round2(carried), earned: round2(earned), used: round2(used), remaining: round2(carried + earned - used) }
  }

  const monthSummary = (employeeId: number, year: number, month: number): MonthSummary => {
    const start = makeISO(year, month, 1)
    const end = makeISO(year, month, daysInMonth(year, month))
    const totals = emptyTotals()
    let records = 0
    for (const c of leavesOf(employeeId)) {
      if (c.record.status !== 'approved') continue
      let touched = false
      for (const a of c.allocations) {
        if (a.date < start || a.date > end || a.value <= 0) continue
        touched = true
        totals[c.type.category] += a.value
      }
      if (touched) records++
    }
    for (const k of Object.keys(totals) as LeaveCategory[]) totals[k] = round2(totals[k])
    return { totals, records }
  }

  return { today, ctx, data, typesById, employeesById, computed, leavesOf, balance, yearSummary, monthSummary }
}

export function isActiveOn(emp: Employee, date: ISODate): boolean {
  if (emp.hireDate && emp.hireDate > date) return false
  if (emp.terminationDate && emp.terminationDate < date) return false
  return true
}

export function fmtSeniority(s: YMD | null): string {
  if (!s) return '—'
  const parts: string[] = []
  if (s.years) parts.push(`${s.years} yıl`)
  if (s.months) parts.push(`${s.months} ay`)
  if (!s.years && !s.months) parts.push(`${s.days} gün`)
  return parts.join(' ')
}

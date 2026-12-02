import { daysInMonth, makeISO, round2, type ISODate } from './dates'
import { isActiveOn, type Engine } from './engine'
import { classifyDay } from './leave'
import type { Employee, LeaveType, TimesheetOverride } from './types'

export type CellCategory = 'work' | 'weeklyRest' | 'saturdayOff' | 'holiday' | 'annual' | 'paid' | 'unpaid' | 'sick' | 'absent' | 'none'

export interface TimesheetCell {
  date: ISODate
  code: string
  category: CellCategory
  /** 1 = tam gün, 0,5 = yarım gün izin (kalan yarım gün çalışılmış sayılır) */
  fraction: number
  label: string
  color?: string
  manual: boolean
  halfHoliday: boolean
  hourlyLeave: boolean
  /** Tatil ya da hafta tatilinde çalışma */
  workedOnRest: boolean
  overtime: number
  note: string
  leaveId?: number
}

export interface TimesheetSummary {
  worked: number
  weeklyRest: number
  saturdayOff: number
  holiday: number
  annual: number
  paid: number
  unpaid: number
  sick: number
  absent: number
  overtime: number
  workedOnRest: number
  employedDays: number
  /** Ücrete esas gün (SGK prim günü tahmini) */
  paidDays: number
}

export interface TimesheetRow {
  employee: Employee
  cells: TimesheetCell[]
  summary: TimesheetSummary
}

/** Puantajda elle seçilebilen kodlar */
export const MANUAL_CODES: { code: string; label: string; category: CellCategory }[] = [
  { code: 'Ç', label: 'Çalıştı', category: 'work' },
  { code: 'D', label: 'Devamsız', category: 'absent' },
  { code: 'HT', label: 'Hafta tatili', category: 'weeklyRest' },
  { code: 'RT', label: 'Resmi tatil', category: 'holiday' },
  { code: 'CT', label: 'Çalışılmayan gün', category: 'saturdayOff' }
]

export const CATEGORY_NAMES: Record<CellCategory, string> = {
  work: 'Çalıştı',
  weeklyRest: 'Hafta tatili',
  saturdayOff: 'Çalışılmayan gün',
  holiday: 'Resmi tatil',
  annual: 'Yıllık izin',
  paid: 'Ücretli izin',
  unpaid: 'Ücretsiz izin',
  sick: 'Rapor',
  absent: 'Devamsız',
  none: 'Çalışmıyor'
}

function autoCell(engine: Engine, emp: Employee, date: ISODate): TimesheetCell {
  const base: TimesheetCell = {
    date,
    code: '',
    category: 'none',
    fraction: 1,
    label: '',
    manual: false,
    halfHoliday: false,
    hourlyLeave: false,
    workedOnRest: false,
    overtime: 0,
    note: ''
  }
  if (!isActiveOn(emp, date)) {
    base.label = emp.hireDate && emp.hireDate > date ? 'Henüz işe başlamadı' : 'İşten ayrıldı'
    return base
  }
  const cls = classifyDay(date, engine.ctx, !engine.ctx.settings.saturdayIsWorkday)
  let hourlyNote = ''
  for (const c of engine.leavesOf(emp.id)) {
    const r = c.record
    if (r.status !== 'approved' || r.startDate > date) continue
    const alloc = c.allocations.find((a) => a.date === date)
    if (!alloc || alloc.value <= 0) continue
    if (r.amountMode === 'hours') {
      hourlyNote = `${c.type.name}: ${r.hours ?? 0} saat`
      continue
    }
    return {
      ...base,
      code: c.type.code,
      category: c.type.category,
      fraction: r.amountMode === 'half' ? 0.5 : 1,
      label: r.amountMode === 'half' ? `${c.type.name} (yarım gün)` : c.type.name,
      color: c.type.color,
      leaveId: r.id
    }
  }
  if (cls.kind === 'holiday') return { ...base, code: 'RT', category: 'holiday', label: cls.holidayName ?? 'Resmi tatil' }
  if (cls.kind === 'weeklyRest') return { ...base, code: 'HT', category: 'weeklyRest', label: 'Hafta tatili' }
  if (cls.kind === 'saturdayOff') return { ...base, code: 'CT', category: 'saturdayOff', label: 'Çalışılmayan gün' }
  const cell: TimesheetCell = { ...base, code: 'Ç', category: 'work', label: 'Çalıştı' }
  if (cls.kind === 'halfHoliday') {
    cell.halfHoliday = true
    cell.label = `Çalıştı · ${cls.holidayName} (yarım gün tatil)`
  }
  if (hourlyNote) {
    cell.hourlyLeave = true
    cell.label = `Çalıştı · ${hourlyNote}`
  }
  return cell
}

export function summarize(cells: TimesheetCell[], monthDays: number): TimesheetSummary {
  const s: TimesheetSummary = {
    worked: 0,
    weeklyRest: 0,
    saturdayOff: 0,
    holiday: 0,
    annual: 0,
    paid: 0,
    unpaid: 0,
    sick: 0,
    absent: 0,
    overtime: 0,
    workedOnRest: 0,
    employedDays: 0,
    paidDays: 0
  }
  for (const c of cells) {
    s.overtime += c.overtime || 0
    if (c.category === 'none') continue
    s.employedDays++
    if (c.workedOnRest) s.workedOnRest++
    switch (c.category) {
      case 'work':
        s.worked += 1
        break
      case 'weeklyRest':
        s.weeklyRest += 1
        break
      case 'saturdayOff':
        s.saturdayOff += 1
        break
      case 'holiday':
        s.holiday += 1
        break
      default:
        s[c.category] += c.fraction
        if (c.fraction < 1) s.worked += 1 - c.fraction
    }
  }
  s.overtime = round2(s.overtime)
  // Ay boyunca eksiksiz çalışan için 30 gün; eksik gün (rapor, ücretsiz izin, devamsızlık) ya da
  // ay içinde giriş/çıkış varsa takvim günü üzerinden hesaplanır.
  const missing = Math.floor(s.unpaid + s.sick + s.absent + 1e-9)
  if (s.employedDays === monthDays && missing === 0) s.paidDays = 30
  else s.paidDays = Math.max(0, Math.min(30, s.employedDays - missing))
  return s
}

export function buildTimesheet(engine: Engine, year: number, month: number, overrides: TimesheetOverride[]): TimesheetRow[] {
  const n = daysInMonth(year, month)
  const monthStart = makeISO(year, month, 1)
  const monthEnd = makeISO(year, month, n)
  const ovMap = new Map<string, TimesheetOverride>()
  for (const o of overrides) ovMap.set(`${o.employeeId}|${o.date}`, o)

  const employees = engine.data.employees
    .filter((e) => (!e.hireDate || e.hireDate <= monthEnd) && (!e.terminationDate || e.terminationDate >= monthStart))
    .sort(compareEmployees)

  return employees.map((employee) => {
    const cells: TimesheetCell[] = []
    for (let d = 1; d <= n; d++) {
      const date = makeISO(year, month, d)
      let cell = autoCell(engine, employee, date)
      const ov = ovMap.get(`${employee.id}|${date}`)
      if (ov && cell.category !== 'none') {
        if (ov.code) {
          const def = MANUAL_CODES.find((m) => m.code === ov.code)
          if (def) {
            const wasRest = cell.category === 'holiday' || cell.category === 'weeklyRest'
            cell = {
              ...cell,
              code: def.code,
              category: def.category,
              fraction: 1,
              label: `${def.label} (elle girildi)`,
              color: undefined,
              manual: true,
              leaveId: undefined,
              workedOnRest: def.category === 'work' && wasRest
            }
          }
        }
        cell.overtime = ov.overtime || 0
        cell.note = ov.note || ''
      }
      cells.push(cell)
    }
    return { employee, cells, summary: summarize(cells, n) }
  })
}

export function compareEmployees(a: Employee, b: Employee): number {
  const na = Number(a.code)
  const nb = Number(b.code)
  const aNum = a.code !== '' && Number.isFinite(na)
  const bNum = b.code !== '' && Number.isFinite(nb)
  if (aNum && bNum && na !== nb) return na - nb
  if (aNum !== bNum) return aNum ? -1 : 1
  return a.fullName.localeCompare(b.fullName, 'tr')
}

/** Puantaj çıktılarının altına yazılan kod açıklaması. */
export function timesheetLegend(types: LeaveType[]): string {
  const active = types.filter((x) => x.active)
  return [
    'Ç = çalıştı',
    'HT = hafta tatili',
    'RT = resmi tatil',
    'CT = çalışılmayan gün',
    ...(active.some((x) => x.code === 'D') ? [] : ['D = devamsız']),
    ...active.map((x) => `${x.code} = ${x.name}`),
    '½ = yarım gün'
  ].join(' · ')
}

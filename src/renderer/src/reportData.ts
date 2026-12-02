import { daysInMonth, fmtDays, formatTR, makeISO, MONTHS_TR, WEEKDAYS_SHORT_TR, WEEKDAYS_TR, weekday } from '../../shared/dates'
import { fmtSeniority, type ComputedLeave, type Engine, type MonthSummary, type YearSummary } from '../../shared/engine'
import { returnDate } from '../../shared/leave'
import { compareEmployees, timesheetLegend, type TimesheetRow } from '../../shared/timesheet'
import { STATUS_LABEL, type Employee, type XCell, type XSheet, type XWorkbook } from '../../shared/types'

/** Verilen aralıkta (kısmen de olsa) çalışan personel. */
export function employedBetween(engine: Engine, start: string, end: string): Employee[] {
  return engine.data.employees.filter((e) => (!e.hireDate || e.hireDate <= end) && (!e.terminationDate || e.terminationDate >= start)).sort(compareEmployees)
}

export interface MonthRow {
  emp: Employee
  summary: MonthSummary
}

export function monthRows(engine: Engine, year: number, month: number): MonthRow[] {
  const start = makeISO(year, month, 1)
  const end = makeISO(year, month, daysInMonth(year, month))
  return employedBetween(engine, start, end).map((emp) => ({ emp, summary: engine.monthSummary(emp.id, year, month) }))
}

export interface YearRow {
  emp: Employee
  summary: YearSummary
  /** Aylara göre onaylı yıllık izin günü (Ocak → Aralık) */
  months: number[]
}

export function yearRows(engine: Engine, year: number): YearRow[] {
  return employedBetween(engine, makeISO(year, 1, 1), makeISO(year, 12, 31)).map((emp) => ({
    emp,
    summary: engine.yearSummary(emp.id, year),
    months: MONTHS_TR.map((_, i) => engine.monthSummary(emp.id, year, i + 1).totals.annual)
  }))
}

export function amountText(c: ComputedLeave): string {
  return c.record.amountMode === 'hours' ? `${fmtDays(c.record.hours)} saat` : fmtDays(c.days)
}

const company = (engine: Engine): string => engine.data.settings.companyName || ''
const sub = (engine: Engine, text: string): string => [company(engine), text].filter(Boolean).join(' · ')
const neg = (n: number): XCell => (n < 0 ? { v: n, color: 'B91C1C', bold: true } : { v: n })

/* ---------- Excel sayfaları ---------- */

export function sheetEmployees(engine: Engine): XSheet {
  const rows = [...engine.data.employees].sort(compareEmployees).map((e) => {
    const b = engine.balance(e.id)
    return [
      e.code,
      e.fullName,
      e.department,
      e.title,
      e.hireDate ? formatTR(e.hireDate) : '',
      e.birthDate ? formatTR(e.birthDate) : '',
      fmtSeniority(b.seniority),
      b.age,
      b.annualDays,
      b.opening,
      b.earned,
      b.used,
      neg(b.remaining),
      b.next ? formatTR(b.next.date) : '',
      b.next ? b.next.days : null,
      e.terminationDate ? `Ayrıldı (${formatTR(e.terminationDate)})` : b.remaining < 0 ? 'Eksi bakiye' : 'Aktif'
    ]
  })
  return {
    name: 'Personel',
    title: 'Personel ve yıllık izin bakiyeleri',
    subtitle: sub(engine, `${formatTR(engine.today)} itibarıyla`),
    freezeColumns: 2,
    landscape: true,
    columns: [
      { header: 'Personel No', width: 11 },
      { header: 'Ad Soyad', width: 26 },
      { header: 'Departman', width: 16 },
      { header: 'Görev', width: 16 },
      { header: 'İşe Giriş', width: 12 },
      { header: 'Doğum Tarihi', width: 12 },
      { header: 'Kıdem', width: 13 },
      { header: 'Yaş', width: 6, align: 'right' },
      { header: 'Yıllık Hak (gün)', width: 10, align: 'right' },
      { header: 'Devreden', width: 10, align: 'right' },
      { header: 'Hak Edilen', width: 10, align: 'right' },
      { header: 'Kullanılan', width: 10, align: 'right' },
      { header: 'Kalan', width: 9, align: 'right' },
      { header: 'Sonraki Hak Ediş', width: 13 },
      { header: 'Gün', width: 6, align: 'right' },
      { header: 'Durum', width: 18 }
    ],
    rows
  }
}

export function sheetLeaves(engine: Engine, list: ComputedLeave[], title = 'İzin ve rapor kayıtları'): XSheet {
  return {
    name: 'İzin Kayıtları',
    title,
    subtitle: sub(engine, `${list.length} kayıt`),
    freezeColumns: 1,
    landscape: true,
    columns: [
      { header: 'Ad Soyad', width: 26 },
      { header: 'Kayıt Türü', width: 16 },
      { header: 'Başlangıç', width: 12 },
      { header: 'Bitiş', width: 12 },
      { header: 'İşe Başlama', width: 12 },
      { header: 'Gün Sayısı', width: 10, align: 'right' },
      { header: 'Saat', width: 7, align: 'right' },
      { header: 'Onay Durumu', width: 12 },
      { header: 'Açıklama', width: 34 }
    ],
    rows: list.map((c) => [
      engine.employeesById.get(c.record.employeeId)?.fullName ?? '',
      c.type.name,
      formatTR(c.record.startDate),
      formatTR(c.record.endDate),
      c.record.amountMode === 'hours' ? '' : formatTR(returnDate(c.record.endDate, engine.ctx)),
      c.days,
      c.record.amountMode === 'hours' ? c.record.hours : null,
      STATUS_LABEL[c.record.status],
      c.record.description
    ])
  }
}

export function sheetHolidays(engine: Engine): XSheet {
  return {
    name: 'Resmi Tatiller',
    title: 'Resmi tatiller',
    columns: [
      { header: 'Tarih', width: 12 },
      { header: 'Gün', width: 12 },
      { header: 'Tatil Adı', width: 40 },
      { header: 'Süre', width: 12 }
    ],
    rows: engine.data.holidays.map((h) => [formatTR(h.date), WEEKDAYS_TR[weekday(h.date)], h.name, h.halfDay ? 'Yarım gün' : 'Tam gün'])
  }
}

export function sheetYearly(engine: Engine, year: number): XSheet {
  const rows = yearRows(engine, year)
  return {
    name: `Yıllık Özet ${year}`,
    title: `${year} yılı yıllık izin özeti`,
    subtitle: sub(engine, 'Devreden + yıl içinde hak edilen − kullanılan = kalan'),
    freezeColumns: 1,
    landscape: true,
    columns: [
      { header: 'Ad Soyad', width: 26 },
      { header: 'İşe Giriş', width: 12 },
      { header: 'Devreden', width: 10, align: 'right' },
      { header: 'Hak Edilen', width: 10, align: 'right' },
      { header: 'Toplam Hak', width: 10, align: 'right' },
      { header: 'Kullanılan', width: 10, align: 'right' },
      { header: 'Kalan', width: 9, align: 'right' },
      ...MONTHS_TR.map((m) => ({ header: m.slice(0, 3), width: 6, align: 'right' as const }))
    ],
    rows: rows.map((r) => [
      r.emp.fullName,
      r.emp.hireDate ? formatTR(r.emp.hireDate) : '',
      neg(r.summary.carried),
      r.summary.earned,
      neg(r.summary.carried + r.summary.earned),
      r.summary.used,
      neg(r.summary.remaining),
      ...r.months.map((m) => (m ? m : null))
    ])
  }
}

export function sheetMonthly(engine: Engine, year: number, month: number): XSheet {
  const rows = monthRows(engine, year, month)
  const total = (k: keyof MonthSummary['totals']): number => rows.reduce((s, r) => s + r.summary.totals[k], 0)
  return {
    name: `${MONTHS_TR[month - 1]} ${year}`,
    title: `${MONTHS_TR[month - 1]} ${year} izin ve rapor raporu`,
    subtitle: sub(engine, 'Yalnızca onaylı kayıtlar; aya düşen günler'),
    freezeColumns: 1,
    columns: [
      { header: 'Ad Soyad', width: 28 },
      { header: 'Yıllık İzin (gün)', width: 12, align: 'right' },
      { header: 'Ücretli İzin (gün)', width: 12, align: 'right' },
      { header: 'Rapor (takvim günü)', width: 13, align: 'right' },
      { header: 'Ücretsiz İzin (gün)', width: 13, align: 'right' },
      { header: 'Devamsızlık (gün)', width: 13, align: 'right' },
      { header: 'Onaylı Kayıt', width: 10, align: 'right' }
    ],
    rows: [
      ...rows.map((r) => [r.emp.fullName, r.summary.totals.annual, r.summary.totals.paid, r.summary.totals.sick, r.summary.totals.unpaid, r.summary.totals.absent, r.summary.records]),
      [
        { v: 'TOPLAM', bold: true },
        { v: total('annual'), bold: true },
        { v: total('paid'), bold: true },
        { v: total('sick'), bold: true },
        { v: total('unpaid'), bold: true },
        { v: total('absent'), bold: true },
        { v: rows.reduce((s, r) => s + r.summary.records, 0), bold: true }
      ]
    ]
  }
}

const TS_FILL: Record<string, string> = {
  weeklyRest: 'E5E7EB',
  saturdayOff: 'E5E7EB',
  holiday: 'FDE9C4',
  annual: 'BFD4FF',
  paid: 'DDD0FB',
  unpaid: 'F8D7A8',
  sick: 'F9C7C7',
  absent: '374151',
  none: 'F1F5F9'
}

export function sheetTimesheet(engine: Engine, rows: TimesheetRow[], year: number, month: number): XSheet {
  const n = daysInMonth(year, month)
  const days = Array.from({ length: n }, (_, i) => makeISO(year, month, i + 1))
  return {
    name: `Puantaj ${MONTHS_TR[month - 1]} ${year}`,
    title: `${MONTHS_TR[month - 1]} ${year} puantaj cetveli`,
    subtitle: company(engine) || undefined,
    freezeColumns: 2,
    landscape: true,
    columns: [
      { header: 'No', width: 5 },
      { header: 'Ad Soyad', width: 24 },
      ...days.map((d) => ({ header: `${Number(d.slice(8))}\n${WEEKDAYS_SHORT_TR[weekday(d)]}`, width: 4.3, align: 'center' as const })),
      { header: 'Çalışılan', width: 8, align: 'right' as const },
      { header: 'Hafta Tatili', width: 7, align: 'right' as const },
      { header: 'Resmi Tatil', width: 7, align: 'right' as const },
      { header: 'Yıllık İzin', width: 7, align: 'right' as const },
      { header: 'Ücretli İzin', width: 7, align: 'right' as const },
      { header: 'Rapor', width: 7, align: 'right' as const },
      { header: 'Ücretsiz İzin', width: 8, align: 'right' as const },
      { header: 'Devamsız', width: 8, align: 'right' as const },
      { header: 'Fazla Mesai (saat)', width: 8, align: 'right' as const },
      { header: 'Ücrete Esas Gün', width: 8, align: 'right' as const }
    ],
    rows: rows.map((r) => [
      r.employee.code,
      r.employee.fullName,
      ...r.cells.map((c): XCell => ({
        v: c.category === 'none' ? '' : c.fraction < 1 ? `½${c.code}` : c.code,
        align: 'center',
        fill: TS_FILL[c.category],
        color: c.category === 'absent' ? 'FFFFFF' : undefined,
        bold: c.manual
      })),
      r.summary.worked,
      r.summary.weeklyRest + r.summary.saturdayOff,
      r.summary.holiday,
      r.summary.annual,
      r.summary.paid,
      r.summary.sick,
      r.summary.unpaid,
      r.summary.absent,
      r.summary.overtime,
      { v: r.summary.paidDays, bold: true }
    ]),
    footnotes: [
      `Kodlar: ${timesheetLegend(engine.data.leaveTypes)}`,
      'Ücrete esas gün: ay boyunca eksiği olmayan personel için 30; rapor, ücretsiz izin, devamsızlık ya da ay içinde giriş/çıkış varsa takvim günü üzerinden hesaplanır. Bordro öncesinde kontrol edin.'
    ]
  }
}

export function workbookAll(engine: Engine): XWorkbook {
  const all = [...engine.computed.values()].sort((a, b) => a.record.startDate.localeCompare(b.record.startDate))
  const year = Number(engine.today.slice(0, 4))
  return {
    fileName: `MyWorkday-${engine.today}`,
    sheets: [sheetEmployees(engine), sheetLeaves(engine, all), sheetYearly(engine, year), sheetHolidays(engine)]
  }
}

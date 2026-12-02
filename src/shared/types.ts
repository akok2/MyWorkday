import type { ISODate } from './dates'

export interface Employee {
  id: number
  /** Personel / sicil no */
  code: string
  fullName: string
  nationalId: string
  department: string
  title: string
  phone: string
  hireDate: ISODate | null
  birthDate: ISODate | null
  terminationDate: ISODate | null
  /** Yıllık izin kıdemi farklı bir tarihten başlıyorsa (aynı işverendeki önceki hizmet vb.). Boşsa işe giriş tarihi. */
  seniorityStart: ISODate | null
  /** Yer altı işlerinde çalışan (İş K. md. 53: +4 gün) */
  underground: boolean
  /** Sözleşme / TİS ile her hak edişe eklenen gün */
  extraDaysPerYear: number
  /** Devir tarihi: girilirse bu tarihten önceki hak ediş ve kullanımlar hesaba katılmaz. */
  openingDate: ISODate | null
  /** Devreden izin (gün) */
  openingBalance: number
  notes: string
}

export type LeaveCategory = 'annual' | 'paid' | 'unpaid' | 'sick' | 'absent'
export type CountMode = 'workdays' | 'calendar'

export interface LeaveType {
  id: number
  name: string
  /** Puantaj kodu (Yİ, R, Üİ …) */
  code: string
  category: LeaveCategory
  countMode: CountMode
  color: string
  builtin: boolean
  active: boolean
  sort: number
}

export type LeaveStatus = 'approved' | 'pending' | 'cancelled'
/** auto: tarihlerden hesapla · manual: gün elle girildi · half: yarım gün · hours: saatlik */
export type AmountMode = 'auto' | 'manual' | 'half' | 'hours'

export interface LeaveRecord {
  id: number
  employeeId: number
  typeId: number
  startDate: ISODate
  /** İzinli olunan son gün (dahil) */
  endDate: ISODate
  amountMode: AmountMode
  manualDays: number | null
  hours: number | null
  status: LeaveStatus
  description: string
  createdAt: string
}

export type HolidayKind = 'official' | 'religious' | 'custom'

export interface Holiday {
  id: number
  date: ISODate
  name: string
  /** Öğleden sonra başlayan yarım gün tatil (arife, 28 Ekim) */
  halfDay: boolean
  kind: HolidayKind
}

export interface Settings {
  companyName: string
  /** Hafta tatili günü: 0 = Pazar … 6 = Cumartesi */
  weeklyRestDay: number
  /** Cumartesi günleri çalışılıyor mu (puantaj varsayılanı) */
  saturdayIsWorkday: boolean
  /** Cumartesi yıllık izin gününden sayılır mı (mevzuatta sayılır) */
  saturdayCountsAsLeave: boolean
  /** Yarım gün tatile denk gelen izin günü kaç gün düşülür */
  halfDayHolidayLeaveValue: number
  /** Saatlik izinlerin güne çevrilmesinde kullanılan günlük çalışma saati */
  dailyWorkHours: number
  /** 1–5 yıl (5 dahil) */
  tier1Days: number
  /** 5 yıldan fazla – 15 yıldan az */
  tier2Days: number
  /** 15 yıl ve üzeri */
  tier3Days: number
  /** Bu yaş ve altı için asgari süre uygulanır */
  youngAgeMax: number
  /** Bu yaş ve üstü için asgari süre uygulanır */
  seniorAgeMin: number
  ageMinDays: number
  undergroundExtraDays: number
  /** Ücretsiz izin günleri hak ediş tarihini öteler (İş K. md. 54) */
  unpaidShiftsAnniversary: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  companyName: '',
  weeklyRestDay: 0,
  saturdayIsWorkday: true,
  saturdayCountsAsLeave: true,
  halfDayHolidayLeaveValue: 0.5,
  dailyWorkHours: 7.5,
  tier1Days: 14,
  tier2Days: 20,
  tier3Days: 26,
  youngAgeMax: 18,
  seniorAgeMin: 50,
  ageMinDays: 20,
  undergroundExtraDays: 4,
  unpaidShiftsAnniversary: true
}

/** Puantajda elle girilen hücre */
export interface TimesheetOverride {
  employeeId: number
  date: ISODate
  /** Boş metin = otomatik değer kalsın (yalnızca fazla mesai / not girilmiş) */
  code: string
  overtime: number
  note: string
}

export interface AppData {
  employees: Employee[]
  leaveTypes: LeaveType[]
  leaves: LeaveRecord[]
  holidays: Holiday[]
  /** Varsayılan tatilleri yüklenmiş yıllar */
  holidayYears: number[]
  settings: Settings
}

export const STATUS_LABEL: Record<LeaveStatus, string> = {
  approved: 'Onaylandı',
  pending: 'Beklemede',
  cancelled: 'İptal'
}

export const CATEGORY_LABEL: Record<LeaveCategory, string> = {
  annual: 'Yıllık izin (bakiyeden düşer)',
  paid: 'Ücretli izin',
  unpaid: 'Ücretsiz izin',
  sick: 'Rapor / istirahat',
  absent: 'Devamsızlık'
}

export const DEFAULT_LEAVE_TYPES: Omit<LeaveType, 'id'>[] = [
  { name: 'Yıllık İzin', code: 'Yİ', category: 'annual', countMode: 'workdays', color: '#2563eb', builtin: true, active: true, sort: 1 },
  { name: 'Mazeret İzni', code: 'Mİ', category: 'paid', countMode: 'workdays', color: '#7c3aed', builtin: true, active: true, sort: 2 },
  { name: 'Ücretsiz İzin', code: 'Üİ', category: 'unpaid', countMode: 'calendar', color: '#b45309', builtin: true, active: true, sort: 3 },
  { name: 'Rapor', code: 'R', category: 'sick', countMode: 'calendar', color: '#dc2626', builtin: true, active: true, sort: 4 },
  { name: 'Babalık İzni', code: 'Bİ', category: 'paid', countMode: 'workdays', color: '#0891b2', builtin: false, active: true, sort: 5 },
  { name: 'Evlilik İzni', code: 'Eİ', category: 'paid', countMode: 'workdays', color: '#db2777', builtin: false, active: true, sort: 6 },
  { name: 'Ölüm İzni', code: 'Öİ', category: 'paid', countMode: 'workdays', color: '#475569', builtin: false, active: true, sort: 7 },
  { name: 'Doğum İzni', code: 'Dİ', category: 'sick', countMode: 'calendar', color: '#e11d48', builtin: false, active: true, sort: 8 },
  { name: 'Devamsızlık', code: 'D', category: 'absent', countMode: 'workdays', color: '#111827', builtin: false, active: true, sort: 9 },
  { name: 'Diğer', code: 'Dğ', category: 'paid', countMode: 'workdays', color: '#0d9488', builtin: true, active: true, sort: 10 }
]

/* ---------- Excel içe aktarma ---------- */

export interface ImportEmployeeRow {
  code: string
  fullName: string
  hireDate: ISODate | null
  birthDate: ISODate | null
  carryOver: number
}

export interface ImportLeaveRow {
  rowNo: number
  fullName: string
  startDate: ISODate | null
  endDate: ISODate | null
  typeText: string
  description: string
  /** Excel'deki "Gün Sayısı" hücresi (sayı ya da "4 SAAT", "YARIM GÜN" gibi metin) */
  daysRaw: string
  statusText: string
}

export interface ImportHolidayRow {
  date: ISODate
  name: string
}

export interface ImportPreview {
  fileName: string
  employees: ImportEmployeeRow[]
  leaves: ImportLeaveRow[]
  holidays: ImportHolidayRow[]
  warnings: string[]
}

export interface ImportCommit {
  employees: Omit<Employee, 'id'>[]
  /** employeeName ile eşleştirilir */
  leaves: (Omit<LeaveRecord, 'id' | 'employeeId' | 'createdAt'> & { employeeName: string })[]
  holidays: Omit<Holiday, 'id'>[]
}

/* ---------- Excel dışa aktarma ---------- */

export interface XCell {
  v: string | number | null
  bold?: boolean
  /** RRGGBB */
  fill?: string
  color?: string
  align?: 'left' | 'center' | 'right'
}

export interface XSheet {
  name: string
  title?: string
  subtitle?: string
  columns: { header: string; width?: number; align?: 'left' | 'center' | 'right' }[]
  rows: (string | number | null | XCell)[][]
  /** Sabitlenecek soldaki sütun sayısı */
  freezeColumns?: number
  landscape?: boolean
  footnotes?: string[]
}

export interface XWorkbook {
  fileName: string
  sheets: XSheet[]
}

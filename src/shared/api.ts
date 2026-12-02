import type {
  AppData,
  Employee,
  Holiday,
  ImportCommit,
  ImportPreview,
  LeaveRecord,
  LeaveType,
  Settings,
  TimesheetOverride,
  XWorkbook
} from './types'

export type EmployeeInput = Omit<Employee, 'id'> & { id?: number }
export type LeaveInput = Omit<LeaveRecord, 'id' | 'createdAt'> & { id?: number }
export type HolidayInput = Omit<Holiday, 'id'> & { id?: number }
export type LeaveTypeInput = Omit<LeaveType, 'id' | 'builtin'> & { id?: number }

export interface ImportResult {
  employeesAdded: number
  employeesMatched: number
  leavesAdded: number
  leavesSkipped: number
  holidaysAdded: number
}

export interface AppInfo {
  version: string
  dataFile: string
  platform: string
}

export interface ActionResult {
  ok: boolean
  message?: string
}

/** Arayüzün ana süreçten kullanabildiği işlemler. */
export interface Api {
  getData(): Promise<AppData>
  saveEmployee(e: EmployeeInput): Promise<number>
  deleteEmployee(id: number): Promise<void>
  saveLeave(l: LeaveInput): Promise<number>
  deleteLeave(id: number): Promise<void>
  saveHoliday(h: HolidayInput): Promise<number>
  deleteHoliday(id: number): Promise<void>
  /** Varsayılan tatilleri henüz yüklenmemiş yıllar için ekler. */
  ensureHolidayYears(years: number[]): Promise<void>
  /** Yılın tatillerini silip varsayılanları yeniden yükler. */
  resetHolidayYear(year: number): Promise<void>
  saveLeaveType(t: LeaveTypeInput): Promise<number>
  deleteLeaveType(id: number): Promise<ActionResult>
  saveSettings(s: Partial<Settings>): Promise<void>
  getTimesheet(year: number, month: number): Promise<TimesheetOverride[]>
  saveTimesheetCell(o: TimesheetOverride): Promise<void>
  pickImportFile(): Promise<ImportPreview | null>
  commitImport(c: ImportCommit): Promise<ImportResult>
  exportWorkbook(wb: XWorkbook): Promise<string | null>
  savePdf(opts: { fileName: string; landscape: boolean }): Promise<string | null>
  openFile(path: string): Promise<void>
  backup(): Promise<string | null>
  restore(): Promise<ActionResult>
  appInfo(): Promise<AppInfo>
  showDataFolder(): Promise<void>
}

export const API_METHODS: (keyof Api)[] = [
  'getData',
  'saveEmployee',
  'deleteEmployee',
  'saveLeave',
  'deleteLeave',
  'saveHoliday',
  'deleteHoliday',
  'ensureHolidayYears',
  'resetHolidayYear',
  'saveLeaveType',
  'deleteLeaveType',
  'saveSettings',
  'getTimesheet',
  'saveTimesheetCell',
  'pickImportFile',
  'commitImport',
  'exportWorkbook',
  'savePdf',
  'openFile',
  'backup',
  'restore',
  'appInfo',
  'showDataFolder'
]

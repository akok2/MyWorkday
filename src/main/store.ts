import { DatabaseSync } from 'node:sqlite'
import { existsSync, rmSync } from 'node:fs'
import type { EmployeeInput, HolidayInput, ImportResult, LeaveInput, LeaveTypeInput } from '../shared/api'
import { daysInMonth, isValidISO, makeISO, type ISODate } from '../shared/dates'
import { defaultHolidays } from '../shared/holidays'
import { normalizeName } from '../shared/importer'
import {
  DEFAULT_LEAVE_TYPES,
  DEFAULT_SETTINGS,
  type AmountMode,
  type AppData,
  type CountMode,
  type Employee,
  type Holiday,
  type HolidayKind,
  type ImportCommit,
  type LeaveCategory,
  type LeaveRecord,
  type LeaveStatus,
  type LeaveType,
  type Settings,
  type TimesheetOverride
} from '../shared/types'

const SCHEMA_VERSION = 1

type Row = Record<string, unknown>

const str = (v: unknown, max = 500): string => (v == null ? '' : String(v).trim().slice(0, max))
const dateOrNull = (v: unknown): ISODate | null => (isValidISO(v) ? v : null)
const num = (v: unknown, fallback = 0): number => {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : fallback
}
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback)

const CATEGORIES: readonly LeaveCategory[] = ['annual', 'paid', 'unpaid', 'sick', 'absent']
const COUNT_MODES: readonly CountMode[] = ['workdays', 'calendar']
const STATUSES: readonly LeaveStatus[] = ['approved', 'pending', 'cancelled']
const AMOUNT_MODES: readonly AmountMode[] = ['auto', 'manual', 'half', 'hours']
const HOLIDAY_KINDS: readonly HolidayKind[] = ['official', 'religious', 'custom']

export class Store {
  private db: DatabaseSync

  constructor(readonly file: string) {
    this.db = new DatabaseSync(file)
    this.db.exec('PRAGMA foreign_keys = ON')
    this.migrate()
  }

  close(): void {
    try {
      this.db.close()
    } catch {
      /* zaten kapalı */
    }
  }

  /** Dosyanın bu uygulamaya ait geçerli bir veritabanı olup olmadığını denetler. */
  static isValidDatabase(file: string): boolean {
    let db: DatabaseSync | null = null
    try {
      db = new DatabaseSync(file, { readOnly: true })
      const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]
      const names = new Set(tables.map((t) => t.name))
      const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
      return names.has('employees') && names.has('leaves') && names.has('holidays') && version >= 1 && version <= SCHEMA_VERSION
    } catch {
      return false
    } finally {
      db?.close()
    }
  }

  private txDepth = 0

  /** İç içe çağrılabilir: en dıştaki çağrı tek bir işlem (transaction) açar. */
  private tx<T>(fn: () => T): T {
    if (this.txDepth > 0) return fn()
    this.db.exec('BEGIN')
    this.txDepth++
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (err) {
      this.db.exec('ROLLBACK')
      throw err
    } finally {
      this.txDepth--
    }
  }

  private migrate(): void {
    const version = (this.db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
    if (version > SCHEMA_VERSION) {
      throw new Error('Bu veri dosyası uygulamanın daha yeni bir sürümüyle oluşturulmuş. Lütfen uygulamayı güncelleyin.')
    }
    if (version < 1) {
      this.tx(() => {
        this.db.exec(`
          CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
          CREATE TABLE IF NOT EXISTS employees (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code TEXT NOT NULL DEFAULT '',
            full_name TEXT NOT NULL,
            national_id TEXT NOT NULL DEFAULT '',
            department TEXT NOT NULL DEFAULT '',
            title TEXT NOT NULL DEFAULT '',
            phone TEXT NOT NULL DEFAULT '',
            hire_date TEXT,
            birth_date TEXT,
            termination_date TEXT,
            seniority_start TEXT,
            underground INTEGER NOT NULL DEFAULT 0,
            extra_days REAL NOT NULL DEFAULT 0,
            opening_date TEXT,
            opening_balance REAL NOT NULL DEFAULT 0,
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          );
          CREATE TABLE IF NOT EXISTS leave_types (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            code TEXT NOT NULL,
            category TEXT NOT NULL,
            count_mode TEXT NOT NULL,
            color TEXT NOT NULL,
            builtin INTEGER NOT NULL DEFAULT 0,
            active INTEGER NOT NULL DEFAULT 1,
            sort INTEGER NOT NULL DEFAULT 100
          );
          CREATE TABLE IF NOT EXISTS leaves (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
            type_id INTEGER NOT NULL REFERENCES leave_types(id),
            start_date TEXT NOT NULL,
            end_date TEXT NOT NULL,
            amount_mode TEXT NOT NULL DEFAULT 'auto',
            manual_days REAL,
            hours REAL,
            status TEXT NOT NULL DEFAULT 'approved',
            description TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          );
          CREATE INDEX IF NOT EXISTS idx_leaves_employee ON leaves(employee_id, start_date);
          CREATE TABLE IF NOT EXISTS holidays (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date TEXT NOT NULL,
            name TEXT NOT NULL,
            half_day INTEGER NOT NULL DEFAULT 0,
            kind TEXT NOT NULL DEFAULT 'custom'
          );
          CREATE INDEX IF NOT EXISTS idx_holidays_date ON holidays(date);
          CREATE TABLE IF NOT EXISTS holiday_years (year INTEGER PRIMARY KEY);
          CREATE TABLE IF NOT EXISTS timesheet (
            employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
            date TEXT NOT NULL,
            code TEXT NOT NULL DEFAULT '',
            overtime REAL NOT NULL DEFAULT 0,
            note TEXT NOT NULL DEFAULT '',
            PRIMARY KEY (employee_id, date)
          );
        `)
        const insert = this.db.prepare(
          'INSERT INTO leave_types (name, code, category, count_mode, color, builtin, active, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
        for (const t of DEFAULT_LEAVE_TYPES) {
          insert.run(t.name, t.code, t.category, t.countMode, t.color, t.builtin ? 1 : 0, t.active ? 1 : 0, t.sort)
        }
        this.db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`)
      })
    }
    const year = new Date().getFullYear()
    const years: number[] = []
    for (let y = 2020; y <= year + 1; y++) years.push(y)
    this.ensureHolidayYears(years)
  }

  /* ---------- okuma ---------- */

  getData(): AppData {
    const employees = (this.db.prepare('SELECT * FROM employees ORDER BY id').all() as Row[]).map(mapEmployee)
    const leaveTypes = (this.db.prepare('SELECT * FROM leave_types ORDER BY sort, id').all() as Row[]).map(mapLeaveType)
    const leaves = (this.db.prepare('SELECT * FROM leaves ORDER BY start_date, id').all() as Row[]).map(mapLeave)
    const holidays = (this.db.prepare('SELECT * FROM holidays ORDER BY date, id').all() as Row[]).map(mapHoliday)
    const holidayYears = (this.db.prepare('SELECT year FROM holiday_years ORDER BY year').all() as { year: number }[]).map((r) => r.year)
    return { employees, leaveTypes, leaves, holidays, holidayYears, settings: this.getSettings() }
  }

  getSettings(): Settings {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
    const out: Record<string, unknown> = { ...DEFAULT_SETTINGS }
    for (const r of rows) {
      if (!(r.key in DEFAULT_SETTINGS)) continue
      try {
        const value: unknown = JSON.parse(r.value)
        if (typeof value === typeof (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[r.key]) out[r.key] = value
      } catch {
        /* bozuk değer: varsayılan kalsın */
      }
    }
    return out as unknown as Settings
  }

  /* ---------- ayarlar ---------- */

  saveSettings(partial: Partial<Settings>): void {
    const upsert = this.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    this.tx(() => {
      for (const [key, value] of Object.entries(partial)) {
        if (!(key in DEFAULT_SETTINGS)) continue
        const def = (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[key]
        if (typeof value !== typeof def) continue
        if (typeof value === 'number' && !Number.isFinite(value)) continue
        upsert.run(key, JSON.stringify(typeof value === 'string' ? value.trim().slice(0, 200) : value))
      }
    })
  }

  /* ---------- personel ---------- */

  saveEmployee(e: EmployeeInput): number {
    const fullName = str(e.fullName, 200).replace(/\s+/g, ' ')
    if (!fullName) throw new Error('Ad soyad boş olamaz.')
    const values = [
      str(e.code, 40),
      fullName,
      str(e.nationalId, 20),
      str(e.department, 120),
      str(e.title, 120),
      str(e.phone, 40),
      dateOrNull(e.hireDate),
      dateOrNull(e.birthDate),
      dateOrNull(e.terminationDate),
      dateOrNull(e.seniorityStart),
      e.underground ? 1 : 0,
      num(e.extraDaysPerYear),
      dateOrNull(e.openingDate),
      num(e.openingBalance),
      str(e.notes, 4000)
    ]
    if (e.id) {
      this.db
        .prepare(
          `UPDATE employees SET code = ?, full_name = ?, national_id = ?, department = ?, title = ?, phone = ?, hire_date = ?, birth_date = ?,
           termination_date = ?, seniority_start = ?, underground = ?, extra_days = ?, opening_date = ?, opening_balance = ?, notes = ? WHERE id = ?`
        )
        .run(...values, e.id)
      return e.id
    }
    const r = this.db
      .prepare(
        `INSERT INTO employees (code, full_name, national_id, department, title, phone, hire_date, birth_date, termination_date, seniority_start,
         underground, extra_days, opening_date, opening_balance, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(...values)
    return Number(r.lastInsertRowid)
  }

  deleteEmployee(id: number): void {
    this.db.prepare('DELETE FROM employees WHERE id = ?').run(num(id))
  }

  /* ---------- izin kayıtları ---------- */

  saveLeave(l: LeaveInput): number {
    const start = dateOrNull(l.startDate)
    if (!start) throw new Error('Başlangıç tarihi geçersiz.')
    let end = dateOrNull(l.endDate) ?? start
    if (end < start) end = start
    const mode = oneOf(l.amountMode, AMOUNT_MODES, 'auto')
    if (mode === 'half' || mode === 'hours') end = start
    const employeeId = num(l.employeeId)
    const typeId = num(l.typeId)
    if (!this.db.prepare('SELECT 1 FROM employees WHERE id = ?').get(employeeId)) throw new Error('Personel bulunamadı.')
    if (!this.db.prepare('SELECT 1 FROM leave_types WHERE id = ?').get(typeId)) throw new Error('İzin türü bulunamadı.')
    const values = [
      employeeId,
      typeId,
      start,
      end,
      mode,
      mode === 'manual' ? Math.max(0, num(l.manualDays)) : null,
      mode === 'hours' ? Math.max(0, num(l.hours)) : null,
      oneOf(l.status, STATUSES, 'approved'),
      str(l.description, 1000)
    ]
    this.ensureHolidayYears([Number(start.slice(0, 4)), Number(end.slice(0, 4))])
    if (l.id) {
      this.db
        .prepare(
          `UPDATE leaves SET employee_id = ?, type_id = ?, start_date = ?, end_date = ?, amount_mode = ?, manual_days = ?, hours = ?, status = ?, description = ? WHERE id = ?`
        )
        .run(...values, l.id)
      return l.id
    }
    const r = this.db
      .prepare(
        `INSERT INTO leaves (employee_id, type_id, start_date, end_date, amount_mode, manual_days, hours, status, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(...values)
    return Number(r.lastInsertRowid)
  }

  deleteLeave(id: number): void {
    this.db.prepare('DELETE FROM leaves WHERE id = ?').run(num(id))
  }

  /* ---------- tatiller ---------- */

  saveHoliday(h: HolidayInput): number {
    const date = dateOrNull(h.date)
    if (!date) throw new Error('Tatil tarihi geçersiz.')
    const name = str(h.name, 200) || 'Tatil'
    const kind = oneOf(h.kind, HOLIDAY_KINDS, 'custom')
    if (h.id) {
      this.db.prepare('UPDATE holidays SET date = ?, name = ?, half_day = ?, kind = ? WHERE id = ?').run(date, name, h.halfDay ? 1 : 0, kind, h.id)
      return h.id
    }
    const r = this.db.prepare('INSERT INTO holidays (date, name, half_day, kind) VALUES (?, ?, ?, ?)').run(date, name, h.halfDay ? 1 : 0, kind)
    return Number(r.lastInsertRowid)
  }

  deleteHoliday(id: number): void {
    this.db.prepare('DELETE FROM holidays WHERE id = ?').run(num(id))
  }

  ensureHolidayYears(years: number[]): void {
    const has = this.db.prepare('SELECT 1 FROM holiday_years WHERE year = ?')
    const mark = this.db.prepare('INSERT OR IGNORE INTO holiday_years (year) VALUES (?)')
    const exists = this.db.prepare('SELECT 1 FROM holidays WHERE date = ? AND name = ?')
    const insert = this.db.prepare('INSERT INTO holidays (date, name, half_day, kind) VALUES (?, ?, ?, ?)')
    const todo = [...new Set(years.map((y) => Math.trunc(num(y))))].filter((y) => y >= 1990 && y <= 2100 && !has.get(y))
    if (!todo.length) return
    this.tx(() => {
      for (const year of todo) {
        for (const h of defaultHolidays(year)) {
          if (!exists.get(h.date, h.name)) insert.run(h.date, h.name, h.halfDay ? 1 : 0, h.kind)
        }
        mark.run(year)
      }
    })
  }

  resetHolidayYear(year: number): void {
    const y = Math.trunc(num(year))
    if (y < 1990 || y > 2100) return
    this.tx(() => {
      this.db.prepare('DELETE FROM holidays WHERE date BETWEEN ? AND ?').run(makeISO(y, 1, 1), makeISO(y, 12, 31))
      this.db.prepare('DELETE FROM holiday_years WHERE year = ?').run(y)
    })
    this.ensureHolidayYears([y])
  }

  /* ---------- izin türleri ---------- */

  saveLeaveType(t: LeaveTypeInput): number {
    const name = str(t.name, 80)
    const code = str(t.code, 4)
    if (!name || !code) throw new Error('Tür adı ve puantaj kodu boş olamaz.')
    const color = /^#[0-9a-fA-F]{6}$/.test(String(t.color)) ? String(t.color) : '#475569'
    const values = [name, code, oneOf(t.category, CATEGORIES, 'paid'), oneOf(t.countMode, COUNT_MODES, 'workdays'), color, t.active ? 1 : 0, Math.trunc(num(t.sort, 100))]
    if (t.id) {
      this.db.prepare('UPDATE leave_types SET name = ?, code = ?, category = ?, count_mode = ?, color = ?, active = ?, sort = ? WHERE id = ?').run(...values, t.id)
      return t.id
    }
    const r = this.db.prepare('INSERT INTO leave_types (name, code, category, count_mode, color, active, sort) VALUES (?, ?, ?, ?, ?, ?, ?)').run(...values)
    return Number(r.lastInsertRowid)
  }

  deleteLeaveType(id: number): { ok: boolean; message?: string } {
    const row = this.db.prepare('SELECT builtin FROM leave_types WHERE id = ?').get(num(id)) as { builtin: number } | undefined
    if (!row) return { ok: true }
    if (row.builtin) return { ok: false, message: 'Temel izin türleri silinemez; kullanmıyorsanız pasif yapabilirsiniz.' }
    const used = (this.db.prepare('SELECT COUNT(*) AS n FROM leaves WHERE type_id = ?').get(num(id)) as { n: number }).n
    if (used > 0) return { ok: false, message: `Bu türde ${used} kayıt var. Önce kayıtların türünü değiştirin ya da türü pasif yapın.` }
    this.db.prepare('DELETE FROM leave_types WHERE id = ?').run(num(id))
    return { ok: true }
  }

  /* ---------- puantaj ---------- */

  getTimesheet(year: number, month: number): TimesheetOverride[] {
    const y = Math.trunc(num(year))
    const m = Math.min(12, Math.max(1, Math.trunc(num(month, 1))))
    const rows = this.db
      .prepare('SELECT employee_id, date, code, overtime, note FROM timesheet WHERE date BETWEEN ? AND ?')
      .all(makeISO(y, m, 1), makeISO(y, m, daysInMonth(y, m))) as Row[]
    return rows.map((r) => ({
      employeeId: Number(r.employee_id),
      date: String(r.date),
      code: String(r.code ?? ''),
      overtime: Number(r.overtime ?? 0),
      note: String(r.note ?? '')
    }))
  }

  saveTimesheetCell(o: TimesheetOverride): void {
    const date = dateOrNull(o.date)
    if (!date) throw new Error('Tarih geçersiz.')
    const code = str(o.code, 4)
    const overtime = Math.max(0, num(o.overtime))
    const note = str(o.note, 300)
    if (!code && !overtime && !note) {
      this.db.prepare('DELETE FROM timesheet WHERE employee_id = ? AND date = ?').run(num(o.employeeId), date)
      return
    }
    this.db
      .prepare(
        `INSERT INTO timesheet (employee_id, date, code, overtime, note) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(employee_id, date) DO UPDATE SET code = excluded.code, overtime = excluded.overtime, note = excluded.note`
      )
      .run(num(o.employeeId), date, code, overtime, note)
  }

  /* ---------- Excel içe aktarma ---------- */

  commitImport(c: ImportCommit): ImportResult {
    const result: ImportResult = { employeesAdded: 0, employeesMatched: 0, leavesAdded: 0, leavesSkipped: 0, holidaysAdded: 0 }
    this.tx(() => {
      const byName = new Map<string, number>()
      for (const r of this.db.prepare('SELECT id, full_name FROM employees').all() as { id: number; full_name: string }[]) {
        byName.set(normalizeName(r.full_name), r.id)
      }
      for (const e of c.employees) {
        const key = normalizeName(str(e.fullName, 200))
        if (!key) continue
        if (byName.has(key)) {
          result.employeesMatched++
          continue
        }
        byName.set(key, this.saveEmployee(e))
        result.employeesAdded++
      }
      const dup = this.db.prepare('SELECT 1 FROM leaves WHERE employee_id = ? AND type_id = ? AND start_date = ? AND end_date = ? AND amount_mode = ?')
      const years = new Set<number>()
      for (const l of c.leaves) {
        const employeeId = byName.get(normalizeName(str(l.employeeName, 200)))
        const start = dateOrNull(l.startDate)
        if (!employeeId || !start) {
          result.leavesSkipped++
          continue
        }
        const end = dateOrNull(l.endDate) ?? start
        if (dup.get(employeeId, num(l.typeId), start, end, l.amountMode)) {
          result.leavesSkipped++
          continue
        }
        years.add(Number(start.slice(0, 4)))
        this.saveLeave({ ...l, employeeId, startDate: start, endDate: end })
        result.leavesAdded++
      }
      const hasHoliday = this.db.prepare('SELECT 1 FROM holidays WHERE date = ?')
      for (const h of c.holidays) {
        const date = dateOrNull(h.date)
        if (!date || hasHoliday.get(date)) continue
        this.saveHoliday({ ...h, date })
        result.holidaysAdded++
      }
    })
    return result
  }

  /* ---------- yedek ---------- */

  backupTo(target: string): void {
    if (existsSync(target)) rmSync(target)
    this.db.prepare('VACUUM INTO ?').run(target)
  }
}

function mapEmployee(r: Row): Employee {
  return {
    id: Number(r.id),
    code: String(r.code ?? ''),
    fullName: String(r.full_name ?? ''),
    nationalId: String(r.national_id ?? ''),
    department: String(r.department ?? ''),
    title: String(r.title ?? ''),
    phone: String(r.phone ?? ''),
    hireDate: dateOrNull(r.hire_date),
    birthDate: dateOrNull(r.birth_date),
    terminationDate: dateOrNull(r.termination_date),
    seniorityStart: dateOrNull(r.seniority_start),
    underground: !!r.underground,
    extraDaysPerYear: Number(r.extra_days ?? 0),
    openingDate: dateOrNull(r.opening_date),
    openingBalance: Number(r.opening_balance ?? 0),
    notes: String(r.notes ?? '')
  }
}

function mapLeaveType(r: Row): LeaveType {
  return {
    id: Number(r.id),
    name: String(r.name),
    code: String(r.code),
    category: oneOf(r.category, CATEGORIES, 'paid'),
    countMode: oneOf(r.count_mode, COUNT_MODES, 'workdays'),
    color: String(r.color),
    builtin: !!r.builtin,
    active: !!r.active,
    sort: Number(r.sort ?? 100)
  }
}

function mapLeave(r: Row): LeaveRecord {
  return {
    id: Number(r.id),
    employeeId: Number(r.employee_id),
    typeId: Number(r.type_id),
    startDate: String(r.start_date),
    endDate: String(r.end_date),
    amountMode: oneOf(r.amount_mode, AMOUNT_MODES, 'auto'),
    manualDays: r.manual_days == null ? null : Number(r.manual_days),
    hours: r.hours == null ? null : Number(r.hours),
    status: oneOf(r.status, STATUSES, 'approved'),
    description: String(r.description ?? ''),
    createdAt: String(r.created_at ?? '')
  }
}

function mapHoliday(r: Row): Holiday {
  return {
    id: Number(r.id),
    date: String(r.date),
    name: String(r.name),
    halfDay: !!r.half_day,
    kind: oneOf(r.kind, HOLIDAY_KINDS, 'custom')
  }
}

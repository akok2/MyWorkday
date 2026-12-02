import { defaultHolidays } from '../src/shared/holidays'
import { DEFAULT_LEAVE_TYPES, DEFAULT_SETTINGS, type AppData, type Employee, type Holiday, type LeaveRecord, type LeaveType, type Settings } from '../src/shared/types'

export const TYPES: LeaveType[] = DEFAULT_LEAVE_TYPES.map((t, i) => ({ ...t, id: i + 1 }))
export const typeId = (name: string): number => TYPES.find((t) => t.name === name)!.id

export function holidaysFor(...years: number[]): Holiday[] {
  let id = 1
  return years.flatMap((y) => defaultHolidays(y).map((h) => ({ ...h, id: id++ })))
}

let empSeq = 1
export function emp(partial: Partial<Employee>): Employee {
  return {
    id: empSeq++,
    code: '',
    fullName: 'Deneme Personel',
    nationalId: '',
    department: '',
    title: '',
    phone: '',
    hireDate: null,
    birthDate: null,
    terminationDate: null,
    seniorityStart: null,
    underground: false,
    extraDaysPerYear: 0,
    openingDate: null,
    openingBalance: 0,
    notes: '',
    ...partial
  }
}

let leaveSeq = 1
export function leave(employeeId: number, type: string, startDate: string, endDate: string, partial: Partial<LeaveRecord> = {}): LeaveRecord {
  return {
    id: leaveSeq++,
    employeeId,
    typeId: typeId(type),
    startDate,
    endDate,
    amountMode: 'auto',
    manualDays: null,
    hours: null,
    status: 'approved',
    description: '',
    createdAt: '',
    ...partial
  }
}

export function appData(employees: Employee[], leaves: LeaveRecord[], settings: Partial<Settings> = {}, years = [2024, 2025, 2026, 2027]): AppData {
  return {
    employees,
    leaves,
    leaveTypes: TYPES,
    holidays: holidaysFor(...years),
    holidayYears: years,
    settings: { ...DEFAULT_SETTINGS, ...settings }
  }
}

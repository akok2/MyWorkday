import { addDays, addYears, fullYearsBetween, type ISODate } from './dates'
import type { Employee, Settings } from './types'

export interface Entitlement {
  /** Tamamlanan hizmet yılı (1 = ilk yıl dönümü) */
  index: number
  /** Hak ediş tarihi */
  date: ISODate
  /** Toplam hak edilen gün */
  days: number
  /** Kıdeme göre süre (14 / 20 / 26) */
  tierDays: number
  /** Hak ediş tarihindeki yaş */
  age: number | null
  /** Yaş nedeniyle asgari süre (20 gün) uygulandı */
  ageRuleApplied: boolean
  undergroundDays: number
  extraDays: number
  /** Ücretsiz izin nedeniyle yıl dönümünün ötelendiği gün sayısı */
  shiftDays: number
  /** Devir tarihinden önce olduğundan bakiyeye dahil edilmez */
  beforeOpening: boolean
}

export interface DatedValue {
  date: ISODate
  value: number
}

type EntEmployee = Pick<
  Employee,
  'hireDate' | 'birthDate' | 'terminationDate' | 'seniorityStart' | 'underground' | 'extraDaysPerYear' | 'openingDate'
>

export function seniorityBase(emp: Pick<Employee, 'hireDate' | 'seniorityStart'>): ISODate | null {
  return emp.seniorityStart || emp.hireDate || null
}

/** Kıdeme göre asgari yıllık izin süresi (İş K. md. 53). */
export function tierDaysFor(completedYears: number, s: Settings): number {
  if (completedYears < 1) return 0
  if (completedYears <= 5) return s.tier1Days
  if (completedYears < 15) return s.tier2Days
  return s.tier3Days
}

function buildEntitlement(emp: EntEmployee, base: ISODate, k: number, unpaid: DatedValue[], s: Settings): Entitlement {
  // Ücretsiz izinde geçen süre kadar hizmet yılı ileri kayar (İş K. md. 54).
  let shift = 0
  let date = addYears(base, k)
  if (s.unpaidShiftsAnniversary && unpaid.length) {
    for (let i = 0; i < 100; i++) {
      date = addDays(addYears(base, k), shift)
      let total = 0
      for (const u of unpaid) if (u.date >= base && u.date < date) total += u.value
      const next = Math.floor(total + 1e-9)
      if (next === shift) break
      shift = next
    }
  }
  const tierDays = tierDaysFor(k, s)
  const age = emp.birthDate ? fullYearsBetween(emp.birthDate, date) : null
  let days = tierDays
  let ageRuleApplied = false
  if (age != null && (age <= s.youngAgeMax || age >= s.seniorAgeMin) && days < s.ageMinDays) {
    days = s.ageMinDays
    ageRuleApplied = true
  }
  const undergroundDays = emp.underground ? s.undergroundExtraDays : 0
  const extraDays = emp.extraDaysPerYear || 0
  days += undergroundDays + extraDays
  return {
    index: k,
    date,
    days,
    tierDays,
    age,
    ageRuleApplied,
    undergroundDays,
    extraDays,
    shiftDays: shift,
    beforeOpening: !!emp.openingDate && date < emp.openingDate
  }
}

/**
 * İşe giriş (ya da kıdem başlangıç) tarihinden `until` tarihine kadar doğan tüm yıllık izin hak edişleri.
 * Her hizmet yılı dolduğunda, o tarihteki kıdem ve yaşa göre yeni izin hakkı doğar.
 */
export function computeEntitlements(emp: EntEmployee, unpaid: DatedValue[], s: Settings, until: ISODate): Entitlement[] {
  const base = seniorityBase(emp)
  if (!base) return []
  const limit = emp.terminationDate && emp.terminationDate < until ? emp.terminationDate : until
  const out: Entitlement[] = []
  for (let k = 1; k <= 80; k++) {
    const e = buildEntitlement(emp, base, k, unpaid, s)
    if (e.date > limit) break
    out.push(e)
  }
  return out
}

/** `after` tarihinden sonraki ilk hak ediş (işten ayrılmış personel için null). */
export function nextEntitlement(emp: EntEmployee, unpaid: DatedValue[], s: Settings, after: ISODate): Entitlement | null {
  const base = seniorityBase(emp)
  if (!base) return null
  for (let k = 1; k <= 80; k++) {
    const e = buildEntitlement(emp, base, k, unpaid, s)
    if (e.date > after) {
      if (emp.terminationDate && e.date > emp.terminationDate) return null
      return e
    }
  }
  return null
}

/** Hak edişin nasıl oluştuğunu anlatan kısa açıklama. */
export function describeEntitlement(e: Entitlement, s: Settings): string {
  const parts: string[] = [`${e.index}. hizmet yılı`]
  if (e.ageRuleApplied) {
    parts.push(e.age != null && e.age <= s.youngAgeMax ? `${e.age} yaş (${s.youngAgeMax} ve altı) → en az ${s.ageMinDays} gün` : `${e.age} yaş (${s.seniorAgeMin} ve üstü) → en az ${s.ageMinDays} gün`)
  } else {
    parts.push(`kıdeme göre ${e.tierDays} gün`)
  }
  if (e.undergroundDays) parts.push(`yer altı +${e.undergroundDays}`)
  if (e.extraDays) parts.push(`sözleşme +${e.extraDays}`)
  if (e.shiftDays) parts.push(`ücretsiz izin nedeniyle ${e.shiftDays} gün ötelendi`)
  return parts.join(' · ')
}

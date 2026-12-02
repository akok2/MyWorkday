import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { dayOf, fmtDays, formatLongTR, formatTR, MONTHS_TR, WEEKDAYS_SHORT_TR, weekday, yearOf, monthOf } from '../../../shared/dates'
import { leaveBreakdown, rangesOverlap, recordDays, returnDate, sumAllocations } from '../../../shared/leave'
import { compareEmployees } from '../../../shared/timesheet'
import { STATUS_LABEL, type AmountMode, type LeaveStatus } from '../../../shared/types'
import { useApp, type LeaveFormRequest } from '../store'
import { Alert, Field, Modal, NumberInput, Segmented } from '../ui'

type Mode = 'range' | 'half' | 'hours'

export function LeaveForm({ request, onClose }: { request: LeaveFormRequest; onClose: () => void }): ReactNode {
  const { data, engine, run, today, confirm, reload } = useApp()
  const editing = request.leave
  const types = data.leaveTypes.filter((t) => t.active || t.id === editing?.typeId)
  const employees = useMemo(
    () => data.employees.filter((e) => !e.terminationDate || e.terminationDate >= today || e.id === editing?.employeeId || e.id === request.employeeId).sort(compareEmployees),
    [data.employees, today, editing, request.employeeId]
  )

  const [employeeId, setEmployeeId] = useState<number>(editing?.employeeId ?? request.employeeId ?? 0)
  const [typeId, setTypeId] = useState<number>(editing?.typeId ?? types[0]?.id ?? 0)
  const [mode, setMode] = useState<Mode>(editing?.amountMode === 'half' ? 'half' : editing?.amountMode === 'hours' ? 'hours' : 'range')
  const [startDate, setStartDate] = useState(editing?.startDate ?? request.date ?? today)
  const [endDate, setEndDate] = useState(editing?.endDate ?? request.date ?? today)
  const [hours, setHours] = useState<number | null>(editing?.hours ?? 2)
  const [manual, setManual] = useState(editing?.amountMode === 'manual')
  const [manualDays, setManualDays] = useState<number | null>(editing?.manualDays ?? null)
  const [status, setStatus] = useState<LeaveStatus>(editing?.status ?? 'approved')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [busy, setBusy] = useState(false)

  const type = engine.typesById.get(typeId)
  const employee = engine.employeesById.get(employeeId)
  const end = mode === 'range' ? (endDate < startDate ? startDate : endDate) : startDate
  const validDates = /^\d{4}-\d{2}-\d{2}$/.test(startDate) && /^\d{4}-\d{2}-\d{2}$/.test(end)

  // Seçilen yılların varsayılan tatilleri yüklü değilse yükle.
  useEffect(() => {
    if (!validDates) return
    const years = [yearOf(startDate), yearOf(end)].filter((y) => !data.holidayYears.includes(y))
    if (years.length) void window.api.ensureHolidayYears(years).then(reload)
  }, [startDate, end, validDates, data.holidayYears, reload])

  const amountMode: AmountMode = mode === 'half' ? 'half' : mode === 'hours' ? 'hours' : manual ? 'manual' : 'auto'
  const breakdown = useMemo(
    () => (type && validDates && mode === 'range' ? leaveBreakdown(startDate, end, type.countMode, engine.ctx) : []),
    [type, validDates, mode, startDate, end, engine.ctx]
  )
  const autoDays = sumAllocations(breakdown)
  const days = type && validDates ? recordDays({ startDate, endDate: end, amountMode, manualDays, hours }, type, engine.ctx) : 0
  const back = validDates ? returnDate(end, engine.ctx) : null

  const balance = employee ? engine.balance(employee.id) : null
  const previous = editing ? engine.computed.get(editing.id) : undefined
  const previousDeducted = previous && previous.record.status === 'approved' && previous.type.category === 'annual' && previous.record.employeeId === employeeId ? previous.days : 0
  const baseRemaining = balance ? balance.remaining + previousDeducted : 0
  const deducts = type?.category === 'annual' && status === 'approved'
  const after = baseRemaining - (deducts ? days : 0)

  const overlaps = employee
    ? engine
        .leavesOf(employee.id)
        .filter((c) => c.record.id !== editing?.id && c.record.status !== 'cancelled' && c.record.amountMode !== 'hours' && validDates && rangesOverlap(startDate, end, c.record.startDate, c.record.endDate))
    : []

  const warnings: ReactNode[] = []
  if (employee && !employee.hireDate) warnings.push('Bu personelin işe giriş tarihi girilmemiş; izin hakkı hesaplanamıyor.')
  if (employee?.hireDate && validDates && startDate < employee.hireDate) warnings.push(`İzin başlangıcı işe giriş tarihinden (${formatTR(employee.hireDate)}) önce.`)
  if (employee?.terminationDate && validDates && end > employee.terminationDate) warnings.push(`İzin, işten çıkış tarihinden (${formatTR(employee.terminationDate)}) sonraya uzanıyor.`)
  if (overlaps.length) {
    warnings.push(
      `Bu tarihlerle çakışan kayıt var: ${overlaps
        .slice(0, 3)
        .map((c) => `${c.type.name} ${formatTR(c.record.startDate)}–${formatTR(c.record.endDate)}`)
        .join(', ')}`
    )
  }
  if (validDates && type?.countMode === 'workdays' && mode === 'range') {
    for (const y of new Set([yearOf(startDate), yearOf(end)])) {
      if (!data.holidays.some((h) => h.kind === 'religious' && yearOf(h.date) === y)) {
        warnings.push(`${y} yılı için dini bayram tarihleri tanımlı değil; Resmi Tatiller ekranından ekleyin, aksi halde bayram günleri izinden düşülmez.`)
      }
    }
  }
  if (deducts && employee && balance && after < 0) {
    warnings.push(
      balance.entitlements.length === 0 && balance.next
        ? `Personelin yıllık izin hakkı henüz doğmadı (ilk hak ediş ${formatTR(balance.next.date)}). Kayıt avans izin olarak bakiyeyi eksiye düşürür.`
        : `Bu kayıtla bakiye eksiye düşüyor (${fmtDays(after)} gün).`
    )
  }

  const errors: string[] = []
  if (!employee) errors.push('Personel seçin.')
  if (!type) errors.push('İzin türü seçin.')
  if (!validDates) errors.push('Tarihleri girin.')
  if (mode === 'range' && validDates && endDate < startDate) errors.push('Bitiş tarihi başlangıçtan önce olamaz.')
  if (mode === 'hours' && (!hours || hours <= 0)) errors.push('Saat girin.')
  if (mode === 'range' && manual && (manualDays == null || manualDays < 0)) errors.push('Gün sayısını girin.')

  const save = async (): Promise<void> => {
    setBusy(true)
    const ok = await run(
      () =>
        window.api.saveLeave({
          id: editing?.id,
          employeeId,
          typeId,
          startDate,
          endDate: end,
          amountMode,
          manualDays: amountMode === 'manual' ? manualDays : null,
          hours: amountMode === 'hours' ? hours : null,
          status,
          description
        }),
      editing ? 'Kayıt güncellendi.' : 'Kayıt eklendi.'
    )
    setBusy(false)
    if (ok) onClose()
  }

  const excluded = breakdown.filter((d) => d.kind === 'holiday' || d.kind === 'halfHoliday')
  const restCount = breakdown.filter((d) => d.value === 0 && (d.kind === 'weeklyRest' || d.kind === 'saturdayOff')).length

  return (
    <Modal
      title={editing ? 'İzin kaydını düzenle' : 'İzin / rapor kaydı ekle'}
      onClose={onClose}
      width={760}
      footer={
        <>
          {editing && (
            <button
              className="btn danger left"
              onClick={() =>
                confirm({
                  title: 'Kaydı sil',
                  message: 'Bu izin kaydı silinecek. Emin misiniz?',
                  confirmLabel: 'Sil',
                  danger: true,
                  onConfirm: async () => {
                    if (await run(() => window.api.deleteLeave(editing.id), 'Kayıt silindi.')) onClose()
                  }
                })
              }
            >
              Sil
            </button>
          )}
          {errors.length > 0 && <span className={`left small ${/(girin|seçin)\.$/.test(errors[0]) ? 'muted' : 'neg'}`}>{errors[0]}</span>}
          <button className="btn" onClick={onClose}>
            Vazgeç
          </button>
          <button className="btn primary" disabled={busy || errors.length > 0} onClick={() => void save()}>
            Kaydet
          </button>
        </>
      }
    >
      <div className="grid c2">
        <Field label="Personel">
          <select className="input" value={employeeId || ''} onChange={(e) => setEmployeeId(Number(e.target.value))} data-autofocus={!employeeId || undefined}>
            <option value="">Seçin…</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Kayıt türü">
          <select className="input" value={typeId} onChange={(e) => setTypeId(Number(e.target.value))}>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div style={{ margin: '16px 0 12px' }}>
        <Segmented<Mode>
          value={mode}
          onChange={setMode}
          options={[
            { value: 'range', label: 'Tarih aralığı' },
            { value: 'half', label: 'Yarım gün' },
            { value: 'hours', label: 'Saatlik' }
          ]}
        />
      </div>

      <div className="grid c4">
        <Field label={mode === 'range' ? 'İlk izin günü' : 'Tarih'}>
          <input
            type="date"
            className="input"
            value={startDate}
            max="2100-12-31"
            onChange={(e) => {
              const v = e.target.value
              setStartDate(v)
              if (v && endDate < v) setEndDate(v)
            }}
          />
        </Field>
        {mode === 'range' && (
          <Field label="Son izin günü (dahil)">
            <input type="date" className="input" value={endDate} min={startDate} max="2100-12-31" onChange={(e) => setEndDate(e.target.value)} />
          </Field>
        )}
        {mode === 'hours' && (
          <Field label="Süre (saat)">
            <NumberInput value={hours} step={0.5} min={0} onChange={setHours} />
          </Field>
        )}
        <Field label="Onay durumu">
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value as LeaveStatus)}>
            {(Object.keys(STATUS_LABEL) as LeaveStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Açıklama" className={mode === 'half' ? 'span2' : ''}>
          <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="İsteğe bağlı" />
        </Field>
      </div>

      {type && validDates && (
        <div className="calc" style={{ marginTop: 16 }}>
          <div className="calc-top">
            <div className="calc-days" data-testid="calc-days">
              {fmtDays(days)}
              <small>{type.category === 'annual' ? 'gün izinden düşülür' : type.countMode === 'calendar' && mode === 'range' ? 'takvim günü' : 'gün'}</small>
            </div>
            {back && mode === 'range' && (
              <div className="muted">
                İşe başlama: <b style={{ color: 'var(--text)' }}>{formatLongTR(back)}</b>
              </div>
            )}
            {mode === 'hours' && <div className="muted small">Günlük {fmtDays(data.settings.dailyWorkHours)} saat üzerinden güne çevrildi.</div>}
          </div>

          {mode === 'range' && breakdown.length > 0 && breakdown.length <= 62 && (
            <div className="day-chips">
              {breakdown.map((d) => {
                const cls = d.kind === 'holiday' ? 'hol' : d.kind === 'halfHoliday' && type.countMode === 'workdays' ? 'half' : d.value === 0 ? 'off' : ''
                const tip =
                  d.kind === 'holiday'
                    ? `${d.holidayName} — sayılmaz`
                    : d.kind === 'halfHoliday'
                      ? `${d.holidayName} (yarım gün tatil) — ${fmtDays(d.value)} gün`
                      : d.value === 0
                        ? d.kind === 'weeklyRest'
                          ? 'Hafta tatili — sayılmaz'
                          : 'Cumartesi — sayılmaz'
                        : 'İzin günü'
                return (
                  <div key={d.date} className={`chip ${cls}`} title={`${formatLongTR(d.date)}: ${tip}`}>
                    {WEEKDAYS_SHORT_TR[weekday(d.date)]}
                    <b>
                      {dayOf(d.date)} {MONTHS_TR[monthOf(d.date) - 1].slice(0, 3)}
                    </b>
                  </div>
                )
              })}
            </div>
          )}

          {mode === 'range' && type.countMode === 'workdays' && (excluded.length > 0 || restCount > 0) && (
            <ul className="calc-notes">
              {excluded.map((d) => (
                <li key={d.date}>
                  {formatLongTR(d.date)} — {d.holidayName}
                  {d.kind === 'halfHoliday' ? ` (yarım gün tatil, ${fmtDays(d.value)} gün sayıldı)` : ' (resmi tatil, sayılmadı)'}
                </li>
              ))}
              {restCount > 0 && <li>{restCount} gün hafta tatili / çalışılmayan gün olduğu için sayılmadı.</li>}
            </ul>
          )}
          {mode === 'range' && type.countMode === 'calendar' && <div className="calc-notes">Bu kayıt türünde hafta sonu ve tatiller dahil tüm takvim günleri sayılır.</div>}

          {mode === 'range' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12 }}>
              <label className="check small">
                <input
                  type="checkbox"
                  checked={manual}
                  onChange={(e) => {
                    setManual(e.target.checked)
                    if (e.target.checked && manualDays == null) setManualDays(autoDays)
                  }}
                />
                Gün sayısını elle gir
              </label>
              {manual && (
                <>
                  <NumberInput value={manualDays} step={0.5} min={0} onChange={setManualDays} className="" aria-label="Elle girilen gün" />
                  <span className="small muted" style={{ whiteSpace: 'nowrap' }}>
                    Otomatik hesap: {fmtDays(autoDays)} gün
                  </span>
                </>
              )}
            </div>
          )}

          {employee && balance && type.category === 'annual' && (
            <div className="balance-line">
              <span>
                Mevcut bakiye: <b className={baseRemaining < 0 ? 'neg' : ''}>{fmtDays(baseRemaining)} gün</b>
              </span>
              <span>
                Bu kayıttan sonra: <b className={after < 0 ? 'neg' : 'pos'}>{fmtDays(after)} gün</b>
                {!deducts && <span className="muted"> ({STATUS_LABEL[status].toLocaleLowerCase('tr-TR')} kayıt bakiyeden düşmez)</span>}
              </span>
              {balance.next && (
                <span className="muted">
                  Sonraki hak ediş: {formatTR(balance.next.date)} (+{fmtDays(balance.next.days)} gün)
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {warnings.length > 0 && (
        <div className="stack" style={{ gap: 8, marginTop: 14 }}>
          {warnings.map((w, i) => (
            <Alert key={i}>
              <span>{w}</span>
            </Alert>
          ))}
        </div>
      )}
    </Modal>
  )
}

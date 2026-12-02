import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { daysInMonth, fmtDays, formatLongTR, makeISO, monthOf, MONTHS_TR, WEEKDAYS_SHORT_TR, weekday, yearOf } from '../../../shared/dates'
import { classifyDay } from '../../../shared/leave'
import { buildTimesheet, CATEGORY_NAMES, MANUAL_CODES, timesheetLegend, type TimesheetCell, type TimesheetRow, type TimesheetSummary } from '../../../shared/timesheet'
import type { Employee, TimesheetOverride } from '../../../shared/types'
import { sheetTimesheet } from '../reportData'
import { useApp } from '../store'
import { Empty, Field, Icon, Modal, NumberInput } from '../ui'

const LEAVE_CATS = new Set(['annual', 'paid', 'unpaid', 'sick'])

const SUMMARY_COLS: { label: string; title?: string; get: (s: TimesheetSummary) => number; always?: boolean; strong?: boolean }[] = [
  { label: 'Çalışılan', get: (s) => s.worked, always: true },
  { label: 'Hafta tatili', get: (s) => s.weeklyRest + s.saturdayOff, always: true },
  { label: 'Resmi tatil', get: (s) => s.holiday },
  { label: 'Yıllık izin', get: (s) => s.annual },
  { label: 'Ücretli izin', get: (s) => s.paid },
  { label: 'Rapor', get: (s) => s.sick },
  { label: 'Ücretsiz izin', get: (s) => s.unpaid },
  { label: 'Devamsız', get: (s) => s.absent },
  { label: 'Tatilde çalışma', title: 'Hafta tatili ya da resmi tatilde çalışılan gün', get: (s) => s.workedOnRest },
  { label: 'Fazla mesai (sa)', get: (s) => s.overtime },
  {
    label: 'Ücrete esas gün',
    title: 'Ay boyunca eksiği olmayan personel için 30; eksik gün ya da ay içinde giriş/çıkış varsa takvim günü üzerinden.',
    get: (s) => s.paidDays,
    always: true,
    strong: true
  }
]

function cellStyle(c: TimesheetCell): CSSProperties | undefined {
  if (!LEAVE_CATS.has(c.category) || !c.color) return undefined
  if (c.fraction < 1) return { background: `linear-gradient(135deg, ${c.color}55 50%, #fff 50%)` }
  return { background: c.color }
}

function cellText(c: TimesheetCell): string {
  if (c.category === 'none') return ''
  return c.fraction < 1 ? `½${c.code}` : c.code
}

export function Timesheet(): ReactNode {
  const { engine, data, today, toast, savedToast, print, openLeaveForm, reload } = useApp()
  const [year, setYear] = useState(yearOf(today))
  const [month, setMonth] = useState(monthOf(today))
  const [overrides, setOverrides] = useState<TimesheetOverride[]>([])
  const [editing, setEditing] = useState<{ employee: Employee; cell: TimesheetCell } | null>(null)

  const load = useCallback(async () => {
    try {
      setOverrides(await window.api.getTimesheet(year, month))
    } catch (err) {
      toast(String(err), { error: true })
    }
  }, [year, month, toast])

  useEffect(() => {
    void load()
    if (!data.holidayYears.includes(year)) void window.api.ensureHolidayYears([year]).then(reload)
  }, [load, year, data.holidayYears, reload])

  const rows = useMemo(() => buildTimesheet(engine, year, month, overrides), [engine, year, month, overrides])
  const n = daysInMonth(year, month)
  const days = useMemo(() => Array.from({ length: n }, (_, i) => makeISO(year, month, i + 1)), [year, month, n])
  const dayClass = (d: string): string => {
    const cls = classifyDay(d, engine.ctx, !data.settings.saturdayIsWorkday)
    return `${cls.kind === 'holiday' ? 'hol' : cls.kind === 'weeklyRest' || cls.kind === 'saturdayOff' ? 'rest' : ''} ${d === today ? 'today' : ''}`
  }

  const step = (delta: number): void => {
    const t = year * 12 + (month - 1) + delta
    setYear(Math.floor(t / 12))
    setMonth((t % 12) + 1)
  }

  const title = `${MONTHS_TR[month - 1]} ${year}`
  const usedTypes = data.leaveTypes.filter((t) => t.active)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Puantaj</h1>
          <div className="sub">İzin, rapor ve tatiller otomatik işlenir. Devamsızlık, fazla mesai ya da tatilde çalışma için hücreye tıklayın.</div>
        </div>
        <div className="actions">
          <div className="month-nav">
            <button className="icon-btn" onClick={() => step(-1)} title="Önceki ay" aria-label="Önceki ay">
              <Icon name="left" />
            </button>
            <span className="label" data-testid="ts-month">
              {title}
            </span>
            <button className="icon-btn" onClick={() => step(1)} title="Sonraki ay" aria-label="Sonraki ay">
              <Icon name="right" />
            </button>
          </div>
          <button
            className="btn"
            onClick={() => {
              setYear(yearOf(today))
              setMonth(monthOf(today))
            }}
          >
            Bu ay
          </button>
          <button className="btn" disabled={!rows.length} onClick={() => void window.api.exportWorkbook({ fileName: `Puantaj-${year}-${String(month).padStart(2, '0')}`, sheets: [sheetTimesheet(engine, rows, year, month)] }).then(savedToast)}>
            <Icon name="download" /> Excel
          </button>
          <button
            className="btn"
            disabled={!rows.length}
            onClick={() =>
              print({
                title: `${title} puantaj cetveli`,
                fileName: `Puantaj-${year}-${String(month).padStart(2, '0')}`,
                landscape: true,
                content: <TimesheetDoc rows={rows} days={days} title={title} company={data.settings.companyName} legend={timesheetLegend(data.leaveTypes)} />
              })
            }
          >
            <Icon name="print" /> Yazdır / PDF
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="card">
          <Empty title="Bu ayda çalışan personel yok">
            <p>Personel eklediğinizde puantaj cetveli burada oluşur.</p>
          </Empty>
        </div>
      ) : (
        <>
          <div className="card ts-wrap">
            <table className="ts">
              <thead>
                <tr>
                  <th className="emp">Personel</th>
                  {days.map((d) => (
                    <th key={d} className={dayClass(d)} title={`${formatLongTR(d)}${engine.ctx.holidays.get(d) ? ` — ${engine.ctx.holidays.get(d)!.name}` : ''}`}>
                      <b>{Number(d.slice(8))}</b>
                      {WEEKDAYS_SHORT_TR[weekday(d)]}
                    </th>
                  ))}
                  <th className="sum sum-first" title="Fiilen çalışılan gün">
                    Çalışı-lan
                  </th>
                  <th className="sum strong" title="Ücrete esas gün: ay boyunca eksiği olmayan personel için 30; eksik gün ya da ay içinde giriş/çıkış varsa takvim günü üzerinden.">
                    Esas gün
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.employee.id}>
                    <td className="emp" title={r.employee.fullName}>
                      {r.employee.fullName}
                    </td>
                    {r.cells.map((c) => (
                      <td
                        key={c.date}
                        className={`cell c-${c.category} ${LEAVE_CATS.has(c.category) ? (c.fraction < 1 ? 'half-leave' : 'leave') : ''}`}
                        style={cellStyle(c)}
                        title={`${formatLongTR(c.date)}\n${c.label}${c.overtime ? `\nFazla mesai: ${fmtDays(c.overtime)} saat` : ''}${c.note ? `\nNot: ${c.note}` : ''}`}
                        onClick={() => c.category !== 'none' && setEditing({ employee: r.employee, cell: c })}
                      >
                        {cellText(c)}
                        {c.manual && <span className="mark" />}
                        {c.overtime > 0 && <span className="mark ot" />}
                        {(c.halfHoliday || c.hourlyLeave) && <span className="mark half" />}
                      </td>
                    ))}
                    <td className="sum sum-first">{fmtDays(r.summary.worked)}</td>
                    <td className="sum strong">{r.summary.paidDays}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="legend">
            <span>
              <i>Ç</i> Çalıştı
            </span>
            <span>
              <i style={{ background: '#eef1f5' }}>HT</i> Hafta tatili
            </span>
            <span>
              <i style={{ background: 'var(--amber-soft)' }}>RT</i> Resmi tatil
            </span>
            {!data.settings.saturdayIsWorkday && (
              <span>
                <i style={{ background: '#eef1f5' }}>CT</i> Çalışılmayan gün
              </span>
            )}
            {usedTypes.map((t) => (
              <span key={t.id}>
                <i style={{ background: t.color, color: '#fff', borderColor: t.color }}>{t.code}</i> {t.name}
              </span>
            ))}
            {!usedTypes.some((t) => t.code === 'D') && (
              <span>
                <i style={{ background: '#1f2937', color: '#fff' }}>D</i> Devamsız
              </span>
            )}
            <span>
              <span className="dot" style={{ background: 'var(--accent)' }} /> elle girildi
            </span>
            <span>
              <span className="dot" style={{ background: '#f59e0b' }} /> fazla mesai
            </span>
            <span>
              <span className="dot" style={{ background: '#d97706' }} /> yarım gün tatil / saatlik izin
            </span>
          </div>

          <div className="card table-wrap" style={{ marginTop: 18 }}>
            <div className="card-head">
              <h2>{title} özeti</h2>
              <span className="small muted">gün · fazla mesai saat</span>
            </div>
            <table className="tbl compact" data-testid="ts-summary">
              <thead>
                <tr>
                  <th>Personel</th>
                  {SUMMARY_COLS.map((c) => (
                    <th key={c.label} className={`r ${c.strong ? 'strong' : ''}`} title={c.title}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.employee.id}>
                    <td className="name">{r.employee.fullName}</td>
                    {SUMMARY_COLS.map((c) => {
                      const v = c.get(r.summary)
                      return (
                        <td key={c.label} className={`r num ${c.strong ? 'strong' : ''}`}>
                          {v || c.always ? fmtDays(v) : <span className="faint">·</span>}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Toplam</td>
                  {SUMMARY_COLS.map((c) => (
                    <td key={c.label} className="r num">
                      {fmtDays(Math.round(rows.reduce((s, r) => s + c.get(r.summary), 0) * 100) / 100)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="small muted" style={{ marginTop: 10, lineHeight: 1.5, maxWidth: 900 }}>
            “Ücrete esas gün”, ay boyunca eksiği olmayan personel için 30 gündür; rapor, ücretsiz izin, devamsızlık ya da ay içinde işe giriş/çıkış varsa takvim günü
            üzerinden hesaplanır. Bordro ve SGK bildirimi öncesinde mali müşavirinizle kontrol edin.
          </p>
        </>
      )}

      {editing && (
        <CellDialog
          employee={editing.employee}
          cell={editing.cell}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            void load()
          }}
          onLeave={() => {
            const { employee, cell } = editing
            setEditing(null)
            const existing = cell.leaveId ? data.leaves.find((l) => l.id === cell.leaveId) : undefined
            openLeaveForm(existing ? { leave: existing } : { employeeId: employee.id, date: cell.date })
          }}
        />
      )}
    </>
  )
}

function CellDialog({
  employee,
  cell,
  onClose,
  onSaved,
  onLeave
}: {
  employee: Employee
  cell: TimesheetCell
  onClose: () => void
  onSaved: () => void
  onLeave: () => void
}): ReactNode {
  const { toast } = useApp()
  const [code, setCode] = useState(cell.manual ? cell.code : '')
  const [overtime, setOvertime] = useState<number | null>(cell.overtime || null)
  const [note, setNote] = useState(cell.note)

  const save = async (): Promise<void> => {
    try {
      await window.api.saveTimesheetCell({ employeeId: employee.id, date: cell.date, code, overtime: overtime ?? 0, note })
      onSaved()
    } catch (err) {
      toast(String(err), { error: true })
    }
  }

  return (
    <Modal
      title={`${employee.fullName} — ${formatLongTR(cell.date)}`}
      onClose={onClose}
      width={520}
      footer={
        <>
          <button className="btn left" onClick={onLeave}>
            <Icon name="calendar" /> {cell.leaveId ? 'İzin kaydını aç' : 'İzin / rapor kaydı ekle'}
          </button>
          <button className="btn" onClick={onClose}>
            Vazgeç
          </button>
          <button className="btn primary" onClick={() => void save()}>
            Kaydet
          </button>
        </>
      }
    >
      <div className="label" style={{ marginBottom: 8 }}>
        Günün durumu
      </div>
      <div className="code-grid">
        <button className={`code-btn ${code === '' ? 'on' : ''}`} onClick={() => setCode('')} data-autofocus>
          <b>↺</b> Otomatik
        </button>
        {MANUAL_CODES.map((m) => (
          <button key={m.code} className={`code-btn ${code === m.code ? 'on' : ''}`} onClick={() => setCode(m.code)}>
            <b>{m.code}</b> {m.label}
          </button>
        ))}
      </div>
      <p className="small muted" style={{ marginTop: 8, lineHeight: 1.5 }}>
        {code === ''
          ? cell.manual
            ? 'Elle girilen değer kaldırılır; gün yeniden izin kayıtları ve tatillere göre belirlenir.'
            : `Otomatik değer: ${cell.code} (${cell.label || CATEGORY_NAMES[cell.category]}).`
          : 'Yıllık izin ve raporlar puantaja izin kayıtlarından gelir; bu günü izinli göstermek için izin kaydı ekleyin.'}
      </p>
      <div className="grid c2" style={{ marginTop: 14 }}>
        <Field label="Fazla mesai (saat)">
          <NumberInput value={overtime} step={0.5} min={0} onChange={setOvertime} placeholder="0" />
        </Field>
        <Field label="Not">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}

function TimesheetDoc({ rows, days, title, company, legend }: { rows: TimesheetRow[]; days: string[]; title: string; company: string; legend: string }): ReactNode {
  return (
    <>
      <h1>{title.toLocaleUpperCase('tr-TR')} PUANTAJ CETVELİ</h1>
      <div className="doc-sub">{company}</div>
      <table className="ts-print">
        <thead>
          <tr>
            <th style={{ textAlign: 'left', paddingLeft: 4 }}>Personel</th>
            {days.map((d) => (
              <th key={d}>
                {Number(d.slice(8))}
                <br />
                {WEEKDAYS_SHORT_TR[weekday(d)].slice(0, 2)}
              </th>
            ))}
            <th>Çal.</th>
            <th>HT</th>
            <th>RT</th>
            <th>Yİ</th>
            <th>Ücr. izin</th>
            <th>Rap.</th>
            <th>Ücrtsz</th>
            <th>Dev.</th>
            <th>FM (sa)</th>
            <th>Esas gün</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.employee.id}>
              <td className="emp-p">{r.employee.fullName}</td>
              {r.cells.map((c) => (
                <td key={c.date} className={c.category === 'weeklyRest' || c.category === 'saturdayOff' || c.category === 'holiday' || c.category === 'none' ? 'shade' : ''}>
                  {cellText(c)}
                </td>
              ))}
              <td>{fmtDays(r.summary.worked)}</td>
              <td>{fmtDays(r.summary.weeklyRest + r.summary.saturdayOff)}</td>
              <td>{fmtDays(r.summary.holiday)}</td>
              <td>{fmtDays(r.summary.annual)}</td>
              <td>{fmtDays(r.summary.paid)}</td>
              <td>{fmtDays(r.summary.sick)}</td>
              <td>{fmtDays(r.summary.unpaid)}</td>
              <td>{fmtDays(r.summary.absent)}</td>
              <td>{fmtDays(r.summary.overtime)}</td>
              <td>
                <b>{r.summary.paidDays}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="doc-note">{legend}</div>
      <div className="signs">
        <div className="sign">
          <div className="line">Düzenleyen</div>
        </div>
        <div className="sign">
          <div className="line">İşveren / İşveren Vekili</div>
        </div>
      </div>
    </>
  )
}

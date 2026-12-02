import { useMemo, useState, type ReactNode } from 'react'
import { fmtDays, formatTR, makeISO, daysInMonth, MONTHS_TR, yearOf } from '../../../shared/dates'
import { rangesOverlap, returnDate } from '../../../shared/leave'
import { compareEmployees } from '../../../shared/timesheet'
import { STATUS_LABEL, type LeaveStatus } from '../../../shared/types'
import { LeaveRequestDoc } from '../documents'
import { amountText, sheetLeaves } from '../reportData'
import { useApp } from '../store'
import { Empty, Icon, TypeTag } from '../ui'

export function Leaves({ employeeId }: { employeeId?: number }): ReactNode {
  const { data, engine, today, openLeaveForm, navigate, print, run, confirm, savedToast } = useApp()
  const [year, setYear] = useState<number | 0>(yearOf(today))
  const [month, setMonth] = useState(0)
  const [emp, setEmp] = useState<number>(employeeId ?? 0)
  const [type, setType] = useState(0)
  const [status, setStatus] = useState<LeaveStatus | ''>('')
  const [q, setQ] = useState('')

  const years = useMemo(() => {
    const s = new Set<number>([yearOf(today)])
    for (const l of data.leaves) {
      s.add(yearOf(l.startDate))
      s.add(yearOf(l.endDate))
    }
    return [...s].sort((a, b) => b - a)
  }, [data.leaves, today])

  const list = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase('tr-TR')
    let from = '0000-01-01'
    let to = '9999-12-31'
    if (year) {
      from = makeISO(year, month || 1, 1)
      to = month ? makeISO(year, month, daysInMonth(year, month)) : makeISO(year, 12, 31)
    }
    return [...engine.computed.values()]
      .filter((c) => {
        const r = c.record
        if (!rangesOverlap(r.startDate, r.endDate, from, to)) return false
        if (!year && month && Number(r.startDate.slice(5, 7)) !== month) return false
        if (emp && r.employeeId !== emp) return false
        if (type && r.typeId !== type) return false
        if (status && r.status !== status) return false
        if (needle) {
          const name = engine.employeesById.get(r.employeeId)?.fullName ?? ''
          if (![name, r.description, c.type.name].some((v) => v.toLocaleLowerCase('tr-TR').includes(needle))) return false
        }
        return true
      })
      .sort((a, b) => b.record.startDate.localeCompare(a.record.startDate) || b.record.id - a.record.id)
  }, [engine, year, month, emp, type, status, q])

  const totalDays = list.filter((c) => c.record.status === 'approved').reduce((s, c) => s + c.days, 0)
  const filtered = !!(emp || type || status || q || month)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>İzin Kayıtları</h1>
          <div className="sub">Yıllık izin, rapor ve diğer izinler. Yalnızca “Onaylandı” durumundaki yıllık izinler bakiyeden düşer.</div>
        </div>
        <div className="actions">
          <button
            className="btn"
            disabled={!list.length}
            onClick={() =>
              void window.api
                .exportWorkbook({ fileName: `Izin-Kayitlari-${year || 'tum'}${month ? `-${String(month).padStart(2, '0')}` : ''}`, sheets: [sheetLeaves(engine, [...list].reverse())] })
                .then(savedToast)
            }
          >
            <Icon name="download" /> Excel
          </button>
          <button className="btn primary" onClick={() => openLeaveForm({ employeeId: emp || undefined })}>
            <Icon name="plus" /> İzin / rapor ekle
          </button>
        </div>
      </div>

      <div className="toolbar">
        <select className="input" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Yıl">
          <option value={0}>Tüm yıllar</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <select className="input" value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label="Ay">
          <option value={0}>Tüm aylar</option>
          {MONTHS_TR.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </select>
        <select className="input" value={emp} onChange={(e) => setEmp(Number(e.target.value))} aria-label="Personel" style={{ maxWidth: 220 }}>
          <option value={0}>Tüm personel</option>
          {[...data.employees].sort(compareEmployees).map((e) => (
            <option key={e.id} value={e.id}>
              {e.fullName}
            </option>
          ))}
        </select>
        <select className="input" value={type} onChange={(e) => setType(Number(e.target.value))} aria-label="Tür">
          <option value={0}>Tüm türler</option>
          {data.leaveTypes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value as LeaveStatus | '')} aria-label="Durum">
          <option value="">Tüm durumlar</option>
          {(Object.keys(STATUS_LABEL) as LeaveStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <input className="input grow" placeholder="Ara…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="card table-wrap">
        {list.length === 0 ? (
          <Empty title={filtered ? 'Bu filtrelerle eşleşen kayıt yok' : 'Bu dönemde kayıt yok'}>
            <div className="actions">
              <button className="btn primary" onClick={() => openLeaveForm({ employeeId: emp || undefined })}>
                <Icon name="plus" /> İzin / rapor ekle
              </button>
            </div>
          </Empty>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Personel</th>
                <th>Tür</th>
                <th>Başlangıç</th>
                <th>Bitiş</th>
                <th>İşe başlama</th>
                <th className="r">Gün</th>
                <th>Durum</th>
                <th>Açıklama</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((c) => {
                const r = c.record
                const e = engine.employeesById.get(r.employeeId)
                return (
                  <tr key={r.id} className="clickable" onClick={() => openLeaveForm({ leave: r })}>
                    <td>
                      <span
                        className="name"
                        onClick={(ev) => {
                          ev.stopPropagation()
                          navigate({ name: 'employee', id: r.employeeId })
                        }}
                        title="Personel kartını aç"
                      >
                        {e?.fullName}
                      </span>
                    </td>
                    <td>
                      <TypeTag name={c.type.name} color={c.type.color} />
                    </td>
                    <td>{formatTR(r.startDate)}</td>
                    <td>{r.amountMode === 'half' || r.amountMode === 'hours' ? '—' : formatTR(r.endDate)}</td>
                    <td className="muted">{r.amountMode === 'half' || r.amountMode === 'hours' ? '—' : formatTR(returnDate(r.endDate, engine.ctx))}</td>
                    <td className="r num">
                      <b>{amountText(c)}</b>
                      {r.amountMode === 'half' && <span className="faint"> ½</span>}
                      {r.amountMode === 'manual' && (
                        <span className="faint" title="Gün sayısı elle girildi">
                          {' '}
                          ✎
                        </span>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${r.status === 'approved' ? 'green' : r.status === 'pending' ? 'amber' : ''}`}>{STATUS_LABEL[r.status]}</span>
                    </td>
                    <td className="muted small" style={{ maxWidth: 240 }}>
                      {r.description}
                    </td>
                    <td onClick={(ev) => ev.stopPropagation()}>
                      <div className="row-actions">
                        {r.status === 'pending' && (
                          <button className="icon-btn" title="Onayla" onClick={() => void run(() => window.api.saveLeave({ ...r, status: 'approved' }), 'Kayıt onaylandı.')}>
                            <Icon name="check" />
                          </button>
                        )}
                        <button
                          className="icon-btn"
                          title="İzin formu yazdır"
                          onClick={() => print({ title: `${c.type.name} formu`, fileName: `Izin-Formu-${e?.fullName ?? ''}-${r.startDate}`, content: <LeaveRequestDoc engine={engine} leave={c} /> })}
                        >
                          <Icon name="print" />
                        </button>
                        <button
                          className="icon-btn danger"
                          title="Sil"
                          onClick={() =>
                            confirm({
                              title: 'Kaydı sil',
                              message: (
                                <>
                                  <b>{e?.fullName}</b> — {c.type.name}, {formatTR(r.startDate)} ({amountText(c)}
                                  {r.amountMode === 'hours' ? '' : ' gün'}) kaydı silinecek.
                                </>
                              ),
                              confirmLabel: 'Sil',
                              danger: true,
                              onConfirm: async () => {
                                await run(() => window.api.deleteLeave(r.id), 'Kayıt silindi.')
                              }
                            })
                          }
                        >
                          <Icon name="trash" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5}>
                  {list.length} kayıt{filtered ? ' (filtreli)' : ''}
                </td>
                <td className="r num">{fmtDays(totalDays)}</td>
                <td colSpan={3} className="small muted" style={{ fontWeight: 400 }}>
                  onaylı gün toplamı
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </>
  )
}

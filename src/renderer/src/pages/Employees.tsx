import { useMemo, useState, type ReactNode } from 'react'
import { fmtDays, formatTR } from '../../../shared/dates'
import { fmtSeniority, isActiveOn } from '../../../shared/engine'
import { compareEmployees } from '../../../shared/timesheet'
import { sheetEmployees } from '../reportData'
import { useApp } from '../store'
import { Empty, Icon, Segmented } from '../ui'

type Filter = 'active' | 'left' | 'all'

export function Employees(): ReactNode {
  const { data, engine, today, navigate, openEmployeeForm, openImport, savedToast } = useApp()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('active')

  const rows = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase('tr-TR')
    return data.employees
      .filter((e) => {
        const left = !!e.terminationDate && e.terminationDate < today
        if (filter === 'active' && left) return false
        if (filter === 'left' && !left) return false
        if (!needle) return true
        return [e.fullName, e.code, e.department, e.title].some((v) => v.toLocaleLowerCase('tr-TR').includes(needle))
      })
      .sort(compareEmployees)
  }, [data.employees, q, filter, today])

  const leftCount = data.employees.filter((e) => e.terminationDate && e.terminationDate < today).length

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Personel</h1>
          <div className="sub">Yıllık izin hakkı; işe giriş tarihi, kıdem ve yaşa göre otomatik hesaplanır.</div>
        </div>
        <div className="actions">
          <button className="btn" onClick={() => void window.api.exportWorkbook({ fileName: `Personel-${today}`, sheets: [sheetEmployees(engine)] }).then(savedToast)}>
            <Icon name="download" /> Excel
          </button>
          <button className="btn" onClick={() => openImport(true)}>
            <Icon name="upload" /> İçe aktar
          </button>
          <button className="btn primary" onClick={() => openEmployeeForm({})}>
            <Icon name="plus" /> Personel ekle
          </button>
        </div>
      </div>

      <div className="toolbar">
        <input className="input grow" placeholder="Ad, personel no ya da departman ara…" value={q} onChange={(e) => setQ(e.target.value)} />
        {leftCount > 0 && (
          <Segmented<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'active', label: 'Çalışanlar' },
              { value: 'left', label: `Ayrılanlar (${leftCount})` },
              { value: 'all', label: 'Tümü' }
            ]}
          />
        )}
      </div>

      <div className="card table-wrap">
        {rows.length === 0 ? (
          <Empty title={data.employees.length ? 'Aramayla eşleşen personel yok' : 'Henüz personel yok'}>
            {!data.employees.length && <p>Excel dosyanızı içe aktarın ya da “Personel ekle” ile başlayın.</p>}
          </Empty>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>No</th>
                <th>Ad soyad</th>
                <th>İşe giriş</th>
                <th>Kıdem</th>
                <th className="r">Yaş</th>
                <th className="r" title="En son hak edişte verilen yıllık izin süresi">
                  Yıllık hak
                </th>
                <th className="r" title="Devreden + bugüne kadar hak edilen">
                  Toplam hak
                </th>
                <th className="r">Kullanılan</th>
                <th className="r">Kalan</th>
                <th>Sonraki hak ediş</th>
                <th>Durum</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const b = engine.balance(e.id)
                const left = !!e.terminationDate && e.terminationDate < today
                return (
                  <tr key={e.id} className="clickable" onClick={() => navigate({ name: 'employee', id: e.id })}>
                    <td className="num muted">{e.code}</td>
                    <td>
                      <div className="name">{e.fullName}</div>
                      {(e.department || e.title) && <div className="subline">{[e.department, e.title].filter(Boolean).join(' · ')}</div>}
                    </td>
                    <td>{e.hireDate ? formatTR(e.hireDate) : <span className="badge amber">eksik</span>}</td>
                    <td>{fmtSeniority(b.seniority)}</td>
                    <td className="r num">{b.age ?? <span className="badge amber">?</span>}</td>
                    <td className="r num">{b.annualDays ? fmtDays(b.annualDays) : '—'}</td>
                    <td className="r num">{fmtDays(b.opening + b.earned)}</td>
                    <td className="r num">{fmtDays(b.used)}</td>
                    <td className="r num">
                      <b className={b.remaining < 0 ? 'neg' : ''}>{fmtDays(b.remaining)}</b>
                    </td>
                    <td className="small">
                      {b.next ? (
                        <>
                          {formatTR(b.next.date)} <span className="muted">(+{fmtDays(b.next.days)})</span>
                        </>
                      ) : (
                        <span className="faint">—</span>
                      )}
                    </td>
                    <td>
                      {left ? (
                        <span className="badge">Ayrıldı</span>
                      ) : !isActiveOn(e, today) ? (
                        <span className="badge">Başlamadı</span>
                      ) : b.remaining < 0 ? (
                        <span className="badge red">Eksi bakiye</span>
                      ) : (
                        <span className="badge green">Aktif</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  )
}

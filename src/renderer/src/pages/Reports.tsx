import { useMemo, useState, type ReactNode } from 'react'
import { fmtDays, formatTR, monthOf, MONTHS_TR, yearOf } from '../../../shared/dates'
import { TableDoc } from '../documents'
import { monthRows, sheetMonthly, sheetYearly, workbookAll, yearRows } from '../reportData'
import { useApp } from '../store'
import { Empty, Icon, Segmented } from '../ui'

type Tab = 'monthly' | 'yearly'

export function Reports(): ReactNode {
  const { engine, data, today, savedToast, print, navigate } = useApp()
  const [tab, setTab] = useState<Tab>('monthly')
  const [year, setYear] = useState(yearOf(today))
  const [month, setMonth] = useState(monthOf(today))

  const years = useMemo(() => {
    const s = new Set<number>([yearOf(today), yearOf(today) - 1])
    for (const l of data.leaves) s.add(yearOf(l.startDate))
    for (const e of data.employees) if (e.hireDate) s.add(yearOf(e.hireDate))
    return [...s].filter((y) => y <= yearOf(today) + 1).sort((a, b) => b - a)
  }, [data, today])

  const mRows = useMemo(() => monthRows(engine, year, month), [engine, year, month])
  const yRows = useMemo(() => yearRows(engine, year), [engine, year])
  const company = data.settings.companyName
  const z = (n: number): ReactNode => (n ? fmtDays(n) : <span className="faint">·</span>)
  const mTotal = (k: 'annual' | 'paid' | 'sick' | 'unpaid' | 'absent'): number => mRows.reduce((s, r) => s + r.summary.totals[k], 0)

  const exportCurrent = (): void => {
    const sheet = tab === 'monthly' ? sheetMonthly(engine, year, month) : sheetYearly(engine, year)
    const fileName = tab === 'monthly' ? `Aylik-Rapor-${year}-${String(month).padStart(2, '0')}` : `Yillik-Izin-Ozeti-${year}`
    void window.api.exportWorkbook({ fileName, sheets: [sheet] }).then(savedToast)
  }

  const printCurrent = (): void => {
    if (tab === 'monthly') {
      print({
        title: `${MONTHS_TR[month - 1]} ${year} izin ve rapor raporu`,
        fileName: `Aylik-Rapor-${year}-${String(month).padStart(2, '0')}`,
        content: (
          <TableDoc
            title={`${MONTHS_TR[month - 1].toLocaleUpperCase('tr-TR')} ${year} İZİN VE RAPOR RAPORU`}
            subtitle={[company, 'Yalnızca onaylı kayıtlar; aya düşen günler'].filter(Boolean).join(' · ')}
            head={['Personel', 'Yıllık izin', 'Ücretli izin', 'Rapor', 'Ücretsiz izin', 'Devamsızlık', 'Kayıt']}
            rows={[
              ...mRows.map((r) => [r.emp.fullName, r.summary.totals.annual, r.summary.totals.paid, r.summary.totals.sick, r.summary.totals.unpaid, r.summary.totals.absent, r.summary.records]),
              ['TOPLAM', mTotal('annual'), mTotal('paid'), mTotal('sick'), mTotal('unpaid'), mTotal('absent'), mRows.reduce((s, r) => s + r.summary.records, 0)]
            ]}
          />
        )
      })
    } else {
      print({
        title: `${year} yıllık izin özeti`,
        fileName: `Yillik-Izin-Ozeti-${year}`,
        landscape: true,
        content: (
          <TableDoc
            title={`${year} YILI YILLIK İZİN ÖZETİ`}
            subtitle={[company, `${formatTR(today)} itibarıyla`].filter(Boolean).join(' · ')}
            head={['Personel', 'İşe giriş', 'Devreden', 'Hak edilen', 'Toplam hak', 'Kullanılan', 'Kalan', ...MONTHS_TR.map((m) => m.slice(0, 3))]}
            alignRightFrom={2}
            rows={yRows.map((r) => [
              r.emp.fullName,
              r.emp.hireDate ? formatTR(r.emp.hireDate) : '',
              r.summary.carried,
              r.summary.earned,
              r.summary.carried + r.summary.earned,
              r.summary.used,
              r.summary.remaining,
              ...r.months.map((m) => m || null)
            ])}
            note="Devreden: yıl başındaki bakiye. Hak edilen: yıl içinde (bugüne kadar) doğan yıllık izin hakkı. Aylar: o aya düşen onaylı yıllık izin günleri."
          />
        )
      })
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Raporlar</h1>
          <div className="sub">Aylık izin/rapor dökümü ve yıllık izin özeti. Tüm raporlar Excel’e aktarılabilir ve yazdırılabilir.</div>
        </div>
        <div className="actions">
          <button className="btn" onClick={() => void window.api.exportWorkbook(workbookAll(engine)).then(savedToast)} title="Personel, izin kayıtları, yıllık özet ve tatiller tek dosyada">
            <Icon name="file" /> Tüm veriyi Excel’e aktar
          </button>
        </div>
      </div>

      <div className="toolbar">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'monthly', label: 'Aylık rapor' },
            { value: 'yearly', label: 'Yıllık özet' }
          ]}
        />
        <select className="input" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Yıl">
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        {tab === 'monthly' && (
          <select className="input" value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label="Ay">
            {MONTHS_TR.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
        )}
        <div className="grow" />
        <button className="btn" onClick={exportCurrent}>
          <Icon name="download" /> Excel
        </button>
        <button className="btn" onClick={printCurrent}>
          <Icon name="print" /> Yazdır / PDF
        </button>
      </div>

      <div className="card table-wrap">
        {tab === 'monthly' ? (
          mRows.length === 0 ? (
            <Empty title="Bu ayda çalışan personel yok" />
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>Personel</th>
                  <th className="r">Yıllık izin (gün)</th>
                  <th className="r">Ücretli izin (gün)</th>
                  <th className="r">Rapor (takvim günü)</th>
                  <th className="r">Ücretsiz izin (gün)</th>
                  <th className="r">Devamsızlık (gün)</th>
                  <th className="r">Onaylı kayıt</th>
                </tr>
              </thead>
              <tbody>
                {mRows.map((r) => (
                  <tr key={r.emp.id} className="clickable" onClick={() => navigate({ name: 'employee', id: r.emp.id })}>
                    <td className="name">{r.emp.fullName}</td>
                    <td className="r num">{z(r.summary.totals.annual)}</td>
                    <td className="r num">{z(r.summary.totals.paid)}</td>
                    <td className="r num">{z(r.summary.totals.sick)}</td>
                    <td className="r num">{z(r.summary.totals.unpaid)}</td>
                    <td className="r num">{z(r.summary.totals.absent)}</td>
                    <td className="r num">{z(r.summary.records)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Toplam</td>
                  <td className="r num">{fmtDays(mTotal('annual'))}</td>
                  <td className="r num">{fmtDays(mTotal('paid'))}</td>
                  <td className="r num">{fmtDays(mTotal('sick'))}</td>
                  <td className="r num">{fmtDays(mTotal('unpaid'))}</td>
                  <td className="r num">{fmtDays(mTotal('absent'))}</td>
                  <td className="r num">{mRows.reduce((s, r) => s + r.summary.records, 0)}</td>
                </tr>
              </tfoot>
            </table>
          )
        ) : yRows.length === 0 ? (
          <Empty title="Bu yılda çalışan personel yok" />
        ) : (
          <table className="tbl compact">
            <thead>
              <tr>
                <th>Personel</th>
                <th>İşe giriş</th>
                <th className="r" title="Yıl başındaki bakiye">
                  Devreden
                </th>
                <th className="r" title="Yıl içinde doğan yıllık izin hakkı">
                  Hak edilen
                </th>
                <th className="r">Toplam hak</th>
                <th className="r">Kullanılan</th>
                <th className="r">Kalan</th>
                {MONTHS_TR.map((m) => (
                  <th key={m} className="r" title={`${m} ayında kullanılan yıllık izin`}>
                    {m.slice(0, 3)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {yRows.map((r) => (
                <tr key={r.emp.id} className="clickable" onClick={() => navigate({ name: 'employee', id: r.emp.id })}>
                  <td className="name">{r.emp.fullName}</td>
                  <td>{r.emp.hireDate ? formatTR(r.emp.hireDate) : <span className="badge amber">eksik</span>}</td>
                  <td className={`r num ${r.summary.carried < 0 ? 'neg' : ''}`}>{fmtDays(r.summary.carried)}</td>
                  <td className="r num">{fmtDays(r.summary.earned)}</td>
                  <td className="r num">{fmtDays(r.summary.carried + r.summary.earned)}</td>
                  <td className="r num">{fmtDays(r.summary.used)}</td>
                  <td className="r num">
                    <b className={r.summary.remaining < 0 ? 'neg' : ''}>{fmtDays(r.summary.remaining)}</b>
                  </td>
                  {r.months.map((m, i) => (
                    <td key={i} className="r num small">
                      {z(m)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="small muted" style={{ marginTop: 10, lineHeight: 1.5 }}>
        {tab === 'monthly'
          ? 'Aylar arasında uzayan kayıtlar gün gün bölünür; her ay yalnızca o aya düşen günleri gösterir.'
          : 'Devreden: yıl başındaki bakiye (eksi olabilir). Hak edilen: o yıl içinde, bugüne kadar doğan izin hakkı. Kalan = devreden + hak edilen − kullanılan.'}
      </p>
    </>
  )
}

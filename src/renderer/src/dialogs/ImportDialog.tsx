import { useMemo, useState, type ReactNode } from 'react'
import type { ImportResult } from '../../../shared/api'
import { fmtDays, formatTR } from '../../../shared/dates'
import { buildHolidayMap } from '../../../shared/holidays'
import { buildCommit, normalizeName, planLeave, type ImportOptions } from '../../../shared/importer'
import type { CalcContext } from '../../../shared/leave'
import type { ImportPreview } from '../../../shared/types'
import { useApp } from '../store'
import { Alert, Icon, Modal, Segmented } from '../ui'

export function ImportDialog({ onClose }: { onClose: () => void }): ReactNode {
  const { data, engine, reload, toast, navigate } = useApp()
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [dayMode, setDayMode] = useState<ImportOptions['dayMode']>('keep')
  const [typeOverrides, setTypeOverrides] = useState<Record<number, number>>({})
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const types = data.leaveTypes.filter((t) => t.active)

  const pick = async (): Promise<void> => {
    setBusy(true)
    try {
      const p = await window.api.pickImportFile()
      if (p) {
        // Dosyadaki kayıtların yılları için varsayılan tatiller hazır olsun.
        const years = [...new Set(p.leaves.flatMap((l) => [l.startDate, l.endDate]).filter(Boolean).map((d) => Number(d!.slice(0, 4))))]
        await window.api.ensureHolidayYears(years)
        await reload()
        setPreview(p)
        setTypeOverrides({})
      }
    } catch (err) {
      toast(`Dosya okunamadı: ${err instanceof Error ? err.message : String(err)}`, { error: true })
    } finally {
      setBusy(false)
    }
  }

  // Dosyadaki ek tatiller de gün hesabına katılır.
  const ctx: CalcContext = useMemo(() => {
    const extra = (preview?.holidays ?? []).filter((h) => !engine.ctx.holidays.has(h.date)).map((h) => ({ date: h.date, name: h.name || 'Tatil', halfDay: false }))
    return { settings: data.settings, holidays: buildHolidayMap([...data.holidays, ...extra]) }
  }, [preview, data.holidays, data.settings, engine.ctx.holidays])

  const plans = useMemo(
    () => (preview ? preview.leaves.map((row) => planLeave(row, types, ctx, { dayMode }, types.find((t) => t.id === typeOverrides[row.rowNo]))) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preview, ctx, dayMode, typeOverrides]
  )

  const knownNames = useMemo(() => {
    const s = new Set(data.employees.map((e) => normalizeName(e.fullName)))
    for (const e of preview?.employees ?? []) s.add(normalizeName(e.fullName))
    return s
  }, [data.employees, preview])

  const active = plans.filter((p) => !p.skip)
  const unmatched = active.filter((p) => !knownNames.has(normalizeName(p.employeeName)))
  const differing = active.filter((p) => p.differs)
  const existing = preview ? preview.employees.filter((e) => data.employees.some((x) => normalizeName(x.fullName) === normalizeName(e.fullName))).length : 0

  const commit = async (): Promise<void> => {
    if (!preview) return
    setBusy(true)
    try {
      const existingDates = new Set(data.holidays.map((h) => h.date))
      const r = await window.api.commitImport(buildCommit(preview, plans, existingDates))
      await reload()
      setResult(r)
    } catch (err) {
      toast(`İçe aktarma başarısız: ${err instanceof Error ? err.message : String(err)}`, { error: true })
    } finally {
      setBusy(false)
    }
  }

  if (result) {
    return (
      <Modal
        title="İçe aktarma tamamlandı"
        onClose={onClose}
        width={480}
        footer={
          <button
            className="btn primary"
            data-autofocus
            onClick={() => {
              onClose()
              navigate({ name: 'employees' })
            }}
          >
            Personel listesine git
          </button>
        }
      >
        <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.9 }}>
          <li>
            <b>{result.employeesAdded}</b> personel eklendi{result.employeesMatched > 0 && ` (${result.employeesMatched} personel zaten kayıtlıydı)`}
          </li>
          <li>
            <b>{result.leavesAdded}</b> izin kaydı eklendi{result.leavesSkipped > 0 && ` (${result.leavesSkipped} kayıt atlandı)`}
          </li>
          {result.holidaysAdded > 0 && (
            <li>
              <b>{result.holidaysAdded}</b> tatil günü eklendi
            </li>
          )}
        </ul>
      </Modal>
    )
  }

  if (!preview) {
    return (
      <Modal title="Excel’den içe aktar" onClose={onClose} width={560}>
        <p style={{ lineHeight: 1.6 }}>
          Yıllık izin takip Excel dosyanızı seçin. <b>Personel</b> ve <b>İzin Kayıtları</b> sayfaları okunur; içe aktarmadan önce bir önizleme gösterilir ve hiçbir şey
          Excel dosyanızda değiştirilmez.
        </p>
        <p className="muted small" style={{ marginTop: 10, lineHeight: 1.6 }}>
          Beklenen sütunlar — Personel: Personel No, Ad Soyad, İşe Giriş Tarihi, Doğum Tarihi, Devreden İzin. İzin Kayıtları: Ad Soyad, Başlangıç, Bitiş, Kayıt Türü,
          Açıklama, Gün Sayısı, Onay Durumu.
        </p>
        <div style={{ marginTop: 18 }}>
          <button className="btn primary" disabled={busy} onClick={() => void pick()} data-autofocus>
            <Icon name="upload" /> Excel dosyası seç…
          </button>
        </div>
      </Modal>
    )
  }

  return (
    <Modal
      title={`İçe aktarma önizlemesi — ${preview.fileName}`}
      onClose={onClose}
      width={1040}
      footer={
        <>
          <span className="left small muted">
            {preview.employees.length} personel · {active.length - unmatched.length} izin kaydı aktarılacak
          </span>
          <button className="btn" onClick={() => setPreview(null)}>
            Başka dosya
          </button>
          <button className="btn primary" disabled={busy || (preview.employees.length === 0 && active.length === 0)} onClick={() => void commit()}>
            İçe aktar
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 10 }}>
        {existing > 0 && (
          <Alert kind="info">
            <span>{existing} personel zaten kayıtlı; bunlar yeniden eklenmez, aynı tarihli izin kayıtları da atlanır.</span>
          </Alert>
        )}
        {unmatched.length > 0 && (
          <Alert kind="red">
            <span>
              {unmatched.length} izin kaydının personeli listede yok ({[...new Set(unmatched.map((p) => p.employeeName))].slice(0, 4).join(', ')}); bu kayıtlar
              atlanacak.
            </span>
          </Alert>
        )}
        {preview.warnings.length > 0 && (
          <Alert>
            <div>
              {preview.warnings.slice(0, 6).map((w, i) => (
                <div key={i}>{w}</div>
              ))}
              {preview.warnings.length > 6 && <div>… ve {preview.warnings.length - 6} uyarı daha</div>}
            </div>
          </Alert>
        )}
      </div>

      <div className="section-title" style={{ marginTop: 18 }}>
        Personel ({preview.employees.length})
      </div>
      <div className="card table-wrap" style={{ maxHeight: 190 }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>No</th>
              <th>Ad soyad</th>
              <th>İşe giriş</th>
              <th>Doğum tarihi</th>
              <th className="r">Devreden</th>
            </tr>
          </thead>
          <tbody>
            {preview.employees.map((e, i) => (
              <tr key={i}>
                <td>{e.code}</td>
                <td className="name">{e.fullName}</td>
                <td>{e.hireDate ? formatTR(e.hireDate) : <span className="badge amber">eksik</span>}</td>
                <td>{e.birthDate ? formatTR(e.birthDate) : <span className="badge amber">eksik</span>}</td>
                <td className="r num">{fmtDays(e.carryOver)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 20, marginBottom: 10, flexWrap: 'wrap' }}>
        <div className="section-title" style={{ margin: 0 }}>
          İzin kayıtları ({active.length})
        </div>
        {differing.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="small muted">{differing.length} kayıtta Excel’deki gün sayısı uygulamanın hesabından farklı:</span>
            <Segmented
              value={dayMode}
              onChange={setDayMode}
              options={[
                { value: 'keep', label: 'Excel’deki günü koru' },
                { value: 'recalc', label: 'Yeniden hesapla' }
              ]}
            />
          </div>
        )}
      </div>
      <div className="card table-wrap" style={{ maxHeight: 330 }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>Personel</th>
              <th>Başlangıç</th>
              <th>Bitiş</th>
              <th>Tür</th>
              <th className="r">Excel</th>
              <th className="r">Kaydedilecek</th>
              <th>Not</th>
            </tr>
          </thead>
          <tbody>
            {plans.map((p) =>
              p.skip ? null : (
                <tr key={p.row.rowNo}>
                  <td className="name">
                    {p.employeeName}
                    {!knownNames.has(normalizeName(p.employeeName)) && <span className="badge red" style={{ marginLeft: 6 }}>personel yok</span>}
                  </td>
                  <td>{formatTR(p.startDate)}</td>
                  <td>{p.amountMode === 'half' || p.amountMode === 'hours' ? '—' : formatTR(p.endDate)}</td>
                  <td>
                    <select
                      className="input"
                      style={{ height: 28, width: 150, fontSize: 12.5 }}
                      value={p.typeId}
                      onChange={(e) => setTypeOverrides((o) => ({ ...o, [p.row.rowNo]: Number(e.target.value) }))}
                    >
                      {types.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="r">{p.row.daysRaw || '—'}</td>
                  <td className="r num">
                    <b>{p.amountMode === 'hours' ? `${fmtDays(p.hours)} saat` : `${fmtDays(p.days)} gün`}</b>
                  </td>
                  <td className="small muted" style={{ maxWidth: 300 }}>
                    {p.differs ? <span className="badge amber" style={{ marginRight: 6 }}>fark</span> : null}
                    {[p.description, p.note].filter(Boolean).join(' · ')}
                  </td>
                </tr>
              )
            )}
          </tbody>
        </table>
      </div>
      <p className="small muted" style={{ marginTop: 10, lineHeight: 1.5 }}>
        Tür sütunu Excel’de boşsa kayıt “Yıllık İzin” sayılır; açıklamadan anlaşılanlar (babalık, hastane vb.) ilgili türe atanır. İçe aktarmadan önce buradan
        değiştirebilirsiniz. Tarihi girilmemiş satırlar alınmaz.
      </p>
    </Modal>
  )
}

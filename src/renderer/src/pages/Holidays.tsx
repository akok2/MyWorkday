import { useEffect, useState, type ReactNode } from 'react'
import type { HolidayInput } from '../../../shared/api'
import { formatTR, makeISO, WEEKDAYS_TR, weekday, yearOf } from '../../../shared/dates'
import { hasReligiousData, kurbanBayrami, ramazanBayrami } from '../../../shared/holidays'
import type { Holiday } from '../../../shared/types'
import { useApp } from '../store'
import { Alert, Empty, Field, Icon, Modal } from '../ui'

const KIND_LABEL: Record<Holiday['kind'], string> = { official: 'Resmi', religious: 'Dini bayram', custom: 'Elle eklendi' }

export function Holidays({ initialYear }: { initialYear?: number }): ReactNode {
  const { data, today, run, reload, confirm } = useApp()
  const [year, setYear] = useState(initialYear ?? yearOf(today))
  const [editing, setEditing] = useState<HolidayInput | null>(null)
  const [religious, setReligious] = useState(false)

  useEffect(() => {
    if (!data.holidayYears.includes(year)) void window.api.ensureHolidayYears([year]).then(reload)
  }, [year, data.holidayYears, reload])

  const list = data.holidays.filter((h) => yearOf(h.date) === year)
  const hasReligious = list.some((h) => h.kind === 'religious')

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Resmi Tatiller</h1>
          <div className="sub">Bu günler izin süresinden sayılmaz ve puantajda tatil olarak işaretlenir.</div>
        </div>
        <div className="actions">
          <div className="month-nav">
            <button className="icon-btn" onClick={() => setYear(year - 1)} title="Önceki yıl" aria-label="Önceki yıl">
              <Icon name="left" />
            </button>
            <span className="label" style={{ minWidth: 70 }}>
              {year}
            </span>
            <button className="icon-btn" onClick={() => setYear(year + 1)} title="Sonraki yıl" aria-label="Sonraki yıl">
              <Icon name="right" />
            </button>
          </div>
          <button
            className="btn"
            onClick={() =>
              confirm({
                title: `${year} tatillerini sıfırla`,
                message: `${year} yılına ait tüm tatiller silinip varsayılan liste yeniden yüklenecek. Elle eklediğiniz günler de silinir.`,
                confirmLabel: 'Sıfırla',
                danger: true,
                onConfirm: async () => {
                  await run(() => window.api.resetHolidayYear(year), 'Varsayılan tatiller yüklendi.')
                }
              })
            }
          >
            Varsayılana döndür
          </button>
          <button className="btn primary" onClick={() => setEditing({ date: makeISO(year, 1, 1), name: '', halfDay: false, kind: 'custom' })}>
            <Icon name="plus" /> Tatil ekle
          </button>
        </div>
      </div>

      {!hasReligious && (
        <div style={{ marginBottom: 14 }}>
          <Alert kind="info">
            <span>
              <b>{year}</b> yılı için Ramazan ve Kurban Bayramı tarihleri {hasReligiousData(year) ? 'listede yok' : 'henüz uygulamada tanımlı değil'}. Diyanet İşleri
              Başkanlığı’nın açıkladığı bayramın birinci günlerini girin; arife (yarım gün) ve bayram günleri otomatik oluşturulur.
            </span>
            <button className="btn sm" onClick={() => setReligious(true)}>
              Dini bayramları ekle
            </button>
          </Alert>
        </div>
      )}

      <div className="card table-wrap">
        {list.length === 0 ? (
          <Empty title="Bu yıl için tatil tanımlı değil" />
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Tarih</th>
                <th>Gün</th>
                <th>Tatil</th>
                <th>Süre</th>
                <th>Kaynak</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((h) => (
                <tr key={h.id}>
                  <td className="num">{formatTR(h.date)}</td>
                  <td className={weekday(h.date) === data.settings.weeklyRestDay ? 'muted' : ''}>{WEEKDAYS_TR[weekday(h.date)]}</td>
                  <td className="name">{h.name}</td>
                  <td>{h.halfDay ? <span className="badge amber">Yarım gün (öğleden sonra)</span> : <span className="badge">Tam gün</span>}</td>
                  <td className="muted small">{KIND_LABEL[h.kind]}</td>
                  <td>
                    <div className="row-actions">
                      <button className="icon-btn" title="Düzenle" onClick={() => setEditing({ ...h })}>
                        <Icon name="edit" />
                      </button>
                      <button
                        className="icon-btn danger"
                        title="Sil"
                        onClick={() =>
                          confirm({
                            title: 'Tatili sil',
                            message: `${formatTR(h.date)} — ${h.name} silinecek. Bu güne denk gelen izinler artık izin gününden sayılır.`,
                            confirmLabel: 'Sil',
                            danger: true,
                            onConfirm: async () => {
                              await run(() => window.api.deleteHoliday(h.id), 'Tatil silindi.')
                            }
                          })
                        }
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="small muted" style={{ marginTop: 10, lineHeight: 1.5, maxWidth: 860 }}>
        Sabit tarihli tatiller her yıl otomatik gelir. Dini bayram tarihleri yalnızca Diyanet’in açıkladığı yıllar için hazır gelir; idari izin gibi ek günleri “Tatil ekle”
        ile girebilirsiniz. Yarım gün tatillerin izinden nasıl düşüleceği Ayarlar’dan değiştirilebilir.
      </p>

      {editing && <HolidayDialog value={editing} onClose={() => setEditing(null)} />}
      {religious && <ReligiousDialog year={year} onClose={() => setReligious(false)} />}
    </>
  )
}

function HolidayDialog({ value, onClose }: { value: HolidayInput; onClose: () => void }): ReactNode {
  const { run } = useApp()
  const [f, setF] = useState(value)
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(f.date) && f.name.trim().length > 0
  return (
    <Modal
      title={value.id ? 'Tatili düzenle' : 'Tatil ekle'}
      onClose={onClose}
      width={480}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Vazgeç
          </button>
          <button
            className="btn primary"
            disabled={!valid}
            onClick={async () => {
              if (await run(() => window.api.saveHoliday(f), 'Tatil kaydedildi.')) onClose()
            }}
          >
            Kaydet
          </button>
        </>
      }
    >
      <div className="grid c2">
        <Field label="Tarih">
          <input type="date" className="input" value={f.date} max="2100-12-31" onChange={(e) => setF({ ...f, date: e.target.value })} />
        </Field>
        <Field label="Tatil adı">
          <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Örn. İdari izin" data-autofocus />
        </Field>
      </div>
      <label className="check" style={{ marginTop: 14 }}>
        <input type="checkbox" checked={f.halfDay} onChange={(e) => setF({ ...f, halfDay: e.target.checked })} />
        Yarım gün tatil (öğleden sonra başlar — arife günleri gibi)
      </label>
    </Modal>
  )
}

function ReligiousDialog({ year, onClose }: { year: number; onClose: () => void }): ReactNode {
  const { run } = useApp()
  const [ramazan, setRamazan] = useState('')
  const [kurban, setKurban] = useState('')
  const ok = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d)
  const seeds = [...(ok(ramazan) ? ramazanBayrami(ramazan) : []), ...(ok(kurban) ? kurbanBayrami(kurban) : [])]
  return (
    <Modal
      title={`${year} dini bayramlarını ekle`}
      onClose={onClose}
      width={520}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Vazgeç
          </button>
          <button
            className="btn primary"
            disabled={!seeds.length}
            onClick={async () => {
              const done = await run(async () => {
                for (const s of seeds) await window.api.saveHoliday(s)
              }, `${seeds.length} tatil günü eklendi.`)
              if (done) onClose()
            }}
          >
            {seeds.length ? `${seeds.length} günü ekle` : 'Ekle'}
          </button>
        </>
      }
    >
      <div className="grid c2">
        <Field label="Ramazan Bayramı 1. günü" hint="Arife + 3 gün oluşturulur.">
          <input type="date" className="input" value={ramazan} min={`${year}-01-01`} max={`${year}-12-31`} onChange={(e) => setRamazan(e.target.value)} data-autofocus />
        </Field>
        <Field label="Kurban Bayramı 1. günü" hint="Arife + 4 gün oluşturulur.">
          <input type="date" className="input" value={kurban} min={`${year}-01-01`} max={`${year}-12-31`} onChange={(e) => setKurban(e.target.value)} />
        </Field>
      </div>
      {seeds.length > 0 && (
        <ul className="calc-notes" style={{ marginTop: 14 }}>
          {seeds.map((s) => (
            <li key={s.date + s.name}>
              {formatTR(s.date)} {WEEKDAYS_TR[weekday(s.date)]} — {s.name}
              {s.halfDay && ' (yarım gün)'}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

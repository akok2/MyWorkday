import { useEffect, useState, type ReactNode } from 'react'
import type { AppInfo, LeaveTypeInput } from '../../../shared/api'
import { WEEKDAYS_TR } from '../../../shared/dates'
import { CATEGORY_LABEL, DEFAULT_SETTINGS, type CountMode, type LeaveCategory, type Settings } from '../../../shared/types'
import { workbookAll } from '../reportData'
import { useApp } from '../store'
import { Field, Icon, Modal, Switch } from '../ui'

const COLORS = ['#2563eb', '#7c3aed', '#b45309', '#dc2626', '#0891b2', '#db2777', '#475569', '#e11d48', '#0d9488', '#65a30d', '#111827']

export function SettingsPage(): ReactNode {
  const { data, engine, run, reload, toast, savedToast, openImport, confirm } = useApp()
  const s = data.settings
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [typeForm, setTypeForm] = useState<LeaveTypeInput | null>(null)

  useEffect(() => {
    void window.api.appInfo().then(setInfo)
  }, [])

  const save = (patch: Partial<Settings>): void => void run(() => window.api.saveSettings(patch))

  const rulesChanged = (['tier1Days', 'tier2Days', 'tier3Days', 'youngAgeMax', 'seniorAgeMin', 'ageMinDays', 'undergroundExtraDays'] as const).some((k) => s[k] !== DEFAULT_SETTINGS[k])

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Ayarlar</h1>
          <div className="sub">Değişiklikler anında kaydedilir ve tüm hesaplara hemen yansır.</div>
        </div>
      </div>

      <div className="settings-grid">
        <div className="stack">
          <div className="card">
            <div className="card-head">
              <h2>Şirket</h2>
            </div>
            <div className="card-body">
              <div className="setting-row">
                <div>
                  <div className="t">Şirket adı</div>
                  <div className="d">Raporlarda ve yazdırılan belgelerde görünür.</div>
                </div>
                <TextSetting value={s.companyName} onSave={(v) => save({ companyName: v })} width={240} />
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <h2>Çalışma düzeni ve gün sayımı</h2>
            </div>
            <div className="card-body">
              <div className="setting-row">
                <div>
                  <div className="t">Hafta tatili günü</div>
                  <div className="d">Bu gün izin süresinden sayılmaz.</div>
                </div>
                <select className="input" value={s.weeklyRestDay} onChange={(e) => save({ weeklyRestDay: Number(e.target.value) })} aria-label="Hafta tatili günü">
                  {WEEKDAYS_TR.map((d, i) => (
                    <option key={d} value={i}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="setting-row">
                <div>
                  <div className="t">Cumartesi yıllık izinden sayılsın</div>
                  <div className="d">Mevzuatta Cumartesi iş günüdür ve izinden sayılır; sözleşmenizle aksi kararlaştırıldıysa kapatın.</div>
                </div>
                <Switch checked={s.saturdayCountsAsLeave} onChange={(v) => save({ saturdayCountsAsLeave: v })} label="Cumartesi yıllık izinden sayılsın" />
              </div>
              <div className="setting-row">
                <div>
                  <div className="t">Cumartesi günleri çalışılıyor</div>
                  <div className="d">Kapalıysa puantajda Cumartesi “çalışılmayan gün” olarak işaretlenir ve işe başlama tarihi Pazartesi’ye kayar.</div>
                </div>
                <Switch checked={s.saturdayIsWorkday} onChange={(v) => save({ saturdayIsWorkday: v })} label="Cumartesi günleri çalışılıyor" />
              </div>
              <div className="setting-row">
                <div>
                  <div className="t">Yarım gün tatile denk gelen izin</div>
                  <div className="d">Arife günleri ve 28 Ekim öğleden sonra tatildir. Bu günlerde izinli olan personelden kaç gün düşülsün?</div>
                </div>
                <select className="input" value={s.halfDayHolidayLeaveValue} onChange={(e) => save({ halfDayHolidayLeaveValue: Number(e.target.value) })} aria-label="Yarım gün tatil sayımı">
                  <option value={0.5}>Yarım gün (0,5)</option>
                  <option value={1}>Tam gün (1)</option>
                  <option value={0}>Hiç düşülmesin (0)</option>
                </select>
              </div>
              <div className="setting-row">
                <div>
                  <div className="t">Günlük çalışma süresi (saat)</div>
                  <div className="d">Saatlik izinlerin güne çevrilmesinde kullanılır.</div>
                </div>
                <NumberSetting value={s.dailyWorkHours} min={1} max={24} step={0.5} onSave={(v) => save({ dailyWorkHours: v })} />
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <h2>Yıllık izin hak ediş kuralları</h2>
              {rulesChanged && (
                <button
                  className="btn sm"
                  onClick={() =>
                    save({
                      tier1Days: DEFAULT_SETTINGS.tier1Days,
                      tier2Days: DEFAULT_SETTINGS.tier2Days,
                      tier3Days: DEFAULT_SETTINGS.tier3Days,
                      youngAgeMax: DEFAULT_SETTINGS.youngAgeMax,
                      seniorAgeMin: DEFAULT_SETTINGS.seniorAgeMin,
                      ageMinDays: DEFAULT_SETTINGS.ageMinDays,
                      undergroundExtraDays: DEFAULT_SETTINGS.undergroundExtraDays
                    })
                  }
                >
                  Yasal asgari değerlere dön
                </button>
              )}
            </div>
            <div className="card-body">
              <div className="setting-row">
                <div>
                  <div className="t">1 – 5 yıl kıdem (5 yıl dahil)</div>
                  <div className="d">Yasal asgari 14 gün. Sözleşmenizde daha fazlası varsa değiştirin.</div>
                </div>
                <NumberSetting value={s.tier1Days} min={0} max={365} onSave={(v) => save({ tier1Days: v })} />
              </div>
              <div className="setting-row">
                <div>
                  <div className="t">5 yıldan fazla – 15 yıldan az</div>
                  <div className="d">Yasal asgari 20 gün.</div>
                </div>
                <NumberSetting value={s.tier2Days} min={0} max={365} onSave={(v) => save({ tier2Days: v })} />
              </div>
              <div className="setting-row">
                <div>
                  <div className="t">15 yıl ve üzeri</div>
                  <div className="d">Yasal asgari 26 gün.</div>
                </div>
                <NumberSetting value={s.tier3Days} min={0} max={365} onSave={(v) => save({ tier3Days: v })} />
              </div>
              <div className="setting-row">
                <div>
                  <div className="t">Yaşa bağlı asgari süre</div>
                  <div className="d">
                    {s.youngAgeMax} yaş ve altı ile {s.seniorAgeMin} yaş ve üstü personele, hak ediş tarihindeki yaşına göre en az bu kadar gün verilir.
                  </div>
                </div>
                <NumberSetting value={s.ageMinDays} min={0} max={365} onSave={(v) => save({ ageMinDays: v })} />
              </div>
              <div className="setting-row">
                <div>
                  <div className="t">Yer altı işlerinde ek izin</div>
                  <div className="d">Personel kartında “yer altı işinde çalışıyor” işaretliyse her hak edişe eklenir.</div>
                </div>
                <NumberSetting value={s.undergroundExtraDays} min={0} max={60} onSave={(v) => save({ undergroundExtraDays: v })} />
              </div>
              <div className="setting-row">
                <div>
                  <div className="t">Ücretsiz izin hak ediş tarihini ötelesin</div>
                  <div className="d">Onaylı ücretsiz izin günleri kadar sonraki hak ediş tarihi ileri kayar (İş Kanunu md. 54).</div>
                </div>
                <Switch checked={s.unpaidShiftsAnniversary} onChange={(v) => save({ unpaidShiftsAnniversary: v })} label="Ücretsiz izin hak ediş tarihini ötelesin" />
              </div>
            </div>
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <div className="card-head">
              <h2>Kayıt türleri</h2>
              <button
                className="btn sm"
                onClick={() => setTypeForm({ name: '', code: '', category: 'paid', countMode: 'workdays', color: COLORS[data.leaveTypes.length % COLORS.length], active: true, sort: 50 })}
              >
                <Icon name="plus" /> Tür ekle
              </button>
            </div>
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Tür</th>
                    <th>Kod</th>
                    <th>Nitelik</th>
                    <th>Gün sayımı</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.leaveTypes.map((t) => (
                    <tr key={t.id} className="clickable" style={t.active ? undefined : { opacity: 0.5 }} onClick={() => setTypeForm({ ...t })}>
                      <td>
                        <span className="type-tag name">
                          <span className="swatch" style={{ background: t.color }} />
                          {t.name}
                        </span>
                      </td>
                      <td className="num">{t.code}</td>
                      <td className="small muted">{CATEGORY_LABEL[t.category]}</td>
                      <td className="small muted">{t.countMode === 'workdays' ? 'İş günü' : 'Takvim günü'}</td>
                      <td>{!t.active && <span className="badge">Pasif</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <h2>Veri</h2>
            </div>
            <div className="card-body">
              <div className="setting-row">
                <div>
                  <div className="t">Excel’den içe aktar</div>
                  <div className="d">Mevcut yıllık izin takip dosyanızdaki personel ve izin kayıtlarını alır.</div>
                </div>
                <button className="btn" onClick={() => openImport(true)}>
                  <Icon name="upload" /> İçe aktar
                </button>
              </div>
              <div className="setting-row">
                <div>
                  <div className="t">Tüm veriyi Excel’e aktar</div>
                  <div className="d">Personel, bakiyeler, izin kayıtları ve tatiller tek dosyada.</div>
                </div>
                <button className="btn" onClick={() => void window.api.exportWorkbook(workbookAll(engine)).then(savedToast)}>
                  <Icon name="download" /> Dışa aktar
                </button>
              </div>
              <div className="setting-row">
                <div>
                  <div className="t">Yedek al</div>
                  <div className="d">Tüm veriyi tek bir dosyaya kaydeder. Uygulama ayrıca her gün ilk açılışta otomatik yedek alır (son 14 gün).</div>
                </div>
                <button
                  className="btn"
                  onClick={() =>
                    void window.api
                      .backup()
                      .then((p) => p && toast('Yedek alındı.'))
                      .catch((e: unknown) => toast(String(e), { error: true }))
                  }
                >
                  <Icon name="database" /> Yedek al
                </button>
              </div>
              <div className="setting-row">
                <div>
                  <div className="t">Yedekten geri yükle</div>
                  <div className="d">Seçtiğiniz yedek, mevcut verinin yerine geçer. Mevcut veri önce ayrıca yedeklenir.</div>
                </div>
                <button
                  className="btn danger"
                  onClick={() =>
                    confirm({
                      title: 'Yedekten geri yükle',
                      message: 'Seçeceğiniz yedek dosyası şu anki tüm verinin yerine geçecek. Devam etmeden önce mevcut veri otomatik olarak yedeklenir.',
                      confirmLabel: 'Yedek dosyası seç…',
                      danger: true,
                      onConfirm: async () => {
                        const r = await window.api.restore()
                        await reload()
                        if (r.ok) toast('Yedek geri yüklendi.')
                        else if (r.message) toast(r.message, { error: true })
                      }
                    })
                  }
                >
                  Geri yükle
                </button>
              </div>
              {info && (
                <div style={{ marginTop: 14 }}>
                  <div className="label" style={{ marginBottom: 6 }}>
                    Veri dosyası
                  </div>
                  <div className="path">{info.dataFile}</div>
                  <div className="small muted" style={{ marginTop: 8, lineHeight: 1.5 }}>
                    Tüm veriler yalnızca bu bilgisayardaki bu dosyada saklanır. Uygulama internete bağlanmaz; hiçbir veri dışarı gönderilmez.
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                    <span className="small faint">MyWorkday {info.version}</span>
                    <button className="btn sm ghost" onClick={() => void window.api.showDataFolder()}>
                      Klasörde göster
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {typeForm && <TypeDialog value={typeForm} onClose={() => setTypeForm(null)} />}
    </>
  )
}

function TextSetting({ value, onSave, width }: { value: string; onSave: (v: string) => void; width: number }): ReactNode {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <input
      className="input"
      style={{ width }}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v.trim() !== value && onSave(v.trim())}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      aria-label="Şirket adı"
    />
  )
}

function NumberSetting({ value, onSave, min, max, step = 1 }: { value: number; onSave: (v: number) => void; min: number; max: number; step?: number }): ReactNode {
  const [v, setV] = useState(String(value))
  useEffect(() => setV(String(value)), [value])
  const commit = (): void => {
    const n = Number(v.replace(',', '.'))
    if (!Number.isFinite(n) || n < min || n > max) return setV(String(value))
    if (n !== value) onSave(n)
  }
  return (
    <input
      type="number"
      className="input"
      style={{ width: 90 }}
      value={v}
      min={min}
      max={max}
      step={step}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  )
}

function TypeDialog({ value, onClose }: { value: LeaveTypeInput; onClose: () => void }): ReactNode {
  const { run, toast, reload, data } = useApp()
  const [f, setF] = useState(value)
  const existing = value.id ? data.leaveTypes.find((t) => t.id === value.id) : undefined
  const valid = f.name.trim() && f.code.trim()
  return (
    <Modal
      title={value.id ? 'Kayıt türünü düzenle' : 'Kayıt türü ekle'}
      onClose={onClose}
      width={560}
      footer={
        <>
          {value.id && !existing?.builtin && (
            <button
              className="btn danger left"
              onClick={async () => {
                const r = await window.api.deleteLeaveType(value.id!)
                if (r.ok) {
                  await reload()
                  toast('Tür silindi.')
                  onClose()
                } else toast(r.message ?? 'Silinemedi.', { error: true })
              }}
            >
              Sil
            </button>
          )}
          <button className="btn" onClick={onClose}>
            Vazgeç
          </button>
          <button
            className="btn primary"
            disabled={!valid}
            onClick={async () => {
              if (await run(() => window.api.saveLeaveType(f), 'Tür kaydedildi.')) onClose()
            }}
          >
            Kaydet
          </button>
        </>
      }
    >
      <div className="grid c3">
        <Field label="Tür adı" className="span2">
          <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-autofocus />
        </Field>
        <Field label="Puantaj kodu" hint="En çok 4 karakter">
          <input className="input" value={f.code} maxLength={4} onChange={(e) => setF({ ...f, code: e.target.value })} />
        </Field>
        <Field label="Nitelik" className="span2" hint="Yalnızca “yıllık izin” niteliğindeki kayıtlar bakiyeden düşer. Rapor, ücretsiz izin ve devamsızlık puantajda eksik gün sayılır.">
          <select className="input" value={f.category} disabled={existing?.builtin && existing.category === 'annual'} onChange={(e) => setF({ ...f, category: e.target.value as LeaveCategory })}>
            {(Object.keys(CATEGORY_LABEL) as LeaveCategory[]).map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Gün sayımı">
          <select className="input" value={f.countMode} onChange={(e) => setF({ ...f, countMode: e.target.value as CountMode })}>
            <option value="workdays">İş günü (tatiller düşer)</option>
            <option value="calendar">Takvim günü</option>
          </select>
        </Field>
      </div>
      <div className="label" style={{ margin: '16px 0 8px' }}>
        Renk
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {COLORS.map((c) => (
          <button
            key={c}
            onClick={() => setF({ ...f, color: c })}
            aria-label={`Renk ${c}`}
            style={{ width: 26, height: 26, borderRadius: 7, background: c, border: f.color === c ? '3px solid #fff' : '0', boxShadow: f.color === c ? `0 0 0 2px ${c}` : 'none', cursor: 'pointer' }}
          />
        ))}
      </div>
      <label className="check" style={{ marginTop: 16 }}>
        <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
        Aktif (yeni kayıt eklerken listede görünsün)
      </label>
    </Modal>
  )
}

import { useState, type ReactNode } from 'react'
import type { EmployeeInput } from '../../../shared/api'
import type { Employee } from '../../../shared/types'
import { useApp } from '../store'
import { Field, Modal, NumberInput } from '../ui'

const blank = (nextCode: string): EmployeeInput => ({
  code: nextCode,
  fullName: '',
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
  notes: ''
})

export function EmployeeForm({ employee, onClose }: { employee?: Employee; onClose: () => void }): ReactNode {
  const { data, run, today, navigate } = useApp()
  const nextCode = String(data.employees.reduce((max, e) => Math.max(max, Number(e.code) || 0), 0) + 1)
  const [f, setF] = useState<EmployeeInput>(employee ? { ...employee } : blank(nextCode))
  const [showMore, setShowMore] = useState(
    !!employee && (!!employee.seniorityStart || employee.underground || !!employee.extraDaysPerYear || !!employee.openingDate || !!employee.openingBalance || !!employee.terminationDate)
  )
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof EmployeeInput>(k: K, v: EmployeeInput[K]): void => setF((p) => ({ ...p, [k]: v }))

  const errors: string[] = []
  if (!f.fullName.trim()) errors.push('Ad soyad girin.')
  if (f.hireDate && f.birthDate && f.birthDate >= f.hireDate) errors.push('Doğum tarihi işe giriş tarihinden önce olmalı.')
  if (f.hireDate && f.terminationDate && f.terminationDate < f.hireDate) errors.push('İşten çıkış tarihi işe girişten önce olamaz.')
  if (f.birthDate && f.birthDate > today) errors.push('Doğum tarihi ileri bir tarih olamaz.')

  const save = async (): Promise<void> => {
    setBusy(true)
    let newId = 0
    const ok = await run(async () => {
      newId = await window.api.saveEmployee(f)
    }, employee ? 'Personel güncellendi.' : 'Personel eklendi.')
    setBusy(false)
    if (ok) {
      onClose()
      if (!employee && newId) navigate({ name: 'employee', id: newId })
    }
  }

  return (
    <Modal
      title={employee ? 'Personeli düzenle' : 'Personel ekle'}
      onClose={onClose}
      width={720}
      footer={
        <>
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
      <div className="section-title">Kimlik</div>
      <div className="grid c4">
        <Field label="Personel no">
          <input className="input" value={f.code} onChange={(e) => set('code', e.target.value)} />
        </Field>
        <Field label="Ad soyad" className="span3">
          <input className="input" data-autofocus value={f.fullName} onChange={(e) => set('fullName', e.target.value)} />
        </Field>
        <Field label="İşe giriş tarihi" hint="Yıllık izin hakkı bu tarihe göre doğar.">
          <input type="date" className="input" value={f.hireDate ?? ''} max="2100-12-31" onChange={(e) => set('hireDate', e.target.value || null)} />
        </Field>
        <Field label="Doğum tarihi" hint="18 yaş ve altı / 50 yaş ve üstü kuralı için.">
          <input type="date" className="input" value={f.birthDate ?? ''} max={today} onChange={(e) => set('birthDate', e.target.value || null)} />
        </Field>
        <Field label="Departman">
          <input className="input" value={f.department} onChange={(e) => set('department', e.target.value)} list="departments" />
          <datalist id="departments">
            {[...new Set(data.employees.map((e) => e.department).filter(Boolean))].map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </Field>
        <Field label="Görev">
          <input className="input" value={f.title} onChange={(e) => set('title', e.target.value)} />
        </Field>
        <Field label="T.C. kimlik no">
          <input className="input" value={f.nationalId} maxLength={11} inputMode="numeric" onChange={(e) => set('nationalId', e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label="Telefon">
          <input className="input" value={f.phone} onChange={(e) => set('phone', e.target.value)} />
        </Field>
        <Field label="Not" className="span2">
          <input className="input" value={f.notes} onChange={(e) => set('notes', e.target.value)} />
        </Field>
      </div>

      {!showMore ? (
        <button className="btn ghost sm" style={{ marginTop: 16 }} onClick={() => setShowMore(true)}>
          + Devreden izin, kıdem başlangıcı, işten çıkış ve diğer ayarlar
        </button>
      ) : (
        <>
          <div className="section-title">Devreden izin</div>
          <div className="grid c4">
            <Field label="Devreden izin (gün)">
              <NumberInput value={f.openingBalance} min={-365} step={0.5} onChange={(v) => set('openingBalance', v ?? 0)} />
            </Field>
            <Field label="Devir tarihi (isteğe bağlı)">
              <input type="date" className="input" value={f.openingDate ?? ''} onChange={(e) => set('openingDate', e.target.value || null)} />
            </Field>
            <div className="field span2">
              <label>&nbsp;</label>
              <div className="hint" style={{ paddingTop: 2 }}>
                Devir tarihi boşsa girilen gün, hesaplanan bakiyeye eklenir. Tarih girerseniz bakiye o gün bu sayıdan başlar; önceki hak ediş ve izin kayıtları hesaba
                katılmaz (uygulamaya sonradan geçen eski personel için).
              </div>
            </div>
          </div>

          <div className="section-title">Hak ediş</div>
          <div className="grid c4">
            <Field label="İzin kıdem başlangıcı" hint="Boşsa işe giriş tarihi kullanılır.">
              <input type="date" className="input" value={f.seniorityStart ?? ''} onChange={(e) => set('seniorityStart', e.target.value || null)} />
            </Field>
            <Field label="Her yıl ek izin (gün)" hint="Sözleşme / TİS ile verilen.">
              <NumberInput value={f.extraDaysPerYear} step={1} onChange={(v) => set('extraDaysPerYear', v ?? 0)} />
            </Field>
            <Field label="İşten çıkış tarihi">
              <input type="date" className="input" value={f.terminationDate ?? ''} onChange={(e) => set('terminationDate', e.target.value || null)} />
            </Field>
            <div className="field">
              <label>&nbsp;</label>
              <label className="check" style={{ height: 34, alignItems: 'center' }}>
                <input type="checkbox" checked={f.underground} onChange={(e) => set('underground', e.target.checked)} style={{ marginTop: 0 }} />
                Yer altı işinde çalışıyor (+{data.settings.undergroundExtraDays} gün)
              </label>
            </div>
          </div>
        </>
      )}
    </Modal>
  )
}

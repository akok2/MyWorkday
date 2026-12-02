import { useState, type ReactNode } from 'react'
import { fmtDays, formatTR, yearOf } from '../../../shared/dates'
import { fmtSeniority } from '../../../shared/engine'
import { describeEntitlement } from '../../../shared/entitlement'
import { returnDate } from '../../../shared/leave'
import { STATUS_LABEL } from '../../../shared/types'
import { LeaveLedgerDoc } from '../documents'
import { amountText } from '../reportData'
import { useApp } from '../store'
import { Alert, Empty, Icon, TypeTag } from '../ui'

type Tab = 'ledger' | 'leaves' | 'years'

export function EmployeeDetail({ id }: { id: number }): ReactNode {
  const { engine, data, today, navigate, openEmployeeForm, openLeaveForm, print, confirm, run } = useApp()
  const [tab, setTab] = useState<Tab>('ledger')
  const emp = engine.employeesById.get(id)
  if (!emp) {
    return (
      <Empty title="Personel bulunamadı">
        <div className="actions">
          <button className="btn" onClick={() => navigate({ name: 'employees' })}>
            Listeye dön
          </button>
        </div>
      </Empty>
    )
  }
  const b = engine.balance(emp.id)
  const leaves = [...engine.leavesOf(emp.id)].reverse()
  const firstYear = Math.min(yearOf(emp.openingDate ?? emp.hireDate ?? today), ...leaves.map((c) => yearOf(c.record.startDate)), yearOf(today))
  const years: number[] = []
  for (let y = yearOf(today); y >= firstYear && years.length < 15; y--) years.push(y)

  return (
    <>
      <button className="back-link" onClick={() => navigate({ name: 'employees' })}>
        <Icon name="left" /> Personel
      </button>
      <div className="page-head">
        <div>
          <h1>{emp.fullName}</h1>
          <div className="sub">
            {[emp.code && `No ${emp.code}`, emp.department, emp.title].filter(Boolean).join(' · ') || 'Personel kartı'}
            {emp.terminationDate && ` · ${formatTR(emp.terminationDate)} tarihinde ayrıldı`}
          </div>
        </div>
        <div className="actions">
          <button className="btn" onClick={() => print({ title: 'Yıllık ücretli izin kayıt belgesi', fileName: `Izin-Kayit-Belgesi-${emp.fullName}`, content: <LeaveLedgerDoc engine={engine} emp={emp} /> })}>
            <Icon name="print" /> İzin kayıt belgesi
          </button>
          <button className="btn" onClick={() => openEmployeeForm({ employee: emp })}>
            <Icon name="edit" /> Düzenle
          </button>
          <button className="btn primary" onClick={() => openLeaveForm({ employeeId: emp.id })}>
            <Icon name="plus" /> İzin / rapor ekle
          </button>
        </div>
      </div>

      {(!emp.hireDate || !emp.birthDate) && (
        <div style={{ marginBottom: 14 }}>
          <Alert>
            <span>
              {!emp.hireDate && 'İşe giriş tarihi girilmemiş; yıllık izin hakkı hesaplanamıyor. '}
              {!emp.birthDate && 'Doğum tarihi girilmemiş; yaşa bağlı asgari izin süresi (18 yaş ve altı / 50 yaş ve üstü) uygulanamıyor.'}
            </span>
            <button className="btn sm" onClick={() => openEmployeeForm({ employee: emp })}>
              Tamamla
            </button>
          </Alert>
        </div>
      )}

      <div className="balance-cards" style={{ marginBottom: 14 }}>
        <div className="bcard">
          <div className="k">Devreden</div>
          <div className="v">{fmtDays(b.opening)}</div>
        </div>
        <div className="bcard">
          <div className="k">Hak edilen</div>
          <div className="v">{fmtDays(b.earned)}</div>
        </div>
        <div className="bcard">
          <div className="k">Kullanılan</div>
          <div className="v">{fmtDays(b.used)}</div>
        </div>
        <div className="bcard">
          <div className="k">Onay bekleyen</div>
          <div className="v">{fmtDays(b.pending)}</div>
        </div>
        <div className={`bcard main ${b.remaining < 0 ? 'negative' : ''}`}>
          <div className="k">Kalan izin</div>
          <div className={`v ${b.remaining < 0 ? 'neg' : ''}`} data-testid="remaining">
            {fmtDays(b.remaining)} <span style={{ fontSize: 13, fontWeight: 600 }}>gün</span>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <div className="card-body kv">
          <div>
            <div className="k">İşe giriş</div>
            <div className="v">{emp.hireDate ? formatTR(emp.hireDate) : '—'}</div>
          </div>
          <div>
            <div className="k">Kıdem</div>
            <div className="v">{fmtSeniority(b.seniority)}</div>
          </div>
          <div>
            <div className="k">Doğum tarihi / yaş</div>
            <div className="v">{emp.birthDate ? `${formatTR(emp.birthDate)} · ${b.age} yaş` : '—'}</div>
          </div>
          <div>
            <div className="k">Sonraki hak ediş</div>
            <div className="v">{b.next ? `${formatTR(b.next.date)} · +${fmtDays(b.next.days)} gün` : '—'}</div>
          </div>
          {emp.seniorityStart && (
            <div>
              <div className="k">İzin kıdem başlangıcı</div>
              <div className="v">{formatTR(emp.seniorityStart)}</div>
            </div>
          )}
          {(emp.underground || emp.extraDaysPerYear > 0) && (
            <div>
              <div className="k">Ek izin</div>
              <div className="v">{[emp.underground && `Yer altı +${data.settings.undergroundExtraDays}`, emp.extraDaysPerYear > 0 && `Sözleşme +${fmtDays(emp.extraDaysPerYear)}`].filter(Boolean).join(' · ')}</div>
            </div>
          )}
          {emp.phone && (
            <div>
              <div className="k">Telefon</div>
              <div className="v">{emp.phone}</div>
            </div>
          )}
          {emp.notes && (
            <div className="span2">
              <div className="k">Not</div>
              <div className="v">{emp.notes}</div>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          <button className={tab === 'ledger' ? 'on' : ''} onClick={() => setTab('ledger')}>
            Hak ediş dökümü
          </button>
          <button className={tab === 'leaves' ? 'on' : ''} onClick={() => setTab('leaves')}>
            İzin kayıtları ({leaves.length})
          </button>
          <button className={tab === 'years' ? 'on' : ''} onClick={() => setTab('years')}>
            Yıllara göre
          </button>
        </div>

        {tab === 'ledger' && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Hak ediş tarihi</th>
                  <th>Hizmet yılı</th>
                  <th className="r">Yaş</th>
                  <th>Nasıl hesaplandı</th>
                  <th className="r">Gün</th>
                </tr>
              </thead>
              <tbody>
                {emp.openingBalance !== 0 && (
                  <tr>
                    <td>{emp.openingDate ? formatTR(emp.openingDate) : '—'}</td>
                    <td>Devir</td>
                    <td />
                    <td className="muted">Önceki dönemden devreden izin</td>
                    <td className="r num">
                      <b>{fmtDays(emp.openingBalance)}</b>
                    </td>
                  </tr>
                )}
                {b.entitlements.map((e) => (
                  <tr key={e.index} style={e.beforeOpening ? { opacity: 0.45 } : undefined}>
                    <td>{formatTR(e.date)}</td>
                    <td>{e.index}. yıl</td>
                    <td className="r num">{e.age ?? '—'}</td>
                    <td className="muted">
                      {describeEntitlement(e, data.settings)}
                      {e.beforeOpening && ' · devir tarihinden önce (bakiyeye dahil değil)'}
                    </td>
                    <td className="r num">
                      <b>{e.beforeOpening ? '—' : `+${fmtDays(e.days)}`}</b>
                    </td>
                  </tr>
                ))}
                {b.next && (
                  <tr style={{ opacity: 0.6 }}>
                    <td>{formatTR(b.next.date)}</td>
                    <td>{b.next.index}. yıl</td>
                    <td className="r num">{b.next.age ?? '—'}</td>
                    <td className="muted">Sonraki hak ediş (henüz doğmadı) · {describeEntitlement(b.next, data.settings)}</td>
                    <td className="r num">+{fmtDays(b.next.days)}</td>
                  </tr>
                )}
                {b.entitlements.length === 0 && !b.next && emp.openingBalance === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      İşe giriş tarihi girilmediği için hak ediş hesaplanamıyor.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>Bugüne kadar toplam hak</td>
                  <td className="r num">{fmtDays(b.opening + b.earned)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {tab === 'leaves' &&
          (leaves.length === 0 ? (
            <Empty title="Kayıt yok">
              <p>Bu personel için henüz izin ya da rapor kaydı girilmemiş.</p>
            </Empty>
          ) : (
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Tür</th>
                    <th>Başlangıç</th>
                    <th>Bitiş</th>
                    <th>İşe başlama</th>
                    <th className="r">Gün</th>
                    <th>Durum</th>
                    <th>Açıklama</th>
                  </tr>
                </thead>
                <tbody>
                  {leaves.map((c) => (
                    <tr key={c.record.id} className="clickable" onClick={() => openLeaveForm({ leave: c.record })}>
                      <td>
                        <TypeTag name={c.type.name} color={c.type.color} />
                      </td>
                      <td>{formatTR(c.record.startDate)}</td>
                      <td>{formatTR(c.record.endDate)}</td>
                      <td className="muted">{c.record.amountMode === 'hours' || c.record.amountMode === 'half' ? '—' : formatTR(returnDate(c.record.endDate, engine.ctx))}</td>
                      <td className="r num">
                        <b>{amountText(c)}</b>
                        {c.record.amountMode === 'manual' && (
                          <span className="faint" title="Gün sayısı elle girildi">
                            {' '}
                            ✎
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${c.record.status === 'approved' ? 'green' : c.record.status === 'pending' ? 'amber' : ''}`}>{STATUS_LABEL[c.record.status]}</span>
                      </td>
                      <td className="muted small">{c.record.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {tab === 'years' && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Yıl</th>
                  <th className="r">Devreden</th>
                  <th className="r">Yıl içinde hak edilen</th>
                  <th className="r">Toplam hak</th>
                  <th className="r">Kullanılan</th>
                  <th className="r">Yıl sonu kalan</th>
                </tr>
              </thead>
              <tbody>
                {years.map((y) => {
                  const s = engine.yearSummary(emp.id, y)
                  return (
                    <tr key={y}>
                      <td className="name">{y}</td>
                      <td className="r num">{fmtDays(s.carried)}</td>
                      <td className="r num">{fmtDays(s.earned)}</td>
                      <td className="r num">{fmtDays(s.carried + s.earned)}</td>
                      <td className="r num">{fmtDays(s.used)}</td>
                      <td className="r num">
                        <b className={s.remaining < 0 ? 'neg' : ''}>{fmtDays(s.remaining)}</b>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div style={{ marginTop: 18 }}>
        <button
          className="btn danger sm"
          onClick={() =>
            confirm({
              title: 'Personeli sil',
              message: (
                <>
                  <b>{emp.fullName}</b> ve bu personele ait <b>{leaves.length} izin kaydı</b> ile puantaj girişleri kalıcı olarak silinecek. İşten ayrılan personel için silmek
                  yerine “Düzenle” ile işten çıkış tarihi girmeniz önerilir.
                </>
              ),
              confirmLabel: 'Kalıcı olarak sil',
              danger: true,
              onConfirm: async () => {
                if (await run(() => window.api.deleteEmployee(emp.id), 'Personel silindi.')) navigate({ name: 'employees' })
              }
            })
          }
        >
          <Icon name="trash" /> Personeli sil
        </button>
      </div>
    </>
  )
}

import type { ReactNode } from 'react'
import { fmtDays, formatLongTR, formatTR } from '../../shared/dates'
import { fmtSeniority, type ComputedLeave, type Engine } from '../../shared/engine'
import { describeEntitlement } from '../../shared/entitlement'
import { returnDate } from '../../shared/leave'
import type { Employee } from '../../shared/types'

function EmployeeInfo({ engine, emp }: { engine: Engine; emp: Employee }): ReactNode {
  const b = engine.balance(emp.id)
  return (
    <table className="info">
      <tbody>
        <tr>
          <td className="k">Adı Soyadı</td>
          <td>{emp.fullName}</td>
          <td className="k">Personel No</td>
          <td>{emp.code}</td>
        </tr>
        <tr>
          <td className="k">T.C. Kimlik No</td>
          <td>{emp.nationalId}</td>
          <td className="k">Doğum Tarihi</td>
          <td>{formatTR(emp.birthDate)}</td>
        </tr>
        <tr>
          <td className="k">İşe Giriş Tarihi</td>
          <td>{formatTR(emp.hireDate)}</td>
          <td className="k">Kıdemi</td>
          <td>{fmtSeniority(b.seniority)}</td>
        </tr>
        <tr>
          <td className="k">Departman</td>
          <td>{emp.department}</td>
          <td className="k">Görevi</td>
          <td>{emp.title}</td>
        </tr>
      </tbody>
    </table>
  )
}

/** Yıllık Ücretli İzin Yönetmeliği md. 20 uyarınca tutulan izin kayıt belgesi. */
export function LeaveLedgerDoc({ engine, emp }: { engine: Engine; emp: Employee }): ReactNode {
  const b = engine.balance(emp.id)
  const used = engine.leavesOf(emp.id).filter((c) => c.record.status === 'approved' && c.type.category === 'annual')
  const counted = b.entitlements.filter((e) => !e.beforeOpening)
  return (
    <>
      <h1>YILLIK ÜCRETLİ İZİN KAYIT BELGESİ</h1>
      <div className="doc-sub">
        {engine.data.settings.companyName && <b>{engine.data.settings.companyName} · </b>}
        Düzenleme tarihi: {formatTR(engine.today)}
      </div>
      <EmployeeInfo engine={engine} emp={emp} />

      <h3>A) İzin hakları</h3>
      <table>
        <thead>
          <tr>
            <th className="c" style={{ width: '9%' }}>
              Hizmet yılı
            </th>
            <th style={{ width: '17%' }}>İzne hak kazandığı tarih</th>
            <th className="c" style={{ width: '8%' }}>
              Yaş
            </th>
            <th>Dayanak</th>
            <th className="r" style={{ width: '12%' }}>
              İzin süresi (gün)
            </th>
          </tr>
        </thead>
        <tbody>
          {emp.openingBalance !== 0 && (
            <tr>
              <td className="c">—</td>
              <td>{emp.openingDate ? formatTR(emp.openingDate) : ''}</td>
              <td className="c" />
              <td>Önceki dönemden devreden izin</td>
              <td className="r">{fmtDays(emp.openingBalance)}</td>
            </tr>
          )}
          {counted.map((e) => (
            <tr key={e.index}>
              <td className="c">{e.index}</td>
              <td>{formatTR(e.date)}</td>
              <td className="c">{e.age ?? ''}</td>
              <td>{describeEntitlement(e, engine.data.settings)}</td>
              <td className="r">{fmtDays(e.days)}</td>
            </tr>
          ))}
          {counted.length === 0 && emp.openingBalance === 0 && (
            <tr>
              <td colSpan={5} className="c">
                Henüz doğmuş yıllık izin hakkı yok{b.next ? ` (ilk hak ediş: ${formatTR(b.next.date)})` : ''}.
              </td>
            </tr>
          )}
          <tr>
            <th colSpan={4} className="r">
              Toplam hak
            </th>
            <th className="r">{fmtDays(b.opening + b.earned)}</th>
          </tr>
        </tbody>
      </table>

      <h3>B) Kullanılan yıllık izinler</h3>
      <table>
        <thead>
          <tr>
            <th style={{ width: '15%' }}>İzne başlangıç</th>
            <th style={{ width: '15%' }}>İzin bitişi</th>
            <th style={{ width: '15%' }}>İşe başlama</th>
            <th className="r" style={{ width: '9%' }}>
              Gün
            </th>
            <th>Açıklama</th>
            <th style={{ width: '18%' }}>İşçinin imzası</th>
          </tr>
        </thead>
        <tbody>
          {used.map((c) => (
            <tr key={c.record.id}>
              <td>{formatTR(c.record.startDate)}</td>
              <td>{formatTR(c.record.endDate)}</td>
              <td>{c.record.amountMode === 'hours' ? '' : formatTR(returnDate(c.record.endDate, engine.ctx))}</td>
              <td className="r">{fmtDays(c.days)}</td>
              <td>
                {c.record.amountMode === 'half' ? 'Yarım gün. ' : c.record.amountMode === 'hours' ? `${fmtDays(c.record.hours)} saat. ` : ''}
                {c.record.description}
              </td>
              <td style={{ height: 22 }} />
            </tr>
          ))}
          {used.length === 0 && (
            <tr>
              <td colSpan={6} className="c">
                Kullanılan yıllık izin yok.
              </td>
            </tr>
          )}
          <tr>
            <th colSpan={3} className="r">
              Toplam kullanılan
            </th>
            <th className="r">{fmtDays(b.used)}</th>
            <th className="r">Kalan izin</th>
            <th className="r">{fmtDays(b.remaining)} gün</th>
          </tr>
        </tbody>
      </table>

      <div className="signs">
        <div className="sign">
          <div className="line">İşveren / İşveren Vekili</div>
        </div>
        <div className="sign">
          <div className="line">İşçi — {emp.fullName}</div>
        </div>
      </div>
      <div className="doc-note">
        İzin süresine rastlayan ulusal bayram, hafta tatili ve genel tatil günleri izin süresinden sayılmamıştır (4857 sayılı İş Kanunu md. 56).
      </div>
    </>
  )
}

/** Tek bir izin kaydı için imzalanacak izin formu. */
export function LeaveRequestDoc({ engine, leave }: { engine: Engine; leave: ComputedLeave }): ReactNode {
  const emp = engine.employeesById.get(leave.record.employeeId)
  if (!emp) return null
  const b = engine.balance(emp.id)
  const r = leave.record
  const isAnnual = leave.type.category === 'annual'
  return (
    <>
      <h1>{leave.type.name.toLocaleUpperCase('tr-TR')} FORMU</h1>
      <div className="doc-sub">
        {engine.data.settings.companyName && <b>{engine.data.settings.companyName} · </b>}
        Düzenleme tarihi: {formatTR(engine.today)}
      </div>
      <EmployeeInfo engine={engine} emp={emp} />

      <h3>İzin bilgileri</h3>
      <table className="info">
        <tbody>
          <tr>
            <td className="k">İzin türü</td>
            <td colSpan={3}>{leave.type.name}</td>
          </tr>
          <tr>
            <td className="k">İzne başlangıç</td>
            <td>{formatLongTR(r.startDate)}</td>
            <td className="k">İzin bitişi</td>
            <td>{formatLongTR(r.endDate)}</td>
          </tr>
          <tr>
            <td className="k">Süre</td>
            <td>
              {r.amountMode === 'hours' ? `${fmtDays(r.hours)} saat (${fmtDays(leave.days)} gün)` : `${fmtDays(leave.days)} gün`}
              {r.amountMode === 'half' && ' (yarım gün)'}
            </td>
            <td className="k">İşe başlama tarihi</td>
            <td>{r.amountMode === 'hours' || r.amountMode === 'half' ? '' : formatLongTR(returnDate(r.endDate, engine.ctx))}</td>
          </tr>
          {isAnnual && (
            <tr>
              <td className="k">Toplam hak / kullanılan</td>
              <td>
                {fmtDays(b.opening + b.earned)} / {fmtDays(b.used)} gün
              </td>
              <td className="k">Kalan yıllık izin</td>
              <td>{fmtDays(b.remaining)} gün</td>
            </tr>
          )}
          <tr>
            <td className="k">Açıklama</td>
            <td colSpan={3} style={{ height: 36 }}>
              {r.description}
            </td>
          </tr>
        </tbody>
      </table>

      <p style={{ marginTop: 14 }}>
        {leave.type.category === 'sick'
          ? 'Yukarıda belirtilen tarihlerde istirahat raporum bulunmaktadır. Bilgilerinize arz ederim.'
          : leave.type.category === 'absent'
            ? 'Yukarıda belirtilen tarihlerde işe devam edilmediği tespit edilmiştir.'
            : `Yukarıda belirtilen tarihler arasında ${leave.type.name.toLocaleLowerCase('tr-TR')} kullanmak istiyorum. Gereğini arz ederim.`}
      </p>

      <div className="signs">
        <div className="sign">
          <div className="line">İşçi — {emp.fullName}</div>
        </div>
        <div className="sign">
          <div className="line">Birim Yöneticisi</div>
        </div>
        <div className="sign">
          <div className="line">İşveren / İşveren Vekili</div>
        </div>
      </div>
      {isAnnual && (
        <div className="doc-note">
          İzin süresine rastlayan ulusal bayram, hafta tatili ve genel tatil günleri izin süresinden sayılmamıştır (4857 sayılı İş Kanunu md. 56).
        </div>
      )}
    </>
  )
}

/** Rapor tablolarının yazdırma görünümü. */
export function TableDoc({
  title,
  subtitle,
  head,
  rows,
  alignRightFrom = 1,
  note
}: {
  title: string
  subtitle?: string
  head: string[]
  rows: (string | number | null)[][]
  alignRightFrom?: number
  note?: string
}): ReactNode {
  return (
    <>
      <h1>{title}</h1>
      {subtitle && <div className="doc-sub">{subtitle}</div>}
      <table>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} className={i >= alignRightFrom ? 'r' : ''}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j} className={j >= alignRightFrom ? 'r' : ''}>
                  {typeof v === 'number' ? fmtDays(v) : (v ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {note && <div className="doc-note">{note}</div>}
    </>
  )
}

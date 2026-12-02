import type { ReactNode } from 'react'
import { addDays, diffDays, fmtDays, formatLongTR, formatTR, yearOf } from '../../../shared/dates'
import { isActiveOn } from '../../../shared/engine'
import { compareEmployees } from '../../../shared/timesheet'
import { STATUS_LABEL } from '../../../shared/types'
import { useApp } from '../store'
import { Alert, Empty, Icon, TypeTag } from '../ui'

export function Dashboard(): ReactNode {
  const { data, engine, today, navigate, openLeaveForm, openEmployeeForm, openImport } = useApp()
  const active = data.employees.filter((e) => isActiveOn(e, today)).sort(compareEmployees)

  if (data.employees.length === 0) {
    return (
      <>
        <div className="page-head">
          <div>
            <h1>Hoş geldiniz</h1>
            <div className="sub">Yıllık izin, rapor ve puantaj takibine başlamak için personelinizi ekleyin.</div>
          </div>
        </div>
        <div className="card">
          <Empty title="Henüz personel yok">
            <p>Mevcut Excel dosyanızı içe aktarabilir ya da personeli tek tek ekleyebilirsiniz.</p>
            <div className="actions">
              <button className="btn primary" onClick={() => openImport(true)}>
                <Icon name="upload" /> Excel’den içe aktar
              </button>
              <button className="btn" onClick={() => openEmployeeForm({})}>
                <Icon name="plus" /> Personel ekle
              </button>
            </div>
          </Empty>
        </div>
      </>
    )
  }

  const horizon = addDays(today, 30)
  const onLeaveToday: ReactNode[] = []
  const upcoming: { key: number; start: string; node: ReactNode }[] = []
  for (const emp of active) {
    for (const c of engine.leavesOf(emp.id)) {
      const r = c.record
      if (r.status === 'cancelled' || r.endDate < today || r.startDate > horizon) continue
      const isNow = r.startDate <= today && r.status === 'approved'
      const node = (
        <div className="list-row" key={r.id} style={{ cursor: 'pointer' }} onClick={() => openLeaveForm({ leave: r })}>
          <div className="grow">
            <div className="title">{emp.fullName}</div>
            <div className="small muted">
              <TypeTag name={c.type.name} color={c.type.color} /> · {formatTR(r.startDate)}
              {r.endDate !== r.startDate && ` – ${formatTR(r.endDate)}`} · {r.amountMode === 'hours' ? `${fmtDays(r.hours)} saat` : `${fmtDays(c.days)} gün`}
            </div>
          </div>
          {r.status === 'pending' ? (
            <span className="badge amber">{STATUS_LABEL.pending}</span>
          ) : isNow ? (
            <span className="badge blue">İzinde</span>
          ) : (
            <span className="badge">{diffDays(today, r.startDate)} gün sonra</span>
          )}
        </div>
      )
      if (isNow) onLeaveToday.push(node)
      else upcoming.push({ key: r.id, start: r.startDate, node })
    }
  }
  upcoming.sort((a, b) => a.start.localeCompare(b.start))

  const balances = active.map((e) => ({ emp: e, b: engine.balance(e.id) }))
  const negative = balances.filter((x) => x.b.remaining < 0)
  const pendingCount = data.leaves.filter((l) => l.status === 'pending').length
  const entitlementsSoon = balances
    .filter((x) => x.b.next && x.b.next.date <= addDays(today, 90))
    .sort((a, b) => a.b.next!.date.localeCompare(b.b.next!.date))
  const nextHolidays = [...engine.ctx.holidays.entries()]
    .filter(([d]) => d >= today)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(0, 5)

  const missingInfo = active.filter((e) => !e.hireDate || !e.birthDate)
  const thisYear = yearOf(today)
  const yearsMissingReligious = [thisYear, thisYear + 1].filter((y) => !data.holidays.some((h) => h.kind === 'religious' && yearOf(h.date) === y))

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Özet</h1>
          <div className="sub">{formatLongTR(today)}</div>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={() => openLeaveForm({})}>
            <Icon name="plus" /> İzin / rapor ekle
          </button>
        </div>
      </div>

      <div className="stats">
        <div className="card stat">
          <div className="k">Aktif personel</div>
          <div className="v">{active.length}</div>
          <div className="d">{data.employees.length - active.length > 0 ? `${data.employees.length - active.length} ayrılan / henüz başlamayan` : 'Tümü çalışıyor'}</div>
        </div>
        <div className="card stat">
          <div className="k">Bugün izinli / raporlu</div>
          <div className="v">{onLeaveToday.length}</div>
          <div className="d">{upcoming.length} kayıt önümüzdeki 30 günde</div>
        </div>
        <div className="card stat" style={{ cursor: pendingCount ? 'pointer' : undefined }} onClick={() => pendingCount && navigate({ name: 'leaves' })}>
          <div className="k">Onay bekleyen</div>
          <div className="v">{pendingCount}</div>
          <div className="d">Beklemedeki kayıtlar bakiyeden düşmez</div>
        </div>
        <div className={`card stat ${negative.length ? 'neg' : ''}`}>
          <div className="k">Eksi bakiyeli personel</div>
          <div className="v">{negative.length}</div>
          <div className="d">{negative.length ? 'Hak edilenden fazla izin kullanılmış' : 'Eksi bakiye yok'}</div>
        </div>
      </div>

      <div className="stack" style={{ gap: 10, marginBottom: 16 }}>
        {missingInfo.length > 0 && (
          <Alert>
            <span>
              <b>{missingInfo.length} personelin</b> işe giriş ya da doğum tarihi eksik ({missingInfo.slice(0, 3).map((e) => e.fullName).join(', ')}
              {missingInfo.length > 3 && '…'}). Bu bilgiler olmadan izin hakkı doğru hesaplanamaz.
            </span>
            <button className="btn sm" onClick={() => navigate({ name: 'employee', id: missingInfo[0].id })}>
              Tamamla
            </button>
          </Alert>
        )}
        {yearsMissingReligious.map((y) => (
          <Alert key={y} kind="info">
            <span>
              <b>{y}</b> yılı için Ramazan ve Kurban Bayramı tarihleri tanımlı değil. Diyanet açıkladığında ekleyin; aksi halde bu günler izinden düşülmez.
            </span>
            <button className="btn sm" onClick={() => navigate({ name: 'holidays', year: y })}>
              Tatilleri aç
            </button>
          </Alert>
        ))}
      </div>

      <div className="cols">
        <div className="stack">
          <div className="card">
            <div className="card-head">
              <h2>Bugün izinli / raporlu</h2>
            </div>
            {onLeaveToday.length ? onLeaveToday : <div className="card-body muted">Bugün izinli ya da raporlu personel yok.</div>}
          </div>
          <div className="card">
            <div className="card-head">
              <h2>Yaklaşan izinler (30 gün)</h2>
              <button className="btn sm ghost" onClick={() => navigate({ name: 'leaves' })}>
                Tüm kayıtlar
              </button>
            </div>
            {upcoming.length ? upcoming.slice(0, 8).map((u) => u.node) : <div className="card-body muted">Önümüzdeki 30 günde planlı izin yok.</div>}
          </div>
          {negative.length > 0 && (
            <div className="card">
              <div className="card-head">
                <h2>Eksi bakiyeli personel</h2>
              </div>
              {negative.map(({ emp, b }) => (
                <div className="list-row" key={emp.id} style={{ cursor: 'pointer' }} onClick={() => navigate({ name: 'employee', id: emp.id })}>
                  <div className="grow">
                    <div className="title">{emp.fullName}</div>
                    <div className="small muted">
                      {b.next ? `Sonraki hak ediş ${formatTR(b.next.date)} (+${fmtDays(b.next.days)} gün)` : 'Sonraki hak ediş hesaplanamıyor'}
                    </div>
                  </div>
                  <span className="badge red num">{fmtDays(b.remaining)} gün</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="stack">
          <div className="card">
            <div className="card-head">
              <h2>Yaklaşan hak edişler (90 gün)</h2>
            </div>
            {entitlementsSoon.length ? (
              entitlementsSoon.map(({ emp, b }) => (
                <div className="list-row" key={emp.id} style={{ cursor: 'pointer' }} onClick={() => navigate({ name: 'employee', id: emp.id })}>
                  <div className="grow">
                    <div className="title">{emp.fullName}</div>
                    <div className="small muted">
                      {formatTR(b.next!.date)} · {b.next!.index}. hizmet yılı
                    </div>
                  </div>
                  <span className="badge green num">+{fmtDays(b.next!.days)} gün</span>
                </div>
              ))
            ) : (
              <div className="card-body muted">Önümüzdeki 90 günde yeni hak ediş yok.</div>
            )}
          </div>
          <div className="card">
            <div className="card-head">
              <h2>Yaklaşan resmi tatiller</h2>
            </div>
            {nextHolidays.map(([date, h]) => (
              <div className="list-row" key={date}>
                <div className="grow">
                  <div className="title">{h.name}</div>
                  <div className="small muted">{formatLongTR(date)}</div>
                </div>
                {h.halfDay && <span className="badge amber">Yarım gün</span>}
              </div>
            ))}
            {nextHolidays.length === 0 && <div className="card-body muted">Tanımlı tatil bulunamadı.</div>}
          </div>
        </div>
      </div>
    </>
  )
}

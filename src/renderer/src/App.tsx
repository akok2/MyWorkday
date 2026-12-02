import { useEffect, useState, type ReactNode } from 'react'
import { formatLongTR } from '../../shared/dates'
import { EmployeeForm } from './dialogs/EmployeeForm'
import { ImportDialog } from './dialogs/ImportDialog'
import { LeaveForm } from './dialogs/LeaveForm'
import { Dashboard } from './pages/Dashboard'
import { EmployeeDetail } from './pages/EmployeeDetail'
import { Employees } from './pages/Employees'
import { Holidays } from './pages/Holidays'
import { Leaves } from './pages/Leaves'
import { Reports } from './pages/Reports'
import { SettingsPage } from './pages/SettingsPage'
import { Timesheet } from './pages/Timesheet'
import { AppProvider, useApp, type Route } from './store'
import { Icon, Modal } from './ui'

const NAV: { route: Route['name']; label: string; icon: string }[] = [
  { route: 'dashboard', label: 'Özet', icon: 'home' },
  { route: 'employees', label: 'Personel', icon: 'users' },
  { route: 'leaves', label: 'İzin Kayıtları', icon: 'calendar' },
  { route: 'timesheet', label: 'Puantaj', icon: 'grid' },
  { route: 'reports', label: 'Raporlar', icon: 'chart' },
  { route: 'holidays', label: 'Resmi Tatiller', icon: 'flag' },
  { route: 'settings', label: 'Ayarlar', icon: 'settings' }
]

export function App(): ReactNode {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  )
}

function Shell(): ReactNode {
  const app = useApp()
  const { route, navigate, data, today } = app
  const pending = data.leaves.filter((l) => l.status === 'pending').length
  const activeNav = route.name === 'employee' ? 'employees' : route.name

  useEffect(() => {
    const offs = [
      window.appMenu.on('menu:import', () => app.openImport(true)),
      window.appMenu.on('menu:backup', () => void window.api.backup().then((p) => p && app.toast('Yedek alındı.'))),
      window.appMenu.on('menu:restore', () => navigate({ name: 'settings' }))
    ]
    return () => offs.forEach((off) => off())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <>
      <div className="shell">
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-mark">MW</div>
            <div>
              <div className="brand-name">MyWorkday</div>
              <div className="brand-sub">{data.settings.companyName || 'İzin ve puantaj takibi'}</div>
            </div>
          </div>
          {NAV.map((n) => (
            <button key={n.route} className={`nav-item ${activeNav === n.route ? 'active' : ''}`} onClick={() => navigate({ name: n.route } as Route)}>
              <Icon name={n.icon} />
              {n.label}
              {n.route === 'leaves' && pending > 0 && (
                <span className="nav-badge" title="Onay bekleyen kayıt">
                  {pending}
                </span>
              )}
            </button>
          ))}
          <div className="sidebar-foot">{formatLongTR(today)}</div>
        </aside>
        <main className="main">
          <div className="page" key={route.name === 'employee' ? `employee-${route.id}` : route.name}>
            {route.name === 'dashboard' && <Dashboard />}
            {route.name === 'employees' && <Employees />}
            {route.name === 'employee' && <EmployeeDetail id={route.id} />}
            {route.name === 'leaves' && <Leaves employeeId={route.employeeId} />}
            {route.name === 'timesheet' && <Timesheet />}
            {route.name === 'reports' && <Reports />}
            {route.name === 'holidays' && <Holidays initialYear={route.year} />}
            {route.name === 'settings' && <SettingsPage />}
          </div>
        </main>
      </div>

      {app.employeeForm && <EmployeeForm employee={app.employeeForm.employee} onClose={() => app.openEmployeeForm(null)} />}
      {app.leaveForm && <LeaveForm request={app.leaveForm} onClose={() => app.openLeaveForm(null)} />}
      {app.importOpen && <ImportDialog onClose={() => app.openImport(false)} />}
      {app.confirming && <ConfirmDialog />}
      {app.printing && <PrintPreview />}

      <div className="toasts" aria-live="polite">
        {app.toasts.map((t) => (
          <div key={t.id} className={`toast ${t.error ? 'error' : ''}`}>
            <span>{t.text}</span>
            {t.action && (
              <button
                onClick={() => {
                  t.action!.run()
                  app.dismissToast(t.id)
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  )
}

function ConfirmDialog(): ReactNode {
  const { confirming, confirm } = useApp()
  const [busy, setBusy] = useState(false)
  if (!confirming) return null
  return (
    <Modal
      title={confirming.title}
      width={440}
      onClose={() => confirm(null)}
      footer={
        <>
          <button className="btn" onClick={() => confirm(null)}>
            Vazgeç
          </button>
          <button
            className={`btn ${confirming.danger ? 'danger' : 'primary'}`}
            disabled={busy}
            data-autofocus
            onClick={async () => {
              setBusy(true)
              try {
                await confirming.onConfirm()
              } finally {
                setBusy(false)
                confirm(null)
              }
            }}
          >
            {confirming.confirmLabel ?? 'Onayla'}
          </button>
        </>
      }
    >
      <div style={{ lineHeight: 1.55 }}>{confirming.message}</div>
    </Modal>
  )
}

function PrintPreview(): ReactNode {
  const { printing, print, savedToast, toast } = useApp()
  useEffect(() => {
    if (!printing) return
    const style = document.createElement('style')
    style.textContent = `@page { size: A4 ${printing.landscape ? 'landscape' : 'portrait'}; margin: 10mm; }`
    document.head.appendChild(style)
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') print(null)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      style.remove()
      window.removeEventListener('keydown', onKey)
    }
  }, [printing, print])
  if (!printing) return null
  return (
    <div className="print-overlay">
      <div className="print-bar">
        <h2>{printing.title}</h2>
        <button className="btn" onClick={() => window.print()}>
          <Icon name="print" /> Yazdır
        </button>
        <button
          className="btn"
          onClick={() =>
            void window.api
              .savePdf({ fileName: printing.fileName, landscape: !!printing.landscape })
              .then(savedToast)
              .catch((e: unknown) => toast(String(e), { error: true }))
          }
        >
          <Icon name="download" /> PDF kaydet
        </button>
        <button className="btn" onClick={() => print(null)}>
          Kapat
        </button>
      </div>
      <div className="print-scroll">
        <div className={`sheet ${printing.landscape ? 'landscape' : ''}`}>{printing.content}</div>
      </div>
    </div>
  )
}

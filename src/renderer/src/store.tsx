import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { todayISO, type ISODate } from '../../shared/dates'
import { buildEngine, type Engine } from '../../shared/engine'
import type { AppData, Employee, LeaveRecord } from '../../shared/types'

export type Route =
  | { name: 'dashboard' }
  | { name: 'employees' }
  | { name: 'employee'; id: number }
  | { name: 'leaves'; employeeId?: number }
  | { name: 'timesheet' }
  | { name: 'reports' }
  | { name: 'holidays'; year?: number }
  | { name: 'settings' }

export interface Toast {
  id: number
  text: string
  error?: boolean
  action?: { label: string; run: () => void }
}

export interface LeaveFormRequest {
  leave?: LeaveRecord
  employeeId?: number
  date?: ISODate
}

export interface PrintRequest {
  title: string
  fileName: string
  landscape?: boolean
  content: ReactNode
}

export interface ConfirmRequest {
  title: string
  message: ReactNode
  confirmLabel?: string
  danger?: boolean
  onConfirm: () => void | Promise<void>
}

interface AppState {
  data: AppData
  engine: Engine
  today: ISODate
  route: Route
  navigate: (r: Route) => void
  reload: () => Promise<void>
  /** İşlemi çalıştırır, veriyi yeniler; hata olursa bildirim gösterir. */
  run: (fn: () => Promise<unknown>, successText?: string) => Promise<boolean>
  toast: (text: string, opts?: { error?: boolean; action?: Toast['action'] }) => void
  toasts: Toast[]
  dismissToast: (id: number) => void
  leaveForm: LeaveFormRequest | null
  openLeaveForm: (r: LeaveFormRequest | null) => void
  employeeForm: { employee?: Employee } | null
  openEmployeeForm: (r: { employee?: Employee } | null) => void
  importOpen: boolean
  openImport: (open: boolean) => void
  printing: PrintRequest | null
  print: (r: PrintRequest | null) => void
  confirming: ConfirmRequest | null
  confirm: (r: ConfirmRequest | null) => void
  /** Kaydedilen dosyayı açma düğmeli bildirim */
  savedToast: (path: string | null) => void
}

const Ctx = createContext<AppState | null>(null)

export function useApp(): AppState {
  const v = useContext(Ctx)
  if (!v) throw new Error('AppProvider eksik')
  return v
}

export function AppProvider({ children }: { children: ReactNode }): ReactNode {
  const [data, setData] = useState<AppData | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [today, setToday] = useState<ISODate>(todayISO())
  const [route, setRoute] = useState<Route>({ name: 'dashboard' })
  const [toasts, setToasts] = useState<Toast[]>([])
  const [leaveForm, openLeaveForm] = useState<LeaveFormRequest | null>(null)
  const [employeeForm, openEmployeeForm] = useState<{ employee?: Employee } | null>(null)
  const [importOpen, openImport] = useState(false)
  const [printing, print] = useState<PrintRequest | null>(null)
  const [confirming, confirm] = useState<ConfirmRequest | null>(null)
  const toastSeq = useRef(1)

  const reload = useCallback(async () => {
    try {
      setData(await window.api.getData())
      setLoadError(null)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  // Uygulama gece yarısını geçince "bugün" güncellensin.
  useEffect(() => {
    const t = setInterval(() => setToday((prev) => (prev === todayISO() ? prev : todayISO())), 60_000)
    return () => clearInterval(t)
  }, [])

  const dismissToast = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])

  const toast = useCallback(
    (text: string, opts?: { error?: boolean; action?: Toast['action'] }) => {
      const id = toastSeq.current++
      setToasts((list) => [...list.slice(-3), { id, text, ...opts }])
      setTimeout(() => dismissToast(id), opts?.error ? 9000 : opts?.action ? 8000 : 3500)
    },
    [dismissToast]
  )

  const run = useCallback(
    async (fn: () => Promise<unknown>, successText?: string): Promise<boolean> => {
      try {
        await fn()
        await reload()
        if (successText) toast(successText)
        return true
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        toast(msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), { error: true })
        return false
      }
    },
    [reload, toast]
  )

  const savedToast = useCallback(
    (path: string | null) => {
      if (!path) return
      const name = path.split(/[\\/]/).pop() ?? path
      toast(`Kaydedildi: ${name}`, { action: { label: 'Aç', run: () => void window.api.openFile(path) } })
    },
    [toast]
  )

  const engine = useMemo(() => (data ? buildEngine(data, today) : null), [data, today])

  if (loadError) {
    return (
      <div className="loading">
        <div style={{ textAlign: 'center', maxWidth: 480 }}>
          <h3 style={{ marginBottom: 8 }}>Veriler yüklenemedi</h3>
          <p className="muted">{loadError}</p>
        </div>
      </div>
    )
  }
  if (!data || !engine) return <div className="loading">Yükleniyor…</div>

  const value: AppState = {
    data,
    engine,
    today,
    route,
    navigate: setRoute,
    reload,
    run,
    toast,
    toasts,
    dismissToast,
    leaveForm,
    openLeaveForm,
    employeeForm,
    openEmployeeForm,
    importOpen,
    openImport,
    printing,
    print,
    confirming,
    confirm,
    savedToast
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

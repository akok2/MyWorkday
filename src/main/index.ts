import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell, type MenuItemConstructorOptions } from 'electron'
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { API_METHODS, type Api } from '../shared/api'
import { todayISO } from '../shared/dates'
import { parseImportFile, writeWorkbook } from './excel'
import { Store } from './store'

const isDev = !!process.env['ELECTRON_RENDERER_URL']

// Tarih alanlarının gg.aa.yyyy biçiminde görünmesi için arayüz dili Türkçe.
app.commandLine.appendSwitch('lang', 'tr')

// Testlerde ve taşınabilir kullanımda veri klasörü dışarıdan verilebilir.
if (process.env['MYWORKDAY_DATA_DIR']) {
  app.setPath('userData', process.env['MYWORKDAY_DATA_DIR'])
}

let store: Store | null = null
let mainWindow: BrowserWindow | null = null
/** Bu oturumda uygulamanın kendi kaydettiği dosyalar (yalnızca bunlar "Aç" ile açılabilir). */
const savedFiles = new Set<string>()

const dataDir = (): string => app.getPath('userData')
const dbFile = (): string => join(dataDir(), 'myworkday.db')
const backupDir = (): string => join(dataDir(), 'yedekler')

function openStore(): Store {
  mkdirSync(dataDir(), { recursive: true })
  return new Store(dbFile())
}

/** Her gün ilk açılışta otomatik yedek alır, son 14 yedeği saklar. */
function autoBackup(s: Store): void {
  try {
    mkdirSync(backupDir(), { recursive: true })
    const target = join(backupDir(), `otomatik-${todayISO()}.db`)
    if (!existsSync(target)) s.backupTo(target)
    const files = readdirSync(backupDir())
      .filter((f) => f.startsWith('otomatik-') && f.endsWith('.db'))
      .sort()
    for (const old of files.slice(0, Math.max(0, files.length - 14))) rmSync(join(backupDir(), old))
  } catch (err) {
    console.error('Otomatik yedek alınamadı:', err)
  }
}

function requireStore(): Store {
  if (!store) throw new Error('Veritabanı açık değil.')
  return store
}

function safeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'MyWorkday'
}

const api: Api = {
  async getData() {
    return requireStore().getData()
  },
  async saveEmployee(e) {
    return requireStore().saveEmployee(e)
  },
  async deleteEmployee(id) {
    requireStore().deleteEmployee(id)
  },
  async saveLeave(l) {
    return requireStore().saveLeave(l)
  },
  async deleteLeave(id) {
    requireStore().deleteLeave(id)
  },
  async saveHoliday(h) {
    return requireStore().saveHoliday(h)
  },
  async deleteHoliday(id) {
    requireStore().deleteHoliday(id)
  },
  async ensureHolidayYears(years) {
    requireStore().ensureHolidayYears(Array.isArray(years) ? years : [])
  },
  async resetHolidayYear(year) {
    requireStore().resetHolidayYear(year)
  },
  async saveLeaveType(t) {
    return requireStore().saveLeaveType(t)
  },
  async deleteLeaveType(id) {
    return requireStore().deleteLeaveType(id)
  },
  async saveSettings(s) {
    requireStore().saveSettings(s)
  },
  async getTimesheet(year, month) {
    return requireStore().getTimesheet(year, month)
  },
  async saveTimesheetCell(o) {
    requireStore().saveTimesheetCell(o)
  },
  async pickImportFile() {
    const r = await dialog.showOpenDialog(mainWindow!, {
      title: 'Excel dosyası seçin',
      properties: ['openFile'],
      filters: [{ name: 'Excel', extensions: ['xlsx', 'xlsm'] }]
    })
    if (r.canceled || !r.filePaths[0]) return null
    return parseImportFile(r.filePaths[0])
  },
  async commitImport(c) {
    return requireStore().commitImport(c)
  },
  async exportWorkbook(wb) {
    const r = await dialog.showSaveDialog(mainWindow!, {
      title: 'Excel olarak kaydet',
      defaultPath: join(app.getPath('documents'), `${safeFileName(wb.fileName)}.xlsx`),
      filters: [{ name: 'Excel', extensions: ['xlsx'] }]
    })
    if (r.canceled || !r.filePath) return null
    await writeWorkbook(wb, r.filePath)
    savedFiles.add(r.filePath)
    return r.filePath
  },
  async savePdf(opts) {
    const r = await dialog.showSaveDialog(mainWindow!, {
      title: 'PDF olarak kaydet',
      defaultPath: join(app.getPath('documents'), `${safeFileName(opts.fileName)}.pdf`),
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    })
    if (r.canceled || !r.filePath) return null
    const pdf = await mainWindow!.webContents.printToPDF({
      landscape: !!opts.landscape,
      pageSize: 'A4',
      printBackground: true,
      margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 }
    })
    writeFileSync(r.filePath, pdf)
    savedFiles.add(r.filePath)
    return r.filePath
  },
  async openFile(path) {
    if (savedFiles.has(path)) await shell.openPath(path)
  },
  async backup() {
    const r = await dialog.showSaveDialog(mainWindow!, {
      title: 'Yedek dosyasını kaydet',
      defaultPath: join(app.getPath('documents'), `MyWorkday-yedek-${todayISO()}.db`),
      filters: [{ name: 'MyWorkday yedeği', extensions: ['db'] }]
    })
    if (r.canceled || !r.filePath) return null
    requireStore().backupTo(r.filePath)
    return r.filePath
  },
  async restore() {
    const r = await dialog.showOpenDialog(mainWindow!, {
      title: 'Geri yüklenecek yedek dosyasını seçin',
      properties: ['openFile'],
      filters: [{ name: 'MyWorkday yedeği', extensions: ['db'] }]
    })
    if (r.canceled || !r.filePaths[0]) return { ok: false }
    const source = r.filePaths[0]
    if (!Store.isValidDatabase(source)) {
      return { ok: false, message: 'Seçilen dosya geçerli bir MyWorkday yedeği değil.' }
    }
    // Geri yüklemeden önce mevcut veriyi ayrıca sakla.
    mkdirSync(backupDir(), { recursive: true })
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    requireStore().backupTo(join(backupDir(), `geri-yukleme-oncesi-${stamp}.db`))
    requireStore().close()
    store = null
    try {
      copyFileSync(source, dbFile())
      store = openStore()
      return { ok: true }
    } catch (err) {
      store = openStore()
      return { ok: false, message: err instanceof Error ? err.message : String(err) }
    }
  },
  async appInfo() {
    return { version: app.getVersion(), dataFile: dbFile(), platform: process.platform }
  },
  async showDataFolder() {
    shell.showItemInFolder(dbFile())
  }
}

function registerIpc(): void {
  for (const method of API_METHODS) {
    ipcMain.handle(`api:${method}`, async (event, ...args: unknown[]) => {
      // Yalnızca uygulamanın kendi penceresinden gelen çağrılar kabul edilir.
      if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error('Yetkisiz çağrı')
      const fn = api[method] as (...a: unknown[]) => Promise<unknown>
      return fn(...args)
    })
  }
}

function buildMenu(): void {
  const isMac = process.platform === 'darwin'
  const send = (channel: string) => () => mainWindow?.webContents.send(channel)
  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? ([
          {
            label: app.name,
            submenu: [
              { role: 'about', label: `${app.name} Hakkında` },
              { type: 'separator' },
              { role: 'hide', label: 'Gizle' },
              { role: 'hideOthers', label: 'Diğerlerini Gizle' },
              { role: 'unhide', label: 'Tümünü Göster' },
              { type: 'separator' },
              { role: 'quit', label: 'Çıkış' }
            ]
          }
        ] as MenuItemConstructorOptions[])
      : []),
    {
      label: 'Dosya',
      submenu: [
        { label: 'Excel’den içe aktar…', click: send('menu:import') },
        { type: 'separator' },
        { label: 'Yedek al…', click: send('menu:backup') },
        { label: 'Yedekten geri yükle…', click: send('menu:restore') },
        { type: 'separator' },
        isMac ? { role: 'close', label: 'Pencereyi Kapat' } : { role: 'quit', label: 'Çıkış' }
      ]
    },
    {
      label: 'Düzen',
      submenu: [
        { role: 'undo', label: 'Geri Al' },
        { role: 'redo', label: 'Yinele' },
        { type: 'separator' },
        { role: 'cut', label: 'Kes' },
        { role: 'copy', label: 'Kopyala' },
        { role: 'paste', label: 'Yapıştır' },
        { role: 'selectAll', label: 'Tümünü Seç' }
      ]
    },
    {
      label: 'Görünüm',
      submenu: [
        { role: 'zoomIn', label: 'Yakınlaştır' },
        { role: 'zoomOut', label: 'Uzaklaştır' },
        { role: 'resetZoom', label: 'Gerçek Boyut' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Tam Ekran' },
        ...(isDev ? ([{ type: 'separator' }, { role: 'reload' }, { role: 'toggleDevTools' }] as MenuItemConstructorOptions[]) : [])
      ]
    },
    {
      label: 'Pencere',
      submenu: [
        { role: 'minimize', label: 'Küçült' },
        { role: 'zoom', label: 'Büyüt' }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

/**
 * Veriler yalnızca bu bilgisayarda kalır: uygulama internete hiç bağlanmaz.
 * Yerel dosyalar dışındaki bütün ağ istekleri ve bütün izin talepleri (konum, kamera vb.) reddedilir.
 */
function blockNetwork(): void {
  const devOrigin = process.env['ELECTRON_RENDERER_URL'] ?? ''
  const allowed = (url: string): boolean => {
    if (/^(file|data|blob|devtools|chrome-extension|about):/.test(url)) return true
    // Yalnızca geliştirme sırasında (npm run dev) yerel Vite sunucusuna izin verilir.
    return isDev && (url.startsWith(devOrigin) || url.startsWith(devOrigin.replace(/^http/, 'ws')))
  }
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => callback({ cancel: !allowed(details.url) }))
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1100,
    minHeight: 680,
    show: false,
    title: 'MyWorkday',
    // Beyaz olmalı: pencere arka plan rengi yazdırılan sayfaya / PDF'e de yansır.
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Yazım denetimi sözlükleri internetten indirildiği için kapalı.
      spellcheck: false
    }
  })
  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })
  // Uygulama dışına gezinmeyi ve yeni pencere açmayı engelle.
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isDev || !url.startsWith(process.env['ELECTRON_RENDERER_URL']!)) event.preventDefault()
  })
  if (isDev) void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']!)
  else void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  void app.whenReady().then(() => {
    try {
      store = openStore()
      autoBackup(store)
    } catch (err) {
      dialog.showErrorBox('MyWorkday açılamadı', `Veri dosyası açılamadı:\n${dbFile()}\n\n${err instanceof Error ? err.message : String(err)}`)
      app.quit()
      return
    }
    registerIpc()
    buildMenu()
    blockNetwork()
    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('will-quit', () => {
    store?.close()
    store = null
  })
}

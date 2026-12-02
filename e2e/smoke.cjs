/*
 * Uçtan uca duman testi: derlenmiş uygulamayı gerçek Electron'da açar, örnek Excel'i içe aktarır,
 * ana ekranları dolaşır ve temel hesapları doğrular.
 *   npm run e2e                       → uydurma örnek dosyayla
 *   IMPORT_FILE=/yol/dosya.xlsx ...   → kendi dosyanızla (yalnızca ekran görüntüsü, sayısal doğrulama yok)
 *   APP_EXECUTABLE=/yol/MyWorkday ... → paketlenmiş uygulamayla
 */
const { _electron: electron } = require('playwright-core')
const { mkdtempSync, mkdirSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const assert = require('node:assert/strict')
const { writeFixture } = require('./fixture.cjs')

const root = resolve(__dirname, '..')
const shotDir = process.env.SHOT_DIR || join(root, 'e2e', 'screenshots')
const custom = process.env.IMPORT_FILE

async function main() {
  const dataDir = mkdtempSync(join(tmpdir(), 'myworkday-e2e-'))
  mkdirSync(shotDir, { recursive: true })
  const fixture = custom || join(dataDir, 'ornek.xlsx')
  if (!custom) await writeFixture(fixture)

  // APP_EXECUTABLE verilirse paketlenmiş (kurulabilir) uygulama denenir.
  const packaged = process.env.APP_EXECUTABLE && resolve(root, process.env.APP_EXECUTABLE)
  const app = await electron.launch({
    executablePath: packaged || require('electron'),
    args: packaged ? ['--no-sandbox'] : [root, '--no-sandbox'],
    env: { ...process.env, MYWORKDAY_DATA_DIR: join(dataDir, 'data') }
  })
  const errors = []
  const page = await app.firstWindow()
  // example.com satırları, aşağıdaki "internete çıkamaz" denemesinin beklenen sonucudur.
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('example.com') && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(String(e)))
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1400, 880))
  const shot = (name) => page.screenshot({ path: join(shotDir, `${name}.png`) })
  const nav = (label) => page.locator('.nav-item', { hasText: label }).click()

  // Saat: testin sonuçları tarihten bağımsız olsun diye uygulama içi "bugün" sabitlenmez; doğrulamalar tarihe duyarsız seçildi.
  await page.waitForSelector('text=Hoş geldiniz')
  await shot('01-bos')

  // --- Excel içe aktarma ---
  await app.evaluate(({ dialog }, file) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] })
  }, fixture)
  await page.click('text=Excel’den içe aktar')
  await page.click('text=Excel dosyası seç…')
  await page.waitForSelector('text=İçe aktarma önizlemesi')
  await shot('02-ice-aktarma-onizleme')
  if (!custom) {
    const body = await page.locator('.modal').textContent()
    assert.match(body, /Personel \(5\)/)
    assert.match(body, /İzin kayıtları \(9\)/)
    assert.match(body, /personel yok/) // LİSTEDE OLMAYAN
    assert.match(body, /işe dönüş günü olarak yorumlandı/)
    assert.match(body, /Excel: 7 gün · uygulamanın hesabı: 5 gün/)
  }
  await page.click('.modal-foot >> text=İçe aktar')
  await page.waitForSelector('text=İçe aktarma tamamlandı')
  await shot('03-ice-aktarma-sonuc')
  if (!custom) {
    const res = await page.locator('.modal').textContent()
    assert.match(res, /5 personel eklendi/)
    assert.match(res, /8 izin kaydı eklendi \(1 kayıt atlandı\)/)
  }
  await page.click('text=Personel listesine git')
  await page.waitForSelector('table.tbl')
  await shot('04-personel')

  if (!custom) {
    // --- Personel kartı: kıdem ve yaş kuralı ---
    await page.click('text=ÇAĞRI DENEME')
    await page.waitForSelector('text=Hak ediş dökümü')
    const card = await page.locator('.page').textContent()
    assert.match(card, /04\.08\.2026/) // 1. yıl dönümü
    assert.match(card, /57 yaş \(50 ve üstü\) → en az 20 gün/)
    await shot('05-personel-karti')

    // --- İzin ekleme: tatil düşme ---
    await page.click('text=İzin / rapor ekle')
    await page.waitForSelector('text=İzin / rapor kaydı ekle')
    const dates = page.locator('.modal input[type=date]')
    await dates.nth(0).fill('2027-10-25')
    await dates.nth(1).fill('2027-10-31')
    // Pzt, Sal, Çar tam; Per 28 Ekim yarım; Cum 29 Ekim tatil; Cmt tam; Paz hafta tatili → 4,5
    await page.waitForFunction(() => document.querySelector('[data-testid=calc-days]')?.textContent?.startsWith('4,5'))
    await shot('06-izin-formu')
    await page.click('.modal-foot >> text=Kaydet')
    await page.waitForSelector('text=Kayıt eklendi.')
    await page.click('.tabs >> text=İzin kayıtları')
    assert.match(await page.locator('.page').textContent(), /25\.10\.2027/)
  }

  // --- Diğer ekranlar ---
  await nav('Özet')
  await page.waitForSelector('text=Aktif personel')
  await shot('07-ozet')

  await nav('İzin Kayıtları')
  await page.waitForSelector('h1:has-text("İzin Kayıtları")')
  await shot('08-izin-kayitlari')

  await nav('Puantaj')
  await page.waitForSelector('table.ts')
  await shot('09-puantaj')
  // Hücre düzenleme: devamsızlık + fazla mesai
  const firstWork = page.locator('table.ts td.c-work').first()
  await firstWork.click()
  await page.click('.code-btn:has-text("Devamsız")')
  await page.locator('.modal input[type=number]').fill('2')
  await page.click('.modal-foot >> text=Kaydet')
  await page.waitForSelector('table.ts td.c-absent')
  await page.locator('[data-testid=ts-summary]').scrollIntoViewIfNeeded()
  await shot('10-puantaj-elle')
  const sumHead = await page.locator('[data-testid=ts-summary] thead th').allTextContents()
  const sumFoot = await page.locator('[data-testid=ts-summary] tfoot td').allTextContents()
  assert.equal(sumFoot[sumHead.indexOf('Devamsız')], '1')
  assert.equal(sumFoot[sumHead.indexOf('Fazla mesai (sa)')], '2')

  await nav('Raporlar')
  await page.waitForSelector('text=Aylık rapor')
  await shot('11-rapor-aylik')
  await page.click('.segmented >> text=Yıllık özet')
  await page.waitForSelector('th:has-text("Devreden")')
  await shot('12-rapor-yillik')

  await nav('Resmi Tatiller')
  await page.waitForSelector('text=Cumhuriyet Bayramı')
  await shot('13-tatiller')

  await nav('Ayarlar')
  await page.waitForSelector('text=Yıllık izin hak ediş kuralları')
  await shot('14-ayarlar')

  // --- Veriler yerelde kalır: uygulama internete çıkamaz ---
  const fromPage = await page.evaluate(() => fetch('https://example.com/').then(() => 'açık', () => 'kapalı'))
  assert.equal(fromPage, 'kapalı')
  const fromMain = await app.evaluate(({ net }) => net.fetch('https://example.com/').then(() => 'açık', (e) => String(e)))
  assert.match(fromMain, /ERR_BLOCKED_BY_CLIENT/)

  // --- Yazdırma önizleme + PDF ---
  await nav('Personel')
  await page.locator('table.tbl tbody tr').first().click()
  await page.click('text=İzin kayıt belgesi')
  await page.waitForSelector('text=YILLIK ÜCRETLİ İZİN KAYIT BELGESİ')
  await shot('15-izin-kayit-belgesi')
  const pdfPath = join(dataDir, 'belge.pdf')
  await app.evaluate(({ dialog }, file) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: file })
  }, pdfPath)
  await page.click('text=PDF kaydet')
  await page.waitForSelector('text=Kaydedildi: belge.pdf')
  await page.click('.print-bar >> text=Kapat')

  // --- Excel dışa aktarma ---
  const xlsxPath = join(dataDir, 'disari.xlsx')
  await app.evaluate(({ dialog }, file) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: file })
  }, xlsxPath)
  await nav('Raporlar')
  await page.click('text=Tüm veriyi Excel’e aktar')
  await page.waitForSelector('text=Kaydedildi: disari.xlsx')

  // --- Yedek al / geri yükle ---
  const backupPath = join(dataDir, 'yedek.db')
  await app.evaluate(({ dialog }, file) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: file })
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] })
  }, backupPath)
  await nav('Ayarlar')
  await page.click('button:has-text("Yedek al")')
  await page.waitForSelector('text=Yedek alındı.')
  const before = await page.evaluate(() => window.api.getData().then((d) => ({ e: d.employees.length, l: d.leaves.length })))
  await page.evaluate(async () => {
    const d = await window.api.getData()
    await window.api.deleteEmployee(d.employees[0].id)
  })
  await page.click('button:has-text("Geri yükle")')
  await page.click('text=Yedek dosyası seç…')
  await page.waitForSelector('text=Yedek geri yüklendi.')
  const after = await page.evaluate(() => window.api.getData().then((d) => ({ e: d.employees.length, l: d.leaves.length })))
  assert.deepEqual(after, before)

  const { statSync } = require('node:fs')
  assert.ok(statSync(pdfPath).size > 5000, 'PDF yazılmadı')
  assert.ok(statSync(xlsxPath).size > 5000, 'Excel yazılmadı')
  assert.ok(statSync(backupPath).size > 5000, 'Yedek yazılmadı')

  await app.close()
  if (process.env.KEEP_DATA) console.log('Veri klasörü:', dataDir)
  else {
    try {
      rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
    } catch {
      /* Windows'ta dosya kilidi geç bırakılabilir; geçici klasör sonradan temizlenir */
    }
  }
  if (errors.length) {
    console.error('Konsol hataları:\n' + errors.join('\n'))
    process.exit(1)
  }
  console.log('E2E tamam — ekran görüntüleri:', shotDir)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

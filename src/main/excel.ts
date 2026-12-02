import ExcelJS from 'exceljs'
import { basename } from 'node:path'
import { parseLooseDate } from '../shared/dates'
import type { ImportEmployeeRow, ImportHolidayRow, ImportLeaveRow, ImportPreview, XCell, XWorkbook } from '../shared/types'

const norm = (s: unknown): string =>
  String(s ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleUpperCase('tr-TR')

/** Formül, zengin metin vb. hücreleri düz değere indirger. */
function plain(value: ExcelJS.CellValue): string | number | Date | boolean | null {
  if (value == null) return null
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value instanceof Date) return value
  if (typeof value === 'object') {
    const v = value as unknown as Record<string, unknown>
    if ('error' in v) return null
    if ('result' in v) return plain(v.result as ExcelJS.CellValue)
    if ('formula' in v || 'sharedFormula' in v) return null
    if (Array.isArray(v.richText)) return (v.richText as { text: string }[]).map((t) => t.text).join('')
    if (typeof v.text === 'string') return v.text
  }
  return null
}

const text = (value: ExcelJS.CellValue): string => {
  const p = plain(value)
  if (p == null || p instanceof Date) return ''
  return String(p).trim()
}

function findSheet(wb: ExcelJS.Workbook, ...keywords: string[]): ExcelJS.Worksheet | undefined {
  return wb.worksheets.find((ws) => keywords.some((k) => norm(ws.name).includes(k)))
}

/** İlk 5 satırda başlık satırını ve sütun yerlerini bulur. */
function headerMap(ws: ExcelJS.Worksheet, required: string): { row: number; cols: Map<string, number> } | null {
  for (let r = 1; r <= Math.min(5, ws.rowCount); r++) {
    const cols = new Map<string, number>()
    ws.getRow(r).eachCell((cell, col) => {
      const t = norm(text(cell.value))
      if (t && !cols.has(t)) cols.set(t, col)
    })
    if ([...cols.keys()].some((k) => k.includes(required))) return { row: r, cols }
  }
  return null
}

function col(cols: Map<string, number>, ...needles: string[]): number | null {
  for (const n of needles) {
    for (const [name, index] of cols) if (name.includes(n)) return index
  }
  return null
}

export async function parseImportFile(path: string): Promise<ImportPreview> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(path)
  const warnings: string[] = []
  const employees: ImportEmployeeRow[] = []
  const leaves: ImportLeaveRow[] = []
  const holidays: ImportHolidayRow[] = []

  const wsEmp = findSheet(wb, 'PERSONEL')
  const empHead = wsEmp ? headerMap(wsEmp, 'AD SOYAD') : null
  if (wsEmp && empHead) {
    const cName = col(empHead.cols, 'AD SOYAD')!
    const cCode = col(empHead.cols, 'PERSONEL NO', 'SİCİL', 'NO')
    const cHire = col(empHead.cols, 'İŞE GİRİŞ', 'GİRİŞ TARİHİ')
    const cBirth = col(empHead.cols, 'DOĞUM')
    const cCarry = col(empHead.cols, 'DEVREDEN', 'DEVİR')
    for (let r = empHead.row + 1; r <= wsEmp.rowCount; r++) {
      const row = wsEmp.getRow(r)
      const fullName = text(row.getCell(cName).value)
      if (!fullName) continue
      const hireRaw = cHire ? plain(row.getCell(cHire).value) : null
      const birthRaw = cBirth ? plain(row.getCell(cBirth).value) : null
      const carry = cCarry ? plain(row.getCell(cCarry).value) : null
      const hireDate = parseLooseDate(hireRaw)
      const birthDate = parseLooseDate(birthRaw)
      if (!hireDate) warnings.push(`${fullName}: işe giriş tarihi yok ya da okunamadı; izin hakkı hesaplanamaz.`)
      if (!birthDate) warnings.push(`${fullName}: doğum tarihi yok; yaşa bağlı asgari izin süresi uygulanamaz.`)
      employees.push({
        code: cCode ? text(row.getCell(cCode).value) : '',
        fullName,
        hireDate,
        birthDate,
        carryOver: typeof carry === 'number' && Number.isFinite(carry) ? carry : 0
      })
    }
  } else {
    warnings.push('"Personel" sayfası ya da "Ad Soyad" sütunu bulunamadı.')
  }

  const wsLeave = findSheet(wb, 'İZİN KAYIT', 'IZIN KAYIT', 'İZİNLER', 'KAYITLAR')
  const leaveHead = wsLeave ? headerMap(wsLeave, 'BAŞLANGIÇ') : null
  if (wsLeave && leaveHead) {
    const cName = col(leaveHead.cols, 'AD SOYAD', 'PERSONEL')
    const cStart = col(leaveHead.cols, 'BAŞLANGIÇ')
    const cEnd = col(leaveHead.cols, 'BİTİŞ')
    const cType = col(leaveHead.cols, 'KAYIT TÜRÜ', 'TÜR')
    const cDesc = col(leaveHead.cols, 'AÇIKLAMA')
    const cDays = col(leaveHead.cols, 'GÜN SAYISI', 'GÜN')
    const cStatus = col(leaveHead.cols, 'ONAY', 'DURUM')
    if (cName && cStart) {
      for (let r = leaveHead.row + 1; r <= wsLeave.rowCount; r++) {
        const row = wsLeave.getRow(r)
        const fullName = text(row.getCell(cName).value)
        const startRaw = plain(row.getCell(cStart).value)
        const endRaw = cEnd ? plain(row.getCell(cEnd).value) : null
        if (!fullName && startRaw == null) continue
        const startDate = parseLooseDate(startRaw)
        const endDate = parseLooseDate(endRaw)
        const daysVal = cDays ? plain(row.getCell(cDays).value) : null
        const daysRaw = daysVal == null || daysVal instanceof Date ? '' : String(daysVal).trim()
        // Yalnızca adı yazılıp doldurulmamış şablon satırlarını atla
        if (!startDate && !endDate && !daysRaw) continue
        if (!fullName) {
          warnings.push(`İzin Kayıtları ${r}. satır: personel adı boş, atlandı.`)
          continue
        }
        leaves.push({
          rowNo: r,
          fullName,
          startDate,
          endDate,
          typeText: cType ? text(row.getCell(cType).value) : '',
          description: cDesc ? text(row.getCell(cDesc).value) : '',
          daysRaw,
          statusText: cStatus ? text(row.getCell(cStatus).value) : ''
        })
      }
    }
  } else {
    warnings.push('"İzin Kayıtları" sayfası bulunamadı; yalnızca personel listesi alınacak.')
  }

  const wsHol = findSheet(wb, 'TATİL', 'TATIL')
  if (wsHol) {
    for (let r = 2; r <= wsHol.rowCount; r++) {
      const row = wsHol.getRow(r)
      const raw = plain(row.getCell(1).value)
      if (!(raw instanceof Date)) continue
      const date = parseLooseDate(raw)
      if (date) holidays.push({ date, name: text(row.getCell(2).value) })
    }
  }

  return { fileName: basename(path), employees, leaves, holidays, warnings }
}

/* ---------- dışa aktarma ---------- */

const THIN = { style: 'thin' as const, color: { argb: 'FFCBD5E1' } }
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN }

function isCell(v: unknown): v is XCell {
  return typeof v === 'object' && v !== null && 'v' in v
}

export async function writeWorkbook(spec: XWorkbook, path: string): Promise<void> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'MyWorkday'
  wb.created = new Date()
  const used = new Set<string>()
  for (const sheet of spec.sheets) {
    let name = sheet.name.replace(/[\\/*?:[\]]/g, ' ').slice(0, 31) || 'Sayfa'
    while (used.has(name)) name = `${name.slice(0, 28)} ${used.size + 1}`
    used.add(name)
    const ws = wb.addWorksheet(name, {
      pageSetup: { orientation: sheet.landscape ? 'landscape' : 'portrait', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
    })
    const colCount = Math.max(1, sheet.columns.length)
    let r = 1
    if (sheet.title) {
      ws.mergeCells(r, 1, r, colCount)
      const c = ws.getCell(r, 1)
      c.value = sheet.title
      c.font = { bold: true, size: 14 }
      ws.getRow(r).height = 22
      r++
    }
    if (sheet.subtitle) {
      ws.mergeCells(r, 1, r, colCount)
      const c = ws.getCell(r, 1)
      c.value = sheet.subtitle
      c.font = { size: 10, color: { argb: 'FF475569' } }
      r++
    }
    if (r > 1) r++
    const headerRow = r
    sheet.columns.forEach((column, i) => {
      const c = ws.getCell(headerRow, i + 1)
      c.value = column.header
      c.font = { bold: true, color: { argb: 'FF0F172A' } }
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } }
      c.alignment = { horizontal: column.align ?? 'left', vertical: 'middle', wrapText: true }
      c.border = BORDER
      ws.getColumn(i + 1).width = column.width ?? 14
    })
    r++
    for (const rowData of sheet.rows) {
      rowData.forEach((raw, i) => {
        const c = ws.getCell(r, i + 1)
        const cell: XCell = isCell(raw) ? raw : { v: raw }
        const date = typeof cell.v === 'string' ? /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(cell.v) : null
        if (date) {
          // gg.aa.yyyy metinleri gerçek tarih hücresi olarak yazılır; Excel'de sıralanıp filtrelenebilir.
          c.value = new Date(Date.UTC(Number(date[3]), Number(date[2]) - 1, Number(date[1])))
          c.numFmt = 'dd.mm.yyyy'
        } else {
          c.value = cell.v ?? null
        }
        c.alignment = { horizontal: cell.align ?? sheet.columns[i]?.align ?? (typeof cell.v === 'number' ? 'right' : 'left'), vertical: 'middle' }
        c.border = BORDER
        if (cell.bold || cell.color) c.font = { bold: !!cell.bold, color: cell.color ? { argb: `FF${cell.color}` } : undefined }
        if (cell.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${cell.fill}` } }
      })
      r++
    }
    if (sheet.footnotes?.length) {
      r++
      for (const note of sheet.footnotes) {
        ws.mergeCells(r, 1, r, colCount)
        const c = ws.getCell(r, 1)
        c.value = note
        c.font = { size: 9, italic: true, color: { argb: 'FF475569' } }
        c.alignment = { wrapText: true, vertical: 'top' }
        r++
      }
    }
    ws.views = [{ state: 'frozen', xSplit: sheet.freezeColumns ?? 0, ySplit: headerRow }]
  }
  await wb.xlsx.writeFile(path)
}

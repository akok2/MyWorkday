// Masaüstü uygulamasını denemek için tamamen uydurma bir Excel veri seti üretir.
// Kullanım: node scripts/ornek-veri.cjs [çıktı.xlsx]   (varsayılan: ornek/ornek-veri.xlsx)
const ExcelJS = require('exceljs')

const d = (iso) => new Date(`${iso}T00:00:00Z`)
let seed = 42
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296)
const pick = (a) => a[Math.floor(rnd() * a.length)]

const people = [
  ['ELİF YILMAZ', '2012-02-01', '1985-05-14'],
  ['MEHMET KAYA', '2008-09-15', '1978-11-03'],
  ['AYŞE DEMİR', '2015-04-06', '1989-01-22'],
  ['MUSTAFA ÇELİK', '2019-01-14', '1992-07-30'],
  ['FATMA ŞAHİN', '2021-06-01', '1995-03-09'],
  ['AHMET YILDIZ', '2023-03-20', '1998-12-18'],
  ['ZEYNEP AYDIN', '2024-09-02', '2000-08-05'],
  ['HÜSEYİN ÖZTÜRK', '2005-07-11', '1972-02-27'],
  ['EMİNE ARSLAN', '2017-11-13', '1987-10-10'],
  ['İBRAHİM DOĞAN', '2020-02-03', '1991-04-25'],
  ['HATİCE KILIÇ', '2022-08-22', '1996-06-12'],
  ['OSMAN AKTAŞ', '2010-05-17', '1974-09-01'],
  ['SEDA KURT', '2025-02-10', '2001-01-19'],
  ['BURAK ÇETİN', '2025-10-06', '1999-05-23'],
  ['GÜL ERDOĞAN', '2018-03-05', '2008-03-02'] // 18 yaş altı örneği için genç çalışan
]

const types = [
  ['Yıllık İzin', 60], ['Rapor', 15], ['Mazeret İzni', 12], ['Ücretsiz İzin', 3], ['Babalık İzni', 2], ['Evlilik İzni', 2], ['Ölüm İzni', 2]
]
const pickType = () => { let r = rnd() * 96, a = 0; for (const [n, w] of types) { a += w; if (r < a) return n } return 'Yıllık İzin' }

const iso = (dt) => dt.toISOString().slice(0, 10)
const addD = (dt, n) => new Date(dt.getTime() + n * 86400000)

async function write(path) {
  const wb = new ExcelJS.Workbook()
  const p = wb.addWorksheet('Personel')
  p.addRow(['Personel No', 'Ad Soyad', 'İşe Giriş Tarihi', 'Doğum Tarihi', 'Yıllık Hakediş (otomatik)', 'Devreden İzin (gün)'])
  people.forEach(([n, h, b], i) => p.addRow([i + 1, n, d(h), d(b), null, i % 4 === 0 ? 3 : 0]))

  const l = wb.addWorksheet('İzin Kayıtları')
  l.addRow(['Kayıt No', 'Ad Soyad', 'İzin/Rapor Başlangıç', 'İzin/Rapor Bitiş', 'Kayıt Türü', 'Açıklama', 'Gün Sayısı', 'Yıl', 'Ay', 'Onay Durumu'])
  let no = 1
  const rows = []
  for (const [name, hire] of people) {
    const from = d(hire) > d('2025-01-01') ? addD(d(hire), 40) : d('2025-01-06')
    const n = 3 + Math.floor(rnd() * 5)
    for (let k = 0; k < n; k++) {
      let s = addD(from, Math.floor(rnd() * (d('2026-12-20') - from) / 86400000))
      while ([0, 6].includes(s.getUTCDay())) s = addD(s, 1)
      const type = pickType()
      const len = { 'Yıllık İzin': 1 + Math.floor(rnd() * 9), Rapor: 1 + Math.floor(rnd() * 5), 'Mazeret İzni': 1, 'Ücretsiz İzin': 1 + Math.floor(rnd() * 3), 'Babalık İzni': 5, 'Evlilik İzni': 3, 'Ölüm İzni': 3 }[type] - 1
      const e = addD(s, len)
      const status = s > d('2026-12-02') ? pick(['Bekliyor', 'Onaylandı']) : rnd() < 0.05 ? 'İptal' : 'Onaylandı'
      rows.push([name, s, e, type, '', null, s.getUTCFullYear(), s.getUTCMonth() + 1, status])
    }
  }
  // özel durumlar: yarım gün ve saatlik izin
  rows.push(['AHMET YILDIZ', d('2026-09-14'), d('2026-09-14'), 'Mazeret İzni', 'DİŞ HEKİMİ', 'YARIM GÜN', 2026, 9, 'Onaylandı'])
  rows.push(['ZEYNEP AYDIN', d('2026-10-08'), null, 'Mazeret İzni', 'HASTANE', '3 SAAT', 2026, 10, 'Onaylandı'])
  rows.sort((a, b) => a[1] - b[1])
  rows.forEach((r) => l.addRow([no++, ...r]))

  const t = wb.addWorksheet('Resmi Tatiller')
  t.addRow(['Resmi Tatil Tarihi', 'Tatil Adı', 'Not'])
  t.addRow([d('2026-12-31'), 'İdari izin (yılbaşı arifesi)'])
  t.addRow([d('2026-05-04'), 'Şirket kuruluş yıl dönümü'])
  await wb.xlsx.writeFile(path)
  return rows.length
}

const out = process.argv[2] || 'ornek/ornek-veri.xlsx'
write(out).then((n) => console.log(`${out}: ${people.length} personel, ${n} izin/rapor kaydı`))

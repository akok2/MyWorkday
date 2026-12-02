// Kullanıcının Excel şablonuyla aynı düzende, tamamen uydurma verilerle örnek dosya üretir.
const ExcelJS = require('exceljs')

const d = (iso) => new Date(`${iso}T00:00:00Z`)

async function writeFixture(path) {
  const wb = new ExcelJS.Workbook()

  const p = wb.addWorksheet('Personel')
  p.addRow(['Personel No', 'Ad Soyad', 'İşe Giriş Tarihi', 'Doğum Tarihi', 'Yıllık Hakediş (otomatik)', 'Devreden İzin (gün)', 'Toplam Kullanılabilir (gün)', 'Bu Yıl Kullanılan (gün)', 'Kalan (gün)', 'Durum'])
  p.addRow([1, 'ELİF ÖRNEK', d('2020-03-10'), d('1990-01-15'), { formula: '14', result: 14 }, 2])
  p.addRow([2, 'ÇAĞRI DENEME', d('2025-08-04'), d('1969-03-15')])
  p.addRow([3, 'ŞULE TEST', d('2026-09-07'), d('1975-04-12')])
  p.addRow([4, 'IŞIK NUMUNE', d('2024-05-20'), d('1991-02-17')])
  p.addRow([5, 'ÜMİT EKSİK'])
  p.addRow([null, null, null, null, { formula: 'IF(B7="","",1)', result: '' }])

  const l = wb.addWorksheet('İzin Kayıtları')
  l.addRow(['Kayıt No', 'Ad Soyad', 'İzin/Rapor Başlangıç', 'İzin/Rapor Bitiş', 'Kayıt Türü', 'Açıklama', 'Gün Sayısı', 'Yıl', 'Ay', 'Onay Durumu'])
  l.addRow([1, 'ELİF ÖRNEK', d('2026-03-16'), d('2026-03-18'), 'Yıllık İzin', null, 3, 2026, 3, 'Onaylandı'])
  l.addRow([2, 'ELİF ÖRNEK', d('2026-07-13'), d('2026-07-19'), null, null, 7, 2026, 7]) // tatil + Pazar içerir → fark
  l.addRow([3, 'ÇAĞRI DENEME', d('2026-08-18'), d('2026-08-19'), null, null, 1, 2026, 8]) // bitiş = işe dönüş
  l.addRow([4, 'ÇAĞRI DENEME', d('2025-11-10'), null, null, 'ÜCRETLİ BABALIK İZNİ', 5, 2025, 11])
  l.addRow([5, 'IŞIK NUMUNE', d('2025-12-10'), null, null, 'HASTANE', '4 SAAT', 2025, 12])
  l.addRow([6, 'IŞIK NUMUNE', d('2026-02-10'), d('2026-02-10'), null, null, 'YARIM GÜN', 2026, 2])
  l.addRow([7, 'IŞIK NUMUNE', d('2026-06-18'), d('2026-06-20'), null, null, '1,5 GÜN', 2026, 6])
  l.addRow([8, 'IŞIK NUMUNE', d('2026-11-02'), d('2026-11-06'), 'Rapor', null, { formula: 'D9-C9+1', result: 5 }, 2026, 11, 'Onaylandı'])
  l.addRow([9, 'ŞULE TEST']) // doldurulmamış şablon satırı
  l.addRow([10, 'LİSTEDE OLMAYAN', d('2026-05-04'), d('2026-05-05'), null, null, 2])
  l.addRow([null, null, null, '          '])

  const t = wb.addWorksheet('Resmi Tatiller')
  t.addRow(['Resmi Tatil Tarihi', 'Tatil Adı', 'Not'])
  t.addRow([d('2026-01-01'), 'Yılbaşı'])
  t.addRow([d('2026-12-31'), 'İdari izin'])
  t.addRow(['Not:', 'Dini bayramları ekleyin'])

  await wb.xlsx.writeFile(path)
}

module.exports = { writeFixture }

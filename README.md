# MyWorkday

Yıllık izin, rapor ve puantaj takibi için **Windows ve macOS masaüstü uygulaması**.
Excel'de tutulan yıllık izin çizelgesinin yerini alır; izin hakkını yaşa ve kıdeme göre kendisi hesaplar, izin süresine denk gelen resmi tatilleri ve hafta tatilini düşer.

> **Veriler yalnızca sizin bilgisayarınızda kalır.** Uygulama internete bağlanmaz, hesap açmaz, hiçbir veriyi dışarı göndermez. Bütün kayıtlar bilgisayarınızdaki tek bir dosyada tutulur.

![Personel listesi](docs/ekran-personel.png)

**Ayrıntılı anlatım için [Kullanım Kılavuzu (PDF)](docs/MyWorkday-Kullanim-Kilavuzu.pdf)** — kurulumdan yedeklemeye adım adım, ekran görüntüleriyle.

## Neler yapar?

- **Personel kartları** — işe giriş, doğum tarihi, departman, görev; her personel için hak ediş dökümü ve bakiye.
- **Yıllık izin hakkı (4857 sayılı İş Kanunu md. 53–56)**
  - Hak, her hizmet yılının dolduğu gün doğar (işe giriş yıl dönümü).
  - 1–5 yıl (5 dahil) **14 gün**, 5 yıldan fazla – 15 yıldan az **20 gün**, 15 yıl ve üzeri **26 gün**.
  - Hak ediş tarihinde **18 yaş ve altı** ya da **50 yaş ve üstü** olanlara en az **20 gün**.
  - Yer altı işlerinde +4 gün; sözleşmeyle verilen ek günler personel bazında tanımlanabilir.
  - Ücretsiz izin süresi kadar hak ediş tarihi ileri kayar (Ayarlar'dan kapatılabilir).
  - Süreler yasal asgaridir; sözleşmeniz daha fazlasını veriyorsa Ayarlar'dan değiştirebilirsiniz.
- **Gün sayımı** — izin süresine rastlayan **resmi tatiller, dini bayramlar ve hafta tatili izinden sayılmaz**. Arife günleri ve 28 Ekim yarım gün sayılır. Cumartesi varsayılan olarak iş günüdür (Ayarlar'dan değiştirilebilir). Yarım günlük ve saatlik izinler desteklenir.
- **İzin / rapor kayıtları** — yıllık izin, mazeret, ücretsiz izin, rapor, babalık, evlilik, ölüm, doğum izni, devamsızlık; kendi türlerinizi ekleyebilirsiniz. Onay durumu (onaylandı / bekliyor / iptal).
- **Puantaj** — aylık cetvel; izinler, raporlar ve tatiller kendiliğinden işlenir. Devamsızlık, fazla mesai, tatilde çalışma hücreye tıklanarak girilir. Ay özeti ve "ücrete esas gün" hesaplanır.
- **Raporlar** — aylık izin/rapor raporu, yıllık izin özeti (devreden + hak edilen − kullanılan = kalan).
- **Belgeler** — yıllık ücretli izin kayıt belgesi, izin formu, puantaj cetveli; yazdırılabilir ya da PDF olarak kaydedilebilir.
- **Excel** — mevcut izin takip dosyanızı içe aktarır; bütün tabloları Excel'e dışa aktarır.
- **Resmi tatiller** — sabit tatiller her yıl için hazırdır; dini bayramlar 2027 sonuna kadar tanımlıdır. Sonraki yıllar için bayramın ilk gününü girmeniz yeterlidir, diğer günleri uygulama ekler. İdari izin gibi özel günler eklenebilir.

| İzin formu: tatiller düşülerek gün hesabı | Puantaj |
| --- | --- |
| ![İzin formu](docs/ekran-izin-formu.png) | ![Puantaj](docs/ekran-puantaj.png) |

## Kurulum

Kurulum dosyaları bu deponun **Actions** sekmesinde, son başarılı "Derle ve paketle" çalışmasının altındaki **Artifacts** bölümünden indirilir (`MyWorkday-Windows`, `MyWorkday-macOS`). Sürüm etiketi (`v1.0.0` gibi) atıldığında aynı dosyalar **Releases** sayfasına da eklenir.

### Windows

> Adım adım, ayrıntılı anlatım için: **[Windows Kurulum Kılavuzu (PDF)](docs/MyWorkday-Windows-Kurulum-Kilavuzu.pdf)**

1. `MyWorkday-Kurulum-…-windows.exe` dosyasını çalıştırın.
2. Uygulama imzalı olmadığı için Windows şu uyarıyı gösterebilir: "Windows bilgisayarınızı korudu". **Ek bilgi → Yine de çalıştır**.
3. Kurulum sihirbazını tamamlayın. "Sadece benim için" seçeneğiyle kurulumda yönetici yetkisi gerekmez.

### macOS (Apple Silicon ve Intel)

1. `MyWorkday-…-mac.dmg` dosyasını açın, MyWorkday'i **Uygulamalar** klasörüne sürükleyin.
2. Uygulama Apple tarafından onaylı (notarize) olmadığı için ilk açılışta engellenir. **Sistem Ayarları → Gizlilik ve Güvenlik** bölümünün altındaki **Yine de Aç** düğmesine basın. (Eski macOS sürümlerinde: uygulamaya sağ tıklayıp **Aç**.)

## Excel dosyanızı aktarma

**Özet** ekranında ya da **Ayarlar → Veri** bölümünde **Excel'den içe aktar**'a basın ve dosyanızı seçin. Uygulama `Personel`, `İzin Kayıtları` ve `Resmi Tatiller` sayfalarını okur, kaydetmeden önce bir önizleme gösterir. Excel dosyanız değiştirilmez.

- "4 SAAT", "YARIM GÜN", "1,5 GÜN" gibi yazıyla girilmiş süreler tanınır.
- Tür sütunu boş olan kayıtlar yıllık izin sayılır; açıklamadan anlaşılanlar (babalık, hastane vb.) ilgili türe atanır. Önizlemede satır satır değiştirebilirsiniz.
- Excel'deki gün sayısı uygulamanın hesabından farklıysa satır işaretlenir. Excel'deki sayıyı koruyabilir ya da **Yeniden hesapla** ile tatiller düşülmüş sayıyı kullanabilirsiniz.
- Aynı dosyayı ikinci kez aktarırsanız daha önce eklenen personel ve kayıtlar yinelenmez.

## Veriler nerede, nasıl yedeklenir?

| | Veri dosyası |
| --- | --- |
| Windows | `%APPDATA%\MyWorkday\myworkday.db` |
| macOS | `~/Library/Application Support/MyWorkday/myworkday.db` |

- Dosyanın tam yolu **Ayarlar → Veri** bölümünde yazar; **Klasörde göster** ile açılır.
- Uygulama her gün ilk açılışta kendiliğinden yedek alır ve son 14 yedeği aynı klasördeki `yedekler` klasöründe saklar.
- **Ayarlar → Yedek al** ile istediğiniz yere (USB bellek, ağ klasörü) tek dosyalık yedek alabilir, **Geri yükle** ile geri dönebilirsiniz. Başka bir bilgisayara taşımak için de bu yeterlidir.
- Program kaldırıldığında veri dosyası silinmez.

## Bilmeniz gerekenler

- Uygulama bir hesaplama aracıdır, hukuki danışmanlık değildir. Toplu iş sözleşmesi, özel sözleşme hükümleri ya da tartışmalı durumlar için mali müşavirinize / hukuk danışmanınıza danışın.
- Puantajdaki **"ücrete esas gün"** genel uygulamaya göre hesaplanan bir ön değerdir (eksiksiz ayda 30; eksik gün ya da ay içinde giriş/çıkış varsa takvim günü üzerinden). Bordro ve SGK bildirimi öncesinde kontrol edin.
- Dini bayram tarihleri 2028 ve sonrası için resmi takvim açıklandıkça **Resmi Tatiller** ekranından eklenmelidir; eksik yıllar için uygulama uyarı verir.
- İzin, hak edilmeden kullanılırsa bakiye eksiye düşer ("avans izin") ve bir sonraki hak edişten mahsup edilir.

## Geliştirme

Electron + React + TypeScript; veriler Electron'la gelen yerleşik SQLite ile saklanır (derlenmesi gereken yerel modül yoktur).

```bash
npm install
npm run dev        # geliştirme modunda çalıştır
npm test           # hesaplama motoru testleri
npm run e2e        # uygulamayı gerçek Electron penceresinde uçtan uca dener
npm run dist:win   # Windows kurulum dosyası (release/)
npm run dist:mac   # macOS .dmg (release/) — macOS üzerinde çalıştırılmalıdır
```

- `src/shared/` — hesaplama motoru: hak ediş (`entitlement.ts`), gün sayımı (`leave.ts`), tatiller (`holidays.ts`), puantaj (`timesheet.ts`), Excel içe aktarma kuralları (`importer.ts`).
- `src/main/` — Electron ana süreci: veri dosyası, Excel okuma/yazma, yedekleme.
- `src/renderer/` — arayüz.
- `tests/`, `e2e/` — testler. Test verileri tamamen uydurmadır.

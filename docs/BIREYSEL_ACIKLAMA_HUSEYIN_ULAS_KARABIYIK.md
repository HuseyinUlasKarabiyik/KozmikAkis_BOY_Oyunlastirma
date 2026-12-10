# Bireysel Açıklama (En Fazla 1 Sayfa)

**Öğrenci Adı Soyadı:** Hüseyin Ulaş Karabıyık  
**Öğrenci Numarası:** 100224036  
**Katkı Oranı:** %51  
**Proje:** Kozmik Akış — BOY Yapay Zekâ Destekli Oyunlaştırılmış Alıştırma Sistemi  

## 1. Projeye Kendi Katkım
Projenin uçtan uca teknik mimarisini, arka yüz (Node.js, TypeScript, Express, WebSocket, yerleşik SQLite) altyapısını, adaptif alıştırma motorunu (`adaptiveEngine.ts`), Türkçe kök bulma + TF-IDF + Kosinüs Benzerliği tabanlı NLP Takımyıldızı destek sistemini (`constellationNlp.ts`) ve boşluk doldurma/açık uçlu değerlendirme motorunu (`textEvaluator.ts`) geliştirdim. Ayrıca her öğretmenin kendi YZ API anahtarını AES-256-GCM ile şifreli saklamasını, e-posta onaylı öğretmen kayıt güvenliğini (`mailer.ts`), Web + Linux/Windows Masaüstü (Tauri v2) + Android (Capacitor) çoklu platform paketleme yapısını, GitHub Actions CI iş akışını (`.github/workflows/build-all.yml`) ve 16 aşamalı uçtan uca otomatik test paketini (`e2e.test.ts`) oluşturdum.

## 2. Çözdüğüm Somut Bir Sorun
Linux masaüstü uygulaması (`Tauri v2`) ilk kez derlendiğinde uygulama penceresi gömülü arayüzü açmak yerine `Could not connect to localhost: Connection refused` hatası verdi. İnceleme sonucunda `Cargo.toml` içinde Tauri'nin `custom-protocol` özelliğinin aktif edilmediği ve bu nedenle derlenen dosyanın hâlâ geliştirme sunucusuna (`localhost:5173`) bağlanmaya çalıştığı tespit edildi. Ayrıca Tauri v2'de API isteklerinin doğru sunucuya gitmesi için `api.ts` içinde `__TAURI_INTERNALS__` algılaması eklendi, `custom-protocol` aktifleştirildi ve GitHub Actions Android derlemesinde eski `sdkmanager tools` paketinden kaynaklanan hata da pre-installed `$ANDROID_HOME` kullanılarak giderildi.

## 3. Bir Pedagojik Kararın Gerekçesi
Adaptif soru seçme motorunu (`adaptiveEngine.ts`) oyunlaştırma servisinden (`gamificationService.ts`) bilinçli olarak ayrı tasarladık. Ayrıca aynı soruyu tekrar çözüp doğru yanıtlamak (`is_repeat_question = 1`) ile aynı kazanımda farklı bir soruda başarı göstermek veritabanında ayrı izlendi; tek bir doğru yanıt kazanım hâkimiyeti (`mastered`) sayılmadı. Bunun pedagojik gerekçesi, öğrencinin yalnızca şık konumunu ya da soru metnini ezberleyerek ustalık kazanmasını önlemek ve kavramı farklı bağlamlara transfer edebilmesini ölçmektir.

# Proje Raporu Taslağı (En Fazla 5 Sayfa)
**Ders:** Bilgisayar Eğitiminde Öğretim Yöntemleri (BOY)  
**Proje Adı:** Kozmik Akış — Yapay Zekâ Destekli Oyunlaştırılmış Alıştırma Sistemi  
**Grup Üyeleri:** Hüseyin Ulaş Karabıyık (`100224036` — %51) · İraz Hazal İlik (`100224008` — %49)

---

## 1. Sistem İşleyişi ve Teknoloji Seçimi
Yıldız Akışı / Kozmik Akış, öğretmenin (*Akış Muhafızı*) sınıf kanalları açıp konu/kazanım, ders dosyası ve kaynak belirleyebildiği, yapay zekâ desteğiyle 4 farklı formatta (çoktan seçmeli, doğru/yanlış, boşluk doldurma, açık uçlu) soru üretip onaylayabildiği, öğrencilerin (*Yıldız Yolcusu*) yalnızca onaylı sorularla adaptif biçimde alıştırma yaptığı çoklu platform bir uygulamadır.

- **Mimari ve Teknoloji:** Backend tarafında Node.js + TypeScript + Express + WebSocket (`ws`) ve Node.js yerleşik SQLite (`node:sqlite`) kullanılmıştır. Frontend tarafında React + TypeScript + Vite + Tailwind CSS ile **Web**, Tauri v2 ile **Masaüstü (Desktop)** ve Capacitor ile **Android** hedefleri tek ortak kod tabanından beslenmektedir.
- **Çalıştırma ve Devredilebilirlik Etkisi:** Harici veritabanı sunucusu gerektirmeyen yerel SQLite dosyası ve ücretsiz/açık kaynak yığın sayesinde ürün başka bir bilgisayara kolayca taşınabilir ve sonraki dönemlerde yeni kanallar açılarak sürdürülebilir.

---

## 2. Adaptif Soru Seçme ve İlerleme Kuralları (Oyunlaştırmadan Ayrı)
Öğrenciye göre alıştırma seçimi (öğrenme gereksinimine göre yönlendirme) ile oyunlaştırma (sürecin oyun öğeleriyle düzenlenmesi) mimari ve pedagojik olarak ayrılmıştır (`adaptiveEngine.ts` ve `gamificationService.ts`):

1. **Onay Kapısı:** Öğrenci uç noktaları yalnızca `status = 'approved'` olan soruları işler; taslak veya reddedilmiş sorular kesinlikle görünmez.
2. **Ustalık (Mastery) Kuralı:** Tek bir doğru yanıt konuya hâkimiyet sayılmaz. Bir kazanımda *Ustalık (`mastered`)* için en az **2 farklı onaylı soruda** doğru yanıt, kazanım genelinde **≥ %65 doğruluk** ve **son denemenin doğru olması** şartı aranır.
3. **Aynı Soru vs. Yeni Soru Ayrımı:** Veritabanında `is_repeat_question` alanı tutulur. Aynı soruyu tekrar çözüp doğru yapmak "hatırlama", yeni bir sorudaki başarı "kazanım başarısı" olarak ayrı raporlanır.
4. **Hata Sonrası Yönlendirme Önceliği:**
   - Öncelik 1 (`needs_remediation`): Son denemede yanlış yapılan kazanım için **aynı soruyu tekrar göstermek yerine farklı bir onaylı soru** önerilir; yanlışta mutlaka kavramsal açıklama sunulur.
   - Öncelik 2 (`in_progress`): Ustalığa ulaşmamış kazanımda görülmemiş yeni soru seçilir.
   - Öncelik 3 (`not_started`): Yeni kazanım Tanım → Sınıflandırma → Senaryo sırasıyla başlatılır.
   - Öncelik 4 (`mastered`): Kalıcılık için en az çözülmüş onaylı soru ile pekiştirme yapılır.

---

## 3. Oyunlaştırma Tasarımı, Oyuncu Tipi Modeli ve Risk Önlemleri
Sistemde özgün *Kozmik Akış (holografik sistem penceresi)* teması estetik bir bütünlük ve anlatı çerçevesi sunar.

### 3.1. Oyuncu Tipi Modeli: Marczewski Hexad
Kullanıcılar değişmez sabit tiplere ayrılmadan, farklı motivasyon eğilimlerine çoklu katılım yolları sunulmuştur:
- **Achiever (Başarıcı):** Kazanım ustalık haritası, farklı sorularda ustalaşma ve *Kazanım Hâkimi / Kozmik Bilge* Hikayeleri.
- **Socialiser & Philanthropist (Sosyal / Yardımsever):** Kanal içi Ekip (*Nebula*) kurma ve her bireysel alıştırmanın ortak 300 XP Nebula hedefine katkı sağlaması.
- **Free Spirit (Özgür Ruh):** 7 farklı bonuslu Hikaye arasından en fazla 3 tanesini aktif olarak kuşanma (kişisel strateji/loadout) ve konu seçme esnekliği.
- **Player (Oyuncu):** Jeton ekonomisi (ipucu açma), seviye/XP ilerlemesi ve isteğe bağlı 1v1 / Ekip kapışmaları.

### 3.2. Yanlış Yanıt, Yeniden Deneme ve Hikaye Bonusları
- Yanlış yanıtta puan veya jeton silinmez; deneme çabası için küçük XP (+4 XP) ve kavramsal açıklama verilir.
- *Yılmaz Yıldız Yolcusu* Hikayesi, hata yapılan bir kazanımda farklı bir soruyu doğru çözen öğrenciyi ödüllendirir ve sonraki toparlanmalarda ek XP kalkanı sağlar.

### 3.3. Tasarım Riskleri ve Alınan Önlemler
- **Aşırı Rekabet ve Dışlanma Riski:** Kapışmalar tamamen isteğe bağlıdır; ana ilerleme bireysel ustalığa ve işbirlikçi ekip hedeflerine dayanır. Kaybeden taraf da öğrenme XP'si alır ve tüm soru açıklamalarını görür.
- **Yalnızca Ödül İçin Katılım (Rastgele Tıklama):** 1.5 saniyenin altındaki çok hızlı yanıtlarda ödül bonusu kısıtlanır; tekrar soruları düşük ödül verir; jetonu biten öğrenci ipucundan mahrum kalmaz (ücretsiz pedagojik destek devreye girer).

---

## 4. Yapay Zekâ Kullanımı ve Veri Gizliliği
- **Kullanılan Araçlar:** Geliştirme sürecinde Google Antigravity; ürün içinde ise öğretmenin kaynak metninden soru üretmesi için Google Gemini API (veya OpenAI uyumlu API + anahtarsız demo üretici) kullanılmıştır.
- **YZ Önerisini Değerlendirme Örnekleri (2 Örnek):**
  1. *Kabul ve Düzenleme Örneği:* YZ'nin önerdiği çoklu platform yapısında tek React arayüzünün Tauri (Masaüstü) ve Capacitor (Android) ile paketlenmesi kabul edildi; ancak istemciye gömülü sabit `localhost` URL'si mobil cihazlarda çalışmayacağı için giriş ekranına ayarlanabilir Sunucu Adresi özelliği eklendi.
  2. *Reddetme / Düzeltme Örneği:* İlk taslakta yanlış yanıt sonrası öğrencinin jeton kaybetmesi ve aynı sorunun hemen tekrar sorulması yaklaşımı pedagojik açıdan reddedildi; bunun yerine cezasız geri bildirim ve aynı kazanımdan farklı soru önerme kuralı uygulandı.
- **Gizlilik ve Veri Akışı:** API anahtarları yalnızca `backend/.env` içindedir ve teslim paketine dahil edilmez. YZ servisine yalnızca öğretmenin seçtiği konu, kazanım ve kaynak metni gider; öğrenci kimlik bilgileri veya yanıtları aktarılmaz. Denemelerde yalnızca test hesapları kullanılır.

---

## 5. Kullanıcı Denemesi, Düzeltmeler ve Bilinen Sınırlılıklar
- **Otomatik Doğrulama:** 10 aşamalı uçtan uca test (`backend/src/tests/e2e.test.ts`) ile onaysız sorunun engellenmesi, hatalı sorunun reddedilmesi, adaptif farklı soru yönlendirmesi ve yeniden girişte ilerlemenin korunması doğrulanmıştır.
- **Kullanıcı Denemesi (Grup Dışından En Az 3 Kişi):** *(Deneme tamamlandığında `docs/KULLANICI_DENEMESI_PROTOKOLU.md` tablosundaki önce–sonra bulguları buraya özetlenecektir.)*
- **Bilinen Sınırlılıklar:** İlk sürümde açık uçlu soru değerlendirmesi yoktur (çoktan seçmeli odaklıdır); PDF/DOCX dosyalarından karmaşık tablo çıkarma yerine düz metin / `.txt` / `.md` kaynakları en yüksek doğruluğu verir; Android APK derlemesi için Android Studio / JDK 17+ ortamı gerekir.

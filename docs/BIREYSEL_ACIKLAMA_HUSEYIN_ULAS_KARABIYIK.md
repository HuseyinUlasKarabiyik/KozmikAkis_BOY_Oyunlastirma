# Bireysel Açıklama (En Fazla 1 Sayfa)

**Öğrenci Adı Soyadı:** Hüseyin Ulaş Karabıyık  
**Öğrenci Numarası:** 100224036  
**Katkı Oranı:** %100 (Bireysel Proje)  
**Proje:** Kozmik Akış — BOY Yapay Zekâ Destekli Oyunlaştırılmış Alıştırma Sistemi  

## 1. Projeye Kendi Katkım
Bu projeyi pedagojik tasarım, içerik doğrulaması, oyunlaştırma kurgusu, yazılım geliştirme, çoklu platform paketleme ve test süreçlerinin tamamıyla tek başıma geliştirdim. Adaptif öğrenme motorunu (`adaptiveEngine.ts`), Marczewski Hexad modeline dayalı oyunlaştırma yapısını (7 bonuslu Hikaye, Türkçe kök bulma + TF-IDF + Kosinüs Benzerliği tabanlı 6 Takımyıldızı, Senaryo Arası Sponsor Seçimi ve Yıldız Mührü), 3 BOY konusuna ait 6 kazanım ve 5 farklı formattaki (çoktan seçmeli, doğru/yanlış, boşluk doldurma, açık uçlu, belge teslimli) soruları oluşturdum. Ayrıca Classroom tarzı dosya paylaşımını, öğretmen onay kapısını, her öğretmene özel AES-256-GCM şifreli YZ API anahtarı yönetimini, e-posta onaylı öğretmen kaydını, Web + Linux/Windows (Tauri v2) + Android (Capacitor) derleme altyapısını ve 16 aşamalı otomatik doğrulama testlerini (`e2e.test.ts`) tamamladım.

## 2. Çözdüğüm Somut Bir Sorun
İlk sürümde yalnızca çoktan seçmeli sorularla öğrencinin kendi cümleleriyle senaryo yorumlama veya ders planı/akış şeması gibi belge üretme becerileri yeterince ölçülemiyordu; ayrıca YZ ile üretilen taslakların kapsam dışı ya da hatalı olma riski bulunuyordu. Bu sorunu çözmek için hem tüm YZ çıktılarını zorunlu `draft` durumunda kilitleyip yalnızca öğretmen onaylı (`approved`) soruların öğrenciye açılmasını sağladım, hem de Türkçe NLP rubriğiyle değerlendirilen boşluk doldurma/açık uçlu sorular (`textEvaluator.ts`) ile öğretmen inceleme kuyruğuna düşen belge teslimli soru (`file_upload`) formatını ekledim.

## 3. Bir Pedagojik Kararın Gerekçesi
Adaptif soru yönlendirmesini oyunlaştırma katmanından ayrı kurguladım; tek bir doğru yanıtı kazanım hâkimiyeti (`mastered`) saymayarak en az 2 farklı onaylı soruda başarı ve ≥%65 doğruluk şartı koydum. Aynı zamanda aşırı rekabet ve dışlanma riskini önlemek için kapışmaları isteğe bağlı tuttum, yanlış yanıtta puan silme yerine açıklayıcı geri bildirim + aynı kazanımdan farklı soru önerisi sundum ve jetonu biten öğrenciye ücretsiz ipucu desteği ekledim. Böylece ezber yerine kavramsal transferi ölçen ve düşük öz-yeterlikli öğrencileri sistemde tutan kapsayıcı bir tasarım oluşturdum.

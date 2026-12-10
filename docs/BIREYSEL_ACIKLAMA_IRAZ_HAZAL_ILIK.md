# Bireysel Açıklama (En Fazla 1 Sayfa)

**Öğrenci Adı Soyadı:** İraz Hazal İlik  
**Öğrenci Numarası:** 100224008  
**Katkı Oranı:** %49  
**Proje:** Kozmik Akış — BOY Yapay Zekâ Destekli Oyunlaştırılmış Alıştırma Sistemi  

## 1. Projeye Kendi Katkım
Projenin pedagojik çerçevesini, BOY dersinin 3 ana konusuna ait 6 kazanımın ve ders kaynaklarının yapılandırılmasını, 5 farklı formattaki (çoktan seçmeli, doğru/yanlış, boşluk doldurma, açık uçlu, belge teslimli) soru ve açıklayıcı geri bildirim içeriklerinin kavramsal doğruluğunu üstlendim (`seed.ts`). Marczewski Hexad oyuncu eğilimlerine dayalı 7 bonuslu Hikaye, 6 Takımyıldızı, Senaryo Arası Sponsor Seçimi ve Yıldız Mührü mekaniklerini pedagojik risk önlemleriyle birlikte tasarladım (`gamificationService.ts`). Ayrıca holografik sistem penceresi arayüzünün kullanıcı deneyimini, öğretmen/öğrenci panellerini (`DokkaebiDashboard.tsx`, `IncarnationDashboard.tsx`, `ClassroomMaterials.tsx`), kullanılabilirlik denemesi protokolünü ve proje dokümantasyonunu (`PROJE_RAPORU_TASLAK.md`, `kullanımKlavuzu.txt`) hazırladım.

## 2. Çözdüğüm Somut Bir Sorun
İlk tasarım aşamasında sistem yalnızca çoktan seçmeli sorularla sınırlıydı ve öğretmenin öğrencilerden ders planı ya da akış şeması gibi belge/dosya isteyip geri bildirim verebileceği bir yapı yoktu. Bu eksiklik gerçek sınıf ortamında uygulama düzeyindeki kazanımların ölçülmesini kısıtlıyordu. Bunu çözmek için hem Classroom tarzı **Sınıf Dosyaları** paylaşım/teslim alanını hem de doğrudan konu/kazanım içine eklenebilen **Belge Teslimli Soru (`file_upload`)** formatı ile öğretmen inceleme kuyruğunu arayüze ve iş akışına entegre ettik.

## 3. Bir Pedagojik Kararın Gerekçesi
Oyunlaştırma tasarımında yanlış yanıt veren öğrencinin puanını veya jetonunu silmeme, kapışmaları tamamen isteğe bağlı tutma ve jetonu biten öğrenciye ücretsiz ipucu desteği sunma kararını aldık. Bunun pedagojik gerekçesi, aşırı rekabetin ve cezalandırıcı mekaniklerin düşük öz-yeterliğe sahip öğrencileri sistemden dışlama riskini ortadan kaldırmaktır. Yanlış yanıt bir ceza değil, açıklayıcı geri bildirimle öğrenme fırsatı olarak kurgulandı; hatta hata sonrası farklı bir soruda toparlanan öğrenci *Yılmaz Yıldız Yolcusu* Hikayesi ve *Pes Etmeyen Yıldız Kalkanı* Takımyıldızı ile ödüllendirildi.

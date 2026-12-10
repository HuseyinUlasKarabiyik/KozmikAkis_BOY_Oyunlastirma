# Bireysel Açıklama (En Fazla 1 Sayfa)

**Öğrenci Adı Soyadı:** İraz Hazal İlik  
**Öğrenci Numarası:** 100224008  
**Katkı Oranı:** %49  
**Proje:** Kozmik Akış — BOY Yapay Zekâ Destekli Oyunlaştırılmış Alıştırma Sistemi  

## 1. Projeye Kendi Katkım
Projenin **oyunlaştırma pedagojisini, motivasyon kuramını ve kullanıcı deneyimini** tasarladım. Marczewski Hexad oyuncu eğilimleri modeli doğrultusunda kullanıcıları sabit tiplere hapsetmeden farklı katılım yolları sunan 7 bonuslu Hikaye, 6 Takımyıldızı, Senaryo Arası Sponsor Seçimi ve Yıldız Mührü mekaniklerini her birinin karşıladığı öğrenme/katılım ihtiyacıyla birlikte yapılandırdım (`gamificationService.ts`). Biçimlendirici Değerlendirme, Geri Bildirim ve Oyunlaştırma (Konu 3) sorularının kavramsal doğruluğunu, belge teslimli soru (`file_upload`) ve Classroom dosya paylaşım akışını (`ClassroomMaterials.tsx`), öğretmen/öğrenci panel arayüzlerini (`DokkaebiDashboard.tsx`, `IncarnationDashboard.tsx`), kullanıcı denemesi protokolünü ve proje raporunu hazırladım.

## 2. Çözdüğüm Somut Bir Sorun
Oyunlaştırılmış alıştırma tasarımlarında sık görülen iki pedagojik riskle karşılaştık: (1) öğrencilerin yalnızca hızlı puan toplamak için soruları okumadan rastgele tıklaması, (2) yanlış yanıtta puan kaybetme veya zorunlu rekabet nedeniyle düşük öz-yeterlikli öğrencilerin sistemden kopması. Bu sorunları çözmek için 1.5 saniyenin altındaki acele yanıtlarda ödül bonusunu kısıtlayan kuralı, jetonu biten öğrenciye ücretsiz ipucu desteğini, isteğe bağlı kapışma yapısını ve hata sonrası farklı soruda başarıyı ödüllendiren *Yılmaz Yıldız Yolcusu* Hikayesini sisteme yerleştirdik.

## 3. Bir Pedagojik Kararın Gerekçesi
Kapışma (1v1 ve Ekip vs Ekip) mekaniklerini zorunlu ana ilerleme koşulu yapmak yerine tamamen isteğe bağlı kurguladık; ana öğrenme akışını bireysel kazanım ustalığına ve 300 XP'lik işbirlikçi ekip hedeflerine bağladık. Ayrıca kapışma sonunda kaybeden tarafa da katılım/öğrenme XP'si ve tüm soruların kavramsal açıklamalarını sunduk. Bunun pedagojik gerekçesi, aşırı rekabetin ve dışlanma riskinin önüne geçerek hem rekabetten hoşlanan hem de işbirliği veya bireysel ustalıkla motive olan öğrencileri aynı öğrenme ortamında kapsayabilmektir.

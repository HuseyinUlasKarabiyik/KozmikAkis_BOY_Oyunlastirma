# Bireysel Açıklama (En Fazla 1 Sayfa)

**Öğrenci Adı Soyadı:** Hüseyin Ulaş Karabıyık  
**Öğrenci Numarası:** 100224036  
**Katkı Oranı:** %51  
**Proje:** Kozmik Akış — BOY Yapay Zekâ Destekli Oyunlaştırılmış Alıştırma Sistemi  

## 1. Projeye Kendi Katkım
Projenin **adaptif öğrenme ve biçimlendirici değerlendirme pedagojisini** tasarladım ve uyguladım. Bu kapsamda kazanım hâkimiyeti (*mastery*) ölçütlerini, aynı soruyu ezberleme (`is_repeat_question`) ile yeni soruda transfer başarısının ayrılmasını, yanlış yanıt sonrası açıklayıcı geri bildirim + aynı kazanımdan farklı onaylı soru yönlendirmesini (`adaptiveEngine.ts`) kurguladım. Öğretim Stratejileri (Konu 1) ve Programlama Öğretimi / Bilişimsel Düşünme (Konu 2) konularının soru, açıklama ve açık uçlu/boşluk doldurma NLP rubrik doğrulamasını üstlendim (`textEvaluator.ts`, `constellationNlp.ts`). Teknik tarafta ise arka yüz mimarisini, öğretmen onay kapısını, kişi bazlı şifreli YZ API güvenliğini, e-posta onaylı öğretmen kaydını, çoklu platform (Web, Masaüstü, Android) derleme altyapısını ve 16 aşamalı doğrulama testlerini (`e2e.test.ts`) geliştirdim.

## 2. Çözdüğüm Somut Bir Sorun
YZ destekli soru üretiminde ham taslakların kavramsal hata veya kapsam dışı içerik barındırma riski vardı; ayrıca ilk sürümde yalnızca çoktan seçmeli sorularla öğrencinin kendi cümleleriyle senaryo yorumlama becerisi yeterince ölçülemiyordu. Bunu çözmek için hem tüm YZ çıktılarını zorunlu olarak `draft` (onay bekliyor) durumunda kilitleyen ve öğrenci uç noktalarında yalnızca `approved` soruları döndüren bir onay kapısı kurduk, hem de Türkçe kök bulma ve anahtar kavram rubriğiyle çalışan boşluk doldurma/açık uçlu değerlendirme motorunu (`textEvaluator.ts`) sisteme ekledik.

## 3. Bir Pedagojik Kararın Gerekçesi
Adaptif alıştırma yönlendirmesini oyunlaştırma katmanından bilinçli olarak ayrı tasarladık ve tek bir doğru yanıtı kazanım hâkimiyeti kabul etmedik (en az 2 farklı onaylı soruda başarı + ≥%65 doğruluk + son denemenin doğru olması şartı). Pedagojik gerekçemiz, biçimlendirici değerlendirmede yüzeysel hatırlama (aynı sorunun şıkkını ezberleme) ile gerçek kavramsal transferi birbirinden ayırmak ve öğrencinin zorlandığı kazanımda mutlaka farklı bir bağlamla yeniden çalışma fırsatı bulmasını sağlamaktır.

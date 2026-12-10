import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { getDb, closeDb } from './database';

export function seedDatabase(): void {
  const db = getDb();

  // 1. Hikayeler (ORV Stories / Bonuslu Rozetler)
  const stories = [
    {
      code: 'FIRST_SPARK',
      name: 'İlk Kıvılcım',
      grade: 'Tarihi',
      description: 'Yıldız Akışında ilk onaylı soruyu doğru yanıtlayarak yolculuğuna başladın.',
      condition_description: 'En az 1 farklı onaylı soruyu doğru yanıtla.',
      bonus_type: 'coin_boost',
      bonus_value: 0.1,
      icon: 'sparkles',
      pedagogical_need: 'Başlangıç motivasyonu ve ilk başarı deneyimi (Achiever / Player)',
    },
    {
      code: 'RESILIENT_INCARNATION',
      name: 'Yılmaz Yıldız Yolcusu',
      grade: 'Efsanevi',
      description: 'Hata yaptıktan sonra pes etmeyip aynı kazanımda farklı bir soruyu doğru çözdün.',
      condition_description: 'Yanlış yanıt verdiğin bir kazanımda, farklı bir onaylı soruyu doğru çöz.',
      bonus_type: 'retry_shield',
      bonus_value: 10,
      icon: 'shield',
      pedagogical_need: 'Hata sonrası toparlanma ve yeniden deneme direnci (Gelişim Odaklı Zihniyet)',
    },
    {
      code: 'SCENARIO_ARCHITECT',
      name: 'Senaryo Çözümleyici',
      grade: 'Efsanevi',
      description: 'Yalnızca ezber değil; sınıf içi uygulama senaryolarını başarıyla yorumladın.',
      condition_description: 'En az 3 farklı senaryo yorumlama sorusunu doğru yanıtla.',
      bonus_type: 'hint_discount',
      bonus_value: 0.5,
      icon: 'compass',
      pedagogical_need: 'Üst düzey bilişsel transfer ve uygulama becerisi (Free Spirit / Achiever)',
    },
    {
      code: 'OUTCOME_SOVEREIGN',
      name: 'Kazanım Hâkimi',
      grade: 'Efsanevi',
      description: 'Tek bir doğruyla yetinmedin; farklı sorularla bir kazanımda tam ustalığa ulaştın.',
      condition_description: 'En az 1 kazanımda Ustalık (Mastered) seviyesine ulaş.',
      bonus_type: 'xp_boost',
      bonus_value: 0.2,
      icon: 'crown',
      pedagogical_need: 'Derin öğrenme ve ustalık standardı (Achiever)',
    },
    {
      code: 'NEBULA_BOND',
      name: 'Nebula Bağı',
      grade: 'Tarihi',
      description: 'Yalnız yürümek yerine bir Ekip (Nebula) ile güçlerini birleştirdin.',
      condition_description: 'Bir ekip kur veya mevcut bir ekibe katıl.',
      bonus_type: 'team_boost',
      bonus_value: 0.25,
      icon: 'users',
      pedagogical_need: 'İşbirlikçi öğrenme ve topluluk aidiyeti (Socialiser / Philanthropist)',
    },
    {
      code: 'STAR_STREAM_DUELIST',
      name: 'Yıldız Akışı Düellocusu',
      grade: 'Tarihi',
      description: 'İsteğe bağlı bir bilgi kapışmasını tamamlayarak bilgini sınadın.',
      condition_description: 'En az 1 bireysel (1v1) kapışma tamamla.',
      bonus_type: 'coin_boost',
      bonus_value: 0.15,
      icon: 'swords',
      pedagogical_need: 'Sağlıklı ve isteğe bağlı meydan okuma (Player / Socialiser)',
    },
    {
      code: 'OMNISCIENT_SCHOLAR',
      name: 'Kozmik Bilge',
      grade: 'Mitolojik',
      description: 'Birden fazla kazanımda tam ustalık göstererek Kozmik Akışta efsaneleştin.',
      condition_description: 'En az 3 farklı kazanımda Ustalık (Mastered) seviyesine ulaş.',
      bonus_type: 'xp_boost',
      bonus_value: 0.3,
      icon: 'book-open',
      pedagogical_need: 'Uzun vadeli sürdürülebilir ustalık ve içsel motivasyon',
    },
  ];

  const insertStory = db.prepare(`
    INSERT OR IGNORE INTO stories (
      code, name, grade, description, condition_description,
      bonus_type, bonus_value, icon, pedagogical_need
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const s of stories) {
    insertStory.run(
      s.code,
      s.name,
      s.grade,
      s.description,
      s.condition_description,
      s.bonus_type,
      s.bonus_value,
      s.icon,
      s.pedagogical_need
    );
  }

  // 2. Test Hesapları (Gerçek öğrenci verisi yerine test hesapları)
  const existingChannel = db.prepare('SELECT id FROM channels WHERE join_code = ?').get('BOY-2026');
  if (existingChannel) {
    console.log('[Seed] Başlangıç verileri zaten mevcut, tekrar eklenmedi.');
    return;
  }

  const hash = bcrypt.hashSync('demo123', 10);
  const insertUser = db.prepare(
    'INSERT INTO users (username, display_name, password_hash, role, title, coins, xp, level) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );

  const dokkaebiId = Number(
    insertUser.run('muhafiz_ayaz', 'Muhafız Ayaz (Öğretmen)', hash, 'dokkaebi', 'Baş Akış Muhafızı', 999, 500, 6).lastInsertRowid
  );
  const dokjaId = Number(
    insertUser.run('yolcu_deniz', 'Deniz Aksoy (Test Öğrenci)', hash, 'incarnation', 'Kozmik Akış Yolcusu', 120, 40, 1).lastInsertRowid
  );
  const joonghyukId = Number(
    insertUser.run('yolcu_kerem', 'Kerem Yılmaz (Test Öğrenci)', hash, 'incarnation', 'Senaryo Kaşifi', 140, 75, 1).lastInsertRowid
  );
  const sooyoungId = Number(
    insertUser.run('yolcu_elif', 'Elif Kaya (Test Öğrenci)', hash, 'incarnation', 'Algoritma Gezgini', 110, 50, 1).lastInsertRowid
  );

  // 3. Varsayılan Kanal (Sınıf)
  const channelId = Number(
    db
      .prepare('INSERT INTO channels (name, description, join_code, dokkaebi_id) VALUES (?, ?, ?, ?)')
      .run(
        'BOY-101: Bilgisayar Eğitiminde Öğretim Yöntemleri',
        'Bilgisayar ve Öğretim Teknolojileri Eğitimi (BÖTE) dersi için YZ destekli adaptif ve oyunlaştırılmış alıştırma kanalı.',
        'BOY-2026',
        dokkaebiId
      ).lastInsertRowid
  );

  const joinStmt = db.prepare('INSERT OR IGNORE INTO channel_members (channel_id, user_id) VALUES (?, ?)');
  joinStmt.run(channelId, dokjaId);
  joinStmt.run(channelId, joonghyukId);
  joinStmt.run(channelId, sooyoungId);

  // 4. Konular (3 Ana Senaryo) ve 6 Kazanım
  const insertTopic = db.prepare(
    'INSERT INTO topics (channel_id, title, description, scenario_type, order_index) VALUES (?, ?, ?, ?, ?)'
  );
  const insertOutcome = db.prepare(
    'INSERT INTO learning_outcomes (topic_id, code, description) VALUES (?, ?, ?)'
  );

  const t1 = Number(
    insertTopic.run(
      channelId,
      'Öğretim Stratejileri ve Bilişimde Yöntem Seçimi',
      'Sunuş, buluş, araştırma-inceleme stratejileri ile gösterip yaptırma ve problem tabanlı öğrenme yöntemlerinin bilgisayar eğitiminde kullanımı.',
      'main',
      1
    ).lastInsertRowid
  );
  const o1_1 = Number(
    insertOutcome.run(t1, 'KZN-1.1', 'Öğretim stratejilerini (sunuş, buluş, araştırma-inceleme) ayırt eder ve uygun ders bağlamına göre seçer.').lastInsertRowid
  );
  const o1_2 = Number(
    insertOutcome.run(t1, 'KZN-1.2', 'Bilgisayar laboratuvarında gösterip yaptırma ve problem tabanlı öğrenme yöntemlerini senaryolara uygular.').lastInsertRowid
  );

  const t2 = Number(
    insertTopic.run(
      channelId,
      'Programlama Öğretimi ve Bilişimsel Düşünme',
      'Bilişimsel düşünme bileşenleri, PRIMM yaklaşımı, blok tabanlı geçiş ve işbirlikçi (çiftli) programlama uygulamaları.',
      'main',
      2
    ).lastInsertRowid
  );
  const o2_1 = Number(
    insertOutcome.run(t2, 'KZN-2.1', 'Bilişimsel düşünme bileşenlerini (ayrıştırma, örüntü tanıma, soyutlama, algoritma) örnek durumlarda sınıflandırır.').lastInsertRowid
  );
  const o2_2 = Number(
    insertOutcome.run(t2, 'KZN-2.2', 'PRIMM modeli ve çiftli programlama (pair programming) ilkelerini sınıf içi programlama etkinliklerine uyarlar.').lastInsertRowid
  );

  const t3 = Number(
    insertTopic.run(
      channelId,
      'Biçimlendirici Değerlendirme, Geri Bildirim ve Oyunlaştırma',
      'Öğrenme sürecinde açıklayıcı geri bildirim, adaptif yönlendirme, oyuncu eğilimleri ve oyunlaştırma risklerinin yönetimi.',
      'main',
      3
    ).lastInsertRowid
  );
  const o3_1 = Number(
    insertOutcome.run(t3, 'KZN-3.1', 'Biçimlendirici değerlendirme ile düzey belirleyici değerlendirmeyi ve etkili geri bildirim özelliklerini ayırt eder.').lastInsertRowid
  );
  const o3_2 = Number(
    insertOutcome.run(t3, 'KZN-3.2', 'Oyunlaştırma bileşenlerini pedagojik ihtiyaçlarla ilişkilendirir; aşırı rekabet ve dışlanma risklerine önlem üretir.').lastInsertRowid
  );

  // 5. Öğretmen Kaynak Metinleri
  const insertSource = db.prepare(
    `INSERT INTO sources (channel_id, topic_id, title, content, source_type, created_by) VALUES (?, ?, ?, ?, 'text', ?)`
  );
  insertSource.run(
    channelId,
    t1,
    'Ders Notu 1: Bilişim Eğitiminde Öğretim Stratejileri',
    'Sunuş yoluyla öğretim (Ausubel), ön organize edicilerle kavramsal çerçevenin kısa sürede ve anlamlı biçimde aktarılmasında etkilidir. Buluş yoluyla öğretim (Bruner), öğrencinin örneklerden hareketle ilke ve genellemelere kendisinin ulaşmasını sağlar; öğretmen rehberdir. Araştırma-inceleme stratejisi gerçek yaşam problemlerini bilimsel süreçle çözmeye odaklanır. Bilgisayar laboratuvarında yeni bir yazılım arayüzü veya psikomotor beceri öğretilirken gösterip yaptırma yöntemi (önce öğretmen uygular, sonra öğrenci adım adım yapar) etkilidir.',
    dokkaebiId
  );
  insertSource.run(
    channelId,
    t2,
    'Ders Notu 2: Bilişimsel Düşünme ve PRIMM',
    'Bilişimsel düşünme dört temel bileşenden oluşur: Ayrıştırma (karmaşık problemi küçük parçalara bölme), Örüntü Tanıma (benzerlik ve tekrarları fark etme), Soyutlama (gereksiz ayrıntıları ayıklayıp özü modelleme) ve Algoritma Tasarımı (adım adım çözüm yolu üretme). PRIMM modeli (Predict-Run-Investigate-Modify-Make), programlama öğretiminde öğrencilerin boş ekrandan başlamak yerine önce var olan kodu tahmin edip çalıştırmasını, inceleyip değiştirmesini ve en son kendi programını üretmesini önerir. Çiftli programlamada sürücü (driver) kodu yazar, gezgin (navigator) stratejiyi ve hataları izler; roller düzenli değiştirilir.',
    dokkaebiId
  );
  insertSource.run(
    channelId,
    t3,
    'Ders Notu 3: Geri Bildirim ve Pedagojik Oyunlaştırma',
    'Biçimlendirici değerlendirme süreç içinde öğrenme eksiklerini belirleyip gidermeyi amaçlar; not vermekten çok yönlendirici geri bildirim sunar. Etkili geri bildirim yalnızca doğru/yanlış demekle yetinmez, hatanın nedenini ve nasıl düzeltileceğini açıklar. Oyunlaştırmada Marczewski Hexad modeli farklı oyuncu eğilimlerini (Başarıcı, Sosyal, Yardımsever, Özgür Ruh, Oyuncu) tanımlar; ancak kullanıcıları kalıcı etiketlere hapsetmek yerine birden fazla katılım yolu sunmak gerekir. Aşırı rekabet ve yalnızca dışsal ödül odaklı tasarım, öğrenme motivasyonunu zedeleyebilir.',
    dokkaebiId
  );

  // 6. Onaylı Sorular (Her konu için 6 adet -> toplam 18 ONAYLI soru, min 3x5=15 şartını fazlasıyla karşılar!)
  const insertQ = db.prepare(`
    INSERT INTO questions (
      channel_id, topic_id, outcome_id, question_text, options_json,
      correct_index, explanation, hint, question_type, difficulty,
      status, ai_generated, created_by, reviewed_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const approvedQuestions = [
    // --- KONU 1 (6 Onaylı Soru) ---
    {
      topic_id: t1, outcome_id: o1_1, type: 'definition', diff: 'easy',
      text: 'Ausubel tarafından geliştirilen ve ön organize ediciler yardımıyla kavramlar arası ilişkilerin anlamlı biçimde yapılandırılmasını hedefleyen öğretim stratejisi aşağıdakilerden hangisidir?',
      options: ['Sunuş yoluyla öğretim', 'Buluş yoluyla öğretim', 'Araştırma-inceleme yoluyla öğretim', 'Tamamen serbest keşif'],
      correct: 0,
      explanation: 'Sunuş yoluyla öğretim, kavram ve ilkelerin ön organize edicilerle düzenli, hiyerarşik ve anlamlı biçimde sunulmasını esas alır. Ezber değil anlamlı öğrenme hedefler.',
      hint: 'Ön organize ediciler ve anlamlı öğrenme kavramları hangi stratejiyle özdeşleşmiştir?',
    },
    {
      topic_id: t1, outcome_id: o1_1, type: 'scenario', diff: 'medium',
      text: 'Bir Bilişim Teknolojileri öğretmeni öğrencilerine 5 farklı ağ topolojisi örneği verip aralarındaki avantaj/dezavantajları incelemelerini ve "hangi durumda hangi topoloji seçilir?" ilkesine kendilerinin ulaşmasını istiyor. Bu uygulama hangi stratejiye örnektir?',
      options: ['Sunuş yoluyla öğretim', 'Buluş yoluyla öğretim', 'Düz anlatım', 'Tekrar ve alıştırma'],
      correct: 1,
      explanation: 'Buluş yoluyla öğretimde (Bruner) öğretmen örnek ve örnek olmayan durumları sunar; öğrenci bu örneklerden hareketle ilke ve genellemelere rehberlik eşliğinde kendisi ulaşır.',
      hint: 'Öğretmen doğrudan kuralı vermiyor, örneklerden ilkeye öğrencinin ulaşmasını sağlıyor.',
    },
    {
      topic_id: t1, outcome_id: o1_1, type: 'classification', diff: 'medium',
      text: 'Aşağıdaki ders etkinliklerinden hangisi "Araştırma-İnceleme" stratejisi kapsamında sınıflandırılır?',
      options: [
        'Öğretmenin veri türlerini slayt üzerinden tanımlaması',
        'Öğrencilerin okul kütüphanesi için gerçek bir kitap takip sorununu analiz edip hipotezler kurarak çözüm prototipi geliştirmesi',
        'Öğrencilerin tahtadaki kodu deftere aynen kopyalaması',
        'Çoktan seçmeli kısa bir hazırbulunuşluk testi yapılması',
      ],
      correct: 1,
      explanation: 'Araştırma-inceleme stratejisi, gerçek yaşam problemlerini bilimsel süreç becerileriyle (problem tanımlama, veri toplama, çözüm geliştirme ve test etme) çözmeye odaklanır.',
      hint: 'Gerçek bir problemin bilimsel adımlarla çözüldüğü seçeneği arayın.',
    },
    {
      topic_id: t1, outcome_id: o1_2, type: 'scenario', diff: 'easy',
      text: 'Bilgisayar laboratuvarında ilk kez devre simülasyonu (Tinkercad) arayüzünü kullanacak 6. sınıf öğrencilerine breadboard bağlantısını öğretmek isteyen öğretmen, önce projeksiyondan adımları uygulayıp ardından her öğrencinin kendi bilgisayarında denemesini istiyor. Hangi yöntem kullanılmıştır?',
      options: ['Gösterip yaptırma', 'Tartışma', 'Beyin fırtınası', 'Rol oynama'],
      correct: 0,
      explanation: 'Gösterip yaptırma yöntemi, özellikle yazılım kullanımı ve psikomotor/uygulama becerilerinde önce öğretmenin model olması, ardından öğrencinin rehberlik eşliğinde uygulaması esasına dayanır.',
      hint: 'Önce model olma (gösterme), sonra öğrenci uygulaması (yaptırma) adımlarını düşünün.',
    },
    {
      topic_id: t1, outcome_id: o1_2, type: 'classification', diff: 'medium',
      text: 'Aşağıdakilerden hangisi Problem Tabanlı Öğrenme (PTÖ) yönteminin bilişim derslerindeki ayırt edici özelliklerinden biridir?',
      options: [
        'Tek bir doğru cevabı olan kapalı uçlu alıştırmaların tekrarlanması',
        'Yapılandırılmamış veya yarı yapılandırılmış gerçekçi bir bilişim problemi etrafında küçük grupların çözüm üretmesi',
        'Öğretmenin tüm çözüm adımlarını baştan sona dikte etmesi',
        'Değerlendirmenin yalnızca dönem sonunda tek bir sınavla yapılması',
      ],
      correct: 1,
      explanation: 'Problem Tabanlı Öğrenmede öğrenciler gerçekçi ve çok yönlü bir problemi küçük gruplarla araştırır, eksik bilgilerini fark eder ve kendi çözüm stratejilerini geliştirir.',
      hint: 'PTÖ’de problemin yapısı (gerçekçi/yarı yapılandırılmış) ve öğrencinin rolü nasıldır?',
    },
    {
      topic_id: t1, outcome_id: o1_2, type: 'scenario', diff: 'hard',
      text: 'Bir öğretmen algoritma konusunu işlerken öğrencilerin tüm süreyi yalnızca düz anlatımla dinlediğini ve laboratuvarda kod yazmaya geçince zorlandıklarını fark ediyor. Pedagojik olarak en etkili düzenleme hangisi olur?',
      options: [
        'Düz anlatım süresini artırarak daha fazla tanım ezberletmek',
        'Kısa kavramsal sunuşun ardından gösterip yaptırma ile örnek çözüp öğrencilere rehberli uygulama yaptırmak',
        'Laboratuvar uygulamasını tamamen iptal edip kağıt üzerinde sınav yapmak',
        'Zorlanan öğrencileri ders dışı bırakıp yalnızca hızlı öğrencilerle devam etmek',
      ],
      correct: 1,
      explanation: 'Karma yaklaşım (kısa sunuş + gösterip yaptırma + rehberli uygulama), bilişsel yükü dengeler ve teorik bilginin laboratuvar pratiğine aktarılmasını sağlar.',
      hint: 'Teori ile pratik arasındaki kopukluğu hangi yöntem köprüler?',
    },

    // --- KONU 2 (6 Onaylı Soru) ---
    {
      topic_id: t2, outcome_id: o2_1, type: 'definition', diff: 'easy',
      text: 'Karmaşık bir yazılım problemini daha küçük, yönetilebilir alt parçalara ayırma becerisi bilişimsel düşünmenin hangi bileşenidir?',
      options: ['Soyutlama', 'Ayrıştırma (Decomposition)', 'Örüntü tanıma', 'Hata ayıklama'],
      correct: 1,
      explanation: 'Ayrıştırma (Decomposition), büyük ve karmaşık bir problemi tek tek çözülebilecek küçük alt problemlere bölme sürecidir.',
      hint: 'Büyük bir işi küçük parçalara bölmek hangi Türkçe terimle ifade edilir?',
    },
    {
      topic_id: t2, outcome_id: o2_1, type: 'classification', diff: 'medium',
      text: 'Bir okul haritası uygulaması geliştirilirken binaların duvar rengi ve pencere sayısı gibi gereksiz ayrıntıların çıkarılıp yalnızca sınıf konumları ve koridor bağlantılarının modellenmesi hangi bilişimsel düşünme bileşenine örnektir?',
      options: ['Soyutlama (Abstraction)', 'Ayrıştırma', 'Örüntü tanıma', 'Sıralı yürütme'],
      correct: 0,
      explanation: 'Soyutlama, problem çözümü için kritik olmayan ayrıntıları gizleyip yalnızca temel özellikleri ve ilişkileri modelleme becerisidir.',
      hint: 'Gereksiz detayları filtreleyip öz modeli çıkarmak hangi kavramdır?',
    },
    {
      topic_id: t2, outcome_id: o2_1, type: 'scenario', diff: 'medium',
      text: 'Öğrenciler Python ile 5 farklı geometrik şeklin alanını hesaplarken her şekil için benzer girdi-işlem-çıktı adımlarının tekrar ettiğini fark edip ortak bir fonksiyon yapısı kurmaya karar veriyorlar. Bu farkındalık öncelikle hangi bileşeni gösterir?',
      options: ['Örüntü tanıma (Pattern Recognition)', 'Donanım mimarisi', 'Sözdizimi ezberleme', 'Rastgele deneme'],
      correct: 0,
      explanation: 'Farklı durumlar arasındaki benzerlik ve tekrar eden yapıları yakalamak örüntü tanımadır; bu sayede yeniden kullanılabilir fonksiyon ve döngüler tasarlanabilir.',
      hint: 'Tekrar eden benzerlikleri fark etmek hangi bilişimsel düşünme becerisidir?',
    },
    {
      topic_id: t2, outcome_id: o2_2, type: 'definition', diff: 'easy',
      text: 'Programlama öğretiminde kullanılan PRIMM yaklaşımının doğru aşama sıralaması aşağıdakilerden hangisidir?',
      options: [
        'Predict – Run – Investigate – Modify – Make',
        'Program – Repeat – Install – Merge – Manage',
        'Plan – Read – Ignore – Memorize – Move',
        'Practice – Run – Index – Model – Map',
      ],
      correct: 0,
      explanation: 'PRIMM; Tahmin Et (Predict), Çalıştır (Run), İncele (Investigate), Değiştir (Modify) ve Üret (Make) aşamalarından oluşur. Boş ekran kaygısını azaltır.',
      hint: 'Önce var olan kodun çıktısını tahmin edip çalıştırarak başlayan 5 adımı hatırlayın.',
    },
    {
      topic_id: t2, outcome_id: o2_2, type: 'scenario', diff: 'medium',
      text: 'Bir öğretmen başlangıç düzeyindeki öğrencilere doğrudan "sıfırdan bir hesap makinesi yazın" dediğinde çoğu öğrenci boş ekrana bakıp tıkanıyor. PRIMM modeline göre öğretmen derse nasıl başlamalıdır?',
      options: [
        'Çalışan kısa bir örnek kod verip önce çıktısını tahmin ettirmeli (Predict) ve çalıştırıp (Run) inceletmelidir',
        'Daha uzun bir ödev verip evde çözmelerini istemelidir',
        'Tüm kodun sözdizimini tahtadan 3 kez deftere yazdırmalıdır',
        'Sadece ileri düzey öğrencilerin kod yazmasını sağlamalıdır',
      ],
      correct: 0,
      explanation: 'PRIMM yaklaşımı, öğrencinin doğrudan boş ekrandan başlaması yerine hazır çalışan kodu okuyup tahmin ederek anlamasını ve kademeli olarak kendi kodunu üretmesini destekler.',
      hint: 'PRIMM’in ilk iki harfi (P ve R) öğrencinin başlangıçta ne yapması gerektiğini söyler.',
    },
    {
      topic_id: t2, outcome_id: o2_2, type: 'classification', diff: 'hard',
      text: 'Çiftli programlama (Pair Programming) uygulamasında rollerin pedagojik olarak doğru işleyişi aşağıdakilerden hangisidir?',
      options: [
        'Becerikli öğrenci tüm ders boyunca klavyeyi kullanır, diğeri yalnızca izler',
        'Sürücü (Driver) kodu yazarken Gezgin (Navigator) mantığı ve hataları izler; belirli aralıklarla roller değişir',
        'İki öğrenci birbirinden habersiz ayrı projeler geliştirir',
        'Gezgin yalnızca klavye kısayollarına basar, çözüm tasarımına karışmaz',
      ],
      correct: 1,
      explanation: 'Çiftli programlamada sürücü kodu yazar, gezgin üst düzey strateji ve hata kontrolü yapar. Rollerin düzenli değişmesi her iki öğrencinin de aktif öğrenmesini sağlar.',
      hint: 'Driver ve Navigator rollerinin dengeli paylaşımı neden önemlidir?',
    },

    // --- KONU 3 (6 Onaylı Soru) ---
    {
      topic_id: t3, outcome_id: o3_1, type: 'definition', diff: 'easy',
      text: 'Öğrenme süreci devam ederken öğrencinin eksik ve kavram yanılgılarını tespit edip öğretimi düzenlemeye yarayan değerlendirme türü hangisidir?',
      options: ['Biçimlendirici (Formative) değerlendirme', 'Düzey belirleyici (Summative) değerlendirme', 'Sadece sıralama amaçlı eleme sınavı', 'Kayıt dışı gözlem'],
      correct: 0,
      explanation: 'Biçimlendirici değerlendirme, süreç içinde not vermekten ziyade öğrenmeyi geliştirmek ve eksikleri zamanında gidermek için kullanılır.',
      hint: 'Süreci şekillendiren ve öğrenme sırasında geri bildirim veren değerlendirme türü hangisidir?',
    },
    {
      topic_id: t3, outcome_id: o3_1, type: 'scenario', diff: 'medium',
      text: 'Bir alıştırma uygulamasında öğrenci yanlış yanıt verdiğinde ekranda yalnızca kırmızı renkte "Yanlış!" yazıp bir sonraki soruya geçiliyor. Bu tasarımın pedagojik açıdan temel eksikliği nedir?',
      options: [
        'Yeterince parlak animasyon kullanılmaması',
        'Hatanın nedenini açıklayan öğretici geri bildirim ve aynı kazanımda yeniden çalışma fırsatı sunmaması',
        'Yanlış yanıtta öğrencinin tüm puanlarını silmemesi',
        'Soruların çoktan seçmeli olması',
      ],
      correct: 1,
      explanation: 'Etkili geri bildirim yalnızca sonucu bildirmekle kalmaz; kavram yanılgısını açıklar, ipucu sunar ve öğrencinin eksikliğini yeni bir soruyla gidermesine olanak tanır.',
      hint: 'Öğrenci sadece "Yanlış" yazısını görünce neden hata yaptığını anlayabilir mi?',
    },
    {
      topic_id: t3, outcome_id: o3_1, type: 'classification', diff: 'hard',
      text: 'Adaptif bir alıştırma sisteminde "aynı soruyu tekrar görüp doğru yapmak" ile "aynı kazanımda farklı bir soruyu doğru yapmak" neden birbirinden ayrılmalıdır?',
      options: [
        'Veritabanında daha az yer kaplamak için',
        'Aynı soruyu tekrarlamak yanıtı ezberleme/hatırlama olabilirken, farklı bir sorudaki başarı gerçek kazanım hâkimiyetini daha güvenilir gösterir',
        'Öğrencilerin aynı soruyu çözmesi teknik olarak imkânsız olduğu için',
        'Tek bir doğru yanıtın zaten tam hâkimiyet anlamına gelmesi nedeniyle',
      ],
      correct: 1,
      explanation: 'Aynı sorunun cevabını hatırlamak yüzeysel ezber olabilir. Kazanım hâkimiyeti (mastery), öğrencinin bilgiyi farklı bağlam ve sorulara transfer edebilmesiyle doğrulanır.',
      hint: 'Ezberleme ile gerçek öğrenme/transfer arasındaki farkı düşünün.',
    },
    {
      topic_id: t3, outcome_id: o3_2, type: 'definition', diff: 'medium',
      text: 'Oyunlaştırma tasarımında farklı oyuncu eğilimlerini (Achiever, Socialiser, Philanthropist, Free Spirit, Player, Disruptor) açıklayan ancak kullanıcıların tek bir değişmez tipe hapsedilmemesini öneren model hangisidir?',
      options: ['Marczewski Hexad Modeli', 'Şelale Yazılım Modeli', 'OSI Ağ Katmanları', 'Von Neumann Mimarisi'],
      correct: 0,
      explanation: 'Marczewski Hexad modeli, oyunlaştırma ortamlarında kullanıcıların farklı içsel ve dışsal motivasyon eğilimlerini anlamak için kullanılır; kullanıcılar birden fazla eğilimi aynı anda taşıyabilir.',
      hint: 'Altı farklı oyuncu eğilimini (Hexa = 6) tanımlayan oyunlaştırma modeli hangisidir?',
    },
    {
      topic_id: t3, outcome_id: o3_2, type: 'scenario', diff: 'medium',
      text: 'Bir sınıf oyunlaştırma sisteminde yalnızca en yüksek puanlı ilk 3 öğrenci ödüllendiriliyor ve yanlış yapanların puanı siliniyor. Kısa süre sonra geride kalan öğrenciler sistemi kullanmayı bırakıyor. Bu sorunu çözmek için hangi tasarım önlemi en uygundur?',
      options: [
        'Yanlış yapanlara daha ağır puan cezası vermek',
        'Kişisel gelişim odaklı ustalık göstergeleri, hata sonrası toparlanmayı ödüllendiren hikayeler/rozetler ve işbirlikçi ekip hedefleri eklemek',
        'Liderlik tablosunu daha büyük puntolarla göstermek',
        'Sadece en hızlı tıklayanlara ek puan vermek',
      ],
      correct: 1,
      explanation: 'Aşırı rekabet ve cezalandırıcı sistemler düşük öz-yeterliğe sahip öğrencileri dışlar. Kişisel gelişim takibi, hata dostu geri bildirim ve işbirlikçi ekip hedefleri kapsayıcılığı artırır.',
      hint: 'Dışlanma ve aşırı rekabet riskini azaltan kapsayıcı mekanikler nelerdir?',
    },
    {
      topic_id: t3, outcome_id: o3_2, type: 'classification', diff: 'hard',
      text: 'Öğrencilerin yalnızca hızlıca puan toplamak için soruları okumadan rastgele şıklara tıklaması ("gaming the system" / yalnızca ödül için katılım riski) hangi tasarım önlemiyle azaltılabilir?',
      options: [
        'Her tıklamaya koşulsuz yüksek jeton vermek',
        'Çok hızlı rastgele yanıtlarda ödül bonusunu kısıtlamak, ödülleri farklı sorularda ustalaşma ve hata sonrası öğrenme davranışlarına bağlamak',
        'Geri bildirim açıklamalarını tamamen kaldırmak',
        'Öğretmen soru onay sürecini devre dışı bırakmak',
      ],
      correct: 1,
      explanation: 'Dışsal ödül istismarını önlemek için oyunlaştırma mekanikleri yüzeysel tıklama sayısına değil, anlamlı öğrenme davranışlarına (farklı sorularda başarı, yeniden deneme, makul düşünme süresi) bağlanmalıdır.',
      hint: 'Sistemi istismar eden rastgele tıklamayı nasıl anlamlı çabaya yönlendirebilirsiniz?',
    },
  ];

  for (const q of approvedQuestions) {
    insertQ.run(
      channelId,
      q.topic_id,
      q.outcome_id,
      q.text,
      JSON.stringify(q.options),
      q.correct,
      q.explanation,
      q.hint,
      q.type,
      q.diff,
      'approved',
      0,
      dokkaebiId,
      dokkaebiId
    );
  }

  // 6.5. Çoklu Soru Formatları (Doğru/Yanlış, Boşluk Doldurma, Açık Uçlu Analiz)
  const insertMultiQ = db.prepare(`
    INSERT INTO questions (
      channel_id, topic_id, outcome_id, question_text, answer_format, options_json,
      correct_index, expected_answer, accepted_keywords_json, explanation, hint,
      question_type, difficulty, status, ai_generated, created_by, reviewed_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', 0, ?, ?)
  `);

  insertMultiQ.run(
    channelId, t1, o1_1,
    'Sunuş yoluyla öğretim stratejisi, yalnızca ezber yaptırmak amacıyla kullanılır ve anlamlı öğrenmeyi desteklemez.',
    'true_false', JSON.stringify(['Doğru', 'Yanlış']), 1, 'Yanlış', JSON.stringify(['yanlış']),
    'Yanlış! Ausubel’in sunuş yoluyla öğretim stratejisi ön organize ediciler yardımıyla anlamlı ve hiyerarşik öğrenmeyi hedefler.',
    'Ausubel’in anlamlı öğrenme kuramını hatırlayın.',
    'definition', 'easy', dokkaebiId, dokkaebiId
  );

  insertMultiQ.run(
    channelId, t2, o2_1,
    'Karmaşık bir problemi daha küçük ve yönetilebilir alt parçalara bölme becerisine bilişimsel düşünmede _________ (tek veya iki kelime) adı verilir.',
    'fill_blank', JSON.stringify([]), -1, 'Ayrıştırma', JSON.stringify(['ayrıştırma', 'decomposition', 'parçalama']),
    'Doğru kavram Ayrıştırma (Decomposition) becerisidir. Büyük problemleri küçük parçalara bölmek çözümü kolaylaştırır.',
    'Türkçe "parçalara ayırmak" fiilinden türeyen bilişimsel düşünme terimini yazın.',
    'definition', 'easy', dokkaebiId, dokkaebiId
  );

  insertMultiQ.run(
    channelId, t2, o2_2,
    '[Açık Uçlu Senaryo] Programlamaya yeni başlayan öğrencilerin "boş ekran kaygısı" yaşamasını önlemek için PRIMM modelinin ilk adımlarını sınıfınızda nasıl uygularsınız? Kısaca açıklayınız.',
    'open_ended', JSON.stringify([]), -1,
    'Öğrencilere hazır çalışan kısa bir kod verilerek önce çıktıyı tahmin etmeleri (Predict), sonra çalıştırıp (Run) incelemeleri (Investigate) ve ardından kodu değiştirmeleri (Modify) sağlanır.',
    JSON.stringify(['tahmin', 'predict', 'çalıştır', 'run', 'hazır kod', 'incele', 'değiştir']),
    'PRIMM modeli doğrudan sıfırdan kod yazdırmak yerine önce çalışan kodu tahmin edip çalıştırarak (Predict-Run) bilişsel yükü azaltır.',
    'Yanıtınızda hazır kod, tahmin etme (Predict) ve çalıştırma (Run) adımlarına değinin.',
    'scenario', 'medium', dokkaebiId, dokkaebiId
  );

  insertMultiQ.run(
    channelId, t3, o3_1,
    'Biçimlendirici (formative) değerlendirmede temel amaç öğrenciye dönem sonu notu vermek değil, öğrenme eksiklerini süreç içinde belirleyip açıklayıcı geri bildirim sunmaktır.',
    'true_false', JSON.stringify(['Doğru', 'Yanlış']), 0, 'Doğru', JSON.stringify(['doğru']),
    'Doğru! Biçimlendirici değerlendirme süreç odaklıdır ve öğretimi/öğrenmeyi iyileştirmek için kullanılır.',
    'Biçimlendirici (süreç içi) ile düzey belirleyici (dönem sonu) değerlendirme farkını düşünün.',
    'classification', 'easy', dokkaebiId, dokkaebiId
  );

  insertMultiQ.run(
    channelId, t3, o3_2,
    '[Açık Uçlu Analiz] Bir sınıf oyunlaştırma uygulamasında aşırı rekabet ve bazı öğrencilerin dışlanması riskini azaltmak için hangi tasarım önlemlerini alırsınız?',
    'open_ended', JSON.stringify([]), -1,
    'Rekabeti isteğe bağlı tutmak, yanlış yanıtta ceza/puan silme yerine açıklayıcı geri bildirim sunmak, kişisel gelişim takibi ve işbirlikçi ekip hedefleri eklemek gerekir.',
    JSON.stringify(['işbirliği', 'ekip', 'isteğe bağlı', 'ceza', 'kişisel gelişim', 'geri bildirim', 'kapsayıcı']),
    'Kapsayıcı oyunlaştırma; cezalandırmayan hata geri bildirimi, kişisel ustalık takibi ve işbirlikçi ekip hedefleri ile tüm öğrencileri sürece dahil eder.',
    'Yanıtınızda işbirliği, kişisel gelişim, isteğe bağlı rekabet veya cezasız geri bildirim kavramlarından birkaçını kullanın.',
    'scenario', 'hard', dokkaebiId, dokkaebiId
  );

  // 7. 2 Adet Taslak (Onay Bekleyen YZ Sorusu) — Muhafız panelinde onay/red test edilebilmesi için
  insertQ.run(
    channelId,
    t2,
    o2_1,
    '[YZ Taslak] Bir öğrencinin 20 farklı sosyal medya gönderisindeki ortak etiket yapılarını tespit ederek filtre kuralı yazması hangi bilişimsel düşünme bileşenini öne çıkarır?',
    JSON.stringify(['Örüntü tanıma', 'Ayrıştırma', 'Donanım kurulumu', 'Sadece ezberleme']),
    0,
    'Ortak etiket yapılarını ve tekrar eden özellikleri tespit etmek örüntü tanıma (pattern recognition) becerisidir.',
    'Birden fazla örnekteki ortak/tekrar eden yapıyı yakalamayı düşünün.',
    'classification',
    'medium',
    'draft',
    1,
    dokkaebiId,
    null
  );

  insertQ.run(
    channelId,
    t3,
    o3_2,
    '[YZ Taslak - İnceleme Gerekli] Oyunlaştırmada tüm öğrencileri yalnızca tek bir sabit oyuncu tipine ayırıp diğer özellikleri kapatmak neden risklidir?',
    JSON.stringify([
      'Öğrencilerin motivasyonları bağlama ve zamana göre değişebilir; sabit etiketleme katılım yollarını daraltır',
      'Veritabanı bağlantısını yavaşlatır',
      'Çoktan seçmeli soruları geçersiz kılar',
      'Hiçbir riski yoktur, en iyi yöntemdir',
    ]),
    0,
    'Oyuncu eğilimleri sabit kişilik kalıpları değildir; öğrenciler hem işbirliği hem ustalık hem keşif eğilimlerini farklı zamanlarda gösterebilir.',
    'Kullanıcıları değişmez tiplere ayırmamanın pedagojik gerekçesini düşünün.',
    'scenario',
    'medium',
    'draft',
    1,
    dokkaebiId,
    null
  );

  // 8. 2 Örnek Ekip (Yıldız Kümesi)
  const team1Id = Number(
    db
      .prepare('INSERT INTO teams (channel_id, name, motto, leader_id, team_xp) VALUES (?, ?, ?, ?, ?)')
      .run(channelId, 'Kuzey Yıldızı Ekibi', 'Son senaryoya kadar birlikte öğreneceğiz!', dokjaId, 110).lastInsertRowid
  );
  db.prepare('INSERT INTO team_members (team_id, user_id) VALUES (?, ?)').run(team1Id, dokjaId);
  db.prepare('INSERT INTO team_members (team_id, user_id) VALUES (?, ?)').run(team1Id, sooyoungId);

  const team2Id = Number(
    db
      .prepare('INSERT INTO teams (channel_id, name, motto, leader_id, team_xp) VALUES (?, ?, ?, ?, ?)')
      .run(channelId, 'Kozmik Gezginler', 'Her hata yeni bir öğrenme adımıdır.', joonghyukId, 95).lastInsertRowid
  );
  db.prepare('INSERT INTO team_members (team_id, user_id) VALUES (?, ?)').run(team2Id, joonghyukId);

  // 9. Örnek Classroom Materyal Paylaşımı
  db.prepare(
    `INSERT INTO channel_materials (channel_id, topic_id, uploader_id, material_type, title, description)
     VALUES (?, ?, ?, 'material', ?, ?)`
  ).run(
    channelId,
    t1,
    dokkaebiId,
    'Hafta 1–3 Ders İzlencesi ve Çalışma Duyurusu',
    'Merhaba Yıldız Yolcuları! İlk 3 senaryo için ders notları ve örnek uygulamalar sisteme eklendi. Alıştırmalara geçmeden önce kazanım özetlerini inceleyebilirsiniz.'
  );
  db.prepare(
    `INSERT INTO channel_materials (channel_id, topic_id, uploader_id, material_type, title, description)
     VALUES (?, ?, ?, 'assignment', ?, ?)`
  ).run(
    channelId,
    t2,
    dokkaebiId,
    'Görev #1: PRIMM Etkinlik Planı Tasarımı',
    'Seçtiğiniz bir Python veya blok programlama konusu için 5 aşamalı PRIMM ders planı hazırlayıp PDF/DOCX/TXT olarak bu alandan yükleyiniz.'
  );

  // 10. Örnek Senaryo Arası Sponsor Seçimi Etkinliği (Aktif)
  db.prepare(
    `INSERT INTO sponsor_events (channel_id, after_topic_id, title, description, min_attempts_required, is_active, created_by)
     VALUES (?, ?, ?, ?, 0, 1, ?)`
  ).run(
    channelId,
    t1,
    'Senaryo #1 → #2 Arası: Yıldız Sponsoru Seçim Töreni',
    'Yıldız Yolcuları! Kendinize en yakın Takımyıldızı ile sözleşme imzalayıp NLP tabanlı Ek Görevi tamamlayarak o Takımyıldızının özel Yıldız Mührünü (pasif/aktif güç) kazanabilirsiniz.',
    dokkaebiId
  );

  // İlk hikayeyi demo öğrencilere örnek olarak açalım (Nebula Bağı — ekipteler)
  const nebulaStory = db.prepare("SELECT id FROM stories WHERE code = 'NEBULA_BOND'").get() as { id: number };
  if (nebulaStory) {
    db.prepare('INSERT OR IGNORE INTO user_stories (user_id, story_id, equipped) VALUES (?, ?, 1)').run(dokjaId, nebulaStory.id);
    db.prepare('INSERT OR IGNORE INTO user_stories (user_id, story_id, equipped) VALUES (?, ?, 1)').run(sooyoungId, nebulaStory.id);
    db.prepare('INSERT OR IGNORE INTO user_stories (user_id, story_id, equipped) VALUES (?, ?, 1)').run(joonghyukId, nebulaStory.id);
  }

  console.log('[Seed] Yıldız Akışı BOY başlangıç verileri başarıyla yüklendi (3 konu, 6 kazanım, 18 onaylı soru, 2 YZ taslak, 7 hikaye, 2 ekip).');
}

if (require.main === module) {
  seedDatabase();
  closeDb();
}

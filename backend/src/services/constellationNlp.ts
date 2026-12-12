import { DatabaseSync } from 'node:sqlite';

export interface AstralSealSpec {
  seal_code: string;
  seal_name: string;
  seal_effect_type: 'coin_boost' | 'xp_boost' | 'hint_discount' | 'retry_shield' | 'team_boost';
  seal_effect_value: number;
  seal_description: string;
  mission_title: string;
  mission_template: string;
  target_count: number;
  domain_keywords: string[];
}

export interface ConstellationProfile {
  code: string;
  name: string;
  modifier: string; // Özgün takımyıldızı unvanı
  grade: 'Tarihi' | 'Anlatı' | 'Efsanevi';
  domain: string;
  description: string;
  bonus_summary: string;
  corpus_text: string; // TF-IDF eşleştirmesi için alan sözlüğü
  seal: AstralSealSpec;
  correct_reactions: string[];
  wrong_reactions: string[];
  recovery_reactions: string[];
}

export interface ConstellationReaction {
  code: string;
  name: string;
  modifier: string;
  grade: string;
  message: string;
  coins_sponsored: number;
  affinity_gain: number;
  nlp_similarity: number;
  matched_keywords: string[];
}

export const CONSTELLATIONS: ConstellationProfile[] = [
  {
    code: 'STRATEGY_ARCHITECT',
    name: 'Strateji ve Yöntem Mimarı',
    modifier: 'Sınıfın Düzenini Kuran Gözlemci',
    grade: 'Anlatı',
    domain: 'Öğretim Stratejileri ve Yöntem Seçimi',
    description: 'Sunuş, buluş, araştırma-inceleme ve gösterip yaptırma gibi öğretim stratejilerini doğru bağlamda seçen cisimleşenleri destekler.',
    bonus_summary: 'Yöntem/strateji sorularında ekstra Jeton bağışı',
    corpus_text:
      'strateji yöntem sunuş buluş araştırma inceleme gösterip yaptırma problem tabanlı ausubel bruner ön organize edici laboratuvar uygulama rehber sınıf ders etkinlik plan model',
    seal: {
      seal_code: 'SEAL_METHOD_COMPASS',
      seal_name: 'Yöntem Pusulası Mührü',
      seal_effect_type: 'coin_boost',
      seal_effect_value: 0.2,
      seal_description: 'Tüm onaylı alıştırmalarda +%20 ekstra Jeton ve stratejik odak kazandırır.',
      mission_title: 'Strateji Mimarı Ek Görevi',
      mission_template: 'Kanaldaki onaylı sorulardan 2 doğru yanıt ver (özellikle strateji/yöntem veya gerekçe notuyla).',
      target_count: 2,
      domain_keywords: ['strateji', 'yöntem', 'sunuş', 'buluş', 'uygulama'],
    },
    correct_reactions: [
      'Öğretim yöntemini bağlama uygun seçişinizi takdir etti!',
      'Stratejik bakış açınız Yıldız Akışında parlıyor!',
    ],
    wrong_reactions: [
      'Strateji seçiminde hedef kazanıma tekrar odaklanmanızı öneriyor.',
    ],
    recovery_reactions: [
      'Doğru yöntemi keşfederek geri dönüşünüzü alkışlıyor!',
    ],
  },
  {
    code: 'LOGIC_WATCHER',
    name: 'Algoritma ve Mantık Gözcüsü',
    modifier: 'Bilişimsel Düşüncenin Koruyucusu',
    grade: 'Efsanevi',
    domain: 'Programlama Öğretimi ve Bilişimsel Düşünme',
    description: 'Ayrıştırma, soyutlama, örüntü tanıma, algoritma ve PRIMM gibi programlama öğretimi kavramlarında güçlü analiz yapanları destekler.',
    bonus_summary: 'Bilişimsel düşünme ve kodlama sorularında yüksek yakınlık & Jeton',
    corpus_text:
      'algoritma bilişimsel düşünme ayrıştırma örüntü tanıma soyutlama primm predict run investigate modify make programlama kod python blok fonksiyon döngü hata ayıklama sözdizimi',
    seal: {
      seal_code: 'SEAL_ALGO_EYE',
      seal_name: 'Algoritma Gözü Mührü',
      seal_effect_type: 'xp_boost',
      seal_effect_value: 0.25,
      seal_description: 'Alıştırmalarda +%25 ekstra XP kazandırır ve analitik hızı artırır.',
      mission_title: 'Mantık Gözcüsü Ek Görevi',
      mission_template: 'Bilişimsel düşünme/programlama veya herhangi bir onaylı senaryoda 2 doğru çözüm tamamla.',
      target_count: 2,
      domain_keywords: ['algoritma', 'ayrıştırma', 'soyutlama', 'primm', 'örüntü'],
    },
    correct_reactions: [
      'Algoritmik çözümlemenizi hayranlıkla izliyor!',
      'Bilişimsel düşünme keskinliğiniz dikkatini çekti!',
    ],
    wrong_reactions: [
      'Problemi daha küçük parçalara ayırıp tekrar incelemenizi fısıldıyor.',
    ],
    recovery_reactions: [
      'Hatanızı ayıklayıp doğru mantığa ulaşmanızı kutluyor!',
    ],
  },
  {
    code: 'FAIR_SCALES',
    name: 'Adil Değerlendirme Terazisi',
    modifier: 'Ölçme ve Geri Bildirimin Bilgesi',
    grade: 'Anlatı',
    domain: 'Biçimlendirici Değerlendirme ve Geri Bildirim',
    description: 'Biçimlendirici değerlendirme, açıklayıcı geri bildirim, ustalık ve ezber dışı öğrenme ilkelerini kavrayanlara destek olur.',
    bonus_summary: 'Dikkatli okuma ve değerlendirme sorularında Jeton bağışı',
    corpus_text:
      'değerlendirme biçimlendirici düzey belirleyici geri bildirim ölçme ustalık mastery kazanım kavram yanılgısı açıklama ipucu ezber hatırlama transfer adaptif ilerleme',
    seal: {
      seal_code: 'SEAL_FAIR_BALANCE',
      seal_name: 'Denge Terazisi Mührü',
      seal_effect_type: 'hint_discount',
      seal_effect_value: 0.4,
      seal_description: 'İpucu maliyetinde kalıcı %40 indirim sağlar ve kavramsal değerlendirmeyi güçlendirir.',
      mission_title: 'Bilge Terazi Ek Görevi',
      mission_template: 'Dikkatlice okuyarak (>2 sn) 2 farklı onaylı soruyu doğru yanıtla.',
      target_count: 2,
      domain_keywords: ['değerlendirme', 'geri bildirim', 'biçimlendirici', 'ustalık', 'kazanım'],
    },
    correct_reactions: [
      'Değerlendirme ve geri bildirim duyarlılığınızı övüyor!',
      'Ezber yerine anlamlı öğrenmeyi seçtiğiniz için gülümsüyor!',
    ],
    wrong_reactions: [
      'Geri bildirim açıklamasını dikkatle okumanızı tavsiye ediyor.',
    ],
    recovery_reactions: [
      'Geri bildirimi değerlendirip eksikliğinizi kapatmanızı alkışlıyor!',
    ],
  },
  {
    code: 'RESILIENT_SHIELD',
    name: 'Pes Etmeyen Yıldız Kalkanı',
    modifier: 'Hatalardan Güç Alan Koruyucu',
    grade: 'Efsanevi',
    domain: 'Yılmazlık, Oyunlaştırma Dengesi ve Toparlanma',
    description: 'Yanlış yanıt verdiğinde pes etmeyen, yeniden deneyen ve kapsayıcı oyunlaştırma ilkelerini benimseyen cisimleşenleri korur.',
    bonus_summary: 'Hata sonrası moral Jetonu ve toparlanmada yüksek sponsorluk',
    corpus_text:
      'hata yanlış yeniden deneme pekiştirme motivasyon oyunlaştırma risk rekabet dışlanma ceza gelişim çaba direnç kapsayıcı ödül istismar',
    seal: {
      seal_code: 'SEAL_RESILIENT_AEGIS',
      seal_name: 'Yılmazlık Kalkanı Mührü',
      seal_effect_type: 'retry_shield',
      seal_effect_value: 20,
      seal_description: 'Yanlış yanıttan sonra gelen yeni soruyu doğru çözdüğünde +20 ekstra toparlanma XP verir.',
      mission_title: 'Yılmaz Kalkan Ek Görevi',
      mission_template: 'Pes etmeden 2 alıştırma denemesi tamamla (doğru ya da hata sonrası açıklama okuyarak).',
      target_count: 2,
      domain_keywords: ['hata', 'deneme', 'oyunlaştırma', 'risk', 'gelişim'],
    },
    correct_reactions: [
      'Kararlı ve dengeli ilerleyişinizi destekliyor!',
    ],
    wrong_reactions: [
      'Hata bir son değil, yeni bir senaryonun başlangıcıdır diyerek moral veriyor!',
      'Pes etmeden açıklamayı okuduğunuz için sizi destekliyor!',
    ],
    recovery_reactions: [
      'Yanlıştan sonra farklı bir soruda başarı göstermenize hayran kaldı!',
      'Gerçek bir cisimleşen gibi toparlandınız! Özel bağış gönderiyor!',
    ],
  },
  {
    code: 'NEBULA_WEAVER',
    name: 'Yıldız Akışı Birlikçisi',
    modifier: 'İşbirliğinin ve Takımların Rehberi',
    grade: 'Tarihi',
    domain: 'İşbirlikçi Öğrenme, Çiftli Programlama ve Sosyal Katılım',
    description: 'Çiftli programlama, grup çalışması, Nebula işbirliği ve Hexad sosyal eğilimlerini benimseyen öğrencileri destekler.',
    bonus_summary: 'İşbirliği ve sosyal öğrenme sorularında destek',
    corpus_text:
      'ekip grup işbirliği çiftli programlama driver navigator sürücü gezgin sosyal yardımsever hexad oyuncu eğilim topluluk nebula paylaşım iletişim',
    seal: {
      seal_code: 'SEAL_CLUSTER_ECHO',
      seal_name: 'Küme Yankısı Mührü',
      seal_effect_type: 'team_boost',
      seal_effect_value: 0.35,
      seal_description: 'Her çözülen soruda Ekip (Yıldız Kümesi) XP katkısını +%35 artırır.',
      mission_title: 'Birlikçi Ek Görevi',
      mission_template: 'Ekibine katkı sağlamak için 2 onaylı soruyu doğru çöz.',
      target_count: 2,
      domain_keywords: ['ekip', 'işbirliği', 'grup', 'çiftli', 'sosyal'],
    },
    correct_reactions: [
      'İşbirlikçi öğrenme bilincinizi takdir ediyor!',
    ],
    wrong_reactions: [
      'Farklı bakış açılarını ve ekip rollerini tekrar düşünmenizi öneriyor.',
    ],
    recovery_reactions: [
      'Birlikte öğrenme ruhunu yakaladığınız için sizi kutluyor!',
    ],
  },
  {
    code: 'LIBRARY_READER',
    name: 'Sırlar Kütüphanesi Okuyucusu',
    modifier: 'Senaryoların Arasındaki Anlamı Gören',
    grade: 'Tarihi',
    domain: 'Senaryo Yorumlama ve Kavramsal Derinlik',
    description: 'Sınıf içi senaryoları dikkatle okuyup kavramsal bağlantılar kuran ve düşündürücü notlar yazan cisimleşenleri destekler.',
    bonus_summary: 'Senaryo yorumlama ve çözüm gerekçesi yazımında destek',
    corpus_text:
      'senaryo örnek sınıflandırma kavram tanım ilke kuram anlamlı öğrenme bağlam analiz yorumlama öğrenci merkezli pedagoji bilişim',
    seal: {
      seal_code: 'SEAL_ANCIENT_PAGE',
      seal_name: 'Kadim Sayfa Mührü',
      seal_effect_type: 'xp_boost',
      seal_effect_value: 0.2,
      seal_description: 'Tüm yeni sorularda +%20 ekstra XP kazandırır ve kavramsal derinliği ödüllendirir.',
      mission_title: 'Kütüphane Okuyucusu Ek Görevi',
      mission_template: '2 onaylı soruyu doğru çöz (isteğe bağlı çözüm gerekçesi yazarak ekstra yakınlık kazan).',
      target_count: 2,
      domain_keywords: ['senaryo', 'kavram', 'analiz', 'örnek', 'anlamlı'],
    },
    correct_reactions: [
      'Senaryodaki ince ayrıntıyı yakalamanızı takdir etti!',
    ],
    wrong_reactions: [
      'Satır aralarındaki kavramsal ipuçlarına tekrar bakmanızı öneriyor.',
    ],
    recovery_reactions: [
      'Senaryoyu derinlemesine okuyup çözdüğünüz için sevinç duyuyor!',
    ],
  },
];

// Basit Türkçe etkisiz kelimeler (stopwords)
const TURKISH_STOPWORDS = new Set([
  've', 'ile', 'bir', 'bu', 'şu', 'o', 'için', 'olarak', 'gibi', 'daha', 'çok',
  'ama', 'fakat', 'veya', 'ya', 'da', 'de', 'ki', 'mi', 'mı', 'mu', 'mü',
  'ise', 'en', 'her', 'tüm', 'hangi', 'hangisi', 'hangisidir', 'aşağıdaki',
  'aşağıdakilerden', 'olan', 'olur', 'olması', 'olanlar', 'yapmak', 'eder',
  'edilir', 'tarafından', 'göre', 'sonra', 'önce', 'kadar', 'ancak', 'yalnızca',
  'sadece', 'değil', 'var', 'yok', 'ne', 'neden', 'nasıl', 'kendi', 'birlikte',
]);

// Hafif Türkçe kök bulucu (basit kural tabanlı ek temizleme)
function lightTurkishStem(word: string): string {
  let w = word;
  const suffixes = [
    'larından', 'lerinden', 'larında', 'lerinde', 'larının', 'lerinin',
    'masıdır', 'mesidir', 'masını', 'mesini', 'masına', 'mesine',
    'larıyla', 'leriyle', 'ları', 'leri', 'lara', 'lere', 'ların', 'lerin',
    'ndan', 'nden', 'ında', 'inde', 'unda', 'ünde', 'nın', 'nin', 'nun', 'nün',
    'sını', 'sini', 'sunu', 'sünü', 'sına', 'sine', 'dır', 'dir', 'dur', 'dür',
    'tır', 'tir', 'tur', 'tür', 'lık', 'lik', 'luk', 'lük', 'sal', 'sel',
    'lar', 'ler', 'dan', 'den', 'tan', 'ten', 'yla', 'yle', 'mış', 'miş',
    'yor', 'mak', 'mek', 'maz', 'mez', 'ın', 'in', 'un', 'ün', 'da', 'de',
    'ta', 'te', 'ya', 'ye', 'sı', 'si', 'su', 'sü', 'ı', 'i', 'u', 'ü', 'a', 'e',
  ];

  for (const suf of suffixes) {
    if (w.length - suf.length >= 4 && w.endsWith(suf)) {
      w = w.slice(0, -suf.length);
      break;
    }
  }
  return w;
}

export function tokenizeTurkish(text: string): string[] {
  const normalized = text
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-zçğıöşü0-9\s]/g, ' ');

  return normalized
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !TURKISH_STOPWORDS.has(t))
    .map(lightTurkishStem)
    .filter((t) => t.length >= 3);
}

export function getAllConstellations(db: DatabaseSync, channelId?: number): ConstellationProfile[] {
  const customRows = (
    channelId
      ? db.prepare('SELECT * FROM custom_constellations WHERE channel_id = ? ORDER BY id DESC').all(channelId)
      : db.prepare('SELECT * FROM custom_constellations ORDER BY id DESC').all()
  ) as Array<{
    code: string;
    name: string;
    modifier: string;
    grade: 'Tarihi' | 'Anlatı' | 'Efsanevi';
    domain: string;
    description: string;
    corpus_text: string;
    seal_name: string;
    seal_effect_type: 'coin_boost' | 'xp_boost' | 'hint_discount' | 'retry_shield' | 'team_boost';
    seal_effect_value: number;
    seal_description: string;
    mission_title: string;
    mission_template: string;
    target_count: number;
  }>;

  const customProfiles: ConstellationProfile[] = customRows.map((r) => ({
    code: r.code,
    name: r.name,
    modifier: r.modifier,
    grade: r.grade,
    domain: r.domain,
    description: r.description,
    bonus_summary: r.seal_description || `${r.seal_name} bonusu`,
    corpus_text: `${r.name} ${r.domain} ${r.corpus_text}`,
    seal: {
      seal_code: `SEAL_${r.code}`,
      seal_name: r.seal_name,
      seal_effect_type: r.seal_effect_type,
      seal_effect_value: r.seal_effect_value,
      seal_description: r.seal_description,
      mission_title: r.mission_title,
      mission_template: r.mission_template,
      target_count: r.target_count || 2,
      domain_keywords: tokenizeTurkish(r.corpus_text || r.domain).slice(0, 5),
    },
    correct_reactions: [
      `${r.domain || 'Bu alan'} konusundaki başarınızı takdir ediyor!`,
      'Çözümünüzü hayranlıkla izliyor!',
    ],
    wrong_reactions: [
      'Açıklamayı dikkatle inceleyip yeniden denemenizi öneriyor.',
    ],
    recovery_reactions: [
      'Hatanızdan ders çıkarıp toparlanmanızı alkışlıyor!',
    ],
  }));

  return [...customProfiles, ...CONSTELLATIONS];
}

// TF-IDF ve Kosinüs Benzerliği (Cosine Similarity) hesaplayıcısı
interface TfidfIndex {
  idf: Map<string, number>;
  constellationVectors: Map<string, Map<string, number>>;
}

function buildTfidfIndex(profiles: ConstellationProfile[]): TfidfIndex {
  const docTokens = new Map<string, string[]>();
  const df = new Map<string, number>();

  for (const c of profiles) {
    const tokens = tokenizeTurkish(`${c.name} ${c.domain} ${c.corpus_text}`);
    docTokens.set(c.code, tokens);
    const unique = new Set(tokens);
    for (const term of unique) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }

  const N = profiles.length;
  const idf = new Map<string, number>();
  for (const [term, count] of df.entries()) {
    idf.set(term, Math.log((N + 1) / (count + 1)) + 1);
  }

  const constellationVectors = new Map<string, Map<string, number>>();
  for (const [code, tokens] of docTokens.entries()) {
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    const vec = new Map<string, number>();
    for (const [term, freq] of tf.entries()) {
      vec.set(term, (freq / Math.max(1, tokens.length)) * (idf.get(term) || 1));
    }
    constellationVectors.set(code, vec);
  }

  return { idf, constellationVectors };
}

function cosineSimilarity(
  vecA: Map<string, number>,
  vecB: Map<string, number>
): { score: number; matched: string[] } {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const matched: string[] = [];

  for (const [term, valA] of vecA.entries()) {
    normA += valA * valA;
    const valB = vecB.get(term);
    if (valB !== undefined) {
      dot += valA * valB;
      matched.push(term);
    }
  }
  for (const valB of vecB.values()) {
    normB += valB * valB;
  }

  if (normA === 0 || normB === 0) return { score: 0, matched: [] };
  return { score: dot / (Math.sqrt(normA) * Math.sqrt(normB)), matched };
}

export interface EvaluateConstellationInput {
  userId: number;
  channelId?: number;
  questionText: string;
  selectedOptionText: string;
  explanation: string;
  outcomeDescription: string;
  reflectionNote?: string;
  questionType: string;
  isCorrect: boolean;
  recoveringFromWrong: boolean;
  responseTimeMs: number;
  isRepeatQuestion: boolean;
}

export function evaluateConstellationSupport(
  db: DatabaseSync,
  input: EvaluateConstellationInput
): {
  reactions: ConstellationReaction[];
  totalSponsoredCoins: number;
} {
  const allProfiles = getAllConstellations(db, input.channelId);
  const { idf, constellationVectors } = buildTfidfIndex(allProfiles);

  // Öğrencinin çözüm notu (varsa) 2x ağırlıkla, soru + seçilen şık + kazanım metniyle birleştirilir
  const combinedText = [
    input.questionText,
    input.selectedOptionText,
    input.outcomeDescription,
    input.reflectionNote ? `${input.reflectionNote} ${input.reflectionNote}` : '',
  ].join(' ');

  const tokens = tokenizeTurkish(combinedText);
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);

  const queryVec = new Map<string, number>();
  for (const [term, freq] of tf.entries()) {
    const idfVal = idf.get(term) ?? Math.log(allProfiles.length + 1);
    queryVec.set(term, (freq / Math.max(1, tokens.length)) * idfVal);
  }

  const scored = allProfiles.map((c) => {
    const cVec = constellationVectors.get(c.code)!;
    const { score, matched } = cosineSimilarity(queryVec, cVec);

    // NLP kosinüs benzerliğini pedagojik davranış sinyalleriyle birleştir
    let behaviorBoost = 0;
    if (c.code === 'RESILIENT_SHIELD' && (!input.isCorrect || input.recoveringFromWrong)) {
      behaviorBoost += input.recoveringFromWrong ? 0.35 : 0.25;
    }
    if (c.code === 'LIBRARY_READER' && (input.questionType === 'scenario' || (input.reflectionNote && input.reflectionNote.trim().length >= 8))) {
      behaviorBoost += 0.18;
    }
    if (c.code === 'FAIR_SCALES' && input.responseTimeMs >= 3000 && input.isCorrect) {
      behaviorBoost += 0.1;
    }

    return {
      profile: c,
      nlpScore: Number(score.toFixed(3)),
      totalScore: score + behaviorBoost,
      matched: matched.slice(0, 5),
    };
  }).sort((a, b) => b.totalScore - a.totalScore);

  // En güçlü eşleşen 1 veya 2 Takımyıldızı tepki verir
  const topCandidates = scored.slice(0, input.recoveringFromWrong || (input.reflectionNote && input.reflectionNote.trim().length >= 8) ? 2 : 1);

  const reactions: ConstellationReaction[] = [];
  let totalSponsoredCoins = 0;

  const upsertStmt = db.prepare(`
    INSERT INTO constellation_affinities (
      user_id, constellation_code, affinity_score, coins_sponsored, last_message, matched_keywords_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id, constellation_code) DO UPDATE SET
      affinity_score = affinity_score + excluded.affinity_score,
      coins_sponsored = coins_sponsored + excluded.coins_sponsored,
      last_message = excluded.last_message,
      matched_keywords_json = excluded.matched_keywords_json,
      updated_at = datetime('now')
  `);

  for (const item of topCandidates) {
    const c = item.profile;
    let pool = c.correct_reactions;
    let affinityGain = 8;
    let coinsSponsored = 0;

    if (!input.isCorrect) {
      pool = c.wrong_reactions;
      affinityGain = c.code === 'RESILIENT_SHIELD' ? 10 : 4;
      coinsSponsored = c.code === 'RESILIENT_SHIELD' ? 3 : 0; // Moral desteği
    } else if (input.recoveringFromWrong) {
      pool = c.recovery_reactions;
      affinityGain = 15;
      coinsSponsored = input.isRepeatQuestion ? 3 : 8;
    } else {
      pool = c.correct_reactions;
      affinityGain = input.isRepeatQuestion ? 4 : Math.round(10 + item.nlpScore * 20);
      coinsSponsored = input.isRepeatQuestion ? 2 : Math.round(5 + item.nlpScore * 10);
    }

    // Yorum/gerekçe yazan öğrenciye ek NLP etkileşim bonusu
    if (input.reflectionNote && input.reflectionNote.trim().length >= 8) {
      affinityGain += 5;
      coinsSponsored += 2;
    }

    const msg = pool[Math.floor(Math.random() * pool.length)];
    const fullMessage =
      coinsSponsored > 0
        ? `[Takımyıldızı '${c.name}'] ${msg} (+${coinsSponsored} Jeton bağışlandı)`
        : `[Takımyıldızı '${c.name}'] ${msg}`;

    upsertStmt.run(
      input.userId,
      c.code,
      affinityGain,
      coinsSponsored,
      fullMessage,
      JSON.stringify(item.matched)
    );

    totalSponsoredCoins += coinsSponsored;
    reactions.push({
      code: c.code,
      name: c.name,
      modifier: c.modifier,
      grade: c.grade,
      message: fullMessage,
      coins_sponsored: coinsSponsored,
      affinity_gain: affinityGain,
      nlp_similarity: item.nlpScore,
      matched_keywords: item.matched,
    });
  }

  return { reactions, totalSponsoredCoins };
}

export function getUserConstellations(db: DatabaseSync, userId: number, channelId?: number) {
  const allProfiles = getAllConstellations(db, channelId);
  const rows = db
    .prepare(
      `SELECT * FROM constellation_affinities WHERE user_id = ? ORDER BY affinity_score DESC`
    )
    .all(userId) as Array<{
      constellation_code: string;
      affinity_score: number;
      coins_sponsored: number;
      is_primary_sponsor: number;
      last_message: string;
      matched_keywords_json: string;
      updated_at: string;
    }>;

  const rowMap = new Map(rows.map((r) => [r.constellation_code, r]));

  return allProfiles.map((c) => {
    const r = rowMap.get(c.code);
    const affinity = r?.affinity_score ?? 0;
    const supportLevel =
      affinity >= 60
        ? 'Güçlü Sponsor'
        : affinity >= 25
        ? 'Destekleyen Takımyıldızı'
        : affinity > 0
        ? 'İlgi Gösteriyor'
        : 'Henüz Keşfedilmedi';

    return {
      code: c.code,
      name: c.name,
      modifier: c.modifier,
      grade: c.grade,
      domain: c.domain,
      description: c.description,
      bonus_summary: c.bonus_summary,
      seal: c.seal,
      affinity_score: affinity,
      coins_sponsored: r?.coins_sponsored ?? 0,
      is_primary_sponsor: r?.is_primary_sponsor === 1,
      support_level: supportLevel,
      last_message: r?.last_message ?? null,
      matched_keywords: r ? (JSON.parse(r.matched_keywords_json) as string[]) : [],
      updated_at: r?.updated_at ?? null,
    };
  }).sort((a, b) => b.affinity_score - a.affinity_score);
}

import { z } from 'zod';

export interface GeneratedQuestionDraft {
  question_text: string;
  answer_format: 'mcq' | 'true_false' | 'fill_blank' | 'open_ended';
  options: string[];
  correct_index: number;
  expected_answer: string;
  accepted_keywords: string[];
  explanation: string;
  hint: string;
  question_type: 'definition' | 'classification' | 'scenario';
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface TeacherAiConfig {
  ai_provider?: 'gemini' | 'openai' | 'demo';
  gemini_api_key?: string;
  gemini_model?: string;
  openai_api_key?: string;
  openai_base_url?: string;
  openai_model?: string;
}

export interface GenerateQuestionsInput {
  topicTitle: string;
  outcomeCode: string;
  outcomeDescription: string;
  sourceText: string;
  count: number;
  answerFormat?: 'mixed' | 'mcq' | 'true_false' | 'fill_blank' | 'open_ended';
  questionType: 'mixed' | 'definition' | 'classification' | 'scenario';
  difficulty: 'easy' | 'medium' | 'hard';
  aiConfig?: TeacherAiConfig;
}

export interface GenerateQuestionsResult {
  provider: string;
  mode: 'live-ai' | 'local-demo';
  notice: string;
  questions: GeneratedQuestionDraft[];
}

const QuestionSchema = z.object({
  question_text: z.string().min(10),
  answer_format: z.enum(['mcq', 'true_false', 'fill_blank', 'open_ended']).default('mcq'),
  options: z.array(z.string()).default([]),
  correct_index: z.number().int().min(-1).max(3).default(0),
  expected_answer: z.string().default(''),
  accepted_keywords: z.array(z.string()).default([]),
  explanation: z.string().min(10),
  hint: z.string().min(5),
  question_type: z.enum(['definition', 'classification', 'scenario']),
  difficulty: z.enum(['easy', 'medium', 'hard']),
});

const ResponseSchema = z.object({
  questions: z.array(QuestionSchema).min(1),
});

function buildPrompt(input: GenerateQuestionsInput): string {
  const typeInstruction =
    input.questionType === 'mixed'
      ? 'Soruları dengeli biçimde dağıt: en az biri senaryo yorumlama (scenario), biri örnek sınıflandırma (classification), gerekirse biri kavramsal tanım (definition) olsun.'
      : `Tüm sorular "${input.questionType}" türünde olsun (definition: kavramsal tanım, classification: örnek sınıflandırma, scenario: sınıf içi uygulama/senaryo yorumlama).`;

  return `Sen Bilgisayar Eğitiminde Öğretim Yöntemleri (BOY) dersi için çalışan pedagojik bir soru üretim asistanısın.

GÖREV:
Aşağıdaki konu, kazanım ve öğretmen kaynak metnine SADIK KALARAK tam olarak ${input.count} adet çoktan seçmeli soru üret.

KATI KURALLAR:
1. Yalnızca verilen konu, kazanım ve kaynak metin kapsamındaki bilgileri kullan. Kapsam dışı soru KESİNLİKLE üretme.
2. ${typeInstruction}
3. Zorluk seviyesi: ${input.difficulty}.
4. Her sorunun 4 şıkkı olsun, yalnızca 1 doğru yanıt olsun.
5. "explanation" alanı, yanlış yanıt veren öğrencinin kavramı anlamasını sağlayacak öğretici ve net bir açıklama içersin (sadece "doğru şık A" yazma).
6. "hint" alanı, doğrudan cevabı vermeden öğrenciyi doğru düşünmeye yönlendiren kısa bir ipucu olsun.
7. Çıktıyı SADECE geçerli JSON formatında döndür, markdown kod bloğu veya ekstra metin ekleme.

KONU: ${input.topicTitle}
KAZANIM (${input.outcomeCode}): ${input.outcomeDescription}

ÖĞRETMEN KAYNAK METNİ:
${input.sourceText.slice(0, 6000)}

BEKLENEN JSON ŞEMASI:
{
  "questions": [
    {
      "question_text": "Soru metni...",
      "options": ["A şıkkı", "B şıkkı", "C şıkkı", "D şıkkı"],
      "correct_index": 0,
      "explanation": "Kavramsal ve açıklayıcı geri bildirim...",
      "hint": "Yönlendirici ipucu...",
      "question_type": "scenario",
      "difficulty": "${input.difficulty}"
    }
  ]
}`;
}

function extractJson(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error('YZ yanıtı geçerli JSON nesnesi içermiyor.');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

async function callGemini(prompt: string, apiKey: string, model: string): Promise<GeneratedQuestionDraft[]> {
  if (!apiKey) throw new Error('GEMINI_API_KEY tanımlı değil.');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API hatası (${res.status}): ${errText.slice(0, 240)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini API boş yanıt döndürdü.');

  const parsed = ResponseSchema.parse(extractJson(text));
  return parsed.questions;
}

async function callOpenAI(
  prompt: string,
  apiKey: string,
  baseUrlRaw: string,
  model: string
): Promise<GeneratedQuestionDraft[]> {
  if (!apiKey) throw new Error('OPENAI_API_KEY tanımlı değil.');
  const baseUrl = (baseUrlRaw || 'https://api.openai.com/v1').replace(/\/$/, '');

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'Yalnızca geçerli JSON döndüren pedagojik soru üretim asistanısın.' },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API hatası (${res.status}): ${errText.slice(0, 240)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('OpenAI API boş yanıt döndürdü.');

  const parsed = ResponseSchema.parse(extractJson(text));
  return parsed.questions;
}

function generateLocalDemoQuestions(input: GenerateQuestionsInput): GeneratedQuestionDraft[] {
  const sentences = input.sourceText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 25);

  const keySnippet =
    sentences[0] ||
    `${input.topicTitle} kapsamında ${input.outcomeDescription} ilkesi temel alınır.`;
  const secondSnippet =
    sentences[1] ||
    `Öğrencilerin aktif katılımı ve açıklayıcı geri bildirim, ${input.topicTitle} sürecinde kalıcı öğrenmeyi destekler.`;

  const types: Array<'scenario' | 'classification' | 'definition'> =
    input.questionType === 'mixed'
      ? ['scenario', 'classification', 'definition']
      : [input.questionType];

  const templates: GeneratedQuestionDraft[] = [
    {
      question_text: `[Senaryo] Bir Bilişim Teknolojileri öğretmeni "${input.topicTitle}" konusunu işlerken "${input.outcomeDescription}" kazanımına ulaşmak istemektedir. Kaynak metindeki ilkelere göre öğretmenin aşağıdakilerden hangisini yapması en uygundur?`,
      answer_format: 'mcq',
      options: [
        `Kaynakta vurgulanan yaklaşımı uygulayarak öğrencilere yönlendirici geri bildirim ve uygulama fırsatı sunmak (${keySnippet.slice(0, 75)}...)`,
        'Kazanımı değerlendirmeden yalnızca tek yönlü düz anlatımla dersi tamamlamak',
        'Öğrencilerin yaptığı hatalarda açıklama yapmadan yalnızca doğru/yanlış puanı vermek',
        'Konu kapsamı dışındaki ilgisiz etkinliklerle ders süresini doldurmak',
      ],
      correct_index: 0,
      expected_answer: '',
      accepted_keywords: [],
      explanation: `Doğru yaklaşım, "${input.outcomeCode}" kazanımı doğrultusunda öğretim sürecini aktif uygulama ve açıklayıcı geri bildirimle yapılandırmaktır. Kaynak metin özeti: ${keySnippet}`,
      hint: `"${input.outcomeCode}" kazanımının öğrenci merkezli uygulama ve geri bildirim boyutunu düşünün.`,
      question_type: 'scenario',
      difficulty: input.difficulty,
    },
    {
      question_text: `[Doğru/Yanlış] "${input.topicTitle}" kapsamında, öğrencilerin yaptığı hatalarda yalnızca "Yanlış" yazmak yerine açıklayıcı geri bildirim sunmak "${input.outcomeCode}" kazanımına ulaşmayı destekler.`,
      answer_format: 'true_false',
      options: ['Doğru', 'Yanlış'],
      correct_index: 0,
      expected_answer: 'Doğru',
      accepted_keywords: ['doğru'],
      explanation: `Doğru! Açıklayıcı geri bildirim kavram yanılgılarının giderilmesini sağlar. ${secondSnippet}`,
      hint: 'Biçimlendirici geri bildirimin öğrenme üzerindeki etkisini düşünün.',
      question_type: 'classification',
      difficulty: input.difficulty,
    },
    {
      question_text: `[Açık Uçlu Analiz] "${input.topicTitle}" konusundaki kaynak metne göre, "${input.outcomeDescription}" kazanımını sınıf içinde etkili biçimde uygulamak için hangi temel pedagojik ilkelere dikkat edilmelidir? Kısaca açıklayınız.`,
      answer_format: 'open_ended',
      options: [],
      correct_index: -1,
      expected_answer: `Aktif öğrenci katılımı, açıklayıcı geri bildirim ve uygulama odaklı etkinliklerle "${input.outcomeDescription}" kazanımı desteklenmelidir.`,
      accepted_keywords: ['geri bildirim', 'uygulama', 'kazanım', 'öğrenci', 'aktif', 'açıklama'],
      explanation: `"${input.topicTitle}" kapsamında bu kazanım, yüzeysel ezber yerine aktif uygulama ve açıklayıcı geri bildirimle kalıcı öğrenmeyi hedefler. Kaynak notu: ${keySnippet}`,
      hint: 'Yanıtınızda aktif katılım, uygulama ve açıklayıcı geri bildirim kavramlarına değinin.',
      question_type: 'scenario',
      difficulty: input.difficulty,
    },
  ];

  const desiredFormat = input.answerFormat || 'mixed';
  const results: GeneratedQuestionDraft[] = [];
  for (let i = 0; i < input.count; i++) {
    const desiredType = types[i % types.length];
    const base =
      desiredFormat !== 'mixed'
        ? templates.find((t) => t.answer_format === desiredFormat) || templates[i % templates.length]
        : templates[i % templates.length];
    results.push({
      ...base,
      question_text: i >= templates.length ? `${base.question_text} (Varyasyon #${i + 1})` : base.question_text,
      question_type: desiredType,
      difficulty: input.difficulty,
    });
  }
  return results;
}

export async function generateQuestions(input: GenerateQuestionsInput): Promise<GenerateQuestionsResult> {
  const cfg = input.aiConfig;
  const preferred = (cfg?.ai_provider || process.env.AI_PROVIDER || 'gemini').toLowerCase();
  const geminiKey = (cfg?.gemini_api_key ?? '').trim();
  const geminiModel = cfg?.gemini_model?.trim() || process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const openaiKey = (cfg?.openai_api_key ?? '').trim();
  const openaiBase = cfg?.openai_base_url?.trim() || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
  const openaiModel = cfg?.openai_model?.trim() || process.env.OPENAI_MODEL || 'gpt-4o-mini';

  const prompt = buildPrompt(input);

  if (preferred === 'gemini' && geminiKey) {
    const questions = await callGemini(prompt, geminiKey, geminiModel);
    return {
      provider: `gemini:${geminiModel}`,
      mode: 'live-ai',
      notice: 'Sorular kendi Google Gemini API anahtarınız üzerinden üretildi. Öğrencilere açılmadan önce onayınız gerekir.',
      questions,
    };
  }

  if (preferred === 'openai' && openaiKey) {
    const questions = await callOpenAI(prompt, openaiKey, openaiBase, openaiModel);
    return {
      provider: `openai:${openaiModel}`,
      mode: 'live-ai',
      notice: 'Sorular kendi OpenAI uyumlu API anahtarınız üzerinden üretildi. Öğrencilere açılmadan önce onayınız gerekir.',
      questions,
    };
  }

  const questions = generateLocalDemoQuestions(input);
  return {
    provider: 'local-demo-generator',
    mode: 'local-demo',
    notice:
      'Hesabınız için henüz kişisel YZ API anahtarı girilmediği için yerel kaynak-tabanlı demo soru üretici kullanıldı. Yukarıdaki "API Anahtarı Gir / Değiştir" bölümünden kendi Gemini veya OpenAI anahtarınızı ekleyebilirsiniz.',
    questions,
  };
}

// --- YZ İLE TAKIMYILDIZI & ETKİNLİK ÜRETİCİLERİ ---
async function callRawJsonAi(prompt: string, cfg?: TeacherAiConfig): Promise<{ provider: string; mode: 'live-ai' | 'local-demo'; data: unknown } | null> {
  const preferred = (cfg?.ai_provider || process.env.AI_PROVIDER || 'gemini').toLowerCase();
  const geminiKey = (cfg?.gemini_api_key ?? '').trim();
  const geminiModel = cfg?.gemini_model?.trim() || process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const openaiKey = (cfg?.openai_api_key ?? '').trim();
  const openaiBase = (cfg?.openai_base_url?.trim() || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const openaiModel = cfg?.openai_model?.trim() || process.env.OPENAI_MODEL || 'gpt-4o-mini';

  if (preferred === 'gemini' && geminiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.6, responseMimeType: 'application/json' },
      }),
    });
    if (!res.ok) throw new Error(`Gemini API hatası (${res.status})`);
    const d = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const txt = d.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!txt) throw new Error('Gemini boş yanıt döndürdü.');
    return { provider: `gemini:${geminiModel}`, mode: 'live-ai', data: extractJson(txt) };
  }

  if (preferred === 'openai' && openaiKey) {
    const res = await fetch(`${openaiBase}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
      body: JSON.stringify({
        model: openaiModel,
        temperature: 0.6,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'Yalnızca geçerli JSON döndüren eğitsel oyunlaştırma tasarım asistanısın.' },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI API hatası (${res.status})`);
    const d = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const txt = d.choices?.[0]?.message?.content;
    if (!txt) throw new Error('OpenAI boş yanıt döndürdü.');
    return { provider: `openai:${openaiModel}`, mode: 'live-ai', data: extractJson(txt) };
  }

  return null;
}

const AiConstellationSchema = z.object({
  name: z.string().min(3).max(80),
  modifier: z.string().min(3).max(100),
  grade: z.enum(['Tarihi', 'Anlatı', 'Efsanevi']).default('Anlatı'),
  domain: z.string().min(3).max(120),
  description: z.string().min(10).max(400),
  corpus_text: z.string().min(10).max(500),
  seal_name: z.string().min(3).max(80),
  seal_effect_type: z.enum(['coin_boost', 'xp_boost', 'hint_discount', 'retry_shield', 'team_boost']).default('xp_boost'),
  seal_effect_value: z.number().min(0.05).max(30).default(0.2),
  seal_description: z.string().min(10).max(300),
  mission_title: z.string().min(3).max(100),
  mission_template: z.string().min(10).max(300),
  target_count: z.number().int().min(1).max(10).default(2),
});

export async function generateConstellationWithAI(input: {
  promptText: string;
  topicTitle?: string;
  aiConfig?: TeacherAiConfig;
}) {
  const prompt = `Sen eğitsel bir oyunlaştırma platformu ("Kozmik Akış") için telifsiz, özgün bir Takımyıldızı (mentor figürü) ve Yıldız Mührü tasarlayan asistansın.
Öğretmenin isteği: "${input.promptText}"
İlgili ders konusu: "${input.topicTitle || 'Genel Bilişim Eğitimi'}"

KURALLAR:
1. Hiçbir telifli eser/karakter adı kullanma; tamamen özgün Türkçe eğitsel bir Takımyıldızı adı ve unvanı üret.
2. "corpus_text" alanında bu Takımyıldızının öğrencilerin yanıtlarıyla NLP eşleşmesi için 12-18 Türkçe anahtar kelimeyi boşlukla ayırarak yaz.
3. "seal_effect_type" şunlardan biri olmalı: coin_boost (0.15-0.25), xp_boost (0.15-0.3), hint_discount (0.3-0.5), retry_shield (15-25), team_boost (0.2-0.35).
4. SADECE geçerli JSON döndür:
{
  "name": "...",
  "modifier": "...",
  "grade": "Anlatı",
  "domain": "...",
  "description": "...",
  "corpus_text": "kelime1 kelime2 ...",
  "seal_name": "... Mührü",
  "seal_effect_type": "xp_boost",
  "seal_effect_value": 0.2,
  "seal_description": "...",
  "mission_title": "...",
  "mission_template": "...",
  "target_count": 2
}`;

  const raw = await callRawJsonAi(prompt, input.aiConfig);
  if (raw) {
    return {
      provider: raw.provider,
      mode: raw.mode,
      constellation: AiConstellationSchema.parse(raw.data),
    };
  }

  const theme = input.promptText.trim();
  const shortTitle = theme.split(/\s+/).slice(0, 3).join(' ') || 'Bilgi';
  return {
    provider: 'local-demo-generator',
    mode: 'local-demo' as const,
    constellation: {
      name: `${shortTitle} Gözlemcisi`,
      modifier: `${input.topicTitle || shortTitle} Alanının Yol Göstericisi`,
      grade: 'Anlatı' as const,
      domain: input.topicTitle || theme.slice(0, 80),
      description: `"${theme}" alanında derin kavramsal çözümleme yapan ve açıklayıcı yanıtlar üreten Yıldız Yolcularını destekler.`,
      corpus_text: `${theme} ${input.topicTitle || ''} kavram analiz uygulama senaryo çözüm yöntem strateji öğrenme geri bildirim`.toLowerCase(),
      seal_name: `${shortTitle} Mührü`,
      seal_effect_type: 'xp_boost' as const,
      seal_effect_value: 0.2,
      seal_description: 'Alıştırmalarda +%20 ekstra XP kazandırır ve alan içi kavram ustalığını destekler.',
      mission_title: `${shortTitle} Ustalık Görevi`,
      mission_template: `"${shortTitle}" odaklı onaylı sorularda 2 doğru çözüm tamamla.`,
      target_count: 2,
    },
  };
}

const AiEventSchema = z.object({
  title: z.string().min(4).max(140),
  description: z.string().min(15).max(800),
  min_attempts_required: z.number().int().min(0).max(20).default(1),
  suggested_type: z.enum(['sponsor_ceremony', 'class_activity']).default('sponsor_ceremony'),
});

export async function generateEventWithAI(input: {
  promptText: string;
  topicTitle?: string;
  aiConfig?: TeacherAiConfig;
}) {
  const prompt = `Sen "Kozmik Akış" eğitsel oyunlaştırma platformu için öğretmen adına sınıf içi etkinlik veya senaryo arası Sponsor Seçimi Töreni tasarlayan asistansın.
Öğretmenin isteği: "${input.promptText}"
İlgili konu: "${input.topicTitle || 'Genel Ders Kapsamı'}"

KURALLAR:
1. Telifsiz, motive edici, pedagojik olarak kapsayıcı bir etkinlik başlığı ve açıklaması (görev adımları + öğrenme amacı) yaz.
2. SADECE geçerli JSON döndür:
{
  "title": "Etkinlik veya Tören Başlığı",
  "description": "Öğrencilere gösterilecek anlaşılır görev ve katılım açıklaması...",
  "min_attempts_required": 1,
  "suggested_type": "sponsor_ceremony"
}`;

  const raw = await callRawJsonAi(prompt, input.aiConfig);
  if (raw) {
    return {
      provider: raw.provider,
      mode: raw.mode,
      event: AiEventSchema.parse(raw.data),
    };
  }

  const theme = input.promptText.trim();
  return {
    provider: 'local-demo-generator',
    mode: 'local-demo' as const,
    event: {
      title: `${input.topicTitle ? `${input.topicTitle}: ` : ''}${theme.slice(0, 60)} Etkinliği`,
      description: `Sevgili Yıldız Yolcuları! "${theme}" teması kapsamında bu ara etkinlik açılmıştır.\n\n1) En az 1 onaylı alıştırmayı tamamlayarak hazır bulunuşluğunuzu gösterin.\n2) Takımyıldızları sekmesinden alanınıza uygun bir Takımyıldızı ile sözleşme imzalayın veya Sınıf Dosyaları alanına kısa değerlendirme notunuzu yükleyin.\n3) Ek görevi tamamladığınızda özel Yıldız Mührünü kalıcı olarak kazanacaksınız!`,
      min_attempts_required: 1,
      suggested_type: 'sponsor_ceremony' as const,
    },
  };
}

const AiWebGameSchema = z.object({
  title: z.string().min(3).max(120),
  description: z.string().min(5).max(400),
  html_content: z.string().min(80),
});

function buildDemoPlayableHtmlGame(theme: string, topicTitle?: string): string {
  const safeTitle = (topicTitle ? `${topicTitle} — ${theme}` : theme).replace(/[<>&"]/g, '').slice(0, 70);
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTitle}</title>
<style>
  body { margin:0; font-family: system-ui, sans-serif; background:#040a18; color:#e2e8f0; padding:18px; }
  .box { max-width:680px; margin:0 auto; background:#0b1730; border:1px solid #38bdf8; border-radius:14px; padding:18px; }
  h1 { font-size:18px; color:#7dd3fc; margin:0 0 6px; }
  p { font-size:13px; color:#cbd5e1; margin:0 0 14px; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
  button.card { text-align:left; padding:12px; border-radius:10px; border:1px solid #334155; background:#0f172a; color:#f8fafc; cursor:pointer; font-size:13px; transition:.15s; }
  button.card:hover:not(:disabled) { border-color:#38bdf8; }
  button.card.selected { border-color:#fde047; background:#1e293b; }
  button.card.matched { border-color:#34d399; background:#064e3b; color:#d1fae5; cursor:default; }
  .status { margin-top:14px; font-size:13px; font-weight:700; color:#fde047; min-height:20px; }
</style>
</head>
<body>
<div class="box">
  <h1>[ ETKİNLİK OYUNU ] ${safeTitle}</h1>
  <p>Soldaki kavramı seçip sağdaki doğru açıklamayla eşleştirin. Tüm eşleşmeler bitince puanınız sisteme otomatik işlenir!</p>
  <div class="grid">
    <div id="leftCol" style="display:flex;flex-direction:column;gap:8px;"></div>
    <div id="rightCol" style="display:flex;flex-direction:column;gap:8px;"></div>
  </div>
  <div id="status" class="status" role="status" aria-live="polite"></div>
</div>
<script>
const pairs = [
  { id: 1, left: "Ayrıştırma", right: "Büyük problemi küçük yönetilebilir parçalara bölme" },
  { id: 2, left: "Soyutlama", right: "Gereksiz ayrıntıları ayıklayıp temel modeli kurma" },
  { id: 3, left: "Örüntü Tanıma", right: "Farklı durumlardaki benzerlik ve tekrarları yakalama" },
  { id: 4, left: "Algoritma", right: "Problemi çözen adım adım kesin yönergeler dizisi" }
];
let selLeft = null, matched = 0, mistakes = 0;
const leftCol = document.getElementById('leftCol');
const rightCol = document.getElementById('rightCol');
const statusEl = document.getElementById('status');
const shuffledRight = [...pairs].sort(() => Math.random() - 0.5);

pairs.forEach(p => {
  const b = document.createElement('button');
  b.className = 'card'; b.textContent = p.left; b.dataset.id = p.id;
  b.onclick = () => {
    if (b.classList.contains('matched')) return;
    document.querySelectorAll('#leftCol .card').forEach(x => x.classList.remove('selected'));
    b.classList.add('selected'); selLeft = p.id;
    statusEl.textContent = p.left + ' seçildi — şimdi sağdan açıklamasını seçin.';
  };
  leftCol.appendChild(b);
});

shuffledRight.forEach(p => {
  const b = document.createElement('button');
  b.className = 'card'; b.textContent = p.right; b.dataset.id = p.id;
  b.onclick = () => {
    if (b.classList.contains('matched') || !selLeft) return;
    if (selLeft === p.id) {
      b.classList.add('matched');
      document.querySelector('#leftCol .card[data-id="'+selLeft+'"]').classList.add('matched');
      document.querySelector('#leftCol .card[data-id="'+selLeft+'"]').classList.remove('selected');
      matched++; selLeft = null;
      statusEl.textContent = 'Doğru eşleşme! (' + matched + '/' + pairs.length + ')';
      if (matched === pairs.length) {
        const score = Math.max(40, 100 - mistakes * 10);
        statusEl.textContent = 'Tebrikler! Oyunu tamamladınız. Skor: ' + score + '/100';
        window.parent.postMessage({ type: 'KOZMIK_GAME_COMPLETE', score, maxScore: 100 }, '*');
      }
    } else {
      mistakes++;
      statusEl.textContent = 'Bu eşleşme uymadı, tekrar deneyin!';
    }
  };
  rightCol.appendChild(b);
});
</script>
</body>
</html>`;
}

export async function generateWebGameWithAI(input: {
  promptText: string;
  topicTitle?: string;
  aiConfig?: TeacherAiConfig;
}) {
  const prompt = `Sen eğitsel etkileşimli HTML5 mini oyunlar tasarlayan bir yapay zekâ geliştiricisisin.
Öğretmenin isteği: "${input.promptText}"
İlgili ders konusu: "${input.topicTitle || 'Bilişim Eğitimi'}"

KURALLAR:
1. Tek dosyada çalışan, harici CDN/internet bağımlılığı OLMAYAN, tamamen kendi içinde çalışan (inline CSS + inline JS) etkileşimli ve eğlenceli bir HTML5 web etkinlik oyunu üret (ör. kart eşleştirme, sıralama, hızlı doğru/yanlış, mini bulmaca vb.).
2. Koyu kozmik mavi (#040a18 zemin, #38bdf8 vurgular, okunaklı beyaz metin) ve klavye/ekran okuyucu dostu (button, aria-live) olsun.
3. Öğrenci oyunu bitirdiğinde mutlaka şu satırı çalıştır:
   window.parent.postMessage({ type: 'KOZMIK_GAME_COMPLETE', score: KAZANILAN_PUAN, maxScore: 100 }, '*');
4. SADECE geçerli JSON döndür:
{
  "title": "Oyun Başlığı",
  "description": "Öğrenciler için kısa oynanış açıklaması",
  "html_content": "<!doctype html><html lang='tr'>...</html>"
}`;

  const raw = await callRawJsonAi(prompt, input.aiConfig);
  if (raw) {
    return {
      provider: raw.provider,
      mode: raw.mode,
      game: AiWebGameSchema.parse(raw.data),
    };
  }

  return {
    provider: 'local-demo-generator',
    mode: 'local-demo' as const,
    game: {
      title: `${input.topicTitle ? `${input.topicTitle}: ` : ''}${input.promptText.slice(0, 50)} (Eşleştirme Oyunu)`,
      description: 'Kavramları doğru açıklamalarıyla eşleştirerek puan ve Jeton kazandığınız etkileşimli HTML5 mini etkinlik oyunu.',
      html_content: buildDemoPlayableHtmlGame(input.promptText, input.topicTitle),
    },
  };
}

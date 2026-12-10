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

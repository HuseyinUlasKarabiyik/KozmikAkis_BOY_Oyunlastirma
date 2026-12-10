import { tokenizeTurkish } from './constellationNlp';

export interface TextEvaluationResult {
  is_correct: boolean;
  score_percent: number;
  matched_keywords: string[];
  missing_keywords: string[];
  feedback_summary: string;
}

function normalizeText(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-zçğıöşü0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Boşluk doldurma (fill_blank) ve Açık Uçlu (open_ended) sorular için
 * basit Türkçe NLP değerlendirme motoru:
 * - Türkçe normalizasyon, kök bulma ve anahtar kavram eşleştirmesi yapar.
 */
export function evaluateTextAnswer(
  format: 'fill_blank' | 'open_ended',
  studentAnswer: string,
  expectedAnswer: string,
  acceptedKeywords: string[]
): TextEvaluationResult {
  const cleanedStudent = normalizeText(studentAnswer);
  if (!cleanedStudent) {
    return {
      is_correct: false,
      score_percent: 0,
      matched_keywords: [],
      missing_keywords: acceptedKeywords,
      feedback_summary: 'Boş yanıt gönderildi. Lütfen kavramı veya gerekçenizi yazın.',
    };
  }

  const studentTokens = new Set(tokenizeTurkish(studentAnswer));

  if (format === 'fill_blank') {
    const candidates = [expectedAnswer, ...acceptedKeywords]
      .map((c) => normalizeText(c))
      .filter(Boolean);

    // Doğrudan eşleşme veya kök eşleşmesi
    const exactMatch = candidates.some(
      (cand) => cleanedStudent === cand || cleanedStudent.includes(cand) || cand.includes(cleanedStudent)
    );

    const candidateStems = new Set(candidates.flatMap((c) => tokenizeTurkish(c)));
    const matched = [...candidateStems].filter((st) => studentTokens.has(st));
    const isCorrect = exactMatch || (candidateStems.size > 0 && matched.length >= Math.min(1, candidateStems.size));

    return {
      is_correct: isCorrect,
      score_percent: isCorrect ? 100 : 0,
      matched_keywords: matched,
      missing_keywords: isCorrect ? [] : [expectedAnswer],
      feedback_summary: isCorrect
        ? `Doğru kavram! Beklenen yanıt: "${expectedAnswer}".`
        : `Beklenen temel kavram: "${expectedAnswer}". Açıklamayı inceleyip benzer bir soruda tekrar deneyin.`,
    };
  }

  // open_ended: Anahtar kavram rubriği + kök eşleşme oranı
  const rubricTerms =
    acceptedKeywords.length > 0
      ? acceptedKeywords
      : [...new Set(tokenizeTurkish(expectedAnswer))].slice(0, 6);

  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

  for (const kw of rubricTerms) {
    const kwNorm = normalizeText(kw);
    const kwStems = tokenizeTurkish(kw);
    const hit =
      cleanedStudent.includes(kwNorm) ||
      (kwStems.length > 0 && kwStems.every((s) => studentTokens.has(s))) ||
      kwStems.some((s) => studentTokens.has(s));

    if (hit) matchedKeywords.push(kw);
    else missingKeywords.push(kw);
  }

  const ratio = rubricTerms.length > 0 ? matchedKeywords.length / rubricTerms.length : 0;
  const wordCountBonus = cleanedStudent.split(' ').length >= 6 ? 0.1 : 0;
  const scorePercent = Math.min(100, Math.round((ratio + (matchedKeywords.length > 0 ? wordCountBonus : 0)) * 100));
  const isCorrect = scorePercent >= 55;

  return {
    is_correct: isCorrect,
    score_percent: scorePercent,
    matched_keywords: matchedKeywords,
    missing_keywords: missingKeywords,
    feedback_summary: isCorrect
      ? `Açık uçlu yanıtınız temel kavramların %${scorePercent} kadarını kapsıyor. Örnek yanıtla karşılaştırabilirsiniz.`
      : `Yanıtınız beklenen temel kavramların %${scorePercent} kadarını içeriyor. Eksik kalan kavramlara (${missingKeywords.slice(0, 3).join(', ')}) dikkat ederek açıklamayı inceleyin.`,
  };
}

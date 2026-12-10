import { DatabaseSync } from 'node:sqlite';

export type MasteryStatus = 'not_started' | 'needs_remediation' | 'in_progress' | 'mastered';

export interface OutcomeMastery {
  outcome_id: number;
  topic_id: number;
  topic_title: string;
  code: string;
  description: string;
  total_attempts: number;
  correct_attempts: number;
  distinct_questions_attempted: number;
  distinct_questions_correct: number;
  repeat_correct_attempts: number;
  accuracy: number;
  last_is_correct: boolean | null;
  last_question_id: number | null;
  status: MasteryStatus;
  approved_question_count: number;
}

export interface AdaptiveSelection {
  question: {
    id: number;
    channel_id: number;
    topic_id: number;
    topic_title: string;
    outcome_id: number;
    outcome_code: string;
    outcome_description: string;
    question_text: string;
    answer_format: 'mcq' | 'true_false' | 'fill_blank' | 'open_ended' | 'file_upload';
    options: string[];
    question_type: string;
    difficulty: string;
    has_hint: boolean;
    previously_attempted: boolean;
  } | null;
  selection_reason: string;
  mastery_summary: OutcomeMastery[];
}

/**
 * Pedagojik Ustalık (Mastery) Kuralı:
 * - Tek bir doğru yanıt konuya hâkimiyet olarak kabul EDİLMEZ.
 * - Aynı soruyu tekrar çözüp doğru yapmak "hatırlama", farklı bir soruda doğru yapmak
 *   "kazanım başarısı" olarak ayrı izlenir.
 * - Ustalık (mastered) koşulu:
 *   1) En az 2 FARKLI onaylı soruda doğru yanıt (havuzda yalnızca 1 soru varsa min 2 doğru deneme + %75 başarı)
 *   2) Kazanım genel doğruluk oranı >= %65
 *   3) Son deneme doğru olmalı
 */
export function computeOutcomeMastery(
  db: DatabaseSync,
  userId: number,
  channelId: number,
  topicId?: number
): OutcomeMastery[] {
  const outcomes = db
    .prepare(
      `
      SELECT lo.id AS outcome_id, lo.topic_id, t.title AS topic_title, lo.code, lo.description,
             (SELECT COUNT(*) FROM questions q WHERE q.outcome_id = lo.id AND q.status = 'approved') AS approved_question_count
      FROM learning_outcomes lo
      JOIN topics t ON t.id = lo.topic_id
      WHERE t.channel_id = ? ${topicId ? 'AND t.id = ?' : ''}
      ORDER BY t.order_index ASC, lo.id ASC
      `
    )
    .all(...(topicId ? [channelId, topicId] : [channelId])) as Array<{
      outcome_id: number;
      topic_id: number;
      topic_title: string;
      code: string;
      description: string;
      approved_question_count: number;
    }>;

  const attemptStmt = db.prepare(`
    SELECT question_id, is_correct, is_repeat_question
    FROM attempts
    WHERE user_id = ? AND outcome_id = ?
    ORDER BY id ASC
  `);

  return outcomes.map((o) => {
    const rows = attemptStmt.all(userId, o.outcome_id) as Array<{
      question_id: number;
      is_correct: number;
      is_repeat_question: number;
    }>;

    const total_attempts = rows.length;
    const correct_attempts = rows.filter((r) => r.is_correct === 1).length;
    const distinctAttempted = new Set(rows.map((r) => r.question_id));
    const distinctCorrect = new Set(
      rows.filter((r) => r.is_correct === 1).map((r) => r.question_id)
    );
    const repeat_correct_attempts = rows.filter(
      (r) => r.is_correct === 1 && r.is_repeat_question === 1
    ).length;

    const accuracy = total_attempts > 0 ? Math.round((correct_attempts / total_attempts) * 100) : 0;
    const last = rows.length > 0 ? rows[rows.length - 1] : null;
    const last_is_correct = last ? last.is_correct === 1 : null;
    const last_question_id = last ? last.question_id : null;

    let status: MasteryStatus = 'not_started';
    if (total_attempts === 0) {
      status = 'not_started';
    } else if (last_is_correct === false) {
      status = 'needs_remediation';
    } else {
      const requiredDistinct = Math.min(2, Math.max(1, o.approved_question_count));
      const metDistinct =
        o.approved_question_count >= 2
          ? distinctCorrect.size >= requiredDistinct
          : correct_attempts >= 2;
      if (metDistinct && accuracy >= 65 && last_is_correct === true) {
        status = 'mastered';
      } else {
        status = 'in_progress';
      }
    }

    return {
      outcome_id: o.outcome_id,
      topic_id: o.topic_id,
      topic_title: o.topic_title,
      code: o.code,
      description: o.description,
      total_attempts,
      correct_attempts,
      distinct_questions_attempted: distinctAttempted.size,
      distinct_questions_correct: distinctCorrect.size,
      repeat_correct_attempts,
      accuracy,
      last_is_correct,
      last_question_id,
      status,
      approved_question_count: o.approved_question_count,
    };
  });
}

/**
 * Adaptif Soru Seçme Algoritması:
 * 1) Yalnızca onaylı (status = 'approved') sorular havuza alınır.
 * 2) Öncelik sırası:
 *    - Öncelik 1: 'needs_remediation' (son denemede hata yapılan kazanım) ->
 *      Aynı soruyu ezberlemeyi önlemek için AYNI KAZANIMDAN FARKLI bir soru seçilir.
 *    - Öncelik 2: 'in_progress' (henüz ustalığa ulaşmamış kazanım) ->
 *      Daha önce doğru çözülmeyen yeni bir soru seçilir.
 *    - Öncelik 3: 'not_started' (hiç çalışılmamış kazanım) ->
 *      Tanım -> Sınıflandırma -> Senaryo ilerleyişine göre yeni soru seçilir.
 *    - Öncelik 4: 'mastered' (pekiştirme/tekrar) ->
 *      En az çözülmüş onaylı soru seçilir.
 */
export function selectNextAdaptiveQuestion(
  db: DatabaseSync,
  userId: number,
  channelId: number,
  topicId?: number
): AdaptiveSelection {
  const mastery = computeOutcomeMastery(db, userId, channelId, topicId);
  const eligibleOutcomes = mastery.filter((m) => m.approved_question_count > 0);

  if (eligibleOutcomes.length === 0) {
    return {
      question: null,
      selection_reason: 'Bu kapsamda henüz Dokkaebi tarafından onaylanmış soru bulunmuyor.',
      mastery_summary: mastery,
    };
  }

  const priorityOrder: MasteryStatus[] = [
    'needs_remediation',
    'in_progress',
    'not_started',
    'mastered',
  ];

  let targetOutcome: OutcomeMastery | null = null;
  for (const st of priorityOrder) {
    const candidates = eligibleOutcomes.filter((o) => o.status === st);
    if (candidates.length > 0) {
      // Within same status, prioritize lowest accuracy / fewest distinct correct
      candidates.sort((a, b) => a.distinct_questions_correct - b.distinct_questions_correct || a.accuracy - b.accuracy);
      targetOutcome = candidates[0];
      break;
    }
  }

  if (!targetOutcome) {
    targetOutcome = eligibleOutcomes[0];
  }

  const approvedQuestions = db
    .prepare(
      `
      SELECT q.*, t.title AS topic_title, lo.code AS outcome_code, lo.description AS outcome_description
      FROM questions q
      JOIN topics t ON t.id = q.topic_id
      JOIN learning_outcomes lo ON lo.id = q.outcome_id
      WHERE q.outcome_id = ? AND q.status = 'approved'
      ORDER BY
        CASE q.question_type WHEN 'definition' THEN 1 WHEN 'classification' THEN 2 ELSE 3 END,
        q.id ASC
      `
    )
    .all(targetOutcome.outcome_id) as Array<{
      id: number;
      channel_id: number;
      topic_id: number;
      topic_title: string;
      outcome_id: number;
      outcome_code: string;
      outcome_description: string;
      question_text: string;
      answer_format: 'mcq' | 'true_false' | 'fill_blank' | 'open_ended' | 'file_upload';
      options_json: string;
      question_type: string;
      difficulty: string;
      hint: string;
    }>;

  const userAttempts = db
    .prepare(`SELECT question_id, is_correct FROM attempts WHERE user_id = ? AND outcome_id = ?`)
    .all(userId, targetOutcome.outcome_id) as Array<{ question_id: number; is_correct: number }>;

  const attemptedCountMap = new Map<number, number>();
  const correctlySolvedSet = new Set<number>();
  for (const a of userAttempts) {
    attemptedCountMap.set(a.question_id, (attemptedCountMap.get(a.question_id) || 0) + 1);
    if (a.is_correct === 1) correctlySolvedSet.add(a.question_id);
  }

  // Prefer unseen question first, then a question different from last_question_id, then least attempted
  const unseen = approvedQuestions.filter((q) => !attemptedCountMap.has(q.id));
  const differentFromLastAndNotSolved = approvedQuestions.filter(
    (q) => q.id !== targetOutcome!.last_question_id && !correctlySolvedSet.has(q.id)
  );
  const differentFromLast = approvedQuestions.filter((q) => q.id !== targetOutcome!.last_question_id);

  let chosen =
    unseen[0] ||
    differentFromLastAndNotSolved[0] ||
    differentFromLast.sort((a, b) => (attemptedCountMap.get(a.id) || 0) - (attemptedCountMap.get(b.id) || 0))[0] ||
    approvedQuestions[0];

  const reasonMap: Record<MasteryStatus, string> = {
    needs_remediation: `Zorlanılan kazanım (${targetOutcome.code}) için farklı bir onaylı soruyla pekiştirme önerildi.`,
    in_progress: `Henüz ustalaşılmamış kazanım (${targetOutcome.code}) için yeni bir soruyla derinleştirme yapılıyor (tek doğru hâkimiyet sayılmaz).`,
    not_started: `Yeni kazanım (${targetOutcome.code}) başlatılıyor.`,
    mastered: `Tüm kazanımlar ustalık seviyesinde; kalıcılık için pekiştirme sorusu seçildi (${targetOutcome.code}).`,
  };

  return {
    question: {
      id: chosen.id,
      channel_id: chosen.channel_id,
      topic_id: chosen.topic_id,
      topic_title: chosen.topic_title,
      outcome_id: chosen.outcome_id,
      outcome_code: chosen.outcome_code,
      outcome_description: chosen.outcome_description,
      question_text: chosen.question_text,
      answer_format: chosen.answer_format || 'mcq',
      options: JSON.parse(chosen.options_json) as string[],
      question_type: chosen.question_type,
      difficulty: chosen.difficulty,
      has_hint: Boolean(chosen.hint && chosen.hint.trim().length > 0),
      previously_attempted: attemptedCountMap.has(chosen.id),
    },
    selection_reason: reasonMap[targetOutcome.status],
    mastery_summary: mastery,
  };
}

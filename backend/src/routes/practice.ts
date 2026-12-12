import { Router } from 'express';
import { z } from 'zod';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { getDb } from '../db/database';
import { requireAuth, type AuthRequest } from '../middleware/auth';
import { computeOutcomeMastery, selectNextAdaptiveQuestion } from '../services/adaptiveEngine';
import {
  advanceSponsorMissions,
  awardUserProgress,
  evaluateAndUnlockStories,
  getActiveBonuses,
} from '../services/gamificationService';
import { wsHub } from '../services/wsHub';
import { evaluateConstellationSupport } from '../services/constellationNlp';
import { evaluateTextAnswer } from '../services/textEvaluator';

const router = Router();
router.use(requireAuth);

const submissionsDir = path.resolve(process.cwd(), 'uploads', 'submissions');
fs.mkdirSync(submissionsDir, { recursive: true });
const submissionUpload = multer({
  dest: submissionsDir,
  limits: { fileSize: 15 * 1024 * 1024 },
});

const SubmitSchema = z.object({
  selected_index: z.number().int().min(-1).max(3).optional().default(-1),
  text_answer: z.string().max(1500).optional().default(''),
  used_hint: z.boolean().optional().default(false),
  response_time_ms: z.number().int().min(0).optional().default(5000),
  reflection_note: z.string().max(280).optional().default(''),
});

router.get('/channels/:channelId/next', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  const topicId = req.query.topicId ? Number(req.query.topicId) : undefined;
  const db = getDb();

  const selection = selectNextAdaptiveQuestion(db, req.user!.id, channelId, topicId);
  const bonuses = getActiveBonuses(db, req.user!.id);
  const hintCost = Math.max(2, Math.round(10 * (1 - bonuses.hintDiscountRatio)));

  res.json({
    ...selection,
    hint_cost: hintCost,
    active_bonuses: bonuses,
  });
});

router.post('/questions/:questionId/hint', (req: AuthRequest, res) => {
  const questionId = Number(req.params.questionId);
  const db = getDb();

  const q = db
    .prepare(`SELECT id, hint, status FROM questions WHERE id = ? AND status = 'approved'`)
    .get(questionId) as { id: number; hint: string; status: string } | undefined;

  if (!q) {
    res.status(404).json({ error: 'Onaylı soru bulunamadı.' });
    return;
  }

  const bonuses = getActiveBonuses(db, req.user!.id);
  const cost = Math.max(2, Math.round(10 * (1 - bonuses.hintDiscountRatio)));

  const user = db.prepare('SELECT coins FROM users WHERE id = ?').get(req.user!.id) as { coins: number };
  const charged = user.coins >= cost ? cost : 0; // Pedagojik önlem: Jetonu biten öğrenci ipucundan mahrum kalmaz!
  if (charged > 0) {
    db.prepare('UPDATE users SET coins = coins - ? WHERE id = ?').run(charged, req.user!.id);
  }

  res.json({
    hint: q.hint || 'Sorudaki senaryo ve kazanım anahtar kavramlarına odaklanın.',
    coins_spent: charged,
    free_support_applied: charged === 0,
  });
});

router.post('/questions/:questionId/submit', (req: AuthRequest, res) => {
  const questionId = Number(req.params.questionId);
  const parsed = SubmitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz yanıt gönderimi.' });
    return;
  }

  const db = getDb();
  // KRİTİK KURAL: Yalnızca onaylı sorular yanıtlanabilir!
  const q = db
    .prepare(
      `SELECT q.*, lo.description AS outcome_description
       FROM questions q
       JOIN learning_outcomes lo ON lo.id = q.outcome_id
       WHERE q.id = ? AND q.status = 'approved'`
    )
    .get(questionId) as
    | {
        id: number;
        channel_id: number;
        topic_id: number;
        outcome_id: number;
        outcome_description: string;
        question_text: string;
        answer_format: 'mcq' | 'true_false' | 'fill_blank' | 'open_ended';
        options_json: string;
        correct_index: number;
        expected_answer: string;
        accepted_keywords_json: string;
        explanation: string;
        hint: string;
        question_type: string;
        difficulty: string;
      }
    | undefined;

  if (!q) {
    res.status(404).json({ error: 'Bu soru onaylı değil veya bulunamadı.' });
    return;
  }

  const prevSameQuestion = db
    .prepare('SELECT COUNT(*) AS cnt FROM attempts WHERE user_id = ? AND question_id = ?')
    .get(req.user!.id, q.id) as { cnt: number };
  const isRepeatQuestion = prevSameQuestion.cnt > 0 ? 1 : 0;

  const prevOutcomeLast = db
    .prepare(
      'SELECT is_correct FROM attempts WHERE user_id = ? AND outcome_id = ? ORDER BY id DESC LIMIT 1'
    )
    .get(req.user!.id, q.outcome_id) as { is_correct: number } | undefined;
  const recoveringFromWrong = prevOutcomeLast && prevOutcomeLast.is_correct === 0;

  const answerFormat = q.answer_format || 'mcq';
  const parsedOptions = JSON.parse(q.options_json || '[]') as string[];

  let isCorrect = 0;
  let nlpScore = 0;
  let textEval: ReturnType<typeof evaluateTextAnswer> | null = null;
  let selectedOptionText = '';

  if (answerFormat === 'fill_blank' || answerFormat === 'open_ended') {
    const keywords = JSON.parse(q.accepted_keywords_json || '[]') as string[];
    textEval = evaluateTextAnswer(answerFormat, parsed.data.text_answer, q.expected_answer, keywords);
    isCorrect = textEval.is_correct ? 1 : 0;
    nlpScore = textEval.score_percent;
    selectedOptionText = parsed.data.text_answer;
  } else {
    isCorrect = parsed.data.selected_index === q.correct_index ? 1 : 0;
    nlpScore = isCorrect === 1 ? 100 : 0;
    selectedOptionText = parsedOptions[parsed.data.selected_index] || '';
  }

  const bonuses = getActiveBonuses(db, req.user!.id);

  // Anti-gaming: aşırı hızlı (<1.5sn) rastgele tıklamalarda tam bonus verilmez
  const isRushed = parsed.data.response_time_ms < 1500;

  let baseCoins = 0;
  let baseXp = 0;

  if (isCorrect === 1) {
    if (isRepeatQuestion === 1) {
      // Aynı soruyu tekrar çözme (hatırlama) -> düşük ödül
      baseCoins = 5;
      baseXp = 8;
    } else {
      // Yeni soruda başarı -> tam ödül
      baseCoins = q.difficulty === 'hard' ? 25 : q.difficulty === 'medium' ? 20 : 15;
      baseXp = q.difficulty === 'hard' ? 30 : q.difficulty === 'medium' ? 22 : 16;
      if (recoveringFromWrong && bonuses.retryShieldXp > 0) {
        baseXp += bonuses.retryShieldXp;
      }
    }
    if (isRushed) {
      baseCoins = Math.max(3, Math.round(baseCoins * 0.4));
      baseXp = Math.max(5, Math.round(baseXp * 0.5));
    }
  } else {
    // Pedagojik ilke: Yanlış yanıtta ceza/puan silme yok; deneme ve geri bildirim çabası için küçük XP
    baseCoins = 0;
    baseXp = 4;
  }

  const coinsEarned = Math.round(baseCoins * bonuses.coinMultiplier);
  const xpEarned = Math.round(baseXp * bonuses.xpMultiplier);

  // Basit NLP (TF-IDF + Kosinüs Benzerliği) ile Takımyıldızı Desteği Hesaplama
  const combinedReflection = [parsed.data.reflection_note, parsed.data.text_answer].filter(Boolean).join(' ');
  const constellationEval = evaluateConstellationSupport(db, {
    userId: req.user!.id,
    channelId: q.channel_id,
    questionText: q.question_text,
    selectedOptionText,
    explanation: q.explanation,
    outcomeDescription: q.outcome_description,
    reflectionNote: combinedReflection,
    questionType: q.question_type,
    isCorrect: isCorrect === 1,
    recoveringFromWrong: Boolean(recoveringFromWrong),
    responseTimeMs: parsed.data.response_time_ms,
    isRepeatQuestion: isRepeatQuestion === 1,
  });

  const totalCoinsAwarded = coinsEarned + constellationEval.totalSponsoredCoins;

  db.prepare(
    `INSERT INTO attempts (
      user_id, channel_id, topic_id, outcome_id, question_id,
      selected_index, text_answer, nlp_score, is_correct, is_repeat_question, used_hint,
      response_time_ms, coins_earned, xp_earned, source_context
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'practice')`
  ).run(
    req.user!.id,
    q.channel_id,
    q.topic_id,
    q.outcome_id,
    q.id,
    parsed.data.selected_index,
    parsed.data.text_answer,
    nlpScore,
    isCorrect,
    isRepeatQuestion,
    parsed.data.used_hint ? 1 : 0,
    parsed.data.response_time_ms,
    totalCoinsAwarded,
    xpEarned
  );

  const userProgress = awardUserProgress(db, req.user!.id, totalCoinsAwarded, xpEarned);

  // Eğer öğrenci kanalda bir ekibe (Nebula) üye ise ekip XP'sine katkı yap
  const teamMembership = db
    .prepare(
      `SELECT tm.team_id FROM team_members tm JOIN teams t ON t.id = tm.team_id WHERE tm.user_id = ? AND t.channel_id = ?`
    )
    .get(req.user!.id, q.channel_id) as { team_id: number } | undefined;

  let teamXpAdded = 0;
  if (teamMembership && xpEarned > 0) {
    teamXpAdded = Math.round(xpEarned * bonuses.teamXpMultiplier);
    db.prepare('UPDATE teams SET team_xp = team_xp + ? WHERE id = ?').run(
      teamXpAdded,
      teamMembership.team_id
    );
  }

  const newlyUnlockedStories = evaluateAndUnlockStories(db, req.user!.id, q.channel_id);
  for (const st of newlyUnlockedStories) {
    wsHub.broadcast({
      type: 'STORY_UNLOCKED',
      channelId: q.channel_id,
      title: `Yeni Hikaye Kazanıldı: [${st.name}]`,
      message: `${req.user!.display_name}, "${st.name}" (${st.grade}) hikayesini kazandı!`,
    });
  }

  const newlyUnlockedSeals = advanceSponsorMissions(db, req.user!.id, q.channel_id, isCorrect === 1);
  for (const seal of newlyUnlockedSeals) {
    wsHub.broadcast({
      type: 'STORY_UNLOCKED',
      channelId: q.channel_id,
      title: `Yıldız Mührü Kazanıldı: [${seal.seal_name}]`,
      message: `${req.user!.display_name}, sponsor ek görevini tamamlayarak [${seal.seal_name}] gücünü uyandırdı!`,
    });
  }

  const mastery = computeOutcomeMastery(db, req.user!.id, q.channel_id);
  const currentOutcomeMastery = mastery.find((m) => m.outcome_id === q.outcome_id);

  res.json({
    is_correct: isCorrect === 1,
    answer_format: answerFormat,
    correct_index: q.correct_index,
    expected_answer: q.expected_answer,
    text_evaluation: textEval,
    explanation: q.explanation,
    hint: q.hint,
    is_repeat_question: isRepeatQuestion === 1,
    pedagogical_note:
      isCorrect === 0
        ? 'Yanlış yanıt ceza değildir! Açıklamayı inceleyin; sistem bu kazanım için birazdan farklı bir onaylı soru önerecektir.'
        : isRepeatQuestion === 1
        ? 'Bu soruyu daha önce görmüştünüz (hatırlama tekrarı). Gerçek kazanım ustalığı için yeni sorular önerilmeye devam edecek.'
        : 'Harika! Yeni bir soruda başarı gösterdiniz.',
    rewards: {
      coins_earned: coinsEarned,
      constellation_coins: constellationEval.totalSponsoredCoins,
      xp_earned: xpEarned,
      team_xp_added: teamXpAdded,
      rushed_penalty_applied: isRushed,
    },
    constellation_reactions: constellationEval.reactions,
    user_progress: userProgress,
    outcome_mastery: currentOutcomeMastery,
    newly_unlocked_stories: newlyUnlockedStories,
    newly_unlocked_seals: newlyUnlockedSeals,
  });
});

// --- BELGE TESLİMLİ SORU YANITLAMA (ÖĞRENCİ DOSYA YÜKLEME) ---
router.post(
  '/questions/:questionId/submit-file',
  submissionUpload.single('file'),
  (req: AuthRequest, res) => {
    const questionId = Number(req.params.questionId);
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Lütfen yanıt olarak bir belge/dosya yükleyin.' });
      return;
    }

    const db = getDb();
    const q = db
      .prepare(`SELECT * FROM questions WHERE id = ? AND status = 'approved'`)
      .get(questionId) as
      | { id: number; channel_id: number; topic_id: number; outcome_id: number; explanation: string }
      | undefined;

    if (!q) {
      fs.unlink(file.path, () => {});
      res.status(404).json({ error: 'Onaylı soru bulunamadı.' });
      return;
    }

    const note = String(req.body?.note || '').trim().slice(0, 500);
    const info = db
      .prepare(
        `INSERT INTO question_submissions (
          channel_id, topic_id, outcome_id, question_id, user_id,
          note, file_name, stored_name, mime_type, file_size, review_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
      )
      .run(
        q.channel_id,
        q.topic_id,
        q.outcome_id,
        q.id,
        req.user!.id,
        note,
        file.originalname,
        file.filename,
        file.mimetype,
        file.size
      );

    // Katılım için anlık küçük XP ver (asıl ödül Muhafız onaylayınca gelecek)
    const userProgress = awardUserProgress(db, req.user!.id, 5, 10);

    wsHub.broadcast({
      type: 'SYSTEM_NOTICE',
      channelId: q.channel_id,
      title: 'Yeni Belge Yanıtı Teslim Edildi',
      message: `${req.user!.display_name}, belge teslimli bir soru için "${file.originalname}" dosyasını gönderdi.`,
    });

    res.status(201).json({
      submission_id: Number(info.lastInsertRowid),
      review_status: 'pending',
      file_name: file.originalname,
      explanation: q.explanation,
      pedagogical_note:
        'Belgeniz Akış Muhafızının (öğretmenin) inceleme kuyruğuna iletildi! Öğretmeniniz inceleyip onayladığında ustalık ilerlemeniz ve tam ödülünüz eklenecektir.',
      rewards: { coins_earned: 5, xp_earned: 10 },
      user_progress: userProgress,
    });
  }
);

router.get('/channels/:channelId/my-submissions', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  const db = getDb();
  const submissions = db
    .prepare(
      `SELECT qs.id, qs.question_id, qs.note, qs.file_name, qs.file_size,
              qs.review_status, qs.teacher_feedback, qs.created_at, qs.reviewed_at,
              q.question_text, lo.code AS outcome_code, t.title AS topic_title
       FROM question_submissions qs
       JOIN questions q ON q.id = qs.question_id
       JOIN learning_outcomes lo ON lo.id = qs.outcome_id
       JOIN topics t ON t.id = qs.topic_id
       WHERE qs.channel_id = ? AND qs.user_id = ?
       ORDER BY qs.id DESC`
    )
    .all(channelId, req.user!.id);

  res.json({ submissions });
});

router.get('/channels/:channelId/progress', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  const db = getDb();

  const mastery = computeOutcomeMastery(db, req.user!.id, channelId);
  const recentAttempts = db
    .prepare(
      `
      SELECT a.id, a.question_id, a.is_correct, a.is_repeat_question, a.coins_earned, a.xp_earned,
             a.created_at, lo.code AS outcome_code, t.title AS topic_title
      FROM attempts a
      JOIN learning_outcomes lo ON lo.id = a.outcome_id
      JOIN topics t ON t.id = a.topic_id
      WHERE a.user_id = ? AND a.channel_id = ?
      ORDER BY a.id DESC
      LIMIT 15
      `
    )
    .all(req.user!.id, channelId);

  const user = db
    .prepare('SELECT id, username, display_name, title, coins, xp, level FROM users WHERE id = ?')
    .get(req.user!.id);

  res.json({
    user,
    mastery,
    recent_attempts: recentAttempts,
    stats: {
      total_outcomes: mastery.length,
      mastered_outcomes: mastery.filter((m) => m.status === 'mastered').length,
      needs_remediation: mastery.filter((m) => m.status === 'needs_remediation').length,
      total_attempts: mastery.reduce((s, m) => s + m.total_attempts, 0),
    },
  });
});

export default router;

import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getDb } from '../db/database';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth';
import {
  generateConstellationWithAI,
  generateEventWithAI,
  generateQuestions,
} from '../services/aiGenerator';
import { computeOutcomeMastery } from '../services/adaptiveEngine';
import {
  advanceSponsorMissions,
  awardUserProgress,
  evaluateAndUnlockStories,
} from '../services/gamificationService';
import { wsHub } from '../services/wsHub';

const router = Router();
router.use(requireAuth, requireRole('dokkaebi'));

const uploadDir = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 5 * 1024 * 1024 },
});

const TopicSchema = z.object({
  title: z.string().min(2).max(120),
  description: z.string().max(500).optional().default(''),
  scenario_type: z.enum(['main', 'sub']).optional().default('main'),
});

const OutcomeSchema = z.object({
  code: z.string().min(2).max(30),
  description: z.string().min(5).max(400),
});

const SourceTextSchema = z.object({
  topic_id: z.number().int().positive().nullable().optional(),
  title: z.string().min(2).max(150),
  content: z.string().min(20).max(20000),
});

const GenerateSchema = z.object({
  topic_id: z.number().int().positive(),
  outcome_id: z.number().int().positive(),
  source_id: z.number().int().positive().optional(),
  custom_source_text: z.string().optional(),
  count: z.number().int().min(1).max(6).default(3),
  answer_format: z.enum(['mixed', 'mcq', 'true_false', 'fill_blank', 'open_ended']).default('mixed'),
  question_type: z.enum(['mixed', 'definition', 'classification', 'scenario']).default('mixed'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
});

const QuestionInputSchema = z.object({
  topic_id: z.number().int().positive(),
  outcome_id: z.number().int().positive(),
  question_text: z.string().min(10),
  answer_format: z.enum(['mcq', 'true_false', 'fill_blank', 'open_ended', 'file_upload']).default('mcq'),
  options: z.array(z.string()).default([]),
  correct_index: z.number().int().min(-1).max(3).default(0),
  expected_answer: z.string().optional().default(''),
  accepted_keywords: z.array(z.string()).optional().default([]),
  explanation: z.string().min(10),
  hint: z.string().optional().default(''),
  question_type: z.enum(['definition', 'classification', 'scenario']).default('scenario'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  status: z.enum(['draft', 'approved', 'rejected']).optional(),
});

function assertChannelOwner(channelId: number, dokkaebiId: number): boolean {
  const db = getDb();
  const row = db
    .prepare('SELECT id FROM channels WHERE id = ? AND dokkaebi_id = ?')
    .get(channelId, dokkaebiId);
  return Boolean(row);
}

// --- TOPICS & OUTCOMES ---
router.post('/channels/:channelId/topics', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Bu kanalın yöneticisi değilsiniz.' });
    return;
  }

  const parsed = TopicSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz konu bilgisi.' });
    return;
  }

  const db = getDb();
  const maxOrder = db
    .prepare('SELECT COALESCE(MAX(order_index), 0) AS m FROM topics WHERE channel_id = ?')
    .get(channelId) as { m: number };

  const result = db
    .prepare(
      'INSERT INTO topics (channel_id, title, description, scenario_type, order_index) VALUES (?, ?, ?, ?, ?)'
    )
    .run(
      channelId,
      parsed.data.title,
      parsed.data.description,
      parsed.data.scenario_type,
      maxOrder.m + 1
    );

  const topic = db.prepare('SELECT * FROM topics WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ topic });
});

router.post('/topics/:topicId/outcomes', (req: AuthRequest, res) => {
  const topicId = Number(req.params.topicId);
  const db = getDb();
  const topic = db
    .prepare(
      `SELECT t.id, c.dokkaebi_id FROM topics t JOIN channels c ON c.id = t.channel_id WHERE t.id = ?`
    )
    .get(topicId) as { id: number; dokkaebi_id: number } | undefined;

  if (!topic || topic.dokkaebi_id !== req.user!.id) {
    res.status(403).json({ error: 'Konu bulunamadı veya yetkiniz yok.' });
    return;
  }

  const parsed = OutcomeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz kazanım bilgisi.' });
    return;
  }

  const result = db
    .prepare('INSERT INTO learning_outcomes (topic_id, code, description) VALUES (?, ?, ?)')
    .run(topicId, parsed.data.code, parsed.data.description);

  const outcome = db
    .prepare('SELECT * FROM learning_outcomes WHERE id = ?')
    .get(Number(result.lastInsertRowid));
  res.status(201).json({ outcome });
});

// --- SOURCES (TEXT & FILE) ---
router.get('/channels/:channelId/sources', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }
  const db = getDb();
  const sources = db
    .prepare(
      `
      SELECT s.*, t.title AS topic_title
      FROM sources s
      LEFT JOIN topics t ON t.id = s.topic_id
      WHERE s.channel_id = ?
      ORDER BY s.id DESC
      `
    )
    .all(channelId);
  res.json({ sources });
});

router.post('/channels/:channelId/sources', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }

  const parsed = SourceTextSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Kaynak başlığı ve en az 20 karakterlik kaynak metni gereklidir.' });
    return;
  }

  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO sources (channel_id, topic_id, title, content, source_type, created_by)
       VALUES (?, ?, ?, ?, 'text', ?)`
    )
    .run(
      channelId,
      parsed.data.topic_id ?? null,
      parsed.data.title,
      parsed.data.content,
      req.user!.id
    );

  const source = db.prepare('SELECT * FROM sources WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ source });
});

router.post('/channels/:channelId/sources/upload', upload.single('file'), (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }

  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Lütfen bir kaynak dosyası (.txt, .md, .csv) yükleyin.' });
    return;
  }

  try {
    const rawBuffer = fs.readFileSync(file.path);
    const extracted = rawBuffer
      .toString('utf8')
      .replace(/[^\x09\x0A\x0D\x20-\x7E\u00C0-\u024F\u0100-\u017F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (extracted.length < 20) {
      res.status(400).json({
        error: 'Dosyadan yeterli okunabilir metin çıkarılamadı. Lütfen .txt/.md dosyası yükleyin veya metni doğrudan yapıştırın.',
      });
      return;
    }

    const title = (req.body.title as string) || file.originalname;
    const topicId = req.body.topic_id ? Number(req.body.topic_id) : null;

    const db = getDb();
    const result = db
      .prepare(
        `INSERT INTO sources (channel_id, topic_id, title, content, file_name, source_type, created_by)
         VALUES (?, ?, ?, ?, ?, 'file', ?)`
      )
      .run(channelId, topicId, title, extracted.slice(0, 20000), file.originalname, req.user!.id);

    const source = db.prepare('SELECT * FROM sources WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json({ source });
  } finally {
    fs.unlink(file.path, () => {});
  }
});

// --- AI QUESTION GENERATION ---
router.post('/channels/:channelId/generate-questions', async (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }

  const parsed = GenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz soru üretim parametreleri.', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const topic = db
    .prepare('SELECT * FROM topics WHERE id = ? AND channel_id = ?')
    .get(parsed.data.topic_id, channelId) as { id: number; title: string; description: string } | undefined;

  if (!topic) {
    res.status(404).json({ error: 'Seçilen konu bu kanalda bulunamadı.' });
    return;
  }

  const outcome = db
    .prepare('SELECT * FROM learning_outcomes WHERE id = ? AND topic_id = ?')
    .get(parsed.data.outcome_id, topic.id) as { id: number; code: string; description: string } | undefined;

  if (!outcome) {
    res.status(404).json({ error: 'Seçilen kazanım bu konuya ait değil.' });
    return;
  }

  let sourceText = parsed.data.custom_source_text?.trim() || '';
  if (parsed.data.source_id) {
    const src = db
      .prepare('SELECT content FROM sources WHERE id = ? AND channel_id = ?')
      .get(parsed.data.source_id, channelId) as { content: string } | undefined;
    if (src) sourceText = `${src.content}\n${sourceText}`.trim();
  }
  if (!sourceText) {
    sourceText = `${topic.title}: ${topic.description}. Kazanım (${outcome.code}): ${outcome.description}`;
  }

  try {
    const teacherAi = getTeacherAiConfig(db, req.user!.id);
    const generated = await generateQuestions({
      topicTitle: topic.title,
      outcomeCode: outcome.code,
      outcomeDescription: outcome.description,
      sourceText,
      count: parsed.data.count,
      answerFormat: parsed.data.answer_format,
      questionType: parsed.data.question_type,
      difficulty: parsed.data.difficulty,
      aiConfig: teacherAi,
    });

    const insertStmt = db.prepare(
      `INSERT INTO questions (
        channel_id, topic_id, outcome_id, question_text, answer_format, options_json,
        correct_index, expected_answer, accepted_keywords_json, explanation, hint, question_type, difficulty,
        status, ai_generated, ai_provider, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 1, ?, ?)`
    );

    const createdQuestions = [];
    for (const q of generated.questions) {
      const info = insertStmt.run(
        channelId,
        topic.id,
        outcome.id,
        q.question_text,
        q.answer_format || 'mcq',
        JSON.stringify(q.options || []),
        q.correct_index ?? 0,
        q.expected_answer || '',
        JSON.stringify(q.accepted_keywords || []),
        q.explanation,
        q.hint,
        q.question_type,
        q.difficulty,
        generated.provider,
        req.user!.id
      );
      const saved = db.prepare('SELECT * FROM questions WHERE id = ?').get(Number(info.lastInsertRowid)) as Record<string, unknown>;
      createdQuestions.push({
        ...saved,
        options: JSON.parse(String(saved.options_json)),
      });
    }

    res.status(201).json({
      provider: generated.provider,
      mode: generated.mode,
      notice: generated.notice,
      questions: createdQuestions,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'YZ soru üretimi sırasında hata oluştu.',
    });
  }
});

// --- QUESTION REVIEW QUEUE & CRUD ---
router.get('/channels/:channelId/questions', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }

  const statusFilter = req.query.status as string | undefined;
  const db = getDb();

  const rows = db
    .prepare(
      `
      SELECT q.*, t.title AS topic_title, lo.code AS outcome_code, lo.description AS outcome_description
      FROM questions q
      JOIN topics t ON t.id = q.topic_id
      JOIN learning_outcomes lo ON lo.id = q.outcome_id
      WHERE q.channel_id = ? ${statusFilter ? 'AND q.status = ?' : ''}
      ORDER BY CASE q.status WHEN 'draft' THEN 1 WHEN 'approved' THEN 2 ELSE 3 END, q.id DESC
      `
    )
    .all(...(statusFilter ? [channelId, statusFilter] : [channelId])) as Array<Record<string, unknown>>;

  const questions = rows.map((r) => ({
    ...r,
    options: JSON.parse(String(r.options_json)),
  }));

  res.json({ questions });
});

router.post('/channels/:channelId/questions', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }

  const parsed = QuestionInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz soru alanları.', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const status = parsed.data.status || 'approved';
  const result = db
    .prepare(
      `INSERT INTO questions (
        channel_id, topic_id, outcome_id, question_text, answer_format, options_json,
        correct_index, expected_answer, accepted_keywords_json, explanation, hint, question_type, difficulty,
        status, ai_generated, created_by, reviewed_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    )
    .run(
      channelId,
      parsed.data.topic_id,
      parsed.data.outcome_id,
      parsed.data.question_text,
      parsed.data.answer_format,
      JSON.stringify(parsed.data.options),
      parsed.data.correct_index,
      parsed.data.expected_answer,
      JSON.stringify(parsed.data.accepted_keywords),
      parsed.data.explanation,
      parsed.data.hint,
      parsed.data.question_type,
      parsed.data.difficulty,
      status,
      req.user!.id,
      status === 'approved' ? req.user!.id : null
    );

  const saved = db.prepare('SELECT * FROM questions WHERE id = ?').get(Number(result.lastInsertRowid)) as Record<string, unknown>;
  res.status(201).json({
    question: { ...saved, options: JSON.parse(String(saved.options_json)) },
  });
});

router.put('/questions/:questionId', (req: AuthRequest, res) => {
  const questionId = Number(req.params.questionId);
  const db = getDb();
  const existing = db
    .prepare(
      `SELECT q.id, q.channel_id, c.dokkaebi_id FROM questions q JOIN channels c ON c.id = q.channel_id WHERE q.id = ?`
    )
    .get(questionId) as { id: number; channel_id: number; dokkaebi_id: number } | undefined;

  if (!existing || existing.dokkaebi_id !== req.user!.id) {
    res.status(403).json({ error: 'Soru bulunamadı veya yetkiniz yok.' });
    return;
  }

  const UpdateSchema = QuestionInputSchema.partial().extend({
    rejection_reason: z.string().max(300).optional().nullable(),
  });
  const parsed = UpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz güncelleme verisi.' });
    return;
  }

  const current = db.prepare('SELECT * FROM questions WHERE id = ?').get(questionId) as {
    topic_id: number;
    outcome_id: number;
    question_text: string;
    options_json: string;
    correct_index: number;
    explanation: string;
    hint: string;
    question_type: string;
    difficulty: string;
    status: string;
    rejection_reason: string | null;
  };
  const d = parsed.data;

  db.prepare(
    `UPDATE questions SET
      topic_id = ?, outcome_id = ?, question_text = ?, options_json = ?,
      correct_index = ?, explanation = ?, hint = ?, question_type = ?,
      difficulty = ?, status = ?, rejection_reason = ?, reviewed_by = ?,
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    d.topic_id ?? current.topic_id,
    d.outcome_id ?? current.outcome_id,
    d.question_text ?? current.question_text,
    d.options ? JSON.stringify(d.options) : current.options_json,
    d.correct_index ?? current.correct_index,
    d.explanation ?? current.explanation,
    d.hint ?? current.hint,
    d.question_type ?? current.question_type,
    d.difficulty ?? current.difficulty,
    d.status ?? current.status,
    d.rejection_reason !== undefined ? d.rejection_reason : current.rejection_reason,
    req.user!.id,
    questionId
  );

  const updated = db.prepare('SELECT * FROM questions WHERE id = ?').get(questionId) as Record<string, unknown>;
  if (d.status === 'approved') {
    wsHub.broadcast({
      type: 'SYSTEM_NOTICE',
      channelId: existing.channel_id,
      title: 'Yeni Onaylı Senaryo Sorusu',
      message: 'Dokkaebi yeni bir soruyu onayladı ve alıştırma havuzuna ekledi.',
    });
  }

  res.json({
    question: { ...updated, options: JSON.parse(String(updated.options_json)) },
  });
});

router.post('/questions/:questionId/approve', (req: AuthRequest, res) => {
  const questionId = Number(req.params.questionId);
  const db = getDb();
  const existing = db
    .prepare(
      `SELECT q.id, q.channel_id, c.dokkaebi_id FROM questions q JOIN channels c ON c.id = q.channel_id WHERE q.id = ?`
    )
    .get(questionId) as { id: number; channel_id: number; dokkaebi_id: number } | undefined;

  if (!existing || existing.dokkaebi_id !== req.user!.id) {
    res.status(403).json({ error: 'Soru bulunamadı veya yetkiniz yok.' });
    return;
  }

  db.prepare(
    `UPDATE questions SET status = 'approved', rejection_reason = NULL, reviewed_by = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(req.user!.id, questionId);

  wsHub.broadcast({
    type: 'SYSTEM_NOTICE',
    channelId: existing.channel_id,
    title: 'Senaryo Havuzu Güncellendi',
    message: 'Dokkaebi bir taslak soruyu onayladı.',
  });

  res.json({ message: 'Soru onaylandı ve öğrencilere açıldı.' });
});

router.post('/questions/:questionId/reject', (req: AuthRequest, res) => {
  const questionId = Number(req.params.questionId);
  const db = getDb();
  const existing = db
    .prepare(
      `SELECT q.id, c.dokkaebi_id FROM questions q JOIN channels c ON c.id = q.channel_id WHERE q.id = ?`
    )
    .get(questionId) as { id: number; dokkaebi_id: number } | undefined;

  if (!existing || existing.dokkaebi_id !== req.user!.id) {
    res.status(403).json({ error: 'Soru bulunamadı veya yetkiniz yok.' });
    return;
  }

  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'Pedagojik/kapsam kontrolünden geçmedi.';
  db.prepare(
    `UPDATE questions SET status = 'rejected', rejection_reason = ?, reviewed_by = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(reason, req.user!.id, questionId);

  res.json({ message: 'Soru reddedildi; öğrencilerin karşısına çıkmayacak.' });
});

// --- TEACHER ANALYTICS / REPORT ---
router.get('/channels/:channelId/report', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }

  const db = getDb();

  const outcomeStats = db
    .prepare(
      `
      SELECT lo.id AS outcome_id, lo.code, lo.description, t.id AS topic_id, t.title AS topic_title,
        COUNT(a.id) AS total_attempts,
        COALESCE(SUM(CASE WHEN a.is_correct = 1 THEN 1 ELSE 0 END), 0) AS correct_attempts,
        COALESCE(SUM(CASE WHEN a.is_correct = 0 THEN 1 ELSE 0 END), 0) AS wrong_attempts,
        COUNT(DISTINCT a.user_id) AS active_students
      FROM learning_outcomes lo
      JOIN topics t ON t.id = lo.topic_id
      LEFT JOIN attempts a ON a.outcome_id = lo.id AND a.channel_id = ?
      WHERE t.channel_id = ?
      GROUP BY lo.id
      ORDER BY
        CASE WHEN COUNT(a.id) = 0 THEN 1 ELSE 0 END,
        (CAST(COALESCE(SUM(CASE WHEN a.is_correct = 1 THEN 1 ELSE 0 END), 0) AS REAL) / MAX(1, COUNT(a.id))) ASC
      `
    )
    .all(channelId, channelId) as Array<{
      outcome_id: number;
      code: string;
      description: string;
      topic_id: number;
      topic_title: string;
      total_attempts: number;
      correct_attempts: number;
      wrong_attempts: number;
      active_students: number;
    }>;

  const formattedOutcomes = outcomeStats.map((o) => ({
    ...o,
    accuracy: o.total_attempts > 0 ? Math.round((o.correct_attempts / o.total_attempts) * 100) : null,
    is_struggling: o.total_attempts > 0 && o.correct_attempts / o.total_attempts < 0.65,
  }));

  const students = db
    .prepare(
      `
      SELECT u.id, u.username, u.display_name, u.level, u.xp, u.coins
      FROM channel_members cm
      JOIN users u ON u.id = cm.user_id
      WHERE cm.channel_id = ? AND u.role = 'incarnation'
      ORDER BY u.display_name ASC
      `
    )
    .all(channelId) as Array<{
      id: number;
      username: string;
      display_name: string;
      level: number;
      xp: number;
      coins: number;
    }>;

  const studentReports = students.map((st) => {
    const mastery = computeOutcomeMastery(db, st.id, channelId);
    const totalAttempts = mastery.reduce((acc, m) => acc + m.total_attempts, 0);
    const correctAttempts = mastery.reduce((acc, m) => acc + m.correct_attempts, 0);
    const masteredCount = mastery.filter((m) => m.status === 'mastered').length;
    const strugglingOutcomes = mastery
      .filter((m) => m.status === 'needs_remediation' || (m.total_attempts > 0 && m.accuracy < 65))
      .map((m) => ({ code: m.code, topic_title: m.topic_title, accuracy: m.accuracy }));

    return {
      ...st,
      total_attempts: totalAttempts,
      accuracy: totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : null,
      mastered_outcomes: masteredCount,
      total_outcomes: mastery.length,
      struggling_outcomes: strugglingOutcomes,
    };
  });

  const questionCounts = db
    .prepare(
      `
      SELECT
        SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved,
        SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft,
        SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected
      FROM questions WHERE channel_id = ?
      `
    )
    .get(channelId);

  res.json({
    summary: {
      student_count: students.length,
      question_counts: questionCounts,
      struggling_outcome_count: formattedOutcomes.filter((o) => o.is_struggling).length,
    },
    outcome_stats: formattedOutcomes,
    student_reports: studentReports,
  });
});

// --- SENARYO ARASI SPONSOR SEÇİMİ SENARYOSU (ÖĞRETMEN YÖNETİMİ) ---
const SponsorEventSchema = z.object({
  title: z.string().min(3).max(140),
  description: z.string().max(500).optional().default(''),
  after_topic_id: z.number().int().positive().nullable().optional(),
  min_attempts_required: z.number().int().min(0).max(50).optional().default(0),
});

router.get('/channels/:channelId/sponsor-events', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }

  const db = getDb();
  const events = db
    .prepare(
      `SELECT se.*, t.title AS after_topic_title,
        (SELECT COUNT(*) FROM sponsor_contracts sc WHERE sc.event_id = se.id) AS total_contracts,
        (SELECT COUNT(*) FROM sponsor_contracts sc WHERE sc.event_id = se.id AND sc.status = 'seal_unlocked') AS unlocked_seals
       FROM sponsor_events se
       LEFT JOIN topics t ON t.id = se.after_topic_id
       WHERE se.channel_id = ?
       ORDER BY se.id DESC`
    )
    .all(channelId);

  res.json({ events });
});

router.post('/channels/:channelId/sponsor-events', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }

  const parsed = SponsorEventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Sponsor seçimi senaryo başlığı en az 3 karakter olmalıdır.' });
    return;
  }

  const db = getDb();
  // Aynı kanalda diğer etkinlikleri pasife alıp yenisini aktif et
  db.prepare('UPDATE sponsor_events SET is_active = 0 WHERE channel_id = ?').run(channelId);

  const info = db
    .prepare(
      `INSERT INTO sponsor_events (channel_id, after_topic_id, title, description, min_attempts_required, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    )
    .run(
      channelId,
      parsed.data.after_topic_id ?? null,
      parsed.data.title.trim(),
      parsed.data.description.trim(),
      parsed.data.min_attempts_required,
      req.user!.id
    );

  const event = db.prepare('SELECT * FROM sponsor_events WHERE id = ?').get(Number(info.lastInsertRowid));
  wsHub.broadcast({
    type: 'SYSTEM_NOTICE',
    channelId,
    title: 'Sponsor Seçimi Senaryosu Başladı!',
    message: `"${parsed.data.title}" aktif edildi. Takımyıldızları sekmesinden sözleşme seçip Yıldız Mührü kazanabilirsiniz!`,
  });

  res.status(201).json({ event });
});

router.post('/sponsor-events/:eventId/toggle', (req: AuthRequest, res) => {
  const eventId = Number(req.params.eventId);
  const db = getDb();
  const ev = db
    .prepare(
      `SELECT se.id, se.channel_id, se.is_active, c.dokkaebi_id
       FROM sponsor_events se JOIN channels c ON c.id = se.channel_id
       WHERE se.id = ?`
    )
    .get(eventId) as { id: number; channel_id: number; is_active: number; dokkaebi_id: number } | undefined;

  if (!ev || ev.dokkaebi_id !== req.user!.id) {
    res.status(403).json({ error: 'Etkinlik bulunamadı veya yetkiniz yok.' });
    return;
  }

  const nextActive = ev.is_active === 1 ? 0 : 1;
  if (nextActive === 1) {
    db.prepare('UPDATE sponsor_events SET is_active = 0 WHERE channel_id = ?').run(ev.channel_id);
  }
  db.prepare('UPDATE sponsor_events SET is_active = ? WHERE id = ?').run(nextActive, eventId);

  res.json({ is_active: nextActive === 1, message: nextActive === 1 ? 'Sponsor seçimi aktif edildi.' : 'Sponsor seçimi kapatıldı.' });
});

// --- YZ İLE ETKİNLİK & TAKIMYILDIZI ÜRETİMİ + MANUEL TAKIMYILDIZI CRUD ---
const CustomConstellationSchema = z.object({
  name: z.string().min(3).max(80),
  modifier: z.string().min(2).max(100).optional().default('Özel Kanal Takımyıldızı'),
  grade: z.enum(['Tarihi', 'Anlatı', 'Efsanevi']).optional().default('Anlatı'),
  domain: z.string().min(2).max(120).optional().default('Genel'),
  description: z.string().min(5).max(400),
  corpus_text: z.string().min(3).max(600),
  seal_name: z.string().min(3).max(80),
  seal_effect_type: z
    .enum(['coin_boost', 'xp_boost', 'hint_discount', 'retry_shield', 'team_boost'])
    .default('xp_boost'),
  seal_effect_value: z.number().min(0.05).max(30).default(0.2),
  seal_description: z.string().min(5).max(300),
  mission_title: z.string().min(3).max(100).optional().default('Özel Sponsor Ek Görevi'),
  mission_template: z
    .string()
    .min(5)
    .max(300)
    .optional()
    .default('Kanaldaki 2 onaylı soruyu doğru yanıtla.'),
  target_count: z.number().int().min(1).max(10).optional().default(2),
  ai_generated: z.boolean().optional().default(false),
});

router.get('/channels/:channelId/constellations', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }
  const db = getDb();
  const constellations = db
    .prepare('SELECT * FROM custom_constellations WHERE channel_id = ? ORDER BY id DESC')
    .all(channelId);
  res.json({ constellations });
});

router.post('/channels/:channelId/constellations', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }
  const parsed = CustomConstellationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz Takımyıldızı bilgileri.', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const d = parsed.data;
  const code = `CUST_${channelId}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const info = db
    .prepare(
      `INSERT INTO custom_constellations (
        channel_id, code, name, modifier, grade, domain, description, corpus_text,
        seal_name, seal_effect_type, seal_effect_value, seal_description,
        mission_title, mission_template, target_count, ai_generated, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      channelId,
      code,
      d.name.trim(),
      d.modifier.trim(),
      d.grade,
      d.domain.trim(),
      d.description.trim(),
      d.corpus_text.trim(),
      d.seal_name.trim(),
      d.seal_effect_type,
      d.seal_effect_value,
      d.seal_description.trim(),
      d.mission_title.trim(),
      d.mission_template.trim(),
      d.target_count,
      d.ai_generated ? 1 : 0,
      req.user!.id
    );

  const created = db
    .prepare('SELECT * FROM custom_constellations WHERE id = ?')
    .get(Number(info.lastInsertRowid));

  wsHub.broadcast({
    type: 'SYSTEM_NOTICE',
    channelId,
    title: `Yeni Takımyıldızı Kanalda Belirdi: [${d.name}]`,
    message: `Akış Muhafızı kanala yeni bir Takımyıldızı ekledi! Yıldız Mührü: [${d.seal_name}]`,
  });

  res.status(201).json({ constellation: created });
});

router.delete('/constellations/:constellationId', (req: AuthRequest, res) => {
  const constellationId = Number(req.params.constellationId);
  const db = getDb();
  const row = db
    .prepare(
      `SELECT cc.id, c.dokkaebi_id FROM custom_constellations cc
       JOIN channels c ON c.id = cc.channel_id WHERE cc.id = ?`
    )
    .get(constellationId) as { id: number; dokkaebi_id: number } | undefined;

  if (!row || row.dokkaebi_id !== req.user!.id) {
    res.status(403).json({ error: 'Takımyıldızı bulunamadı veya yetkiniz yok.' });
    return;
  }

  db.prepare('DELETE FROM custom_constellations WHERE id = ?').run(constellationId);
  res.json({ message: 'Özel Takımyıldızı silindi.' });
});

router.post('/channels/:channelId/generate-constellation', async (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }
  const promptText = String(req.body?.prompt || '').trim();
  const topicId = req.body?.topic_id ? Number(req.body.topic_id) : null;
  if (promptText.length < 3) {
    res.status(400).json({ error: 'Lütfen Takımyıldızı için kısa bir tema veya konu açıklaması yazın.' });
    return;
  }

  const db = getDb();
  let topicTitle: string | undefined;
  if (topicId) {
    const t = db.prepare('SELECT title FROM topics WHERE id = ? AND channel_id = ?').get(topicId, channelId) as
      | { title: string }
      | undefined;
    topicTitle = t?.title;
  }

  try {
    const teacherAi = getTeacherAiConfig(db, req.user!.id);
    const result = await generateConstellationWithAI({
      promptText,
      topicTitle,
      aiConfig: teacherAi,
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'YZ ile Takımyıldızı üretilemedi.',
    });
  }
});

router.post('/channels/:channelId/generate-event', async (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }
  const promptText = String(req.body?.prompt || '').trim();
  const topicId = req.body?.topic_id ? Number(req.body.topic_id) : null;
  if (promptText.length < 3) {
    res.status(400).json({ error: 'Lütfen etkinlik için kısa bir fikir veya hedef yazın.' });
    return;
  }

  const db = getDb();
  let topicTitle: string | undefined;
  if (topicId) {
    const t = db.prepare('SELECT title FROM topics WHERE id = ? AND channel_id = ?').get(topicId, channelId) as
      | { title: string }
      | undefined;
    topicTitle = t?.title;
  }

  try {
    const teacherAi = getTeacherAiConfig(db, req.user!.id);
    const result = await generateEventWithAI({
      promptText,
      topicTitle,
      aiConfig: teacherAi,
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'YZ ile etkinlik üretilemedi.',
    });
  }
});

// --- ÖĞRENCİ BELGE TESLİMLİ SORU İNCELEME KUYRUĞU (ÖĞRETMEN) ---
router.get('/channels/:channelId/submissions', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }

  const db = getDb();
  const submissions = db
    .prepare(
      `SELECT qs.*, u.display_name AS student_name, u.username AS student_username,
              q.question_text, lo.code AS outcome_code, t.title AS topic_title
       FROM question_submissions qs
       JOIN users u ON u.id = qs.user_id
       JOIN questions q ON q.id = qs.question_id
       JOIN learning_outcomes lo ON lo.id = qs.outcome_id
       JOIN topics t ON t.id = qs.topic_id
       WHERE qs.channel_id = ?
       ORDER BY CASE qs.review_status WHEN 'pending' THEN 1 WHEN 'needs_revision' THEN 2 ELSE 3 END, qs.id DESC`
    )
    .all(channelId);

  res.json({ submissions });
});

router.get('/submissions/:submissionId/download', (req: AuthRequest, res) => {
  const submissionId = Number(req.params.submissionId);
  const db = getDb();
  const sub = db
    .prepare(
      `SELECT qs.stored_name, qs.file_name, c.dokkaebi_id
       FROM question_submissions qs
       JOIN channels c ON c.id = qs.channel_id
       WHERE qs.id = ?`
    )
    .get(submissionId) as { stored_name: string; file_name: string; dokkaebi_id: number } | undefined;

  if (!sub || sub.dokkaebi_id !== req.user!.id) {
    res.status(403).json({ error: 'Belge bulunamadı veya yetkiniz yok.' });
    return;
  }

  const fullPath = path.resolve(process.cwd(), 'uploads', 'submissions', path.basename(sub.stored_name));
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Dosya sunucuda bulunamadı.' });
    return;
  }
  res.download(fullPath, sub.file_name);
});

const ReviewSubmissionSchema = z.object({
  review_status: z.enum(['approved', 'needs_revision']),
  teacher_feedback: z.string().min(3).max(1000),
});

router.post('/submissions/:submissionId/review', (req: AuthRequest, res) => {
  const submissionId = Number(req.params.submissionId);
  const parsed = ReviewSubmissionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Lütfen inceleme durumu ve açıklayıcı geri bildirim girin.' });
    return;
  }

  const db = getDb();
  const sub = db
    .prepare(
      `SELECT qs.*, c.dokkaebi_id
       FROM question_submissions qs
       JOIN channels c ON c.id = qs.channel_id
       WHERE qs.id = ?`
    )
    .get(submissionId) as
    | {
        id: number;
        channel_id: number;
        topic_id: number;
        outcome_id: number;
        question_id: number;
        user_id: number;
        file_name: string;
        dokkaebi_id: number;
      }
    | undefined;

  if (!sub || sub.dokkaebi_id !== req.user!.id) {
    res.status(403).json({ error: 'Belge bulunamadı veya yetkiniz yok.' });
    return;
  }

  db.prepare(
    `UPDATE question_submissions
     SET review_status = ?, teacher_feedback = ?, reviewed_by = ?, reviewed_at = datetime('now')
     WHERE id = ?`
  ).run(parsed.data.review_status, parsed.data.teacher_feedback.trim(), req.user!.id, submissionId);

  const isCorrect = parsed.data.review_status === 'approved' ? 1 : 0;
  const coins = isCorrect ? 30 : 0;
  const xp = isCorrect ? 35 : 8;

  db.prepare(
    `INSERT INTO attempts (
      user_id, channel_id, topic_id, outcome_id, question_id,
      selected_index, text_answer, nlp_score, is_correct, is_repeat_question,
      used_hint, response_time_ms, coins_earned, xp_earned, source_context
    ) VALUES (?, ?, ?, ?, ?, -1, ?, ?, ?, 0, 0, 10000, ?, ?, 'practice')`
  ).run(
    sub.user_id,
    sub.channel_id,
    sub.topic_id,
    sub.outcome_id,
    sub.question_id,
    `[Belge: ${sub.file_name}]`,
    isCorrect ? 100 : 40,
    isCorrect,
    coins,
    xp
  );

  awardUserProgress(db, sub.user_id, coins, xp);
  evaluateAndUnlockStories(db, sub.user_id, sub.channel_id);
  advanceSponsorMissions(db, sub.user_id, sub.channel_id, isCorrect === 1);

  wsHub.broadcast({
    type: 'SYSTEM_NOTICE',
    channelId: sub.channel_id,
    title: isCorrect ? 'Belge Yanıtı Onaylandı!' : 'Belge Yanıtına Geri Bildirim Geldi',
    message: `Akış Muhafızı "${sub.file_name}" teslimini inceledi.`,
  });

  res.json({
    message:
      isCorrect === 1
        ? 'Belge onaylandı; öğrencinin kazanım ustalığı, Jeton ve XP ödülü işlendi.'
        : 'Geliştirme geri bildirimi kaydedildi ve öğrenciye iletildi.',
  });
});

// --- KİŞİYE ÖZEL ŞİFRELİ YZ API AYARLARI (HER ÖĞRETMENİN KENDİ API ANAHTARI) ---
function getEncKey(): Buffer {
  const secret = process.env.JWT_SECRET || 'dev-star-stream-secret-change-in-env';
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptSecret(plain: string): string {
  const trimmed = plain.trim();
  if (!trimmed) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncKey(), iv);
  const enc = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptSecret(stored: string): string {
  if (!stored || !stored.includes(':')) return '';
  try {
    const [ivHex, tagHex, dataHex] = stored.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getEncKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const dec = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return dec.toString('utf8');
  } catch {
    return '';
  }
}

function maskKey(k?: string): string {
  const s = (k || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '****';
  return `${s.slice(0, 4)}...${s.slice(-4)}`;
}

function getTeacherAiConfig(db: ReturnType<typeof getDb>, userId: number) {
  const row = db
    .prepare('SELECT * FROM teacher_ai_settings WHERE user_id = ?')
    .get(userId) as
    | {
        ai_provider: 'gemini' | 'openai' | 'demo';
        gemini_key_enc: string;
        gemini_model: string;
        openai_key_enc: string;
        openai_base_url: string;
        openai_model: string;
      }
    | undefined;

  return {
    ai_provider: row?.ai_provider || 'gemini',
    gemini_api_key: row ? decryptSecret(row.gemini_key_enc) : '',
    gemini_model: row?.gemini_model || 'gemini-2.5-flash',
    openai_api_key: row ? decryptSecret(row.openai_key_enc) : '',
    openai_base_url: row?.openai_base_url || 'https://api.openai.com/v1',
    openai_model: row?.openai_model || 'gpt-4o-mini',
  };
}

router.get('/ai-settings', (req: AuthRequest, res) => {
  const db = getDb();
  const cfg = getTeacherAiConfig(db, req.user!.id);
  const hasGemini = Boolean(cfg.gemini_api_key);
  const hasOpenAI = Boolean(cfg.openai_api_key);
  const activeMode =
    cfg.ai_provider === 'gemini' && hasGemini
      ? 'live-gemini'
      : cfg.ai_provider === 'openai' && hasOpenAI
      ? 'live-openai'
      : 'local-demo';

  res.json({
    ai_provider: cfg.ai_provider,
    active_mode: activeMode,
    has_gemini_key: hasGemini,
    gemini_key_masked: maskKey(cfg.gemini_api_key),
    gemini_model: cfg.gemini_model,
    has_openai_key: hasOpenAI,
    openai_key_masked: maskKey(cfg.openai_api_key),
    openai_base_url: cfg.openai_base_url,
    openai_model: cfg.openai_model,
  });
});

const AiSettingsSchema = z.object({
  ai_provider: z.enum(['gemini', 'openai', 'demo']),
  gemini_api_key: z.string().optional(),
  gemini_model: z.string().min(2).max(80).optional(),
  openai_api_key: z.string().optional(),
  openai_base_url: z.string().max(200).optional(),
  openai_model: z.string().min(2).max(80).optional(),
  clear_gemini_key: z.boolean().optional(),
  clear_openai_key: z.boolean().optional(),
});

router.post('/ai-settings', (req: AuthRequest, res) => {
  const parsed = AiSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz YZ ayar bilgileri.' });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM teacher_ai_settings WHERE user_id = ?')
    .get(req.user!.id) as
    | {
        gemini_key_enc: string;
        gemini_model: string;
        openai_key_enc: string;
        openai_base_url: string;
        openai_model: string;
      }
    | undefined;

  const d = parsed.data;
  const nextGeminiEnc = d.clear_gemini_key
    ? ''
    : d.gemini_api_key?.trim()
    ? encryptSecret(d.gemini_api_key)
    : existing?.gemini_key_enc || '';
  const nextOpenAIEnc = d.clear_openai_key
    ? ''
    : d.openai_api_key?.trim()
    ? encryptSecret(d.openai_api_key)
    : existing?.openai_key_enc || '';

  const nextGeminiModel = d.gemini_model?.trim() || existing?.gemini_model || 'gemini-2.5-flash';
  const nextOpenAIBase = d.openai_base_url?.trim() || existing?.openai_base_url || 'https://api.openai.com/v1';
  const nextOpenAIModel = d.openai_model?.trim() || existing?.openai_model || 'gpt-4o-mini';

  db.prepare(
    `INSERT INTO teacher_ai_settings (
      user_id, ai_provider, gemini_key_enc, gemini_model,
      openai_key_enc, openai_base_url, openai_model, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET
      ai_provider = excluded.ai_provider,
      gemini_key_enc = excluded.gemini_key_enc,
      gemini_model = excluded.gemini_model,
      openai_key_enc = excluded.openai_key_enc,
      openai_base_url = excluded.openai_base_url,
      openai_model = excluded.openai_model,
      updated_at = datetime('now')`
  ).run(
    req.user!.id,
    d.ai_provider,
    nextGeminiEnc,
    nextGeminiModel,
    nextOpenAIEnc,
    nextOpenAIBase,
    nextOpenAIModel
  );

  const updated = getTeacherAiConfig(db, req.user!.id);
  res.json({
    message: 'Kişisel YZ API ayarlarınız hesabınıza özel olarak şifrelenip kaydedildi.',
    ai_provider: updated.ai_provider,
    has_gemini_key: Boolean(updated.gemini_api_key),
    gemini_key_masked: maskKey(updated.gemini_api_key),
    has_openai_key: Boolean(updated.openai_api_key),
    openai_key_masked: maskKey(updated.openai_api_key),
  });
});

export default router;

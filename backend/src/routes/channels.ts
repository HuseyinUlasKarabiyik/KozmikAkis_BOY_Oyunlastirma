import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { getDb } from '../db/database';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth';
import { wsHub } from '../services/wsHub';

const router = Router();

const materialsDir = path.resolve(process.cwd(), 'uploads', 'materials');
fs.mkdirSync(materialsDir, { recursive: true });
const materialUpload = multer({
  dest: materialsDir,
  limits: { fileSize: 15 * 1024 * 1024 },
});

const CreateChannelSchema = z.object({
  name: z.string().min(3).max(80),
  description: z.string().max(400).optional().default(''),
});

const JoinChannelSchema = z.object({
  join_code: z.string().min(3).max(20),
});

router.get('/', requireAuth, (req: AuthRequest, res) => {
  const db = getDb();
  const user = req.user!;

  const channels =
    user.role === 'dokkaebi'
      ? db
          .prepare(
            `
            SELECT c.*, u.display_name AS dokkaebi_name,
              (SELECT COUNT(*) FROM channel_members cm WHERE cm.channel_id = c.id) AS member_count,
              (SELECT COUNT(*) FROM topics t WHERE t.channel_id = c.id) AS topic_count,
              (SELECT COUNT(*) FROM questions q WHERE q.channel_id = c.id AND q.status = 'approved') AS approved_question_count,
              (SELECT COUNT(*) FROM questions q WHERE q.channel_id = c.id AND q.status = 'draft') AS draft_question_count
            FROM channels c
            JOIN users u ON u.id = c.dokkaebi_id
            WHERE c.dokkaebi_id = ?
            ORDER BY c.id DESC
            `
          )
          .all(user.id)
      : db
          .prepare(
            `
            SELECT c.*, u.display_name AS dokkaebi_name,
              (SELECT COUNT(*) FROM channel_members cm WHERE cm.channel_id = c.id) AS member_count,
              (SELECT COUNT(*) FROM topics t WHERE t.channel_id = c.id) AS topic_count,
              (SELECT COUNT(*) FROM questions q WHERE q.channel_id = c.id AND q.status = 'approved') AS approved_question_count
            FROM channels c
            JOIN channel_members cm ON cm.channel_id = c.id
            JOIN users u ON u.id = c.dokkaebi_id
            WHERE cm.user_id = ?
            ORDER BY c.id DESC
            `
          )
          .all(user.id);

  res.json({ channels });
});

router.post('/', requireAuth, requireRole('dokkaebi'), (req: AuthRequest, res) => {
  const parsed = CreateChannelSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Kanal adı en az 3 karakter olmalıdır.' });
    return;
  }

  const db = getDb();
  const code = `BOY-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const result = db
    .prepare('INSERT INTO channels (name, description, join_code, dokkaebi_id) VALUES (?, ?, ?, ?)')
    .run(parsed.data.name, parsed.data.description, code, req.user!.id);

  const channel = db.prepare('SELECT * FROM channels WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ channel });
});

router.post('/join', requireAuth, (req: AuthRequest, res) => {
  const parsed = JoinChannelSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçerli bir kanal kodu girin.' });
    return;
  }

  const db = getDb();
  const channel = db
    .prepare('SELECT * FROM channels WHERE UPPER(join_code) = UPPER(?)')
    .get(parsed.data.join_code.trim()) as { id: number; name: string } | undefined;

  if (!channel) {
    res.status(404).json({ error: 'Bu koda sahip bir Yıldız Akışı Kanalı bulunamadı.' });
    return;
  }

  db.prepare('INSERT OR IGNORE INTO channel_members (channel_id, user_id) VALUES (?, ?)').run(
    channel.id,
    req.user!.id
  );

  res.json({ message: `"${channel.name}" kanalına başarıyla katıldınız.`, channel });
});

router.get('/:channelId', requireAuth, (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  const db = getDb();
  const channel = db
    .prepare(
      `
      SELECT c.*, u.display_name AS dokkaebi_name
      FROM channels c
      JOIN users u ON u.id = c.dokkaebi_id
      WHERE c.id = ?
      `
    )
    .get(channelId);

  if (!channel) {
    res.status(404).json({ error: 'Kanal bulunamadı.' });
    return;
  }

  const topics = db
    .prepare(
      `
      SELECT t.*,
        (SELECT COUNT(*) FROM questions q WHERE q.topic_id = t.id AND q.status = 'approved') AS approved_count,
        (SELECT COUNT(*) FROM questions q WHERE q.topic_id = t.id AND q.status = 'draft') AS draft_count
      FROM topics t
      WHERE t.channel_id = ?
      ORDER BY t.order_index ASC, t.id ASC
      `
    )
    .all(channelId) as Array<{ id: number }>;

  const outcomeStmt = db.prepare(
    `
    SELECT lo.*,
      (SELECT COUNT(*) FROM questions q WHERE q.outcome_id = lo.id AND q.status = 'approved') AS approved_count
    FROM learning_outcomes lo
    WHERE lo.topic_id = ?
    ORDER BY lo.id ASC
    `
  );

  const topicsWithOutcomes = topics.map((t) => ({
    ...t,
    outcomes: outcomeStmt.all(t.id),
  }));

  const members = db
    .prepare(
      `
      SELECT u.id, u.username, u.display_name, u.title, u.level, u.xp, u.coins, cm.joined_at
      FROM channel_members cm
      JOIN users u ON u.id = cm.user_id
      WHERE cm.channel_id = ?
      ORDER BY u.xp DESC
      `
    )
    .all(channelId);

  res.json({ channel, topics: topicsWithOutcomes, members });
});

// --- CLASSROOM TARZI DOSYA & MATERYAL PAYLAŞIMI ---
router.get('/:channelId/materials', requireAuth, (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  const db = getDb();
  const isTeacher = req.user!.role === 'dokkaebi';

  const rows = db
    .prepare(
      `
      SELECT m.id, m.channel_id, m.topic_id, m.uploader_id, m.material_type,
             m.title, m.description, m.file_name, m.mime_type, m.file_size, m.created_at,
             u.display_name AS uploader_name, u.role AS uploader_role,
             t.title AS topic_title
      FROM channel_materials m
      JOIN users u ON u.id = m.uploader_id
      LEFT JOIN topics t ON t.id = m.topic_id
      WHERE m.channel_id = ?
        ${isTeacher ? '' : "AND (m.material_type IN ('material', 'assignment') OR m.uploader_id = ?)"}
      ORDER BY m.id DESC
      `
    )
    .all(...(isTeacher ? [channelId] : [channelId, req.user!.id]));

  res.json({ materials: rows });
});

router.post(
  '/:channelId/materials',
  requireAuth,
  materialUpload.single('file'),
  (req: AuthRequest, res) => {
    const channelId = Number(req.params.channelId);
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const topicId = req.body?.topic_id ? Number(req.body.topic_id) : null;
    const requestedType = String(req.body?.material_type || 'material');

    if (title.length < 2) {
      if (req.file) fs.unlink(req.file.path, () => {});
      res.status(400).json({ error: 'Paylaşım başlığı en az 2 karakter olmalıdır.' });
      return;
    }

    const materialType =
      req.user!.role === 'dokkaebi'
        ? requestedType === 'assignment'
          ? 'assignment'
          : 'material'
        : 'submission';

    const db = getDb();
    const file = req.file;
    const result = db
      .prepare(
        `INSERT INTO channel_materials (
          channel_id, topic_id, uploader_id, material_type, title, description,
          file_name, stored_name, mime_type, file_size
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        channelId,
        topicId,
        req.user!.id,
        materialType,
        title,
        description,
        file ? file.originalname : null,
        file ? file.filename : null,
        file ? file.mimetype : null,
        file ? file.size : 0
      );

    const created = db
      .prepare(
        `SELECT m.*, u.display_name AS uploader_name, u.role AS uploader_role
         FROM channel_materials m JOIN users u ON u.id = m.uploader_id WHERE m.id = ?`
      )
      .get(Number(result.lastInsertRowid));

    wsHub.broadcast({
      type: 'SYSTEM_NOTICE',
      channelId,
      title:
        materialType === 'assignment'
          ? 'Yeni Görev Paylaşıldı'
          : materialType === 'submission'
          ? 'Yeni Çalışma Teslimi'
          : 'Yeni Ders Materyali',
      message: `${req.user!.display_name}: "${title}"`,
    });

    res.status(201).json({ material: created });
  }
);

router.get('/:channelId/materials/:materialId/download', requireAuth, (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  const materialId = Number(req.params.materialId);
  const db = getDb();

  const item = db
    .prepare('SELECT * FROM channel_materials WHERE id = ? AND channel_id = ?')
    .get(materialId, channelId) as
    | { stored_name: string | null; file_name: string | null; mime_type: string | null }
    | undefined;

  if (!item || !item.stored_name) {
    res.status(404).json({ error: 'İndirilecek dosya bulunamadı.' });
    return;
  }

  const fullPath = path.join(materialsDir, path.basename(item.stored_name));
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Dosya sunucuda bulunamadı.' });
    return;
  }

  res.download(fullPath, item.file_name || 'materyal');
});

router.delete('/:channelId/materials/:materialId', requireAuth, (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  const materialId = Number(req.params.materialId);
  const db = getDb();

  const item = db
    .prepare('SELECT * FROM channel_materials WHERE id = ? AND channel_id = ?')
    .get(materialId, channelId) as
    | { id: number; uploader_id: number; stored_name: string | null }
    | undefined;

  if (!item) {
    res.status(404).json({ error: 'Paylaşım bulunamadı.' });
    return;
  }
  if (item.uploader_id !== req.user!.id && req.user!.role !== 'dokkaebi') {
    res.status(403).json({ error: 'Bu paylaşımı silme yetkiniz yok.' });
    return;
  }

  db.prepare('DELETE FROM channel_materials WHERE id = ?').run(materialId);
  if (item.stored_name) {
    fs.unlink(path.join(materialsDir, path.basename(item.stored_name)), () => {});
  }
  res.json({ message: 'Paylaşım silindi.' });
});

export default router;

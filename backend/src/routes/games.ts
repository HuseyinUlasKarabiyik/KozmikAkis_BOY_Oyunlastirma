import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import AdmZip from 'adm-zip';
import { getDb } from '../db/database';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth';
import { generateWebGameWithAI } from '../services/aiGenerator';
import { awardUserProgress } from '../services/gamificationService';
import { wsHub } from '../services/wsHub';

const router = Router();

const gamesRootDir = path.resolve(process.cwd(), 'uploads', 'games');
const tmpUploadDir = path.resolve(process.cwd(), 'uploads', 'tmp_games');
fs.mkdirSync(gamesRootDir, { recursive: true });
fs.mkdirSync(tmpUploadDir, { recursive: true });

const upload = multer({
  dest: tmpUploadDir,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB ZIP/HTML/JSON
});

function getTeacherAiForGames(userId: number) {
  const db = getDb();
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

  if (!row) return undefined;

  const decrypt = (stored: string) => {
    if (!stored || !stored.includes(':')) return '';
    try {
      const secret = process.env.JWT_SECRET || 'dev-star-stream-secret-change-in-env';
      const key = crypto.createHash('sha256').update(secret).digest();
      const [ivHex, tagHex, dataHex] = stored.split(':');
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
      decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
      return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
    } catch {
      return '';
    }
  };

  return {
    ai_provider: row.ai_provider,
    gemini_api_key: decrypt(row.gemini_key_enc),
    gemini_model: row.gemini_model,
    openai_api_key: decrypt(row.openai_key_enc),
    openai_base_url: row.openai_base_url,
    openai_model: row.openai_model,
  };
}

function assertChannelOwner(channelId: number, userId: number): boolean {
  const db = getDb();
  return Boolean(db.prepare('SELECT id FROM channels WHERE id = ? AND dokkaebi_id = ?').get(channelId, userId));
}

// --- KANALDAKİ WEB ETKİNLİK OYUNLARINI LİSTELE ---
router.get('/channels/:channelId', requireAuth, (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT g.id, g.channel_id, g.topic_id, g.title, g.description, g.source_mode,
              g.json_config, g.entry_file, g.reward_xp, g.reward_coins, g.created_at,
              t.title AS topic_title, u.display_name AS creator_name,
              (SELECT MAX(gp.score) FROM game_plays gp WHERE gp.game_id = g.id AND gp.user_id = ?) AS my_best_score,
              (SELECT COUNT(*) FROM game_plays gp WHERE gp.game_id = g.id AND gp.user_id = ?) AS my_play_count,
              (SELECT COUNT(DISTINCT gp.user_id) FROM game_plays gp WHERE gp.game_id = g.id) AS total_players
       FROM channel_games g
       JOIN users u ON u.id = g.created_by
       LEFT JOIN topics t ON t.id = g.topic_id
       WHERE g.channel_id = ?
       ORDER BY g.id DESC`
    )
    .all(req.user!.id, req.user!.id, channelId);

  res.json({ games: rows });
});

// --- YZ İLE HTML5 WEB ETKİNLİK OYUNU ÜRET (ÖĞRETMEN) ---
router.post('/channels/:channelId/generate-ai', requireAuth, requireRole('dokkaebi'), async (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }

  const prompt = String(req.body?.prompt || '').trim();
  const topicId = req.body?.topic_id ? Number(req.body.topic_id) : null;
  if (prompt.length < 3) {
    res.status(400).json({ error: 'Lütfen oyun için kısa bir konu/fikir yazın.' });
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
    const aiConfig = getTeacherAiForGames(req.user!.id);
    const result = await generateWebGameWithAI({ promptText: prompt, topicTitle, aiConfig });
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'YZ ile web oyunu üretilemedi.',
    });
  }
});

// --- HTML5 WEB OYUNU KAYDET (YZ ÇIKTISI VEYA MANUEL HTML KODU) ---
const CreateHtmlGameSchema = z.object({
  title: z.string().min(2).max(120),
  description: z.string().max(500).optional().default(''),
  topic_id: z.number().int().positive().nullable().optional(),
  html_content: z.string().min(40).max(500000),
  source_mode: z.enum(['ai_html', 'html_file']).optional().default('ai_html'),
  reward_xp: z.number().int().min(5).max(100).optional().default(25),
  reward_coins: z.number().int().min(5).max(100).optional().default(20),
});

router.post('/channels/:channelId/create-html', requireAuth, requireRole('dokkaebi'), (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }

  const parsed = CreateHtmlGameSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz HTML oyun verisi.' });
    return;
  }

  const db = getDb();
  const d = parsed.data;
  const info = db
    .prepare(
      `INSERT INTO channel_games (
        channel_id, topic_id, title, description, source_mode,
        html_content, reward_xp, reward_coins, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      channelId,
      d.topic_id ?? null,
      d.title.trim(),
      d.description.trim(),
      d.source_mode,
      d.html_content,
      d.reward_xp,
      d.reward_coins,
      req.user!.id
    );

  const game = db.prepare('SELECT * FROM channel_games WHERE id = ?').get(Number(info.lastInsertRowid));
  wsHub.broadcast({
    type: 'SYSTEM_NOTICE',
    channelId,
    title: `Yeni Etkinlik Oyunu Yayınlandı: ${d.title}`,
    message: 'Oyunlar sekmesinden hemen oynayıp XP ve Jeton kazanabilirsiniz!',
  });

  res.status(201).json({ game });
});

// --- JSON OYUN ŞABLONU KAYDET ---
const CreateJsonGameSchema = z.object({
  title: z.string().min(2).max(120),
  description: z.string().max(500).optional().default(''),
  topic_id: z.number().int().positive().nullable().optional(),
  json_config: z.string().min(10).max(200000),
  reward_xp: z.number().int().min(5).max(100).optional().default(25),
  reward_coins: z.number().int().min(5).max(100).optional().default(20),
});

router.post('/channels/:channelId/create-json', requireAuth, requireRole('dokkaebi'), (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  if (!assertChannelOwner(channelId, req.user!.id)) {
    res.status(403).json({ error: 'Yetkisiz erişim.' });
    return;
  }

  const parsed = CreateJsonGameSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz JSON oyun verisi.' });
    return;
  }

  try {
    JSON.parse(parsed.data.json_config);
  } catch {
    res.status(400).json({ error: 'JSON formatı geçersiz. Lütfen sözdizimini kontrol edin.' });
    return;
  }

  const db = getDb();
  const d = parsed.data;
  const info = db
    .prepare(
      `INSERT INTO channel_games (
        channel_id, topic_id, title, description, source_mode,
        json_config, reward_xp, reward_coins, created_by
      ) VALUES (?, ?, ?, ?, 'json_game', ?, ?, ?, ?)`
    )
    .run(
      channelId,
      d.topic_id ?? null,
      d.title.trim(),
      d.description.trim(),
      d.json_config,
      d.reward_xp,
      d.reward_coins,
      req.user!.id
    );

  const game = db.prepare('SELECT * FROM channel_games WHERE id = ?').get(Number(info.lastInsertRowid));
  wsHub.broadcast({
    type: 'SYSTEM_NOTICE',
    channelId,
    title: `Yeni JSON Etkinlik Oyunu: ${d.title}`,
    message: 'Oyunlar sekmesinden hemen oynayabilirsiniz!',
  });

  res.status(201).json({ game });
});

// --- ZIP / HTML / JSON DOSYA PAKETİ YÜKLE ---
router.post(
  '/channels/:channelId/upload',
  requireAuth,
  requireRole('dokkaebi'),
  upload.single('file'),
  (req: AuthRequest, res) => {
    const channelId = Number(req.params.channelId);
    const file = req.file;
    if (!assertChannelOwner(channelId, req.user!.id)) {
      if (file) fs.unlink(file.path, () => {});
      res.status(403).json({ error: 'Yetkisiz erişim.' });
      return;
    }
    if (!file) {
      res.status(400).json({ error: 'Lütfen bir .zip, .html veya .json etkinlik paketi yükleyin.' });
      return;
    }

    const title = String(req.body?.title || file.originalname.replace(/\.(zip|html|htm|json)$/i, '')).trim();
    const description = String(req.body?.description || '').trim();
    const topicId = req.body?.topic_id ? Number(req.body.topic_id) : null;
    const ext = path.extname(file.originalname).toLowerCase();
    const db = getDb();

    try {
      if (ext === '.html' || ext === '.htm') {
        const htmlContent = fs.readFileSync(file.path, 'utf8');
        const info = db
          .prepare(
            `INSERT INTO channel_games (
              channel_id, topic_id, title, description, source_mode, html_content, created_by
            ) VALUES (?, ?, ?, ?, 'html_file', ?, ?)`
          )
          .run(channelId, topicId, title, description, htmlContent, req.user!.id);

        const game = db.prepare('SELECT * FROM channel_games WHERE id = ?').get(Number(info.lastInsertRowid));
        res.status(201).json({ game });
        return;
      }

      if (ext === '.json') {
        const rawJson = fs.readFileSync(file.path, 'utf8');
        JSON.parse(rawJson); // doğrula
        const info = db
          .prepare(
            `INSERT INTO channel_games (
              channel_id, topic_id, title, description, source_mode, json_config, created_by
            ) VALUES (?, ?, ?, ?, 'json_game', ?, ?)`
          )
          .run(channelId, topicId, title, description, rawJson, req.user!.id);

        const game = db.prepare('SELECT * FROM channel_games WHERE id = ?').get(Number(info.lastInsertRowid));
        res.status(201).json({ game });
        return;
      }

      if (ext === '.zip') {
        const folderName = `game_${channelId}_${crypto.randomBytes(4).toString('hex')}`;
        const targetDir = path.join(gamesRootDir, folderName);
        fs.mkdirSync(targetDir, { recursive: true });

        const zip = new AdmZip(file.path);
        const entries = zip.getEntries();
        let entryFile = '';

        for (const entry of entries) {
          if (entry.isDirectory) continue;
          const cleanName = entry.entryName.replace(/\\/g, '/');
          // Zip-slip güvenlik kontrolü
          const destPath = path.resolve(targetDir, cleanName);
          if (!destPath.startsWith(targetDir + path.sep)) {
            continue;
          }
          fs.mkdirSync(path.dirname(destPath), { recursive: true });
          fs.writeFileSync(destPath, entry.getData());

          if (!entryFile && path.basename(cleanName).toLowerCase() === 'index.html') {
            entryFile = cleanName;
          }
        }

        // Eğer index.html yoksa ilk .html dosyasını bul
        if (!entryFile) {
          const firstHtml = entries.find((e) => !e.isDirectory && e.entryName.toLowerCase().endsWith('.html'));
          if (firstHtml) entryFile = firstHtml.entryName.replace(/\\/g, '/');
        }

        // Eğer ZIP içinde sadece .json varsa onu JSON oyunu olarak kaydet
        if (!entryFile) {
          const firstJson = entries.find((e) => !e.isDirectory && e.entryName.toLowerCase().endsWith('.json'));
          if (firstJson) {
            const rawJson = firstJson.getData().toString('utf8');
            JSON.parse(rawJson);
            fs.rmSync(targetDir, { recursive: true, force: true });
            const info = db
              .prepare(
                `INSERT INTO channel_games (
                  channel_id, topic_id, title, description, source_mode, json_config, created_by
                ) VALUES (?, ?, ?, ?, 'json_game', ?, ?)`
              )
              .run(channelId, topicId, title, description, rawJson, req.user!.id);
            const game = db.prepare('SELECT * FROM channel_games WHERE id = ?').get(Number(info.lastInsertRowid));
            res.status(201).json({ game });
            return;
          }

          fs.rmSync(targetDir, { recursive: true, force: true });
          res.status(400).json({ error: 'ZIP paketinde çalıştırılabilir bir index.html veya .json dosyası bulunamadı.' });
          return;
        }

        const info = db
          .prepare(
            `INSERT INTO channel_games (
              channel_id, topic_id, title, description, source_mode, extract_dir, entry_file, created_by
            ) VALUES (?, ?, ?, ?, 'zip', ?, ?, ?)`
          )
          .run(channelId, topicId, title, description, folderName, entryFile, req.user!.id);

        const game = db.prepare('SELECT * FROM channel_games WHERE id = ?').get(Number(info.lastInsertRowid));
        wsHub.broadcast({
          type: 'SYSTEM_NOTICE',
          channelId,
          title: `Yeni ZIP Web Oyunu Yüklendi: ${title}`,
          message: 'Oyunlar sekmesinden hemen oynayabilirsiniz!',
        });
        res.status(201).json({ game });
        return;
      }

      res.status(400).json({ error: 'Desteklenen dosya türleri: .zip, .html veya .json' });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Paket işlenirken hata oluştu.',
      });
    } finally {
      fs.unlink(file.path, () => {});
    }
  }
);

// --- IFRAME OYUN SUNUCUSU (HTML VE ÇIKARILMIŞ ZIP DOSYALARI) ---
router.get('/:gameId/play', (req, res) => {
  const gameId = Number(req.params.gameId);
  const db = getDb();
  const game = db.prepare('SELECT * FROM channel_games WHERE id = ?').get(gameId) as
    | {
        source_mode: string;
        html_content: string;
        extract_dir: string;
        entry_file: string;
      }
    | undefined;

  if (!game) {
    res.status(404).send('<h2>Oyun bulunamadı.</h2>');
    return;
  }

  if (game.source_mode === 'zip' && game.extract_dir) {
    res.redirect(`/api/games/${gameId}/files/${game.entry_file}`);
    return;
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(game.html_content);
});

router.get(/^\/(\d+)\/files\/(.+)$/, (req, res) => {
  const gameId = Number(req.params[0]);
  const relPath = String(req.params[1] || '');
  const db = getDb();
  const game = db.prepare('SELECT extract_dir FROM channel_games WHERE id = ? AND source_mode = ?').get(gameId, 'zip') as
    | { extract_dir: string }
    | undefined;

  if (!game || !game.extract_dir) {
    res.status(404).send('Bulunamadı');
    return;
  }

  const baseDir = path.join(gamesRootDir, path.basename(game.extract_dir));
  const fullPath = path.resolve(baseDir, relPath);
  if (!fullPath.startsWith(baseDir + path.sep) && fullPath !== baseDir) {
    res.status(403).send('Yetkisiz yol');
    return;
  }
  if (!fs.existsSync(fullPath)) {
    res.status(404).send('Dosya bulunamadı');
    return;
  }
  res.sendFile(fullPath);
});

// --- OYUN TAMAMLAMA & ÖDÜL (ÖĞRENCİ) ---
router.post('/:gameId/complete', requireAuth, (req: AuthRequest, res) => {
  const gameId = Number(req.params.gameId);
  const score = Math.max(0, Math.min(1000, Number(req.body?.score ?? 100)));
  const maxScore = Math.max(1, Math.min(1000, Number(req.body?.max_score ?? 100)));

  const db = getDb();
  const game = db.prepare('SELECT * FROM channel_games WHERE id = ?').get(gameId) as
    | { id: number; title: string; reward_xp: number; reward_coins: number }
    | undefined;
  if (!game) {
    res.status(404).json({ error: 'Oyun bulunamadı.' });
    return;
  }

  const prevPlays = db
    .prepare('SELECT COUNT(*) AS cnt FROM game_plays WHERE game_id = ? AND user_id = ?')
    .get(gameId, req.user!.id) as { cnt: number };

  db.prepare('INSERT INTO game_plays (game_id, user_id, score, max_score) VALUES (?, ?, ?, ?)').run(
    gameId,
    req.user!.id,
    score,
    maxScore
  );

  // İlk tamamlamada tam ödül, tekrar oynayışta küçük pekiştirme ödülü
  const firstTime = prevPlays.cnt === 0;
  const xpEarned = firstTime ? game.reward_xp : 5;
  const coinsEarned = firstTime ? game.reward_coins : 3;
  const userProgress = awardUserProgress(db, req.user!.id, coinsEarned, xpEarned);

  res.json({
    message: firstTime
      ? `"${game.title}" tamamlandı! +${coinsEarned} Jeton, +${xpEarned} XP kazandınız!`
      : `Tekrar tamamladınız! +${coinsEarned} Jeton, +${xpEarned} XP.`,
    rewards: { coins_earned: coinsEarned, xp_earned: xpEarned },
    user_progress: userProgress,
  });
});

// --- OYUN SİL (ÖĞRETMEN) ---
router.delete('/:gameId', requireAuth, requireRole('dokkaebi'), (req: AuthRequest, res) => {
  const gameId = Number(req.params.gameId);
  const db = getDb();
  const game = db
    .prepare(
      `SELECT g.id, g.extract_dir, c.dokkaebi_id FROM channel_games g
       JOIN channels c ON c.id = g.channel_id WHERE g.id = ?`
    )
    .get(gameId) as { id: number; extract_dir: string; dokkaebi_id: number } | undefined;

  if (!game || game.dokkaebi_id !== req.user!.id) {
    res.status(403).json({ error: 'Oyun bulunamadı veya yetkiniz yok.' });
    return;
  }

  db.prepare('DELETE FROM channel_games WHERE id = ?').run(gameId);
  if (game.extract_dir) {
    fs.rmSync(path.join(gamesRootDir, path.basename(game.extract_dir)), { recursive: true, force: true });
  }
  res.json({ message: 'Etkinlik oyunu silindi.' });
});

export default router;

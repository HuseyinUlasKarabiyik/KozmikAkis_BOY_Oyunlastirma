import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getDb } from '../db/database';
import { requireAuth, signToken, type AuthRequest } from '../middleware/auth';

const router = Router();

const RegisterSchema = z.object({
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/),
  display_name: z.string().min(2).max(60),
  password: z.string().min(4).max(100),
  role: z.enum(['dokkaebi', 'incarnation']).default('incarnation'),
});

const LoginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

router.post('/register', (req, res) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz kayıt bilgileri.', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM users WHERE username = ?')
    .get(parsed.data.username);
  if (existing) {
    res.status(409).json({ error: 'Bu kullanıcı adı zaten kullanılıyor.' });
    return;
  }

  const passwordHash = bcrypt.hashSync(parsed.data.password, 10);
  const title =
    parsed.data.role === 'dokkaebi' ? 'Kanal Akış Muhafızı' : 'Kozmik Akış Yolcusu';

  const result = db
    .prepare(
      'INSERT INTO users (username, display_name, password_hash, role, title) VALUES (?, ?, ?, ?, ?)'
    )
    .run(parsed.data.username, parsed.data.display_name, passwordHash, parsed.data.role, title);

  const id = Number(result.lastInsertRowid);
  const user = {
    id,
    username: parsed.data.username,
    display_name: parsed.data.display_name,
    role: parsed.data.role,
  };
  const token = signToken(user);

  res.status(201).json({
    token,
    user: { ...user, title, coins: 100, xp: 0, level: 1 },
  });
});

router.post('/login', (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Kullanıcı adı ve şifre gereklidir.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT * FROM users WHERE username = ?')
    .get(parsed.data.username) as
    | {
        id: number;
        username: string;
        display_name: string;
        password_hash: string;
        role: 'dokkaebi' | 'incarnation';
        title: string;
        coins: number;
        xp: number;
        level: number;
      }
    | undefined;

  if (!row || !bcrypt.compareSync(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı.' });
    return;
  }

  const token = signToken({
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    role: row.role,
  });

  res.json({
    token,
    user: {
      id: row.id,
      username: row.username,
      display_name: row.display_name,
      role: row.role,
      title: row.title,
      coins: row.coins,
      xp: row.xp,
      level: row.level,
    },
  });
});

router.get('/me', requireAuth, (req: AuthRequest, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT id, username, display_name, role, title, coins, xp, level, created_at FROM users WHERE id = ?')
    .get(req.user!.id);
  if (!row) {
    res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
    return;
  }
  res.json({ user: row });
});

router.get('/test-accounts', (_req, res) => {
  res.json({
    note: 'Gerçek öğrenci verisi yerine yalnızca anonim test hesapları kullanılır.',
    accounts: [
      { username: 'muhafiz_ayaz', password: 'demo123', role: 'dokkaebi', label: 'Muhafız Ayaz (Öğretmen)' },
      { username: 'yolcu_deniz', password: 'demo123', role: 'incarnation', label: 'Deniz Aksoy (Test Öğrenci 1)' },
      { username: 'yolcu_kerem', password: 'demo123', role: 'incarnation', label: 'Kerem Yılmaz (Test Öğrenci 2)' },
      { username: 'yolcu_elif', password: 'demo123', role: 'incarnation', label: 'Elif Kaya (Test Öğrenci 3)' },
    ],
  });
});

export default router;

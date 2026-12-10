import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/database';
import { requireAuth, signToken, type AuthRequest } from '../middleware/auth';
import { sendTeacherApprovalEmail } from '../services/mailer';

const router = Router();

const RegisterSchema = z.object({
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/),
  display_name: z.string().min(2).max(60),
  email: z.string().email().optional().or(z.literal('')),
  password: z.string().min(4).max(100),
  role: z.enum(['dokkaebi', 'incarnation']).default('incarnation'),
});

const LoginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

router.post('/register', async (req, res) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz kayıt bilgileri.', details: parsed.error.flatten() });
    return;
  }

  const isTeacher = parsed.data.role === 'dokkaebi';
  const email = (parsed.data.email || '').trim();
  if (isTeacher && !email) {
    res.status(400).json({ error: 'Öğretmen (Akış Muhafızı) başvurusu için geçerli bir e-posta adresi gereklidir.' });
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
  const title = isTeacher ? 'Kanal Akış Muhafızı' : 'Kozmik Akış Yolcusu';
  const isVerified = isTeacher ? 0 : 1;
  const verificationToken = isTeacher ? crypto.randomBytes(24).toString('hex') : null;

  const result = db
    .prepare(
      `INSERT INTO users (
        username, display_name, email, password_hash, role, title, is_verified, verification_token
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      parsed.data.username,
      parsed.data.display_name,
      email,
      passwordHash,
      parsed.data.role,
      title,
      isVerified,
      verificationToken
    );

  const id = Number(result.lastInsertRowid);

  if (isTeacher && verificationToken) {
    const publicBase = (
      process.env.PUBLIC_BASE_URL?.trim() ||
      `${req.protocol}://${req.get('host')}`
    ).replace(/\/$/, '');

    const approveUrl = `${publicBase}/api/auth/verify-teacher?token=${verificationToken}&action=approve`;
    const rejectUrl = `${publicBase}/api/auth/verify-teacher?token=${verificationToken}&action=reject`;

    let mailMode = 'console-fallback';
    try {
      const mailRes = await sendTeacherApprovalEmail({
        displayName: parsed.data.display_name,
        username: parsed.data.username,
        applicantEmail: email,
        approveUrl,
        rejectUrl,
      });
      mailMode = mailRes.mode;
    } catch (err) {
      console.error('[Mailer Hatası]', err);
    }

    res.status(202).json({
      pending_approval: true,
      mail_mode: mailMode,
      message:
        'Öğretmen (Akış Muhafızı) başvurunuz alındı! Yönetici onay e-postası gönderildi; onaylandığında hesabınızla giriş yapabilirsiniz.',
    });
    return;
  }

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

router.get('/verify-teacher', (req, res) => {
  const token = String(req.query.token || '').trim();
  const action = String(req.query.action || 'approve').trim();
  if (!token) {
    res.status(400).send('<h2>Geçersiz doğrulama bağlantısı.</h2>');
    return;
  }

  const db = getDb();
  const user = db
    .prepare('SELECT id, username, display_name, is_verified FROM users WHERE verification_token = ?')
    .get(token) as { id: number; username: string; display_name: string; is_verified: number } | undefined;

  if (!user) {
    res.status(404).send(`
      <div style="font-family:sans-serif;background:#040814;color:#e2e8f0;padding:40px;min-height:100vh;">
        <h2 style="color:#f87171;">Bağlantı geçersiz veya daha önce kullanılmış.</h2>
      </div>
    `);
    return;
  }

  if (action === 'reject') {
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    res.send(`
      <div style="font-family:sans-serif;background:#040814;color:#e2e8f0;padding:40px;min-height:100vh;">
        <h2 style="color:#fb7185;">✕ Öğretmen Başvurusu Reddedildi</h2>
        <p>${user.display_name} (@${user.username}) başvurusu sistemden silindi.</p>
      </div>
    `);
    return;
  }

  db.prepare('UPDATE users SET is_verified = 1, verification_token = NULL WHERE id = ?').run(user.id);
  res.send(`
    <div style="font-family:sans-serif;background:#040814;color:#e2e8f0;padding:40px;min-height:100vh;">
      <h2 style="color:#34d399;">✓ Öğretmen Hesabı Onaylandı!</h2>
      <p><strong>${user.display_name}</strong> (@${user.username}) artık Akış Muhafızı (Öğretmen) paneline giriş yapabilir.</p>
    </div>
  `);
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
        is_verified: number;
        coins: number;
        xp: number;
        level: number;
      }
    | undefined;

  if (!row || !bcrypt.compareSync(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı.' });
    return;
  }

  if (row.is_verified === 0) {
    res.status(403).json({
      error: 'Öğretmen hesabınız henüz yönetici e-postası üzerinden onaylanmadı. Onay sonrası giriş yapabilirsiniz.',
    });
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
    .prepare('SELECT id, username, display_name, email, role, title, coins, xp, level, created_at FROM users WHERE id = ?')
    .get(req.user!.id);
  if (!row) {
    res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
    return;
  }
  res.json({ user: row });
});

export default router;

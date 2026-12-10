import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthUser {
  id: number;
  username: string;
  display_name: string;
  role: 'dokkaebi' | 'incarnation';
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

const getJwtSecret = (): string => {
  return process.env.JWT_SECRET || 'dev-star-stream-secret-change-in-env';
};

export function signToken(user: AuthUser): string {
  return jwt.sign(user, getJwtSecret(), { expiresIn: '7d' });
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Oturum açmanız gerekiyor.' });
    return;
  }
  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, getJwtSecret()) as AuthUser;
    req.user = payload;
    next();
  } catch {
    res.status(401).json({ error: 'Geçersiz veya süresi dolmuş oturum belirteci.' });
  }
}

export function requireRole(role: 'dokkaebi' | 'incarnation') {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Oturum açmanız gerekiyor.' });
      return;
    }
    if (req.user.role !== role) {
      res.status(403).json({
        error:
          role === 'dokkaebi'
            ? 'Bu işlem yalnızca Akış Muhafızı (Öğretmen) yetkisiyle yapılabilir.'
            : 'Bu işlem yalnızca Yıldız Yolcusu (Öğrenci) hesapları içindir.',
      });
      return;
    }
    next();
  };
}

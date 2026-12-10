import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { getDb } from './db/database';
import { wsHub } from './services/wsHub';
import authRoutes from './routes/auth';
import channelRoutes from './routes/channels';
import dokkaebiRoutes from './routes/dokkaebi';
import practiceRoutes from './routes/practice';
import gamificationRoutes from './routes/gamification';

export function createApp() {
  getDb();

  const app = express();
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN || '*',
      credentials: false,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
    const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());
    const preferred = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
    const activeAiMode =
      (preferred === 'gemini' && hasGemini) || (preferred === 'openai' && hasOpenAI)
        ? `live:${preferred}`
        : 'local-demo';

    res.json({
      status: 'ok',
      service: 'Yıldız Akışı — BOY Oyunlaştırılmış Alıştırma Sistemi',
      ai_mode: activeAiMode,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/channels', channelRoutes);
  app.use('/api/dokkaebi', dokkaebiRoutes);
  app.use('/api/practice', practiceRoutes);
  app.use('/api/gamification', gamificationRoutes);

  // Eğer frontend/dist mevcutsa tek sunucu olarak web uygulamasını da servis et
  const distCandidates = [
    path.resolve(__dirname, '../../frontend/dist'),
    path.resolve(process.cwd(), '../frontend/dist'),
    path.resolve(process.cwd(), 'frontend/dist'),
  ];
  const frontendDist = distCandidates.find((p) => fs.existsSync(path.join(p, 'index.html')));
  if (frontendDist) {
    app.use(express.static(frontendDist));
    app.get(/^\/(?!api|ws).*/, (_req, res) => {
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4000);
  const app = createApp();
  const server = http.createServer(app);
  wsHub.attach(server);

  server.listen(port, '0.0.0.0', () => {
    console.log(`[Yıldız Akışı Backend] http://localhost:${port} adresinde çalışıyor`);
    console.log(`[WebSocket] ws://localhost:${port}/ws aktif`);
  });
}

import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'node:http';

export interface SystemEvent {
  type: 'SYSTEM_NOTICE' | 'MATCH_UPDATE' | 'TEAM_UPDATE' | 'STORY_UNLOCKED';
  channelId?: number;
  title: string;
  message: string;
  payload?: unknown;
  timestamp: string;
}

class WsHub {
  private wss: WebSocketServer | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;

  attach(server: Server): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('error', (err) => {
      console.error('[WS Server Hatası]', err.message);
    });

    this.wss.on('connection', (socket) => {
      socket.on('error', () => {
        /* İstemci ani kopuşlarında sunucunun çökmesini engelle */
      });

      try {
        socket.send(
          JSON.stringify({
            type: 'SYSTEM_NOTICE',
            title: 'Kozmik Akış Bağlantısı Kuruldu',
            message: 'Sistem penceresi canlı bildirimler için hazır.',
            timestamp: new Date().toISOString(),
          } satisfies SystemEvent)
        );
      } catch {
        /* ignore */
      }
    });

    // Cloudflare Tunnel / proxy zaman aşımını önlemek için 30 saniyede bir ping
    this.heartbeatTimer = setInterval(() => {
      if (!this.wss) return;
      for (const client of this.wss.clients) {
        if (client.readyState === WebSocket.OPEN) {
          try {
            client.ping();
          } catch {
            /* ignore */
          }
        }
      }
    }, 30000);

    this.wss.on('close', () => {
      if (this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
      }
    });
  }

  broadcast(event: Omit<SystemEvent, 'timestamp'>): void {
    if (!this.wss) return;
    const data = JSON.stringify({
      ...event,
      timestamp: new Date().toISOString(),
    });
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(data);
        } catch {
          /* ignore */
        }
      }
    }
  }
}

export const wsHub = new WsHub();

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

  attach(server: Server): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.wss.on('connection', (socket) => {
      socket.send(
        JSON.stringify({
          type: 'SYSTEM_NOTICE',
          title: 'Yıldız Akışı Bağlantısı Kuruldu',
          message: 'Sistem penceresi canlı bildirimler için hazır.',
          timestamp: new Date().toISOString(),
        } satisfies SystemEvent)
      );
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
        client.send(data);
      }
    }
  }
}

export const wsHub = new WsHub();

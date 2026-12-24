import http from 'http';
import { URL } from 'url';
import WebSocket, { WebSocketServer } from 'ws';
import { AppDataStore, BallEvent, ChatMessageRecord, LeaderboardEntry, MatchSummaryView } from '../types';
import { DEFAULT_MATCH_ID, toMatchSummaryView } from '../db/seedData';

interface TrackedClient {
  ws: WebSocket;
  matchId: string;
  isAlive: boolean;
}

export class MatchWebSocketHub {
  private wss: WebSocketServer;
  private clients = new Set<TrackedClient>();
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private getIsSimulatorRunning: () => boolean;

  constructor(
    server: http.Server,
    private store: AppDataStore,
    getIsSimulatorRunning: () => boolean
  ) {
    this.getIsSimulatorRunning = getIsSimulatorRunning;
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.setup();
  }

  private setup(): void {
    this.wss.on('connection', async (ws, req) => {
      const baseUrl = `http://${req.headers.host || 'localhost'}`;
      const parsed = new URL(req.url || '/ws', baseUrl);
      const matchId = parsed.searchParams.get('matchId') || DEFAULT_MATCH_ID;
      const sinceSeqRaw = Number(parsed.searchParams.get('sinceSeq') || '0');
      const sinceSeq = Number.isFinite(sinceSeqRaw) && sinceSeqRaw >= 0 ? Math.floor(sinceSeqRaw) : 0;

      const client: TrackedClient = { ws, matchId, isAlive: true };
      this.clients.add(client);

      ws.on('pong', () => {
        client.isAlive = true;
      });

      ws.on('message', async (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as {
            type?: string;
            matchId?: string;
            sinceSeq?: number;
          };
          if (msg.type === 'subscribe') {
            client.matchId = msg.matchId || DEFAULT_MATCH_ID;
            const reqSince = typeof msg.sinceSeq === 'number' && msg.sinceSeq >= 0 ? Math.floor(msg.sinceSeq) : 0;
            await this.sendInitialSync(client, reqSince);
          } else if (msg.type === 'ping') {
            this.sendToClient(ws, { type: 'pong', ts: Date.now() });
          }
        } catch {
          this.sendToClient(ws, { type: 'error', message: 'Invalid WebSocket message format' });
        }
      });

      ws.on('close', () => {
        this.clients.delete(client);
      });

      ws.on('error', () => {
        this.clients.delete(client);
      });

      await this.sendInitialSync(client, sinceSeq);
    });

    // Heartbeat to prune dead sockets cleanly
    this.heartbeatTimer = setInterval(() => {
      for (const client of this.clients) {
        if (!client.isAlive) {
          client.ws.terminate();
          this.clients.delete(client);
          continue;
        }
        client.isAlive = false;
        client.ws.ping();
      }
    }, 25000);
  }

  private async sendInitialSync(client: TrackedClient, sinceSeq: number): Promise<void> {
    const match = await this.store.getMatch(client.matchId);
    if (!match) {
      this.sendToClient(client.ws, { type: 'error', message: 'Match not found' });
      return;
    }

    const summary = toMatchSummaryView(match, this.getIsSimulatorRunning());
    let balls: BallEvent[] = [];
    let isReplay = false;

    if (sinceSeq > 0 && sinceSeq < match.lastSeq) {
      balls = await this.store.getBallsSince(client.matchId, sinceSeq, 150);
      isReplay = balls.length > 0;
    } else if (sinceSeq === 0) {
      balls = await this.store.getRecentBalls(client.matchId, 40);
    }

    const chatMessages = await this.store.getRecentChatMessages(client.matchId, 40);
    const leaderboard = await this.store.getLeaderboard(15);

    this.sendToClient(client.ws, {
      type: 'snapshot',
      match: summary,
      balls,
      replayedCount: isReplay ? balls.length : 0,
      isReplay,
      chatMessages,
      leaderboard,
      storageMode: this.store.mode,
    });
  }

  broadcastBall(matchId: string, match: MatchSummaryView, ball: BallEvent): void {
    this.broadcast(matchId, {
      type: 'ball',
      match,
      ball,
    });
  }

  broadcastMatchUpdate(matchId: string, match: MatchSummaryView, event?: string): void {
    this.broadcast(matchId, {
      type: 'match_update',
      match,
      event: event || 'update',
    });
  }

  broadcastChatMessage(matchId: string, message: ChatMessageRecord): void {
    this.broadcast(matchId, {
      type: 'chat_message',
      message,
    });
  }

  broadcastLeaderboard(matchId: string, leaderboard: LeaderboardEntry[]): void {
    this.broadcast(matchId, {
      type: 'leaderboard_update',
      leaderboard,
    });
  }

  broadcastPredictionsResolved(matchId: string, count: number): void {
    this.broadcast(matchId, {
      type: 'predictions_resolved',
      count,
    });
  }

  private broadcast(matchId: string, payload: unknown): void {
    const serialized = JSON.stringify(payload);
    for (const client of this.clients) {
      if (client.matchId === matchId && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(serialized);
      }
    }
  }

  private sendToClient(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  getConnectedCount(): number {
    return this.clients.size;
  }

  close(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.wss.close();
  }
}

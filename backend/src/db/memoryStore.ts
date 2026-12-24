import {
  AppDataStore,
  BallEvent,
  ChatMessageRecord,
  LeaderboardEntry,
  MatchRecord,
  PredictionRecord,
  PredictionStatus,
  UserRecord,
} from '../types';
import { createInitialMatchRecord, DEFAULT_MATCH_ID, DEMO_LEADERBOARD_USERS } from './seedData';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

export class MemoryStore implements AppDataStore {
  readonly mode = 'memory' as const;
  private users = new Map<string, UserRecord>();
  private matches = new Map<string, MatchRecord>();
  private balls = new Map<string, BallEvent[]>();
  private predictions = new Map<string, PredictionRecord>();
  private chats = new Map<string, ChatMessageRecord[]>();

  async init(): Promise<void> {
    if (this.users.size === 0) {
      for (const demo of DEMO_LEADERBOARD_USERS) {
        this.users.set(demo.id, {
          id: demo.id,
          username: demo.username,
          email: demo.email,
          passwordHash: '$demo$no-login-allowed',
          points: demo.points,
          correctPredictions: demo.correct,
          totalPredictions: demo.total,
          isDemo: true,
          createdAt: new Date().toISOString(),
        });
      }
    }

    if (!this.matches.has(DEFAULT_MATCH_ID)) {
      this.matches.set(DEFAULT_MATCH_ID, createInitialMatchRecord(DEFAULT_MATCH_ID));
      this.balls.set(DEFAULT_MATCH_ID, []);
      this.chats.set(DEFAULT_MATCH_ID, []);
    }
  }

  async close(): Promise<void> {
    // Nothing to close in memory mode
  }

  async createUser(input: {
    id: string;
    username: string;
    email: string;
    passwordHash: string;
    startingPoints: number;
    isDemo?: boolean;
  }): Promise<UserRecord> {
    const user: UserRecord = {
      id: input.id,
      username: input.username,
      email: input.email.toLowerCase(),
      passwordHash: input.passwordHash,
      points: input.startingPoints,
      correctPredictions: 0,
      totalPredictions: 0,
      isDemo: Boolean(input.isDemo),
      createdAt: new Date().toISOString(),
    };
    this.users.set(user.id, user);
    return clone(user);
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const lower = email.toLowerCase();
    for (const user of this.users.values()) {
      if (user.email.toLowerCase() === lower) return clone(user);
    }
    return null;
  }

  async findUserByUsername(username: string): Promise<UserRecord | null> {
    const lower = username.toLowerCase();
    for (const user of this.users.values()) {
      if (user.username.toLowerCase() === lower) return clone(user);
    }
    return null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const user = this.users.get(id);
    return user ? clone(user) : null;
  }

  async updateUserPointsAndStats(
    userId: string,
    deltaPoints: number,
    deltaCorrect: number,
    deltaTotal: number
  ): Promise<UserRecord | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.points = Math.max(0, user.points + deltaPoints);
    user.correctPredictions += deltaCorrect;
    user.totalPredictions += deltaTotal;
    return clone(user);
  }

  async getLeaderboard(limit: number): Promise<LeaderboardEntry[]> {
    const sorted = Array.from(this.users.values()).sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.correctPredictions !== a.correctPredictions) return b.correctPredictions - a.correctPredictions;
      return a.createdAt.localeCompare(b.createdAt);
    });
    return sorted.slice(0, limit).map((u, idx) => ({
      rank: idx + 1,
      userId: u.id,
      username: u.username,
      points: u.points,
      correctPredictions: u.correctPredictions,
      totalPredictions: u.totalPredictions,
      accuracy: u.totalPredictions > 0 ? Math.round((u.correctPredictions / u.totalPredictions) * 100) : 0,
      isDemo: u.isDemo,
    }));
  }

  async getMatch(matchId: string): Promise<MatchRecord | null> {
    const match = this.matches.get(matchId);
    return match ? clone(match) : null;
  }

  async listMatches(): Promise<MatchRecord[]> {
    return Array.from(this.matches.values()).map((m) => clone(m));
  }

  async saveMatch(match: MatchRecord): Promise<void> {
    this.matches.set(match.id, clone({ ...match, updatedAt: new Date().toISOString() }));
  }

  async appendBall(ball: BallEvent): Promise<void> {
    const list = this.balls.get(ball.matchId) || [];
    if (!list.some((b) => b.seq === ball.seq)) {
      list.push(clone(ball));
      list.sort((a, b) => a.seq - b.seq);
      this.balls.set(ball.matchId, list);
    }
  }

  async getBallsSince(matchId: string, sinceSeq: number, limit = 150): Promise<BallEvent[]> {
    const list = this.balls.get(matchId) || [];
    return list.filter((b) => b.seq > sinceSeq).slice(0, limit).map((b) => clone(b));
  }

  async getRecentBalls(matchId: string, limit = 40): Promise<BallEvent[]> {
    const list = this.balls.get(matchId) || [];
    return list.slice(-limit).map((b) => clone(b));
  }

  async clearMatchBalls(matchId: string): Promise<void> {
    this.balls.set(matchId, []);
  }

  async createPrediction(prediction: PredictionRecord): Promise<PredictionRecord> {
    this.predictions.set(prediction.id, clone(prediction));
    return clone(prediction);
  }

  async getPredictionsByUser(userId: string, matchId?: string): Promise<PredictionRecord[]> {
    return Array.from(this.predictions.values())
      .filter((p) => p.userId === userId && (!matchId || p.matchId === matchId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 50)
      .map((p) => clone(p));
  }

  async getPendingPredictions(matchId: string): Promise<PredictionRecord[]> {
    return Array.from(this.predictions.values())
      .filter((p) => p.matchId === matchId && p.status === 'PENDING')
      .map((p) => clone(p));
  }

  async resolvePrediction(
    id: string,
    status: PredictionStatus,
    payoutPoints: number,
    resolvedNote: string
  ): Promise<PredictionRecord | null> {
    const pred = this.predictions.get(id);
    if (!pred || pred.status !== 'PENDING') return null;
    pred.status = status;
    pred.payoutPoints = payoutPoints;
    pred.resolvedNote = resolvedNote;
    pred.resolvedAt = new Date().toISOString();
    return clone(pred);
  }

  async addChatMessage(msg: ChatMessageRecord): Promise<ChatMessageRecord> {
    const list = this.chats.get(msg.matchId) || [];
    list.push(clone(msg));
    if (list.length > 200) list.splice(0, list.length - 200);
    this.chats.set(msg.matchId, list);
    return clone(msg);
  }

  async getRecentChatMessages(matchId: string, limit = 50): Promise<ChatMessageRecord[]> {
    const list = this.chats.get(matchId) || [];
    return list
      .filter((m) => m.moderationStatus === 'allowed')
      .slice(-limit)
      .map((m) => clone(m));
  }
}

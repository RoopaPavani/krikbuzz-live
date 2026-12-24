import {
  AskAIResponse,
  BallEvent,
  ChatMessage,
  HealthInfo,
  LeaderboardEntry,
  MarketType,
  MatchSummary,
  Prediction,
  User,
} from './types';

export const DEFAULT_MATCH_ID = 'match-mum-blr-t20';
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'krikbuzz_live_jwt';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage issues
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryAfterSeconds?: number,
    public moderated?: boolean
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      payload.error || `Request failed with status ${res.status}`,
      res.status,
      typeof payload.retryAfterSeconds === 'number' ? payload.retryAfterSeconds : undefined,
      Boolean(payload.moderated)
    );
  }
  return payload as T;
}

export const api = {
  getHealth: () => request<HealthInfo>('/api/health'),

  signup: (username: string, email: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ username, email, password }),
    }),

  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<{ user: User }>('/api/auth/me'),

  getMatch: (matchId = DEFAULT_MATCH_ID) =>
    request<{ match: MatchSummary; balls: BallEvent[] }>(`/api/matches/${encodeURIComponent(matchId)}`),

  getBallsSince: (matchId: string, sinceSeq: number) =>
    request<{ matchId: string; sinceSeq: number; lastSeq: number; balls: BallEvent[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?sinceSeq=${sinceSeq}`
    ),

  askMatchAI: (matchId: string, question: string) =>
    request<AskAIResponse>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  controlSimulator: (matchId: string, action: 'pause' | 'resume' | 'next_ball' | 'restart') =>
    request<{ action: string; match: MatchSummary | null }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulator/control`,
      {
        method: 'POST',
        body: JSON.stringify({ action }),
      }
    ),

  getLeaderboard: () => request<{ leaderboard: LeaderboardEntry[] }>('/api/predictions/leaderboard'),

  getMyPredictions: (matchId = DEFAULT_MATCH_ID) =>
    request<{ predictions: Prediction[]; user: User | null }>(
      `/api/predictions/me?matchId=${encodeURIComponent(matchId)}`
    ),

  placePrediction: (input: {
    matchId: string;
    marketType: MarketType;
    selection: string;
    stakePoints: number;
  }) =>
    request<{ prediction: Prediction; user: User | null }>('/api/predictions', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  getChatMessages: (matchId = DEFAULT_MATCH_ID) =>
    request<{ messages: ChatMessage[] }>(`/api/chat/${encodeURIComponent(matchId)}`),

  sendChatMessage: (matchId: string, message: string) =>
    request<{ message: ChatMessage }>(`/api/chat/${encodeURIComponent(matchId)}`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),
};

export function getWebSocketUrl(matchId: string, sinceSeq: number): string {
  const configured = (import.meta.env.VITE_WS_URL || '').trim();
  const params = `matchId=${encodeURIComponent(matchId)}&sinceSeq=${Math.max(0, sinceSeq)}`;
  if (configured) {
    return `${configured.replace(/\/$/, '')}?${params}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws?${params}`;
}

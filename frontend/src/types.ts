export type MatchStatus = 'LIVE' | 'INNINGS_BREAK' | 'COMPLETED';
export type MarketType = 'MATCH_WINNER' | 'NEXT_OVER_RUNS' | 'NEXT_OVER_WICKET';
export type PredictionStatus = 'PENDING' | 'WON' | 'LOST' | 'REFUNDED';

export interface BatterStats {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  dismissalText?: string;
}

export interface BowlerStats {
  name: string;
  legalBalls: number;
  runsConceded: number;
  wickets: number;
  maidens: number;
  currentOverRuns: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  runs: number;
  oversDisplay: string;
  batter: string;
}

export interface OverSummary {
  inningsNumber: number;
  overNumber: number;
  runs: number;
  wickets: number;
  bowler: string;
  balls: string[];
}

export interface InningsSnapshot {
  inningsNumber: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  oversDisplay: string;
  runRate: number;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  fallOfWickets: FallOfWicket[];
  overSummaries: OverSummary[];
}

export interface MatchSummary {
  id: string;
  title: string;
  format: string;
  venue: string;
  status: MatchStatus;
  teamA: string;
  teamB: string;
  teamAShort: string;
  teamBShort: string;
  inningsNumber: number;
  battingTeam: string;
  bowlingTeam: string;
  battingShort: string;
  bowlingShort: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  oversDisplay: string;
  oversLimit: number;
  runRate: number;
  requiredRunRate: number | null;
  runsNeeded: number | null;
  ballsRemaining: number;
  target: number | null;
  firstInningsSummary: string | null;
  striker: BatterStats;
  nonStriker: BatterStats;
  bowler: BowlerStats;
  currentOverBalls: string[];
  recentOvers: OverSummary[];
  fallOfWickets: FallOfWicket[];
  batters: BatterStats[];
  bowlers: BowlerStats[];
  extras: {
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
    total: number;
  };
  partnership: {
    runs: number;
    balls: number;
  };
  firstInnings?: InningsSnapshot;
  lastSeq: number;
  winner: string | null;
  resultSummary: string | null;
  simulatorRunning: boolean;
  updatedAt: string;
}

export interface BallEvent {
  id: string;
  matchId: string;
  seq: number;
  inningsNumber: number;
  overNumber: number;
  ballInOver: number;
  oversDisplay: string;
  batter: string;
  bowler: string;
  runsBatter: number;
  runsExtras: number;
  totalRuns: number;
  extraType: 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE' | null;
  isWicket: boolean;
  wicketType: string | null;
  dismissedBatter: string | null;
  isLegal: boolean;
  eventTag: string;
  scoreAfter: number;
  wicketsAfter: number;
  commentary: string;
  commentarySource: 'gemini' | 'template';
  createdAt: string;
}

export interface User {
  id: string;
  username: string;
  email: string;
  points: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracy: number;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  points: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracy: number;
  isDemo: boolean;
}

export interface Prediction {
  id: string;
  userId: string;
  matchId: string;
  marketType: MarketType;
  targetOver: number | null;
  inningsNumber: number;
  selection: string;
  stakePoints: number;
  potentialReward: number;
  status: PredictionStatus;
  payoutPoints: number;
  resolvedNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  userId: string;
  username: string;
  message: string;
  moderationStatus: 'allowed' | 'blocked';
  moderationReason: string | null;
  moderationSource: 'gemini' | 'rules';
  createdAt: string;
}

export interface HealthInfo {
  status: string;
  storageMode: 'postgres' | 'memory';
  aiMode: 'gemini' | 'fallback';
  geminiModel: string | null;
  simulatorRunning: boolean;
  simulatorIntervalMs: number;
  wsClients: number;
  defaultMatchId: string;
}

export interface AskAIResponse {
  question: string;
  answer: string;
  source: 'gemini' | 'match-data-engine';
  groundedAtSeq: number;
  groundedAtScore: string;
  answeredAt: string;
}

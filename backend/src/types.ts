export type MatchStatus = 'LIVE' | 'INNINGS_BREAK' | 'COMPLETED';
export type ExtraType = 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE' | null;
export type CommentarySource = 'gemini' | 'template';
export type MarketType = 'MATCH_WINNER' | 'NEXT_OVER_RUNS' | 'NEXT_OVER_WICKET';
export type PredictionStatus = 'PENDING' | 'WON' | 'LOST' | 'REFUNDED';
export type ModerationStatus = 'allowed' | 'blocked';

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

export interface MatchInternalState {
  battingOrderA: string[];
  battingOrderB: string[];
  bowlingOrderA: string[];
  bowlingOrderB: string[];
  nextBatterIndex: number;
  currentBowlerIndex: number;
  lastBowlerName: string | null;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  fallOfWickets: FallOfWicket[];
  overSummaries: OverSummary[];
  currentOverBalls: string[];
  currentOverRuns: number;
  currentOverWickets: number;
  firstInnings?: InningsSnapshot;
  extras: {
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
  };
  partnershipRuns: number;
  partnershipBalls: number;
  breakTicksRemaining: number;
  completedTicksRemaining: number;
}

export interface MatchRecord {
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
  runs: number;
  wickets: number;
  legalBalls: number;
  oversLimit: number;
  target: number | null;
  firstInningsSummary: string | null;
  striker: BatterStats;
  nonStriker: BatterStats;
  bowler: BowlerStats;
  state: MatchInternalState;
  lastSeq: number;
  winner: string | null;
  resultSummary: string | null;
  updatedAt: string;
}

export interface MatchSummaryView {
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
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: string | null;
  dismissedBatter: string | null;
  isLegal: boolean;
  eventTag: string;
  scoreAfter: number;
  wicketsAfter: number;
  commentary: string;
  commentarySource: CommentarySource;
  createdAt: string;
}

export interface UserRecord {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  points: number;
  correctPredictions: number;
  totalPredictions: number;
  isDemo: boolean;
  createdAt: string;
}

export interface PublicUser {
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

export interface PredictionRecord {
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

export interface ChatMessageRecord {
  id: string;
  matchId: string;
  userId: string;
  username: string;
  message: string;
  moderationStatus: ModerationStatus;
  moderationReason: string | null;
  moderationSource: 'gemini' | 'rules';
  createdAt: string;
}

export interface AppDataStore {
  readonly mode: 'postgres' | 'memory';
  init(): Promise<void>;
  close(): Promise<void>;

  // Users
  createUser(input: {
    id: string;
    username: string;
    email: string;
    passwordHash: string;
    startingPoints: number;
    isDemo?: boolean;
  }): Promise<UserRecord>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserByUsername(username: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  updateUserPointsAndStats(
    userId: string,
    deltaPoints: number,
    deltaCorrect: number,
    deltaTotal: number
  ): Promise<UserRecord | null>;
  getLeaderboard(limit: number): Promise<LeaderboardEntry[]>;

  // Matches
  getMatch(matchId: string): Promise<MatchRecord | null>;
  listMatches(): Promise<MatchRecord[]>;
  saveMatch(match: MatchRecord): Promise<void>;

  // Balls
  appendBall(ball: BallEvent): Promise<void>;
  getBallsSince(matchId: string, sinceSeq: number, limit?: number): Promise<BallEvent[]>;
  getRecentBalls(matchId: string, limit?: number): Promise<BallEvent[]>;
  clearMatchBalls(matchId: string): Promise<void>;

  // Predictions
  createPrediction(prediction: PredictionRecord): Promise<PredictionRecord>;
  getPredictionsByUser(userId: string, matchId?: string): Promise<PredictionRecord[]>;
  getPendingPredictions(matchId: string): Promise<PredictionRecord[]>;
  resolvePrediction(
    id: string,
    status: PredictionStatus,
    payoutPoints: number,
    resolvedNote: string
  ): Promise<PredictionRecord | null>;

  // Chat
  addChatMessage(msg: ChatMessageRecord): Promise<ChatMessageRecord>;
  getRecentChatMessages(matchId: string, limit?: number): Promise<ChatMessageRecord[]>;
}

import { BatterStats, BowlerStats, MatchRecord, MatchSummaryView } from '../types';

export const DEFAULT_MATCH_ID = 'match-mum-blr-t20';

export function formatOvers(legalBalls: number): string {
  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInOver = legalBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function createInitialMatchRecord(matchId = DEFAULT_MATCH_ID): MatchRecord {
  const teamA = 'Mumbai Titans';
  const teamB = 'Bengaluru Strikers';
  const teamAShort = 'MUM';
  const teamBShort = 'BLR';

  const battingOrderA = [
    'R. Sharma',
    'I. Kishan',
    'S. Yadav',
    'T. Varma',
    'H. Pandya',
    'T. David',
    'N. Dhir',
    'G. Coetzee',
    'P. Chawla',
    'J. Bumrah',
    'A. Madhwal',
  ];

  const battingOrderB = [
    'V. Kohli',
    'F. du Plessis',
    'R. Patidar',
    'G. Maxwell',
    'C. Green',
    'D. Karthik',
    'M. Lomror',
    'K. Sharma',
    'M. Siraj',
    'L. Ferguson',
    'Y. Dayal',
  ];

  const bowlingOrderB = ['M. Siraj', 'Y. Dayal', 'L. Ferguson', 'G. Maxwell', 'K. Sharma'];
  const bowlingOrderA = ['J. Bumrah', 'G. Coetzee', 'H. Pandya', 'A. Madhwal', 'P. Chawla'];

  const striker: BatterStats = {
    name: battingOrderA[0],
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    isOut: false,
  };

  const nonStriker: BatterStats = {
    name: battingOrderA[1],
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    isOut: false,
  };

  const bowler: BowlerStats = {
    name: bowlingOrderB[0],
    legalBalls: 0,
    runsConceded: 0,
    wickets: 0,
    maidens: 0,
    currentOverRuns: 0,
  };

  return {
    id: matchId,
    title: 'Mumbai Titans vs Bengaluru Strikers',
    format: 'T20',
    venue: 'Wankhede Stadium, Mumbai',
    status: 'LIVE',
    teamA,
    teamB,
    teamAShort,
    teamBShort,
    inningsNumber: 1,
    battingTeam: teamA,
    bowlingTeam: teamB,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    oversLimit: 20,
    target: null,
    firstInningsSummary: null,
    striker,
    nonStriker,
    bowler,
    state: {
      battingOrderA,
      battingOrderB,
      bowlingOrderA,
      bowlingOrderB,
      nextBatterIndex: 2,
      currentBowlerIndex: 0,
      lastBowlerName: null,
      batters: [striker, nonStriker],
      bowlers: [bowler],
      fallOfWickets: [],
      overSummaries: [],
      currentOverBalls: [],
      currentOverRuns: 0,
      currentOverWickets: 0,
      extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
      partnershipRuns: 0,
      partnershipBalls: 0,
      breakTicksRemaining: 0,
      completedTicksRemaining: 0,
    },
    lastSeq: 0,
    winner: null,
    resultSummary: null,
    updatedAt: new Date().toISOString(),
  };
}

export function toMatchSummaryView(
  match: MatchRecord,
  simulatorRunning: boolean
): MatchSummaryView {
  const totalBallsLimit = match.oversLimit * 6;
  const ballsRemaining = Math.max(0, totalBallsLimit - match.legalBalls);
  const runRate = calculateRunRate(match.runs, match.legalBalls);
  const battingShort = match.battingTeam === match.teamA ? match.teamAShort : match.teamBShort;
  const bowlingShort = match.bowlingTeam === match.teamA ? match.teamAShort : match.teamBShort;

  let runsNeeded: number | null = null;
  let requiredRunRate: number | null = null;
  if (match.target !== null && match.inningsNumber === 2) {
    runsNeeded = Math.max(0, match.target - match.runs);
    if (ballsRemaining > 0 && runsNeeded > 0) {
      requiredRunRate = Number(((runsNeeded * 6) / ballsRemaining).toFixed(2));
    } else if (runsNeeded === 0) {
      requiredRunRate = 0;
    }
  }

  const extras = match.state.extras;
  const totalExtras = extras.wides + extras.noBalls + extras.byes + extras.legByes;

  return {
    id: match.id,
    title: match.title,
    format: match.format,
    venue: match.venue,
    status: match.status,
    teamA: match.teamA,
    teamB: match.teamB,
    teamAShort: match.teamAShort,
    teamBShort: match.teamBShort,
    inningsNumber: match.inningsNumber,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    battingShort,
    bowlingShort,
    runs: match.runs,
    wickets: match.wickets,
    legalBalls: match.legalBalls,
    oversDisplay: formatOvers(match.legalBalls),
    oversLimit: match.oversLimit,
    runRate,
    requiredRunRate,
    runsNeeded,
    ballsRemaining,
    target: match.target,
    firstInningsSummary: match.firstInningsSummary,
    striker: match.striker,
    nonStriker: match.nonStriker,
    bowler: match.bowler,
    currentOverBalls: match.state.currentOverBalls,
    recentOvers: match.state.overSummaries.slice(-8),
    fallOfWickets: match.state.fallOfWickets,
    batters: match.state.batters,
    bowlers: match.state.bowlers,
    extras: {
      ...extras,
      total: totalExtras,
    },
    partnership: {
      runs: match.state.partnershipRuns,
      balls: match.state.partnershipBalls,
    },
    firstInnings: match.state.firstInnings,
    lastSeq: match.lastSeq,
    winner: match.winner,
    resultSummary: match.resultSummary,
    simulatorRunning,
    updatedAt: match.updatedAt,
  };
}

export const DEMO_LEADERBOARD_USERS = [
  { id: 'demo-user-1', username: 'CoverDrivePro', email: 'coverdrive@demo.krikbuzz.local', points: 1640, correct: 8, total: 10 },
  { id: 'demo-user-2', username: 'YorkerKing', email: 'yorker@demo.krikbuzz.local', points: 1480, correct: 7, total: 10 },
  { id: 'demo-user-3', username: 'SpinWizard', email: 'spin@demo.krikbuzz.local', points: 1320, correct: 6, total: 9 },
  { id: 'demo-user-4', username: 'DeathOversFan', email: 'deathovers@demo.krikbuzz.local', points: 1190, correct: 5, total: 9 },
  { id: 'demo-user-5', username: 'PavilionAnalyst', email: 'pavilion@demo.krikbuzz.local', points: 1080, correct: 4, total: 8 },
];

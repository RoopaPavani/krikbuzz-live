import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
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

function shouldUseSsl(connectionString: string): boolean {
  const lower = connectionString.toLowerCase();
  return (
    lower.includes('neon.tech') ||
    lower.includes('sslmode=require') ||
    lower.includes('supabase.co') ||
    lower.includes('render.com') ||
    process.env.PGSSLMODE === 'require'
  );
}

function mapUserRow(row: any): UserRecord {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    passwordHash: row.password_hash,
    points: Number(row.points),
    correctPredictions: Number(row.correct_predictions),
    totalPredictions: Number(row.total_predictions),
    isDemo: Boolean(row.is_demo),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

function mapMatchRow(row: any): MatchRecord {
  return {
    id: row.id,
    title: row.title,
    format: row.format,
    venue: row.venue,
    status: row.status,
    teamA: row.team_a,
    teamB: row.team_b,
    teamAShort: row.team_a_short,
    teamBShort: row.team_b_short,
    inningsNumber: Number(row.innings_number),
    battingTeam: row.batting_team,
    bowlingTeam: row.bowling_team,
    runs: Number(row.runs),
    wickets: Number(row.wickets),
    legalBalls: Number(row.legal_balls),
    oversLimit: Number(row.overs_limit),
    target: row.target !== null && row.target !== undefined ? Number(row.target) : null,
    firstInningsSummary: row.first_innings_summary || null,
    striker: row.striker_json,
    nonStriker: row.non_striker_json,
    bowler: row.bowler_json,
    state: row.state_json,
    lastSeq: Number(row.last_seq),
    winner: row.winner || null,
    resultSummary: row.result_summary || null,
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

function mapBallRow(row: any): BallEvent {
  return {
    id: row.id,
    matchId: row.match_id,
    seq: Number(row.seq),
    inningsNumber: Number(row.innings_number),
    overNumber: Number(row.over_number),
    ballInOver: Number(row.ball_in_over),
    oversDisplay: row.overs_display,
    batter: row.batter,
    bowler: row.bowler,
    runsBatter: Number(row.runs_batter),
    runsExtras: Number(row.runs_extras),
    totalRuns: Number(row.total_runs),
    extraType: row.extra_type || null,
    isWicket: Boolean(row.is_wicket),
    wicketType: row.wicket_type || null,
    dismissedBatter: row.dismissed_batter || null,
    isLegal: Boolean(row.is_legal),
    eventTag: row.event_tag,
    scoreAfter: Number(row.score_after),
    wicketsAfter: Number(row.wickets_after),
    commentary: row.commentary,
    commentarySource: row.commentary_source || 'template',
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

function mapPredictionRow(row: any): PredictionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    matchId: row.match_id,
    marketType: row.market_type,
    targetOver: row.target_over !== null && row.target_over !== undefined ? Number(row.target_over) : null,
    inningsNumber: Number(row.innings_number),
    selection: row.selection,
    stakePoints: Number(row.stake_points),
    potentialReward: Number(row.potential_reward),
    status: row.status,
    payoutPoints: Number(row.payout_points),
    resolvedNote: row.resolved_note || null,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    resolvedAt: row.resolved_at
      ? row.resolved_at instanceof Date
        ? row.resolved_at.toISOString()
        : String(row.resolved_at)
      : null,
  };
}

function mapChatRow(row: any): ChatMessageRecord {
  return {
    id: row.id,
    matchId: row.match_id,
    userId: row.user_id,
    username: row.username,
    message: row.message,
    moderationStatus: row.moderation_status,
    moderationReason: row.moderation_reason || null,
    moderationSource: row.moderation_source || 'rules',
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

export class PostgresStore implements AppDataStore {
  readonly mode = 'postgres' as const;
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : undefined,
      max: 10,
      idleTimeoutMillis: 30000,
    });
  }

  async init(): Promise<void> {
    const distSchemaPath = path.resolve(__dirname, 'schema.sql');
    const srcSchemaPath = path.resolve(__dirname, '../../src/db/schema.sql');
    const schemaPath = fs.existsSync(distSchemaPath) ? distSchemaPath : srcSchemaPath;
    const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
    await this.pool.query(schemaSql);

    // Seed demo leaderboard users if absent (non-loginable demo placeholder hash)
    for (const demo of DEMO_LEADERBOARD_USERS) {
      await this.pool.query(
        `INSERT INTO users (id, username, email, password_hash, points, correct_predictions, total_predictions, is_demo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
         ON CONFLICT (id) DO NOTHING`,
        [demo.id, demo.username, demo.email, '$demo$no-login-allowed', demo.points, demo.correct, demo.total]
      );
    }

    // Seed default match if absent
    const existing = await this.getMatch(DEFAULT_MATCH_ID);
    if (!existing) {
      await this.saveMatch(createInitialMatchRecord(DEFAULT_MATCH_ID));
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async createUser(input: {
    id: string;
    username: string;
    email: string;
    passwordHash: string;
    startingPoints: number;
    isDemo?: boolean;
  }): Promise<UserRecord> {
    const { rows } = await this.pool.query(
      `INSERT INTO users (id, username, email, password_hash, points, is_demo)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [input.id, input.username, input.email.toLowerCase(), input.passwordHash, input.startingPoints, Boolean(input.isDemo)]
    );
    return mapUserRow(rows[0]);
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const { rows } = await this.pool.query(`SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`, [email]);
    return rows[0] ? mapUserRow(rows[0]) : null;
  }

  async findUserByUsername(username: string): Promise<UserRecord | null> {
    const { rows } = await this.pool.query(`SELECT * FROM users WHERE LOWER(username) = LOWER($1) LIMIT 1`, [username]);
    return rows[0] ? mapUserRow(rows[0]) : null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const { rows } = await this.pool.query(`SELECT * FROM users WHERE id = $1 LIMIT 1`, [id]);
    return rows[0] ? mapUserRow(rows[0]) : null;
  }

  async updateUserPointsAndStats(
    userId: string,
    deltaPoints: number,
    deltaCorrect: number,
    deltaTotal: number
  ): Promise<UserRecord | null> {
    const { rows } = await this.pool.query(
      `UPDATE users
       SET points = GREATEST(0, points + $2),
           correct_predictions = correct_predictions + $3,
           total_predictions = total_predictions + $4
       WHERE id = $1
       RETURNING *`,
      [userId, deltaPoints, deltaCorrect, deltaTotal]
    );
    return rows[0] ? mapUserRow(rows[0]) : null;
  }

  async getLeaderboard(limit: number): Promise<LeaderboardEntry[]> {
    const { rows } = await this.pool.query(
      `SELECT id, username, points, correct_predictions, total_predictions, is_demo
       FROM users
       ORDER BY points DESC, correct_predictions DESC, created_at ASC
       LIMIT $1`,
      [limit]
    );
    return rows.map((row, index) => {
      const total = Number(row.total_predictions);
      const correct = Number(row.correct_predictions);
      return {
        rank: index + 1,
        userId: row.id,
        username: row.username,
        points: Number(row.points),
        correctPredictions: correct,
        totalPredictions: total,
        accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
        isDemo: Boolean(row.is_demo),
      };
    });
  }

  async getMatch(matchId: string): Promise<MatchRecord | null> {
    const { rows } = await this.pool.query(`SELECT * FROM matches WHERE id = $1 LIMIT 1`, [matchId]);
    return rows[0] ? mapMatchRow(rows[0]) : null;
  }

  async listMatches(): Promise<MatchRecord[]> {
    const { rows } = await this.pool.query(`SELECT * FROM matches ORDER BY updated_at DESC`);
    return rows.map(mapMatchRow);
  }

  async saveMatch(match: MatchRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO matches (
        id, title, format, venue, status, team_a, team_b, team_a_short, team_b_short,
        innings_number, batting_team, bowling_team, runs, wickets, legal_balls, overs_limit,
        target, first_innings_summary, striker_json, non_striker_json, bowler_json, state_json,
        last_seq, winner, result_summary, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9,
        $10, $11, $12, $13, $14, $15, $16,
        $17, $18, $19::jsonb, $20::jsonb, $21::jsonb, $22::jsonb,
        $23, $24, $25, NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        status = EXCLUDED.status,
        innings_number = EXCLUDED.innings_number,
        batting_team = EXCLUDED.batting_team,
        bowling_team = EXCLUDED.bowling_team,
        runs = EXCLUDED.runs,
        wickets = EXCLUDED.wickets,
        legal_balls = EXCLUDED.legal_balls,
        target = EXCLUDED.target,
        first_innings_summary = EXCLUDED.first_innings_summary,
        striker_json = EXCLUDED.striker_json,
        non_striker_json = EXCLUDED.non_striker_json,
        bowler_json = EXCLUDED.bowler_json,
        state_json = EXCLUDED.state_json,
        last_seq = EXCLUDED.last_seq,
        winner = EXCLUDED.winner,
        result_summary = EXCLUDED.result_summary,
        updated_at = NOW()`,
      [
        match.id,
        match.title,
        match.format,
        match.venue,
        match.status,
        match.teamA,
        match.teamB,
        match.teamAShort,
        match.teamBShort,
        match.inningsNumber,
        match.battingTeam,
        match.bowlingTeam,
        match.runs,
        match.wickets,
        match.legalBalls,
        match.oversLimit,
        match.target,
        match.firstInningsSummary,
        JSON.stringify(match.striker),
        JSON.stringify(match.nonStriker),
        JSON.stringify(match.bowler),
        JSON.stringify(match.state),
        match.lastSeq,
        match.winner,
        match.resultSummary,
      ]
    );
  }

  async appendBall(ball: BallEvent): Promise<void> {
    await this.pool.query(
      `INSERT INTO ball_events (
        id, match_id, seq, innings_number, over_number, ball_in_over, overs_display,
        batter, bowler, runs_batter, runs_extras, total_runs, extra_type,
        is_wicket, wicket_type, dismissed_batter, is_legal, event_tag,
        score_after, wickets_after, commentary, commentary_source, created_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11, $12, $13,
        $14, $15, $16, $17, $18,
        $19, $20, $21, $22, $23
      ) ON CONFLICT (match_id, seq) DO NOTHING`,
      [
        ball.id,
        ball.matchId,
        ball.seq,
        ball.inningsNumber,
        ball.overNumber,
        ball.ballInOver,
        ball.oversDisplay,
        ball.batter,
        ball.bowler,
        ball.runsBatter,
        ball.runsExtras,
        ball.totalRuns,
        ball.extraType,
        ball.isWicket,
        ball.wicketType,
        ball.dismissedBatter,
        ball.isLegal,
        ball.eventTag,
        ball.scoreAfter,
        ball.wicketsAfter,
        ball.commentary,
        ball.commentarySource,
        ball.createdAt,
      ]
    );
  }

  async getBallsSince(matchId: string, sinceSeq: number, limit = 150): Promise<BallEvent[]> {
    const { rows } = await this.pool.query(
      `SELECT * FROM ball_events
       WHERE match_id = $1 AND seq > $2
       ORDER BY seq ASC
       LIMIT $3`,
      [matchId, sinceSeq, limit]
    );
    return rows.map(mapBallRow);
  }

  async getRecentBalls(matchId: string, limit = 40): Promise<BallEvent[]> {
    const { rows } = await this.pool.query(
      `SELECT * FROM ball_events
       WHERE match_id = $1
       ORDER BY seq DESC
       LIMIT $2`,
      [matchId, limit]
    );
    return rows.reverse().map(mapBallRow);
  }

  async clearMatchBalls(matchId: string): Promise<void> {
    await this.pool.query(`DELETE FROM ball_events WHERE match_id = $1`, [matchId]);
  }

  async createPrediction(prediction: PredictionRecord): Promise<PredictionRecord> {
    const { rows } = await this.pool.query(
      `INSERT INTO predictions (
        id, user_id, match_id, market_type, target_over, innings_number,
        selection, stake_points, potential_reward, status, payout_points, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *`,
      [
        prediction.id,
        prediction.userId,
        prediction.matchId,
        prediction.marketType,
        prediction.targetOver,
        prediction.inningsNumber,
        prediction.selection,
        prediction.stakePoints,
        prediction.potentialReward,
        prediction.status,
        prediction.payoutPoints,
        prediction.createdAt,
      ]
    );
    return mapPredictionRow(rows[0]);
  }

  async getPredictionsByUser(userId: string, matchId?: string): Promise<PredictionRecord[]> {
    const { rows } = matchId
      ? await this.pool.query(
          `SELECT * FROM predictions WHERE user_id = $1 AND match_id = $2 ORDER BY created_at DESC LIMIT 50`,
          [userId, matchId]
        )
      : await this.pool.query(
          `SELECT * FROM predictions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
          [userId]
        );
    return rows.map(mapPredictionRow);
  }

  async getPendingPredictions(matchId: string): Promise<PredictionRecord[]> {
    const { rows } = await this.pool.query(
      `SELECT * FROM predictions WHERE match_id = $1 AND status = 'PENDING' ORDER BY created_at ASC`,
      [matchId]
    );
    return rows.map(mapPredictionRow);
  }

  async resolvePrediction(
    id: string,
    status: PredictionStatus,
    payoutPoints: number,
    resolvedNote: string
  ): Promise<PredictionRecord | null> {
    const { rows } = await this.pool.query(
      `UPDATE predictions
       SET status = $2, payout_points = $3, resolved_note = $4, resolved_at = NOW()
       WHERE id = $1 AND status = 'PENDING'
       RETURNING *`,
      [id, status, payoutPoints, resolvedNote]
    );
    return rows[0] ? mapPredictionRow(rows[0]) : null;
  }

  async addChatMessage(msg: ChatMessageRecord): Promise<ChatMessageRecord> {
    const { rows } = await this.pool.query(
      `INSERT INTO chat_messages (
        id, match_id, user_id, username, message, moderation_status, moderation_reason, moderation_source, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *`,
      [
        msg.id,
        msg.matchId,
        msg.userId,
        msg.username,
        msg.message,
        msg.moderationStatus,
        msg.moderationReason,
        msg.moderationSource,
        msg.createdAt,
      ]
    );
    return mapChatRow(rows[0]);
  }

  async getRecentChatMessages(matchId: string, limit = 50): Promise<ChatMessageRecord[]> {
    const { rows } = await this.pool.query(
      `SELECT * FROM chat_messages
       WHERE match_id = $1 AND moderation_status = 'allowed'
       ORDER BY created_at DESC
       LIMIT $2`,
      [matchId, limit]
    );
    return rows.reverse().map(mapChatRow);
  }
}

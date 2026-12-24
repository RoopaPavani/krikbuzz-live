-- Krikbuzz Live PostgreSQL Schema (Neon compatible)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 1000,
  correct_predictions INTEGER NOT NULL DEFAULT 0,
  total_predictions INTEGER NOT NULL DEFAULT 0,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  format TEXT NOT NULL DEFAULT 'T20',
  venue TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'LIVE', -- LIVE | INNINGS_BREAK | COMPLETED
  team_a TEXT NOT NULL,
  team_b TEXT NOT NULL,
  team_a_short TEXT NOT NULL,
  team_b_short TEXT NOT NULL,
  innings_number INTEGER NOT NULL DEFAULT 1,
  batting_team TEXT NOT NULL,
  bowling_team TEXT NOT NULL,
  runs INTEGER NOT NULL DEFAULT 0,
  wickets INTEGER NOT NULL DEFAULT 0,
  legal_balls INTEGER NOT NULL DEFAULT 0,
  overs_limit INTEGER NOT NULL DEFAULT 20,
  target INTEGER,
  first_innings_summary TEXT,
  striker_json JSONB NOT NULL,
  non_striker_json JSONB NOT NULL,
  bowler_json JSONB NOT NULL,
  state_json JSONB NOT NULL,
  last_seq INTEGER NOT NULL DEFAULT 0,
  winner TEXT,
  result_summary TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ball_events (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  innings_number INTEGER NOT NULL,
  over_number INTEGER NOT NULL,
  ball_in_over INTEGER NOT NULL,
  overs_display TEXT NOT NULL,
  batter TEXT NOT NULL,
  bowler TEXT NOT NULL,
  runs_batter INTEGER NOT NULL DEFAULT 0,
  runs_extras INTEGER NOT NULL DEFAULT 0,
  total_runs INTEGER NOT NULL DEFAULT 0,
  extra_type TEXT, -- WIDE | NO_BALL | BYE | LEG_BYE | NULL
  is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
  wicket_type TEXT,
  dismissed_batter TEXT,
  is_legal BOOLEAN NOT NULL DEFAULT TRUE,
  event_tag TEXT NOT NULL, -- 0 | 1 | 2 | 3 | 4 | 6 | W | WD | NB | B | LB
  score_after INTEGER NOT NULL,
  wickets_after INTEGER NOT NULL,
  commentary TEXT NOT NULL,
  commentary_source TEXT NOT NULL DEFAULT 'template', -- gemini | template
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_ball_events_match_seq
  ON ball_events (match_id, seq ASC);

CREATE TABLE IF NOT EXISTS predictions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  market_type TEXT NOT NULL, -- MATCH_WINNER | NEXT_OVER_RUNS | NEXT_OVER_WICKET
  target_over INTEGER,
  innings_number INTEGER NOT NULL DEFAULT 1,
  selection TEXT NOT NULL,
  stake_points INTEGER NOT NULL,
  potential_reward INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING', -- PENDING | WON | LOST | REFUNDED
  payout_points INTEGER NOT NULL DEFAULT 0,
  resolved_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_predictions_user_match
  ON predictions (user_id, match_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_predictions_pending
  ON predictions (match_id, status);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  message TEXT NOT NULL,
  moderation_status TEXT NOT NULL DEFAULT 'allowed', -- allowed | blocked
  moderation_reason TEXT,
  moderation_source TEXT NOT NULL DEFAULT 'rules', -- gemini | rules
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_match_time
  ON chat_messages (match_id, created_at DESC);

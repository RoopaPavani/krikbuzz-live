# Krikbuzz Live – System Architecture

## 1. Project Overview

Krikbuzz Live is a mobile-first, real-time cricket match centre with AI-assisted match features. It provides live scores, ball-by-ball commentary, free-points predictions, a live leaderboard, rate-limited fan chat, and an **Ask the Match AI** assistant grounded strictly in the current match state.

> **Important Note on Match Data:** The live match (`match-mum-blr-t20`: Mumbai Titans vs Bengaluru Strikers) is an **automated simulated demo match** that generates a new delivery every 3 seconds (`SIMULATOR_INTERVAL_MS`, default `3000`). It is **not** connected to a real-world live cricket data feed.

> **Current Production Modes:**
> - **Database:** Neon PostgreSQL (`DATABASE_URL` configured; `storageMode: "postgres"`).
> - **AI Service:** **Grounded fallback mode** (`aiMode: "fallback"`). Google Gemini API mode is implemented on the backend but is **not currently active in production**.

---

## 2. Technology Stack

### Frontend (`frontend/`)
- React 18 + TypeScript + Vite 6
- Responsive modern CSS (`frontend/src/index.css`) and `lucide-react` icons
- Native browser WebSocket client (`frontend/src/hooks/useMatchSocket.ts`)

### Backend (`backend/`)
- Node.js + Express 4 + TypeScript
- WebSocket server (`ws`) mounted at `/ws`
- JWT authentication (`jsonwebtoken`) and `bcryptjs` password hashing
- Input validation with `zod`

### Database
- PostgreSQL (Neon) via `pg` Pool (`backend/src/db/postgresStore.ts`) with SSL auto-detection
- Temporary in-memory fallback (`backend/src/db/memoryStore.ts`) when `DATABASE_URL` is unset or `USE_MEMORY_DB=true`

### AI Service (`backend/src/services/aiService.ts`)
- **Gemini API mode** (optional, requires server-side `GEMINI_API_KEY`): calls Google's Gemini REST endpoint using `GEMINI_MODEL` (default `gemini-2.0-flash`)
- **Grounded fallback mode** (active whenever `GEMINI_API_KEY` is unset, or if a Gemini request fails/times out): template commentary, deterministic chat safety rules, and a local match-data Q&A engine

---

## 3. High-Level System Architecture

```mermaid
flowchart LR
    subgraph Client["React Frontend (Vercel / Vite)"]
        UI["Match Centre UI\n(Scoreboard, Commentary, Scorecard,\nPredictions, Chat, Leaderboard, Ask AI)"]
        API_CLIENT["REST Client\n(frontend/src/api.ts)"]
        WS_CLIENT["WebSocket Hook\n(useMatchSocket.ts)"]
        UI --> API_CLIENT
        UI --> WS_CLIENT
    end

    subgraph Backend["Node.js + Express Backend (Render)"]
        EXPRESS["Express API\n(backend/src/server.ts)"]
        MW["Middleware\n(JWT Auth, Rate Limit, Error Handler)"]
        ROUTES["Routes\n(auth, matches, predictions, chat)"]
        SIM["Match Simulator\n(matchSimulator.ts • 3s tick)"]
        WSHUB["WebSocket Hub\n(wsHub.ts • /ws & sinceSeq replay)"]
        AI["AI Service\n(aiService.ts)"]
        STORE["Data Store Factory\n(db/index.ts)"]

        EXPRESS --> MW --> ROUTES
        ROUTES --> STORE
        ROUTES --> AI
        ROUTES --> SIM
        ROUTES --> WSHUB
        SIM --> AI
        SIM --> STORE
        SIM --> WSHUB
        WSHUB --> STORE
    end

    subgraph External["Storage & Optional External AI"]
        PG[("PostgreSQL / Neon\n(postgresStore.ts)")]
        MEM[("In-Memory Store\n(memoryStore.ts fallback)")]
        GEMINI["Google Gemini API\n(optional • inactive in current prod)"]
        FALLBACK["Grounded Fallback Engine\n(active in current prod)"]
    end

    API_CLIENT -- "HTTPS JSON REST\n(VITE_API_BASE_URL)" --> EXPRESS
    WS_CLIENT <-- "WSS / WS Live + Replay\n(VITE_WS_URL)" --> WSHUB
    STORE -- "DATABASE_URL set" --> PG
    STORE -. "No DATABASE_URL\nor USE_MEMORY_DB=true" .-> MEM
    AI -. "GEMINI_API_KEY set" .-> GEMINI
    AI -- "Default / fallback" --> FALLBACK
```

### Request & Event Flow
1. The React frontend loads match data via REST (`VITE_API_BASE_URL`) and connects to `/ws` (`VITE_WS_URL`) with its latest `seq` (`sinceSeq`).
2. The Express backend validates input (`zod`), enforces JWT auth and sliding-window rate limits, and delegates persistence to the active `AppDataStore`.
3. The match simulator generates a new demo delivery every 3 seconds, assigns an incrementing `seq` number, requests commentary from `aiService.ts`, persists the match snapshot and ball event, resolves completed over/match predictions, and broadcasts updates through `wsHub.ts`.
4. The WebSocket hub sends an initial `snapshot` (including any missed `ball_events` with `seq > sinceSeq`), then streams `ball`, `match_update`, `chat_message`, `leaderboard_update`, and `predictions_resolved` events in real time.

---

## 4. Frontend Architecture

Built with React, TypeScript, and Vite (`frontend/src/`):

- **State & Networking**
  - `api.ts` — Typed REST client (`VITE_API_BASE_URL`), JWT header injection, `ApiError` handling, and `getWebSocketUrl()` (`VITE_WS_URL` is configured independently and must include `/ws`).
  - `context/AuthContext.tsx` — Persists JWT in `localStorage` (`krikbuzz_live_jwt`), hydrates current user via `GET /api/auth/me`, exposes login/signup/logout.
  - `hooks/useMatchSocket.ts` — Connects to WebSocket, tracks `lastSeq` in a ref, deduplicates deliveries by `seq`, reconnects with exponential backoff (up to 8s), and displays a replay toast when missed balls are recovered.
- **UI Components (`components/`)**
  - `Header.tsx` — Brand wordmark, **WS Live** reconnect/replay button, database mode badge (`Neon PG` / `Demo Store`), AI mode badge (`Gemini AI` / `Match AI`), free-points balance, and auth triggers.
  - `Scoreboard.tsx` — Live score, overs, CRR/RRR, target, partnership, extras, striker/non-striker/bowler cards, `THIS OVER` bubbles, recent overs bar chart, and simulator controls (`Pause`, `Resume`, `Next Ball`, `Restart`).
  - `CommentaryFeed.tsx` — Ball-by-ball feed with filters (`All`, `4s & 6s`, `Wickets`, `Gemini AI`).
  - `ScorecardPanel.tsx` — Full batting and bowling tables, extras breakdown, and fall of wickets.
  - `PredictionsPanel.tsx` — Free-virtual-points markets (`MATCH_WINNER`, `NEXT_OVER_RUNS`, `NEXT_OVER_WICKET`) and pick history (explicitly no real money).
  - `LeaderboardPanel.tsx` — Real-time ranked predictors with accuracy and free-points totals.
  - `FanChatPanel.tsx` — Live chat with cooldown countdown and moderation error display.
  - `AskMatchAI.tsx` — Quick prompts and grounded Q&A history showing the ball sequence and score at which each answer was grounded.
  - `AuthModal.tsx` — Combined login and signup modal with inline validation.

---

## 5. Backend Architecture

Built with Express.js and TypeScript (`backend/src/`):

- **Entry & Config:** `server.ts` (Express app, CORS allowlist via `FRONTEND_URL`, HTTP server, WebSocket hub, simulator lifecycle, graceful shutdown), `config.ts`, `types.ts`.
- **Routes (`routes/`):** `auth.ts`, `matches.ts`, `predictions.ts`, `chat.ts`.
- **Middleware (`middleware/`):** `auth.ts` (`requireAuth` JWT guard), `rateLimit.ts` (sliding-window limiter with optional per-message minimum interval and `Retry-After` header), `errorHandler.ts` (`ZodError`, `HttpError`, and generic `500` handling).
- **Services (`services/`):** `authService.ts` (`bcryptjs` + `jsonwebtoken`), `aiService.ts` (commentary, moderation, Ask the Match AI), `matchSimulator.ts` (3s T20 engine + prediction settlement), `wsHub.ts` (`ws` server, heartbeat ping/pong, replay sync).
- **Database Layer (`db/`):** `index.ts` (store factory), `postgresStore.ts` (`pg` Pool + SSL), `memoryStore.ts` (dev fallback), `schema.sql`, `seedData.ts`, `initCli.ts`.

---

## 6. Database Data Model (PostgreSQL / Neon)

Verified directly against [backend/src/db/schema.sql](backend/src/db/schema.sql). All foreign keys reference parent `id` columns with `ON DELETE CASCADE`.

```mermaid
erDiagram
    users ||--o{ predictions : "places"
    users ||--o{ chat_messages : "sends"
    matches ||--o{ ball_events : "records"
    matches ||--o{ predictions : "tracks"
    matches ||--o{ chat_messages : "hosts"

    users {
        TEXT id PK
        TEXT username UK
        TEXT email UK
        TEXT password_hash
        INTEGER points "DEFAULT 1000"
        INTEGER correct_predictions "DEFAULT 0"
        INTEGER total_predictions "DEFAULT 0"
        BOOLEAN is_demo "DEFAULT FALSE"
        TIMESTAMPTZ created_at
    }

    matches {
        TEXT id PK
        TEXT title
        TEXT format "DEFAULT 'T20'"
        TEXT venue
        TEXT status "DEFAULT 'LIVE' (LIVE|INNINGS_BREAK|COMPLETED)"
        TEXT team_a
        TEXT team_b
        TEXT team_a_short
        TEXT team_b_short
        INTEGER innings_number "DEFAULT 1"
        TEXT batting_team
        TEXT bowling_team
        INTEGER runs "DEFAULT 0"
        INTEGER wickets "DEFAULT 0"
        INTEGER legal_balls "DEFAULT 0"
        INTEGER overs_limit "DEFAULT 20"
        INTEGER target "nullable"
        TEXT first_innings_summary "nullable"
        JSONB striker_json
        JSONB non_striker_json
        JSONB bowler_json
        JSONB state_json
        INTEGER last_seq "DEFAULT 0"
        TEXT winner "nullable"
        TEXT result_summary "nullable"
        TIMESTAMPTZ updated_at
    }

    ball_events {
        TEXT id PK
        TEXT match_id FK
        INTEGER seq "UNIQUE(match_id, seq)"
        INTEGER innings_number
        INTEGER over_number
        INTEGER ball_in_over
        TEXT overs_display
        TEXT batter
        TEXT bowler
        INTEGER runs_batter "DEFAULT 0"
        INTEGER runs_extras "DEFAULT 0"
        INTEGER total_runs "DEFAULT 0"
        TEXT extra_type "WIDE | NO_BALL | BYE | LEG_BYE | NULL"
        BOOLEAN is_wicket "DEFAULT FALSE"
        TEXT wicket_type "nullable"
        TEXT dismissed_batter "nullable"
        BOOLEAN is_legal "DEFAULT TRUE"
        TEXT event_tag "0..6 | W | WD | NB | B | LB"
        INTEGER score_after
        INTEGER wickets_after
        TEXT commentary
        TEXT commentary_source "DEFAULT 'template' (gemini|template)"
        TIMESTAMPTZ created_at
    }

    predictions {
        TEXT id PK
        TEXT user_id FK
        TEXT match_id FK
        TEXT market_type "MATCH_WINNER | NEXT_OVER_RUNS | NEXT_OVER_WICKET"
        INTEGER target_over "nullable"
        INTEGER innings_number "DEFAULT 1"
        TEXT selection
        INTEGER stake_points
        INTEGER potential_reward
        TEXT status "DEFAULT 'PENDING' (PENDING|WON|LOST|REFUNDED)"
        INTEGER payout_points "DEFAULT 0"
        TEXT resolved_note "nullable"
        TIMESTAMPTZ created_at
        TIMESTAMPTZ resolved_at "nullable"
    }

    chat_messages {
        TEXT id PK
        TEXT match_id FK
        TEXT user_id FK
        TEXT username
        TEXT message
        TEXT moderation_status "DEFAULT 'allowed' (allowed|blocked)"
        TEXT moderation_reason "nullable"
        TEXT moderation_source "DEFAULT 'rules' (gemini|rules)"
        TIMESTAMPTZ created_at
    }
```

### Table Notes & Indexes
| Table | Purpose | Key Constraints / Indexes |
|-------|---------|---------------------------|
| `users` | Fan accounts, virtual points balance, prediction accuracy stats, and seeded demo leaderboard rows (`is_demo = TRUE`). | `UNIQUE` on `username` and `email`; default `points = 1000`. |
| `matches` | Single-row live match state including active striker, non-striker, bowler, innings summary, and internal simulator JSONB (`state_json`). | `last_seq` tracks the highest delivery sequence persisted for replay. |
| `ball_events` | Immutable append-only delivery log used for commentary feed and WebSocket missed-ball replay. | `UNIQUE (match_id, seq)`; index `idx_ball_events_match_seq (match_id, seq ASC)`. |
| `predictions` | Free-points predictions linked to a user and match, resolved automatically on over/match completion. | Indexes `idx_predictions_user_match (user_id, match_id, created_at DESC)` and `idx_predictions_pending (match_id, status)`. |
| `chat_messages` | Fan chat messages and moderation audit metadata (`allowed` or `blocked`, `moderation_reason`, `moderation_source`). | Index `idx_chat_messages_match_time (match_id, created_at DESC)`. Only `allowed` rows are returned in chat history. |

---

## 7. Real-Time Updates & Missed-Ball Replay

- The match simulator (`matchSimulator.ts`) bowls one simulated delivery every 3 seconds (`SIMULATOR_ENABLED` defaults to `true`; `SIMULATOR_INTERVAL_MS` defaults to `3000`, minimum `1500ms`).
- Innings break lasts `3` ticks (~9s at 3s intervals) and post-match celebration lasts `6` ticks (~18s) before automatic match restart.
- Prediction settlement rules (`matchSimulator.ts` & `routes/predictions.ts`, stake `10`–`500` free points, no duplicate pending pick per market/innings/over):
  - `NEXT_OVER_RUNS`: settled when `targetOver` finishes (`OVER_8.5` wins at `>= 9` runs; `UNDER_8.5` wins at `<= 8` runs; `2.0×`).
  - `NEXT_OVER_WICKET`: settled when `targetOver` finishes (`YES` wins if `overWickets > 0`, `2.4×`; `NO` wins if `0`, `1.6×`).
  - `MATCH_WINNER`: settled on match completion (`1.9×`); refunded (`REFUNDED`, stake returned) on a `TIE`.
  - Any open over predictions remaining when the match ends early or is manually restarted are refunded (`REFUNDED`).
- Each delivery increments `matches.last_seq` and is written to `ball_events` with a unique `(match_id, seq)`.
- On WebSocket connection (`ws://.../ws?matchId=...&sinceSeq=N`), `wsHub.ts` sends a `snapshot` message (including the latest `40` allowed `chatMessages` and top `15` `leaderboard` entries):
  - If `sinceSeq === 0`, the server sends the latest `40` deliveries.
  - If `0 < sinceSeq < match.lastSeq`, the server replays every missed ball (`seq > sinceSeq`, up to `150`) in ascending order with `isReplay: true` and `replayedCount`.
  - If `sinceSeq >= match.lastSeq`, the server sends `balls: []`, `isReplay: false`, and `replayedCount: 0` (the client resets local ball state if `snapMatch.lastSeq < lastSeqRef.current`, e.g., after a match restart).
- Clients deduplicate balls by `seq`, automatically reconnect with exponential backoff (1s → 2s → 4s → 8s cap), and keep dead sockets pruned with a 25-second ping/pong heartbeat.
- The REST replay endpoint `GET /api/matches/:matchId/balls?sinceSeq=N` accepts an optional `limit` query param (default `150`, clamped to `1`–`200`).

---

## 8. Authentication and Security

- Passwords are hashed using `bcryptjs` (10 salt rounds). Seeded leaderboard demo accounts use a non-loginable `$demo$no-login-allowed` placeholder hash.
- JWT tokens (`jsonwebtoken`, `JWT_EXPIRES_IN` default `7d`) protect `GET /api/auth/me`, `GET /api/predictions/me`, `POST /api/predictions`, and `POST /api/chat/:matchId`. (`POST /api/matches/:matchId/ask` and `POST /api/matches/:matchId/simulator/control` are currently public routes.)
- Note: `config.ts` includes a local development fallback string if `JWT_SECRET` is blank, so a strong random `JWT_SECRET` must always be set in production.
- Sliding-window rate limiters protect:
  - Auth endpoints `POST /api/auth/signup` and `POST /api/auth/login` (`15` requests / `60s`; `GET /api/auth/me` is not rate-limited)
  - Ask the Match AI (`12` requests / `60s`)
  - Fan chat (`CHAT_RATE_LIMIT_MAX` per `CHAT_RATE_LIMIT_WINDOW_MS`, default `5` per `15s`, plus a `2s` minimum gap between consecutive messages; returns HTTP `429` with `retryAfterSeconds` and `Retry-After` header)
- Deterministic safety rules run on every chat message before optional Gemini moderation.
- CORS (`credentials: true`) uses an exact origin allowlist parsed from comma-separated `FRONTEND_URL` values (while allowing `http://localhost:*` and `http://127.0.0.1:*` for local development).
- Real `.env` files, `DATABASE_URL`, `JWT_SECRET`, and `GEMINI_API_KEY` stay strictly on the backend and must never be committed to GitHub.

---

## 9. AI Service Modes: Gemini API vs Grounded Fallback

All three AI features live in `backend/src/services/aiService.ts` and never send API keys to the browser:

| Feature | Gemini API Mode (`GEMINI_API_KEY` set) | Grounded Fallback Mode (Current Production & Default) |
|---------|----------------------------------------|-------------------------------------------------------|
| **Live Commentary** | Calls Gemini (`GEMINI_MODEL`, `1800ms` timeout, temperature `0.75`) on key balls (`isWicket`, `runsBatter >= 4`, extras, or `seq % 3 === 0`), tagged `commentarySource: "gemini"`. Non-key balls and errors/timeouts use `commentarySource: "template"`. | Uses deterministic event-aware commentary templates tagged `commentarySource: "template"`. |
| **Chat Moderation** | Runs deterministic rule checks first, then asks Gemini (`2500ms` timeout, temperature `0.1`) for JSON `{"allowed": boolean, "reason": string}` moderation, tagged `moderationSource: "gemini"`. On Gemini error, timeout, or invalid JSON, falls back to `{ status: "allowed", source: "rules" }` since rule checks already passed. | Deterministic safety rules (`moderationSource: "rules"`) block profanity, scams, external links, repeated-character spam, excessive all-caps, and gambling links. |
| **Ask the Match AI** | Sends live JSON match context (route fetches latest `30` balls; prompt embeds the last `18`, plus score, batters, bowlers, partnership, extras, fall of wickets) to Gemini (`6000ms` timeout, temperature `0.2`), tagged `source: "gemini"`. Falls back to the local match-data engine on error/timeout. | Keyword-routed match-data engine (`source: "match-data-engine"`) computes answers strictly from live DB state and refuses out-of-scope questions (weather, betting odds, trivia, salaries, etc.). |

> **Current production runs in grounded fallback mode** (`aiMode: "fallback"`), so no external Gemini API key is active in production today.

---

## 10. Technical Trade-offs

| Decision | Benefit | Trade-off / Limitation |
|----------|---------|------------------------|
| **WebSockets (`ws`) with `sinceSeq` replay** | Low-latency push updates for balls, chat, and leaderboard with reliable recovery after brief disconnects without pulling in heavy broker infrastructure (like Redis/Kafka). | Single-instance hub: all connected clients must share one Node process, and in-memory reconnect state isn't shared across horizontally scaled instances. |
| **PostgreSQL (Neon) with JSONB match state** | Normalized relational integrity for `users`, `predictions`, `ball_events`, and `chat_messages` alongside compact JSONB storage for active striker/bowler/internal simulator state (avoiding excessive joins on every 3s tick). | Complex analytics across historical innings (e.g., querying individual batter stats across multiple matches) would require normalizing JSONB fields into dedicated tables. |
| **In-memory fallback store (`memoryStore.ts`)** | Zero-setup local development and instant demos when `DATABASE_URL` is absent — prevents `ECONNREFUSED` crashes for beginners. | Ephemeral: all users, balls, chat messages, and predictions are lost on server restart, and it cannot be used for multi-replica production deployments. |
| **Grounded fallback AI engine (`aiService.ts`)** | Zero cost, zero external API latency, predictable answers strictly tied to live match data, and keeps the 3-second simulator running smoothly even without a Gemini key or during API outages. | Less varied and less conversational than an LLM: commentary templates repeat over long matches, and fallback Q&A handles recognized cricket intents rather than arbitrary phrasing. |
| **Simulated demo match vs live cricket API** | Guaranteed 24/7 action during hackathons/demos with zero API quota limits, licensing issues, or match-schedule downtime. | Not real cricket data; players, teams, and outcomes are randomly simulated with realistic T20 probabilities. |

---

## 11. Deployment Topology

- **Frontend (Vercel):** Deployed at `https://krikbuzz-live-five-tawny.vercel.app`. Requires `VITE_API_BASE_URL` (HTTPS Render backend URL) and `VITE_WS_URL` (WSS Render backend URL ending in `/ws`).
- **Backend (Render):** Deployed from `backend/` using `npm install && npm run build` and `npm start`. Requires `FRONTEND_URL` (exact Vercel origin, no trailing slash), `DATABASE_URL` (Neon), and `JWT_SECRET`. `typescript` and `@types/*` are placed in `dependencies` so builds succeed even when `NODE_ENV=production`.
- **Database (Neon PostgreSQL):** Serverless PostgreSQL initialized automatically by `postgresStore.ts` from `dist/db/schema.sql` (with fallback path to `src/db/schema.sql`). `pg` Pool uses `max: 10`, `idleTimeoutMillis: 30000`, and enables SSL (`rejectUnauthorized: false`) when `DATABASE_URL` contains `neon.tech`, `sslmode=require`, `supabase.co`, or `render.com`, or when `PGSSLMODE=require`.

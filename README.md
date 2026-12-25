# Krikbuzz Live — Live Cricket Match Centre with AI

A complete full-stack live cricket match centre featuring real-time WebSocket updates with missed-ball replay, a 3-second automated T20 demo match simulator, PostgreSQL (Neon) persistence, JWT + bcrypt (`bcryptjs`) authentication, free-points predictions, a live leaderboard, rate-limited & moderated fan chat, AI-capable cricket commentary, and **Ask the Match AI** grounded strictly in actual match data.

- **Deployed Frontend (Vercel):** <https://krikbuzz-live-five-tawny.vercel.app>
- **Architecture & Data Model:** See [ARCHITECTURE.md](ARCHITECTURE.md)

> **Demo Match & Current Production Status**
> - **Simulated Demo Match:** The live match (`Mumbai Titans vs Bengaluru Strikers`, `match-mum-blr-t20`) is generated automatically by a T20 simulator (one new delivery every 3 seconds). It is **not** a real-world live cricket data feed.
> - **Current Production Mode:** Production runs on **Neon PostgreSQL** (`storageMode: "postgres"`) and **grounded fallback AI mode** (`aiMode: "fallback"`). Google Gemini API integration is implemented on the backend as an optional mode, but **Gemini is not currently active in production**.
> - **Free Virtual Points Only:** All predictions use free virtual points — there is no real-money betting, gambling, or cash payout.

---

## Project Structure

```text
krikbuzz-live/
├── ARCHITECTURE.md           # System architecture, Mermaid diagrams, data model, trade-offs
├── README.md                 # Project guide, setup instructions, testing & AI usage log
├── .gitignore
├── backend/                  # Node.js + Express + TypeScript + WebSockets
│   ├── .env.example          # Backend environment variables template
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   └── src/
│       ├── config.ts
│       ├── types.ts
│       ├── server.ts
│       ├── db/
│       │   ├── schema.sql    # PostgreSQL / Neon schema
│       │   ├── postgresStore.ts
│       │   ├── memoryStore.ts
│       │   ├── seedData.ts
│       │   ├── initCli.ts
│       │   └── index.ts
│       ├── middleware/
│       │   ├── auth.ts
│       │   ├── rateLimit.ts
│       │   └── errorHandler.ts
│       ├── services/
│       │   ├── authService.ts
│       │   ├── aiService.ts
│       │   ├── matchSimulator.ts
│       │   └── wsHub.ts
│       └── routes/
│           ├── auth.ts
│           ├── matches.ts
│           ├── predictions.ts
│           └── chat.ts
└── frontend/                 # React + TypeScript + Vite
    ├── .env.example          # Frontend environment variables template
    ├── index.html
    ├── package.json
    ├── package-lock.json
    ├── tsconfig.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── main.tsx
        ├── index.css
        ├── api.ts
        ├── types.ts
        ├── vite-env.d.ts
        ├── context/AuthContext.tsx
        ├── hooks/useMatchSocket.ts
        └── components/
            ├── Header.tsx
            ├── Scoreboard.tsx
            ├── CommentaryFeed.tsx
            ├── ScorecardPanel.tsx
            ├── AskMatchAI.tsx
            ├── PredictionsPanel.tsx
            ├── LeaderboardPanel.tsx
            ├── FanChatPanel.tsx
            └── AuthModal.tsx
```

---

## Features Included

1. **Live Cricket Scoreboard** — Runs, wickets, overs, CRR, RRR, target, partnership, extras, active batters & bowler, current over bubbles, recent overs bar chart, and full scorecard.
2. **Ball-by-Ball Live Commentary** — Filters for `All`, `4s & 6s`, `Wickets`, and `Gemini AI` commentary.
3. **Automatic Demo Match Simulator** — Bowls a new simulated T20 delivery every **3 seconds** (with `Pause`, `Resume`, `Next Ball`, and `Restart` controls). Handles innings breaks, target chases, match completion, and auto-restart.
4. **User Signup & Login** — Secured with `bcryptjs` password hashing and `JWT` tokens. Every new account starts with **1,000 free virtual points**.
5. **Free-Points Predictions (No Real Money)** — Predict `MATCH_WINNER`, `NEXT_OVER_RUNS` (Over/Under 8.5), and `NEXT_OVER_WICKET` (Yes/No). Auto-resolved by the backend as overs and matches finish.
6. **Live Leaderboard** — Seeded with 5 demo predictors plus registered users, updated in real time over WebSocket with accuracy percentages and rank badges.
7. **Fan Chat with Rate Limiting & Moderation** — Sliding-window rate limiting (HTTP `429` with `retryAfterSeconds` countdown) plus deterministic safety rules and optional Gemini moderation.
8. **AI-Capable Cricket Commentary** — Uses Google Gemini API when `GEMINI_API_KEY` is set, or crisp template commentary in grounded fallback mode so the 3-second simulator never stalls.
9. **Ask the Match AI** — Answers questions strictly using the live scorecard and ball-by-ball match data (refuses outside trivia, weather, salaries, or betting odds).
10. **WebSocket Reconnection with Missed-Ball Replay** — Tracks `lastSeq`, automatically reconnects with exponential backoff, and replays every missed delivery since disconnect. Click the **WS Live** pill in the header to test reconnection and replay anytime.
11. **Mobile-Friendly Responsive Design** — Dark stadium-broadcast theme tested at desktop (`1280px`) and mobile (`390px`) widths with a 6-tab mobile navigation bar.

---

## Gemini API Mode vs Grounded Fallback Mode

All AI logic lives server-side in `backend/src/services/aiService.ts` — API keys are never sent to the browser.

| Capability | Gemini API Mode (`GEMINI_API_KEY` configured) | Grounded Fallback Mode (Current Production & Default) |
|------------|-----------------------------------------------|-------------------------------------------------------|
| **Live Commentary** | Generates short TV-style lines for key deliveries (`commentarySource: "gemini"`), falling back cleanly on timeout/error. | Generates deterministic event-aware lines (`commentarySource: "template"`). |
| **Chat Moderation** | Runs local safety rules first, then asks Gemini for JSON moderation (`moderationSource: "gemini"`). | Uses deterministic rules (`moderationSource: "rules"`) to block profanity, external links, scams, repeated characters, excessive all-caps, and betting spam. |
| **Ask the Match AI** | Answers from live JSON match context via Gemini (`source: "gemini"`). | Keyword-routed match-data engine (`source: "match-data-engine"`) computes answers strictly from live DB state and refuses out-of-scope questions. |

In the header UI, the AI badge shows **Match AI** in grounded fallback mode and **Gemini AI** when `GEMINI_API_KEY` is configured.

---

## Creating a Demo Account (No Real Credentials Published)

No shared passwords or real user accounts are published in this repository. To test predictions, fan chat, and the leaderboard:

1. Open the live app (<https://krikbuzz-live-five-tawny.vercel.app>) or your local instance (`http://localhost:5173`).
2. Click **Sign up** in the top-right header.
3. Choose any **Username** (3–24 characters: letters, numbers, or underscores), a demo **Email** (valid email format), and a **Password** (minimum 6 characters).
4. Submit to receive a JWT session and **1,000 free virtual points** immediately.
5. You can now place predictions on the **Predict** tab, send messages on the **Chat** tab, and track your rank on the **Ranks** tab.

---

## Quick Start (Step-by-Step for Beginners)

### 1. Prerequisites
- **Node.js** 18+ (verify with `node -v`)
- **npm** (verify with `npm -v`)
- *(Recommended)* A free **Neon PostgreSQL** database: <https://neon.tech>
- *(Optional)* A **Google Gemini API Key**: <https://aistudio.google.com/apikey>

### 2. Install Dependencies

Open two terminals (or run sequentially):

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

### 3. Configure Environment Variables

Copy the example env files:

```bash
# Linux / macOS
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

On Windows PowerShell:
```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

#### Backend (`backend/.env`)

| Variable | Default / Example | Purpose |
|----------|-------------------|---------|
| `PORT` | `4000` | HTTP & WebSocket server port |
| `NODE_ENV` | `development` | Runtime mode (`production` on Render) |
| `FRONTEND_URL` | `http://localhost:5173` | Allowed CORS origin(s), supports comma-separated origins with no trailing slash |
| `DATABASE_URL` | *(blank)* | Neon PostgreSQL connection string (`?sslmode=require`). Blank starts temporary in-memory demo mode |
| `USE_MEMORY_DB` | `false` | Set `true` to force in-memory demo storage even if `DATABASE_URL` is set |
| `JWT_SECRET` | *(change in prod)* | Secret for signing JWT tokens (use a long random string, 32+ chars) |
| `JWT_EXPIRES_IN` | `7d` | JWT expiration window |
| `GEMINI_API_KEY` | *(blank)* | Optional server-side Gemini key. Blank uses grounded fallback AI mode |
| `GEMINI_MODEL` | `gemini-2.0-flash` | Gemini model name used when `GEMINI_API_KEY` is set |
| `SIMULATOR_ENABLED` | `true` | Auto-start the 3-second demo match simulator on server boot |
| `SIMULATOR_INTERVAL_MS` | `3000` | Milliseconds between simulated deliveries (minimum `1500`) |
| `CHAT_RATE_LIMIT_MAX` | `5` | Max chat messages per user inside the window |
| `CHAT_RATE_LIMIT_WINDOW_MS` | `15000` | Rate-limit window length in milliseconds |

#### Frontend (`frontend/.env`)

| Variable | Local Dev | Production (Vercel) |
|----------|-----------|---------------------|
| `VITE_API_BASE_URL` | *(blank — uses Vite proxy)* | Full backend HTTPS origin, e.g. `https://your-backend.onrender.com` |
| `VITE_WS_URL` | *(blank — uses Vite proxy)* | Full backend WSS URL **including `/ws`**, e.g. `wss://your-backend.onrender.com/ws` |

> **Note:** `VITE_WS_URL` is **not** derived automatically from `VITE_API_BASE_URL`. Set both environment variables explicitly when frontend and backend are hosted on separate domains.

### 4. Initialize PostgreSQL Schema (when using Neon)

The backend automatically executes `schema.sql` on startup (`dist/db/schema.sql` with fallback to `src/db/schema.sql`), or you can run it explicitly:

```bash
cd backend
npm run db:init
```

### 5. Run Both Backend and Frontend Locally

**Terminal 1 — Backend (`http://localhost:4000`):**
```bash
cd backend
npm run dev
```

**Terminal 2 — Frontend (`http://localhost:5173`):**
```bash
cd frontend
npm run dev
```
*(In `frontend/package.json`, `npm run dev` runs `vite --host 127.0.0.1 --open`. To lock port 5173 strictly without auto-opening a tab, run `npm run dev -- --port 5173 --strictPort`.)*

Open **<http://localhost:5173>** in your browser!

---

## Key Backend API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/health` | Public | Server health, `storageMode`, `aiMode`, `simulatorRunning`, `wsClients`, `defaultMatchId` |
| `POST` | `/api/auth/signup` | Public | Create user account (`+1,000` free points) and return JWT |
| `POST` | `/api/auth/login` | Public | Log in and receive JWT |
| `GET` | `/api/auth/me` | JWT | Fetch logged-in user profile and points |
| `GET` | `/api/matches` | Public | List matches |
| `GET` | `/api/matches/:matchId` | Public | Match summary + up to 40 recent ball events |
| `GET` | `/api/matches/:matchId/balls?sinceSeq=N` | Public | Replay balls missed since sequence `N` |
| `POST` | `/api/matches/:matchId/ask` | Public | Ask the Match AI (rate-limited, strictly grounded in match data) |
| `POST` | `/api/matches/:matchId/simulator/control` | Public | Control simulator: `pause`, `resume`, `next_ball`, or `restart` |
| `GET` | `/api/predictions/leaderboard` | Public | Top 15 free-points predictors |
| `GET` | `/api/predictions/me` | JWT | Current user's prediction history (optional `?matchId=...`) |
| `POST` | `/api/predictions` | JWT | Place free-points prediction (`10`–`500` pts per pick) |
| `GET` | `/api/chat/:matchId` | Public | Recent approved fan chat messages (up to 50) |
| `POST` | `/api/chat/:matchId` | JWT | Post fan chat message (rate-limited + moderated) |
| `WS` | `/ws?matchId=...&sinceSeq=N` | Public | Real-time match updates + missed-ball replay |

---

## Production Build & Deployment

```bash
# Backend build (compiles TypeScript and copies src/db/schema.sql to dist/db/schema.sql)
cd backend
npm install
npm run build
npm start

# Frontend build
cd ../frontend
npm install
npm run build
npm run preview
```

**Render (Backend):** Set **Root Directory** to `backend`, **Build Command** to `npm install && npm run build`, **Start Command** to `npm start`, and configure `FRONTEND_URL`, `DATABASE_URL`, and `JWT_SECRET`.

**Vercel (Frontend):** Set **Root Directory** to `frontend` and configure both `VITE_API_BASE_URL` and `VITE_WS_URL` (including `/ws`).

---

## Testing Summary

Only verified tests actually executed against this codebase are listed below (all local runtime tests used temporary in-memory storage and grounded fallback AI mode):

| Test Area | Result | Verified Checks |
|-----------|--------|-----------------|
| **Backend production build** | Passed | `NODE_ENV=production npm run build` exited `0` and emitted `backend/dist/server.js` and `backend/dist/db/schema.sql`. |
| **Frontend production build** | Passed | `npm run build` (`tsc -b && vite build`) exited `0` and emitted bundled `dist/` assets (after adding `vite-env.d.ts` and fixing mobile/refetch issues). |
| **Automated API & WebSocket smoke test** | Passed | Health check, initial 3 seeded balls, signup (`1,000` free pts), duplicate email (`409`), wrong password (`401`), JWT `/api/auth/me`, prediction placement (`950` pts), duplicate over pick guard (`400`), leaderboard inclusion, fan chat (`201`), rapid-send rate limit (`429`), link/betting moderation block (`422`), Ask the Match AI grounded response and out-of-scope refusal, WebSocket missed-ball replay (`sinceSeq=3` replayed `[4, 5]`), and over-completion prediction auto-resolution. |
| **Browser end-to-end QA (`1280×800` & `390×844`)** | Passed | Live scoreboard & `WS Live` badge, automatic 3s progression, Scorecard tables, Ask the Match AI card, signup flow, prediction placement & balance deduction, fan chat & badge counter, leaderboard update, mobile 6-tab bar, single-line mobile header fit at `390px` with no horizontal overflow, and verified single `/api/predictions/me` call with no refetch loop. |
| **Local dev server startup checks** | Passed | Both `backend` (`npm run dev` on port `4000`) and `frontend` (`npm run dev -- --port 5173 --strictPort`) started cleanly and returned `200 OK`. |

**Not covered by automated tests here:** End-to-end automated runs against live Neon PostgreSQL and live Google Gemini API keys were not executed in local test scripts because production secrets are kept out of automated verification.

---

## AI Usage Log

### AI Tools Used During Development
- **Antigravity (AI coding assistant):** Assisted with initial full-stack project scaffolding, TypeScript backend/frontend implementation, build/deployment troubleshooting (including moving `@types/*` to `dependencies` for Render's `NODE_ENV=production` build), browser QA verification (identifying and fixing the mobile header overflow and prediction refetch loop), and documentation updates (`README.md` and `ARCHITECTURE.md`).

### AI Features Inside the Application
- **AI-Generated Live Commentary** (`generateBallCommentary` in `backend/src/services/aiService.ts`) — optional Gemini API mode with template fallback.
- **AI Chat Moderation** (`moderateChatMessage` in `backend/src/services/aiService.ts`) — deterministic rules plus optional Gemini JSON moderation.
- **Ask the Match AI** (`askMatchAI` in `backend/src/services/aiService.ts`) — optional Gemini grounded Q&A with a local match-data-engine fallback.

> **Production status:** Current production runs in **grounded fallback mode** (templates, deterministic moderation rules, and the local match-data engine). Gemini API mode is **not** active in production.

---

## Security Notes
- Predictions use **free virtual points only** — there is no real-money betting or gambling.
- Never commit `.env` files or expose `GEMINI_API_KEY`, `DATABASE_URL`, or `JWT_SECRET`.

# Krikbuzz Live — Live Cricket Match Centre with AI

A complete full-stack live cricket match centre featuring real-time WebSocket updates with missed-ball replay, a 3-second automated T20 match simulator, PostgreSQL (Neon) persistence, JWT + bcrypt authentication, free-points predictions, live leaderboard, rate-limited & AI-moderated fan chat, AI-generated cricket commentary, and **Ask the Match AI** grounded strictly in real match data.

## Project Structure

```text
krikbuzz-live/
├── backend/                  # Node.js + Express + TypeScript + WebSockets
│   ├── .env.example          # Environment variables template
│   ├── package.json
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
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── main.tsx
        ├── index.css
        ├── api.ts
        ├── types.ts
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

## Features Included

1. **Live Cricket Scoreboard** — Runs, wickets, overs, CRR, RRR, target, partnership, active batters & bowler, current over bubbles, recent overs bar chart, and full scorecard.
2. **Ball-by-Ball Live Commentary** — Filters for All, 4s & 6s, Wickets, and Gemini AI commentary.
3. **Automatic Demo Match Simulator** — Bowls a new realistic T20 delivery every **3 seconds** (with Pause, Resume, Next Ball, and Restart controls). Automatically handles innings breaks, chases, match results, and restarting.
4. **User Signup & Login** — Secured with `bcrypt` hashing (`bcryptjs`) and `JWT` tokens. Every new account starts with **1,000 free virtual points**.
5. **Free-Points Predictions (No Real Money)** — Predict Match Winner, Over Runs (Over/Under 8.5), and Wicket in the current over. Auto-resolved by the backend as overs and matches finish.
6. **Live Leaderboard** — Updates in real time over WebSocket with accuracy percentages and rank badges.
7. **Fan Chat with Rate Limiting & AI Moderation** — Sliding-window rate limiting (HTTP `429` with retry countdown) plus deterministic safety rules and Gemini AI moderation.
8. **AI-Generated Cricket Commentary** — Uses the Gemini API for vivid ball-by-ball commentary (with fast non-blocking fallback so the 3-second simulator never stalls).
9. **Ask the Match AI** — Answers questions strictly using the actual live scorecard and ball-by-ball data from the database (refuses outside trivia/weather/gambling questions).
10. **WebSocket Reconnection with Missed-Ball Replay** — Tracks `lastSeq`, automatically reconnects with exponential backoff, and replays every missed delivery since disconnect. Click the **WS Live** pill in the header to test reconnecting anytime!
11. **Mobile-Friendly Responsive Design** — Clean sports-broadcast dark theme that adapts smoothly to phones, tablets, and desktops.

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
# Inside backend/
cp .env.example .env

# Inside frontend/
cp .env.example .env
```

On Windows PowerShell:
```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Edit `backend/.env`:
- **`DATABASE_URL`**: Paste your Neon PostgreSQL connection string (e.g. `postgresql://user:pass@ep-xxx.neon.tech/neondb?sslmode=require`).
  - *Tip:* If you leave `DATABASE_URL` blank while trying the app locally for the first time, the server automatically starts in **Temporary In-Memory Demo Mode** (clearly shown in the header as `Demo Store`) so you can explore immediately without crashing! Add your Neon `DATABASE_URL` anytime for full PostgreSQL persistence.
- **`JWT_SECRET`**: Replace with a long random string (32+ characters).
- **`GEMINI_API_KEY`**: Paste your Gemini API key (stays strictly on the backend — never sent to the browser). If left blank, a deterministic match-data-grounded fallback engine powers commentary, moderation, and Ask the Match AI.

The `frontend/.env` can stay empty for local dev because Vite automatically proxies `/api` and `/ws` to `http://localhost:4000`.

### 4. Initialize PostgreSQL Schema (when using Neon)

The backend automatically runs `src/db/schema.sql` on startup, OR you can run it explicitly:

```bash
cd backend
npm run db:init
```

### 5. Run Both Backend and Frontend

**Terminal 1 — Backend (http://localhost:4000):**
```bash
cd backend
npm run dev
```

**Terminal 2 — Frontend (http://localhost:5173):**
```bash
cd frontend
npm run dev
```

Open **<http://localhost:5173>** in your browser!

---

## Key Backend API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Server health, storage mode, AI mode, simulator & WS status |
| `POST` | `/api/auth/signup` | Create user account (+1,000 free points) |
| `POST` | `/api/auth/login` | Log in and receive JWT |
| `GET` | `/api/auth/me` | Fetch logged-in user (auth required) |
| `GET` | `/api/matches` | List matches |
| `GET` | `/api/matches/:id` | Match summary + recent balls |
| `GET` | `/api/matches/:id/balls?sinceSeq=N` | Replay balls missed since sequence `N` |
| `POST` | `/api/matches/:id/ask` | Ask the Match AI (strictly grounded in match data) |
| `POST` | `/api/matches/:id/simulator/control` | `pause`, `resume`, `next_ball`, or `restart` |
| `GET` | `/api/predictions/leaderboard` | Top free-points predictors |
| `GET` | `/api/predictions/me` | Current user's prediction history (auth required) |
| `POST` | `/api/predictions` | Place free-points prediction (auth required) |
| `GET` | `/api/chat/:matchId` | Recent approved fan chat messages |
| `POST` | `/api/chat/:matchId` | Post fan chat message (auth + rate limit + AI moderation) |
| `WS` | `/ws?matchId=...&sinceSeq=N` | Real-time match updates + missed-ball replay |

## Production Build

```bash
# Build backend
cd backend
npm run build
npm start

# Build frontend
cd ../frontend
npm run build
npm run preview
```

## Notes
- Predictions use **free virtual points only** — there is no real-money betting or gambling.
- Never commit `.env` files or expose `GEMINI_API_KEY`, `DATABASE_URL`, or `JWT_SECRET`.

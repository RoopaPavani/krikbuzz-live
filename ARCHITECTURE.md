# Krikbuzz Live – System Architecture

## 1. Project Overview

Krikbuzz Live is a mobile-first, real-time cricket match centre with AI-powered features. It provides live scores, ball-by-ball commentary, predictions, fan chat, leaderboard and an AI match assistant.

The application includes an automated demo match simulator that generates a new delivery every 3 seconds.

## 2. Technology Stack

### Frontend
- React
- TypeScript
- Vite
- Responsive CSS
- WebSocket client

### Backend
- Node.js
- Express.js
- TypeScript
- WebSocket (`ws`)
- JWT authentication
- bcryptjs password hashing

### Database
- PostgreSQL (Neon)
- In-memory demo storage as a fallback when PostgreSQL is not configured.

### AI
- Google Gemini API (when configured)
- Grounded fallback engine when the API key is unavailable.

## 3. High-Level Architecture

The application follows a client-server architecture.

1. The React frontend displays the match centre and user features.
2. The Express backend handles authentication, match data, predictions and chat.
3. The WebSocket hub broadcasts live ball events to connected clients.
4. The match simulator generates demo deliveries every 3 seconds.
5. PostgreSQL stores users, match events, predictions and chat messages when configured.
6. The AI service generates commentary, moderates chat and answers match-related questions using available match data.

## 4. Frontend Architecture

The frontend is built using React, TypeScript and Vite.

Main components:
- Scoreboard – displays live score and match information.
- CommentaryFeed – displays ball-by-ball updates.
- ScorecardPanel – displays batting and bowling information.
- PredictionsPanel – handles free-points predictions.
- LeaderboardPanel – displays player rankings.
- FanChatPanel – supports fan discussions.
- AskMatchAI – provides match-related AI answers.
- AuthModal – handles signup and login.

The WebSocket hook manages live updates and reconnection.

## 5. Backend Architecture

The backend uses Express.js and TypeScript.

Main modules:
- Routes – authentication, matches, predictions and chat APIs.
- Middleware – authentication, rate limiting and error handling.
- Services – authentication, AI, match simulation and WebSocket broadcasting.
- Database layer – PostgreSQL storage and in-memory demo storage.

## 6. Real-Time Match Updates

The match simulator generates a new delivery every 3 seconds.

Each delivery receives an increasing sequence number (`seq`) and is stored by the backend.

The WebSocket hub broadcasts ball events to connected clients.

When a client reconnects, it sends its last received sequence number. The backend replays missed deliveries in sequence order before continuing with live updates.

## 7. Authentication and Security

- Passwords are hashed using bcryptjs.
- JWT tokens are used for authenticated API requests.
- Authentication middleware protects restricted endpoints.
- Chat messages are rate-limited.
- Chat content passes through moderation checks.
- Environment variables are used for secrets and API credentials.
- Real `.env` files and API keys must never be committed to GitHub.

## 8. AI Integration

The AI service supports three main features:

1. AI Commentary – generates short commentary based on match events.
2. Chat Moderation – checks messages before publishing.
3. Ask the Match AI – answers questions using available match information and refuses unsupported questions.

Gemini integration requires a configured API key. A fallback engine is available for local demonstration.

## 9. Data Storage

The PostgreSQL schema defines storage for:
- Users
- Matches
- Ball events
- Predictions
- Chat messages

The in-memory store supports local demo mode when PostgreSQL is not configured. In-memory data is temporary and does not survive a server restart.

## 10. Deployment

The frontend and backend can be deployed separately.

- Frontend: a static hosting platform such as Vercel.
- Backend: a Node.js hosting platform such as Render.
- Database: Neon PostgreSQL.

Production deployment requires environment variables, a working database connection and a publicly accessible backend with WebSocket support.

## 11. Conclusion

Krikbuzz Live combines real-time cricket updates, interactive fan features and AI-powered match assistance in a responsive full-stack application.
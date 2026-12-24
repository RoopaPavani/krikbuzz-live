import cors from 'cors';
import express from 'express';
import http from 'http';
import { config, hasGeminiKey } from './config';
import { createAndInitStore } from './db';
import { DEFAULT_MATCH_ID } from './db/seedData';
import { errorHandler } from './middleware/errorHandler';
import { createAuthRouter } from './routes/auth';
import { createChatRouter } from './routes/chat';
import { createMatchesRouter } from './routes/matches';
import { createPredictionsRouter } from './routes/predictions';
import { MatchSimulator } from './services/matchSimulator';
import { MatchWebSocketHub } from './services/wsHub';

async function bootstrap() {
  const store = await createAndInitStore();
  const app = express();

  const allowedOrigins = config.frontendUrl
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (
          allowedOrigins.includes(origin) ||
          origin.startsWith('http://localhost:') ||
          origin.startsWith('http://127.0.0.1:')
        ) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '100kb' }));

  const simulator = new MatchSimulator(store, config.simulatorIntervalMs, DEFAULT_MATCH_ID);
  let wsHub: MatchWebSocketHub | null = null;

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      app: 'Krikbuzz Live API',
      storageMode: store.mode,
      aiMode: hasGeminiKey() ? 'gemini' : 'fallback',
      geminiModel: hasGeminiKey() ? config.geminiModel : null,
      simulatorRunning: simulator.isRunning(),
      simulatorIntervalMs: config.simulatorIntervalMs,
      wsClients: wsHub ? wsHub.getConnectedCount() : 0,
      defaultMatchId: DEFAULT_MATCH_ID,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', createAuthRouter());
  app.use('/api/matches', createMatchesRouter(simulator));
  app.use('/api/predictions', createPredictionsRouter(() => wsHub));
  app.use('/api/chat', createChatRouter(() => wsHub));

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.use(errorHandler);

  const server = http.createServer(app);
  wsHub = new MatchWebSocketHub(server, store, () => simulator.isRunning());
  simulator.attachHub(wsHub);

  // Seed a couple opening balls on a brand new empty match so the UI immediately looks alive
  const initialMatch = await store.getMatch(DEFAULT_MATCH_ID);
  if (initialMatch && initialMatch.lastSeq === 0) {
    console.log('[Simulator] Seeding opening 3 deliveries for immediate live view...');
    for (let i = 0; i < 3; i++) {
      await simulator.tick();
    }
  }

  server.listen(config.port, () => {
    console.log('====================================================');
    console.log(`  Krikbuzz Live backend running on http://localhost:${config.port}`);
    console.log(`  WebSocket endpoint: ws://localhost:${config.port}/ws`);
    console.log(`  Storage mode: ${store.mode.toUpperCase()}`);
    console.log(`  AI mode: ${hasGeminiKey() ? `GEMINI (${config.geminiModel})` : 'GROUNDED FALLBACK (add GEMINI_API_KEY)'}`);
    console.log(`  Simulator: ${config.simulatorEnabled ? `ON (every ${config.simulatorIntervalMs}ms)` : 'PAUSED'}`);
    console.log('====================================================');

    if (config.simulatorEnabled) {
      simulator.start();
    }
  });

  const shutdown = async () => {
    console.log('\n[Server] Shutting down gracefully...');
    simulator.stop();
    wsHub?.close();
    server.close(async () => {
      await store.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrap().catch((err) => {
  console.error('[Bootstrap Failed]', err);
  process.exit(1);
});

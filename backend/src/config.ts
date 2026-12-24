import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const rawDatabaseUrl = (process.env.DATABASE_URL || '').trim();
const rawGeminiKey = (process.env.GEMINI_API_KEY || '').trim();
const explicitMemory = (process.env.USE_MEMORY_DB || '').toLowerCase() === 'true';

export const config = {
  port: Number(process.env.PORT) || 4000,
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:5173').trim(),
  databaseUrl: rawDatabaseUrl,
  useMemoryDb: explicitMemory || !rawDatabaseUrl,
  jwtSecret:
    (process.env.JWT_SECRET || '').trim() ||
    'krikbuzz-live-local-dev-secret-change-in-production-2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: rawGeminiKey,
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.0-flash').trim(),
  simulatorEnabled: (process.env.SIMULATOR_ENABLED || 'true').toLowerCase() !== 'false',
  simulatorIntervalMs: Math.max(1500, Number(process.env.SIMULATOR_INTERVAL_MS) || 3000),
  chatRateLimitMax: Math.max(1, Number(process.env.CHAT_RATE_LIMIT_MAX) || 5),
  chatRateLimitWindowMs: Math.max(3000, Number(process.env.CHAT_RATE_LIMIT_WINDOW_MS) || 15000),
};

export function hasRealDatabase(): boolean {
  return !config.useMemoryDb && Boolean(config.databaseUrl);
}

export function hasGeminiKey(): boolean {
  return Boolean(config.geminiApiKey);
}

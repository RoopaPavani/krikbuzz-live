import { config, hasRealDatabase } from '../config';
import { AppDataStore } from '../types';
import { MemoryStore } from './memoryStore';
import { PostgresStore } from './postgresStore';

let activeStore: AppDataStore | null = null;

export async function createAndInitStore(): Promise<AppDataStore> {
  if (activeStore) return activeStore;

  if (hasRealDatabase()) {
    const pgStore = new PostgresStore(config.databaseUrl);
    await pgStore.init();
    console.log('[DB] Connected to PostgreSQL (Neon-ready) and ensured schema exists.');
    activeStore = pgStore;
    return pgStore;
  }

  console.warn(
    '[DB] DATABASE_URL is not set (or USE_MEMORY_DB=true). Starting in TEMPORARY IN-MEMORY DEMO MODE. Add your Neon PostgreSQL DATABASE_URL to backend/.env for persistent storage.'
  );
  const memStore = new MemoryStore();
  await memStore.init();
  activeStore = memStore;
  return memStore;
}

export function getStore(): AppDataStore {
  if (!activeStore) {
    throw new Error('Data store has not been initialized yet.');
  }
  return activeStore;
}

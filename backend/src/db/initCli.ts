import { createAndInitStore } from './index';

async function main() {
  const store = await createAndInitStore();
  console.log(`[DB Init] Complete in mode: ${store.mode}`);
  await store.close();
}

main().catch((err) => {
  console.error('[DB Init] Failed:', err);
  process.exit(1);
});

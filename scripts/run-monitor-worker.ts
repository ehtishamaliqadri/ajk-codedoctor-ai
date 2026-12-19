/**
 * AJK CodeDoctor AI — Standalone Scheduled Monitoring Worker CLI / Cron Runner
 * Usage:
 *   npx tsx scripts/run-monitor-worker.ts --once
 *   npx tsx scripts/run-monitor-worker.ts --poll-ms=60000
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PlatformSqliteStore } from '../server/saas/platformStore.ts';
import { runMonitorWorkerTick } from '../server/seo-intel/monitorWorker.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DB_PATH = path.resolve(process.env.PLATFORM_DB_PATH || path.join(ROOT, 'storage', 'saas', 'platform.sqlite'));

const args = process.argv.slice(2);
const runOnce = args.includes('--once');
const pollArg = args.find((a) => a.startsWith('--poll-ms='));
const pollMs = Math.max(15_000, Number(pollArg ? pollArg.split('=')[1] : process.env.MONITOR_POLL_INTERVAL_MS || 60_000));

async function main() {
  const store = new PlatformSqliteStore(DB_PATH);
  await store.ensureReady();

  const execOnce = async () => {
    const summary = await runMonitorWorkerTick(store, { appVersion: '0.1.0' });
    if (summary.claimed > 0 || runOnce) {
      console.log(JSON.stringify({ ts: new Date().toISOString(), ...summary }));
    }
  };

  if (runOnce) {
    await execOnce();
    store.close();
    return;
  }

  console.log(`AJK CodeDoctor AI monitor worker started (DB: ${DB_PATH}, poll: ${pollMs}ms)`);
  let stopping = false;
  const shutdown = () => {
    stopping = true;
    store.close();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  while (!stopping) {
    await execOnce();
    await new Promise((r) => setTimeout(r, pollMs));
  }
}

main().catch((err) => {
  console.error('[monitor-worker-cli] Fatal error:', err);
  process.exit(1);
});

import { initializeQueueWorker } from './queue';
import { processTaskJob } from './processors/task.processor';

let isShuttingDown = false;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

function startHealthServer(mode: 'bullmq' | 'heartbeat') {
  const rawPort = process.env.PORT;
  if (!rawPort) {
    return null;
  }

  const port = Number(rawPort);
  if (!Number.isInteger(port) || port <= 0) {
    console.warn(`[Worker HTTP] Ignoring invalid PORT value: "${rawPort}"`);
    return null;
  }

  const server = Bun.serve({
    port,
    fetch(req) {
      const { pathname } = new URL(req.url);
      if (req.method === 'GET' && (pathname === '/' || pathname === '/health')) {
        const status = isShuttingDown ? 503 : 200;
        return Response.json(
          {
            status: isShuttingDown ? 'shutting_down' : 'ok',
            mode,
            uptimeSeconds: Math.floor(process.uptime()),
          },
          { status }
        );
      }

      return Response.json({ error: 'Not Found' }, { status: 404 });
    },
  });

  console.log(`[Worker HTTP] Health server listening on port ${server.port} (/health)`);
  return server;
}

async function startWorker() {
  console.log('----------------------------------------------------');
  console.log('[Worker] Starting PCH Background Worker on Render...');
  console.log(`[Worker] Runtime: Bun ${typeof Bun !== 'undefined' ? Bun.version : 'Node.js'}`);
  console.log(`[Worker] Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log('----------------------------------------------------');

  const redisUrl = process.env.REDIS_URL;
  const bullWorker = initializeQueueWorker(redisUrl);
  const healthServer = startHealthServer(bullWorker ? 'bullmq' : 'heartbeat');

  // If no Redis is configured, run an interval demonstration task every 30s
  if (!bullWorker) {
    let tickCount = 0;
    heartbeatTimer = setInterval(async () => {
      if (isShuttingDown) return;
      tickCount += 1;
      console.log(`[Worker Heartbeat #${tickCount}] Worker alive at ${new Date().toISOString()}`);

      // Periodic sample WASM task
      await processTaskJob({
        id: `interval-job-${tickCount}`,
        name: 'periodic-wasm-compute',
        payload: { a: 10 * tickCount, b: 5 },
      });
    }, 30000);
  }

  // Graceful shutdown handling for Render container lifecycle
  const handleShutdown = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`\n[Worker] Received ${signal}. Starting graceful shutdown...`);

    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
    }

    if (healthServer) {
      console.log('[Worker HTTP] Closing health server...');
      healthServer.stop();
    }

    if (bullWorker) {
      console.log('[Worker] Closing BullMQ connections...');
      await bullWorker.close();
    }

    console.log('[Worker] Shutdown complete. Exiting.');
    process.exit(0);
  };

  process.on('SIGTERM', () => handleShutdown('SIGTERM'));
  process.on('SIGINT', () => handleShutdown('SIGINT'));
}

startWorker().catch((err) => {
  console.error('[Worker Fatal Error]:', err);
  process.exit(1);
});

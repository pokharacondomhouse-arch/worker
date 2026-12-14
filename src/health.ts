export type WorkerMode = 'bullmq' | 'heartbeat';

const JSON_HEADERS = {
  'content-type': 'application/json;charset=utf-8',
};

/**
 * Handles GET and HEAD health check probes for `/` and `/health`.
 * Supports HEAD so keep-alive monitors (e.g. cron-job.org) receive zero body bytes.
 */
export function handleHealthRequest(
  req: Request,
  mode: WorkerMode,
  isShuttingDown: boolean,
): Response {
  const { pathname } = new URL(req.url);
  const isHealthRoute = pathname === '/' || pathname === '/health';
  const isSupportedMethod = req.method === 'GET' || req.method === 'HEAD';

  if (isHealthRoute && isSupportedMethod) {
    const status = isShuttingDown ? 503 : 200;
    if (req.method === 'HEAD') {
      return new Response(null, { status, headers: JSON_HEADERS });
    }

    return Response.json(
      {
        status: isShuttingDown ? 'shutting_down' : 'ok',
        mode,
        uptimeSeconds: Math.floor(process.uptime()),
      },
      { status },
    );
  }

  if (req.method === 'HEAD') {
    return new Response(null, { status: 404, headers: JSON_HEADERS });
  }

  return Response.json({ error: 'Not Found' }, { status: 404 });
}

/**
 * Starts the HTTP health check server when PORT is configured.
 */
export function startHealthServer(
  mode: WorkerMode,
  getShuttingDown: () => boolean,
) {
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
    fetch: (req) => handleHealthRequest(req, mode, getShuttingDown()),
  });

  console.log(`[Worker HTTP] Health server listening on port ${server.port} (/health)`);
  return server;
}

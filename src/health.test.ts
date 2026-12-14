import { describe, expect, it } from 'bun:test';
import { handleHealthRequest } from './health';

describe('handleHealthRequest', () => {
  it('returns 200 JSON payload for GET /health', async () => {
    const req = new Request('https://pch-worker.onrender.com/health', { method: 'GET' });
    const res = handleHealthRequest(req, 'bullmq', false);

    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; mode: string; uptimeSeconds: number };
    expect(body.status).toBe('ok');
    expect(body.mode).toBe('bullmq');
    expect(typeof body.uptimeSeconds).toBe('number');
  });

  it('returns 200 JSON payload for GET /', async () => {
    const req = new Request('https://pch-worker.onrender.com/', { method: 'GET' });
    const res = handleHealthRequest(req, 'heartbeat', false);

    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; mode: string };
    expect(body.status).toBe('ok');
    expect(body.mode).toBe('heartbeat');
  });

  it('returns 200 with empty body for HEAD /health and HEAD /', async () => {
    for (const path of ['/health', '/']) {
      const req = new Request(`https://pch-worker.onrender.com${path}`, { method: 'HEAD' });
      const res = handleHealthRequest(req, 'bullmq', false);

      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('application/json');
      expect(await res.text()).toBe('');
    }
  });

  it('returns 503 when shutting down for both GET and HEAD', async () => {
    const getRes = handleHealthRequest(
      new Request('https://pch-worker.onrender.com/health', { method: 'GET' }),
      'bullmq',
      true,
    );
    expect(getRes.status).toBe(503);
    expect((await getRes.json()) as { status: string }).toMatchObject({ status: 'shutting_down' });

    const headRes = handleHealthRequest(
      new Request('https://pch-worker.onrender.com/health', { method: 'HEAD' }),
      'bullmq',
      true,
    );
    expect(headRes.status).toBe(503);
    expect(await headRes.text()).toBe('');
  });

  it('returns 404 for unknown routes and unsupported methods', async () => {
    const unknownGet = handleHealthRequest(
      new Request('https://pch-worker.onrender.com/unknown', { method: 'GET' }),
      'bullmq',
      false,
    );
    expect(unknownGet.status).toBe(404);
    expect(await unknownGet.json()).toEqual({ error: 'Not Found' });

    const unknownHead = handleHealthRequest(
      new Request('https://pch-worker.onrender.com/unknown', { method: 'HEAD' }),
      'bullmq',
      false,
    );
    expect(unknownHead.status).toBe(404);
    expect(await unknownHead.text()).toBe('');

    const postHealth = handleHealthRequest(
      new Request('https://pch-worker.onrender.com/health', { method: 'POST' }),
      'bullmq',
      false,
    );
    expect(postHealth.status).toBe(404);
  });
});

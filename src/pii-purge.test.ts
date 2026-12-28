import { describe, expect, it } from 'bun:test';
import { runAutomatedPiiPurge } from './processors/task.processor';

describe('runAutomatedPiiPurge', () => {
  it('skips cleanly when CRON_SECRET is not configured', async () => {
    const res = await runAutomatedPiiPurge({});
    expect(res).toEqual({ executed: false });
  });

  it('calls the backend cron endpoint with bearer CRON_SECRET', async () => {
    let calledUrl = '';
    let authHeader = '';
    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calledUrl = String(input);
      authHeader = (init?.headers as Record<string, string>)?.Authorization ?? '';
      return new Response(
        JSON.stringify({ purgedCount: 2, purgedInquiriesCount: 1 }),
        { status: 200 },
      );
    }) as typeof fetch;

    const res = await runAutomatedPiiPurge(
      {
        API_BASE_URL: 'https://api.pokharacondomtraders.com.np/api/',
        CRON_SECRET: 'cron-secret-123',
      },
      mockFetch,
    );

    expect(calledUrl).toBe('https://api.pokharacondomtraders.com.np/api/studio/orders/cron/purge-pii');
    expect(authHeader).toBe('Bearer cron-secret-123');
    expect(res).toEqual({ executed: true, purgedCount: 2, purgedInquiriesCount: 1 });
  });
});

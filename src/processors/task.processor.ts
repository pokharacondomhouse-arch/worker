import { getWorkerWasm } from '../wasm';

export interface TaskJobData {
  id: string;
  name: string;
  payload?: {
    a: number;
    b: number;
  };
}

export async function runAutomatedPiiPurge(
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<{ executed: boolean; purgedCount?: number; purgedInquiriesCount?: number }> {
  const apiBase = (
    env.API_BASE_URL ||
    env.NEXT_PUBLIC_API_URL ||
    'https://api.pokharacondomtraders.com.np/api'
  ).replace(/\/+$/, '');
  const cronSecret = env.CRON_SECRET?.trim();

  if (!cronSecret) {
    console.warn('[Worker PII Purge] CRON_SECRET not configured; skipping automated 60-day PII purge.');
    return { executed: false };
  }

  const res = await fetchImpl(`${apiBase}/studio/orders/cron/purge-pii`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cronSecret}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    throw new Error(`Automated PII purge failed with HTTP ${res.status}`);
  }

  const result = (await res.json()) as {
    purgedCount?: number;
    purgedInquiriesCount?: number;
  };

  console.log(
    `[Worker PII Purge] Completed 60-day purge: orders=${result.purgedCount ?? 0}, inquiries=${result.purgedInquiriesCount ?? 0}`,
  );
  return {
    executed: true,
    purgedCount: result.purgedCount ?? 0,
    purgedInquiriesCount: result.purgedInquiriesCount ?? 0,
  };
}

export async function processTaskJob(
  jobData: TaskJobData,
): Promise<{ success: boolean; result?: number }> {
  console.log(`[Worker Processor] Processing job ${jobData.id} (${jobData.name})...`);

  if (jobData.name === 'pii-purge-60d') {
    await runAutomatedPiiPurge();
    return { success: true };
  }

  // Demonstrate WebAssembly compute in the background worker
  if (jobData.payload) {
    const wasm = await getWorkerWasm();
    const sum = wasm.add(jobData.payload.a, jobData.payload.b);
    console.log(`[Worker Processor] WASM computed: ${jobData.payload.a} + ${jobData.payload.b} = ${sum}`);
    return { success: true, result: sum };
  }

  return { success: true };
}

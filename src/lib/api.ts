import type { Diagnosis, Step, Trace } from '../../shared/types.ts';

export type RunOptions = {
  model: string;
  policy: string;
  extra: string[];
  key?: string;
  guards?: { refundWindow?: boolean; approval?: boolean; duplicate?: boolean };
  onStep?: (step: Step, partial: Trace) => void;
};

const MODEL_FALLBACK = 'gemini-3.5-flash-lite';

export async function runAgent(task: string, opts: RunOptions): Promise<Trace> {
  const id = `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const startedAt = new Date().toISOString();
  const steps: Step[] = [{ id: 's1', kind: 'message', role: 'user', text: task }];
  let contents: any[] = [{ role: 'user', parts: [{ text: task }] }];
  const ledger: string[] = [];
  const totals = { steps: 0, toolCalls: 0, inTok: 0, outTok: 0, costUsd: 0, ms: 0 };
  const t0 = Date.now();

  const partial = (): Trace => ({
    id,
    title: task.length > 64 ? task.slice(0, 61) + '...' : task,
    task,
    model: opts.model || MODEL_FALLBACK,
    policy: opts.policy,
    startedAt,
    status: 'running',
    steps: [...steps],
    totals: { ...totals },
  });

  opts.onStep?.({ id: 's1', kind: 'message', role: 'user', text: task }, partial());

  for (let turn = 0; turn < 6; turn++) {
    const res = await fetch('/api/agent-step', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: opts.model, policy: opts.policy, extra: opts.extra, contents, ledger, key: opts.key, guards: opts.guards }),
    });
    const raw = await res.text();
    let data: any;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error('The demo API is not reachable on this deployment. Run it locally with node server.mjs, or paste your own key below.');
    }
    if (!res.ok) throw new Error(data?.error || `request failed (${res.status})`);

    if (data.text) {
      const step: Step = {
        id: `s${steps.length + 1}`,
        kind: 'message',
        role: 'assistant',
        text: data.text,
        usage: data.usage,
      };
      steps.push(step);
      opts.onStep?.(step, partial());
    }
    for (const tc of data.toolCalls || []) {
      const step: Step = {
        id: `s${steps.length + 1}`,
        kind: 'tool',
        callId: `${turn}-${tc.name}`,
        name: tc.name,
        args: tc.args,
        result: tc.result,
        error: tc.error,
        ms: tc.ms,
      };
      steps.push(step);
      if (tc.name === 'create_refund' && !tc.error) ledger.push(String(tc.args.order_id));
      totals.toolCalls += 1;
      opts.onStep?.(step, partial());
    }
    totals.inTok += data.usage?.inTok || 0;
    totals.outTok += data.usage?.outTok || 0;
    totals.costUsd += data.costUsd || 0;
    totals.ms = Date.now() - t0;
    totals.steps = steps.length;
    contents = data.contents;
    if (data.done) break;
  }

  return { ...partial(), status: 'ok', totals: { ...totals, steps: steps.length, ms: Date.now() - t0 } };
}

export async function analyze(trace: Trace, key?: string): Promise<Diagnosis> {
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ trace, key }),
  });
  const raw = await res.text();
  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('The analysis endpoint is not reachable on this deployment.');
  }
  if (!res.ok) throw new Error(data?.error || `analysis failed (${res.status})`);
  return data as Diagnosis;
}

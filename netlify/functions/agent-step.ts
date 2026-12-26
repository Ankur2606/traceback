import { buildSystemPrompt, executeTool, TOOL_DECLARATIONS } from '../../shared/agent.ts';
import { costUsd, generate, partsOf, textOf, usageOf } from '../../shared/gemini.ts';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' });
  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return json(400, { error: 'invalid json' });
  }
  const { model, policy = 'v1', extra = [], contents = [], ledger = [], key, guards = {} } = payload;
  if (!Array.isArray(contents)) return json(400, { error: 'contents must be an array' });

  const started = Date.now();
  try {
    const data = await generate({
      model,
      system: buildSystemPrompt(policy, extra),
      contents,
      tools: TOOL_DECLARATIONS,
      temperature: 0.2,
      maxTokens: 900,
      apiKeyOverride: key,
    });
    const parts = partsOf(data);
    const text = textOf(parts);
    const calls = parts.filter((p) => p.functionCall).map((p) => p.functionCall!);
    const usage = usageOf(data, Date.now() - started);

    const toolCalls = calls.map((c) => {
      const t0 = Date.now();
      const out = executeTool(c.name, c.args || {}, ledger, guards);
      return {
        name: c.name,
        args: c.args || {},
        result: out.result ?? null,
        error: out.error ?? null,
        ms: Date.now() - t0,
      };
    });

    const nextContents = [...contents, { role: 'model', parts }];
    if (calls.length) {
      nextContents.push({
        role: 'user',
        parts: toolCalls.map((t) => ({
          functionResponse: {
            name: t.name,
            response: t.error ? { error: t.error } : { result: t.result },
          },
        })),
      });
    }

    return json(200, {
      text,
      toolCalls,
      contents: nextContents,
      usage,
      costUsd: costUsd(usage.inTok, usage.outTok),
      done: calls.length === 0,
      model: model || process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
    });
  } catch (err: any) {
    const msg = String(err?.message || err);
    const status = msg === 'NO_API_KEY' ? 400 : 502;
    return json(status, {
      error: msg === 'NO_API_KEY' ? 'The server has no model key configured. Add your own key in the console.' : msg,
    });
  }
}

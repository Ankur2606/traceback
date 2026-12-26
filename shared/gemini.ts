export type GeminiPart = { text?: string; functionCall?: { name: string; args: Record<string, any> } };

export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';

export function apiKey(): string {
  return process.env.GEMINI_API_KEY || '';
}

export async function generate(opts: {
  model?: string;
  system?: string;
  contents: any[];
  tools?: any[];
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  apiKeyOverride?: string;
}): Promise<any> {
  const key = opts.apiKeyOverride || apiKey();
  if (!key) throw new Error('NO_API_KEY');
  const model = opts.model || GEMINI_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const body: any = {
    contents: opts.contents,
    generationConfig: {
      temperature: opts.temperature ?? 0.2,
      maxOutputTokens: opts.maxTokens ?? 1200,
      ...(opts.json ? { responseMimeType: 'application/json' } : {}),
    },
  };
  if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
  if (opts.tools?.length) body.tools = [{ functionDeclarations: opts.tools }];

  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (res.ok) return res.json();
    const text = await res.text();
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      const hinted = text.match(/"retryDelay"\s*:\s*"(\d+)s"/);
      const wait = hinted ? Number(hinted[1]) * 1000 + 400 : 2500 * (attempt + 1) * (attempt + 1);
      await new Promise((r) => setTimeout(r, Math.min(wait, 20000)));
      continue;
    }
    throw new Error(`GEMINI_${res.status}: ${text.slice(0, 300)}`);
  }
  throw new Error('GEMINI_RETRY_EXHAUSTED');
}

export function partsOf(data: any): GeminiPart[] {
  return data?.candidates?.[0]?.content?.parts || [];
}

export function textOf(parts: GeminiPart[]): string {
  return parts.filter((p) => typeof p.text === 'string').map((p) => p.text!).join('\n').trim();
}

export function usageOf(data: any, ms: number) {
  const u = data?.usageMetadata || {};
  return { inTok: u.promptTokenCount || 0, outTok: u.candidatesTokenCount || 0, ms };
}

// Rough price for the free-tier flash-lite class, used only for the cost readout.
export function costUsd(inTok: number, outTok: number): number {
  return (inTok / 1_000_000) * 0.1 + (outTok / 1_000_000) * 0.4;
}

import type { Trace } from './types.ts';

// Real runs recorded against the demo agent on 26 Dec 2026, kept as data rather
// than code: they are fetched on demand and shown verbatim.
export async function loadRecorded(): Promise<Trace[]> {
  try {
    const res = await fetch('/recorded-traces.json');
    if (!res.ok) return [];
    return (await res.json()) as Trace[];
  } catch {
    return [];
  }
}

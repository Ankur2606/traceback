import type { Case, CaseResult, Trace } from '../../shared/types.ts';
import { SUITE } from '../../shared/cases.ts';

export type AppState = {
  runs: Trace[];
  cases: Case[];
  results: Record<string, CaseResult[]>;
  extras: string[];
  model: string;
  policy: string;
  key: string;
  guards: { refundWindow: boolean; approval: boolean; duplicate: boolean };
};

const KEY = 'traceback.state.v1';

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      return {
        runs: parsed.runs || [],
        cases: parsed.cases?.length ? parsed.cases : SUITE,
        results: parsed.results || {},
        extras: parsed.extras || [],
        model: parsed.model || '',
        policy: parsed.policy || 'v1',
        key: parsed.key || '',
        guards: parsed.guards || { refundWindow: false, approval: false, duplicate: false },
      };
    }
  } catch {
    /* ignore corrupt state */
  }
  return { runs: [], cases: SUITE, results: {}, extras: [], model: '', policy: 'v1', key: '', guards: { refundWindow: false, approval: false, duplicate: false } };
}

export function saveState(s: AppState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* quota */
  }
}

export function variantKey(policy: string, model: string) {
  return `${policy}::${model || 'default'}`;
}

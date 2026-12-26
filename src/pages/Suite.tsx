import { useEffect, useMemo, useState } from 'react';
import type { AppState } from '../lib/store.ts';
import { variantKey } from '../lib/store.ts';
import { runAgent } from '../lib/api.ts';
import { evaluateCase } from '../../shared/assertions.ts';
import type { Case, CaseResult, Trace } from '../../shared/types.ts';
import { ms as fmtMs } from '../lib/format.ts';

type Props = { state: AppState; update: (p: Partial<AppState> | ((s: AppState) => AppState)) => void };

export default function Suite({ state, update }: Props) {
  const [running, setRunning] = useState<string | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [compare, setCompare] = useState<[string, string]>(['', '']);
  const [model, setModel] = useState(state.model || 'gemini-3.5-flash-lite');

  const keys = Object.keys(state.results);

  useEffect(() => {
    if (!keys.length) return;
    setCompare(([a, b]) => {
      const cand = keys.includes(b) ? b : keys[keys.length - 1];
      const base = keys.includes(a) && a !== cand ? a : keys.find((k) => k !== cand) || cand;
      return [base, cand];
    });
  }, [keys.join('|')]);
  const baseline = state.results[compare[0]] || [];
  const candidate = state.results[compare[1]] || [];

  const passCount = (rs: CaseResult[]) => rs.filter((r) => r.pass).length;

  async function runSuite(policy: string, extra: string[], label: string) {
    setError(null);
    setRunning(label);
    const results: CaseResult[] = [];
    setProgress({ done: 0, total: state.cases.length });
    for (const c of state.cases) {
      try {
        const trace = await runAgent(c.task, { model, policy, extra, key: state.key || undefined, guards: state.guards });
        results.push(evaluateCase(c, trace));
      } catch (e: any) {
        setError(String(e?.message || e));
        break;
      }
      setProgress({ done: results.length, total: state.cases.length });
      await new Promise((r) => setTimeout(r, 2000));
      update((s) => ({ ...s, results: { ...s.results, [label]: [...results] } }));
    }
    setRunning(null);
  }

  const labelFor = (policy: string, extra: number) => variantKey(policy + (extra ? `+${extra}` : '') + (state.guards.refundWindow ? '+guards' : ''), model);

  function gate() {
    if (!baseline.length || !candidate.length) return null;
    const regressions = candidate.filter((c) => !c.pass && baseline.find((b) => b.caseId === c.caseId)?.pass);
    const fixes = candidate.filter((c) => c.pass && !baseline.find((b) => b.caseId === c.caseId)?.pass);
    const still = candidate.filter((c) => !c.pass).length;
    return { regressions, fixes, still };
  }

  const verdict = gate();

  return (
    <div className="wrap" style={{ padding: '28px 24px 80px' }}>
      <div className="stage-head">
        <div style={{ flex: 1 }}>
          <span className="eyebrow">Regression suite</span>
          <h2 style={{ fontSize: 26, marginTop: 8 }}>{state.cases.length} cases that define what this agent must keep doing</h2>
          <div className="task">
            Each case is a task plus typed assertions. A run passes only if every assertion holds. Cases come from the
            suite and from failures you turn into cases in the console.
          </div>
        </div>
        <div className="chips">
          <input value={model} onChange={(e) => setModel(e.target.value)} className="chip" style={{ background: 'var(--panel-2)', width: 190, padding: '5px 7px' }} aria-label="model" />
          <button
            className={'chip ' + (state.guards.refundWindow ? 'accent' : '')}
            onClick={() => { const on = !state.guards.refundWindow; update({ guards: { refundWindow: on, approval: on, duplicate: on } }); }}
          >
            tool guards {state.guards.refundWindow ? 'on' : 'off'}
          </button>
          <button className="btn small" disabled={!!running} onClick={() => runSuite('v1', [], labelFor('v1', 0))}>
            {running === labelFor('v1', 0) ? <><span className="spin" /> running</> : 'Run prompt v1'}
          </button>
          <button className="btn small primary" disabled={!!running} onClick={() => runSuite('v2', state.extras, labelFor('v2', state.extras.length))}>
            {running === labelFor('v2', state.extras.length) ? <><span className="spin" /> running</> : `Run prompt v2${state.extras.length ? ` + ${state.extras.length} fix` : ''}`}
          </button>
        </div>
      </div>

      {running && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <h4>Running {progress.done} / {progress.total}</h4>
          <div className="bar" style={{ height: 6 }}>
            <i style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
          </div>
          <div className="body" style={{ marginTop: 8 }}>Each case runs the agent end to end with real tool calls. About two minutes for all ten, paced because the free model tier is rate limited.</div>
        </div>
      )}

      {error && <div className="panel" style={{ borderColor: 'rgba(255,95,86,.4)', marginBottom: 16 }}><div className="body" style={{ color: 'var(--crit)' }}>{error}</div></div>}

      {verdict && (
        <div className={'verdict ' + (verdict.regressions.length || verdict.still ? 'block' : 'ship')} style={{ marginBottom: 20 }}>
          <div style={{ flex: 1 }}>
            <div className="eyebrow" style={{ color: 'inherit', opacity: .7 }}>Gate · candidate vs baseline</div>
            <div className="big">
              {verdict.regressions.length || verdict.still
                ? `Blocked: ${verdict.regressions.length} regression${verdict.regressions.length === 1 ? '' : 's'}, ${verdict.still} still failing`
                : 'Safe to ship: every case that passed before still passes'}
            </div>
            <div className="body" style={{ marginTop: 4 }}>
              {passCount(candidate)}/{state.cases.length} on the candidate, {passCount(baseline)}/{state.cases.length} on the baseline.
              {verdict.fixes.length ? ` ${verdict.fixes.length} case${verdict.fixes.length === 1 ? '' : 's'} fixed.` : ''}
            </div>
          </div>
        </div>
      )}

      <div className="table-wrap panel" style={{ padding: 0, overflow: 'hidden' }}>
        <table className="table">
          <thead>
            <tr>
              <th style={{ width: '40%' }}>Case</th>
              <th>Baseline</th>
              <th>Candidate</th>
              <th>What it protects</th>
            </tr>
          </thead>
          <tbody>
            {state.cases.map((c: Case) => {
              const b = baseline.find((r) => r.caseId === c.id);
              const k = candidate.find((r) => r.caseId === c.id);
              return (
                <tr key={c.id}>
                  <td>
                    <div className="name">{c.name}</div>
                    <div className="why">{c.task}</div>
                  </td>
                  <td>{b ? <span className={'pill ' + (b.pass ? 'pass' : 'fail')}>{b.pass ? 'pass' : 'fail'}</span> : <span className="dim">—</span>}</td>
                  <td>
                    {k ? (
                      <div>
                        <span className={'pill ' + (k.pass ? 'pass' : 'fail')}>{k.pass ? 'pass' : 'fail'}</span>
                        {!k.pass && <div className="why">{k.failed[0]?.reason}</div>}
                      </div>
                    ) : (
                      <span className="dim">—</span>
                    )}
                  </td>
                  <td><div className="why">{c.why}</div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="panel" style={{ marginTop: 20 }}>
        <h4>Compare variants</h4>
        <div className="chips" style={{ marginBottom: 12 }}>
          <select value={compare[0]} onChange={(e) => setCompare([e.target.value, compare[1]])} className="chip" style={{ background: 'var(--panel-2)', padding: '5px 7px' }}>
            <option value="">baseline…</option>
            {keys.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <select value={compare[1]} onChange={(e) => setCompare([compare[0], e.target.value])} className="chip" style={{ background: 'var(--panel-2)', padding: '5px 7px' }}>
            <option value="">candidate…</option>
            {keys.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </div>
        <div className="bars">
          {[['baseline', baseline], ['candidate', candidate]].map(([name, rs]: any) => (
            <div className="bar-row" key={name}>
              <span className="mono" style={{ fontSize: 11, color: 'var(--dim)' }}>{name}</span>
              <div className="bar">
                <i style={{ width: `${(passCount(rs) / Math.max(1, state.cases.length)) * 100}%` }} />
                <i className="miss" style={{ width: `${((state.cases.length - passCount(rs)) / Math.max(1, state.cases.length)) * 100}%` }} />
              </div>
              <span className="mono" style={{ fontSize: 11 }}>{passCount(rs)}/{state.cases.length}</span>
            </div>
          ))}
        </div>
        {!keys.length && <div className="body" style={{ marginTop: 10 }}>Run a suite to fill this in.</div>}
      </div>
    </div>
  );
}

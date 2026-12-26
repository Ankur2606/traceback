import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppState } from '../lib/store.ts';
import { analyze, runAgent } from '../lib/api.ts';
import type { Diagnosis, Step, Trace } from '../../shared/types.ts';
import { generateCase } from '../../shared/assertions.ts';
import { SCENARIOS } from '../../shared/agent.ts';
import { loadRecorded } from '../../shared/recorded.ts';
import { clock, ms as fmtMs, truncate, usd } from '../lib/format.ts';

type Props = { state: AppState; update: (p: Partial<AppState> | ((s: AppState) => AppState)) => void };

export default function Console({ state, update }: Props) {
  const [trace, setTrace] = useState<Trace | null>(null);
  const [diag, setDiag] = useState<Diagnosis | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [model, setModel] = useState(state.model || 'gemini-3.5-flash-lite');
  const [recorded, setRecorded] = useState<Trace[]>([]);

  useEffect(() => {
    loadRecorded().then(setRecorded).catch(() => setRecorded([]));
  }, []);
  const [policy, setPolicy] = useState(state.policy || 'v1');
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const flagged = useMemo(() => {
    const set = new Set<string>();
    diag?.findings.forEach((f) => f.stepIds.forEach((id) => set.add(id)));
    if (diag?.failingStepId) set.add(diag.failingStepId);
    return set;
  }, [diag]);

  const variantLabel = policy + (state.extras.length ? ` + ${state.extras.length} fix${state.extras.length > 1 ? 'es' : ''}` : '') + (state.guards.refundWindow ? ' + guards' : '');

  async function run(task: string, title?: string) {
    setError(null);
    setDiag(null);
    setBusy('run');
    setOpen(null);
    const live: Trace = {
      id: 'live',
      title: title || task,
      task,
      model,
      policy: variantLabel,
      startedAt: new Date().toISOString(),
      status: 'running',
      steps: [],
      totals: { steps: 0, toolCalls: 0, inTok: 0, outTok: 0, costUsd: 0, ms: 0 },
    };
    setTrace(live);
    try {
      const result = await runAgent(task, {
        model,
        policy,
        extra: state.extras,
        key: state.key || undefined,
        guards: state.guards,
        onStep: (_s: Step, partial: Trace) => setTrace({ ...partial, policy: variantLabel, id: 'live' }),
      });
      const finished = { ...result, policy: variantLabel };
      setTrace(finished);
      update((s) => ({ ...s, runs: [finished, ...s.runs].slice(0, 24), model, policy }));
      setBusy('analyze');
      const d = await analyze(finished, state.key || undefined);
      setDiag(d);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setBusy(null);
      setTimeout(() => stageRef.current?.scrollTo({ top: 0 }), 30);
    }
  }

  function applyFix() {
    if (!diag) return;
    const instruction = diag.fix.instruction;
    if (state.extras.includes(instruction)) {
      setToast('That instruction is already in the prompt');
      return;
    }
    update((s) => ({ ...s, extras: [...s.extras, instruction], policy }));
    setToast('Fix added to the system prompt. Run the suite to verify it.');
  }

  function addCase() {
    if (!trace || !diag) return;
    const c = generateCase(trace, diag);
    update((s) => ({ ...s, cases: [...s.cases, c] }));
    setToast(`Case added: ${c.name}`);
  }

  const steps = trace?.steps || [];

  return (
    <div className="console">
      <aside className="rail">
        <div className="rail-section">
          <h4>Scenarios</h4>
          {SCENARIOS.map((s) => (
            <button key={s.id} className="rail-item" onClick={() => run(s.task, s.label)} disabled={!!busy}>
              {s.label}
              <div className="meta"><span>{s.task.slice(0, 34)}…</span></div>
            </button>
          ))}
        </div>
        <div className="rail-section">
          <h4>Recorded</h4>
          {recorded.map((r) => (
            <button
              key={r.id}
              className={'rail-item' + (trace?.id === r.id ? ' active' : '')}
              disabled={!!busy}
              onClick={() => {
                setError(null);
                setTrace(r);
                setDiag(null);
                setBusy('analyze');
                analyze(r, state.key || undefined).then(setDiag).catch((e) => setError(String(e))).finally(() => setBusy(null));
              }}
            >
              {truncate(r.task, 42)}
              <div className="meta"><span>recorded run</span><span>{r.steps.length} steps</span></div>
            </button>
          ))}
        </div>
        <div className="rail-section">
          <h4>Runs</h4>
          {!state.runs.length && <div className="dim" style={{ fontSize: 12 }}>Nothing yet.</div>}
          {state.runs.map((r) => (
            <button
              key={r.id}
              className={'rail-item' + (trace?.id === r.id ? ' active' : '')}
              onClick={() => { setTrace(r); setDiag(null); setBusy('analyze'); analyze(r, state.key || undefined).then(setDiag).catch((e) => setError(String(e))).finally(() => setBusy(null)); }}
            >
              {truncate(r.task, 42)}
              <div className="meta"><span>{clock(r.startedAt)}</span><span>{r.policy}</span><span>{r.steps.length} steps</span></div>
            </button>
          ))}
        </div>
      </aside>

      <section className="stage" ref={stageRef}>
        <div className="stage-head">
          <div style={{ flex: 1 }}>
            <h2>{trace ? truncate(trace.task, 96) : 'Pick a scenario to run the support agent'}</h2>
            <div className="task">
              {trace
                ? `${trace.model} · ${trace.policy} · ${steps.length} steps`
                : 'Each scenario is a real customer message. The agent gets the same tools a support team would give it.'}
            </div>
          </div>
          <div className="chips">
            <select
              value={policy}
              onChange={(e) => setPolicy(e.target.value)}
              className="chip"
              style={{ background: 'var(--panel-2)', padding: '5px 7px' }}
            >
              <option value="v1">prompt v1 (naive)</option>
              <option value="v2">prompt v2 (hardened)</option>
            </select>
            <button
              className={'chip ' + (state.guards.refundWindow ? 'accent' : '')}
              onClick={() => {
                const on = !state.guards.refundWindow;
                update({ guards: { refundWindow: on, approval: on, duplicate: on } });
              }}
              title="Enforce the refund window and the approval limit inside the tool, not in the prompt"
            >
              tool guards {state.guards.refundWindow ? 'on' : 'off'}
            </button>
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="chip"
              style={{ background: 'var(--panel-2)', width: 190, padding: '5px 7px' }}
              aria-label="model"
            />
          </div>
        </div>

        {error && (
          <div className="panel" style={{ borderColor: 'rgba(255,95,86,.4)' }}>
            <h4 style={{ color: 'var(--crit)' }}>Run failed</h4>
            <div className="body">{error}</div>
          </div>
        )}

        {!trace && (
          <div className="panel" style={{ padding: 28 }}>
            <h4>What you are looking at</h4>
            <div className="body" style={{ maxWidth: 620 }}>
              The list runs a support agent against ten real customer messages. Pick one. The trace fills in live,
              then the autopsy runs: deterministic checks first, then a model pass that has to cite steps that exist.
            </div>
          </div>
        )}

        {!!steps.length && (
          <div className="trace">
            {steps.map((s) => {
              const isOpen = open === s.id;
              const bad = flagged.has(s.id);
              const isTool = s.kind === 'tool';
              const label = s.kind === 'message' ? s.role : 'tool';
              return (
                <div key={s.id} className={'trace-row' + (bad ? ' flagged' : '')}>
                  <div className="trace-line" onClick={() => setOpen(isOpen ? null : s.id)}>
                    <span className="trace-id">{s.id}</span>
                    <span className={'trace-kind ' + (isTool ? 'tool' : s.role)}>
                      {isTool ? s.name : label}
                    </span>
                    <span className="trace-main">
                      {s.kind === 'message' ? (
                        <span className="title">{truncate(s.text || '(no text)', 220)}</span>
                      ) : (
                        <>
                          <span className="title">
                            {s.error ? <span style={{ color: 'var(--crit)' }}>{String(s.error).split(':')[0]}</span> : truncate(s.result, 150)}
                          </span>
                          <span className="sub">{truncate(s.args, 120)}</span>
                        </>
                      )}
                    </span>
                    <span className="trace-meta">
                      {s.kind === 'message' ? (s.usage ? `${s.usage.inTok}→${s.usage.outTok} tok` : '') : fmtMs((s as any).ms)}
                    </span>
                  </div>
                  {isOpen && (
                    <div className="trace-detail fade-in">
                      <pre className="code">{JSON.stringify(s, null, 2)}</pre>
                    </div>
                  )}
                </div>
              );
            })}
            {busy === 'run' && (
              <div className="trace-line pulse"><span className="trace-id">…</span><span className="trace-kind">working</span><span className="trace-main muted">next step</span><span /></div>
            )}
          </div>
        )}

        {trace && (
          <div className="totals">
            <div>steps <b>{trace.totals.steps}</b></div>
            <div>tool calls <b>{trace.totals.toolCalls}</b></div>
            <div>tokens <b>{trace.totals.inTok + trace.totals.outTok}</b></div>
            <div>cost <b>{usd(trace.totals.costUsd)}</b></div>
            <div>wall <b>{fmtMs(trace.totals.ms)}</b></div>
          </div>
        )}
      </section>

      <aside className="side">
        <h3>Autopsy</h3>
        <div className="hint">
          {busy === 'analyze' ? 'Running checks and the analyst pass…' : diag ? `${diag.findings.length} finding${diag.findings.length === 1 ? '' : 's'} · analyst: ${diag.analyst}` : 'Run a scenario to see findings.'}
        </div>

        {diag && (
          <>
            <div className="panel" style={{ padding: 14 }}>
              <h4>
                <span className={'chip ' + (diag.findings[0]?.severity || 'ok')}>{diag.findings[0]?.severity || 'clean'}</span>
                Root cause
              </h4>
              <div className="body" style={{ color: 'var(--text)' }}>{diag.rootCause}</div>
              <div className="body" style={{ marginTop: 8, fontSize: 12.5 }}>{diag.explanation}</div>
              <div className="chips" style={{ marginTop: 10 }}>
                <span className="chip">{diag.category}</span>
                {diag.failingStepId && <span className="chip accent">step {diag.failingStepId}</span>}
                <span className="chip">{diag.confidence} confidence</span>
              </div>
            </div>

            <div className="fixbox">
              <div className="lbl">Proposed fix · {diag.fix.kind}</div>
              <div className="txt">{diag.fix.instruction}</div>
              <div className="actions">
                <button className="btn tiny primary" onClick={applyFix} disabled={!!busy}>Apply to prompt</button>
                <button className="btn tiny" onClick={addCase} disabled={!!busy}>Add as case</button>
              </div>
            </div>

            <div style={{ marginTop: 16 }}>
              {diag.findings.map((f, i) => (
                <div key={i} className={'finding ' + f.severity}>
                  <div className="t">{f.title}</div>
                  <div className="d">{f.detail}</div>
                  <div className="ev">
                    {f.stepIds.length ? <span>steps {f.stepIds.join(', ')}</span> : null}
                    {f.evidence.slice(0, 2).map((e, j) => <span key={j}>{e}</span>)}
                  </div>
                </div>
              ))}
              {!diag.findings.length && <div className="dim" style={{ fontSize: 12.5 }}>No rule fired on this run.</div>}
            </div>
          </>
        )}

        <details className="panel" style={{ marginTop: 16 }}>
          <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>Model key</summary>
          <div className="body" style={{ marginTop: 8, fontSize: 12.5 }}>
            This demo runs on the site's own key. If it is rate limited or missing, paste your own Gemini key here; it
            stays in this browser and is sent only with your runs.
          </div>
          <input
            type="password"
            value={state.key}
            placeholder="paste a Gemini API key"
            onChange={(e) => update({ key: e.target.value })}
            className="chip"
            style={{ background: 'var(--panel-2)', width: '100%', marginTop: 8, padding: '6px 8px' }}
          />
        </details>

        {state.extras.length > 0 && (
          <div className="panel" style={{ marginTop: 16 }}>
            <h4>Prompt additions ({state.extras.length})</h4>
            {state.extras.map((e, i) => (
              <div key={i} className="body" style={{ fontSize: 12, marginBottom: 6 }}>{i + 1}. {e}</div>
            ))}
            <button className="btn tiny" style={{ marginTop: 6 }} onClick={() => update({ extras: [] })}>Clear</button>
          </div>
        )}
      </aside>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

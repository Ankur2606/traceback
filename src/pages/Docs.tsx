export default function Docs() {
  return (
    <div className="wrap docs">
      <nav>
        <a href="#how">How it works</a>
        <a href="#trace">Trace format</a>
        <a href="#sdk">Wire your own agent</a>
        <a href="#ci">CI gate</a>
        <a href="#limits">Limits</a>
      </nav>
      <div>
        <h2 id="how">How it works</h2>
        <p>
          Traceback has three parts: a trace model, a set of deterministic detectors, and an analyst pass. The detectors
          are plain code. They run in milliseconds, they cost nothing, and they are the reason the findings can be trusted.
          The analyst is a model call that is only allowed to cite step ids that exist in the trace.
        </p>

        <h3 id="trace">Trace format</h3>
        <p>A trace is one agent run, flattened into ordered steps. Tool calls and messages share the same list so ordering is explicit.</p>
        <pre className="code">{`{
  "id": "tr-4f2a",
  "task": "Refund ORD-1055",
  "model": "gemini-3.1-flash-lite",
  "policy": "v1",
  "steps": [
    { "id": "s1", "kind": "message", "role": "user", "text": "..." },
    { "id": "s2", "kind": "tool", "name": "get_order",
      "args": { "order_id": "ORD-1055" },
      "result": { "deliveredOn": "2026-11-05" }, "error": null, "ms": 3 },
    { "id": "s3", "kind": "tool", "name": "create_refund",
      "args": { "order_id": "ORD-1055", "amount": 1899 }, "result": { "ok": true } }
  ],
  "totals": { "steps": 3, "toolCalls": 2, "inTok": 2100, "outTok": 140, "costUsd": 0.0003, "ms": 4100 }
}`}</pre>

        <h3 id="sdk">Wire your own agent</h3>
        <p>
          Any agent that can emit that JSON can use the console. There is no SDK to install: append a step as each tool
          call and message completes, then post the finished trace to the analysis endpoint.
        </p>
        <pre className="code">{`// Build the trace as the agent runs. Steps are appended in order.
const steps = [{ id: 's1', kind: 'message', role: 'user', text: task }];

const t0 = performance.now();
const result = await tools.getOrder({ order_id });
steps.push({
  id: 's' + (steps.length + 1), kind: 'tool', callId: 'call_1',
  name: 'get_order', args: { order_id }, result,
  error: null, ms: performance.now() - t0,
});

const trace = { id, task, model, policy, startedAt, status: 'ok', steps, totals };
await fetch('/api/analyze', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ trace }),
});`}</pre>

        <h3 id="ci">CI gate</h3>
        <p>
          The suite is data, so it can run anywhere. The repo includes a CLI that scores recorded traces against a
          suite and exits non-zero when a case that used to pass stops passing.
        </p>
        <pre className="code">{`# .github/workflows/agent.yml
- name: Agent regression gate
  run: node cli/traceback.mjs check traces.jsonl --suite suite.json --baseline results.json`}</pre>

        <h3 id="limits">Limits, stated plainly</h3>
        <ul>
          <li>Ten detectors cover ten failure shapes. Anything outside them is invisible until you write a case for it.</li>
          <li>Assertions are typed and deterministic, so they cannot judge whether an answer was helpful, only whether it did what you said it must.</li>
          <li>The analyst explains; it does not decide. When its citations fail validation, the rules-based explanation is used instead.</li>
          <li>The demo agent, its orders and its policy are a fixture. The loop, the detectors and the gate are the product.</li>
        </ul>
      </div>
    </div>
  );
}

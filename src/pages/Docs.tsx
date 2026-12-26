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
          Any agent that can emit that JSON can use the console. The repo ships a small recorder that wraps a tool call
          and returns the step, so the trace builds itself as the agent runs.
        </p>
        <pre className="code">{`import { Recorder } from 'traceback-sdk';

const rec = new Recorder({ task: userMessage, model: 'gemini-3.1-flash-lite' });

const order = await rec.tool('get_order', { order_id }, () => api.getOrder(order_id));
rec.message('assistant', 'Your order is out for delivery.');

const trace = rec.finish();
await fetch('/api/analyze', { method: 'POST', body: JSON.stringify({ trace }) });`}</pre>

        <h3 id="ci">CI gate</h3>
        <p>
          The suite is data, so it can run anywhere. The repo includes a CLI that replays a suite against an HTTP agent
          and exits non-zero when a case that used to pass stops passing.
        </p>
        <pre className="code">{`# .github/workflows/agent.yml
- name: Agent regression gate
  run: npx traceback run ./suite.json --endpoint \$AGENT_URL --fail-on-regression`}</pre>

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

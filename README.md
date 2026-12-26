# Traceback

**The QA console for AI agents.** A failed agent run goes in. Traceback finds the step that made the failure
inevitable, proves it with the trace, turns it into a regression test, and gates the next change on that suite.

**Live: https://traceback-ankur2606.netlify.app** · Demo video: [`public/traceback-demo.mp4`](public/traceback-demo.mp4) (72s, captioned) · Built solo for **AI Agent Hackathon 2026** (Cosmicraft Labs).

Open the console, pick a scenario, and the agent runs live. Every scenario in the rail is a real customer message against
a real support agent. If a live run happens to behave, the **Recorded** section holds runs captured on 26 Dec 2026,
stored verbatim, so the analysis can always be inspected.

---

## The problem

Observability tells you a run cost 14,000 tokens and took 22 seconds. It does not tell you that the agent invented a
refund after a tool said the order does not exist. That work is still manual: someone reads forty steps, guesses the
cause, edits a prompt, and ships it untested.

Two things follow from that. The same failure comes back when the prompt changes or the model is upgraded, and the
business rules you wrote in prose, a 30 day refund window, an approval limit, are enforced by nothing at all.

Traceback closes that loop:

```
run ──▶ detect (10 rules, no model) ──▶ explain (model, citations checked) ──▶ case ──▶ suite ──▶ gate
```

## What it does

1. **Run or paste a trace.** A bundled support agent (five real tools over a real order table) runs live, or you post
   a trace in the documented format from your own agent.
2. **Detect.** Ten deterministic checks run over the flattened trace in milliseconds, with no model and no cost:
   tool errors that were never recovered from, identical retries, loops, refunds without reading the order, refunds
   outside the 30 day window, refunds on undelivered orders, duplicate refunds, approvals skipped above the limit,
   claims no tool returned, and runaway budgets.
3. **Explain.** One model pass names the earliest step that made the failure inevitable and proposes a fix. Every step
   id it cites is validated against the trace; a citation that does not exist is dropped and the rules based
   explanation stands instead.
4. **Case.** The failure becomes a case built from typed assertions: must call, must not call, ordering, call limits,
   reply patterns, grounded facts. No free text grading, no judge model drift.
5. **Gate.** Run the suite against a baseline and a candidate. Anything that used to pass and now fails blocks the
   change.

## Measured on the demo agent

The same ten case suite, three variants, every run real (Gemini, real tool calls, no recorded fixtures):

| Variant | Pass rate | What changed |
| --- | --- | --- |
| Naive prompt | **7/10** | the prompt a team actually ships |
| Hardened prompt | **9/10** | the instructions Traceback proposed, applied one click at a time |
| Hardened prompt + tool guards | **10/10** | the refund window and the approval limit moved out of the prompt and into the tool |

The middle row is the point. A better prompt fixed two failures and could not stop the third: the agent refunded an
order 51 days after delivery while reading a policy that said 30. Prose does not enforce anything. Code does.

Failures the naive agent actually produced, all caught by rules, none staged:

- refunded an order delivered 51 days earlier
- issued a refund on a cancelled order that refunds itself
- escalated a refund without noticing the order had already been refunded

## Architecture

```
src/            React console (landing, console, suite, docs)
shared/         trace model, detectors, assertions, demo agent, tools, policies
netlify/fns/    agent-step (one model turn + tool execution), analyze (detectors + analyst)
scripts/        suite runner, smoke test, screenshots
```

- The browser orchestrates the agent loop; each turn is one stateless function call, so a slow model call never hits
  a serverless timeout.
- State lives in the browser (localStorage), so there is no database and no login. A stranger can use it end to end.
- The model key stays server side. The console accepts a visitor's own key if they prefer.

## Run it

```bash
npm install
echo 'GEMINI_API_KEY=your-key' > .env      # server side only
node server.mjs                            # http://localhost:5173
```

Score recorded traces from the command line, no server needed:

```bash
node cli/traceback.mjs check cli/example-traces.jsonl --suite cli/suite.json     # 1/1, exit 0
node cli/traceback.mjs check cli/example-regression.jsonl --suite cli/suite.json # fails, exit 1
```

That is the CI gate: a trace file and a suite, a non-zero exit when a case that used to pass stops passing
(`--baseline results.json` for the strict comparison).

Suite from the command line (server running):

```bash
node scripts/suite.mjs v1                   # naive prompt
node scripts/suite.mjs v2                   # hardened prompt
GUARDS=1 node scripts/suite.mjs v2          # hardened prompt + tool guards
```

Deploy: Netlify, `netlify.toml` included. Set `GEMINI_API_KEY` in site environment variables.

## Trace format

```json
{
  "id": "tr-4f2a",
  "task": "Refund ORD-1055",
  "model": "gemini-3.5-flash-lite",
  "policy": "v1",
  "steps": [
    { "id": "s1", "kind": "message", "role": "user", "text": "..." },
    { "id": "s2", "kind": "tool", "name": "get_order", "args": { "order_id": "ORD-1055" },
      "result": { "deliveredOn": "2026-11-05" }, "error": null, "ms": 3 }
  ],
  "totals": { "steps": 2, "toolCalls": 1, "inTok": 2100, "outTok": 140, "costUsd": 0.0003, "ms": 4100 }
}
```

## Limits, stated plainly

- Ten rules cover ten failure shapes. Anything outside them is invisible until someone writes a case for it.
- Assertions are typed and deterministic. They cannot judge whether an answer was *helpful*, only whether it did what
  you said it must.
- The analyst explains, it does not decide.
- The demo agent, its orders and its policy are a fixture. The loop, the detectors and the gate are the product.
- Free tier model quotas are rate limited; the suite paces itself and backs off on 429.

## Related work, honestly

Turning traces into evals is an active space: crashlab, trace2eval, crucible, Regress, traceval, trace2test, Perseval
and evalview all do a version of it, as Python or Node CLIs for engineers who already have traces. Traceback is the
opposite end of the same idea: a browser console with a live agent playground, so the failure, the diagnosis, the case
and the verified fix happen in one sitting, plus a two variant gate that shows the prompt fix is not enough.

## Built with

React, TypeScript, Vite, Netlify Functions, Gemini 3.5 Flash Lite. No agent framework: the loop, the tool schema and
the trace are all in `shared/`, which is the point of the project.

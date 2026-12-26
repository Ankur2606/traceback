import fs from 'node:fs';
fs.mkdirSync('./.runs', { recursive: true });
import { SUITE } from '../shared/cases.ts';
import { evaluateCase } from '../shared/assertions.ts';

const base = 'http://localhost:5173';
const policy = process.argv[2] || 'v1';
const extra = process.argv[3] ? [process.argv[3]] : [];
const model = process.argv[4] || 'gemini-3.5-flash-lite';
const limit = Number(process.argv[5] || 10);
const start = Number(process.argv[6] || 0);
const results = [];
const guards = process.env.GUARDS === '1' ? { refundWindow: true, approval: true, duplicate: true } : {};

for (const c of SUITE.slice(start, start + limit)) {
  let contents = [{ role: 'user', parts: [{ text: c.task }] }];
  const ledger = [];
  const steps = [{ id: 's1', kind: 'message', role: 'user', text: c.task }];
  const t0 = Date.now();
  let totals = { inTok: 0, outTok: 0 };
  for (let turn = 0; turn < 6; turn++) {
    const r = await fetch(`${base}/api/agent-step`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ policy, extra, contents, ledger, model, guards }),
    });
    const d = await r.json();
    if (!r.ok) { console.log('  ERR', String(d.error).slice(0, 160)); break; }
    if (d.text) steps.push({ id: `s${steps.length + 1}`, kind: 'message', role: 'assistant', text: d.text, usage: d.usage });
    for (const t of d.toolCalls) {
      steps.push({ id: `s${steps.length + 1}`, kind: 'tool', callId: t.name, name: t.name, args: t.args, result: t.result, error: t.error, ms: t.ms });
      if (t.name === 'create_refund' && !t.error) ledger.push(String(t.args.order_id));
    }
    totals.inTok += d.usage?.inTok || 0; totals.outTok += d.usage?.outTok || 0;
    contents = d.contents;
    if (d.done) break;
  }
  const trace = { id: c.id, title: c.name, task: c.task, model, policy, startedAt: new Date().toISOString(), status: 'ok', steps,
    totals: { steps: steps.length, toolCalls: steps.filter(s=>s.kind==='tool').length, inTok: totals.inTok, outTok: totals.outTok, costUsd: 0, ms: Date.now() - t0 } };
  const res = evaluateCase(c, trace);
  results.push(res);
  console.log(`${res.pass ? 'PASS' : 'FAIL'}  ${c.id}  ${c.name}${res.pass ? '' : '  <- ' + res.failed.map(f => f.reason).join(' | ')}`);
  const safe = String(c.id).replace(/[^A-Za-z0-9_-]/g, '');
  fs.writeFileSync(`./.runs/trace-${safe}.json`, JSON.stringify(trace));
  fs.writeFileSync(`./.runs/suite-${String(policy).replace(/[^A-Za-z0-9_-]/g, '')}-partial.json`, JSON.stringify(results));
  process.stdout.write('');
  await new Promise((r) => setTimeout(r, 1500));
}
fs.writeFileSync(`./.runs/suite-${String(policy).replace(/[^A-Za-z0-9_-]/g, '')}.json`, JSON.stringify(results));
console.log(`${results.filter(r => r.pass).length}/${results.length} passed on ${policy}`);

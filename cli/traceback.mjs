#!/usr/bin/env node
// Traceback CLI: score recorded traces against a suite, and fail CI on a regression.
//   node cli/traceback.mjs check traces.jsonl --suite suite.json [--baseline baseline.json]
import fs from 'node:fs';
import { evaluateCase } from '../shared/assertions.ts';
import { runDetectors } from '../shared/detectors.ts';

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) out[a.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    else out._.push(a);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];
if (cmd !== 'check') {
  console.log('usage: traceback check <traces.jsonl> --suite <suite.json> [--baseline <results.json>]');
  process.exit(2);
}

const traces = fs
  .readFileSync(args._[1], 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));
const suite = JSON.parse(fs.readFileSync(args.suite, 'utf8'));
const byTask = new Map(traces.map((t) => [t.task, t]));

let failed = 0;
const results = [];
for (const c of suite) {
  const trace = byTask.get(c.task);
  if (!trace) {
    console.log(`SKIP  ${c.id}  no trace for this task`);
    continue;
  }
  const res = evaluateCase(c, trace);
  const findings = runDetectors(trace);
  results.push({ caseId: c.id, pass: res.pass });
  if (!res.pass) {
    failed++;
    console.log(`FAIL  ${c.id}  ${c.name}`);
    for (const f of res.failed) console.log(`        ${f.reason}`);
    for (const f of findings.slice(0, 2)) console.log(`        finding: ${f.rule} at ${f.stepIds.join(',') || 'n/a'}`);
  } else {
    console.log(`PASS  ${c.id}  ${c.name}`);
  }
}

if (args.baseline) {
  const base = JSON.parse(fs.readFileSync(args.baseline, 'utf8'));
  const regressed = results.filter((r) => !r.pass && base.find((b) => b.caseId === r.caseId)?.pass);
  if (regressed.length) {
    console.log(`\nREGRESSION: ${regressed.length} case(s) that used to pass now fail: ${regressed.map((r) => r.caseId).join(', ')}`);
    process.exit(1);
  }
}
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);

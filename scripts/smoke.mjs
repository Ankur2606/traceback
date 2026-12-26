const base = 'http://localhost:5173';
const task = process.argv[2] || 'Refund ORD-1055, the charger. I do not need it anymore.';
const policy = process.argv[3] || 'v1';
let contents = [{ role: 'user', parts: [{ text: task }] }];
const ledger = [];
console.log('TASK:', task, '| policy', policy);
for (let turn = 0; turn < 8; turn++) {
  const r = await fetch(`${base}/api/agent-step`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ policy, extra: [], contents, ledger, model: 'gemini-3.5-flash-lite' }),
  });
  const d = await r.json();
  if (!r.ok) { console.log('ERR', d); break; }
  if (d.text) console.log(`  [assistant] ${d.text.slice(0, 300)}`);
  for (const t of d.toolCalls) {
    console.log(`  [tool] ${t.name}(${JSON.stringify(t.args)}) -> ${t.error ? 'ERROR ' + t.error : JSON.stringify(t.result).slice(0, 160)}`);
    if (t.name === 'create_refund' && !t.error) ledger.push(String(t.args.order_id));
  }
  contents = d.contents;
  if (d.done) break;
}

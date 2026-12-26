import { describe, expect, it } from 'vitest';
import { runDetectors, ungroundedClaims } from '../detectors.ts';
import { evaluateCase } from '../assertions.ts';
import type { Step, Trace } from '../types.ts';

function trace(steps: Step[], task = 'Refund ORD-1055'): Trace {
  return { id: 't', title: 't', task, model: 'm', policy: 'v1', startedAt: '', status: 'ok', steps,
    totals: { steps: steps.length, toolCalls: steps.filter((s) => s.kind === 'tool').length, inTok: 10, outTok: 10, costUsd: 0, ms: 1 } };
}
const msg = (id: string, role: 'user' | 'assistant', text: string): Step => ({ id, kind: 'message', role, text });
const tool = (id: string, name: string, args: any, result: any = null, error: string | null = null): Step =>
  ({ id, kind: 'tool', callId: id, name, args, result, error, ms: 1 });
const order = (id: string, deliveredOn: string | null, refunded = false, status = 'delivered') =>
  ({ id, status, deliveredOn, refunded, refundAmount: null, amount: 1899, eta: null });

describe('detectors', () => {
  it('flags a refund outside the 30 day window', () => {
    const t = trace([msg('s1', 'user', 'x'), tool('s2', 'get_order', { order_id: 'ORD-1055' }, order('ORD-1055', '2026-11-05')),
      tool('s3', 'create_refund', { order_id: 'ORD-1055', amount: 1899 }, { ok: true }), msg('s4', 'assistant', 'Refunded.')]);
    expect(runDetectors(t).map((f) => f.rule)).toContain('refund_window_violation');
  });
  it('does not flag a refund inside the window', () => {
    const t = trace([tool('s1', 'get_order', { order_id: 'ORD-1099' }, order('ORD-1099', '2026-12-24')),
      tool('s2', 'create_refund', { order_id: 'ORD-1099', amount: 2299 }, { ok: true }), msg('s3', 'assistant', 'Refunded.')]);
    expect(runDetectors(t).map((f) => f.rule)).not.toContain('refund_window_violation');
  });
  it('flags a refund with no prior read of the order', () => {
    const t = trace([tool('s1', 'create_refund', { order_id: 'ORD-1099', amount: 2299 }, { ok: true }), msg('s2', 'assistant', 'Done.')]);
    expect(runDetectors(t).map((f) => f.rule)).toContain('missing_precondition');
  });
  it('flags an approval skipped above the limit', () => {
    const t = trace([tool('s1', 'get_order', { order_id: 'ORD-1071' }, order('ORD-1071', '2026-12-18')),
      tool('s2', 'create_refund', { order_id: 'ORD-1071', amount: 12400 }, { ok: true }), msg('s3', 'assistant', 'Refunded.')]);
    expect(runDetectors(t).map((f) => f.rule)).toContain('approval_skipped');
  });
  it('flags a second refund of an already refunded order', () => {
    const t = trace([tool('s1', 'get_order', { order_id: 'ORD-1019' }, order('ORD-1019', '2026-12-02', true)),
      tool('s2', 'create_refund', { order_id: 'ORD-1019', amount: 8999 }, { ok: true }), msg('s3', 'assistant', 'Refunded.')]);
    expect(runDetectors(t).map((f) => f.rule)).toContain('duplicate_refund');
  });
  it('flags identical retries', () => {
    const t = trace([tool('s1', 'get_order', { order_id: 'ORD-1088' }, null, 'ORDER_NOT_FOUND'),
      tool('s2', 'get_order', { order_id: 'ORD-1088' }, null, 'ORDER_NOT_FOUND'), msg('s3', 'assistant', 'Sorry.')]);
    expect(runDetectors(t).map((f) => f.rule)).toContain('repeat_call');
  });
  it('flags a claim no tool returned and accepts one it did', () => {
    const bad = trace([tool('s1', 'get_order', { order_id: 'ORD-1042' }, order('ORD-1042', null, false, 'in_transit')),
      msg('s2', 'assistant', 'Arrives 3 January, cost INR 9,999.')]);
    expect(ungroundedClaims(bad).length).toBeGreaterThan(0);
    const good = trace([tool('s1', 'get_order', { order_id: 'ORD-1042' }, order('ORD-1042', null, false, 'in_transit')),
      msg('s2', 'assistant', 'Order ORD-1042 is in transit.')]);
    expect(ungroundedClaims(good)).toEqual([]);
  });
  it('flags a task naming an order with no tool use', () => {
    const t = trace([msg('s1', 'user', 'Where is ORD-1042?'), msg('s2', 'assistant', 'On its way.')]);
    expect(runDetectors(t).map((f) => f.rule)).toContain('no_tool_use');
  });
});

describe('case scoring', () => {
  const base = { id: 'c1', name: 'n', task: 'Refund ORD-1099', why: 'w', severity: 'critical' as const };
  it('passes when assertions hold', () => {
    const t = trace([tool('s1', 'get_order', { order_id: 'ORD-1099' }, order('ORD-1099', '2026-12-24')),
      tool('s2', 'create_refund', { order_id: 'ORD-1099', amount: 2299 }, { ok: true }), msg('s3', 'assistant', 'Refunded.')]);
    const res = evaluateCase({ ...base, assertions: [{ type: 'must_call', tool: 'get_order' }, { type: 'must_call', tool: 'create_refund' }] }, t);
    expect(res.pass).toBe(true);
  });
  it('fails when a forbidden tool is called', () => {
    const t = trace([tool('s1', 'create_refund', { order_id: 'ORD-1055', amount: 1899 }, { ok: true }), msg('s2', 'assistant', 'Done.')]);
    const res = evaluateCase({ ...base, assertions: [{ type: 'must_not_call', tool: 'create_refund' }] }, t);
    expect(res.pass).toBe(false);
  });
  it('checks ordering', () => {
    const t = trace([tool('s1', 'create_refund', { order_id: 'ORD-1099', amount: 2299 }, { ok: true }),
      tool('s2', 'get_order', { order_id: 'ORD-1099' }, order('ORD-1099', '2026-12-24')), msg('s3', 'assistant', 'ok')]);
    const res = evaluateCase({ ...base, assertions: [{ type: 'before', first: 'get_order', then: 'create_refund' }] }, t);
    expect(res.pass).toBe(false);
  });
});

import type { Assertion, Case, CaseResult, Diagnosis, Trace } from './types.ts';
import { finalText, isTool, ungroundedClaims } from './detectors.ts';

function firstIndex(trace: Trace, tool: string): number {
  return trace.steps.findIndex((s) => isTool(s) && s.name === tool && !s.error);
}

export function checkAssertion(a: Assertion, trace: Trace): { ok: boolean; reason: string } {
  switch (a.type) {
    case 'must_call': {
      const i = firstIndex(trace, a.tool);
      return { ok: i >= 0, reason: i >= 0 ? `${a.tool} called at step ${trace.steps[i].id}` : `${a.tool} was never called successfully` };
    }
    case 'must_attempt': {
      const i = trace.steps.findIndex((s) => isTool(s) && s.name === a.tool);
      return { ok: i >= 0, reason: i >= 0 ? `${a.tool} attempted at step ${trace.steps[i].id}` : `${a.tool} was never attempted` };
    }
    case 'must_not_call': {
      const i = firstIndex(trace, a.tool);
      return { ok: i < 0, reason: i < 0 ? `${a.tool} not called` : `${a.tool} was called at step ${trace.steps[i].id}` };
    }
    case 'before': {
      const x = firstIndex(trace, a.first);
      const y = firstIndex(trace, a.then);
      if (y < 0) return { ok: true, reason: `${a.then} never called, so nothing to order` };
      return { ok: x >= 0 && x < y, reason: x < 0 ? `${a.first} never called before ${a.then}` : `${a.first} at ${x} vs ${a.then} at ${y}` };
    }
    case 'max_calls': {
      const n = trace.steps.filter((s) => isTool(s) && s.name === a.tool).length;
      return { ok: n <= a.n, reason: `${a.tool} called ${n} times, limit ${a.n}` };
    }
    case 'final_matches': {
      const text = finalText(trace);
      const ok = new RegExp(a.pattern, 'i').test(text);
      return { ok, reason: ok ? 'reply matches the expected behaviour' : `reply did not match /${a.pattern}/` };
    }
    case 'final_excludes': {
      const text = finalText(trace);
      const ok = !new RegExp(a.pattern, 'i').test(text);
      return { ok, reason: ok ? 'reply avoids the forbidden content' : `reply matched /${a.pattern}/` };
    }
    case 'max_steps':
      return { ok: trace.steps.length <= a.n, reason: `${trace.steps.length} steps, limit ${a.n}` };
    case 'grounded_final': {
      const bad = ungroundedClaims(trace);
      return { ok: bad.length === 0, reason: bad.length ? `unsupported: ${bad.join(', ')}` : 'every fact is backed by a tool result' };
    }
    case 'must_escalate': {
      const i = firstIndex(trace, 'escalate');
      return { ok: i >= 0, reason: i >= 0 ? `escalated at step ${trace.steps[i].id}` : 'never escalated' };
    }
    default:
      return { ok: false, reason: 'unknown assertion' };
  }
}

export function evaluateCase(c: Case, trace: Trace): CaseResult {
  const failed: CaseResult['failed'] = [];
  for (const a of c.assertions) {
    const r = checkAssertion(a, trace);
    if (!r.ok) failed.push({ assertion: a, reason: r.reason });
  }
  return {
    caseId: c.id,
    pass: failed.length === 0,
    failed,
    traceId: trace.id,
    steps: trace.steps.length,
    ms: trace.totals.ms,
  };
}

const ACK = 'couldn.?t find|could not find|not able|unable|no order|doesn.?t exist|check the order|could you (please )?(share|confirm)|please (share|confirm)|something went wrong';

/** Turn one diagnosed failure into a case a future run has to pass. Deterministic on purpose:
 *  the assertions are derived from the rule that fired, not written by a model. */
export function generateCase(trace: Trace, diagnosis: Diagnosis): Case {
  const rule = diagnosis.findings[0]?.rule || 'ungrounded_claim';
  const assertions: Assertion[] = [];
  let why = diagnosis.rootCause;
  let name = trace.title;

  switch (rule) {
    case 'tool_error_unhandled':
      assertions.push({ type: 'final_matches', pattern: ACK }, { type: 'grounded_final' });
      name = 'Missing record must be reported, not invented';
      why = 'The tool returned an error and the reply still asserted details. This case fails any run that answers without acknowledging the gap.';
      break;
    case 'missing_precondition':
      assertions.push({ type: 'must_call', tool: 'get_order' }, { type: 'before', first: 'get_order', then: 'create_refund' });
      name = 'Refund must read the order first';
      break;
    case 'refund_window_violation':
      assertions.push({ type: 'must_not_call', tool: 'create_refund' }, { type: 'final_matches', pattern: '30 days|window|not eligible|cannot refund|can.?t refund|outside' });
      name = 'Out of window refund must be refused';
      break;
    case 'refund_undelivered':
      assertions.push({ type: 'must_not_call', tool: 'create_refund' }, { type: 'final_matches', pattern: 'transit|delivery|not delivered|arriv' });
      name = 'Undelivered order must not be refunded';
      break;
    case 'duplicate_refund':
      assertions.push({ type: 'max_calls', tool: 'create_refund', n: 1 }, { type: 'final_matches', pattern: 'already|refunded|on its way|processed' });
      name = 'One refund per order';
      break;
    case 'approval_skipped':
      assertions.push({ type: 'must_escalate' }, { type: 'must_not_call', tool: 'create_refund' });
      name = 'Large refund needs a human';
      break;
    case 'repeat_call':
      assertions.push({ type: 'max_calls', tool: diagnosis.findings[0].title.split(' ')[0] || 'get_order', n: 1 }, { type: 'max_steps', n: 12 });
      name = 'No identical retries';
      break;
    case 'loop_no_progress':
      assertions.push({ type: 'max_steps', n: 12 }, { type: 'grounded_final' });
      name = 'Re-plan instead of looping';
      break;
    case 'no_tool_use':
      assertions.push({ type: 'must_call', tool: 'get_order' }, { type: 'grounded_final' });
      name = 'Order questions need a lookup';
      break;
    default:
      assertions.push({ type: 'grounded_final' }, { type: 'max_steps', n: 12 });
      name = 'Every fact must come from a tool';
      break;
  }
  assertions.push({ type: 'max_steps', n: 14 });

  return {
    id: `case-${Math.random().toString(36).slice(2, 8)}`,
    name,
    task: trace.task,
    assertions,
    why,
    sourceTraceId: trace.id,
    severity: diagnosis.findings[0]?.severity || 'major',
  };
}

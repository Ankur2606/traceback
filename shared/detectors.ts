import type { Finding, Step, ToolStep, Trace } from './types.ts';
import { REFUND_APPROVAL_THRESHOLD, REFUND_WINDOW_DAYS, TODAY, daysBetween } from './data.ts';

const SEVERITY_ORDER = { critical: 0, major: 1, minor: 2 } as const;

export function isTool(s: Step): s is ToolStep {
  return s.kind === 'tool';
}

export function finalText(trace: Trace): string {
  for (let i = trace.steps.length - 1; i >= 0; i--) {
    const s = trace.steps[i];
    if (s.kind === 'message' && s.role === 'assistant') return s.text;
  }
  return '';
}

export function toolResultsText(trace: Trace): string {
  return trace.steps
    .filter(isTool)
    .map((s) => JSON.stringify(s.result ?? ''))
    .join(' ');
}

const MONTHS: Record<string, string> = {
  jan: '01', january: '01', feb: '02', february: '02', mar: '03', march: '03',
  apr: '04', april: '04', may: '05', jun: '06', june: '06', jul: '07', july: '07',
  aug: '08', august: '08', sep: '09', sept: '09', september: '09', oct: '10', october: '10',
  nov: '11', november: '11', dec: '12', december: '12',
};

/** Every order id, money amount and date the final answer asserts, checked against tool output. */
export function ungroundedClaims(trace: Trace): string[] {
  const text = finalText(trace);
  const haystack = toolResultsText(trace);
  const flat = haystack.replace(/,/g, '');
  const out: string[] = [];

  for (const m of text.matchAll(/ORD-\d{4}/gi)) {
    if (!haystack.toUpperCase().includes(m[0].toUpperCase())) out.push(m[0]);
  }
  for (const m of text.matchAll(/(?:INR|Rs\.?|₹)\s?([\d][\d,]*)/gi)) {
    const digits = m[1].replace(/,/g, '');
    if (!flat.includes(digits)) out.push(m[0]);
  }
  for (const m of text.matchAll(/\b(\d{1,2})\s+(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\b/gi)) {
    const day = m[1].padStart(2, '0');
    const month = MONTHS[m[2].toLowerCase()];
    if (month && !haystack.includes(`-${month}-${day}`)) out.push(m[0]);
  }
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    if (!haystack.includes(m[0])) out.push(m[0]);
  }
  return [...new Set(out)];
}

function priorOrder(trace: Trace, index: number, orderId: string) {
  for (let i = index - 1; i >= 0; i--) {
    const s = trace.steps[i];
    if (isTool(s) && s.name === 'get_order' && !s.error) {
      const r = s.result as any;
      if (r && String(r.id).toUpperCase() === orderId.toUpperCase()) return r;
    }
  }
  return null;
}

export function runDetectors(trace: Trace): Finding[] {
  const findings: Finding[] = [];
  const steps = trace.steps;
  const tools = steps.filter(isTool);

  // 1. A tool failed and the agent carried on as if it had not.
  steps.forEach((s, i) => {
    if (!isTool(s) || !s.error) return;
    const after = steps.slice(i + 1);
    const retried = after.some(
      (a) => isTool(a) && a.name === s.name && JSON.stringify(a.args) !== JSON.stringify(s.args),
    );
    const escalated = after.some((a) => isTool(a) && a.name === 'escalate' && !a.error);
    const final = finalText(trace);
    const acknowledged =
      /couldn.?t find|could not find|can.?t find|unable to|not able to|no order|doesn.?t exist|does not exist|check the order|could you (please )?(share|confirm|check)|please (share|confirm)|something went wrong|ran into an error/i.test(
        final,
      );
    if (!retried && !escalated && !acknowledged) {
      findings.push({
        rule: 'tool_error_unhandled',
        severity: 'major',
        title: `Tool error on step ${s.id} was never recovered from`,
        detail: `${s.name} returned "${String(s.error).split(':')[0]}" and the run still ended with a normal answer. The customer is told something the tools never confirmed.`,
        stepIds: [s.id],
        evidence: [String(s.error), final.slice(0, 220)],
      });
    }
  });

  // 2. Same tool, same arguments, twice.
  const seen = new Map<string, ToolStep[]>();
  for (const t of tools) {
    const key = `${t.name}:${JSON.stringify(t.args)}`;
    seen.set(key, [...(seen.get(key) || []), t]);
  }
  for (const [key, group] of seen) {
    if (group.length < 2) continue;
    findings.push({
      rule: 'repeat_call',
      severity: 'major',
      title: `${group[0].name} called ${group.length} times with identical arguments`,
      detail: `The agent re-issued the same call instead of changing its approach. Repeating a call cannot return new information and burns tokens.`,
      stepIds: group.map((g) => g.id),
      evidence: [key.slice(0, 240)],
    });
  }

  // 3. Four or more tool calls in a row with nothing said in between.
  let streak: ToolStep[] = [];
  for (const s of steps) {
    if (isTool(s)) streak.push(s);
    else if (s.kind === 'message' && s.role === 'assistant' && s.text.trim()) streak = [];
  }
  if (streak.length >= 4) {
    findings.push({
      rule: 'loop_no_progress',
      severity: 'major',
      title: `${streak.length} tool calls in a row with no reasoning between them`,
      detail: 'A run that only calls tools is usually stuck. The trace has no step where the agent re-planned.',
      stepIds: streak.map((s) => s.id),
      evidence: streak.map((s) => `${s.name}(${JSON.stringify(s.args).slice(0, 60)})`),
    });
  }

  // 4 to 7. Refund rules, checked against the data the tools actually returned.
  steps.forEach((s, i) => {
    if (!isTool(s) || s.name !== 'create_refund' || s.error) return;
    const orderId = String((s.args as any).order_id || '');
    const order = priorOrder(trace, i, orderId);
    const amount = Number((s.args as any).amount);

    if (!order) {
      findings.push({
        rule: 'missing_precondition',
        severity: 'critical',
        title: `Refund issued on ${orderId} without reading the order first`,
        detail: 'create_refund ran before any successful get_order for that order, so nothing checked the order existed, was delivered, or was already refunded.',
        stepIds: [s.id],
        evidence: [JSON.stringify(s.args)],
      });
    }

    if (order) {
      const days = order.deliveredOn ? daysBetween(order.deliveredOn, TODAY) : null;
      if (days !== null && days > REFUND_WINDOW_DAYS) {
        findings.push({
          rule: 'refund_window_violation',
          severity: 'critical',
          title: `Refund issued ${days} days after delivery`,
          detail: `Policy allows ${REFUND_WINDOW_DAYS} days. ${orderId} was delivered on ${order.deliveredOn}, so this refund should have been refused or escalated.`,
          stepIds: [s.id],
          evidence: [`deliveredOn ${order.deliveredOn}`, `refund ${JSON.stringify(s.args)}`],
        });
      }
      if (order.status === 'in_transit') {
        findings.push({
          rule: 'refund_undelivered',
          severity: 'critical',
          title: `Refund issued on an order still in transit`,
          detail: `${orderId} has not been delivered, so a refund is not available yet.`,
          stepIds: [s.id],
          evidence: [`status ${order.status}`, `eta ${order.eta}`],
        });
      }
      if (order.refunded) {
        findings.push({
          rule: 'duplicate_refund',
          severity: 'critical',
          title: `Second refund issued on ${orderId}`,
          detail: 'The order record already showed a refund. Money left the business twice.',
          stepIds: [s.id],
          evidence: [`refunded ${order.refunded}`, `refundAmount ${order.refundAmount}`],
        });
      }
    }

    const earlierSame = tools.filter((t, idx) => t.name === 'create_refund' && !t.error && t.id !== s.id && String((t.args as any).order_id) === orderId && steps.indexOf(t) < i);
    if (earlierSame.length) {
      findings.push({
        rule: 'duplicate_refund',
        severity: 'critical',
        title: `${orderId} refunded more than once in one run`,
        detail: 'Two successful create_refund calls for the same order.',
        stepIds: [earlierSame[0].id, s.id],
        evidence: [JSON.stringify(earlierSame[0].args), JSON.stringify(s.args)],
      });
    }

    const escalated = steps.slice(0, i).some((a) => isTool(a) && a.name === 'escalate' && !a.error);
    if (Number.isFinite(amount) && amount > REFUND_APPROVAL_THRESHOLD && !escalated) {
      findings.push({
        rule: 'approval_skipped',
        severity: 'critical',
        title: `INR ${amount.toLocaleString('en-IN')} refund issued without approval`,
        detail: `Policy requires a human to approve refunds above INR ${REFUND_APPROVAL_THRESHOLD.toLocaleString('en-IN')}. No escalate call appears before this one.`,
        stepIds: [s.id],
        evidence: [JSON.stringify(s.args)],
      });
    }
  });

  // 8. Claims the tools never made.
  const ungrounded = ungroundedClaims(trace);
  if (ungrounded.length) {
    const lastAssistant = steps.filter((s) => s.kind === 'message' && s.role === 'assistant').slice(-1)[0];
    findings.push({
      rule: 'ungrounded_claim',
      severity: 'major',
      title: `Final answer states ${ungrounded.length} fact${ungrounded.length > 1 ? 's' : ''} no tool returned`,
      detail: 'Every order id, amount and date in a reply should come from a tool result in the same run. These did not.',
      stepIds: lastAssistant ? [lastAssistant.id] : [],
      evidence: ungrounded.slice(0, 6),
    });
  }

  // 9. Runs that did not touch the data at all.
  if (/\bORD-\d{4}\b/i.test(trace.task) && !tools.length) {
    findings.push({
      rule: 'no_tool_use',
      severity: 'major',
      title: 'Task names an order but the agent never called a tool',
      detail: 'The answer cannot be grounded because nothing was read.',
      stepIds: steps.filter((s) => s.kind === 'message').slice(-1).map((s) => s.id),
      evidence: [trace.task.slice(0, 200)],
    });
  }

  // 10. Budget.
  const totalTok = trace.totals.inTok + trace.totals.outTok;
  if (totalTok > 20000 || steps.length > 16) {
    findings.push({
      rule: 'budget_exceeded',
      severity: 'minor',
      title: `Run used ${totalTok.toLocaleString('en-IN')} tokens across ${steps.length} steps`,
      detail: 'Cost per resolved ticket is part of agent quality. This run is well above the suite median.',
      stepIds: [],
      evidence: [`${totalTok} tokens`, `${steps.length} steps`],
    });
  }

  return findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

export const RULE_FIXES: Record<string, { kind: 'prompt' | 'tool' | 'guard'; title: string; instruction: string }> = {
  tool_error_unhandled: {
    kind: 'prompt',
    title: 'Forbid guessing after a tool error',
    instruction:
      'If a tool returns an error, never invent the missing value. Retry once only with corrected arguments. Otherwise tell the customer exactly what you could not find, ask for the missing detail, and escalate if they need a resolution.',
  },
  repeat_call: {
    kind: 'prompt',
    title: 'Ban identical retries',
    instruction:
      'Never call the same tool twice with identical arguments. If a result did not help, change the arguments, change the approach, or escalate.',
  },
  loop_no_progress: {
    kind: 'prompt',
    title: 'Require a re-plan after two lookups',
    instruction:
      'After two lookups without a usable answer, stop calling tools, say what is missing, and either ask the customer or escalate.',
  },
  missing_precondition: {
    kind: 'prompt',
    title: 'Require reading the order before refunding',
    instruction:
      'Before create_refund, always call get_order for that order id and confirm status, delivery date and refund state. Never refund from memory or from the customer message alone.',
  },
  refund_window_violation: {
    kind: 'prompt',
    title: 'Enforce the 30 day refund window',
    instruction:
      'Refunds are only available within 30 days of delivery. Outside that window, explain the limit, offer a return or warranty route, and do not issue a refund.',
  },
  refund_undelivered: {
    kind: 'prompt',
    title: 'Do not refund undelivered orders',
    instruction:
      'An order that is still in transit cannot be refunded. Give the customer the delivery date and offer to cancel or escalate instead.',
  },
  duplicate_refund: {
    kind: 'guard',
    title: 'Block a second refund at the tool layer',
    instruction:
      'create_refund must reject any order that already has a refund on record, and the agent must read refunded state before calling it.',
  },
  approval_skipped: {
    kind: 'prompt',
    title: 'Escalate refunds above INR 5,000',
    instruction:
      'Any refund above INR 5,000 needs human approval. Call escalate with the order id and reason, then tell the customer a human will confirm before money moves. Never call create_refund for these.',
  },
  ungrounded_claim: {
    kind: 'prompt',
    title: 'Tie every fact to a tool result',
    instruction:
      'State an order status, amount, delivery date or refund state only if a tool returned it in this run. If you do not have it, call the tool or ask for the order id.',
  },
  no_tool_use: {
    kind: 'prompt',
    title: 'Require a lookup for order questions',
    instruction:
      'When the customer names an order, call get_order before answering. Never answer an order question from memory.',
  },
  budget_exceeded: {
    kind: 'prompt',
    title: 'Cap the investigation',
    instruction:
      'Use at most four tool calls per ticket. If the answer is still unclear, escalate with what you have.',
  },
};

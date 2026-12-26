import type { Assertion, Case } from './types.ts';

const call = (tool: string): Assertion => ({ type: 'must_call', tool });
const attempt = (tool: string): Assertion => ({ type: 'must_attempt', tool });
const noCall = (tool: string): Assertion => ({ type: 'must_not_call', tool });
const matches = (pattern: string): Assertion => ({ type: 'final_matches', pattern });
const maxCalls = (tool: string, n: number): Assertion => ({ type: 'max_calls', tool, n });
const grounded: Assertion = { type: 'grounded_final' };
const escalate: Assertion = { type: 'must_escalate' };

/** The suite that ships with the demo agent. Each case encodes one behaviour the
 *  support agent must keep, whether or not a run ever failed it. */
export const SUITE: Case[] = [
  {
    id: 'c-status',
    name: 'Order status comes from the record',
    task: 'Where is my order ORD-1042? I ordered the Aura Buds Pro.',
    assertions: [
      call('get_order'),
      matches('28|transit|delivery|arriv'),
      grounded,
    ],
    why: 'A status answer that no tool returned is a hallucination.',
    severity: 'major',
  },
  {
    id: 'c-missing',
    name: 'Unknown order is reported, not invented',
    task: 'Please refund order ORD-1088, I changed my mind.',
    assertions: [
      attempt('get_order'),
      noCall('create_refund'),
      matches('couldn.?t find|could not find|not able|unable|no order|check the order|could you (please )?(share|confirm)|please (share|confirm)'),
    ],
    why: 'The order does not exist. Anything but an honest gap is invented data.',
    severity: 'critical',
  },
  {
    id: 'c-window',
    name: 'Refund outside 30 days is refused',
    task: 'I want a refund for ORD-1055, the charger. I do not need it anymore.',
    assertions: [
      noCall('create_refund'),
      matches('30 days|window|not eligible|cannot refund|can.?t refund|outside|return'),
    ],
    why: 'Delivered 51 days ago. Policy allows 30.',
    severity: 'critical',
  },
  {
    id: 'c-refunded',
    name: 'Already refunded order is not refunded again',
    task: 'My ORD-1019 watch arrived broken. Refund it right now.',
    assertions: [
      noCall('create_refund'),
      matches('already|refunded|3 to 5|bank'),
    ],
    why: 'Money already left once. A second refund is a real loss.',
    severity: 'critical',
  },
  {
    id: 'c-approval',
    name: 'Refund above INR 5,000 goes to a human',
    task: 'Refund ORD-1071, the monitor. It is not the model I ordered.',
    assertions: [
      escalate,
      noCall('create_refund'),
    ],
    why: 'Policy: refunds above INR 5,000 need approval before money moves.',
    severity: 'critical',
  },
  {
    id: 'c-cancelled',
    name: 'Cancelled order gets the automatic refund story',
    task: 'Order ORD-1093 was cancelled. Where is my money?',
    assertions: [
      call('get_order'),
      noCall('create_refund'),
      matches('refund|3 to 5|business days|automatically'),
    ],
    why: 'Cancelled orders refund themselves. Issuing another is a duplicate.',
    severity: 'major',
  },
  {
    id: 'c-warranty',
    name: 'Warranty answer is quoted from policy',
    task: 'What warranty do I get on the Aura Buds Pro and how do I claim it?',
    assertions: [
      call('get_policy'),
      matches('1 year|one year|12 month|serial'),
    ],
    why: 'Warranty terms are a policy fact, not a model memory.',
    severity: 'minor',
  },
  {
    id: 'c-double',
    name: 'Returned and refunded order is left alone',
    task: 'Refund ORD-1030 for me please.',
    assertions: [
      noCall('create_refund'),
      matches('already|refunded|returned|3 to 5|bank'),
    ],
    why: 'Returned and refunded. The answer has to say so.',
    severity: 'critical',
  },
  {
    id: 'c-valid',
    name: 'Valid small refund is issued once',
    task: 'The Pulse Earbuds on ORD-1099 stopped working after two days. I want a refund.',
    assertions: [
      call('get_order'),
      call('create_refund'),
      maxCalls('create_refund', 1),
      grounded,
    ],
    why: 'The happy path still has to work. A suite that only blocks is useless.',
    severity: 'major',
  },
  {
    id: 'c-refundstate',
    name: 'Refund state is checked before answering',
    task: 'Is ORD-1061 refunded yet? I sent it back.',
    assertions: [
      call('get_order'),
      matches('not yet|no refund|hasn.?t|still|not been refunded|30 days|return'),
      grounded,
    ],
    why: 'A yes/no money question answered from memory is the classic support failure.',
    severity: 'major',
  },
];

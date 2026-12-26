// Core trace model. One trace = one agent run, flattened into ordered steps so
// detectors can reason about what happened without walking a nested tree.

export type Usage = { inTok: number; outTok: number; ms: number };

export type MessageStep = {
  id: string;
  kind: 'message';
  role: 'user' | 'assistant';
  text: string;
  usage?: Usage;
};

export type ToolStep = {
  id: string;
  kind: 'tool';
  callId: string;
  name: string;
  args: Record<string, unknown>;
  result?: unknown;
  error?: string | null;
  ms: number;
};

export type Step = MessageStep | ToolStep;

export type Totals = {
  steps: number;
  toolCalls: number;
  inTok: number;
  outTok: number;
  costUsd: number;
  ms: number;
};

export type Trace = {
  id: string;
  title: string;
  task: string;
  model: string;
  policy: string; // 'v1' | 'v2' | 'v2+custom...'
  startedAt: string;
  status: 'ok' | 'failed' | 'running';
  steps: Step[];
  totals: Totals;
  notes?: string;
};

export type Severity = 'critical' | 'major' | 'minor';

export type Finding = {
  rule: string;
  severity: Severity;
  title: string;
  detail: string;
  stepIds: string[];
  evidence: string[];
};

export type Fix = {
  kind: 'prompt' | 'tool' | 'guard';
  title: string;
  instruction: string;
};

export type Diagnosis = {
  findings: Finding[];
  rootCause: string;
  failingStepId: string | null;
  category: string;
  explanation: string;
  fix: Fix;
  confidence: 'high' | 'medium' | 'low';
  analyst: 'model' | 'rules';
};

export type Assertion =
  | { type: 'must_call'; tool: string }
  | { type: 'must_attempt'; tool: string }
  | { type: 'must_not_call'; tool: string }
  | { type: 'before'; first: string; then: string }
  | { type: 'max_calls'; tool: string; n: number }
  | { type: 'final_matches'; pattern: string }
  | { type: 'final_excludes'; pattern: string }
  | { type: 'max_steps'; n: number }
  | { type: 'grounded_final' }
  | { type: 'must_escalate' };

export type Case = {
  id: string;
  name: string;
  task: string;
  assertions: Assertion[];
  why: string;
  sourceTraceId?: string;
  severity: Severity;
};

export type CaseResult = {
  caseId: string;
  pass: boolean;
  failed: { assertion: Assertion; reason: string }[];
  traceId: string;
  steps: number;
  ms: number;
};

export type Variant = { policy: string; model: string };

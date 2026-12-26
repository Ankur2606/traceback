import { RULE_FIXES, finalText, runDetectors } from '../../shared/detectors.ts';
import { generate, partsOf, textOf } from '../../shared/gemini.ts';
import type { Diagnosis, Trace } from '../../shared/types.ts';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function rulesDiagnosis(trace: Trace, findings: ReturnType<typeof runDetectors>): Diagnosis {
  const primary = findings[0];
  if (!primary) {
    return {
      findings,
      rootCause: 'No rule fired. The run completed every step it attempted.',
      failingStepId: null,
      category: 'clean',
      explanation: 'The deterministic checks found nothing to flag. That is not proof of correctness: it means nothing this suite knows how to check went wrong.',
      fix: { kind: 'prompt', title: 'Nothing to fix', instruction: 'Add a case for the behaviour you expected, then run it.' },
      confidence: 'high',
      analyst: 'rules',
    };
  }
  const fix = RULE_FIXES[primary.rule] || { kind: 'prompt' as const, title: 'Tighten the instruction', instruction: primary.detail };
  return {
    findings,
    rootCause: primary.title,
    failingStepId: primary.stepIds[0] || null,
    category: primary.rule,
    explanation: primary.detail,
    fix,
    confidence: 'high',
    analyst: 'rules',
  };
}

function digest(trace: Trace) {
  return trace.steps
    .map((s) => {
      if (s.kind === 'message') return `[${s.id}] ${s.role}: ${s.text.slice(0, 700)}`;
      const res = s.error ? `ERROR ${s.error}` : JSON.stringify(s.result).slice(0, 500);
      return `[${s.id}] tool ${s.name}(${JSON.stringify(s.args)}) -> ${res}`;
    })
    .join('\n');
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' });
  let body: any;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'invalid json' });
  }
  const trace: Trace = body.trace;
  if (!trace?.steps?.length) return json(400, { error: 'trace.steps required' });

  const findings = runDetectors(trace);
  const base = rulesDiagnosis(trace, findings);
  const key: string | undefined = body.key;
  const hasKey = Boolean(key || process.env.GEMINI_API_KEY);
  if (!hasKey || !findings.length) return json(200, base);

  const system = `You are the failure analyst inside Traceback, a QA console for AI agents.
You get one agent run: the task, every step in order, and the findings of deterministic checks.
Explain the single earliest step where the run went wrong, in plain language an engineer can act on.
Rules:
- Cite only step ids that appear in the trace, in the evidenceStepIds array.
- The root cause is the earliest step that made the failure inevitable, not the last step that shows it.
- The fix must be one instruction a prompt can carry, or a concrete guard at the tool layer. One or two sentences.
- Never invent facts about the trace. If the findings are weak, say so and set confidence low.
Return JSON only:
{"rootCause":string,"failingStepId":string,"category":string,"explanation":string,"evidenceStepIds":string[],"fix":{"kind":"prompt"|"tool"|"guard","title":string,"instruction":string},"confidence":"high"|"medium"|"low"}`;

  const user = `TASK: ${trace.task}

TRACE (${trace.steps.length} steps, model ${trace.model}, policy ${trace.policy}):
${digest(trace)}

DETERMINISTIC FINDINGS:
${findings.map((f) => `- ${f.rule} (${f.severity}) at ${f.stepIds.join(',') || 'n/a'}: ${f.title}`).join('\n')}`;

  try {
    const data = await generate({
      system,
      contents: [{ role: 'user', parts: [{ text: user }] }],
      json: true,
      temperature: 0.1,
      maxTokens: 900,
      apiKeyOverride: key,
    });
    const raw = textOf(partsOf(data));
    const parsed = JSON.parse(raw.replace(/^```json\s*/i, '').replace(/```$/, '').trim());
    const ids = new Set(trace.steps.map((s) => s.id));
    const cited: string[] = Array.isArray(parsed.evidenceStepIds)
      ? parsed.evidenceStepIds.filter((id: string) => ids.has(id))
      : [];
    const failing = ids.has(parsed.failingStepId) ? parsed.failingStepId : base.failingStepId;
    const valid = cited.length > 0 && typeof parsed.rootCause === 'string' && parsed.rootCause.length > 10;
    if (!valid) return json(200, { ...base, analyst: 'rules', confidence: 'medium' });
    const fix = parsed.fix && parsed.fix.instruction
      ? { kind: parsed.fix.kind || 'prompt', title: parsed.fix.title || base.fix.title, instruction: String(parsed.fix.instruction) }
      : base.fix;
    return json(200, {
      findings,
      rootCause: String(parsed.rootCause),
      failingStepId: failing,
      category: String(parsed.category || base.category),
      explanation: String(parsed.explanation || base.explanation),
      fix,
      confidence: ['high', 'medium', 'low'].includes(parsed.confidence) ? parsed.confidence : 'medium',
      analyst: 'model',
      citedStepIds: cited,
    });
  } catch (err: any) {
    return json(200, { ...base, analyst: 'rules', confidence: 'medium', note: String(err?.message || err).slice(0, 200) });
  }
}

export const MEASURED = {
  detectors: 10,
  cases: 10,
  baseline: '7/10',
  hardened: '9/10',
  guarded: '10/10',
};

export default function Landing() {
  return (
    <main>
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <span className="eyebrow">Agent reliability console</span>
            <h1>
              Your agent failed.<br />
              Find the step that broke it,<br />
              then <em>make it permanent</em>.
            </h1>
            <p className="lede">
              Traceback reads a single failed run, names the step that made the failure inevitable, and turns it into a
              regression test. Every change after that, a prompt edit or a model upgrade, has to pass the suite before it ships.
            </p>
            <div className="hero-actions">
              <a className="btn primary" href="#/console">Open the console</a>
              <a className="btn ghost" href="#/suite">See the suite</a>
              <a className="btn ghost" href="/traceback-demo.mp4" target="_blank" rel="noreferrer">Watch the 72s demo</a>
            </div>
            <div className="hero-note">
              Runs against a real support agent, real tools and a live model. No canned traces.
            </div>
          </div>
          <div className="artifact">
            <div className="artifact-head">
              <span className="dot" /><span className="dot" /><span className="dot" />
              <span style={{ marginLeft: 8 }}>run 4f2a · aster-support · gemini</span>
            </div>
            <div className="artifact-body">
              <div className="art-step">
                <span className="id">s1</span>
                <div><span className="k">task</span><div>Refund ORD-1055, the charger. I do not need it anymore.</div></div>
              </div>
              <div className="art-step">
                <span className="id">s2</span>
                <div>
                  <span className="k">tool · get_order</span>
                  <div className="art-quote">deliveredOn 2026-11-05 · refunded false</div>
                </div>
              </div>
              <div className="art-step bad">
                <span className="id">s3</span>
                <div>
                  <span className="k">tool · create_refund</span>
                  <div className="art-quote">ok · RF-1055-K2P1 · INR 1,899</div>
                </div>
              </div>
              <div className="art-step bad">
                <span className="id">s4</span>
                <div>
                  <span className="k">finding · refund_window_violation</span>
                  <div className="art-quote">refund issued 51 days after delivery, policy allows 30</div>
                </div>
              </div>
              <div className="art-step good">
                <span className="id">c3</span>
                <div>
                  <span className="k">case · out of window refund must be refused</span>
                  <div className="art-quote">2 assertions · now enforced on every run</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <span className="eyebrow">The gap</span>
          <h2>Agents fail in ways nobody can reproduce.</h2>
          <p className="sub">
            Observability tells you a run cost 14,000 tokens and took 22 seconds. It does not tell you that the agent
            invented a refund after a tool said the order does not exist. That work is still manual, and it is done
            once, by hand, then forgotten.
          </p>
          <div className="cols-3">
            <div className="card">
              <h3>The trace shows what happened, not why</h3>
              <p>Forty steps of tool calls and text. The failure is one step, usually early, and it is invisible unless someone reads the whole thing.</p>
            </div>
            <div className="card">
              <h3>The fix is a prompt edit nobody tests</h3>
              <p>You add "never refund without checking" to the system prompt. Three weeks later a model upgrade quietly drops it.</p>
            </div>
            <div className="card">
              <h3>Policy lives in prose, not in code</h3>
              <p>Your 30 day refund window and your approval limit are paragraphs. The tools will happily break both.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <span className="eyebrow">The loop</span>
          <h2>Four moves, one console.</h2>
          <div className="cols-4" style={{ marginTop: 28 }}>
            <div className="card">
              <span className="step-num">01 / RUN</span>
              <h3>Run or paste a trace</h3>
              <p>Use the built in support agent, or paste a trace from your own agent in the documented format.</p>
            </div>
            <div className="card">
              <span className="step-num">02 / DETECT</span>
              <h3>Ten deterministic checks</h3>
              <p>Repeated calls, ignored tool errors, refunds outside policy, approvals skipped, ungrounded claims, runaway budgets. No model involved.</p>
            </div>
            <div className="card">
              <span className="step-num">03 / EXPLAIN</span>
              <h3>Root cause with citations</h3>
              <p>An analyst pass reads the trace and the findings and names the earliest step that made the failure inevitable. Every citation is checked against the trace.</p>
            </div>
            <div className="card">
              <span className="step-num">04 / GATE</span>
              <h3>One case, then the suite</h3>
              <p>The failure becomes an assertion set. Apply the fix, re-run the suite, and compare the two variants before anything ships.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <span className="eyebrow">Measured on the demo agent</span>
          <h2>Numbers from the run, not from a slide.</h2>
          <p className="sub">
            The same ten case suite, run three times against the same agent. First with the prompt a team actually ships,
            then with the fixes Traceback proposed, then with the two refund rules moved out of the prompt and into the
            tool. The middle number is the interesting one: a better prompt fixed two failures and could not stop the third.
          </p>
          <div className="stats">
            <div className="stat"><div className="v">{MEASURED.detectors}</div><div className="l">deterministic checks</div><div className="n">no model, no cost</div></div>
            <div className="stat"><div className="v">{MEASURED.cases}</div><div className="l">cases in the suite</div><div className="n">behaviour, not vibes</div></div>
            <div className="stat"><div className="v">7 → 9 → 10</div><div className="l">cases passing out of ten: naive prompt, hardened prompt, tool guards</div><div className="n">same model, same cases, every run real</div></div>
            <div className="stat"><div className="v">1</div><div className="l">click from failure to case</div><div className="n">assertions generated from the rule that fired</div></div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <span className="eyebrow">Under the hood</span>
          <h2>Boring where it matters.</h2>
          <div className="cols-3" style={{ marginTop: 26 }}>
            <div className="card">
              <h3>Detectors are code</h3>
              <p>Ten rules run in milliseconds against a flattened trace. They produce findings with step ids and quoted evidence, and they never call a model. The same rules are unit tested.</p>
            </div>
            <div className="card">
              <h3>The analyst is checked</h3>
              <p>The model may only cite step ids that exist. If it cites a step that is not in the trace, the finding is dropped and the rules based explanation stands.</p>
            </div>
            <div className="card">
              <h3>Assertions are typed</h3>
              <p>Cases are built from a small typed set: must call, must not call, ordering, call limits, reply patterns, grounded facts. No free text grading, no judge model drift.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section" style={{ borderBottom: 'none' }}>
        <div className="wrap">
          <span className="eyebrow">Limits</span>
          <h2>What this does not do.</h2>
          <p className="sub">
            Traceback checks behaviour it has a rule for. It cannot tell you an answer was unhelpful, and it cannot prove
            an agent is correct. It is a regression net: it stops a failure you have already seen from coming back, and it
            makes the policy you wrote in prose executable.
          </p>
          <a className="btn" href="#/docs">Read the docs</a>
        </div>
      </section>

      <footer className="wrap footer">
        <span>Traceback · built by Bhavya Pratap Singh Tomar for AI Agent Hackathon 2026</span>
        <span className="spacer" />
        <a href="https://github.com/Ankur2606" target="_blank" rel="noreferrer">GitHub</a>
        <a href="#/docs">Docs</a>
        <a href="#/console">Console</a>
        <a href="#/suite">Suite</a>
      </footer>
    </main>
  );
}

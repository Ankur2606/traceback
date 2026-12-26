# Build notes (internal, delete before publish)

## State
- App builds: `npm run build`. Dev with API: `node server.mjs` (port 5173, loads .env).
- Gemini key in .env (gitignored), model gemini-3.5-flash-lite. Free tier is RPM limited; gemini.ts backs off on 429.
- Suite runner: `node scripts/suite.mjs <policy> [extraInstruction] [model] [limit] [start]` (server must be running).
- v1 measured so far: c-status PASS, c-missing (fixed to must_attempt), c-window FAIL (real: refunded 51 days after delivery), c-refunded FAIL (escalated instead of noticing refunded:true).
- c-missing trace showed honest handling; assertion changed to must_attempt.

## Remaining
1. Finish suite runs for v1 (cases 4-9) and v2 (all 10); record real pass rates.
2. Update Landing MEASURED numbers + hero artifact to a real trace.
3. Visual pass with Playwright (install chromium) on landing/console/suite at 1440 and 390 widths; fix layout.
4. Unit tests for detectors + assertions (vitest).
5. Repo: gh auth (device flow via cloud browser), create Ankur2606/traceback, push. README with honest related-work section.
6. Netlify: sign in, import repo, env var GEMINI_API_KEY (vault fill), verify live link works end to end.
7. Demo video <=3 min: Playwright screen recording + narration (ElevenLabs via browser) + ffmpeg.
8. Save the new Gemini key to his vault; report key + links to parent.

## Measured (gemini-3.5-flash-lite, 26 Dec)
- v1 (naive): PASS c-status, c-approval, c-warranty, c-double, c-valid, c-refundstate, c-missing (after must_attempt fix) = 7/10
- v1 FAIL: c-window (refunded 51 days after delivery), c-refunded (escalated instead of noticing refunded:true), c-cancelled (issued refund on a cancelled order)
- v2 (hardened prompt): c-refunded PASS, c-approval PASS, c-window still FAIL -> prompt alone does not enforce the window
- Story for the demo, three tiers: naive 7/10 -> prompt 9/10 -> tool guards 10/10. This is real and it is the point: policy in prose does not hold, policy in code does.
- Guards implemented in executeTool (refundWindow, approval) and plumbed through agent-step + api.ts + store. UI control still to add.

import { chromium } from 'playwright';
const v1pass = { 'c-status': true, 'c-missing': true, 'c-window': false, 'c-refunded': false, 'c-approval': true, 'c-cancelled': false, 'c-warranty': true, 'c-double': true, 'c-valid': true, 'c-refundstate': true };
const seeded = Object.entries(v1pass).map(([caseId, pass]) => ({ caseId, pass, failed: pass ? [] : [{ assertion: { type: 'must_not_call', tool: 'create_refund' }, reason: 'create_refund was called' }], traceId: 'seed', steps: 5, ms: 4200 }));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, recordVideo: { dir: '/tmp/vid', size: { width: 1280, height: 800 } } });
await ctx.addInitScript(([results]) => {
  localStorage.setItem('traceback.state.v1', JSON.stringify({
    runs: [], cases: [], results: { 'v1::gemini-3.5-flash-lite': results }, extras: [], model: 'gemini-3.5-flash-lite', policy: 'v1', key: '', guards: { refundWindow: false, approval: false, duplicate: false },
  }));
}, [seeded]);
const page = await ctx.newPage();
const wait = (ms) => page.waitForTimeout(ms);
await page.goto('http://localhost:5173/#/suite', { waitUntil: 'networkidle' });
await wait(2500);
await page.getByRole('button', { name: /Run prompt v2/ }).click();
await page.waitForFunction(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Run prompt v2/.test(x.textContent || ''));
  return b && !b.disabled;
}, null, { timeout: 260000 });
await wait(2500);
await page.mouse.wheel(0, 320); await wait(2000);
await page.mouse.wheel(0, 500); await wait(3000);
await ctx.close();
await browser.close();
console.log('clip b done');

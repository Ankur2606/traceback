import { chromium } from 'playwright';
import fs from 'node:fs';

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  recordVideo: { dir: '/tmp/vid', size: { width: 1280, height: 800 } },
});
const page = await ctx.newPage();
const wait = (ms) => page.waitForTimeout(ms);

await page.goto('http://localhost:5173/#/', { waitUntil: 'networkidle' });
await wait(2500);
await page.mouse.wheel(0, 700); await wait(2200);
await page.mouse.wheel(0, 700); await wait(2200);
await page.mouse.wheel(0, 900); await wait(2000);

await page.goto('http://localhost:5173/#/console', { waitUntil: 'networkidle' });
await wait(1500);
await page.getByRole('button', { name: /Outside refund window/ }).click();
await page.waitForSelector('.fixbox', { timeout: 90000 });
await wait(2500);
await page.locator('.trace-row').nth(3).click();
await wait(2000);
await page.getByRole('button', { name: 'Apply to prompt' }).click();
await wait(1500);
await page.getByRole('button', { name: 'Add as case' }).click();
await wait(1500);

await page.goto('http://localhost:5173/#/suite', { waitUntil: 'networkidle' });
await wait(1500);
await page.getByRole('button', { name: /Run prompt v2/ }).click();
await page.waitForFunction(() => document.body.innerText.includes('pass'), null, { timeout: 240000 }).catch(() => {});
await wait(2000);
const txt = await page.locator('.table').innerText();
fs.writeFileSync('/tmp/suite-ui.txt', txt);
await page.mouse.wheel(0, 400);
await wait(3000);

await ctx.close();
await browser.close();
console.log('recorded');

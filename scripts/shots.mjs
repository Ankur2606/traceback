import { chromium } from 'playwright';
const browser = await chromium.launch();
const pages = [
  ['landing', '/#/', 1440, 900, true],
  ['console', '/#/console', 1440, 900, false],
  ['suite', '/#/suite', 1440, 900, false],
  ['docs', '/#/docs', 1440, 900, false],
  ['landing-mobile', '/#/', 390, 844, true],
  ['console-mobile', '/#/console', 390, 844, false],
];
for (const [name, path, w, h, full] of pages) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto('http://localhost:5173' + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `/tmp/shots/${name}.png`, fullPage: full });
  console.log(name, 'ok');
  await ctx.close();
}
await browser.close();

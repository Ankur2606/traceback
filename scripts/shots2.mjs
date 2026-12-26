import { chromium } from 'playwright';
const b = await chromium.launch();
for (const [name, path, full] of [['landing3', '/#/', true], ['docs3', '/#/docs', true]]) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await c.newPage();
  await p.goto('http://localhost:4173' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(900);
  await p.screenshot({ path: `/tmp/shots/${name}.png`, fullPage: full });
  await c.close();
}
await b.close(); console.log('ok');

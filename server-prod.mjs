// Serves the built site plus the functions, so the exact deployable artifact can be tested locally.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

if (fs.existsSync('.env')) {
  for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const routes = {
  '/api/agent-step': './netlify/functions/agent-step.ts',
  '/api/analyze': './netlify/functions/analyze.ts',
};
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.json': 'application/json', '.png': 'image/png' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (routes[url.pathname]) {
    let body = '';
    for await (const chunk of req) body += chunk;
    try {
      const mod = await import(routes[url.pathname]);
      const response = await mod.default(new Request(`http://localhost${req.url}`, { method: req.method, headers: { 'content-type': 'application/json' }, body }));
      res.statusCode = response.status;
      response.headers.forEach((v, k) => res.setHeader(k, v));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (e) {
      res.statusCode = 500;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: String(e?.message || e) }));
    }
    return;
  }
  let file = path.join('dist', url.pathname === '/' ? 'index.html' : url.pathname);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = 'dist/index.html';
  res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
server.listen(4173, () => console.log('prod server on http://localhost:4173'));

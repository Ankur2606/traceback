import http from 'node:http';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';

if (fs.existsSync('.env')) {
  for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
const ALLOWED = new Set(['/api/agent-step', '/api/analyze']);
const routes = {
  '/api/agent-step': '/netlify/functions/agent-step.ts',
  '/api/analyze': '/netlify/functions/analyze.ts',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const target = ALLOWED.has(url.pathname) ? routes[url.pathname] : undefined;
  if (target) {
    let body = '';
    for await (const chunk of req) body += chunk;
    try {
      const mod = await vite.ssrLoadModule(target);
      const request = new Request(`http://localhost${req.url}`, {
        method: req.method,
        headers: { 'content-type': 'application/json' },
        body: req.method === 'GET' ? undefined : body,
      });
      const response = await mod.default(request);
      res.statusCode = response.status;
      response.headers.forEach((v, k) => res.setHeader(k, v));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (e) {
      res.statusCode = 500;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: String(e?.stack || e) }));
    }
    return;
  }
  vite.middlewares(req, res, () => {
    res.statusCode = 404;
    res.end('not found');
  });
});
server.listen(5173, () => console.log('dev server on http://localhost:5173'));

// Minimal stand-in for Supabase's API gateway: one origin, path-routed.
import http from 'node:http';
const routes = [['/auth/v1', 9999], ['/rest/v1', 3000], ['/storage/v1', 5000]];
http.createServer((req, res) => {
  const r = routes.find(([p]) => req.url.startsWith(p + '/') || req.url === p);
  if (!r) { res.writeHead(404).end('{"message":"no route"}'); return; }
  const cors = { 'access-control-allow-origin': req.headers.origin || '*', 'access-control-allow-headers': req.headers['access-control-request-headers'] || '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-credentials': 'true', 'access-control-expose-headers': '*' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors).end(); return; }
  const path = req.url.slice(r[0].length) || '/';
  const up = http.request({ host: '127.0.0.1', port: r[1], path, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${r[1]}`, 'x-forwarded-prefix': r[0] } }, (u) => { res.writeHead(u.statusCode, { ...u.headers, ...cors }); u.pipe(res); });
  up.on('error', () => { if (!res.headersSent) res.writeHead(502).end('{"message":"upstream unavailable"}'); });
  req.pipe(up);
}).listen(54321, '127.0.0.1');

// Local mail catcher for Auth emails (confirmation, recovery, magic link).
// SMTP on 2500; GET http://127.0.0.1:2501/?to=<address> returns stored mails as JSON.
import http from 'node:http';
import { SMTPServer } from 'smtp-server';
const box = [];
new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(stream, session, cb) {
  let raw = ''; stream.on('data', (d) => (raw += d)); stream.on('end', () => { box.push({ to: session.envelope.rcptTo.map((r) => r.address.toLowerCase()), raw, at: Date.now() }); cb(); });
} }).listen(2500, '127.0.0.1');
http.createServer((req, res) => {
  const to = new URL(req.url, 'http://x').searchParams.get('to')?.toLowerCase();
  res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(box.filter((m) => !to || m.to.includes(to))));
}).listen(2501, '127.0.0.1');

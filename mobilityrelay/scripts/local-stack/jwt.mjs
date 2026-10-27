// Prints anon and service_role JWTs (HS256) for the local stack's JWT secret.
import { createHmac } from 'node:crypto';
const secret = process.argv[2];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sign = (p) => { const h = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64(p); return h + '.' + createHmac('sha256', secret).update(h).digest('base64url'); };
const exp = Math.floor(Date.now() / 1000) + 10 * 365 * 86400;
console.log(`ANON_KEY=${sign({ role: 'anon', iss: 'supabase-local', exp })}`);
console.log(`SERVICE_KEY=${sign({ role: 'service_role', iss: 'supabase-local', exp })}`);

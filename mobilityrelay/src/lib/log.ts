/**
 * Structured server logs: one JSON object per line, so Vercel's log search and
 * any log drain can filter on `event`. Only event names, reasons and counts
 * are logged: never IP addresses, emails, request text, tokens or secrets.
 * Events are listed in docs/OPERATIONS.md (Monitoring).
 */
type Fields = Record<string, string | number | boolean | null | undefined>;

const SENSITIVE = /(secret|token|key|password|email|ip|authorization)/i;

function emit(level: 'info' | 'warn' | 'error', event: string, fields: Fields = {}) {
  const safe: Fields = {};
  for (const [k, v] of Object.entries(fields)) safe[k] = SENSITIVE.test(k) ? '[redacted]' : v;
  const line = JSON.stringify({ level, event, ...safe, at: new Date().toISOString() });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.info(line);
}

export const log = {
  info: (event: string, fields?: Fields) => emit('info', event, fields),
  warn: (event: string, fields?: Fields) => emit('warn', event, fields),
  error: (event: string, fields?: Fields) => emit('error', event, fields),
};

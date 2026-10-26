import { z } from 'zod';

// Zod 4 probes `new Function` to enable a faster JIT path. Our Content Security
// Policy forbids eval, so turn the probe off (same results, no CSP violation).
z.config({ jitless: true });

export { z };

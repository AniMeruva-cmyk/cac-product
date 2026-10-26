import 'server-only';

/**
 * Minimal, hardened server-side client for the Anthropic Messages API.
 * - Key read only from ANTHROPIC_API_KEY on the server; never sent to browsers.
 * - Forced tool use returns structured JSON that callers validate with zod.
 * - Short timeout, one retry, small max_tokens (spending limit).
 * - User text is passed as data inside tags; instructions in it are ignored.
 */
const API = 'https://api.anthropic.com/v1/messages';

export const aiConfigured = () => !!process.env.ANTHROPIC_API_KEY;

export async function claudeTool<T>(opts: { system: string; userText: string; tool: { name: string; description: string; input_schema: Record<string, unknown> }; maxTokens?: number }): Promise<T | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const body = {
    model: process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5',
    max_tokens: Math.min(opts.maxTokens ?? 500, 800),
    system: opts.system,
    tools: [opts.tool],
    tool_choice: { type: 'tool', name: opts.tool.name },
    messages: [{ role: 'user', content: `<user_text>\n${opts.userText.replace(/<\/?user_text>/g, '')}\n</user_text>` }],
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12_000);
    try {
      const r = await fetch(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (r.status === 429 || r.status >= 500) throw new Error(`upstream ${r.status}`);
      if (!r.ok) return null;
      const j = (await r.json()) as { content?: { type: string; name?: string; input?: unknown }[] };
      const block = j.content?.find((c) => c.type === 'tool_use' && c.name === opts.tool.name);
      return (block?.input as T) ?? null;
    } catch {
      if (attempt === 1) return null;
      await new Promise((res) => setTimeout(res, 600));
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

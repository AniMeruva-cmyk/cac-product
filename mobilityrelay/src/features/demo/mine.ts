'use client';

/** Remembers which fictional records "you" created while role-playing in the demo (this browser only). */
const KEY = 'mobilityrelay:demo:mine';
type Mine = { donations: string[]; requests: string[] };

export function readMine(): Mine {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { donations: Array.isArray(v.donations) ? v.donations : [], requests: Array.isArray(v.requests) ? v.requests : [] };
  } catch {
    return { donations: [], requests: [] };
  }
}

export function addMine(kind: keyof Mine, id: string) {
  const m = readMine();
  if (!m[kind].includes(id)) m[kind].push(id);
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    /* ignore */
  }
}

export function clearMine() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

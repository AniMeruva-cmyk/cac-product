import { applyCommand, DomainError, expireDue, type Command, type CommandResult } from '@/lib/domain/commands';
import { buildDemoSnapshot, DEMO_ACTOR } from '@/lib/domain/seed';
import type { Snapshot } from '@/lib/domain/types';
import type { DataStore } from './store';

export const DEMO_STORAGE_KEY = 'mobilityrelay:demo:v1';

/** Minimal Storage interface so the store can be tested without a browser. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function isSnapshot(x: unknown): x is Snapshot {
  const s = x as Snapshot;
  return !!s && s.schemaVersion === 1 && Array.isArray(s.equipment) && Array.isArray(s.requests) && Array.isArray(s.handoffs) && !!s.org?.isDemo;
}

/**
 * Demo Mode store: synthetic data saved in the browser's localStorage.
 *
 * Every dispatch re-reads storage, applies the pure command, and writes the
 * result back in one synchronous step, so two tabs cannot both reserve the
 * same item from stale copies: the second tab sees the first tab's write and
 * the command is rejected by the state machine.
 */
export class DemoStore implements DataStore {
  readonly kind = 'demo' as const;
  constructor(
    private readonly storage: KeyValueStorage,
    private readonly clock: () => Date = () => new Date(),
    private readonly actor: string = DEMO_ACTOR,
  ) {}

  private read(): Snapshot {
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(DEMO_STORAGE_KEY);
    } catch {
      raw = null;
    }
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (isSnapshot(parsed)) return parsed;
      } catch {
        /* fall through to reseed */
      }
    }
    const fresh = buildDemoSnapshot(this.clock());
    this.write(fresh);
    return fresh;
  }

  private write(s: Snapshot) {
    try {
      this.storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(s));
    } catch {
      throw new DomainError('Could not save to this browser (storage is full or blocked). Your last change was not saved.');
    }
  }

  async load(): Promise<Snapshot> {
    const s = this.read();
    // Apply time-based expirations on load so stale reservations never linger.
    const copy = structuredClone(s);
    const n = expireDue(copy, { now: this.clock(), actor: 'System' });
    if (n) {
      this.write(copy);
      return copy;
    }
    return s;
  }

  async dispatch(cmd: Command): Promise<CommandResult> {
    const current = this.read();
    const result = applyCommand(current, cmd, { now: this.clock(), actor: this.actor });
    this.write(result.snapshot);
    return result;
  }

  async reset(): Promise<Snapshot> {
    const fresh = buildDemoSnapshot(this.clock());
    this.write(fresh);
    return fresh;
  }

  subscribe(onChange: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    const h = (e: StorageEvent) => {
      if (e.key === DEMO_STORAGE_KEY) onChange();
    };
    window.addEventListener('storage', h);
    return () => window.removeEventListener('storage', h);
  }
}

export class MemoryStorage implements KeyValueStorage {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

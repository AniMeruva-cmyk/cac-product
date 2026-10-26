import type { Command, CommandResult } from '@/lib/domain/commands';
import type { Snapshot } from '@/lib/domain/types';

/**
 * Persistence boundary. The UI talks only to a DataStore; it never touches
 * localStorage or Supabase directly.
 *
 *  - DemoStore:     synthetic data persisted in this browser (no account).
 *  - SupabaseStore: an organization's data in hosted Postgres, protected by
 *                   Supabase Auth + Row Level Security + server-side functions.
 */
export interface DataStore {
  readonly kind: 'demo' | 'supabase';
  load(): Promise<Snapshot>;
  dispatch(cmd: Command): Promise<CommandResult>;
  /** Demo only: restore the original synthetic dataset. */
  reset?(): Promise<Snapshot>;
  /** Subscribe to changes made elsewhere (another tab, another coordinator). */
  subscribe?(onChange: () => void): () => void;
}

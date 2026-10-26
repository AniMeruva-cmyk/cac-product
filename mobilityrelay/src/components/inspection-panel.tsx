'use client';

import { useState } from 'react';
import { Button, Field, Textarea } from '@/components/ui/primitives';
import { checklistFor, evaluateChecklist } from '@/lib/domain/inspection';
import type { CheckOutcome, Equipment, InspectionChecklist } from '@/lib/domain/types';
import type { Command } from '@/lib/domain/commands';

const OPTIONS: { v: CheckOutcome; label: string }[] = [
  { v: 'pass', label: 'Passes' },
  { v: 'fail', label: 'Fails' },
  { v: 'na', label: 'Does not apply' },
];

/**
 * Type-specific inspection checklist. Every item must be answered explicitly;
 * nothing is pre-selected, so an inspector can never approve by default.
 */
export function InspectionPanel({ e, run, onRejectWithoutReason }: { e: Equipment; run: (c: Command) => Promise<unknown>; onRejectWithoutReason: () => void }) {
  const [c, setC] = useState<InspectionChecklist>({});
  const [notes, setNotes] = useState('');
  const items = checklistFor(e.type);
  const verdict = evaluateChecklist(e.type, c);
  return (
    <div className="mt-5 rounded-md border border-line bg-sunken p-4">
      <h3 className="text-base font-bold text-ink">Record inspection</h3>
      <p className="mb-3 text-sm text-ink-2">Follow your organization’s inspection procedure. This checklist records what staff found; it does not certify the item. Nothing is pre-selected.</p>
      <div className="space-y-3">
        {items.map((it) => (
          <fieldset key={it.key} className="rounded border border-line bg-surface p-3">
            <legend className="px-1 text-sm font-medium text-ink">{it.label}</legend>
            <p className="mb-2 text-xs text-ink-2">{it.help}</p>
            <div className="flex flex-wrap gap-2">
              {OPTIONS.filter((o) => o.v !== 'na' || it.allowNa).map((o) => (
                <label key={o.v} className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded border border-line px-3 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
                  <input type="radio" name={`chk-${e.id}-${it.key}`} value={o.v} checked={c[it.key] === o.v} onChange={() => setC({ ...c, [it.key]: o.v })} className="h-4 w-4" />
                  {o.label}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <Field label="Inspection notes" htmlFor={`insp-notes-${e.id}`} optional hint="Required when rejecting or asking for more information." className="mt-3">
        <Textarea id={`insp-notes-${e.id}`} value={notes} onChange={(x) => setNotes(x.target.value)} maxLength={300} />
      </Field>
      <p role="status" className="mt-2 text-sm text-ink-2">
        {verdict.allPass ? 'All checks pass. The item can be approved.' : verdict.failed.length ? 'At least one check fails, so the item cannot be approved.' : `${verdict.missing.length} of ${items.length} checks still need an answer.`}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" disabled={!verdict.allPass} onClick={() => run({ type: 'equipment.inspect', id: e.id, outcome: 'approved', notes, checklist: c })}>
          Approve for matching
        </Button>
        <Button onClick={() => run({ type: 'equipment.inspect', id: e.id, outcome: 'needs_info', notes, checklist: c })} disabled={notes.trim().length < 3}>
          Needs more information
        </Button>
        <Button variant="danger" onClick={() => (notes.trim().length >= 3 ? run({ type: 'equipment.inspect', id: e.id, outcome: 'rejected', notes, checklist: c }) : onRejectWithoutReason())}>
          Reject
        </Button>
      </div>
    </div>
  );
}

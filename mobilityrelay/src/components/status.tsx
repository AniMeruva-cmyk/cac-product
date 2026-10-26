'use client';

import { AlertTriangle, Check, Clock, Minus, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/primitives';
import {
  AVAILABILITY_LABEL,
  HANDOFF_STATUS_LABEL,
  INSPECTION_LABEL,
  REQUEST_STATUS_LABEL,
  type Availability,
  type HandoffStatus,
  type InspectionStatus,
  type RequestStatus,
  type Verification,
} from '@/lib/domain/types';
import { URGENCY_LABEL, type Urgency } from '@/lib/engine/types';

const ic = 'h-3 w-3';

export function InspectionBadge({ s }: { s: InspectionStatus }) {
  const map: Record<InspectionStatus, [Parameters<typeof Badge>[0]['tone'], ReactNode]> = {
    pending: ['warn', <Clock key="i" className={ic} aria-hidden />],
    approved: ['accent', <Check key="i" className={ic} aria-hidden />],
    rejected: ['danger', <X key="i" className={ic} aria-hidden />],
  };
  const [tone, icon] = map[s];
  return (
    <Badge tone={tone} icon={icon}>
      {INSPECTION_LABEL[s]}
    </Badge>
  );
}

export function AvailabilityBadge({ s }: { s: Availability }) {
  const tone = s === 'available' ? 'outline' : s === 'reserved' ? 'info' : s === 'handed_off' ? 'neutral' : s === 'unavailable' ? 'warn' : 'neutral';
  return <Badge tone={tone}>{AVAILABILITY_LABEL[s]}</Badge>;
}

/**
 * One plain-language status for an item, combining inspection and availability
 * (presentation only; the underlying fields and matching rules are unchanged).
 * Only "Ready for matching" items can enter matching.
 */
export function equipmentStatus(inspection: InspectionStatus, availability: Availability): { label: string; tone: Parameters<typeof Badge>[0]['tone']; matchable: boolean } {
  if (availability === 'withdrawn') return { label: 'Withdrawn', tone: 'neutral', matchable: false };
  if (inspection === 'rejected') return { label: 'Not approved', tone: 'danger', matchable: false };
  if (inspection === 'pending') return { label: 'Awaiting inspection', tone: 'warn', matchable: false };
  if (availability === 'available') return { label: 'Ready for matching', tone: 'accent', matchable: true };
  if (availability === 'reserved') return { label: 'Reserved', tone: 'info', matchable: false };
  if (availability === 'handed_off') return { label: 'Handed off', tone: 'neutral', matchable: false };
  return { label: 'Temporarily unavailable', tone: 'warn', matchable: false };
}

export function EquipmentStatusBadge({ inspection, availability, note }: { inspection: InspectionStatus; availability: Availability; note?: boolean }) {
  const st = equipmentStatus(inspection, availability);
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <Badge tone={st.tone}>{st.label}</Badge>
      {note && !st.matchable && (inspection !== 'approved' || availability === 'unavailable') && <span className="text-xs text-ink-2">Cannot be matched</span>}
    </span>
  );
}

export function RequestStatusBadge({ s, v }: { s: RequestStatus; v?: Verification }) {
  const tone = s === 'active' ? 'outline' : s === 'reserved' ? 'info' : s === 'fulfilled' ? 'accent' : 'neutral';
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge tone={tone}>{REQUEST_STATUS_LABEL[s]}</Badge>
      {v === 'unverified' && s === 'active' && (
        <Badge tone="warn" icon={<AlertTriangle className={ic} aria-hidden />}>
          Unverified
        </Badge>
      )}
    </span>
  );
}

export function UrgencyBadge({ u }: { u: Urgency }) {
  if (u === 3)
    return (
      <Badge tone="danger" icon={<AlertTriangle className={ic} aria-hidden />}>
        {URGENCY_LABEL[3]}
      </Badge>
    );
  if (u === 2) return <Badge tone="warn">{URGENCY_LABEL[2]}</Badge>;
  return (
    <Badge tone="neutral" icon={<Minus className={ic} aria-hidden />}>
      {URGENCY_LABEL[1]}
    </Badge>
  );
}

export function HandoffBadge({ s }: { s: HandoffStatus | 'proposed' }) {
  const tone = s === 'completed' ? 'accent' : s === 'cancelled' || s === 'expired' ? 'neutral' : s === 'proposed' ? 'outline' : 'info';
  return <Badge tone={tone}>{HANDOFF_STATUS_LABEL[s]}</Badge>;
}

export function CheckMark({ pass }: { pass: boolean }) {
  return pass ? (
    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-soft text-accent">
      <Check className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only">Pass</span>
    </span>
  ) : (
    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-danger-soft text-danger">
      <X className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only">Fail</span>
    </span>
  );
}

export function SimulatedLabel({ children = 'Simulated results — not verified real-world impact.' }: { children?: ReactNode }) {
  return (
    <p className="inline-flex items-center gap-1.5 rounded border border-warn/30 bg-warn-soft px-2 py-1 text-xs font-medium text-warn">
      <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
      {children}
    </p>
  );
}

export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const fmtDateTime = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const fmtMiles = (m: number) => (m < 10 ? m.toFixed(1) : Math.round(m).toString()) + ' mi';
export const pct = (x: number, d = 0) => (x * 100).toFixed(d) + '%';

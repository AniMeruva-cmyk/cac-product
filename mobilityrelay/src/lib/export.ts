import type { Snapshot } from '@/lib/domain/types';

/** RFC 4180 CSV with formula-injection protection (cells starting with = + - @ are prefixed with '). */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]!);
  const cell = (v: unknown) => {
    let s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
}

/** Organization records for backup or reporting. Requests carry only pseudonyms (no contact or medical data is stored). */
export function exportTables(s: Snapshot) {
  return {
    equipment: s.equipment.map((e) => ({ id: e.id, type: e.type, condition: e.condition, weight_capacity: e.weightCapacity, seat_width: e.seatWidth, region: e.region, inspection: e.inspection, availability: e.availability, received_at: e.receivedAt })),
    requests: s.requests.map((r) => ({ id: r.id, pseudonym: r.pseudonym, accepted_types: r.acceptedTypes.join('|'), weight: r.weightRequirement, seat_width: r.seatWidth, urgency: r.urgency, region: r.region, status: r.status, verification: r.verification, submitted_at: r.submittedAt })),
    handoffs: s.handoffs.map((h) => ({ id: h.id, equipment_id: h.equipmentId, request_id: h.requestId, status: h.status, manual_override: h.manualOverride, miles: h.miles, created_at: h.createdAt })),
    audit: s.audit.map((a) => ({ at: a.at, actor: a.actor, entity: a.entity, entity_id: a.entityId, action: a.action, summary: a.summary })),
  };
}

export function downloadText(name: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

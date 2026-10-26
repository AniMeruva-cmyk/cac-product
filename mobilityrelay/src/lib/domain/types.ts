import type { CostBreakdown, EquipmentType, GeoPoint, Urgency } from '@/lib/engine/types';

export type { EquipmentType, GeoPoint, Urgency };

export const CONDITIONS = ['Like new', 'Good', 'Fair', 'Poor'] as const;
export type Condition = (typeof CONDITIONS)[number];

export const INSPECTION_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type InspectionStatus = (typeof INSPECTION_STATUSES)[number];

/** Where the physical item is in its lifecycle. */
export const AVAILABILITY_STATUSES = ['available', 'reserved', 'handed_off', 'unavailable', 'withdrawn'] as const;
export type Availability = (typeof AVAILABILITY_STATUSES)[number];

export interface Equipment {
  id: string;
  type: EquipmentType;
  description: string;
  condition: Condition;
  /** Maximum supported user weight (lb). */
  weightCapacity: number;
  /** Inches, seated equipment only. */
  seatWidth: number | null;
  /** Pickup region (town). */
  region: string;
  /** Optional precise pickup coordinates. */
  location: GeoPoint | null;
  inspection: InspectionStatus;
  availability: Availability;
  receivedAt: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  /** Extended specifications (optional; absent = not recorded). */
  specs?: EquipmentSpecs;
  /** True when submitted by a registered donor account (hosted workspace). */
  donorLinked?: boolean;
  /** Public photo URLs. */
  photos?: string[];
}

export interface EquipmentSpecs {
  brand?: string;
  model?: string;
  seatDepth?: number | null;
  overallWidth?: number | null;
  foldable?: boolean | null;
  handleHeightMin?: number | null;
  handleHeightMax?: number | null;
  wheels?: number | null;
  brakesChecked?: boolean | null;
  canDeliver?: boolean | null;
  availableFrom?: string | null;
}

export interface RequestNeeds {
  seatDepth?: number | null;
  maxOverallWidth?: number | null;
  needsFoldable?: boolean | null;
  handleHeight?: number | null;
  needsDelivery?: boolean | null;
  maxTravelMiles?: number | null;
  neededBy?: string | null;
  prefs?: { preferredType?: EquipmentType | null; minCondition?: Condition | null; wantsFoldable?: boolean | null; wheels?: number | null } | null;
}

/** Result of one inspection checklist item. 'na' = does not apply to this item. */
export type CheckOutcome = 'pass' | 'fail' | 'na';
export const CHECKLIST_KEYS = ['frame', 'wheels', 'brakes', 'folding', 'parts', 'cleaned', 'capacityLabel'] as const;
export type ChecklistKey = (typeof CHECKLIST_KEYS)[number];
/** Staff inspection checklist. Facilitates an organization's own procedure; it is not a certification. */
export type InspectionChecklist = Partial<Record<ChecklistKey, CheckOutcome>>;

export interface Inspection {
  id: string;
  equipmentId: string;
  at: string;
  actor: string;
  outcome: 'approved' | 'rejected' | 'reopened' | 'needs_info';
  notes: string;
  checklist?: InspectionChecklist;
}

export const REQUEST_STATUSES = ['active', 'reserved', 'fulfilled', 'cancelled', 'closed'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export type Verification = 'unverified' | 'verified';

/**
 * A request for equipment. Deliberately minimal: initials or a pseudonym, the
 * logistical requirements and a coarse location. No diagnoses, medical
 * history, contact details or full names are stored.
 */
export interface RecipientRequest {
  id: string;
  pseudonym: string;
  acceptedTypes: EquipmentType[];
  /** Weight capacity the equipment must support (lb). */
  weightRequirement: number;
  /** Required seat width (in) when a seated type is accepted. */
  seatWidth: number | null;
  urgency: Urgency;
  submittedAt: string;
  region: string;
  status: RequestStatus;
  verification: Verification;
  notes: string;
  createdAt: string;
  updatedAt: string;
  /** Extended requirements (optional). Mandatory unless listed under prefs. */
  needs?: RequestNeeds;
  /** True when submitted by a registered recipient account (hosted workspace). */
  recipientLinked?: boolean;
}

export type ProposalStatus = 'proposed' | 'approved' | 'rejected' | 'stale';

export interface Proposal {
  id: string;
  runId: string;
  equipmentId: string;
  requestId: string;
  miles: number;
  cost: CostBreakdown;
  status: ProposalStatus;
  decidedAt: string | null;
  decidedBy: string | null;
}

export interface RunMetrics {
  open: number;
  eligibleItems: number;
  filled: number;
  urgentFilled: number;
  urgentTotal: number;
  avgMiles: number;
}

export interface MatchRun {
  id: string;
  at: string;
  actor: string;
  mode: 'v2' | 'legacy';
  fillReward: number;
  ms: number;
  proposals: Proposal[];
  unmatchedRequestIds: string[];
  unusedEquipmentIds: string[];
  metrics: RunMetrics;
  fcfsMetrics: RunMetrics;
}

export const HANDOFF_STATUSES = ['approved', 'reserved', 'handed_off', 'completed', 'cancelled', 'expired'] as const;
export type HandoffStatus = (typeof HANDOFF_STATUSES)[number];
export const ACTIVE_HANDOFF_STATUSES: readonly HandoffStatus[] = ['approved', 'reserved', 'handed_off'];

export interface HandoffHistoryEntry {
  status: HandoffStatus | 'proposed';
  at: string;
  actor: string;
  note: string;
}

export interface Handoff {
  id: string;
  proposalId: string | null;
  runId: string | null;
  equipmentId: string;
  requestId: string;
  status: HandoffStatus;
  miles: number;
  /** True when created from the Impact Explorer instead of an optimizer proposal. */
  manualOverride: boolean;
  createdAt: string;
  reservedUntil: string | null;
  pickupNote: string;
  history: HandoffHistoryEntry[];
}

export interface Veto {
  equipmentId: string;
  requestId: string;
  at: string;
  actor: string;
  reason: string;
}

export type AuditEntity = 'equipment' | 'request' | 'match_run' | 'proposal' | 'handoff' | 'system';

export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  entity: AuditEntity;
  entityId: string;
  action: string;
  summary: string;
}

export interface Organization {
  id: string;
  name: string;
  isDemo: boolean;
  /** Organization-specific allocation weights (validated server-side). */
  weights?: Partial<import('@/lib/engine/types').Weights> | null;
  verificationStatus?: 'unverified' | 'pending' | 'verified' | 'rejected';
}

export interface Snapshot {
  schemaVersion: 1;
  org: Organization;
  equipment: Equipment[];
  inspections: Inspection[];
  requests: RecipientRequest[];
  matchRuns: MatchRun[];
  handoffs: Handoff[];
  vetoes: Veto[];
  audit: AuditEvent[];
  counters: Record<string, number>;
  seededAt: string;
}

export const AVAILABILITY_LABEL: Record<Availability, string> = {
  available: 'Available',
  reserved: 'Reserved',
  handed_off: 'Handed off',
  unavailable: 'Unavailable',
  withdrawn: 'Withdrawn',
};
export const INSPECTION_LABEL: Record<InspectionStatus, string> = {
  pending: 'Pending inspection',
  approved: 'Approved',
  rejected: 'Rejected',
};
export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  active: 'Active',
  reserved: 'Reserved',
  fulfilled: 'Fulfilled',
  cancelled: 'Cancelled',
  closed: 'Closed',
};
export const HANDOFF_STATUS_LABEL: Record<HandoffStatus | 'proposed', string> = {
  proposed: 'Proposed',
  approved: 'Coordinator approved',
  reserved: 'Reserved',
  handed_off: 'Handed off',
  completed: 'Completed',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

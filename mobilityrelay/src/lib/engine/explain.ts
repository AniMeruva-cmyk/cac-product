import { firstComeFirstServed, optimize } from './allocate';
import { checkCompatibility, isCompatible, ROAD_DETOUR_FACTOR, type CheckResult } from './compatibility';
import { computeMetrics, type AllocationMetrics } from './metrics';
import { pairKey, URGENCY_LABEL, type AllocationResult, type CostBreakdown, type EngineItem, type EngineOptions, type EngineRequest, type MatchRecord } from './types';

/**
 * Human-readable explanations for allocation results.
 *
 * Everything here is derived from the same data and functions the engine used,
 * so an explanation can never disagree with the assignment it describes.
 * Explanations describe the allocation POLICY (weights chosen by people);
 * they never claim an assignment is medically appropriate.
 */

export interface MatchExplanation {
  itemId: string;
  requestId: string;
  checks: CheckResult[];
  cost: CostBreakdown;
  /** Other open requests this item could also have served. */
  competingRequests: { requestId: string; outcome: 'matched-elsewhere' | 'unmatched'; matchedItemId?: string }[];
  /** Other eligible items that could have served this request. */
  alternativeItems: { itemId: string; outcome: 'used-elsewhere' | 'unused'; usedByRequestId?: string }[];
  rationale: string[];
  /**
   * Things the engine did NOT check for this pair, because the request did not
   * state a requirement or the item's attribute is not recorded. These are not
   * failures (the pair is still valid); they are open questions for a person.
   */
  notChecked: string[];
  /** What a coordinator should confirm with the recipient before handoff. */
  confirmBeforeHandoff: string[];
}

/** Requirements the engine could not evaluate for a valid pair (presentation only; never affects eligibility). */
export function uncheckedRequirements(item: EngineItem, req: EngineRequest): string[] {
  const out: string[] = [];
  const seated = item.type === 'Manual wheelchair' || item.type === 'Transport chair';
  const walking = item.type === 'Walker' || item.type === 'Rollator';
  if (req.maxOverallWidth == null)
    out.push(item.overallWidth == null ? 'Doorway fit: the request gives no doorway width and the item’s overall width is not recorded.' : `Doorway fit: the request gives no doorway width (the item is ${item.overallWidth}" wide).`);
  if (seated && req.seatDepth == null)
    out.push(item.seatDepth == null ? 'Seat depth: neither the need nor the item’s depth is recorded.' : `Seat depth: the request does not state a need (the item is ${item.seatDepth}" deep).`);
  if (walking && req.handleHeight == null)
    out.push(item.handleHeightMin == null || item.handleHeightMax == null ? 'Handle height: neither the need nor the item’s range is recorded.' : `Handle height: the request does not state a need (the item adjusts ${item.handleHeightMin}–${item.handleHeightMax}").`);
  if (!req.needsFoldable && item.foldable == null) out.push('Folding: not required by the request; whether the item folds is not recorded.');
  if (req.maxTravelMiles == null && !req.needsDelivery && !item.canDeliver) out.push('Travel: the request gives no travel limit, so distance was weighed as a preference only.');
  return out;
}

export function explainMatch(
  match: MatchRecord,
  items: EngineItem[],
  requests: EngineRequest[],
  result: AllocationResult,
  opts: EngineOptions = {},
): MatchExplanation {
  const item = items.find((i) => i.id === match.itemId);
  const req = requests.find((r) => r.id === match.requestId);
  if (!item || !req) throw new Error('Match refers to unknown item or request');
  const vetoed = opts.vetoedPairs;
  const reqToItem = new Map(result.matches.map((m) => [m.requestId, m.itemId]));
  const itemToReq = new Map(result.matches.map((m) => [m.itemId, m.requestId]));

  const competingRequests = requests
    .filter((r) => r.id !== req.id && r.open && isCompatible(item, r, vetoed))
    .map((r) => {
      const other = reqToItem.get(r.id);
      return other
        ? { requestId: r.id, outcome: 'matched-elsewhere' as const, matchedItemId: other }
        : { requestId: r.id, outcome: 'unmatched' as const };
    });
  const alternativeItems = items
    .filter((i) => i.id !== item.id && i.eligible && isCompatible(i, req, vetoed))
    .map((i) => {
      const used = itemToReq.get(i.id);
      return used ? { itemId: i.id, outcome: 'used-elsewhere' as const, usedByRequestId: used } : { itemId: i.id, outcome: 'unused' as const };
    });

  const c = match.cost;
  const rationale: string[] = [];
  rationale.push('All hard requirements pass: approved and available, accepted type, weight capacity' + (c.seatDiff || item.seatWidth != null ? ', seat width within 1 inch.' : '.'));
  rationale.push(
    `Priority score for this request: urgency ${URGENCY_LABEL[req.urgency]} (+${c.urgencyReward}) and ${req.waitingDays} days waiting (+${c.waitingReward}).`,
  );
  const checks = checkCompatibility(item, req, vetoed, c.miles, c.distanceEstimated !== false).checks;
  const extra = checks.filter((k) => ['seatDepth', 'width', 'fold', 'handle', 'brakes', 'delivery', 'travel'].includes(k.key));
  if (extra.length) rationale.push(`Also meets ${extra.length} stated requirement(s): ${extra.map((k) => k.detail).join('; ')}.`);
  if (c.deadlineReward) rationale.push(`Needed soon (deadline bonus +${c.deadlineReward}).`);
  rationale.push(`Trip and fit cost: ${c.miles.toFixed(1)} mi ${c.distanceEstimated === false ? 'by road' : 'straight-line estimate'} (−${c.distancePenalty.toFixed(1)})` + (c.seatDiff ? `, ${c.seatDiff}" seat difference (−${c.fitPenalty}).` : '.'));
  if (c.prefsMet?.length) rationale.push(`Preferences met: ${c.prefsMet.join(', ')}.`);
  if (c.prefsUnmet?.length) rationale.push(`Preferences not met: ${c.prefsUnmet.join(', ')} (−${c.preferencePenalty ?? 0}); preferences never block a match.`);
  const unmatchedCompetitors = competingRequests.filter((x) => x.outcome === 'unmatched');
  if (competingRequests.length === 0) {
    rationale.push('No other open request could use this item, so assigning it here cost nobody else a match.');
  } else if (unmatchedCompetitors.length === 0) {
    rationale.push(`${competingRequests.length} other request(s) could use this item, but every one of them was filled with a different item.`);
  } else {
    rationale.push(
      `${unmatchedCompetitors.length} other compatible request(s) remain unmatched (${unmatchedCompetitors.map((x) => x.requestId).join(', ')}). ` +
        'Giving this item to one of them instead would not fill more requests in total and would score lower on urgency, waiting time or distance.',
    );
  }
  if (alternativeItems.length === 0) rationale.push('This was the only eligible item that fits this request.');
  const notChecked = uncheckedRequirements(item, req);
  const confirmBeforeHandoff = [
    'Confirm the fit with the person (or their caregiver or clinician) before handoff. MobilityRelay checks recorded measurements only; it does not assess medical suitability.',
    ...(notChecked.length ? ['Ask about the points the engine could not check (listed above).'] : []),
    ...(item.type === 'Rollator' ? ['Test the brakes again at handoff.'] : []),
    `Confirm the person’s weight is within the item’s limit (needs ${req.weight} lb; label recorded at inspection: ${item.weightLimit} lb).`,
    req.needsDelivery || item.canDeliver ? 'Arrange delivery details.' : 'Agree a pickup time and place.',
    ...(req.maxTravelMiles != null && !item.canDeliver && c.distanceEstimated !== false
      ? [`Confirm the trip: the ${req.maxTravelMiles}-mile travel limit was checked with a straight-line estimate (allowing for roads ${Math.round((ROAD_DETOUR_FACTOR - 1) * 100)}% longer), not a routed distance.`]
      : []),
  ];
  return { itemId: item.id, requestId: req.id, checks, cost: c, competingRequests, alternativeItems, rationale, notChecked, confirmBeforeHandoff };
}

export type UnmatchedReason =
  | { kind: 'no-compatible-item'; nearMisses: { itemId: string; failed: string[] }[] }
  | { kind: 'compatible-items-assigned'; holders: { itemId: string; requestId: string }[] };

/** Why is a request unmatched? Either nothing fits, or everything that fits went to others. */
export function explainUnmatched(requestId: string, items: EngineItem[], requests: EngineRequest[], result: AllocationResult, opts: EngineOptions = {}): UnmatchedReason {
  const req = requests.find((r) => r.id === requestId);
  if (!req) throw new Error('Unknown request');
  const compat = items.filter((i) => i.eligible && isCompatible(i, req, opts.vetoedPairs));
  if (compat.length === 0) {
    const nearMisses = items
      .filter((i) => i.eligible && req.accepts.includes(i.type))
      .map((i) => ({ itemId: i.id, failed: checkCompatibility(i, req, opts.vetoedPairs).checks.filter((c) => !c.pass).map((c) => c.detail) }))
      .slice(0, 5);
    return { kind: 'no-compatible-item', nearMisses };
  }
  const itemToReq = new Map(result.matches.map((m) => [m.itemId, m.requestId]));
  return {
    kind: 'compatible-items-assigned',
    holders: compat.map((i) => ({ itemId: i.id, requestId: itemToReq.get(i.id) ?? '' })).filter((h) => h.requestId),
  };
}

/** Pairs that differ between two results. */
export function diffAssignments(before: AllocationResult, after: AllocationResult) {
  const b = new Map(before.matches.map((m) => [m.requestId, m.itemId]));
  const a = new Map(after.matches.map((m) => [m.requestId, m.itemId]));
  const gained: string[] = [];
  const lost: string[] = [];
  const changed: { requestId: string; from: string; to: string }[] = [];
  for (const [rid, iid] of a) {
    const prev = b.get(rid);
    if (!prev) gained.push(rid);
    else if (prev !== iid) changed.push({ requestId: rid, from: prev, to: iid });
  }
  for (const rid of b.keys()) if (!a.has(rid)) lost.push(rid);
  return { gained, lost, changed, unchanged: [...a].filter(([rid, iid]) => b.get(rid) === iid).length };
}

export interface OverrideImpact {
  feasible: boolean;
  reason?: string;
  baseline: AllocationResult;
  override: AllocationResult | null;
  baselineMetrics: AllocationMetrics;
  overrideMetrics: AllocationMetrics | null;
  /** Requests that had a match in the optimal plan but lose it under the override. */
  displaced: string[];
  /** Displaced requests for which the overridden item was their ONLY compatible item. */
  displacedOnlyOption: string[];
  newlyMatched: string[];
  reassigned: { requestId: string; from: string; to: string }[];
  delta: { filled: number; urgentFilled: number; avgMiles: number };
}

/**
 * Assignment Impact Explorer.
 *
 * "What happens to everyone else if I manually reserve item X for request Y?"
 * We fix the pair (X, Y), remove both from the pool, re-optimize everything
 * else, and compare with the unconstrained global optimum. This reveals when a
 * manual choice would take the only compatible item away from someone else.
 */
export function evaluateOverride(itemId: string, requestId: string, items: EngineItem[], requests: EngineRequest[], opts: EngineOptions = {}): OverrideImpact {
  const baseline = optimize(items, requests, opts);
  const baselineMetrics = computeMetrics(baseline, items, requests);
  const item = items.find((i) => i.id === itemId);
  const req = requests.find((r) => r.id === requestId);
  const fail = (reason: string): OverrideImpact => ({
    feasible: false,
    reason,
    baseline,
    override: null,
    baselineMetrics,
    overrideMetrics: null,
    displaced: [],
    displacedOnlyOption: [],
    newlyMatched: [],
    reassigned: [],
    delta: { filled: 0, urgentFilled: 0, avgMiles: 0 },
  });
  if (!item || !req) return fail('Unknown item or request.');
  const report = checkCompatibility(item, req, opts.vetoedPairs);
  if (!report.compatible) return fail('This pairing breaks a hard requirement: ' + report.checks.filter((c) => !c.pass).map((c) => c.detail).join('; ') + '.');

  const restItems = items.filter((i) => i.id !== itemId);
  const restReqs = requests.filter((r) => r.id !== requestId);
  const rest = optimize(restItems, restReqs, opts);
  const forced = optimize([item], [req], opts).matches[0]!;
  const override: AllocationResult = { ...rest, matches: [forced, ...rest.matches], unmatchedRequestIds: rest.unmatchedRequestIds, unusedItemIds: rest.unusedItemIds };
  const overrideMetrics = computeMetrics(override, items, requests);
  const d = diffAssignments(baseline, override);
  const displacedOnlyOption = d.lost.filter((rid) => {
    const r = requests.find((x) => x.id === rid)!;
    const compat = items.filter((i) => i.eligible && isCompatible(i, r, opts.vetoedPairs));
    return compat.length === 1 && compat[0]!.id === itemId;
  });
  return {
    feasible: true,
    baseline,
    override,
    baselineMetrics,
    overrideMetrics,
    displaced: d.lost,
    displacedOnlyOption,
    newlyMatched: d.gained,
    reassigned: d.changed,
    delta: {
      filled: overrideMetrics.filled - baselineMetrics.filled,
      urgentFilled: overrideMetrics.urgentFilled - baselineMetrics.urgentFilled,
      avgMiles: overrideMetrics.avgMiles - baselineMetrics.avgMiles,
    },
  };
}

/** Convenience: run both methods on identical input. */
export function compareMethods(items: EngineItem[], requests: EngineRequest[], opts: EngineOptions = {}) {
  const fcfs = firstComeFirstServed(items, requests, opts);
  const opt = optimize(items, requests, opts);
  return {
    fcfs,
    opt,
    fcfsMetrics: computeMetrics(fcfs, items, requests),
    optMetrics: computeMetrics(opt, items, requests),
    diff: diffAssignments(fcfs, opt),
  };
}

export { pairKey };

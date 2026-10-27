# MobilityRelay

**Every donated wheelchair, matched to the person it fits.**

MobilityRelay helps equipment-reuse organizations assign inspected, approved mobility equipment (wheelchairs, walkers, rollators, knee scooters, shower chairs) across their whole waiting list at once, instead of first-come, first-served.

Built for the 2026 Congressional App Challenge. All data in the app is simulated.

## The problem

People leaving the hospital, recovering from surgery or waiting on insurance approval often need mobility equipment they can't afford, while usable equipment sits idle. Reuse nonprofits already collect and give it away, but matching is hard: seat width, weight limits, urgency and distance all matter. On a first-come listing board, an early request can take the only item that fits someone later in line.

## What the app does

- **Coordinator console:** approve or reject donated items (pending items are never matched), add requests, withdraw items, confirm handoffs, and see a handoff log.
- **Matching engine:** proposes assignments for the whole queue and recomputes instantly whenever anything changes.
- **Side-by-side comparison:** every change re-runs both MobilityRelay and a first-come, first-served baseline.
- **Experiment:** runs hundreds of seeded random scenarios through both methods and reports the results live.

## How the engine works

Allocation is solved as a minimum-cost assignment with the **Hungarian algorithm** (O(n³)).

Hard constraints (a pair is allowed only if all hold): the item is approved by staff; its type is one the request accepts; its weight limit is at least the person's weight; for wheelchairs, seat width is within 1 inch.

Cost for an allowed pair:

```
cost = -(100000 + 120 × urgency + 2 × daysWaiting) + miles + 4 × |seat width difference|
```

The 100,000 term dominates, so the engine first fills as many requests as possible, then favors urgent and longer-waiting requests, then closer fit and shorter trips. The matrix is padded with zero-cost dummies so more requests than items works.

**Baseline:** requests in arrival order each take the nearest suitable item still free, a deliberately strong baseline.

## Results (simulated)

200 scenarios, 24 items and 32 requests each, seeds 2026–2225:

| Average per scenario | First-come | MobilityRelay |
| --- | --- | --- |
| Requests filled (of 32) | 20.60 | 21.05 |
| Urgent requests filled | 64.8% | 91.8% |
| Miles per match | 13.5 | 12.2 |

MobilityRelay filled more requests in 77 scenarios, tied in 123 and never filled fewer. Reproduce these numbers in the app's Evidence section.

## Run it

No build step and no server. Open `index.html` in a browser, or enable GitHub Pages (Settings → Pages → Deploy from branch → `main` / root).

## Tests

Open `tests/engine.test.html` in a browser. It checks the solver against brute force on 300 random matrices, confirms no assignment ever breaks a constraint or reuses an item, confirms pending items are never matched, and confirms the optimizer never fills fewer requests than the baseline.

## Safety

Only trained staff decide whether equipment is safe and suitable; the app never auto-approves or auto-ships. It gives no medical advice. The demo stores initials only.

## Next steps

Interview reuse nonprofits, add accounts and a hosted database, replace straight-line distance with drive times, and pilot with one Charlotte-area organization.

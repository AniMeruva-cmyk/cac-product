# Submission Description (draft for the Congressional App Challenge form)

> Edit this into your own voice before submitting. Every claim below matches implemented functionality; keep it that way.

**App name:** MobilityRelay

**Tagline:** Every donated wheelchair, matched to the person it fits.

## What does your app do? (short)

MobilityRelay helps nonprofit equipment-reuse programs give donated wheelchairs, walkers, rollators, knee scooters and shower chairs to the people they actually fit. Instead of first-come, first-served, it looks at all approved equipment and everyone waiting at the same time and finds the assignment that helps the most people. It then favors urgent and long-waiting requests and keeps trips short. Coordinators inspect and approve every donation, see a plain-language explanation for every proposed match, check how a manual override would affect others, and track each handoff from approval to completion.

## The problem

People leaving the hospital or recovering from injury often need mobility equipment they can't afford, while usable equipment sits unused. Reuse organizations bridge that gap, but matching is hard: weight capacity and seat width must fit, needs differ in urgency, and the queue changes daily. On a first-come listing board, an early request can take the only item that fits someone later in line.

## How it works (technical)

- **Matching engine:** a minimum-cost assignment solved with the Hungarian algorithm (O(n³)). Hard constraints (staff approval, accepted type, weight capacity, seat width within 1 inch) are enforced as filters. The cost function puts filling the most requests first, then urgency and waiting time, then distance and seat fit.
- **Explainability:** every proposal shows its constraint checks, score terms and competing requests. An Impact Explorer shows who would lose a match if a coordinator overrode the plan.
- **Evidence:** a seeded simulation lab compares the optimizer with a strong first-come baseline on identical data. Across 200 simulated scenarios, MobilityRelay filled an average of 21.05 requests vs. 20.60, filled 91.8% of urgent requests vs. 64.8%, and never filled fewer (simulated, not real-world results).
- **Engineering:** Next.js and TypeScript. Supabase Postgres with row-level security and server-side functions, so state transitions cannot be bypassed and equipment can never be double-booked. 94 automated unit, integration and security tests, plus 22 browser and accessibility tests. A no-login demo mode with a fictional organization.

## Who it's for

Coordinators at durable-medical-equipment reuse programs and loan closets.

## What's next

Interview Charlotte-area reuse organizations, run a pilot with de-identified inventory, add drive-time distances, and let each organization tune its priority weights.

## Honesty notes

All demo data is synthetic, and "Charlotte Mobility Exchange" is fictional. No real-world impact has been measured yet. MobilityRelay does not make medical decisions.

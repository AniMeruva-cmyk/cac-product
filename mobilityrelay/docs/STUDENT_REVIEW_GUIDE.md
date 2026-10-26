# Student Review Guide

You will be asked how this works. Go through this guide yourself, run each thing, and change code where your judgment differs. Each item lists what to read, what to try and what to be able to explain.

## Must review personally (highest priority)

| # | File | Try this | Be able to explain |
| --- | --- | --- | --- |
| 1 | `src/lib/engine/compatibility.ts` | Change the seat tolerance to 2 and run `npm test`. See which tests fail, then change it back. | The four hard rules, and why they are filters rather than costs. |
| 2 | `src/lib/engine/hungarian.ts` | Run `npx vitest run tests/unit/hungarian.test.ts`. Solve a 3×3 example by hand. | What the algorithm guarantees, why it is O(n³), and how brute force proves it on small inputs. |
| 3 | `src/lib/engine/allocate.ts` (`optimize`, `dominantFillReward`, `firstComeFirstServed`) | Read the dominance proof in the comment. Run `npm run experiment`. | Dummy padding, the 0-cost trick for infeasible pairs, why "fill more" comes first, and how the baseline differs. |
| 4 | `src/lib/engine/explain.ts` (`evaluateOverride`) | In the app, open the Impact Explorer for an unmatched request. | What happens to others when you override, and why that matters for fairness. |
| 5 | `src/lib/domain/commands.ts` | Try to mark a handoff complete before it is handed off. | The handoff state machine, and how double booking is prevented. |
| 6 | `supabase/migrations/0001_schema.sql` (RLS and the partial unique indexes) | Run `npx vitest run tests/integration/database.test.ts`. | Why the browser cannot bypass the rules, and how organizations are isolated. |
| 7 | `tests/unit/legacy-parity.test.ts` | Run it. | How we proved the new engine reproduces your original prototype and README numbers. |

## Decision checkpoints (make and document these yourself)

Write your decision and reasoning in a short note, or edit the code and docs. Each one is a real design choice:

1. **Urgency vs. waiting weights.** Right now one urgency level equals 60 days of waiting. Is that right for a real exchange? *(Edit `LEGACY_WEIGHTS` usage, or add an organization-level setting.)*
2. **Seat tolerance.** Is ±1 inch the right rule, or should it depend on the chair type?
3. **Verification.** Should unverified requests be excluded from matching (current behavior), or shown as "provisional"?
4. **Reservation window.** The default hold is 3 days. What should a real organization use?
5. **Transport chairs.** They count as "seated" (seat width applies). Do you agree?
6. **Unknown regions.** v2 refuses to guess a distance. Is that the right safety choice?
7. **Fairness trade-off.** The optimizer can make one person wait longer so more people are helped. When should a coordinator override it? Write your guideline.

## Five-minute self-test

- Reset the demo, run matching, and explain *one* proposal out loud using only what's on screen.
- On the Compare page (six-person example), explain why first-come fills only 4.
- In the Evidence lab, change the urgency mix to "urgent-heavy". Predict the effect first, then run it.
- Answer: "What would you need before using this with real people?" (A pilot, privacy review, drive-time distances, staff training, and validated weights.)

## New items to understand before judging (26 Oct)

1. Why the database, not the browser, is the final authority on safety (`0004_safety.sql`, `_mr_incompatibility`), and how the safety tests prove it.
2. Why an unknown measurement fails a requirement, and why a rollator needs an explicit passing brake check.
3. Lexicographic objective: "help the most people" first, weights second. Be ready to explain why an urgent request can stay unmatched (see `/demo/policy`).
4. How the Assignment Explorer computes the impact of an override (it re-runs the optimizer with that pair fixed).
5. Accessibility choices: rem-based 18px text, text-size preference that multiplies the browser setting, 48px targets, error summaries, plain-language statuses.
6. What is simulated (all results) versus real (the code, the database rules, the tests).

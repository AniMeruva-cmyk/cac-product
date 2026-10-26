# Congressional App Challenge 2026: submission kit

**Deadline (verified 26 Oct 2026 on a House member's official CAC page): Monday, October 26, 2026, 12:00 p.m. ET.** Required: the app, a demo video of 3 minutes or less, participant names, app name, one-sentence purpose, target audience, tools and languages, how it works, and answers about title, purpose, inspiration, goals and technical difficulties. No video has been recorded by this tooling; the student must record and submit it.

Anything marked **[student]** must be written or confirmed by the student in their own words.

## Form answers (drafts to edit)

- **App name:** MobilityRelay
- **Purpose (one sentence):** MobilityRelay helps local equipment-reuse organizations match donated wheelchairs, walkers and other mobility aids to the people who need them, safely and fairly, by optimizing across the whole waiting list instead of first-come, first-served.
- **Target audience:** Nonprofit equipment closets and loan programs (coordinators), people who need mobility equipment and their caregivers (many of them older adults), and people donating equipment.
- **Tools and languages:** TypeScript, React, Next.js, Tailwind CSS, PostgreSQL (Supabase: authentication, row-level security, SQL functions), MapLibre with OpenStreetMap data, Vitest, Playwright, axe-core. AI coding assistance: Claude (Anthropic) — see AI disclosure.
- **How it works:** Staff inspect donated equipment with a checklist; only approved items can be matched. Requests list practical needs (weight, seat size, doorway width, travel limit). The matching engine scores every compatible item–person pair, rules out any pair that breaks a safety or size rule, and solves the whole table at once with the Hungarian algorithm, so the most people get equipment, urgent and long-waiting requests are favored, and trips stay short. A coordinator reviews each proposed match with a plain-language explanation and approves it; the database re-checks every rule before anything is reserved.
- **Inspiration [student]:** _…_
- **Technical difficulties and solutions (examples the student can adapt):** making the optimizer "fill the most requests first" exact (a dominant fill reward that scales with problem size, proven against brute force); keeping the database the final authority on safety (rules re-checked in SQL so a modified browser cannot approve an unsafe pairing); treating unknown measurements conservatively (an unrecorded rollator brake check is treated as failed); reproducing the original prototype's published results exactly after porting to TypeScript (400-seed parity tests); accessibility for older users (18 px text, text-size controls, large targets, plain language).

## Three-minute demo outline (reliable routes, no account needed)

| Time | Route | What to show and say |
| --- | --- | --- |
| 0:00–0:20 | `/` | The problem in one line. Point to "Find equipment / Donate equipment" and the Text size button (older users). |
| 0:20–0:55 | `/` comparison, or `/demo/showcase` scene 1 | Switch First come → MobilityRelay: 4 of 6 → 5 of 6. "The urgent request L.W. is helped because the optimizer gives D.P. a different chair that also fits." |
| 0:55–1:25 | `/demo/showcase` scene 2 | Pick a request, set a travel limit or doorway width: the plan changes and the reason is shown. "Safety and size rules are never traded away." |
| 1:25–2:00 | scene 3 | Choose an item: who can use it, the exact failing rule for everyone else, and what an override would cost the rest of the list. |
| 2:00–2:30 | `/demo/inventory` → `/demo/matching` → `/demo/handoffs` | Inspect with the checklist (rollator brakes must pass), run matching, approve, reserve, hand off. Audit trail. |
| 2:30–2:50 | scene 5 / `/demo/policy` | 200 simulated scenarios + brute-force check 100/100; policy table shows weights are human choices. "Simulated, not real-world results." |
| 2:50–3:00 | `/` | Pilot plan and thanks. |

### Spoken script (about 420 words) [student: rewrite in your own voice]

"Hi, I'm ___. Every day, wheelchairs and walkers sit unused in closets while people leaving the hospital wait weeks for one. Local reuse programs collect this equipment, but deciding who gets what is harder than it looks…" (continue following the outline: problem → 4 vs 5 → safety rules → explainability → real workflow → evidence → honesty about simulation and the pilot plan).

## Technical explanation (for judges)

1. **Model:** bipartite assignment between approved items and verified requests. Hard rules (type, weight capacity, seat width ±1", seat depth ±2", doorway width, folding, handle height, rollator brakes, delivery, travel limit, coordinator vetoes) define which pairs are allowed; unknown measurements fail a stated requirement.
2. **Objective (lexicographic):** first maximize the number of people matched; then, among those plans, minimize a weighted cost (urgency and waiting reduce cost; distance and seat mismatch increase it; unmet preferences add a penalty). Lexicographic order is exact because the fill reward is set larger than twice the largest possible sum of secondary terms.
3. **Algorithm:** Hungarian algorithm, O(n³), with zero-cost padding for unbalanced pools; verified against brute force on 500+ random matrices and 400 small allocation problems.
4. **Safety architecture:** the optimizer runs in the coordinator's browser, but approval happens in a PostgreSQL function that re-checks every rule inside a transaction with row locks; partial unique indexes make double booking impossible.
5. **Transparency:** per-match explanations, Assignment Explorer (failing rule per person, override impact), policy comparison.

## Originality summary

The Hungarian algorithm is a classic (Kuhn, 1955); MobilityRelay does not claim to have invented it. The contribution is applying global assignment to donated mobility equipment with: problem-specific safety rules that cannot be weighted away, conservative handling of unknown measurements, explanations and override impact that keep a person in charge, transparent priority policies, and the full donation → inspection → request → match → reservation → handoff workflow with an audit trail.

## Limitations (say these honestly)

- Not yet piloted with a real organization; no real handoffs have happened.
- All results are simulations on synthetic data.
- Distances are straight-line estimates between town centres (a road-distance provider can be plugged in but none is configured).
- The Spanish translation was AI-assisted and needs review by a fluent speaker.
- No usability study with older adults has been run yet (protocol in `USABILITY_TEST_PROTOCOL.md`).
- Not a medical tool; it records practical needs only.

## Judge FAQ

- **Is this real or a mockup?** Both modes are real code. `/demo` runs the full workflow on fictional data in your browser; the live service uses a real database with accounts, but no organization has joined yet.
- **Couldn't someone bypass the rules?** No: the database re-checks every rule at approval (tests call the database directly to try).
- **Does urgency always win?** No. Helping the most people comes first; urgency is a weighted preference among plans that help equally many. The policy page shows this.
- **Is the algorithm yours?** The algorithm is classic; the modelling, rules, explanations and workflow are the project's.
- **How do you know it's optimal?** Compared against brute force on small cases (100/100 live in the showcase; 400 in tests).
- **What about privacy?** Initials only, no medical information, public locations rounded to about a mile, photos stripped of metadata, row-level security on every table.

## Fallback plan if the hosted database is down

Everything in the demo runs without the database: use `/demo/showcase`, `/demo/dashboard`, `/demo/matching`, `/demo/handoffs`, `/demo/policy`, `/evidence`. If the whole site is unreachable, run locally: `npm ci && npm run build && npm start`, then open `http://localhost:3000/demo/showcase`. Record the video from the demo routes in advance.

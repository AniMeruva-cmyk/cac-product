<div align="center">

# MobilityRelay

**The right equipment. The right person.**

A coordination platform that helps nonprofit equipment-reuse programs match donated wheelchairs, walkers and other mobility equipment to the people they actually fit, across the whole waiting list at once.

Congressional App Challenge 2026

[Live application](https://mobilityrelay.vercel.app/) · [Interactive demonstration](https://mobilityrelay.vercel.app/demo/showcase) · [Technical documentation](mobilityrelay/docs/TECHNICAL_ARCHITECTURE.md) · [Algorithm explanation](mobilityrelay/docs/ALGORITHM_EXPLANATION.md)

![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-15.5%20%2F%2016.4-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19.1-149ECA?logo=react&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?logo=supabase&logoColor=white)

</div>

> [!IMPORTANT]
> **No organization is using MobilityRelay yet.** There is no partnership and no real handoff has been completed. All demonstration data is synthetic, "Charlotte Mobility Exchange" is a fictional organization, and every result reported below comes from simulations, not from real recipients. MobilityRelay records logistical fit only. It is not a medical device and gives no medical advice. Trained staff decide whether equipment is safe and suitable for a person.

<details>
<summary><strong>Contents</strong></summary>

1. [Release status](#release-status)
2. [Project overview](#project-overview)
3. [The problem](#the-problem)
4. [Our solution](#our-solution)
5. [Features](#features)
6. [How the matching algorithm works](#how-the-matching-algorithm-works)
7. [Results and evidence](#results-and-evidence)
8. [Technology stack](#technology-stack)
9. [System architecture](#system-architecture)
10. [Repository structure](#repository-structure)
11. [Installation and local development](#installation-and-local-development)
12. [Database architecture](#database-architecture)
13. [Security and privacy](#security-and-privacy)
14. [Accessibility](#accessibility)
15. [Testing and verification](#testing-and-verification)
16. [Development challenges](#development-challenges)
17. [Project limitations](#project-limitations)
18. [Roadmap](#roadmap)
19. [AI assistance disclosure](#ai-assistance-disclosure)
20. [Credits and license](#credits-and-license)

</details>

---

## Release status

The project exists in two versions. This README describes both and labels every difference.

| | **Production (release A)** | **Development branches `pilot-readiness` → `release-candidate`** |
|---|---|---|
| What it is | The Congressional App Challenge submission | Pilot-readiness work done after the submission |
| Where | [mobilityrelay.vercel.app](https://mobilityrelay.vercel.app/), built from `main` | Branch `release-candidate` (built on `pilot-readiness`). **Not deployed.** |
| Framework | Next.js 15.5.28, Zod 3.25, MapLibre GL 4.7, Vitest 3.2 | Next.js 16.4.3, Zod 4.6, MapLibre GL 6.16, Vitest 5.0 |
| Database migrations | `0001`–`0004` (applied to the live Supabase project) | `0001`–`0010` (`0005`–`0010` not applied to production) |
| Spanish | Navigation, homepage, display settings, search questions, footer | Every customer page, including information and policy pages; staff pages say in Spanish that they are English-only |
| Tests (latest recorded) | Vitest 143/143, Playwright 54/54, original prototype 10/10 | Vitest 212/212, Playwright 74/74, original prototype 10/10; against real Supabase servers (local stack): 48 API tests and 8 browser journeys |

Branch-only features are marked **(branch)** throughout this document. Anything unmarked exists in both versions. The deployment process for the branch (a separate staging database and a Vercel preview first) is in [DEPLOYMENT.md §6](mobilityrelay/docs/DEPLOYMENT.md#6-staging-before-production-branch-pilot-readiness).

---

## Project overview

MobilityRelay is a web application for **durable medical equipment reuse programs**: loan closets, Area Agency on Aging programs, faith-based closets and similar nonprofits that collect used mobility equipment and give it to people who need it.

It connects three groups:

- **Donors** offer equipment they no longer need and record its measurements.
- **Recipients** (or a helper or caseworker acting with their consent) describe what they need: the type of equipment, their weight, seat width, doorway width, whether it must fold, how far they can travel.
- **Organizations** inspect donated equipment, verify requests, run the matching engine, approve or reject each proposed match, and coordinate the handoff.

**Donating equipment is not the same as matching it.** A wheelchair is only useful to someone whose body, home and transportation it fits. A 16-inch seat is too narrow for someone who needs 20 inches; a chair that does not fold cannot go in a small car; a rollator rated for 250 lb is unsafe for a 300 lb user. A listing board that hands items out in arrival order lets an early request take the only item that would have fitted someone later in line, even when a different item would have served the early request just as well.

MobilityRelay looks at **every available item and every waiting request together** and computes the set of assignments that serves the most people, while never breaking a safety or fit rule. It then explains each proposal in plain language and leaves the decision to a coordinator.

What separates it from a donation marketplace:

| A donation marketplace | MobilityRelay |
|---|---|
| Lists items; the first person to ask gets them | Computes a globally optimal assignment across the whole queue |
| Fit is the recipient's problem | Weight capacity, seat width, seat depth, doorway width, folding, handle height, brakes, delivery and travel distance are enforced as hard rules |
| Anything can be listed | Equipment is matchable only after a recorded, type-specific inspection |
| The software decides, or nobody does | Every match is approved by a person, and the database re-checks every rule at approval |
| No record | Append-only audit trail of every action and every override reason |

---

## The problem

Matching donated mobility equipment is a constrained allocation problem that is easy to get wrong by hand:

- **Wheelchair dimensions differ.** Seat widths commonly range from about 16 to 22 inches. A seat that is too narrow is unusable; one that is much too wide gives poor support. MobilityRelay accepts at most a 1-inch difference in seat width and 2 inches in seat depth.
- **Weight limits are safety limits.** Every item has a rated capacity. An item rated below the user's weight is never a valid match, no matter how close or convenient it is.
- **Compatibility goes beyond the item.** A recipient's front door may be 26 inches wide. Their only car may need a folding chair. A walker's handle height must adjust to their height.
- **Inspections matter.** Donated equipment can have worn brakes, cracked frames or missing parts. A rollator with untested brakes should never reach anyone.
- **Some requests are urgent.** A person being discharged from hospital next week needs equipment sooner than someone planning ahead.
- **Transportation is limited.** Many recipients cannot travel far, and only some items can be delivered.
- **Inventory is scarce.** There are usually more requests than suitable items.

**Why first-come, first-served falls short.** Suppose a program has a 20-inch and an 18-inch wheelchair, and two people are waiting. Alex asked first and fits either chair; Jordan asked second and needs 20 inches. If Alex is given the nearest chair and it happens to be the 20-inch one, Jordan gets nothing. Looking at both requests together gives Alex the 18-inch chair and Jordan the 20-inch chair: two people helped instead of one. The interactive demo walks through a larger version of this: five items and six people, where arrival order helps four and the optimizer helps five, including the urgent request.

---

## Our solution

```mermaid
flowchart TD
    A["1. Donor submits equipment<br/>type, measurements, photos, pickup"] --> B["2. Organization receives and inspects<br/>type-specific checklist"]
    C["3. Recipient submits a request<br/>needs, measurements, travel, deadline"] --> D["4. Organization verifies the request"]
    B -->|approved and available| E["5. Matching engine checks compatibility<br/>every hard rule, every item-request pair"]
    D -->|verified and active| E
    E --> F["6. Hungarian algorithm computes<br/>the optimal set of assignments"]
    F --> G{"7. Coordinator reviews<br/>each proposal and explanation"}
    G -->|reject| H["Pairing vetoed<br/>excluded from future runs"]
    G -->|approve| I["Database re-checks every rule<br/>in one transaction"]
    I --> J["8. Equipment reserved<br/>hold window starts"]
    J --> K["9. Handoff coordinated<br/>pickup or delivery"]
    K --> L["10. Completed and recorded<br/>audit trail and notifications"]
```

1. **Donor submits equipment** through a six-step form with measurements, condition, pickup details and photos. New equipment always starts as *pending*.
2. **The organization inspects it** with a checklist specific to the equipment type. Approval requires every check to be answered and passed; rollators require a passing brake test. "Needs more information" keeps the item out of matching and notifies the donor.
3. **The recipient submits a request** with practical requirements: equipment types accepted, weight, seat width, doorway width, folding, delivery or a travel limit, and a deadline. Requests store initials or a pseudonym, never a full name or medical details.
4. **The organization verifies the request** by its own intake procedure. Unverified requests are never matched.
5. **The matching engine evaluates compatibility** for every approved item and every verified request.
6. **Optimization produces assignments** that serve the largest possible number of people, then weigh urgency, waiting time, distance and fit.
7. **A coordinator reviews each proposal**, with its explanation, and approves or rejects it. A coordinator can also override the engine with a written reason, after seeing what the override would cost others.
8. **The equipment is reserved** for a configurable hold window (1–30 days, default 3). If the window passes, the reservation expires and both sides return to the pool automatically.
9. **The handoff is coordinated**: pickup or delivery, with private messages between the recipient and the organization.
10. **The transaction is completed and recorded.** Donor and recipient are notified at each step and every action is written to the audit trail.

---

## Features

Availability key: **Production** = live at mobilityrelay.vercel.app (the live platform pages need the organization's Supabase project; no organization is using it yet). **Demo** = available in the browser-only demonstration at `/demo` with synthetic data. **(branch)** = only on `pilot-readiness`, not deployed.

### Recipient features

| Feature | Details | Availability |
|---|---|---|
| Equipment discovery | `/find` lists approved, available equipment from verified organizations, as a list or on a map (`/map`), with approximate locations only | Production |
| Search filters | Type, town and other filters kept in the URL; an optional plain-language search box ("a folding wheelchair near Matthews") turns a sentence into filters | Production |
| Equipment requests | Multi-step request form with save-and-resume drafts, measuring guides, an error summary and a check-your-answers step | Production; Demo (`/demo/recipient`) |
| Practical requirements | Doorway width, folding, handle height, seat depth, delivery or a maximum travel distance, and a "needed by" date | Production |
| Request tracking | `/account/requests` shows a plain-language status timeline, pickup details, private messages and a cancel option | Production |
| Notifications | In-app notifications at each step (`/account/notifications`), with per-user preferences. An email preference exists, but sending email requires an email provider the deployment does not include | Production |
| Assistance from coordinators | Staff can enter a request on someone's behalf ("assisted request"); the person's consent is recorded and no one gains access to another person's account | Production |
| Saved listings | Save items to review later (`/account/saved`) | Production |

### Donor features

| Feature | Details | Availability |
|---|---|---|
| Donation form | Six steps: organization, the item, measurements, pickup details, photos, check and send; edit or withdraw while still pending | Production; Demo (`/demo/donor`) |
| Measurements | Seat width and depth, overall width, weight capacity (from the label), folding, handle-height range, wheels, with measuring guides | Production |
| Photo uploads | Up to 6 JPEG/PNG/WebP photos (5 MB each). The browser re-encodes each photo to strip EXIF and location data before upload | Production. Private storage with signed URLs **(branch)** |
| Inspection tracking and status | `/account/donations` shows each item as waiting for inspection, not accepted, approved and available, set aside for someone, handed off or withdrawn; "needs more information" outcomes notify the donor | Production |
| Handoff information | Donors are notified when their item is inspected, reserved and handed off | Production |

### Organization features

| Feature | Details | Availability |
|---|---|---|
| Registration and verification | `/org/register`; organizations start unverified and cannot receive donations or requests until a platform administrator approves them (`/admin`) | Production |
| Staff and settings | Add coordinators or admins, service regions, reservation hold days, matching priority weights within safe ranges | Production |
| Accepted equipment types | The database refuses donations and requests for types the organization does not accept | **(branch)** |
| Equipment inventory | Search, filter, edit specifications (editing an approved item sends it back for re-inspection), mark unavailable or withdrawn | Production; Demo |
| Inspection checklists | Type-specific checklist with pass, fail and "needs more information" | Production; Demo |
| Request management | Verify, set urgency, cancel, close and reopen requests | Production; Demo |
| Matching dashboard | Run the optimizer, read each proposal's explanation, approve or reject, compare with first-come, first-served on the same data | Production; Demo |
| Task-first coordinator dashboard and five-part match explanations | Hard requirements, what was not checked, why this pairing, secondary preferences, what to confirm in person | **(branch)** |
| Manual overrides | Assignment Explorer shows which rule rules out a pairing; the Impact Explorer shows who would lose their match if a coordinator forces one, and flags anyone for whom it was the only option. Overrides require a reason | Production; Demo |
| Reservations and handoffs | Reserve, hand off, complete, cancel with a reason; automatic expiry of the hold window | Production; Demo |
| Audit logs | Append-only history of every action, with override and rejection reasons | Production; Demo |
| Reporting | Dashboard figures from the organization's own data | Production; Demo |
| Pilot results page and CSV export | `/org/pilot` computed from the organization's own records; CSV export of equipment, requests (pseudonyms only), handoffs and audit trail, with spreadsheet-formula protection | **(branch)** |

### Accessibility

| Feature | Availability |
|---|---|
| 18 px base text using the Atkinson Hyperlegible Next typeface; primary buttons at least 48 px tall | Production (loaded from Google Fonts); self-hosted **(branch)** |
| Text-size preference (standard, large, extra large) | Production |
| Contrast preference (standard, more), light/dark theme | Production |
| Reduced-motion preference (follows the system setting or can be set in the app) | Production |
| Keyboard navigation, skip link, visible focus, labelled errors linked to their fields | Production |
| Mobile layouts with no horizontal scrolling | Production |
| English and Spanish | Partial in production; every customer journey **(branch)**. The Spanish text was drafted with AI and has not yet been reviewed by a fluent speaker |

### Interactive demonstration

Everything under `/demo` runs in the visitor's browser with fictional data. It never contacts the database; a Playwright test watches network traffic to confirm this.

| Feature | What it shows | Availability |
|---|---|---|
| Synthetic data | A deterministic fictional organization with 48 items and 50 requests; **Reset demo data** restores it | Demo |
| Guided judge showcase (`/demo/showcase`) | Six scenes: the problem and the fix, safety rules in action, explainable decisions, the real workflow, evidence, geography | Demo |
| Matching comparison (`/demo/compare`) | First-come, first-served and the optimizer on identical input | Demo |
| Assignment Explorer | Why each person can or cannot use each item, and the cost of an override | Demo |
| Policy simulator (`/demo/policy`) | How changing priority weights changes who is helped. Urgency is a weighted preference, not an absolute priority, and this page makes that visible. A "who gains, loses or changes items" view and a still-waiting column are **(branch)** | Demo |
| Evidence lab (`/demo/evidence`) | Reproduces the published 200-scenario experiment in the browser, runs a brute-force optimality check and a timing benchmark, and downloads CSV results | Demo |
| Full coordinator workspace | Inventory, inspection, requests, matching, handoffs and audit on synthetic data | Demo |

---

## How the matching algorithm works

All engine code is in [`mobilityrelay/src/lib/engine/`](mobilityrelay/src/lib/engine/). Every function there is pure: the same input always gives the same output, with no database, React or network dependency. A longer walkthrough is in [ALGORITHM_EXPLANATION.md](mobilityrelay/docs/ALGORITHM_EXPLANATION.md).

```mermaid
flowchart LR
    R[("Stored equipment<br/>and requests")] --> AD["engine-adapter<br/>eligible = approved and available<br/>open = active and verified"]
    AD --> CP["compatibility<br/>hard rules for every pair"]
    CP --> DI["distance<br/>straight-line, or road distance<br/>if a routing server is set"]
    DI --> CO["cost matrix<br/>infeasible and dummy cells = 0"]
    CO --> HU["Hungarian algorithm<br/>O(n³) global optimum"]
    HU --> IN["interpret<br/>keep real, feasible pairs only"]
    IN --> EX["explain<br/>checks, cost terms, alternatives"]
    EX --> CR{"Coordinator<br/>approve or reject"}
    CR -->|approve| DB[("Database re-checks<br/>every hard rule")]
```

### A. Bipartite matching

The problem is modelled as a **bipartite graph**. One set of nodes is the eligible equipment (inspected, approved and not reserved); the other is the open requests (active and verified). An edge connects an item and a request only when the pair passes every hard compatibility rule. Each item can go to at most one request and each request needs at most one item, so a solution is a **matching**: a set of edges that share no endpoints.

Among all valid matchings, MobilityRelay wants the best one under a clear, ordered objective. This is the classic **assignment problem**.

### B. Hard compatibility constraints

A pair is allowed only if **every** check in [`compatibility.ts`](mobilityrelay/src/lib/engine/compatibility.ts) passes:

| Check | Rule |
|---|---|
| Inspection and availability | Item inspected and approved by staff, and currently available (not reserved, handed off or withdrawn) |
| Request open | Request active and verified by the organization |
| Equipment type | Item type is one of the types the request accepts |
| Weight capacity | Item's rated capacity ≥ the weight it must support (exactly at the limit is allowed) |
| Seat width | For manual wheelchairs and transport chairs: both widths recorded and differ by at most 1 inch |
| Seat depth | If the request states one: item depth recorded and within 2 inches |
| Doorway | If the request states a doorway width: item's overall width recorded and no wider |
| Foldability | If the request needs folding: item recorded as folding |
| Handle height | For walkers and rollators, if the request states a height: it lies within the item's recorded adjustment range |
| Rollator brakes | A rollator is matchable only if its brakes were **explicitly recorded as passing** inspection. "Not recorded" is treated the same as "failed" |
| Delivery | If the recipient needs delivery: the item can be delivered |
| Travel limit | If the recipient has a maximum travel distance: the item is within it, unless it can be delivered |
| Coordinator veto | A coordinator has not rejected this exact pairing |

**Unknown measurements fail.** If a request states a requirement and the item's matching measurement was never recorded, the check fails. The engine never recommends equipment it cannot show is compatible.

**Why these are filters, not scores.** If fit were just a penalty in the score, a large enough benefit elsewhere (a very urgent request, a very short trip) could outweigh it, and the engine might propose a chair that is too narrow or a rollator with untested brakes. Instead, an incompatible pair is not in the problem at all. No choice of weights, by any organization, can make the optimizer propose it. The database repeats the same checks when a coordinator approves a match.

### C. Optimization objective

The objective is **lexicographic**, in this order:

1. **Never violate a hard rule.** Incompatible pairs do not exist in the problem.
2. **Serve as many people as possible.**
3. **Among plans that serve equally many people, minimize a weighted cost.**

For a compatible pair of item *i* and request *j*, the cost (lower is better) is:

$$
c_{ij} = -\bigl(F + 120\,u_j + 2\,w_j\bigr) + d_{ij} + 4\,\lvert s_i - s_j\rvert \; - \; 10\max\!\bigl(0,\,14 - t_j\bigr) \; + \; 15\,p_{ij}
$$

| Symbol | Meaning |
|---|---|
| $F$ | Fill reward: a large constant that makes "one more person served" outweigh everything else |
| $u_j$ | Urgency: 1 routine, 2 soon, 3 urgent |
| $w_j$ | Days the request has been waiting |
| $d_{ij}$ | Miles between the item's pickup point and the recipient's town |
| $\lvert s_i - s_j\rvert$ | Seat-width difference in inches (seated equipment only) |
| $t_j$ | Days until the "needed by" date, if one was given (the term is 0 otherwise) |
| $p_{ij}$ | Number of unmet soft preferences (preferred type, minimum condition, folding preferred, number of wheels), if any were given |

The first line is the original prototype's formula and uses its weights unchanged. The deadline and preference terms were added later; they are exactly zero for data without deadlines or preferences, so older results are reproduced bit for bit.

**Guaranteeing "most people first".** An assignment that fills $k$ requests costs $-F\cdot k + \sum S$, where $S$ collects the secondary terms. If $m^\ast = \min(\text{items}, \text{requests})$ and $S_{\max}$ is the largest absolute secondary cost of any compatible pair, then $\lvert\sum S\rvert \le m^\ast S_{\max}$. Filling one more request always lowers the total cost when

$$
F > 2\, m^\ast\, S_{\max}.
$$

The prototype used $F = 100{,}000$. The current engine sets $F = \max\bigl(100{,}000,\ \lceil 2 m^\ast S_{\max}\rceil + 1\bigr)$ for each run, so this guarantee holds for any organization's weights and any queue size. A test shows that with a distance-only policy the fixed constant would leave requests unfilled, while the adaptive value does not.

**Urgency is a weighted preference, not an absolute priority.** One urgency level is worth 120 points, the same as 60 days of waiting. Because serving more people comes first, an urgent request can remain unmatched if serving it would leave two other people without equipment. Every unmatched request's explanation says which case applies: nothing compatible exists, or every compatible item went to someone else (and to whom). These weights are policy choices, not facts; organizations can adjust them within safe ranges, and the policy simulator shows the effect.

### D. The Hungarian algorithm

The **Hungarian algorithm** (Kuhn, 1955; Munkres, 1957) solves the assignment problem exactly: given an $n \times n$ cost matrix $C$, it finds the permutation $\sigma$ that minimizes

$$
\sum_{i=1}^{n} C_{i,\sigma(i)}
$$

over all $n!$ possible pairings, without trying them one by one.

**Building the matrix.** Rows are eligible items and columns are open requests. The matrix is padded to a square of size $n = \max(\text{items}, \text{requests})$ with **dummy** rows or columns that cost 0. Incompatible cells also cost 0. A request paired with a dummy column, or with an incompatible item, is reported as unmatched; an item paired with a dummy row is unused. Because every compatible cell is strongly negative (around $-F$), the solver always prefers a real match to leaving someone out, and an incompatible cell can never become a proposal.

**How it works, in plain English.** The solver keeps a "price" for every row and column (dual potentials $u_i$, $v_j$). Reduced costs $C_{ij} - u_i - v_j$ stay non-negative. Rows are added one at a time; for each one, the algorithm grows the cheapest chain of swaps (an *augmenting path*) through cells whose reduced cost is zero, adjusting the prices by the smallest slack at each step, until it reaches a free column. It then flips the chain, so one more row is matched and the matching remains optimal. When every row is matched, the prices prove (by linear-programming duality) that no cheaper assignment exists.

**Complexity.** $O(n^3)$ time and $O(n)$ extra memory, plus $O(\text{items} \times \text{requests})$ to build the matrix. Measured on synthetic data, a 300 × 400 problem solves in about 0.1 seconds and 800 × 1,000 in about one second (see [ALGORITHM_EXPLANATION.md](mobilityrelay/docs/ALGORITHM_EXPLANATION.md)), which covers a single organization's queue in the browser.

**How it differs from greedy matching.** The first-come, first-served baseline serves requests in arrival order, and each takes the nearest compatible item that is still free. It never looks ahead, so it can give away the only item that fits someone later in line. The Hungarian algorithm considers all pairings simultaneously. In tests, it never serves fewer people than first-come or nearest-first greedy matching, and an independently written brute-force solver confirms that it finds the optimum.

### E. Human oversight

The optimizer produces **proposals, not decisions**:

- A coordinator approves or rejects every match. A rejection is stored as a veto and excluded from later runs.
- The engine runs in the coordinator's browser, so its output cannot be trusted by the server. Approval calls a database function that re-checks every hard rule against the current data, inside one transaction with row locks. A proposal crafted by a modified client is refused.
- Any change to a matching-relevant field (a measurement, availability, verification) marks open proposals **stale**, and approving a stale proposal is refused.
- Overrides are allowed, but only for pairs that pass every hard rule, only with a written reason, and only after the Impact Explorer has shown who would lose their match.
- Before handoff, a person confirms fit with the recipient, any unchecked measurements, the brake test for rollators, the weight-limit label and the pickup or delivery arrangements.

MobilityRelay never assesses medical suitability. That responsibility stays with trained people.

---

## Results and evidence

The project's original prototype published a simulation comparing first-come, first-served with optimized matching. The current TypeScript engine reproduces it **exactly**.

**Setup.** 200 simulated scenarios with random seeds 2026 to 2225. Each scenario has 24 donated items and 32 requests spread over 12 towns in the Charlotte, North Carolina area. Equipment types, seat widths, weight limits and urgency (60% routine, 28% soon, 12% urgent) are drawn from fixed distributions by a seeded pseudorandom number generator (mulberry32). All items are treated as inspected. Distances are straight-line miles between town centres.

| Average per scenario | First-come, first-served | MobilityRelay |
|---|---:|---:|
| Requests filled (of 32) | 20.60 | 21.05 |
| Urgent requests filled | 64.8% | 91.8% |
| Average distance per match | 13.5 mi | 12.2 mi |

MobilityRelay filled more requests in 77 scenarios, tied in 123 and **never filled fewer**. The per-scenario difference in requests filled has a mean of 0.45, a median of 0, a standard deviation of 0.63 and a range of 0 to 3. The urgent rate is pooled (all urgent requests filled ÷ all urgent requests); distance is the mean of each scenario's average miles per match.

**Reproducibility.** Anyone can regenerate these numbers:

```bash
cd mobilityrelay
npm run experiment
```

The command runs the experiment in both the original ("legacy") engine mode and the current mode and prints the published figures next to the reproduced ones. The Evidence lab (`/demo/evidence`) runs the same experiment in the browser. A unit test fails if the numbers ever change.

**Baselines.** First-come, first-served is deliberately strong: it already picks the nearest compatible item and penalizes seat-width mismatch. A second baseline, nearest-first greedy, accepts the shortest compatible trips first. The optimizer serves at least as many people as both on 500 random scenarios.

**Independent optimization tests.** A separately written brute-force optimizer, which enumerates every possible assignment, agrees with the engine on the number of people served and the secondary cost for 600 random problems that use every requirement type, unknown measurements, travel limits and ineligible records. Agreement also holds under 5 different weight policies (250 problems) and for forced overrides (150 cases). The solver itself matches brute force on 700 random matrices.

**Limitations of this evidence.**

- The data is synthetic. The distributions are reasonable guesses, not measurements from a real program, and real queues may behave differently.
- The urgency improvement is large partly because the simulated queues are small and urgent requests are a minority; the gain in total requests filled is modest (about 0.45 more per scenario of 32).
- Distances are straight-line estimates between town centres, not travel times.
- The experiment measures allocation on paper. It says nothing about whether people received equipment, whether it suited them, or about health outcomes.

**These are simulated results, not verified outcomes for real people.**

---

## Technology stack

**TypeScript is the application's language**, in the browser, on the server and in the matching engine. SQL (PostgreSQL) holds the database rules. Python is used only for one documentation-maintenance script added after the submission.

Versions are the exact installed versions from each branch's `package-lock.json`.

| Group | Technology | Production | Branch | Purpose |
|---|---|---|---|---|
| Frontend | [TypeScript](https://www.typescriptlang.org/) | 5.9.3 | 5.9.3 | Strict typing (`strict`, `noUncheckedIndexedAccess`) across the whole app |
| | [React](https://react.dev/) | 19.1.10 | 19.1.10 | User interface |
| | [Next.js](https://nextjs.org/) (App Router) | 15.5.28 | 16.4.3 | Routing, static pages, server route handlers |
| | [Tailwind CSS](https://tailwindcss.com/) | 3.4.19 | 3.4.19 | Styling with CSS-variable design tokens |
| | Radix Dialog, Lucide icons, Recharts | 1.3.1 / 0.577.0 / 2.15.4 | same | Accessible dialogs, icons, charts |
| Backend | Next.js route handlers | as above | as above | `/api/health`, and the optional AI listing assistant and search parser |
| | [Zod](https://zod.dev/) | 3.25.76 | 4.6.7 | Validation for every form and API input |
| | Anthropic Claude API (optional) | `claude-haiku-4-5` default | same | Draft form fields from a sentence; sentence-to-filters search. Off unless a server key is set |
| Database | [PostgreSQL](https://www.postgresql.org/) on [Supabase](https://supabase.com/) | migrations 0001–0004 | 0001–0010 | Tables, row-level security, server-side functions, auth, photo storage |
| | `@supabase/supabase-js` | 2.118.0 | 2.118.0 | Database and auth client |
| | SQL (PL/pgSQL) | | | Every write path, state machine and safety re-check |
| Optimization | Hungarian algorithm in TypeScript | | | Exact assignment solver (`src/lib/engine/hungarian.ts`) |
| Mapping | [MapLibre GL JS](https://maplibre.org/) | 4.7.1 | 6.16.0 | Interactive maps |
| | [OpenFreeMap](https://openfreemap.org/) tiles, [OpenStreetMap](https://www.openstreetmap.org/copyright) data | | | Map tiles without an API key |
| | OSRM-compatible routing (optional) | | **(branch)** | Road distances when `NEXT_PUBLIC_ROUTING_URL` is set |
| Testing | [Vitest](https://vitest.dev/) | 3.2.7 | 5.0.5 | Unit, integration and security tests |
| | [PGlite](https://pglite.dev/) | 0.3.16 | 0.3.16 | Runs the real migrations in an embedded PostgreSQL for database tests |
| | [Playwright](https://playwright.dev/) | 1.63.0 | 1.63.0 | End-to-end browser tests (desktop and mobile Chromium) |
| | [axe-core](https://github.com/dequelabs/axe-core) (`@axe-core/playwright`) | 4.10.2 | 4.10.2 | Automated WCAG checks inside the browser tests |
| Deployment | [Vercel](https://vercel.com/) | | | Hosting (root directory `mobilityrelay`) |
| Developer tooling | ESLint, tsx, Node.js ≥ 20 | 9.39 / 4.23 | 9.39 / 4.23 | Linting, running TypeScript scripts |
| | Python 3.10+ (standard library only) | | | `scripts/validate_documentation.py`: checks README links (added after the submission) |

---

## System architecture

```mermaid
flowchart TB
    subgraph Browser["Browser"]
        UI["Next.js pages and React components"]
        ENG["Matching engine<br/>pure TypeScript"]
        DS["DemoStore<br/>localStorage, synthetic data"]
        SS["SupabaseStore<br/>reads via RLS, writes via RPC"]
        UI --> ENG
        UI -->|"/demo routes only"| DS
        UI -->|"live routes"| SS
    end

    subgraph Vercel["Vercel: Next.js server"]
        API["/api/health<br/>/api/ai/listing, /api/ai/search"]
        RL["Rate limiter<br/>shared or per-instance"]
        API --> RL
    end

    subgraph Supabase["Supabase"]
        AUTH["Auth<br/>email + password, optional TOTP"]
        RLS["Row-level security<br/>SELECT only for clients"]
        RPC["mr_* SECURITY DEFINER functions<br/>membership, validation, state machines,<br/>hard-rule re-check, audit"]
        TBL[("PostgreSQL tables")]
        STO["Storage<br/>equipment photos"]
        RPC --> TBL
        RLS --> TBL
    end

    CL["Claude API<br/>optional, server-side only"]

    SS -->|"sign in"| AUTH
    SS -->|"select"| RLS
    SS -->|"rpc"| RPC
    SS -->|"upload / signed URL"| STO
    UI --> API
    RL -->|"mr_rate_hit with secret"| RPC
    API -.->|"if ANTHROPIC_API_KEY set"| CL
```

**Client-side optimization.** The Hungarian solver runs in the coordinator's browser. It is fast enough for a single organization's queue and keeps the server simple. The output is stored as a match run with proposals, which are only suggestions.

**Server-side validation.** Clients can read their own rows but cannot `INSERT`, `UPDATE` or `DELETE` any table. Every change goes through a PostgreSQL function (`mr_*`) that runs with defined privileges, checks that the caller is signed in and belongs to the organization, validates the input, locks the rows it touches (`FOR UPDATE`) and enforces the state machine, all in one transaction. The browser first dry-runs the same TypeScript command for instant error messages, but the database is the authority.

**Authentication.** Supabase Auth: email and password with email confirmation, a non-enumerating password reset, and optional TOTP two-factor sign-in.

**Row-level security.** Every table has RLS. Donors and recipients see only their own donations, requests, messages, notifications and saved listings; staff see only their own organization; public visitors see only listings that the database itself has filtered and rounded.

**Storage.** Photos live in a Supabase Storage bucket limited to 5 MB JPEG, PNG or WebP, and each user can write only under their own folder. In production the bucket is public with unguessable paths, listed only for approved items. **(branch)** The bucket is private: every read goes through a storage policy and a 10-minute signed URL, and a photo is publicly readable only while its item is listed. A signed URL already issued keeps working until it expires, even after withdrawal (verified against the real Storage API).

**Transactional approvals.** `mr_approve_proposal` and `mr_approve_override` re-check every hard rule (`_mr_incompatibility`), refuse stale proposals and vetoed pairs, and create the handoff and reservation in one transaction. Partial unique indexes make double booking impossible even if two approvals race.

**Rate limiting.** In the database: at most 3 organizations per creator, 10 pending donations per donor, 5 open requests per requester, 30 messages per hour and 6 photos per item. On the AI routes: 10 or 20 requests per minute per client, input-length caps and a daily budget for paid model calls. **(branch)** A shared limiter in PostgreSQL works across all serverless instances; only the server can call it, because it must present `RATE_LIMIT_SECRET`.

**Audit logging.** Every command writes an `audit_events` row with the actor, action and reason. Clients cannot write or edit it directly.

**Separation of demo and production.** The coordinator workspace is one implementation mounted twice. Under `/demo` it always uses `DemoStore`; under `/org` it requires configuration and a signed-in member and uses `SupabaseStore`. There is no code path from `/demo` to the database, and no seed data is ever written to the live database.

**How this prevents unauthorized actions.** Hiding a button is never the protection. A visitor with a modified browser can call any function directly, so each function checks identity and membership itself, RLS filters every read, and the safety rules are re-checked in SQL. The test suite attacks these boundaries directly: it calls the functions as other users, other organizations and anonymous visitors, submits forged proposals and unsafe pairs, and confirms each attempt is refused.

---

## Repository structure

```text
cac-product/                       repository root
├── README.md                      this file
├── cac-product/                   original single-file prototype (unchanged)
│   ├── index.html                 prototype app, engine and experiment
│   ├── tests/engine.test.html     prototype's browser tests
│   └── README.md                  prototype README with the published experiment
├── cac-product.zip                archive of the original upload
└── mobilityrelay/                 the application (Vercel root directory)
    ├── src/
    │   ├── app/                   Next.js routes
    │   │   ├── (site)/            public pages: find, map, donate, how-it-works, evidence, auth…
    │   │   ├── account/           donor and recipient account pages
    │   │   ├── org/               organization registration, settings and coordinator workspace
    │   │   ├── admin/             platform administrator: organization verification
    │   │   ├── demo/              browser-only interactive demonstration
    │   │   └── api/               health check and optional AI routes
    │   ├── components/            shared UI: forms, matching explorers, maps, site chrome, primitives
    │   ├── features/
    │   │   ├── demo/              showcase, policy simulator, donor and recipient demo journeys
    │   │   ├── workspace/         coordinator pages, shared by /demo and /org
    │   │   └── evidence-lab.tsx   experiment, brute-force check and benchmark in the browser
    │   └── lib/
    │       ├── engine/            matching engine: compatibility, Hungarian solver, allocation,
    │       │                      explanations, metrics, simulation, experiment, benchmark
    │       ├── domain/            records, Zod schemas, state-machine commands, engine adapter, demo seed
    │       ├── data/              DataStore interface, DemoStore, SupabaseStore, workspace context
    │       ├── platform/          typed calls to the live platform's database functions
    │       ├── supabase/          Supabase client and public configuration
    │       ├── routing/           optional OSRM road-distance provider (branch)
    │       ├── i18n/              English and Spanish dictionaries
    │       └── ai/                optional server-only Claude integration and local fallback parser
    ├── supabase/
    │   ├── migrations/            0001–0010 SQL migrations (0005–0010 on the branch only)
    │   ├── rollback/              tested down scripts for 0005–0010
    │   └── bootstrap.sql          makes a chosen account the platform administrator
    ├── tests/
    │   ├── unit/                  engine, solver, legacy parity, routing, i18n, rate limit…
    │   ├── integration/           demo workflow and database tests on embedded PostgreSQL
    │   ├── security/              secret scanning and environment-variable rules
    │   ├── e2e/                   Playwright browser and accessibility tests
    │   └── helpers/               embedded PostgreSQL test harness
    ├── legacy/                    the prototype's engine, verbatim, and a Node runner for its tests
    ├── scripts/                   experiment reproduction, scaling benchmark, map worker copy,
    │                              documentation link validator (Python)
    └── docs/                      architecture, algorithm, security, testing, deployment, AI disclosure…
```

The tree reflects the `pilot-readiness` branch. On `main`, `src/lib/routing/`, migrations `0005`–`0009` and the Python validator are absent.

---

## Installation and local development

### Prerequisites

- **Node.js 20 or newer** (tested with Node 22) and npm
- **Git**
- Optional: a free **Supabase** project, to run accounts and organization workspaces locally
- Optional: **Python 3.10+**, for the documentation validator

The public pages and the full interactive demonstration need no accounts, keys or database.

### Clone and install

```bash
git clone https://github.com/AniMeruva-cmyk/cac-product.git
cd cac-product/mobilityrelay
npm ci
```

To work on the development branch instead of the production code, run `git checkout pilot-readiness` before `npm ci`.

### Environment configuration

Copy the template and fill in only what you need:

```bash
cp .env.example .env.local
```

| Variable | Required? | Exposed to browser | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | For the live platform | Yes (public by design) | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | For the live platform | Yes (public by design, protected by RLS) | Supabase anonymous key |
| `ANTHROPIC_API_KEY` | No | **No** (server-only module) | Enables Claude for the listing assistant and plain-language search; without it a local keyword parser is used |
| `ANTHROPIC_MODEL` | No | No | Model override (default `claude-haiku-4-5`) |
| `AI_DAILY_BUDGET` | No | No | Maximum paid AI calls per UTC day (default 500) |
| `RATE_LIMIT_SECRET` | Recommended for a deployment **(branch)** | **No** | Shared rate limiting across server instances |
| `NEXT_PUBLIC_ROUTING_URL` | No **(branch)** | Yes (a URL) | OSRM-compatible server for road distances; must be `https://` |

Leave everything blank to run the demo. **Never** put a Supabase `service_role` key anywhere in this app, and never commit `.env.local` (it is git-ignored).

### Run locally

```bash
npm run dev            # http://localhost:3000
```

Open `/demo/showcase` for the guided demonstration. Without Supabase variables, live pages such as `/find` show a "not configured on this deployment" notice rather than fake data.

To run the live platform locally, create a Supabase project, apply the migrations in order (see [Database architecture](#database-architecture)), set the two `NEXT_PUBLIC_SUPABASE_*` variables and follow [DEPLOYMENT.md §3](mobilityrelay/docs/DEPLOYMENT.md#3-enable-the-live-platform-supabase).

### Run tests

```bash
npm run typecheck      # TypeScript, strict
npm run lint           # ESLint, zero warnings allowed
npm test               # Vitest: unit, integration, database and security tests
npm run test:legacy    # the original prototype's 10 tests, unchanged, in Node
npx playwright install chromium   # first time only
npm run test:e2e       # Playwright end-to-end and accessibility tests
npm run experiment     # reproduces the published experiment and benchmarks the solver
```

### Build for production

```bash
npm run build && npm start
npm run check          # typecheck + lint + tests + legacy tests + build, in one command
```

Deploying to Vercel (root directory `mobilityrelay`) and enabling Supabase are covered step by step in [DEPLOYMENT.md](mobilityrelay/docs/DEPLOYMENT.md).

### Python developer utility

Python is used only for documentation validation and repository maintenance. It is not part of the application, and the matching engine does not use it. The script was added after the Congressional App Challenge submission and was not part of the submitted implementation.

[`scripts/validate_documentation.py`](mobilityrelay/scripts/validate_documentation.py) finds the repository README files, extracts every relative link (Markdown links, images, reference definitions and HTML `href`/`src`), skips external URLs and code blocks, decodes URL-encoded paths, and checks that each linked file exists and that `#anchors` match a heading. It exits with status 1 if any link is broken. It uses only the Python standard library (3.10+).

```bash
cd mobilityrelay
python3 scripts/validate_documentation.py          # root README and app README
python3 scripts/validate_documentation.py --all    # every Markdown file tracked by git
python3 -m unittest scripts/test_validate_documentation.py -v
```

---

## Database architecture

The schema is defined entirely by SQL migrations in [`mobilityrelay/supabase/migrations/`](mobilityrelay/supabase/migrations/).

### Tables

| Area | Tables |
|---|---|
| Organizations and people | `organizations`, `memberships` (coordinator or admin), `platform_admins`, `profiles`, `verification_requests`, `regions` |
| Equipment | `equipment`, `inspections`, `equipment_photos` |
| Requests | `requests`, `request_messages` |
| Matching | `match_runs`, `proposed_matches`, `vetoes` |
| Fulfilment | `handoffs`, `reservations` |
| Records and users | `audit_events`, `notifications`, `saved_listings`, `id_counters` |
| Abuse limits **(branch)** | `rate_limit_hits`, `rate_limit_config` |

Every equipment, request, match, handoff and audit row carries an `org_id`. RLS policies and every `mr_*` function check membership of that organization, so one organization's staff cannot read or change another's records. Donations and requests also carry the donor's or recipient's user id, which is how owners see their own records and nothing else.

### Key functions

| Purpose | Functions |
|---|---|
| Donations and requests | `mr_submit_donation`, `mr_update_my_donation`, `mr_withdraw_my_donation`, `mr_submit_request`, `mr_cancel_my_request` |
| Inspection | `mr_record_inspection` (type-specific checklist), `mr_reopen_inspection` |
| Verification | `mr_verify_request`, `mr_register_organization`, `mr_request_verification`, `mr_review_verification` |
| Matching | `mr_record_match_run`, `mr_check_pair`, `mr_approve_proposal`, `mr_reject_proposal`, `mr_approve_override` |
| Fulfilment | `mr_reserve_handoff`, `mr_hand_off`, `mr_complete_handoff`, `mr_cancel_handoff`, `mr_expire_due` |
| Public data | `mr_public_listings`, `mr_public_organizations`, `mr_public_stats` (coordinates rounded to about 1 mile inside the database) |
| Accounts | `mr_update_profile`, `mr_delete_my_account`, `mr_mark_notifications_read`, `mr_send_message` |
| Branch additions | `mr_photo_readable`, `mr_rate_hit`, `mr_pilot_metrics`, `mr_set_accepted_equipment` |

### Lifecycle

```mermaid
stateDiagram-v2
    direction LR
    state "Equipment inspection" as EQ {
        [*] --> pending: donor submits
        pending --> approved: checklist all pass
        pending --> rejected: reason required
        approved --> pending: spec edited or reopened
        rejected --> pending: reopened
    }
    state "Request" as RQ {
        state "active, verified" as rq_open
        state "reserved" as rq_res
        [*] --> unverified: recipient submits
        unverified --> rq_open: coordinator verifies
        rq_open --> rq_res: match approved
        rq_res --> fulfilled: handoff completed
        rq_res --> rq_open: hold released
        rq_open --> cancelled
        rq_open --> closed
        closed --> rq_open: reopened
    }
    state "Proposal and handoff" as HO {
        state "approved" as ho_approved
        state "cancelled" as ho_cancelled
        state "rejected (veto)" as vetoed
        [*] --> proposed: match run recorded
        proposed --> stale: matching data changed
        proposed --> vetoed: coordinator rejects
        proposed --> ho_approved: approved, rules re-checked
        ho_approved --> reserved: hold window starts
        reserved --> handed_off
        handed_off --> completed
        ho_approved --> ho_cancelled: reason required
        reserved --> ho_cancelled: reason required
        reserved --> expired: window passed
        completed --> [*]
    }
```

- **Inspection state:** `pending`, `approved` or `rejected`. Only approved items that are `available` can be matched. Editing a matching-relevant specification of an approved item returns it to `pending`.
- **Availability:** `available`, `reserved`, `handed_off`, `unavailable` or `withdrawn`. A CHECK constraint requires held items to be approved.
- **Request state:** `active`, `reserved`, `fulfilled`, `cancelled` or `closed`, plus a separate verification state (`unverified` or `verified`). Only active, verified requests can be matched.
- **Reservations:** an approved handoff reserves both the item and the request. Expiry or cancellation releases both automatically.
- **Matching approval:** proposals are `proposed`, `approved`, `rejected` (stored as a veto) or `stale`. Partial unique indexes allow at most one active handoff per item and per request, and at most one open reservation per item.
- **Audit history:** `audit_events` records each command with its actor and reason. History cannot be edited through the API.

Any transition not shown is rejected by both the TypeScript commands and the SQL functions, and tests cover both.

### Migrations

| File | Contents | Production |
|---|---|---|
| `0001_schema.sql` | Core schema, enums, constraints, partial unique indexes | Applied |
| `0002_functions.sql` | Workflow functions, state machines, audit | Applied |
| `0003_platform.sql` | Accounts, organization verification, donations, requests, messages, notifications, public search, photo storage | Applied |
| `0004_safety.sql` | Server-side enforcement of every hard rule, inspection checklist, stale-proposal notifications | Applied |
| `0005_private_photos.sql` | Private photo bucket and signed URLs | Branch only |
| `0006_rate_limits.sql` | Shared rate limiter | Branch only |
| `0007_safety_hardening.sql` | Checklist-only approval, trigger-based stale proposals, reviewer id | Branch only |
| `0008_pilot_metrics.sql` | Pilot metrics from an organization's own records | Branch only |
| `0009_org_accepted_equipment.sql` | Equipment types each organization accepts | Branch only |
| `0010_admin_security.sql` | Two-step verification for administrators, staff invitations, website shape check, pilot-metric completeness | Branch only |

**Applying them safely.** Follow [MIGRATIONS.md](mobilityrelay/docs/MIGRATIONS.md): back up first, apply in order, administrators enrol in two-step verification before `0010`, run the verification queries. None drops or rewrites existing data; tested rollback scripts are in `supabase/rollback/`. Apply `0005`–`0010` together with the matching code deployment: the private bucket in `0005` needs the signed-URL code, or photos stop showing. Test them first on a separate staging project, as described in [STAGING.md](mobilityrelay/docs/STAGING.md). Fresh install, upgrade from a populated `0004` database, backup/restore and rollback were tested against Supabase's own servers run locally. All migrations are also exercised automatically on every `npm test` run, in embedded PostgreSQL.

---

## Security and privacy

Full detail: [SECURITY.md](mobilityrelay/docs/SECURITY.md) and **(branch)** [THREAT_MODEL.md](mobilityrelay/docs/THREAT_MODEL.md).

### Implemented and covered by automated tests

| Area | Protection |
|---|---|
| Authentication | Supabase Auth with email confirmation, a non-enumerating password reset, a 10-character minimum with a number, and an open-redirect guard on `next=` links |
| Authorization | Roles: donor or recipient (any account), coordinator or admin (membership), platform administrator. Only platform administrators can verify an organization |
| Row-level security | On every table; cross-user and cross-organization isolation is tested |
| Database safety enforcement | Clients have read-only table access. Every write goes through functions that check identity, membership and input, and re-check every hard rule at approval. Double booking is blocked by unique indexes |
| Private information | Requests hold initials or a pseudonym, needs and a town. Both Zod and SQL reject full-name patterns, email addresses, phone-number-like digit runs and common medical terms in notes. No diagnoses, contact details or home addresses are stored for recipients |
| Public listings | Only approved, available items from verified organizations; coordinates rounded to about 1 mile inside the database; donor identity and pickup address never returned |
| Photos | Re-encoded in the browser to strip EXIF and GPS data; uploads limited to the user's own folder. **(branch)** Private bucket and signed URLs |
| Input validation | Zod schemas on every form and API body; CHECK constraints and enums in the database |
| Rate limiting | Database limits on organizations, donations, requests, messages and photos; per-client limits and a daily budget on AI routes. **(branch)** Shared limiter |
| Secret management | The browser receives only the Supabase URL and anon key. A test fails if any non-public variable is read outside a `server-only` module, and another scans the source, migrations, docs and built client bundle for keys and tokens |
| Account isolation and deletion | Account deletion cancels open requests, withdraws uninspected donations, unlinks the user from records an organization must keep, and removes notifications, saved listings and memberships |
| Browser hardening | Content-Security-Policy, HSTS, `X-Frame-Options: DENY`, `nosniff`, strict referrer policy and Permissions-Policy (camera, microphone and geolocation off) |
| Safe AI integration | Claude is optional and advisory. It fills draft form fields from the donor's own sentence (numbers must literally appear in it) and turns a search sentence into filters that run as a normal query. It never sees account details and cannot create listings, approve equipment, judge suitability or make matches. User text is passed inside delimiters as data |

### Requires deployment configuration or external verification

- **No external security review or penetration test has been done.** The threat model prepares for one.
- The hosted account flows (signup, confirmation, password reset, deletion, two-factor) have not been tested end to end on the live project.
- The storage policies exist only on Supabase and must be checked on the hosted project; tests cover the SQL function behind them.
- The shared rate limiter is active only after `RATE_LIMIT_SECRET` is set in both Vercel and the database.
- `script-src` still allows `'unsafe-inline'`, because the framework emits inline bootstrap scripts and the app has no nonce middleware.
- No HIPAA assessment has been performed. Do not store real patient records without a privacy and legal review.

---

## Accessibility

Many people who need mobility equipment are older adults, and many requests are made by family members, caregivers or caseworkers on someone's behalf. The interface was designed for people who may have low vision, limited dexterity, little experience with websites, or who use a phone. Plain language and forgiving forms matter as much as visual design.

| Area | What was done |
|---|---|
| Typography | 18 px base text in Atkinson Hyperlegible Next, a typeface from the Braille Institute designed for low-vision readers; a rem-based type scale so every size follows the reader's settings |
| Buttons and targets | Primary buttons at least 48 px tall, large touch targets, step buttons that name the next step ("Continue to: Measurements") instead of a bare "Next" |
| Forms | One topic per step, labels and hints on every field, measuring guides, error summaries that link to each field, save-and-resume drafts, a check-your-answers step |
| Navigation | Task-based navigation ("Find equipment", "Donate equipment", "Get help"), a skip link and a help page |
| Color contrast | A higher-contrast option in addition to the default theme; light and dark themes |
| Screen readers | Semantic structure, live regions for search results and errors, map pins hidden from assistive technology with an equivalent list, `<html lang>` updated when the language changes |
| Keyboard | All controls reachable, visible focus, dialogs that trap and return focus (Radix) |
| Display preferences | Text size, contrast, theme, reduced motion and language, saved per device and applied on every page |
| Multilingual support | English and Spanish. The Spanish dictionary is typed so a missing key fails the build, and a test rejects empty or untranslated strings. The Spanish was drafted with AI and still needs review by a fluent speaker |

**Automated results.** On the `pilot-readiness` branch, axe-core finds **no serious or critical WCAG 2.2 A/AA violations** on the 34 pages scanned; there is no horizontal scrolling on 15 pages at phone size; preferences persist across reloads; and Lighthouse scores 100 for accessibility on every page measured. Release A recorded the same axe result on 27 pages.

**Manual testing still needed.** No manual testing with screen readers (VoiceOver, NVDA), keyboard-only walkthroughs, 200–400% zoom checks or usability sessions with older adults has been done yet. Automated tools find only some barriers, so **MobilityRelay must not be described as WCAG-conformant** until that testing happens. The plan is in [ACCESSIBILITY_TEST_PLAN.md](mobilityrelay/docs/ACCESSIBILITY_TEST_PLAN.md) and [USABILITY_TEST_PROTOCOL.md](mobilityrelay/docs/USABILITY_TEST_PROTOCOL.md).

---

## Testing and verification

| Category | What is tested | Where |
|---|---|---|
| Unit | Compatibility boundaries, cost formula, explanations, metrics, CSV export, safe redirects, routing, rate limiter, i18n completeness | `tests/unit/` |
| Algorithm correctness | Solver vs brute force (700 matrices); lexicographic optimality vs exhaustive search (400 problems); independent brute-force optimizer under 5 policies and with overrides; never fewer people served than first-come (500 scenarios); determinism and input-order independence | `hungarian.test.ts`, `engine.test.ts`, `engine-v3.test.ts`, `engine-verification.test.ts` |
| Legacy parity | The TypeScript engine reproduces the original prototype's matches and miles exactly on 400 seeded scenarios, its generator draw for draw, and the published experiment | `legacy-parity.test.ts`, `npm run test:legacy` |
| Integration | The full inspect → verify → match → approve → reserve → hand off → complete workflow, persistence, double-booking prevention, reservation expiry | `tests/integration/workflow.test.ts` |
| Database | The real migrations in embedded PostgreSQL: tenant isolation, no direct writes, forged proposals refused, unsafe pairs refused through direct function calls, stale approvals refused, photo readability, rate limits | `database.test.ts`, `platform.test.ts`, `safety.test.ts`, `hardening.test.ts` |
| Security | Secret scanning of source, migrations, docs and the built client bundle; environment-variable rules | `tests/security/` |
| End-to-end | Real browser (desktop and Pixel 7 emulation): demo workflow, matching, explorers, evidence lab, showcase, preferences, no Supabase traffic from the demo, security headers | `tests/e2e/` |
| Accessibility | axe-core scans; 18 px text and 48 px buttons; mobile overflow; preference persistence | `tests/e2e/app.spec.ts`, `mobile.spec.ts`, `platform.spec.ts` |
| Performance | Solver benchmark and scaling script; Lighthouse on a local production build | `npm run experiment`, `npx tsx scripts/benchmark-scaling.ts` |

### Latest verified results

**Branch `pilot-readiness` (commit `e83f784`, not deployed).** Re-run on 26 October 2026 in a Linux build environment (Node 22.23, Playwright Chromium):

| Check | Command | Result |
|---|---|---|
| TypeScript | `npm run typecheck` | Pass, 0 errors |
| ESLint | `npm run lint` | Pass, 0 warnings |
| Vitest (17 files) | `npm test` | **189 / 189 passed** (the client-bundle secret scan runs after `npm run build`; before a build it is skipped) |
| Original prototype tests | `npm run test:legacy` | **10 / 10 passed** |
| Production build | `npm run build` | Pass |
| Playwright, desktop and mobile Chromium | `npm run test:e2e` | **64 / 64 passed** |
| Published experiment | `npm run experiment` | Exact match: 20.60 / 21.05, 64.8% / 91.8%, 13.5 / 12.2 mi, 77 / 123 / 0 |
| Dependency audit | `npm audit` | 0 findings (recorded in [TEST_REPORT.md](mobilityrelay/docs/TEST_REPORT.md)) |
| Lighthouse (mobile emulation, local build) | | Public pages: performance 91–93, accessibility 100, best practices 100. Demo pages: performance 72–84, accessibility 100, best practices 100 (recorded in TEST_REPORT.md) |

**Production, release A (`main`).** Recorded on 26 October 2026 in [TEST_REPORT.md](mobilityrelay/docs/TEST_REPORT.md) on `main`: Vitest 143/143, Playwright 54/54, original prototype tests 10/10, typecheck and lint pass, experiment exact match. These are separate results for a separate version and are not combined with the branch figures above.

**Branch `release-candidate` (27 October 2026, not deployed):** Vitest 212/212, Playwright 74/74, prototype tests 10/10, experiment exact match, `npm audit` 0; against real Supabase servers on a local stack, 48 API tests (auth, storage, RLS, rate limiter, MFA, workflow) and 8 browser journeys; upgrade, restore and rollback scripts pass. Lighthouse: public pages 93–99, demo pages 79–83. Details in [TEST_REPORT.md](mobilityrelay/docs/TEST_REPORT.md).

**Not yet tested on either version:** hosted Supabase staging and a Vercel preview, Firefox and WebKit (browser downloads blocked in the build environment), manual screen-reader testing, usability sessions with real people, and an external security review.

---

## Development challenges

| Challenge | Approach taken |
|---|---|
| **Finding optimal matches** | Model allocation as an assignment problem and solve it exactly with the Hungarian algorithm, instead of a greedy heuristic. Brute-force tests prove optimality on small problems; legacy-parity tests prove the port matches the original prototype exactly. |
| **Enforcing compatibility** | Hard rules are filters applied before optimization, not penalties, so no weight setting can trade safety for convenience. The same rules are written twice, in TypeScript and SQL, and tests check that both refuse the same unsafe pairs. |
| **Preventing double booking** | Every command runs in one database transaction with row locks, and partial unique indexes allow only one active handoff per item and per request. In the demo, each command re-reads browser storage before applying, so a second tab cannot double-book either. |
| **Database validation** | The matching engine runs in the browser, so its output is untrusted. Approval re-validates the pair against current data in SQL, and clients have no direct write access to any table. |
| **Incomplete measurements** | Requirements are hard only when the recipient states them, and an unknown item measurement fails a stated requirement. Rollator brakes are tri-state: pass, fail or not recorded, and only an explicit pass allows matching. Explanations list what was *not* checked so staff can confirm it in person. |
| **Changes after matching** | Editing a relevant field returns approved equipment to inspection and marks open proposals stale. Stale or older-run proposals cannot be approved. Reservations expire and release both sides automatically. |
| **Making the algorithm explainable** | Every proposal shows each rule with pass or fail, the cost terms, other people who could have used the item, and other items that could have served the person. Unmatched requests say whether nothing fits or compatible items went elsewhere. The Impact Explorer shows what an override costs others. |
| **Designing for older adults** | Large type, large targets, short single-topic form steps, plain language, saved drafts, and display preferences that persist on the device. |
| **Maintaining accessibility** | Accessibility is tested on every run: axe scans, text and button size checks, and mobile overflow checks are part of the Playwright suite, so a regression fails the build. |
| **Protecting private information** | Collect less: pseudonyms, no medical fields, no recipient addresses. Validation rejects names, emails and medical terms. Public locations are rounded inside the database. Photos lose their metadata before upload. |

---

## Project limitations

- **Pilot status.** No organization has used MobilityRelay, no real handoff has been completed and no partnership exists. The requirements for a supervised pilot are in [PILOT_READINESS.md](mobilityrelay/docs/PILOT_READINESS.md) **(branch)**.
- **Synthetic evidence.** All results come from simulated data. They show how the algorithm behaves, not what would happen for real people.
- **Real organizations needed.** The inspection checklists, priority weights and workflows need review and adaptation by an actual equipment-reuse program.
- **Usability testing needed.** No sessions with older adults, caregivers or coordinators have taken place, and no manual assistive-technology testing has been done.
- **External review needed.** No external security review, penetration test, accessibility audit, legal review or HIPAA assessment has been done.
- **Routing.** Distances are straight-line estimates by default, labelled as such. Road distances need a self-hosted or licensed OSRM-compatible server **(branch)**; the public OSRM demo server is not suitable for production. When only a straight-line estimate is available, a recipient's hard travel limit is checked against 1.4 × the estimate and the coordinator is asked to confirm the trip **(release-candidate)**. Neither measures accessible transportation.
- **Unverified integrations.** The Claude-powered features have been tested through their fallback parser but not with a production API key; email notifications need an email provider that is not included; map tiles depend on OpenFreeMap's availability.
- **Spanish.** Drafted with AI and not yet reviewed by a fluent speaker; staff-facing pages are English only, and notification details written by the database stay in English (titles are translated).
- **Browsers.** Automated tests run only in Chromium.
- **Scale.** The browser solver handles about 800 × 1,000 in a second; larger queues would need per-region runs or a server worker.

---

## Roadmap

**Completed**

- Original single-file prototype with the Hungarian engine and the published 200-scenario experiment
- Full TypeScript application with exact legacy parity
- Live platform: accounts, donations, requests, organization registration and verification, coordinator workspace, maps, notifications (production)
- Server-side enforcement of every hard rule, type-specific inspection checklist, stale-proposal handling (production, migration 0004)
- Accessible design system with display preferences and partial Spanish (production)
- Interactive demonstration with guided showcase, Assignment Explorer, policy dashboard and evidence lab (production)

**In development (branch `pilot-readiness`, not deployed)**

- Next.js 16, Zod 4, MapLibre 6, Vitest 5 upgrades (`npm audit`: 0 findings)
- Private photos with signed URLs; shared rate limiting; checklist-only approval and trigger-based stale proposals
- Spanish for every recipient and donor journey
- Task-first coordinator dashboard, five-part match explanations, extended policy simulator
- Pilot results page, CSV export, accepted-equipment settings
- Optional road-distance routing; self-hosted fonts and a tighter CSP
- Staging deployment with a separate Supabase project before any production merge
- Python documentation link validator

**Planned**

- A supervised pilot with one real equipment-reuse organization
- Review of the Spanish text by a fluent speaker
- Usability sessions with older adults and coordinators; manual screen-reader and keyboard testing
- End-to-end testing of hosted account flows; Firefox and WebKit test runs
- External security review and penetration test
- Backups and monitoring on the live services
- Email notification delivery through a configured provider

---

## AI assistance disclosure

MobilityRelay was built with substantial help from **Claude (Anthropic)**, used as a coding agent. The full record is in [AI_USAGE_DISCLOSURE.md](mobilityrelay/docs/AI_USAGE_DISCLOSURE.md). In summary:

- **The original prototype** (`cac-product/`, before 25 October 2026) contains the problem framing, the choice of the Hungarian algorithm, the compatibility rules, the cost weights, the first-come baseline, the simulation design and the published experiment. How that prototype was produced, including any AI assistance, is for the students to state in Section 1 of the disclosure.
- **The upgrade to the current application** (25–26 October 2026) was generated by Claude from detailed prompts written by the student team. That includes the TypeScript engine port and its extensions, the domain and data layers, the database schema, row-level security and SQL functions, all pages and components, all automated tests, all documents in `docs/`, and the `pilot-readiness` work. The original algorithm's weights and thresholds were preserved, and the published experiment is reproduced exactly.
- **This README and the Python documentation validator** were also written by Claude, after the submission.
- **Inside the running app**, Claude is optional: with a server key it drafts donation form fields and turns search sentences into filters. It never approves equipment, judges suitability or makes or approves matches.
- **The students' own contributions** are to be described by the students, in their own words, in Section 3 of the disclosure. That section is not yet complete.

AI-generated code was checked by automated tests (legacy parity, brute-force optimality, database attacks, browser tests), but automated tests do not replace understanding. [STUDENT_REVIEW_GUIDE.md](mobilityrelay/docs/STUDENT_REVIEW_GUIDE.md) lists the parts the students should personally review and be able to explain.

---

## Credits and license

**Team.** MobilityRelay is a Congressional App Challenge 2026 entry by student creators Anish Meruva and Abhinav Medisetty. The repository is maintained under [AniMeruva-cmyk](https://github.com/AniMeruva-cmyk).

**Algorithm.** The Hungarian method for the assignment problem: H. W. Kuhn, "The Hungarian Method for the Assignment Problem," *Naval Research Logistics Quarterly*, 1955; J. Munkres, "Algorithms for the Assignment and Transportation Problems," *Journal of the SIAM*, 1957. The implementation here (dual potentials with shortest augmenting paths) is a TypeScript port of the solver in the original prototype.

**Mapping.** Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL). Vector tiles from [OpenFreeMap](https://openfreemap.org/) with OpenMapTiles schema. Maps rendered with [MapLibre GL JS](https://maplibre.org/) (BSD-3-Clause). Optional road routing via [OSRM](https://project-osrm.org/)-compatible servers (BSD-2-Clause).

**Open-source libraries.** Next.js, React, TypeScript, Tailwind CSS, Supabase, Zod, Radix UI, Lucide, Recharts, Atkinson Hyperlegible (Braille Institute, via Fontsource), Vitest, PGlite, Playwright, axe-core, ESLint and tsx. Each is used under its own license; see `mobilityrelay/package.json` and `package-lock.json` for the full dependency list.

**AI assistance.** Claude (Anthropic), as described in the [AI assistance disclosure](#ai-assistance-disclosure).

**License.** No software license has been specified for this repository yet. Until one is added, the default copyright rules apply: the code is visible but not licensed for reuse. The project's authors would need to choose and add a license (for example in a `LICENSE` file) to permit reuse.

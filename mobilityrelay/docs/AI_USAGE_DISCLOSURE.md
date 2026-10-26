# AI Usage Disclosure

This document separates what was produced with AI assistance from the student's own work. **The student should review this file, correct anything that is inaccurate, and complete Section 3 in their own words before submitting.** Do not leave any claim here that is not true.

## 1. The original prototype (before October 25, 2026)

The original repository (`cac-product/`) contained the problem framing, the choice of the Hungarian algorithm, the compatibility rules (approval, type, weight, 1-inch seat tolerance), the cost weights, the first-come baseline, the simulation design and the published 200-scenario experiment. **The student must state below how that prototype was produced, including any AI assistance used to write it.** The author of this document does not know that history and makes no claim about it.

## 2. AI-assisted work in this upgrade (October 25–26, 2026)

The upgrade from the single-file prototype to this application was produced with **Claude (Anthropic)**, an AI model, working as a coding agent from a detailed prompt the student's team wrote. The AI generated the following:

- The TypeScript port of the engine (`src/lib/engine/`), including the v2 changes (adaptive fill reward, canonical ordering, coordinate distance) and the explanation, Impact Explorer, what-if, experiment and benchmark code.
- The domain layer (state machines, validation, demo seed), the demo store and the Supabase store.
- The Supabase schema, Row Level Security policies and server-side SQL functions.
- All Next.js pages and components, and the visual design implementation.
- All automated tests (unit, PGlite database, security, Playwright end-to-end, axe accessibility) and the Node runner for the original browser tests.
- All documents in `docs/`, including this one, and the README.

The AI also ran the tests and reported their results. Those results are recorded in `TEST_REPORT.md` as produced by the actual test runs.

What was **not** changed: the original files in `cac-product/`, the original algorithm's weights and thresholds (preserved as legacy mode), and the published experiment (reproduced exactly).

## 3. Student's own contributions (to be completed by the student)

Write this section yourself. Describe only what you actually did. For example: the problem idea and research; design decisions you made or changed; which parts of the code you reviewed, tested by hand, modified or can explain; the demo and video you recorded; any interviews or outreach.

- _…_

## 4. How AI output was verified

- The TypeScript engine is tested to produce **exactly** the original prototype's matches (400 seeded scenarios) and the published README numbers.
- The solver is tested against brute-force search.
- Database rules are tested against a real (embedded) PostgreSQL instance.
- The full workflow is exercised in a real browser with Playwright.

Automated tests do not replace understanding. See `STUDENT_REVIEW_GUIDE.md` for the parts the student should personally review, run and be able to explain.

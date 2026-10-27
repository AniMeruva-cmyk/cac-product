# Pilot readiness

**Status (27 Oct 2026):**

- No organization has piloted MobilityRelay.
- No real handoff has been completed.
- No partnership exists.

This document holds what a supervised pilot with **one** real equipment-reuse organization needs. It separates what the software already does from what people still have to do.

## 1. What the software already supports (tested)

| Need | How | Evidence |
|---|---|---|
| **Organization registration** | `/org/register`. The creator becomes the organization's admin. | `platform.test.ts`; real stack `workflow.test.ts` |
| **Identity verification** | The admin submits evidence. Only a platform admin (`platform_admins`) can verify or reject, and the decision notifies the organization's staff. | `platform.test.ts` |
| **Staff** | Admins invite people by email as coordinator or admin. The person accepts or declines from their account; invitations expire after 14 days and can be withdrawn. Admins change roles and remove staff; the last administrator is protected. Coordinators cannot change settings. Staff changes require two-step verification (0010). | `hardening.test.ts`, `tests/stack/rls.test.ts`, `mfa.test.ts` |
| **Service area** | Service regions, public address and website | org settings |
| **Equipment categories accepted** | Admins choose types; the database refuses donations and requests for other types (migration 0009). | `hardening.test.ts` |
| **Operational policies** | Reservation hold days; matching priority weights within safe ranges. Hard rules cannot be weighted away. | settings, `engine-verification.test.ts` |
| **Inspection** | Type-specific checklist. Every item must be answered and approval needs all passes. A "needs more information" outcome exists. The legacy one-click approval is closed (0007). | `safety.test.ts`, `hardening.test.ts` |
| **Request verification** | Coordinators verify before a request can be matched. Assisted entry by staff requires recorded consent. | `workflow.test.ts` |
| **Human decision** | Every match is approved or rejected by a person. Approval re-checks every hard rule in the database, and the reviewer's id is stored (0007). | `safety.test.ts`, `hardening.test.ts` |
| **Stale protection** | Any change to a matching-relevant field makes open proposals stale (trigger, 0007). Approving a stale proposal is refused. | `hardening.test.ts` |
| **Reservations, handoffs, expiry, cancellation** | Reserve with a hold window. Expiry releases both sides automatically. Cancellation requires a reason. | `database.test.ts`, `platform.test.ts` |
| **Lost or withdrawn equipment** | Coordinators mark items unavailable or withdrawn, and donors can withdraw before review. Open proposals become stale. | `workflow.test.ts`, `hardening.test.ts` |
| **Audit history** | Append-only audit trail. Override reasons are kept in the audit trail. | UI, `database.test.ts` |
| **Data export** | Audit page exports equipment, requests (pseudonyms only), handoffs and the audit trail as CSV, with spreadsheet-formula protection. | `export.test.ts` |
| **Pilot metrics** | `/org/pilot`, computed by `mr_pilot_metrics` from the organization's own records only. The demo never shows it. | `hardening.test.ts` |
| **Privacy** | Pseudonyms only; no medical data fields. Photos are private until the item is listed (0005). Public locations are rounded to about 1 mile. | `platform.test.ts`, `hardening.test.ts` |

## 2. What only people can do (open)

1. **Find a partner.** Find a real equipment-reuse organization (loan closet, Area Agency on Aging program, faith-based closet) willing to run a supervised pilot. Nothing in this repository represents an agreement with any organization.
2. **Review by the organization's leadership:**
   - privacy notice
   - terms
   - consent wording for assisted requests
   - what data staff may enter
   - a local legal review, if the organization requires one
3. **Inspection procedure.** The organization adapts the checklist to its own procedure and to manufacturers' instructions. The software checklist is a record-keeping aid, **not a safety certification**.
4. **Translation review.** A fluent reviewer checks the Spanish (see `LOCALIZATION.md`).
5. **Hosted staging.** Create the staging project and preview (`STAGING.md` part B) and run the same suites there.
   - These flows already pass against Supabase's own servers on a local stack: signup, confirmation, sign-in links, reset, deletion, invitations, role changes and MFA.
   - **Not yet on hosted Supabase.**
6. **Two-step verification.** Every organization administrator and the platform administrator enrols before migration 0010 is applied (`MIGRATIONS.md`).
7. **Cross-browser and assistive-technology checks.**
   - Firefox and Safari: manual checks (`STAGING.md` step 9).
   - Screen readers: `ACCESSIBILITY_TEST_PLAN.md`.
8. **Usability sessions** with older adults and coordinators (`USABILITY_TEST_PROTOCOL.md`). None have been run.
9. **Safety review.** The partner's inspection lead reviews the checklists and the travel-distance rule (an estimated distance counts as 1.4× for hard limits).
10. **Platform admin.** Choose and record who the platform administrator is (`supabase/bootstrap.sql`).

## 3. Staff onboarding (training outline: 60 minutes)

1. **Roles (5 min).** An admin manages settings and staff; a coordinator inspects, verifies, matches and hands off. MobilityRelay never decides medical suitability.
2. **Inspection (15 min).**
   - Walk through the checklist for each type the organization accepts.
   - Practise "needs more information".
   - Record the weight limit **from the label or documentation only**.
   - Never approve a rollator without a brake test.
3. **Verifying requests (10 min).**
   - What counts as verified: the organization's own intake rule, such as a phone call.
   - Pseudonyms only, with no medical details in notes.
   - Assisted entry needs the person's consent.
4. **Matching (15 min).**
   - Run matching and read an explanation: the hard requirements, what was not checked, and what to confirm.
   - Approve or reject with a reason.
   - Use an override only with a written justification, after checking the impact explorer.
5. **Handoff (10 min).**
   - Reserve, hand off and complete.
   - What to do when someone doesn't show up: let the reservation expire, or cancel with a reason.
6. **Records (5 min):** audit trail, CSV export, pilot results page.

## 4. Procedures

### Request verification

- Confirm the person, or their authorized helper, made the request.
- Confirm the measurements: help them measure if needed.
- Confirm no medical details are in the notes.
- Mark the request verified. Unverified requests are never matched.

### Handoff checklist (printable)

- [ ] Person identity confirmed by the organization's normal method
- [ ] Item ID matches the reservation
- [ ] Re-check the weight-limit label and the person's stated weight
- [ ] Test the brakes (rollators, wheelchairs) and the folding mechanism
- [ ] Adjust the height or fit together; confirm doorway and transport needs
- [ ] Explain basic safe use and who to contact with problems
- [ ] Mark "handed off" in MobilityRelay; follow up within 7 days, then mark "completed"

### Issue reporting

- **Equipment problem after handoff:** record it on the handoff with a note, contact the person, and arrange a return. If it is safety-related, mark any similar item unavailable until it is re-inspected.
- **Software problem:** note the time, the page and what you did. Never send personal data in bug reports.

### Lost or withdrawn equipment

- Mark the item unavailable or withdrawn with a reason.
- Open proposals become stale automatically.
- Reserved items: cancel the handoff first, with a reason; the request returns to the waiting list.

### Cancellation and expiry

- A reservation expires at the end of its hold window. Expiry is processed automatically before each matching run, and both sides return to the pool.
- Cancellations need a reason, which appears in the pilot metrics.

## 5. Pilot plan (one organization, 8 weeks)

| Week | Activity |
|---|---|
| 0 | **Setup:** agreements and privacy review; create accounts; verify the organization; set accepted equipment and service regions; apply migrations 0001–0010 (`MIGRATIONS.md`); set the environment variables (`DEPLOYMENT.md`) |
| 1 | **Training:** staff training (section 3); practise on the demo; dry run with test records clearly named `TEST-`, deleted afterwards |
| 2–7 | **Live:** live use for a defined subset of intake (for example one equipment type or one town), with the existing process kept running in parallel as a fallback |
| 8 | **Review:** feedback interviews with staff and willing recipients; compare with the organization's previous process |

### Success measures

All measures come from `/org/pilot` and staff time logs; none are simulated.

- Handoffs completed
- Median days from request to handoff
- Share of verified requests helped
- Equipment utilization
- Overrides and their reasons
- Cancellations and their reasons
- Staff minutes per handoff (logged by hand)
- Safety incidents (target: zero)

### Feedback

- A short staff survey every two weeks.
- Optional recipient feedback with consent, using `USABILITY_TEST_PROTOCOL.md`.

### Risks and mitigations

- **Wrong measurements:** handoff fit check.
- **Over-trusting the ranking:** the explanations say what was not checked; a human approves every match.
- **Staff time:** start with one equipment type.
- **Outage:** keep the paper process as a fallback.
- **Spanish errors:** human review before launch.

### Escalation

1. A safety issue stops use of the affected item type immediately; the organization lead decides when to resume.
2. A data or privacy issue follows `OPERATIONS.md` incident response.
3. Software bugs go to the maintainer, with a 2-business-day response target during the pilot.

## 6. Readiness checklist before go-live

- [ ] Hosted staging passes `npm run test:stack` and the manual checks in `STAGING.md`
- [ ] Administrators enrolled in two-step verification; then migration 0010 applied
- [ ] Migrations 0001–0010 applied to the hosted project (`MIGRATIONS.md`), with checksums and before/after counts recorded
- [ ] Storage bucket `equipment-photos` shows **private**; an anonymous request to a pending photo returns an error (manual check)
- [ ] `RATE_LIMIT_SECRET` set in Vercel and `rate_limit_config`; `/api/health` reports `rateLimit: "shared"`
- [ ] Backups confirmed on the Supabase plan in use (see `OPERATIONS.md`)
- [ ] Hosted account flows tested: signup, confirmation, sign-in link, reset, deletion, role change
- [ ] Staff trained; inspection procedure adapted and signed off by the organization
- [ ] Spanish reviewed by a fluent speaker
- [ ] Privacy notice and terms approved by the organization

# Accessibility test plan and results

**Target:** WCAG 2.2 AA as a minimum, plus the W3C guidance for older users. Automated checks find only part of the barriers, so this plan separates what was actually run from what still needs people.

## Automated: run in this environment

| Check | Scope | Result (26 Oct 2026, branch `pilot-readiness`) |
|---|---|---|
| axe-core (wcag2a/aa, 21a/aa, 22aa), serious and critical only | 27 routes in `tests/e2e/app.spec.ts` | 0 violations |
| Body text ≥ 18px, primary buttons ≥ 48px | homepage | Pass |
| No horizontal scrolling | 15 routes on Pixel 7 (`mobile.spec.ts`); 10 routes × 375/768/1280/1440 px × standard, Spanish and extra-large text (120 combinations, scripted) | Pass |
| Text-size, contrast, theme, motion and language preferences persist | `platform.spec.ts` | Pass |
| Search error, timeout and empty states announced in a live region and not shown as zero results | `find-states.test.tsx` | Pass |
| Spanish completeness and placeholder parity | `i18n.test.ts` | Pass |
| Lighthouse | See `TEST_REPORT.md` | Measured locally on a production build; see that report |

## Manual: NOT yet performed (required before claiming conformance)

| Test | How | Pass criteria |
|---|---|---|
| **VoiceOver** (macOS Safari, iOS Safari) | Complete the request form, the donation form, search, My requests | Every field label, hint and error is read; the error summary takes focus; the confirmation is announced; the step change is announced |
| **NVDA** (Windows Firefox / Chrome) | Same tasks, plus the coordinator matching page | Explanations are readable in order; dialogs trap focus and return it |
| **Keyboard only** | Every page, including the map pages and the Assignment Explorer | Everything reachable; focus always visible; no traps; skip link works |
| **Zoom 200% and 400%**, and 320 CSS px reflow | Browser zoom on the forms and search | No loss of content or function; no two-way scrolling except data tables |
| **Reduced motion** | OS setting and the in-app setting | No animated transitions on the showcase or the homepage comparison |
| **Mobile touch** | iOS and Android | Targets easy to hit; no hover-only content |
| **Cognitive load** | Older adults (`USABILITY_TEST_PROTOCOL.md`) | Tasks completed without help |

Record the results here with the date, the assistive technology and browser versions, the tester, and any issues found. **No manual assistive-technology testing has been done yet**, so the product must not be described as WCAG-conformant.

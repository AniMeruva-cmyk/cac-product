# Localization

## System

- **Dictionaries:** `src/lib/i18n/dict.ts` merges five typed modules:
  - `dict-search.ts`: search, listings, equipment vocabulary, shared states
  - `dict-auth.ts`: sign-in, sign-up, password, access
  - `dict-forms.ts`: request and donation forms, measuring guides, confirmation screens
  - `dict-account.ts`: account area, status timelines, messages, dialogs, footer
  - the core strings: navigation, display settings, homepage
- English is the source and the fallback.
- `useT()` translates a key; `useTf()` also fills `{name}` placeholders.
- The choice is saved per device (`mr-lang`) and sets `<html lang>`, so screen readers switch voices.
- The Spanish dictionary is typed `Record<MessageKey, string>`, so a missing key fails the TypeScript build.
- `tests/unit/i18n.test.ts` fails if a Spanish string is empty, if a sentence is identical in both languages, or if placeholders differ (so a value such as a reference number is never dropped when switching language).
- **Switching:** the "Español / English" button in the header, or the Language option in "Text size".

## Coverage

| Area | English | Spanish |
|---|---|---|
| Navigation, footer, skip link, display settings | ✓ | ✓ |
| Homepage, help page (all answers), donate page | ✓ | ✓ |
| Equipment search, filters, results, empty and error states, listing cards | ✓ | ✓ |
| Sign in, sign up, reset and update password, access messages | ✓ | ✓ |
| Request form (all steps, validation, check-your-answers, confirmation) | ✓ | ✓ |
| Donation form (all steps, validation, photos, helper, confirmation) | ✓ | ✓ |
| Account overview, My requests (status and timeline), My donations, notifications list, messages, confirmation dialogs | ✓ | ✓ |
| Equipment type and condition names | ✓ | ✓ (values sent to the database stay in English) |
| Notification titles and bodies written by the database | ✓ | English only |
| About, how it works, privacy, terms, accessibility, methodology, evidence | ✓ | English only |
| Coordinator workspace and the judge demo | ✓ | English only (staff-facing) |
| Settings, saved equipment, organization registration and settings | ✓ | English only |

## Review status: required before any pilot

The Spanish strings were drafted with AI assistance and **have not been reviewed by a fluent speaker or a professional translator**. The help page says so in Spanish. Before a pilot, a qualified reviewer must check:

1. Safety and suitability wording: the homepage "Safety comes first" section, the footer disclaimer, `listing.note`, `don.cap.*` (weight limits), `measure.*` (how to measure), `req.seatWidth.*`, `req.doorway.*` and the inspection-related donation steps.
2. Consent and privacy wording: `signup.agree.*`, `don.addr.hint`, `thread.note.*`, `req.region.hint`.
3. Tone and register. The drafts use formal *usted*, and terms such as *andador con asiento (rollator)* and *patinete para rodilla* should be checked for the local Spanish-speaking community.

## Adding a language

1. Add a `Record<MessageKey, string>` object in each dictionary module.
2. Register it in `DICTS` in `src/lib/i18n/index.tsx`.
3. Add it to the Language options in `display-settings.tsx`.

The completeness test covers it automatically.

## Translation review checklist (for a fluent Spanish reviewer)

**Status:** not reviewed by anyone fluent. The AI-drafted Spanish is labelled as such in the code (`src/lib/i18n/dict-*.ts`) and on the Privacy and Terms pages.

**How to review:**

- Switch to Español with the "Text size & display" button.
- Go through each item below on a phone and on a computer.
- Mark each one **OK**, **Change** (write the new wording), or **Unclear** (explain why).

| # | Area | Where | What to check |
|---|---|---|---|
| 1 | Homepage | `/` | Headline, the "Por orden de llegada" vs MobilityRelay comparison, evidence table |
| 2 | Navigation and footer | every page | Menu names, "Pantalla" (display), language switch, skip link |
| 3 | Search | `/find`, `/map` | Filters, equipment type names, result counts, "no results" and connection-error messages |
| 4 | Donation form | `/account/donations/new` | Every step, measurement guide, photo instructions, confirmation screen |
| 5 | Request form | `/account/requests/new` | Pseudonym warning, medical-details warning, travel and doorway questions, confirmation |
| 6 | Sign-in and sign-up | `/login`, `/signup` | Labels, password rules, "check your email" |
| 7 | Password recovery | `/reset-password`, `/update-password`, `/auth/callback` | |
| 8 | Account | `/account`, settings, donations, requests, notifications | Status names and timelines; notification titles (details stay English and are labelled so) |
| 9 | Two-step verification | Account → Settings | Clear for someone who has never used an authenticator app? |
| 10 | Errors and confirmations | all forms | Error summary, inline errors, success messages, dialogs |
| 11 | Help, How it works, About, Contact | static pages | Plain language, no jargon |
| 12 | Privacy notice and Terms | `/privacy`, `/terms` | Meaning matches English; legal review if the partner requires it |
| 13 | Accessibility statement | `/accessibility` | |
| 14 | **Safety wording** | request form, help, terms, match explanations shown to the public | "No es consejo médico", weight limits, brakes, "confirme el ajuste": must be unambiguous |
| 15 | Terminology consistency | everywhere | One word per concept, using the glossary below |

**Glossary to confirm** (the current choices):

| English | Spanish |
|---|---|
| walker | andadera |
| rollator | andadera con ruedas y asiento |
| transport chair | silla de traslado |
| knee scooter | scooter de rodilla |
| shower chair | silla de ducha |
| match | asignación |
| inspection | inspección |
| handoff | entrega |
| organization | organización |
| request | solicitud |

Also check that a regional reader (Mexican, Caribbean, Central American) would understand the terms.

**Also verify:**

- The language choice persists after closing the browser.
- Typed form answers survive switching language mid-form.
- No text overflows at 320 px or at the largest text size. Automated checks cover overflow, but not readability.

**Record the result:** add a dated note here saying who reviewed which items. Do not mark the translation as reviewed until this is done.

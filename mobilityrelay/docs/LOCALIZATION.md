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

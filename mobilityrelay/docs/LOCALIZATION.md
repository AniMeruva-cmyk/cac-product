# Localization

- System: `src/lib/i18n/dict.ts` (typed keys; English is the source and the fallback), `src/lib/i18n/index.tsx` (`LanguageProvider`, `useT`, `T`). The choice is saved per device (`mr-lang`) and sets `<html lang>` so screen readers switch voices.
- Switching: "Español / English" button in the header and the Language option in "Text size & display".
- Translated now: navigation, skip link, display settings, homepage, help page title, search questions, footer disclaimer.
- Still English: account forms, status pages, coordinator workspace, help answers (the help page says so in Spanish).
- **Review required:** Spanish strings were drafted with AI assistance and have not been reviewed by a fluent speaker. Safety wording (homepage "Safety comes first", footer disclaimer) must be reviewed before any pilot.
- Adding a language: add a `Record<MessageKey, string>` object, register it in `DICTS`, and add it to the Language options.

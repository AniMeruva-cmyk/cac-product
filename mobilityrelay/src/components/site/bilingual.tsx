'use client';

import type { ReactNode } from 'react';
import { useLang } from '@/lib/i18n';

/**
 * Long-form pages (how it works, privacy, terms, ...) are written as two
 * complete texts rather than sentence-by-sentence keys, so each reads
 * naturally. The server renders both; the reader's language picks one.
 */
export function Bilingual({ en, es }: { en: ReactNode; es: ReactNode }) {
  const { lang } = useLang();
  return <>{lang === 'es' ? es : en}</>;
}

/** Shown at the top of Spanish legal and policy texts. */
export function UnreviewedNote() {
  return (
    <p className="border-l-4 border-warn bg-warn-soft px-4 py-3 text-base text-ink">
      Esta traducción fue preparada con ayuda de inteligencia artificial y todavía no la ha revisado una persona con dominio del español. Si hay alguna diferencia, vale la versión en inglés.
    </p>
  );
}

/** For pages that exist only in English (technical and staff pages): tells Spanish readers so, in Spanish. */
export function EnglishOnlyNote() {
  const { lang } = useLang();
  if (lang !== 'es') return null;
  return (
    <p lang="es" className="mx-auto mb-4 max-w-6xl border-l-4 border-warn bg-warn-soft px-4 py-3 text-base text-ink">
      Esta página es técnica o para el personal de las organizaciones y por ahora solo está en inglés.
    </p>
  );
}

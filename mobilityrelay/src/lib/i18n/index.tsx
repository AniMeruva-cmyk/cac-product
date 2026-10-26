'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { en, es, type MessageKey } from './dict';

export type Lang = 'en' | 'es';
const DICTS: Record<Lang, Record<MessageKey, string>> = { en, es };

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'en', setLang: () => undefined });

/** Language preference: saved per device, reflected in <html lang> for screen readers. */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');
  useEffect(() => {
    try {
      if (localStorage.getItem('mr-lang') === 'es') setLangState('es');
    } catch {
      /* ignore */
    }
  }, []);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    document.documentElement.lang = l;
    try {
      localStorage.setItem('mr-lang', l);
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);

/** Translate a key; falls back to English so a missing string never shows a raw key. */
export function translate(lang: Lang, key: MessageKey): string {
  return DICTS[lang][key] ?? en[key];
}

export function useT() {
  const { lang } = useContext(Ctx);
  return useCallback((key: MessageKey) => translate(lang, key), [lang]);
}

export function T({ k }: { k: MessageKey }) {
  return <>{useT()(k)}</>;
}

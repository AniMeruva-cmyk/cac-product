'use client';

import { useEffect, useState } from 'react';
import { Type } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button, cn } from '@/components/ui/primitives';
import { useLang, useT, type Lang } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';

type Pref = { key: string; attr: 'textSize' | 'contrast' | 'theme' | 'motion'; storage: string };
const PREFS: Record<string, Pref> = {
  size: { key: 'size', attr: 'textSize', storage: 'mr-text-size' },
  contrast: { key: 'contrast', attr: 'contrast', storage: 'mr-contrast' },
  theme: { key: 'theme', attr: 'theme', storage: 'mr-theme' },
  motion: { key: 'motion', attr: 'motion', storage: 'mr-motion' },
};

function read(p: Pref, fallback: string) {
  return document.documentElement.dataset[p.attr] ?? fallback;
}
function write(p: Pref, value: string, defaultValue: string) {
  const root = document.documentElement;
  try {
    if (value === defaultValue) {
      delete root.dataset[p.attr];
      localStorage.removeItem(p.storage);
    } else {
      root.dataset[p.attr] = value;
      localStorage.setItem(p.storage, value);
    }
  } catch {
    root.dataset[p.attr] = value;
  }
}

function Choice<T extends string>({ legend, value, onChange, options }: { legend: string; value: T; onChange: (v: T) => void; options: { v: T; label: string; sample?: string }[] }) {
  return (
    <fieldset className="mt-5">
      <legend className="mb-2 text-base font-bold text-ink">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {options.map((o) => (
          <label
            key={o.v}
            className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-md border-2 px-3 py-2 text-base', value === o.v ? 'border-accent bg-accent-soft text-ink' : 'border-line bg-surface text-ink hover:border-ink-3')}
          >
            <input type="radio" name={legend} checked={value === o.v} onChange={() => onChange(o.v)} className="h-5 w-5 shrink-0 accent-[rgb(var(--accent))]" />
            <span style={o.sample ? { fontSize: o.sample } : undefined}>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Display preferences: text size, contrast, colors, movement and language. Accessible by default; these are extras. */
export function DisplaySettings({ compact }: { compact?: boolean }) {
  const t = useT();
  const { lang, setLang } = useLang();
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState('standard');
  const [contrast, setContrast] = useState('standard');
  const [theme, setTheme] = useState('system');
  const [motion, setMotion] = useState('system');
  useEffect(() => {
    if (!open) return;
    setSize(read(PREFS.size!, 'standard'));
    setContrast(read(PREFS.contrast!, 'standard'));
    setTheme(read(PREFS.theme!, 'system'));
    setMotion(read(PREFS.motion!, 'system'));
  }, [open]);
  const k = (x: MessageKey) => t(x);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn('inline-flex min-h-11 items-center gap-2 rounded px-3 text-base font-medium text-ink hover:bg-sunken', compact && 'px-2')}
        aria-haspopup="dialog"
      >
        <Type className="h-5 w-5" aria-hidden />
        <span>{compact ? t('nav.display.short') : t('nav.display')}</span>
      </button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t('display.title')}
        description={t('display.intro')}
        wide
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                write(PREFS.size!, 'standard', 'standard');
                write(PREFS.contrast!, 'standard', 'standard');
                write(PREFS.theme!, 'system', 'system');
                write(PREFS.motion!, 'system', 'system');
                setSize('standard');
                setContrast('standard');
                setTheme('system');
                setMotion('system');
              }}
            >
              {t('display.reset')}
            </Button>
            <Button variant="primary" onClick={() => setOpen(false)}>
              {t('display.done')}
            </Button>
          </>
        }
      >
        <p className="rounded-md bg-sunken p-3 font-bold text-ink" aria-hidden>
          {t('display.sample')}
        </p>
        <Choice
          legend={k('display.size')}
          value={size}
          onChange={(v) => {
            setSize(v);
            write(PREFS.size!, v, 'standard');
          }}
          options={[
            { v: 'standard', label: k('display.size.standard') },
            { v: 'large', label: k('display.size.large'), sample: '1.1em' },
            { v: 'xl', label: k('display.size.xl'), sample: '1.2em' },
          ]}
        />
        <Choice
          legend={k('display.contrast')}
          value={contrast}
          onChange={(v) => {
            setContrast(v);
            write(PREFS.contrast!, v, 'standard');
          }}
          options={[
            { v: 'standard', label: k('display.contrast.standard') },
            { v: 'more', label: k('display.contrast.more') },
          ]}
        />
        <Choice
          legend={k('display.theme')}
          value={theme}
          onChange={(v) => {
            setTheme(v);
            write(PREFS.theme!, v, 'system');
          }}
          options={[
            { v: 'system', label: k('display.theme.system') },
            { v: 'light', label: k('display.theme.light') },
            { v: 'dark', label: k('display.theme.dark') },
          ]}
        />
        <Choice
          legend={k('display.motion')}
          value={motion}
          onChange={(v) => {
            setMotion(v);
            write(PREFS.motion!, v, 'system');
          }}
          options={[
            { v: 'system', label: k('display.motion.system') },
            { v: 'reduce', label: k('display.motion.reduce') },
          ]}
        />
        <Choice<Lang>
          legend={k('display.language')}
          value={lang}
          onChange={setLang}
          options={[
            { v: 'en', label: 'English' },
            { v: 'es', label: 'Español' },
          ]}
        />
      </Dialog>
    </>
  );
}

/** One-tap language switch for the header (the full set is in DisplaySettings). */
export function LanguageSwitch() {
  const { lang, setLang } = useLang();
  const other: Lang = lang === 'en' ? 'es' : 'en';
  return (
    <button type="button" onClick={() => setLang(other)} lang={other} className="inline-flex min-h-11 items-center rounded px-3 text-base font-medium text-ink hover:bg-sunken">
      {other === 'es' ? 'Español' : 'English'}
    </button>
  );
}

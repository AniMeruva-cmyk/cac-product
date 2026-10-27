'use client';

import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Button, Field, Textarea, cn } from './primitives';
import { useT } from '@/lib/i18n';

/** Accessible modal dialog (focus trap, Escape to close, labelled title). */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const t = useT();
  // Opened from state rather than a Radix Trigger, so remember the opener ourselves
  // and give focus back to it on close (WCAG 2.4.3).
  const opener = useRef<HTMLElement | null>(null);
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-[rgb(10_20_25/0.45)]" />
        <D.Content
          className={cn(
            'fixed left-1/2 top-1/2 z-50 flex max-h-[min(90vh,820px)] w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-md border border-line bg-surface shadow-pop focus:outline-none',
            wide ? 'max-w-3xl' : 'max-w-lg',
          )}
          aria-describedby={description ? undefined : undefined}
          onOpenAutoFocus={(e) => {
            // Still the element that opened the dialog at this point.
            opener.current = document.activeElement as HTMLElement | null;
            // Start on the first field of a form, not on the Close button.
            const first = (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>('[data-dialog-body] :is(input:not([type=hidden]), select, textarea):not([disabled])');
            if (first) {
              e.preventDefault();
              first.focus();
            }
          }}
          onCloseAutoFocus={(e) => {
            const el = opener.current;
            opener.current = null;
            if (el && el.isConnected && el !== document.body) {
              e.preventDefault();
              el.focus();
            }
          }}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div>
              <D.Title className="text-lg font-bold text-ink">{title}</D.Title>
              {description ? <D.Description className="mt-1 text-base text-ink-2">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
            </div>
            <D.Close asChild>
              <button type="button" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded border border-line px-3 text-sm font-medium text-ink hover:bg-sunken">
                <X className="h-4 w-4" aria-hidden />
                {t('dialog.close')}
              </button>
            </D.Close>
          </div>
          <div data-dialog-body className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Confirmation dialog, optionally requiring a typed reason. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  tone = 'primary',
  requireReason,
  reasonLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  requireReason?: boolean;
  reasonLabel?: string;
  onConfirm: (reason: string) => Promise<boolean | void> | boolean | void;
}) {
  const t = useT();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | undefined>();
  const submit = async () => {
    if (requireReason && reason.trim().length < 3) {
      setErr(t('dialog.reason.err'));
      return;
    }
    setBusy(true);
    const ok = await onConfirm(reason.trim());
    setBusy(false);
    if (ok !== false) {
      setReason('');
      setErr(undefined);
      onOpenChange(false);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          setReason('');
          setErr(undefined);
        }
        onOpenChange(v);
      }}
      title={title}
      description={description}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>
            {t('dialog.goBack')}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={submit} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {requireReason ? (
        <Field label={reasonLabel ?? t('dialog.reason')} htmlFor="confirm-reason" error={err} hint={t('dialog.reason.hint')}>
          <Textarea id="confirm-reason" value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!err} maxLength={300} autoFocus />
        </Field>
      ) : (
        <p className="text-base text-ink-2">{t('dialog.recorded')}</p>
      )}
    </Dialog>
  );
}

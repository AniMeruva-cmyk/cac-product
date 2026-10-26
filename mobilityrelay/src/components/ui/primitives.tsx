'use client';

import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { cloneElement, forwardRef, isValidElement, useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { useT } from '@/lib/i18n';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle';
type Size = 'sm' | 'md' | 'lg';

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink hover:bg-accent/90 border border-transparent font-bold',
  secondary: 'bg-surface text-ink border border-ink/25 hover:border-ink/50 hover:bg-sunken',
  ghost: 'bg-transparent text-ink-2 hover:text-ink hover:bg-sunken border border-transparent',
  danger: 'bg-surface text-danger border border-danger/40 hover:bg-danger-soft',
  subtle: 'bg-accent-soft text-accent border border-transparent hover:bg-accent-soft/70',
};
const sizes: Record<Size, string> = {
  // At the default 18px root: sm ≈ 45px, md ≈ 50px tall (WCAG 2.2 target size, and comfortable for tremor).
  sm: 'min-h-10 px-3 text-sm gap-1.5',
  md: 'min-h-11 px-4 text-base gap-2',
  lg: 'min-h-12 px-6 text-lg gap-2',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex max-w-full shrink-0 items-center justify-center rounded text-center font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

type Tone = 'neutral' | 'accent' | 'warn' | 'danger' | 'info' | 'outline';
const tones: Record<Tone, string> = {
  neutral: 'bg-sunken text-ink-2',
  accent: 'bg-accent-soft text-accent',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  outline: 'border border-line text-ink-2',
};

/** Status label. Always text, never color alone. */
export function Badge({ tone = 'neutral', children, className, icon }: { tone?: Tone; children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded px-2 py-0.5 text-sm font-medium leading-5 whitespace-nowrap', tones[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

export function Card({ className, children, as: As = 'section', ...rest }: { className?: string; children: ReactNode; as?: 'section' | 'div' | 'article'; 'aria-labelledby'?: string; id?: string }) {
  return (
    <As className={cn('rounded-md border border-line bg-surface shadow-card', className)} {...rest}>
      {children}
    </As>
  );
}

export function CardHeader({ title, description, actions, id, level = 2 }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; id?: string; level?: 2 | 3 }) {
  const H = level === 2 ? 'h2' : 'h3';
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
      <div className="min-w-0">
        <H id={id} className="text-lg font-bold leading-7 text-ink">
          {title}
        </H>
        {description && <p className="mt-1 max-w-3xl text-base text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Connects hint and error text to the control for screen readers (aria-describedby / aria-invalid). */
function linkDescriptions(children: ReactNode, ids: string, invalid: boolean): ReactNode {
  if (!isValidElement(children)) return children;
  const props = children.props as Record<string, unknown>;
  const extra: Record<string, unknown> = {};
  if (ids && !props['aria-describedby']) extra['aria-describedby'] = ids;
  if (invalid && props['aria-invalid'] === undefined) extra['aria-invalid'] = true;
  return Object.keys(extra).length ? cloneElement(children, extra) : children;
}

function OptionalTag() {
  const t = useT();
  return <span className="ml-1.5 text-base font-normal text-ink-2">{t('form.optional')}</span>;
}

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  className,
  optional,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  htmlFor: string;
  className?: string;
  optional?: boolean;
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-base font-bold text-ink">
        {label}
        {optional && <OptionalTag />}
      </label>
      {hint && (
        <p id={`${htmlFor}-hint`} className="text-sm text-ink-2">
          {hint}
        </p>
      )}
      {linkDescriptions(children, [hint ? `${htmlFor}-hint` : '', error ? `${htmlFor}-error` : ''].filter(Boolean).join(' '), !!error)}
      {error && (
        <p id={`${htmlFor}-error`} className="flex items-start gap-1.5 text-sm font-bold text-danger">
          <span aria-hidden>⚠</span>
          <span>
            <span className="sr-only">Error: </span>
            {error}
          </span>
        </p>
      )}
    </div>
  );
}

const control =
  'min-h-11 w-full rounded border-2 border-line bg-surface px-3 text-base text-ink placeholder:text-ink-3 focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/30 aria-[invalid=true]:border-danger disabled:opacity-60';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cn(control, className)} {...rest} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cn(control, 'pr-8', className)} {...rest}>
      {children}
    </select>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cn(control, 'h-auto min-h-[72px] py-2', className)} {...rest} />;
});

export function Checkbox({ label, checked, onChange, id, description }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; id?: string; description?: ReactNode }) {
  const auto = useId();
  const cid = id ?? auto;
  return (
    <label htmlFor={cid} className="flex min-h-11 cursor-pointer items-start gap-3 rounded py-2 text-base text-ink">
      <input id={cid} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 rounded border-line accent-[rgb(var(--accent))]" />
      <span>
        {label}
        {description && <span className="block text-sm text-ink-2">{description}</span>}
      </span>
    </label>
  );
}

export function EmptyState({ title, children, action, icon }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      {icon && <div className="text-ink-3">{icon}</div>}
      <p className="text-lg font-bold text-ink">{title}</p>
      {children && <div className="max-w-lg text-base text-ink-2">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} aria-hidden />;
}

export function Stat({ label, value, sub, tone, href }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'accent' | 'warn' | 'danger'; href?: string }) {
  const inner = (
    <>
      <div className="text-base font-medium text-ink-2">{label}</div>
      <div className={cn('mt-1 text-3xl font-bold tabular leading-9 text-ink', tone === 'accent' && 'text-accent', tone === 'warn' && 'text-warn', tone === 'danger' && 'text-danger')}>{value}</div>
      {sub && <div className="mt-0.5 text-sm text-ink-2">{sub}</div>}
    </>
  );
  const cls = 'block border-t-2 border-ink/70 pt-3 pb-2';
  return href ? (
    <a href={href} className={cn(cls, 'transition-colors hover:border-accent hover:bg-sunken/60')}>
      {inner}
    </a>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-ink">{title}</h1>
        {description && <p className="mt-2 max-w-3xl text-lg text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Segmented control (radio-group semantics). */
export function Segmented<T extends string>({ value, onChange, options, label, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string; size?: 'sm' | 'md' }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full flex-wrap rounded border border-line bg-sunken p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-[5px] px-3 font-medium transition-colors',
            size === 'sm' ? 'min-h-9 text-sm' : 'min-h-10 text-base',
            value === o.value ? 'bg-surface font-bold text-ink ring-1 ring-ink/30' : 'text-ink-2 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-line bg-sunken px-1 font-mono text-xs text-ink-2">{children}</kbd>;
}

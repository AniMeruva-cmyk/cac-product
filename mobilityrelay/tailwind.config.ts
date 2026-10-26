import type { Config } from 'tailwindcss';

const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'),
        surface: v('surface'),
        sunken: v('sunken'),
        ink: v('ink'),
        'ink-2': v('ink-2'),
        'ink-3': v('ink-3'),
        line: v('line'),
        accent: v('accent'),
        'accent-ink': v('accent-ink'),
        'accent-soft': v('accent-soft'),
        warn: v('warn'),
        'warn-soft': v('warn-soft'),
        danger: v('danger'),
        'danger-soft': v('danger-soft'),
        info: v('info'),
        'info-soft': v('info-soft'),
        focus: v('focus'),
      },
      fontFamily: {
        sans: ['"Atkinson Hyperlegible Next"', '"Atkinson Hyperlegible"', 'system-ui', '-apple-system', '"Segoe UI"', 'sans-serif'],
        mono: ['"Atkinson Hyperlegible Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      borderRadius: { DEFAULT: '6px', md: '8px', lg: '10px' },
      boxShadow: {
        card: '0 1px 2px rgb(16 32 40 / 0.05)',
        pop: '0 8px 28px rgb(16 32 40 / 0.16)',
      },
      fontSize: { '2xs': ['11px', '16px'] },
    },
  },
  plugins: [],
} satisfies Config;

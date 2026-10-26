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
      // Accessible type scale (rem, so it follows the browser setting and the
      // in-app text-size preference). With the default 112.5% root, base = 18px.
      fontSize: {
        '2xs': ['0.75rem', '1.4'],
        xs: ['0.8125rem', '1.45'],
        sm: ['0.9rem', '1.5'],
        base: ['1rem', '1.6'],
        lg: ['1.125rem', '1.55'],
        xl: ['1.3rem', '1.4'],
        '2xl': ['1.55rem', '1.3'],
        '3xl': ['1.9rem', '1.2'],
        '4xl': ['2.3rem', '1.15'],
        '5xl': ['2.75rem', '1.1'],
      },
    },
  },
  plugins: [],
} satisfies Config;

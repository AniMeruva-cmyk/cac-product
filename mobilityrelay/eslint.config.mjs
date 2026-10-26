import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const config = [
  { ignores: ['.next/**', 'node_modules/**', 'public/vendor/**', 'legacy/**', 'playwright-report/**', 'test-results/**', 'next-env.d.ts'] },
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      '@next/next/no-page-custom-font': 'off',
      // React 19 compiler-era rules added in eslint-config-next 16. Our effects that set state
      // read browser-only sources (localStorage, URL, matchMedia) after hydration, which is the
      // documented way to avoid hydration mismatches, so this rule is off rather than suppressed per line.
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
    },
  },
];

export default config;

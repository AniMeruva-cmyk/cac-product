// MapLibre GL 6 loads its tile worker from a URL next to its own module. Bundlers
// (Turbopack) don't emit that file, so we serve a copy from /public and point
// MapLibre at it with setWorkerUrl(). Runs automatically before dev and build.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const pkgDir = dirname(require.resolve('maplibre-gl/package.json'));
const { version } = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
mkdirSync('public/vendor', { recursive: true });
copyFileSync(join(pkgDir, 'dist/maplibre-gl-worker.mjs'), `public/vendor/maplibre-gl-worker-${version}.mjs`);
console.log(`maplibre worker ${version} copied to public/vendor`);

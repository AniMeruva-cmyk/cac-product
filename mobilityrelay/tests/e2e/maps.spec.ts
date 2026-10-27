import { expect, test } from '@playwright/test';

/**
 * MapLibre 6: the worker loads under the CSP, the attribution control is
 * present, and when tiles cannot load the page explains it and keeps the list.
 * Tile hosts are blocked here on purpose so the failure path is exercised
 * deterministically; successful tile rendering is a manual check on a preview
 * deployment (docs/STAGING.md).
 */
test.beforeEach(async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
});

// /map needs the live service (it lists real equipment); without it the demo map is the one with points.
for (const path of ['/demo/map']) {
  test(`map on ${path}: worker loads, attribution present, tile failure explained, list alternative present`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(path);
    const region = page.getByRole('region', { name: /map; the same information is listed on this page/ }).first();
    await expect(region).toBeVisible();
    await expect(region.locator('canvas')).toBeAttached({ timeout: 15_000 });
    await expect(page.getByText(/street map could not load/)).toBeVisible({ timeout: 15_000 });
    await expect(region.locator('.maplibregl-ctrl-attrib')).toBeAttached();
    expect(errors.filter((e) => /worker|Content Security Policy|Refused to/i.test(e))).toEqual([]);
    // the information is also available without the map
    await expect(page.getByRole('list').or(page.getByRole('table')).first()).toBeVisible();
  });
}

test('map messages follow the language', async ({ page }) => {
  await page.goto('/demo/map');
  await page.evaluate(() => localStorage.setItem('mr-lang', 'es'));
  await page.goto('/demo/map');
  await expect(page.getByRole('region', { name: /mapa; la misma información/ }).first()).toBeVisible();
  await expect(page.getByText(/No se pudo cargar el mapa de calles/)).toBeVisible({ timeout: 15_000 });
});

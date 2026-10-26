import { expect, test } from '@playwright/test';

/**
 * Production/demo separation and the platform pages. These run against a build
 * WITHOUT Supabase configured (CI), so live features must say so honestly.
 */

test('demo never contacts the hosted database', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (/supabase/.test(u.hostname)) external.push(r.url());
  });
  await page.goto('/demo');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/demo/matching');
  await page.getByRole('button', { name: /Run (matching|optimizer)/i }).first().click();
  await page.goto('/demo/donor');
  await page.goto('/demo/showcase');
  expect(external).toEqual([]);
});

test('demo landing offers every role and reset', async ({ page }) => {
  await page.goto('/demo');
  for (const name of ['Judge showcase', 'Be a donor', 'Be a requester', 'Be a coordinator', 'See the map']) await expect(page.getByRole('main').getByRole('link', { name: new RegExp(name) })).toBeVisible();
  await expect(page.getByRole('main').getByRole('button', { name: 'Reset demo' })).toBeVisible();
});

test('demo donor journey: donate, then see it waiting for inspection', async ({ page }) => {
  await page.goto('/demo');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/demo/donor');
  await page.getByRole('button', { name: 'Donate an item' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Description').fill('Folding wheelchair with footrests, demo');
  await dlg.getByRole('button', { name: /Add equipment|Save/ }).click();
  await expect(page.getByRole('heading', { name: 'Manual wheelchair' })).toBeVisible();
  await expect(page.getByText('Inspected and approved')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go there' }).first()).toHaveAttribute('href', '/demo/inventory');
});

test('showcase: first-come vs optimized animation reaches the result', async ({ page }) => {
  await page.goto('/demo/showcase');
  const d1 = page.locator('#d1');
  for (let i = 0; i < 7; i++) await d1.getByRole('button', { name: 'Next step' }).click();
  await expect(d1.getByRole('status')).toContainText('The optimizer places');
});

test('showcase: brute-force check agrees in every small scenario', async ({ page }) => {
  await page.goto('/demo/showcase');
  await page.locator('#d5').getByRole('button', { name: 'Run the experiment' }).click();
  await expect(page.locator('#d5')).toContainText('best possible score in 100 of 100', { timeout: 30_000 });
});

test('old workspace URLs redirect to the demo', async ({ page }) => {
  await page.goto('/matching');
  await expect(page).toHaveURL(/\/demo\/matching$/);
});

test('live features explain they are not configured instead of faking data', async ({ page }) => {
  for (const p of ['/find', '/organizations', '/account', '/account/donations/new', '/org/settings']) {
    await page.goto(p);
    await expect(page.getByText(/not configured on this deployment/).first()).toBeVisible();
  }
});

test('public content pages render', async ({ page }) => {
  for (const [p, h] of [['/about', 'About MobilityRelay'], ['/how-it-works', 'How it works'], ['/donate', 'Donate mobility equipment'], ['/privacy', 'Privacy notice'], ['/terms', 'Terms of use'], ['/accessibility', 'Accessibility'], ['/contact', 'Contact'], ['/architecture', 'Architecture']] as const) {
    await page.goto(p);
    await expect(page.getByRole('heading', { level: 1, name: h })).toBeVisible();
  }
});

test('AI routes validate input and fall back to the local parser without a key', async ({ request }) => {
  const bad = await request.post('/api/ai/search', { data: { text: 'x' } });
  expect(bad.status()).toBe(400);
  const ok = await request.post('/api/ai/search', { data: { text: 'folding walker near Gastonia within 10 miles' } });
  expect(ok.status()).toBe(200);
  const j = await ok.json();
  expect(j.source).toBe('parser');
  expect(j.filters).toMatchObject({ type: 'Walker', region: 'Gastonia', radius: 10, foldable: true });
  const l = await request.post('/api/ai/listing', { data: { text: 'Drive rollator, 300 lb capacity, brakes work, good condition' } });
  expect(l.status()).toBe(200);
  expect((await l.json()).source).toBe('parser');
});

test('security headers include a content security policy', async ({ request }) => {
  const r = await request.get('/');
  const h = r.headers();
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['content-security-policy']).toContain("object-src 'none'");
  expect(h['x-content-type-options']).toBe('nosniff');
});

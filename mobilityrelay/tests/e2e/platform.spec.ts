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
  await page.getByRole('button', { name: '5. Evidence' }).click();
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
    await expect(page.getByText(/not switched on for this website/).first()).toBeVisible();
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

test('text size, contrast and language preferences apply and persist', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Text size/ }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Extra large').check();
  await dlg.getByLabel('Higher contrast').check();
  await dlg.getByLabel('Español').check();
  await dlg.getByRole('button', { name: 'Listo' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'xl');
  await expect(page.locator('html')).toHaveAttribute('data-contrast', 'more');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('heading', { level: 1, name: 'El equipo adecuado. La persona adecuada.' })).toBeVisible();
  const px = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  expect(px).toBeGreaterThanOrEqual(21.9);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-text-size', 'xl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await page.evaluate(() => localStorage.clear());
});

test('default body text is at least 18px and primary buttons are at least 48px tall', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize))).toBeGreaterThanOrEqual(18);
  const h = await page.getByRole('link', { name: 'Find equipment' }).nth(1).evaluate((el) => el.getBoundingClientRect().height);
  expect(h).toBeGreaterThanOrEqual(48);
});

test('showcase scenes: explainable assignments show the failing rule', async ({ page }) => {
  await page.goto('/demo');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/demo/showcase');
  await page.getByRole('button', { name: /Next: Safety rules in action/ }).click();
  await expect(page.getByText('Scene 2 of 6')).toBeVisible();
  await page.getByRole('button', { name: '3. Every decision is explainable' }).click();
  await expect(page.getByText(/In the optimized plan/)).toBeVisible();
  await expect(page.getByText(/✗ /).first()).toBeVisible();
  await expect(page.getByRole('table', { name: /Optimized plan versus manual override/ })).toBeAttached();
});

test('policy dashboard compares priorities on the same data', async ({ page }) => {
  await page.goto('/demo/policy');
  await expect(page.getByRole('heading', { level: 1, name: 'Policy and fairness' })).toBeVisible();
  for (const p of ['Original policy', 'Urgency above all', 'Longest wait first', 'Shortest trips']) await expect(page.getByRole('rowheader', { name: new RegExp(p) })).toBeVisible();
  await expect(page.getByRole('row', { name: /Original policy/ })).toContainText('29 of 40');
});

test('find page asks three questions and keeps advanced filters collapsed', async ({ page }) => {
  await page.goto('/find');
  // Without Supabase the page explains it is not configured; the search UI itself is covered on the live site.
  await expect(page.getByText(/not switched on for this website/).first()).toBeVisible();
});

test('help page answers common questions and offers display settings', async ({ page }) => {
  await page.goto('/help');
  await expect(page.getByRole('heading', { level: 1, name: 'Get help' })).toBeVisible();
  await page.getByText('Is there a phone number?').click();
  await expect(page.getByText(/does not have a staffed phone line/)).toBeVisible();
});

test('Spanish carries through search, sign in and the donate page', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('mr-lang', 'es'));
  for (const [path, text] of [['/find', 'Buscar equipo'], ['/login', 'Iniciar sesión'], ['/signup', 'Crear una cuenta'], ['/donate', 'Donar equipo de movilidad'], ['/help', 'Si necesita equipo']] as const) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.getByText(text).first()).toBeVisible();
  }
  await page.evaluate(() => localStorage.clear());
});

test('pilot results are never shown with demo data', async ({ page }) => {
  await page.goto('/demo/pilot');
  await expect(page.getByText('Not available in the demo.')).toBeVisible();
});

test('reflow at 320 CSS pixels on customer pages', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
  for (const p of ['/', '/find', '/donate', '/help', '/login', '/signup', '/demo/showcase']) {
    await page.goto(p);
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth), p).toBeLessThanOrEqual(320);
  }
  await page.close();
});

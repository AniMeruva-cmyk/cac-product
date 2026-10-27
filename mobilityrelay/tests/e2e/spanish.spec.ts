import { expect, test } from '@playwright/test';

/**
 * Every customer-facing page reads in Spanish when Spanish is chosen (heuristic:
 * common English function words), and staff/technical pages that are
 * English-only say so in Spanish. Signed-in account pages are covered by
 * tests/hosted against a real Supabase stack.
 */
const CUSTOMER = ['/', '/find', '/map', '/donate', '/help', '/login', '/signup', '/reset-password', '/update-password', '/organizations', '/how-it-works', '/about', '/privacy', '/terms', '/accessibility', '/contact', '/account', '/no-such-page'];
const ENGLISH_ONLY = ['/evidence', '/methodology', '/demo/dashboard', '/org/register'];
const STOP = /^(the|and|your|you|with|for|this|that|are|is|of|to|we|our|can|not|or|be|it|on|in|what|how|who)$/;

test('customer pages are in Spanish, with lang="es"', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('mr-lang', 'es'));
  const english: string[] = [];
  for (const path of CUSTOMER) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    const words = (await page.locator('body').innerText()).split(/[^A-Za-zÁÉÍÓÚáéíóúñÑü']+/);
    const hits = words.filter((w) => STOP.test(w));
    if (hits.length > 2) english.push(`${path}: ${hits.length} English words`);
  }
  expect(english).toEqual([]);
});

test('English-only staff and technical pages say so in Spanish', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('mr-lang', 'es'));
  for (const path of ENGLISH_ONLY) {
    await page.goto(path);
    await expect(page.getByText('por ahora solo está en inglés').first()).toBeVisible();
  }
});

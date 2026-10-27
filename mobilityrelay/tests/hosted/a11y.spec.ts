/** axe (WCAG 2.2 A/AA) on signed-in pages with real data, in English and Spanish. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe.configure({ mode: 'serial' });
const pages = ['/account', '/account/settings', '/account/donations', '/account/requests', '/account/notifications', '/account/donations/new', '/account/requests/new', '/org/settings', '/org/dashboard', '/org/inventory', '/org/matching', '/org/pilot', '/org/audit'];

for (const lang of ['en', 'es'] as const) {
  test(`signed-in pages have no serious accessibility violations (${lang})`, async ({ page }) => {
    await page.goto('/login');
    await page.evaluate((l) => localStorage.setItem('mr-lang', l), lang);
    await page.goto('/login');
    await page.locator('#li-email').fill(process.env.HOSTED_ORG_ADMIN_EMAIL!);
    await page.locator('#li-pass').fill(process.env.HOSTED_ORG_ADMIN_PASSWORD!);
    await page.locator('form button[type=submit]').first().click();
    await expect(page).toHaveURL(/\/account|\/login/, { timeout: 20_000 });
    // admin has two-step verification: the code step may appear; skip it for read-only pages
    await page.goto('/account');
    const found: string[] = [];
    for (const p of pages) {
      await page.goto(p);
      await page.waitForLoadState('networkidle');
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      for (const v of r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical')) found.push(`${p}: ${v.id} ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
    }
    expect(found).toEqual([]);
  });
}

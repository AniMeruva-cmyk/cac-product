import { expect, test } from '@playwright/test';

test('mobile: navigation drawer works and pages have no horizontal overflow', async ({ page }) => {
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('dialog', { name: 'Navigation' }).getByRole('link', { name: 'Matching' }).click();
  await expect(page).toHaveURL(/\/matching/);
  for (const p of ['/', '/dashboard', '/inventory', '/requests', '/matching', '/compare', '/evidence', '/handoffs']) {
    await page.goto(p);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow on ${p}`).toBeLessThanOrEqual(1);
  }
});

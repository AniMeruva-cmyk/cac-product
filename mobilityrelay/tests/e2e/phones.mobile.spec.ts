import { expect, test } from '@playwright/test';

/**
 * Phone widths from small Android (320) to large iPhone (430), with touch.
 * Runs in the "mobile" project (Pixel 7 Chromium). Screenshots are attached
 * to the report for visual review. Not a substitute for real devices.
 */
const WIDTHS = [320, 375, 390, 430];
const PAGES = ['/', '/find', '/donate', '/login', '/signup', '/help', '/organizations', '/demo/showcase', '/demo/dashboard', '/demo/matching', '/demo/policy', '/demo/inventory', '/demo/handoffs'];

for (const width of WIDTHS) {
  test(`phone ${width}px: no sideways scrolling, readable text, usable tap targets`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 800 });
    const problems: string[] = [];
    for (const path of PAGES) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const r = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const overflow = document.documentElement.scrollWidth - vw;
        const targets = [...document.querySelectorAll('main a[href], main button, main input, main select, header a[href], header button')]
          .filter((e) => !e.closest('.sr-only') && !e.classList.contains('sr-only'))
          .map((e) => e.getBoundingClientRect())
          .filter((b) => b.width > 0 && b.height > 0 && (b.height < 24 || b.width < 24)).length; // WCAG 2.2 AA target size minimum
        const tiny = [...document.querySelectorAll('main p, main li, main td, main th, main label, main button, main a')]
          .filter((e) => e.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(e).fontSize) < 14).length;
        return { overflow, targets, tiny };
      });
      if (r.overflow > 1) problems.push(`${path}: ${r.overflow}px sideways scroll`);
      if (r.targets) problems.push(`${path}: ${r.targets} tap targets under 24px`);
      if (r.tiny) problems.push(`${path}: ${r.tiny} text elements under 14px`);
      if (width === 320 || width === 390) await info.attach(`${width}${path.replace(/\//g, '_')}.png`, { body: await page.screenshot(), contentType: 'image/png' });
    }
    expect(problems).toEqual([]);
  });
}

test('phone 320px: brand and menu share one row; the menu opens and closes by touch', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/');
  const brand = await page.getByRole('link', { name: 'MobilityRelay home' }).first().boundingBox();
  const menu = page.getByRole('button', { name: 'Menu' });
  const mb = await menu.boundingBox();
  expect(Math.abs(brand!.y + brand!.height / 2 - (mb!.y + mb!.height / 2))).toBeLessThan(12);
  expect(mb!.height).toBeGreaterThanOrEqual(44);
  await menu.tap();
  await expect(page.locator('#site-menu')).toBeVisible();
  await page.getByRole('button', { name: /Close/ }).tap();
  await expect(page.locator('#site-menu')).toBeHidden();
});

test('phone 375px: the demo workspace header leaves the page content on the first screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto('/demo/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const h1 = await page.getByRole('heading', { level: 1 }).boundingBox();
  expect(h1!.y).toBeLessThan(260); // was ~330 before the header was compacted
  await expect(page.getByRole('button', { name: 'Guided demo' })).toBeVisible();
});

test('phone: dialogs fit the screen and can be dismissed', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/demo/inventory');
  await page.getByRole('button', { name: 'Add equipment' }).first().tap();
  const dlg = page.getByRole('dialog', { name: 'Add donated equipment' });
  const b = await dlg.boundingBox();
  expect(b!.x).toBeGreaterThanOrEqual(0);
  expect(b!.x + b!.width).toBeLessThanOrEqual(320);
  expect(b!.y + b!.height).toBeLessThanOrEqual(640);
  await dlg.getByRole('button', { name: 'Close' }).tap();
  await expect(dlg).toBeHidden();
});

test('phone: Spanish with extra-large text still fits', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('mr-lang', 'es');
    localStorage.setItem('mr-text-size', 'xl');
  });
  for (const path of ['/', '/find', '/donate', '/help', '/login']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(1);
  }
});

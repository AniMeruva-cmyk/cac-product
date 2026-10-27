import { expect, test } from '@playwright/test';

/**
 * Keyboard-only and display-preference checks that a browser can verify
 * automatically. These do not replace testing with real assistive technology
 * (docs/ACCESSIBILITY_TEST_PLAN.md).
 */
test('skip link is the first Tab stop and moves focus to the main content', async ({ page }) => {
  await page.goto('/find');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
});

test('a form can be completed with the keyboard alone; errors are announced and linked', async ({ page }) => {
  await page.goto('/demo/requests');
  await page.getByRole('button', { name: 'Add request' }).focus();
  await page.keyboard.press('Enter');
  const dlg = page.getByRole('dialog', { name: 'Add recipient request' });
  await expect(dlg).toBeVisible();
  const name = dlg.getByLabel('Initials or pseudonym');
  await expect(name).toBeFocused();
  await page.keyboard.type('John Smith');
  await dlg.getByRole('button', { name: 'Add request' }).focus();
  await page.keyboard.press('Enter');
  await expect(dlg.getByText(/Looks like a full name/)).toBeVisible();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  const describedBy = await name.getAttribute('aria-describedby');
  expect(describedBy).toBeTruthy();
  await expect(page.locator(`[id="${describedBy!.split(' ')[0]}"]`)).toBeAttached();
});

test('dialogs trap focus, close with Escape and return focus to the opener', async ({ page }) => {
  await page.goto('/');
  const opener = page.getByRole('button', { name: /Text size/ }).first();
  await opener.focus();
  await page.keyboard.press('Enter');
  const dlg = page.getByRole('dialog', { name: 'Text size and display' });
  await expect(dlg).toBeVisible();
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    expect(await dlg.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(opener).toBeFocused();
});

test('text size preference applies on every page and persists', async ({ page }) => {
  await page.goto('/');
  const base = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  await page.getByRole('button', { name: /Text size/ }).first().click();
  await page.getByRole('dialog').getByText('Extra large').click();
  await page.keyboard.press('Escape');
  for (const path of ['/find', '/donate', '/help', '/demo/dashboard']) {
    await page.goto(path);
    const size = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
    expect({ path, larger: size > base * 1.1 }).toEqual({ path, larger: true });
  }
});

test('body text is at least 18 px at the standard size, and buttons are at least 44 px tall', async ({ page }) => {
  await page.goto('/donate');
  expect(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('main p') ?? document.body).fontSize))).toBeGreaterThanOrEqual(18);
  const small = await page.locator('main button:visible, main a.btn-primary:visible, main a.btn-secondary:visible').evaluateAll((els) =>
    els.map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0 && r.height < 44).length,
  );
  expect(small).toBe(0);
});

test('reduced motion is respected', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('/');
  const long = await page.evaluate(() =>
    [...document.querySelectorAll('*')].filter((e) => {
      const s = getComputedStyle(e);
      return parseFloat(s.transitionDuration) > 0.05 || (s.animationName !== 'none' && parseFloat(s.animationDuration) > 0.05);
    }).length,
  );
  expect(long).toBe(0);
  await ctx.close();
});

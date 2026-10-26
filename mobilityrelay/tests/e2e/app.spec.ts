import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';



async function freshDemo(page: Page) {
  await page.goto('/demo/dashboard');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/demo/dashboard');
  await expect(page.getByText('Interactive demo · fictional data').first()).toBeVisible();
}

test('landing page loads and the live preview switches methods', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: /The right equipment/ })).toBeVisible();
  const board = page.getByLabel('Allocation method');
  await expect(page.getByText(/4 of 6/).first()).toBeVisible();
  await board.getByRole('radio', { name: 'MobilityRelay' }).click();
  await expect(page.getByText(/5 of 6/).first()).toBeVisible();
  // README experiment computed live in the browser
  await page.getByRole('region', { name: 'Evidence summary' }).scrollIntoViewIfNeeded(); // computed lazily when visible
  await expect(page.getByText('21.05')).toBeVisible({ timeout: 15000 });
  await page.getByRole('link', { name: /Explore the interactive demo/ }).first().click();
  await expect(page).toHaveURL(/\/demo\/showcase$/);
});

test('demo opens with the fictional organization and computed metrics', async ({ page }) => {
  await freshDemo(page);
  await expect(page.getByText('Charlotte Mobility Exchange — Demo Organization')).toBeVisible();
  await expect(page.getByText('26 of 40')).toBeVisible();
  await expect(page.getByText('29 of 40')).toBeVisible();
});

test('equipment can be added, starts pending, and can be approved; data persists after refresh', async ({ page }) => {
  await freshDemo(page);
  await page.goto('/demo/inventory');
  await page.getByRole('button', { name: 'Add equipment' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add donated equipment' });
  await dlg.getByLabel('Equipment type').selectOption('Walker');
  await dlg.getByLabel('Description').fill('E2E test walker with wheels');
  await dlg.getByLabel('Weight capacity (lb)').fill('350');
  await dlg.getByLabel('Pickup region').selectOption('Concord');
  await dlg.getByRole('button', { name: 'Add equipment' }).click();
  // detail opens for the new item
  const detail = page.getByRole('dialog', { name: /EQ-1049 · Walker/ });
  await expect(detail).toBeVisible();
  await expect(detail.getByText('Pending inspection').first()).toBeVisible();
  await expect(detail.getByRole('button', { name: 'Approve for matching' })).toBeDisabled();
  for (const r of await detail.getByRole('radio', { name: 'Passes' }).all()) await r.check();
  await detail.getByRole('button', { name: 'Approve for matching' }).click();
  await expect(page.getByText('Approved EQ-1049. It is now eligible for matching.').first()).toBeVisible();
  await page.reload();
  await page.getByLabel('Search equipment').fill('E2E test walker');
  await expect(page.getByRole('cell', { name: 'EQ-1049', exact: true })).toBeVisible();
  await expect(page.getByRole('row', { name: /EQ-1049/ }).getByText('Ready for matching')).toBeVisible();
});

test('validation rejects bad input and identifying details', async ({ page }) => {
  await freshDemo(page);
  await page.goto('/demo/requests');
  await page.getByRole('button', { name: 'Add request' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add recipient request' });
  await dlg.getByLabel('Initials or pseudonym').fill('John Smith');
  await dlg.getByRole('button', { name: 'Add request' }).click();
  await expect(dlg.getByText(/Looks like a full name/)).toBeVisible();
  await dlg.getByLabel('Initials or pseudonym').fill('Q.E.');
  await dlg.getByLabel('Weight the equipment must support (lb)').fill('5');
  await dlg.getByRole('button', { name: 'Add request' }).click();
  await expect(dlg.getByText('At least 40 lb')).toBeVisible();
  await dlg.getByLabel('Weight the equipment must support (lb)').fill('190');
  await dlg.getByLabel('I have verified this request').check();
  await dlg.getByRole('button', { name: 'Add request' }).click();
  await expect(page.getByRole('dialog', { name: /RQ-2051 · Q.E./ })).toBeVisible();
});

test('matching runs, explains a proposal, and an approved assignment completes the handoff workflow', async ({ page }) => {
  await freshDemo(page);
  await page.goto('/demo/matching');
  await page.getByRole('button', { name: 'Run matching' }).first().click();
  await expect(page.getByText(/RUN-1/).first()).toBeVisible();
  await expect(page.getByText(/29 proposed for 40 open requests \(first-come would fill 26\)/)).toBeVisible();
  const first = page.getByRole('list', { name: 'Proposals' }).getByRole('button').first();
  await first.click();
  await expect(page.getByRole('heading', { name: /Hard requirements/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Why this pairing/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Assignment Impact Explorer' })).toBeVisible();
  await page.getByRole('button', { name: 'Approve assignment' }).click();
  await expect(page.getByText(/HO-3006 created and the item is held/).first()).toBeVisible();

  await page.goto('/demo/handoffs');
  await expect(page.getByRole('heading', { name: 'HO-3006' })).toBeVisible();
  await page.getByRole('article').filter({ hasText: 'HO-3006' }).getByRole('button', { name: 'Reserve pickup' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reserve' }).click();
  await page.getByRole('tab', { name: /3\. Reserved/ }).click();
  await page.getByRole('article').filter({ hasText: 'HO-3006' }).getByRole('button', { name: 'Confirm handed off' }).click();
  await page.getByRole('tab', { name: /4\. Handed off/ }).click();
  await page.getByRole('article').filter({ hasText: 'HO-3006' }).getByRole('button', { name: 'Mark completed' }).click();
  await page.getByRole('tab', { name: /5\. Completed/ }).click();
  const done = page.getByRole('article').filter({ hasText: 'HO-3006' });
  await expect(done.getByText('Completed', { exact: true }).first()).toBeVisible();
  await done.getByText(/Audit trail/).click();
  await expect(done.getByText('Coordinator approved')).toBeVisible();
});

test('impact explorer compares a manual override with the optimized plan', async ({ page }) => {
  await freshDemo(page);
  await page.goto('/demo/matching');
  await page.getByRole('button', { name: 'Run matching' }).first().click();
  // RQ-2001 (D.P.) waits longest; the optimizer gives the only 17"-compatible chair to urgent RQ-2002 instead.
  await page.getByRole('button', { name: /RQ-2002 L\.W\./ }).first().click();
  await expect(page.getByLabel(/Reserve which item for RQ-2002/)).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'Requests helped' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Optimized plan versus manual override' })).toBeVisible();
  await expect(page.getByText(/lose their match|Nobody who is matched/).first()).toBeVisible();
});

test('compare page runs both methods on the same data', async ({ page }) => {
  await freshDemo(page);
  await page.goto('/demo/compare');
  const row = page.getByRole('row', { name: /^Requests filled/ });
  await expect(row).toContainText('26');
  await expect(row).toContainText('29');
  await page.getByRole('radio', { name: 'Six-person example' }).click();
  await expect(page.getByRole('row', { name: /^Requests filled/ })).toContainText('4');
  await expect(page.getByRole('row', { name: /^Requests filled/ })).toContainText('5');
});

test('evidence lab reproduces the published README experiment exactly', async ({ page }) => {
  await page.goto('/evidence');
  await expect(page.getByText('Simulated results — not verified real-world impact.')).toBeVisible();
  await page.getByRole('button', { name: 'Reproduce' }).click();
  await expect(page.getByText('20.60 / 21.05')).toBeVisible({ timeout: 20000 });
  await expect(page.getByText('77 / 123 / 0').last()).toBeVisible();
  const table = page.getByRole('table', { name: 'Published versus reproduced results' });
  await expect(table.getByText('Pass')).toHaveCount(4);
  await expect(table.getByText('Fail')).toHaveCount(0);
  await page.getByRole('button', { name: 'Run experiment' }).click();
  await expect(page.getByText(/Results: 200 scenarios/)).toBeVisible({ timeout: 20000 });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toMatch(/mobilityrelay-experiment/);
});

test('reset demo restores the original dataset', async ({ page }) => {
  await freshDemo(page);
  await page.goto('/demo/inventory');
  await page.getByRole('button', { name: 'Add equipment' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add donated equipment' });
  await dlg.getByLabel('Equipment type').selectOption('Walker');
  await dlg.getByLabel('Description').fill('Temporary walker');
  await dlg.getByRole('button', { name: 'Add equipment' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Reset demo data' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reset demo data' }).click();
  await expect(page.getByText('Demo data reset to the original synthetic dataset.').first()).toBeVisible();
  await page.getByLabel('Search equipment').fill('Temporary walker');
  await expect(page.getByText('No equipment matches these filters')).toBeVisible();
});

test('guided demo tracks real actions', async ({ page }) => {
  await freshDemo(page);
  await page.getByRole('button', { name: /Guided demo/ }).click();
  await page.getByRole('button', { name: 'Start guided demo' }).click();
  await page.getByRole('link', { name: /1\. Review pending equipment/ }).click();
  await page.getByRole('button', { name: 'Inspect EQ-1006' }).click();
  for (const r of await page.getByRole('dialog').getByRole('radio', { name: 'Passes' }).all()) await r.check();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve for matching' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Guided demo 2\/8/ }).click();
  await expect(page.getByText('2. Approve an eligible item (done)')).toBeAttached();
});

for (const path of ['/', '/help', '/demo/policy', '/demo', '/demo/showcase', '/demo/donor', '/demo/recipient', '/demo/map', '/demo/dashboard', '/demo/inventory', '/demo/requests', '/demo/matching', '/demo/compare', '/evidence', '/demo/handoffs', '/demo/audit', '/methodology', '/login', '/signup', '/find', '/organizations', '/donate', '/how-it-works', '/about', '/privacy', '/account', '/org/register', '/demo/pilot', '/reset-password', '/update-password', '/accessibility', '/contact', '/terms', '/map']) {
  test(`no serious accessibility violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  });
}

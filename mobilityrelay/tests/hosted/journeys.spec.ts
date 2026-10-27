/**
 * Real people's journeys in a real browser against a real Supabase stack:
 * sign up and confirm by email, sign in and out, reset a password, donate
 * with a photo, see it privately, have it inspected, find it publicly,
 * and do the same steps in Spanish.
 */
import { expect, test, type Page } from '@playwright/test';
import { createHmac, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const MAIL = process.env.STACK_MAIL_URL!;
const run = randomUUID().slice(0, 6);
const PW = `Hosted-${run}-pass1`;
const sb = () => createClient(process.env.STACK_URL!, process.env.STACK_ANON_KEY!, { auth: { persistSession: false } });

async function mailLink(to: string, after: number): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const all = (await (await fetch(`${MAIL}/?to=${encodeURIComponent(to)}`)).json()) as { raw: string; at: number }[];
    const m = all.filter((x) => x.at >= after).pop();
    if (m) {
      const raw = m.raw.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
      return raw.match(/https?:\/\/[^\s"'<>]+\/verify\?[^\s"'<>]+/)![0].replace(/&amp;/g, '&');
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('no email');
}

async function signUp(page: Page, email: string) {
  await page.goto('/signup');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PW);
  await page.getByRole('checkbox').check();
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toBeFocused();
  await page.goto(await mailLink(email, t0));
  await expect(page).toHaveURL(/\/account/, { timeout: 20_000 });
}

async function signIn(page: Page, email: string, password = PW) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/account/, { timeout: 20_000 });
}

test('sign up, confirm by email, sign out, sign back in', async ({ page }) => {
  const email = `donor-${run}@mobilityrelay.test`;
  await signUp(page, email);
  await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/account');
  await expect(page.getByRole('link', { name: /Sign in/ }).first()).toBeVisible();
  await signIn(page, email);
});

test('password reset by email', async ({ page }) => {
  const email = `reset-${run}@mobilityrelay.test`;
  await signUp(page, email);
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());
  await page.goto('/reset-password');
  await page.getByLabel('Email address').fill(email);
  const t0 = Date.now();
  await page.getByRole('button', { name: /Send/ }).click();
  await expect(page.getByRole('status').or(page.getByText(/check your email/i)).first()).toBeVisible();
  await page.goto(await mailLink(email, t0));
  await expect(page).toHaveURL(/update-password/, { timeout: 20_000 });
  await page.getByLabel('New password', { exact: true }).fill(PW + 'X9');
  await page.getByRole('button', { name: 'Save new password' }).click();
  await expect(page.getByText('Your password has been changed.')).toBeVisible({ timeout: 15_000 });
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());
  await signIn(page, email, PW + 'X9');
});

test('donate with a photo; the photo stays private until inspection, then the item is publicly findable', async ({ page }) => {
  // An organization set up through the API (its own MFA-protected admin flow is covered by tests/stack)
  const org = process.env.HOSTED_ORG_ID!;
  test.skip(!org, 'HOSTED_ORG_ID not provided by the runner');
  const email = `photo-${run}@mobilityrelay.test`;
  await signUp(page, email);
  await page.goto('/account/donations/new');
  await page.getByRole('radio', { name: new RegExp(process.env.HOSTED_ORG_NAME!) }).check();
  await page.getByRole('button', { name: /Continue to/ }).click();
  await page.getByLabel('Type of equipment').selectOption('Walker');
  await page.getByLabel('Description').fill('Hosted test walker with front wheels');
  await page.getByRole('button', { name: /Continue to/ }).click();
  await page.getByLabel('Weight limit (pounds)').fill('300');
  await page.getByRole('button', { name: /Continue to/ }).click();
  await page.getByRole('button', { name: /Continue to/ }).click();
  // a real PNG made in the browser, through the same metadata-stripping path
  const png = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 40;
    c.height = 30;
    c.getContext('2d')!.fillRect(0, 0, 40, 30);
    return Array.from(new Uint8Array(await (await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'))).arrayBuffer()));
  });
  await page.locator('input[type=file]').setInputFiles({ name: 'walker.png', mimeType: 'image/png', buffer: Buffer.from(png) });
  await expect(page.getByAltText('Selected photo 1')).toBeVisible();
  await page.getByRole('button', { name: /Continue to/ }).click();
  await page.getByRole('button', { name: 'Send for inspection' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toBeFocused({ timeout: 20_000 });
  await expect(page.getByText(/photos? could not/i)).toHaveCount(0);

  // The donor sees their own photo through a signed URL
  await page.goto('/account/donations');
  await expect(page.getByText('Hosted test walker with front wheels').first()).toBeVisible();
  const img = page.locator('img[src*="/storage/v1/object/sign/"]').first();
  await expect(img).toBeVisible({ timeout: 15_000 });
  expect(await img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);

  // A visitor cannot read it while pending
  const { data: photos } = await sb().from('equipment_photos').select('path');
  expect(photos ?? []).toEqual([]); // RLS: visitors see no photo rows

  // The organization inspects and approves it (staff API, as the coordinator screens do)
  const staff = sb();
  await staff.auth.signInWithPassword({ email: process.env.HOSTED_ORG_ADMIN_EMAIL!, password: process.env.HOSTED_ORG_ADMIN_PASSWORD! });
  const { data: items } = await staff.from('equipment').select('id').eq('org_id', org).eq('description', 'Hosted test walker with front wheels');
  const r = await staff.rpc('mr_record_inspection', { p_org: org, p_id: items![0]!.id, p_outcome: 'approved', p_notes: 'ok', p_checklist: { frame: 'pass', wheels: 'pass', brakes: 'pass', folding: 'na', parts: 'pass', cleaned: 'pass', capacityLabel: 'pass' } });
  expect(r.error).toBeNull();

  // A signed-out visitor now finds it, with its photo, at an approximate location only
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());
  await page.goto('/find');
  const card = page.getByRole('article').filter({ hasText: 'Hosted test walker' }).first();
  await expect(card).toBeVisible({ timeout: 20_000 });
  const pub = card.locator('img').first();
  await expect(pub).toBeVisible({ timeout: 15_000 });
  expect(await pub.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByText('123 Private Lane')).toHaveCount(0);
});

test('Spanish: sign-up and account pages carry the language, with Spanish metadata for screen readers', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('mr-lang', 'es'));
  await page.goto('/signup');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  const email = `es-${run}@mobilityrelay.test`;
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(PW);
  await page.getByRole('checkbox').check();
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.goto(await mailLink(email, t0));
  await expect(page).toHaveURL(/\/account/, { timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'Su cuenta' })).toBeVisible();
  for (const path of ['/account', '/account/settings', '/account/donations', '/account/requests', '/account/notifications', '/account/donations/new', '/account/requests/new']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const text = await page.locator('main').innerText();
    const english = ['Your account', 'Profile & settings', 'Delete account', 'Save', 'Two-step verification', 'Sign out', 'Notifications', 'My donations', 'My requests', 'Continue to'].filter((w) => text.includes(w));
    expect({ path, english }).toEqual({ path, english: [] });
  }
});

test('two-step verification can be turned on from settings using the written key', async ({ page }) => {
  const email = `mfa-${run}@mobilityrelay.test`;
  await signUp(page, email);
  await page.goto('/account/settings');
  await page.getByRole('button', { name: 'Set up an authenticator app' }).click();
  await expect(page.getByAltText(/QR code/)).toBeVisible();
  const key = (await page.locator('p.font-mono').innerText()).replace(/\s/g, '');
  await page.getByLabel('The 6-digit code from the app').fill(totp(key));
  await page.getByRole('button', { name: 'Verify and turn on' }).click();
  await expect(page.getByText('Two-step verification is on.').first()).toBeVisible();
  // next sign-in asks for the code
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PW);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Enter your verification code' })).toBeVisible();
  await page.getByLabel('The 6-digit code from the app').fill(totp(key));
  await page.getByRole('button', { name: 'Verify and sign in' }).click();
  await expect(page).toHaveURL(/\/account/, { timeout: 20_000 });
});

function totp(base32: string, at = Date.now()) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of base32.toUpperCase()) bits += A.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const ctr = Buffer.alloc(8);
  ctr.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac('sha1', key).update(ctr).digest();
  const o = h[h.length - 1]! & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}

test('public map with live data: approximate pins, list alternative, tile failure explained', async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
  await page.goto('/map');
  await expect(page.getByRole('heading', { level: 1, name: 'Equipment map' })).toBeVisible();
  const region = page.getByRole('region', { name: /map; the same information is listed on this page/ }).first();
  await expect(region.locator('canvas')).toBeAttached({ timeout: 15_000 });
  await expect(page.getByText(/street map could not load/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('123 Private Lane')).toHaveCount(0);
});

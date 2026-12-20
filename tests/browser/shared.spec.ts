import { test, expect, type Page } from '@playwright/test';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

// Chromium sessions share a local PostgreSQL database. Only Auth and the PostgREST
// transport are simulated. Named arguments reach the migrated functions as authenticated.
test('shared scouting between accounts, lease handover, independent import and revocation', async ({
  page,
  browser,
}) => {
  test.setTimeout(240000);
  const db = new PGlite();
  const bob = await browser.newPage();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean default true,email_confirmed_at timestamptz,email text,encrypted_password text,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;",
    );
    for (const file of readdirSync('supabase/migrations').sort())
      await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'));
    const pools = { Top: ['58', '86', '122'], Jungle: ['64'], Mid: ['103'], ADC: [], Support: [] };
    const connect = async (p: Page, name: string) => {
      const uid = randomUUID();
      await db.query('insert into auth.users(id,is_anonymous,email_confirmed_at) values($1,false,now())', [
        uid,
      ]);
      await db.query('insert into user_profiles(user_id,display_name,role_pools) values($1,$2,$3)', [
        uid,
        name,
        pools,
      ]);
      const user = {
        id: uid,
        email: name + '@example.test',
        is_anonymous: false,
        email_confirmed_at: new Date().toISOString(),
        app_metadata: { provider: 'email' },
        user_metadata: {},
      };
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const encode = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
      const session = {
        user,
        access_token:
          encode({ alg: 'HS256', typ: 'JWT' }) +
          '.' +
          encode({ sub: uid, role: 'authenticated', exp }) +
          '.dGVzdA',
        refresh_token: 'fake',
        expires_at: exp,
        expires_in: 3600,
        token_type: 'bearer',
      };
      await p.addInitScript((s) => localStorage.setItem('sb-127-auth-token', JSON.stringify(s)), session);
      await p.routeWebSocket(/realtime/, () => {});
      await p.route('http://127.0.0.1:54321/**', async (route) => {
        const req = route.request(),
          op = new URL(req.url()).pathname.split('/').pop()!;
        const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
        if (req.method() === 'OPTIONS') return route.fulfill({ headers, status: 200 });
        let json: unknown = [];
        try {
          if (op === 'user') json = user;
          if (op === 'user_profiles')
            json = (await db.query('select * from user_profiles where user_id=$1', [uid])).rows;
          if (op === 'rooms')
            json = (await db.query('select * from rooms where host_id=$1', [uid])).rows[0] ?? null;
          if (op === 'refresh_room_statistics')
            json = (await db.query('select * from rooms where host_id=$1', [uid])).rows[0];
          if (op === 'my_account_login') json = { login_name: name, has_password: true };
          if (
            (/^scout_[a-z_]+$/.test(op) || ['create_room', 'save_my_player_profile'].includes(op)) &&
            req.method() === 'POST'
          ) {
            const data = req.postDataJSON() ?? {};
            const keys = Object.keys(data);
            if (!keys.every((k) => /^[a-z_]+$/.test(k))) throw Error('Invalid parameter');
            json = await db.transaction(async (tx) => {
              await tx.exec(`set local role authenticated;set local request.jwt.claim.sub='${uid}'`);
              const params = keys.map((k, i) => k + '=> $' + (i + 1)).join(',');
              return (
                await tx.query<{ result: unknown }>(
                  `select public.${op}(${params}) result`,
                  keys.map((k) => (Array.isArray(data[k]) ? JSON.stringify(data[k]) : data[k])),
                )
              ).rows[0].result;
            });
          }
          await route.fulfill({
            headers,
            contentType: 'application/json',
            body: JSON.stringify(json ?? null),
          });
        } catch (e) {
          await route.fulfill({ headers, status: 400, json: { message: String(e) } });
        }
      });
    };
    const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
    const click = (name: string) => btn(page, name).click();
    const shot = async (file: string, p = page) => {
      if (!process.env.SHARED_GALLERY) return;
      await p.evaluate(async () => {
        await Promise.all(
          Array.from(document.images)
            .filter((img) => img.getBoundingClientRect().top < innerHeight)
            .map((img) => img.decode().catch(() => {})),
        );
      });
      await p.screenshot({ path: process.env.SHARED_GALLERY + '/' + file + '.png' });
    };
    await connect(page, 'Alice');
    await connect(bob, 'Bob');
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/library');
    await page.locator('.space-name').waitFor();
    await shot('private');
    await page.locator('.space-name').click();
    await click('Create library');
    await page.getByLabel('Library name').fill('PolyLAN 2027');
    await shot('create');
    await page.locator('.share-modal').getByText('Create library', { exact: true }).last().click();
    await click('Invite members');
    await click('Generate link');
    const url = await page.getByLabel('Invitation link').inputValue();
    await shot('invite');
    await click('Close panel');
    await bob.goto(url);
    await btn(bob, 'Join library').waitFor();
    await shot('join', bob);
    await expect(btn(page, '1 member')).toBeVisible();
    await btn(bob, 'Join library').click();
    await expect(btn(bob, '2 members')).toBeVisible();
    await expect(btn(bob, 'Invite members')).toHaveCount(0);
    await click('Create your first player');
    await page.getByLabel('Player name').fill('Raider');
    await page.getByLabel('Rank', { exact: true }).selectOption('Diamond III');
    await click('Darius');
    await click('Renekton');
    await click('Save player');
    await btn(bob, 'Edit player Raider').click();
    await click('Edit player Raider');
    await click('Edit');
    await expect(page.getByLabel('Player name')).toBeEnabled();
    await page.getByLabel('Player name').fill('Shadow');
    await expect(bob.getByText('Alice is editing this player.')).toBeVisible();
    await expect(bob.getByLabel('Player name')).toHaveValue('Raider');
    await expect(btn(bob, 'Edit')).toBeDisabled();
    await shot('locked', bob);
    await btn(bob, 'Cancel').click();
    await shot('list', bob);
    await click('Save player');
    await btn(bob, 'Edit player Shadow').click();
    await btn(bob, 'Edit').click();
    await expect(bob.getByLabel('Player name')).toBeEnabled();
    await shot('updated', bob);
    await btn(bob, 'Cancel').click();
    await click('Edit player Shadow');
    await click('Copy to library…');
    await shot('copy');
    await click('Copy player');
    await expect(page.getByText('Player copied')).toBeVisible();
    await click('Cancel');
    // Contextual creation keeps the team ticket. The first cancellation keeps the draft.
    await page.getByRole('tab', { name: /^Teams/ }).click();
    await click('Create your first team');
    await page.getByLabel('Team name').fill('Jura Gaming');
    await click('Save team');
    await click('Edit team Jura Gaming');
    await click('Edit');
    await page.getByRole('option', { name: 'Shadow' }).click();
    await page.locator('.space-name').click();
    page.once('dialog', (d) => d.dismiss());
    await click('My library — Private');
    await click('Close panel');
    await page.getByRole('tab', { name: /^Jungle/ }).click();
    await click('Create player');
    await page.getByLabel('Player name').fill('Wolf');
    await click('Lee Sin');
    await click('Save player');
    await click('Save team');
    await expect(page.locator('.lib-card')).toContainText('2/5 players');
    await page.getByRole('tab', { name: /^Players/ }).click();
    await page.locator('.space-name').click();
    await shot('switch');
    await click('Close panel');
    await click('2 members');
    await shot('members');
    await click('Delete library');
    await shot('delete');
    await click('Cancel');
    if (process.env.SHARED_GALLERY)
      for (const [width, height] of [
        [1280, 650],
        [1366, 768],
        [1440, 900],
        [1920, 1080],
        [960, 768],
        [800, 720],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height });
        await shot('shared' + width);
        expect(
          await page.locator('.lib-head').evaluate((el) => el.scrollWidth - el.clientWidth),
        ).toBeLessThanOrEqual(1);
      }
    await page.setViewportSize({ width: 1366, height: 768 });
    await btn(bob, '2 members').click();
    await shot('command', bob);
    await btn(bob, 'Share my player profile').click();
    await shot('consent', bob);
    await btn(bob, 'Share profile').click();
    await expect(btn(bob, 'Stop sharing my profile')).toBeVisible();
    await btn(bob, 'Close panel').click();
    await btn(bob, 'View linked profile Bob').click();
    await shot('own', bob);
    await btn(bob, 'Edit my profile').click();
    await btn(bob, 'Shared with 1 library').click();
    await shot('permissions', bob);
    await bob.getByRole('dialog', { name: 'Profile sharing' }).getByLabel('Close panel').click();
    await btn(bob, 'Edit Mid pool').click();
    await btn(bob, 'Darius').click();
    await btn(bob, 'Save profile').click();
    await expect(bob.getByRole('dialog', { name: 'My profile' })).toHaveCount(0);
    await expect(bob.locator('.linked-row').filter({ hasText: 'Mid' })).toContainText('Darius');
    await btn(bob, 'Close panel').click();
    await btn(page, 'View linked profile Bob').waitFor();
    await shot('mixed');
    await page.getByLabel('Player source').selectOption('linked');
    await expect(btn(page, 'Edit player Shadow')).toHaveCount(0);
    await page.getByLabel('Player source').selectOption('all');
    await click('View linked profile Bob');
    await expect(btn(page, 'Edit my profile')).toHaveCount(0);
    await shot('detail');
    for (const width of [960, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await shot('detail' + width);
      expect(
        await page.locator('dialog[open]').evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
    }
    await click('Close panel');
    await shot('mobile');
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.getByRole('tab', { name: /^Teams/ }).click();
    await click('Edit team Jura Gaming');
    await click('Edit');
    await page.getByRole('tab', { name: /^Mid/ }).click();
    await page.getByRole('option', { name: 'Bob (linked)' }).waitFor();
    await shot('selector');
    await page.getByRole('option', { name: 'Bob (linked)' }).click();
    await shot('team');
    await click('Save team');
    await expect(page.locator('.lib-card')).toContainText('3/5 players');
    const second = await browser.newPage();
    await connect(second, 'Charlie');
    await second.goto(url);
    await btn(second, 'Join library').click();
    await btn(second, '3 members').waitFor();
    await second.goto('/');
    await btn(second, 'Create room').click();
    await btn(second, 'Import ally team').click({ timeout: 12000 });
    await second.locator('.import-result').first().click({ timeout: 10000 });
    await expect(second.locator('.imported-team-name')).toContainText('Jura Gaming');
    await shot('room', second);
    await bob.goto('/analysis');
    await btn(bob, 'Import enemy team').click();
    await bob.locator('.import-result').first().waitFor();
    await shot('import-team', bob);
    await bob.locator('.import-result').first().click();
    await expect(bob.getByLabel('Mid enemy configuration')).toContainText('Bob');
    await bob.getByLabel('Mid enemy configuration').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await shot('analysis', bob);
    await click('Edit team Jura Gaming');
    await click('Edit');
    await page.getByLabel('Team name').fill('Not saved');
    await bob.goto('/library');
    await btn(bob, '3 members').click();
    await btn(bob, 'Stop sharing my profile').click();
    await expect(
      bob.getByRole('dialog', { name: 'Stop sharing?' }).getByText('Jura Gaming', { exact: true }),
    ).toBeVisible();
    await shot('revoke', bob);
    await btn(bob, 'Stop sharing').click();
    await expect(page.getByText(/linked player is no longer available/)).toBeVisible();
    await shot('stale');
    page.once('dialog', (d) => d.accept());
    await click('Cancel');
    await expect(page.locator('.lib-card')).toContainText('2/5 players');
    await shot('vacant');
    await expect(second.locator('.imported-team-name')).toContainText('Jura Gaming');

    await bob.goto('/analysis');
    await btn(bob, 'Import enemy Top player').click();
    await expect(bob.getByLabel('Source library')).toContainText('PolyLAN');
    await bob.locator('.import-result').first().waitFor();
    await shot('import', bob);
    await bob.locator('.import-result').first().click();
    await expect(bob.getByLabel('Top enemy configuration')).toContainText('Shadow');
    await second.goto('/library');
    await btn(second, 'Edit player Shadow').click();
    await btn(second, 'Edit').click();
    await second.getByLabel('Player name').fill('Unsaved');
    await click('3 members');
    page.once('dialog', (d) => d.accept());
    await page.locator('.member-row').filter({ hasText: 'Charlie' }).getByText('Remove').click();
    await expect(second.locator('.space-name')).toContainText('My library');
    await expect(second.getByLabel('Player name')).toHaveCount(0);
    await second.close();
    page.once('dialog', (d) => d.accept());
    await click('Remove');
    await expect(page.locator('.member-row')).toHaveCount(1);
    await expect(bob.getByLabel('Top enemy configuration')).toContainText('Shadow');
    await bob.goto('/library');
    await expect(bob.locator('.space-name')).toContainText('My library');
    await expect(bob.getByText('Shadow')).toHaveCount(0);
  } finally {
    await bob.close();
    await db.close();
  }
});

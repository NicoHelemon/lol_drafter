import { test, expect, type Page } from '@playwright/test';
import { compactFixture } from '../fixtures/compact-artifact';
import { ROLES, type ScoutPlayer, type ScoutTeam } from '../../src/domain/types';
import { AnalysisCorpus } from '../../src/analysis/model';
import { champions } from '../../src/data/provider';
import { analysisFixture, analysisSnapshot } from '../fixtures/analysis-state';
async function backend(page: Page, registered = false) {
  // Trigger the UI change on the actual first sampling message, avoiding a race
  // against a transient progress label on fast machines.
  await page.addInitScript(() => {
    const Base = Worker;
    window.Worker = class extends Base {
      constructor(...args: ConstructorParameters<typeof Base>) {
        super(...args);
        this.addEventListener('message', (event) => {
          const w = window as unknown as { samplingInterrupt?: string; interruptedAt?: number };
          if (w.samplingInterrupt && event.data.type === 'progress' && event.data.phase === 'simulating') {
            const label = w.samplingInterrupt;
            w.samplingInterrupt = undefined;
            w.interruptedAt = event.data.done;
            document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click();
          }
        });
      }
    };
  });
  const server = {
    large: false,
    rare: false,
    sid: analysisSnapshot,
    shards: 0,
    pointerReads: 0,
    delay: 0,
    fail: false,
    drop: false,
    gone: false,
    compact: 'none',
    artifactRequests: 0,
    compactDelay: 0,
    players: [] as ScoutPlayer[],
    teams: [] as ScoutTeam[],
  };
  const now = Math.floor(Date.now() / 1000),
    user = {
      id: '11111111-1111-4111-8111-111111111111',
      aud: 'authenticated',
      role: 'authenticated',
      is_anonymous: !registered,
      app_metadata: { provider: 'anonymous', providers: ['anonymous'] },
      user_metadata: {},
      created_at: new Date().toISOString(),
    };
  const b = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
  const session = {
    access_token: `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ sub: user.id, role: 'authenticated', is_anonymous: !registered, exp: now + 3600, iat: now })}.dGVzdA`,
    refresh_token: 'test-refresh',
    expires_in: 3600,
    expires_at: now + 3600,
    token_type: 'bearer',
    user,
  };
  await page.context().route('http://127.0.0.1:54321/**', async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (req.method() === 'OPTIONS')
      return route.fulfill({
        status: 200,
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      });
    const path = url.pathname;
    let value: unknown;
    if (path === '/auth/v1/signup' || path === '/auth/v1/token') value = session;
    else if (path === '/auth/v1/user') value = user;
    else if (path.endsWith('/rooms')) {
      expect(url.searchParams.get('select')).toBe('id,name,slug,phase:state->>phase');
      value = [{ id: 'room', name: 'Practice room', slug: 'existing-room-kept', phase: 'live' }];
    }
    else if (path.endsWith('/rpc/scout_spaces')) value = [];
    else if (path.endsWith('/scout_players')) value = server.players;
    else if (path.endsWith('/scout_teams')) value = server.teams;
    else if (path.endsWith('/statistics_current')) {
      server.pointerReads++;
      value = { snapshot_id: server.sid };
    } else if (path.endsWith('/statistics_snapshots')) {
      const sid = url.searchParams.get('id')!.slice(3);
      value =
        url.searchParams.get('select') === 'id'
          ? server.gone
            ? []
            : [{ id: sid }]
          : { metadata: analysisFixture(sid).metadata };
    } else if (path.endsWith('/statistics_calibrations')) value = { model: analysisFixture().model };
    else if (path.endsWith('/statistics_role_catalogues')) {
      const catalogue = analysisFixture().catalogue;
      if (server.large)
        catalogue.entries = ROLES.flatMap((role, r) =>
          champions
            .slice(r * 16, r * 16 + 14)
            .map((c, i) => ({
              role,
              championId: c.id,
              games: server.rare && i ? 5000000 : 10000,
              lanePercent: 50,
              pickPercent: 5,
            })),
        );
      value = { catalogue };
    } else if (path.endsWith('/statistics_shards')) {
      server.shards++;
      if (server.fail)
        return route.fulfill({
          status: 503,
          headers: { 'access-control-allow-origin': '*' },
          body: 'unavailable',
        });
      if (server.delay) await new Promise((r) => setTimeout(r, server.delay));
      const keys = url.searchParams.get('candidate_key')!.slice(4, -1).split(',');
      value = server.drop ? [] : keys.map((key) => ({ candidate_key: key, pairs: analysisFixture().raw(key) }));
    } else if (path.startsWith('/storage/v1/')) {
      server.artifactRequests++;
      if (server.compactDelay) await new Promise((r) => setTimeout(r, server.compactDelay));
      const headers = { 'access-control-allow-origin': '*' };
      if (server.compact === 'none') return route.fulfill({ status: 404, headers, body: 'not found' });
      const sid = path.split('/')[6],
        a = compactFixture(sid);
      if (path.endsWith('/manifest.json'))
        return route.fulfill({
          status: 200,
          headers,
          contentType: 'application/json',
          body: JSON.stringify(
            server.compact === 'wrong' ? { ...a.descriptor, snapshotId: 'f'.repeat(64) } : a.descriptor,
          ),
        });
      if (server.compact === 'missing') return route.fulfill({ status: 503, headers, body: 'unavailable' });
      const bytes = Buffer.from(a.compressed);
      if (server.compact === 'corrupt') bytes[bytes.length - 5] ^= 1;
      try {
        return await route.fulfill({
          status: 200,
          headers,
          contentType: 'application/octet-stream',
          body: bytes,
        });
      } catch {
        return;
      }
    } else throw Error('Unexpected request from standalone analysis: ' + path);
    try {
      await route.fulfill({
        status: 200,
        headers: { 'access-control-allow-origin': '*' },
        contentType: 'application/json',
        body: JSON.stringify(value),
      });
    } catch {
      /* An invalidated load may already have aborted its request. */
    }
  });
  return server;
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function settled(page: Page) {
  await expect(page.locator('.analysis-results:not(.stale):visible .analysis-metrics')).toBeVisible({
    timeout: 30000,
  });
}
async function example(page: Page) {
  // Exercise the real manual editor without a production fixture button.
  for (const [role, name] of [
    ['Top', 'Renekton'],
    ['Jungle', 'Lee Sin'],
    ['Mid', 'Ahri'],
    ['Bottom', 'Jhin'],
    ['Support', 'Leona'],
  ]) {
    const pick = page.getByRole('button', { name: `Pick ${name} ${role} ally`, exact: true });
    if (!(await pick.count())) {
      await page.getByRole('button', { name: `Add ally ${role} candidate`, exact: true }).dispatchEvent('click');
      await page.getByRole('textbox', { name: 'Search champions' }).fill(name);
      const champion = page.getByRole('button', { name, exact: true });
      await champion.dispatchEvent('click');
      await page.getByRole('button', { name: 'Apply' }).dispatchEvent('click');
    }
    if ((await pick.getAttribute('aria-pressed')) !== 'true') await pick.dispatchEvent('click');
  }
}
async function analyze(page: Page) {
  await page.getByRole('button', { name: /^Analy(ze|sis)$/ }).click();
  await expect(page.getByRole('region', { name: 'Composition analysis results', exact: true })).toBeVisible({
    timeout: 30000,
  });
}
async function diagnostics(page: Page) {
  const trigger = button(page, 'Calculation details');
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Calculation details' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('details[open]')).toHaveCount(0);
  const text = await dialog.textContent();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  return text;
}

async function addCandidate(page: Page, side: 'ally' | 'enemy', role: string, name: string, select = false) {
  await page.getByRole('button', { name: `Add ${side} ${role} candidate`, exact: true }).click();
  await expect(page.getByRole('button', { name: `Filter ${role}`, exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: `Filter ${role}`, exact: true }).click();
  await page.getByRole('textbox', { name: 'Search champions' }).fill(name);
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  if (select) await page.getByRole('button', { name: `Pick ${name} ${role} ${side}`, exact: true }).click();
}

test('standalone analysis samples the weighted legal distribution, draws a histogram and reuses memory/disk data', async ({
  page,
}) => {
  test.setTimeout(120000);
  const server = await backend(page);
  await page.addInitScript(() => localStorage.setItem('draftroom-current', 'existing-room-kept'));
  await page.goto('/analysis');
  await expect(page.getByRole('link', {name:'Return to room'})).toHaveAttribute('href','/rooms/existing-room-kept/draft');
  await example(page);
  await analyze(page);
  const results = page.getByRole('region', { name: 'Composition analysis results', exact: true });
  const details = await diagnostics(page);
  expect(details).toContain('3 legal enemy compositions');
  await expect(button(page, 'Favorable drafts')).toHaveAttribute('aria-description', /not a win probability/);
  const histogram = results.getByRole('img', { name: /Distribution of draft advantage/ });
  await expect(histogram).toBeVisible();
  await expect(histogram).toHaveAccessibleDescription(/Each bin spans 0\.025 points/);
  await expect(results.locator('.legend')).toContainText('Expected advantage');
  await expect(button(page, 'Favorable drafts')).toHaveAttribute('aria-description', /strictly positive/);
  await expect(button(page, 'Expected advantage')).toHaveAttribute('aria-description', /Weighted average of Draft advantage/);
  expect(await results.locator('[data-bin]').count()).toBeGreaterThan(1);
  const mean = Number(await results.locator('.analysis-metrics>div').first().locator('strong').innerText());
  expect(mean).toBeCloseTo(-0.2, 1);
  expect(details).toContain('97.8%');
  const cold = server.shards;
  expect(cold).toBeGreaterThan(0);
  expect(details).toContain('1.000');
  await page.screenshot({ path: 'test-results/analysis-desktop.png', fullPage: true });
  await page.getByRole('button', { name: 'Simulation settings' }).click();
  await page.getByLabel('Simulation seed', { exact: true }).fill('143');
  await button(page, 'Apply').click();
  await settled(page);
  expect(server.shards).toBe(cold);
  expect(await diagnostics(page)).toContain('0 downloaded');
  await page.reload();
  await example(page);
  await analyze(page);
  expect(server.shards).toBe(cold);
  expect(await diagnostics(page)).toContain('from browser cache');
  expect(await page.evaluate(() => localStorage.getItem('draftroom-current'))).toBe('existing-room-kept');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/analysis-mobile.png', fullPage: true });
});
test('allies, bans and snapshot changes invalidate results, and low-volume ally roles load on demand', async ({
  page,
}) => {
  test.setTimeout(120000);
  const server = await backend(page);
  await page.goto('/analysis');
  await example(page);
  await analyze(page);
  const before = server.shards;
  await addCandidate(page, 'ally', 'Top', 'Karma', true);
  await settled(page);
  expect(server.shards).toBe(before + 1);
  await page.getByRole('button', { name: 'Add analysis ban', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search champions' }).fill('Darius');
  await page.getByRole('button', { name: 'Darius', exact: true }).click();
  await button(page, 'Apply').click();
  await settled(page);
  await expect(page.locator('.analysis-metrics>div').first().locator('strong')).toHaveText('+0.000');
  server.sid = 'b'.repeat(64);
  await page.getByRole('button', { name: 'Refresh data', exact: true }).click();
  await analyze(page);
  expect(await diagnostics(page)).toContain(server.sid);
});
test('a pinned snapshot does not silently switch to the latest dataset', async ({ page }) => {
  const server = await backend(page);
  server.sid = 'b'.repeat(64);
  await page.goto('/analysis?snapshot=' + analysisSnapshot);
  await example(page);
  await analyze(page);
  expect(await diagnostics(page)).toContain(analysisSnapshot);
  expect(server.pointerReads).toBe(0);
});

test('a failed download is an error, and refreshing during loading cannot publish the old snapshot result', async ({
  page,
}) => {
  test.setTimeout(120000);
  const server = await backend(page);
  server.fail = true;
  await page.goto('/analysis');
  await example(page);
  await page.getByRole('button', { name: /^Analy(ze|sis)$/ }).click();
  await expect(page.getByRole('alert')).toContainText('download failed (503)');
  await expect(page.getByRole('region', { name: 'Composition analysis results' })).toHaveCount(0);
  server.fail = false;
  server.delay = 500;
  const previous = server.shards;
  await page.getByRole('button', { name: /^Analy(ze|sis)$/ }).click();
  await expect.poll(() => server.shards).toBeGreaterThan(previous);
  server.sid = 'c'.repeat(64);
  await page.getByRole('button', { name: 'Refresh data', exact: true }).click();
  await page.waitForTimeout(800);
  await expect(page.getByRole('region', { name: 'Composition analysis results' })).toHaveCount(0);
  server.delay = 0;
  await analyze(page);
  expect(await diagnostics(page)).toContain(server.sid);
  server.sid = 'd'.repeat(64);
  await page.getByRole('button', { name: 'Refresh data', exact: true }).click();
  server.delay = 1000;
  const beforeBan = server.shards;
  await page.getByRole('button', { name: /^Analy(ze|sis)$/ }).click();
  await expect.poll(() => server.shards).toBeGreaterThan(beforeBan);
  await page.getByRole('button', { name: 'Add analysis ban', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search champions' }).fill('Darius');
  await page.getByRole('button', { name: 'Darius', exact: true }).click();
  await button(page, 'Apply').click();
  await settled(page);
  await expect(page.locator('.analysis-metrics')).toContainText('1 matchup');
});

test('a purged snapshot is not cached or scored as an empty corpus', async ({ page }) => {
  const server = await backend(page);
  await page.goto('/analysis');
  await example(page);
  server.drop = true;
  server.gone = true;
  await page.getByRole('button', { name: /^Analy(ze|sis)$/ }).click();
  await expect(page.getByRole('alert')).toContainText('snapshot is no longer available');
  await expect(page.getByRole('region', { name: 'Composition analysis results' })).toHaveCount(0);
  server.drop = false;
  server.gone = false;
  await analyze(page);
  await expect(page.locator('.analysis-metrics>div').first().locator('strong')).toHaveText('-0.200');
});

test('compact path loads all roles once, supports exotic picks, and reuses memory and persistent cache', async ({
  page,
}) => {
  test.setTimeout(120000);
  const server = await backend(page);
  server.compact = 'good';
  await page.goto('/analysis');
  await example(page);
  await analyze(page);
  expect(server.shards).toBe(0);
  expect(server.artifactRequests).toBe(2);
  expect(await diagnostics(page)).toContain('compact-network');
  await expect(page.locator('.analysis-metrics>div').first().locator('strong')).toHaveText('-0.200');
  await addCandidate(page, 'ally', 'Jungle', 'Renata Glasc', true);
  await settled(page);
  expect(await diagnostics(page)).toContain('compact-memory');
  expect(server.artifactRequests).toBe(2);
  expect(server.shards).toBe(0);
  await page.reload();
  await example(page);
  await analyze(page);
  expect(await diagnostics(page)).toContain('compact-cache');
  expect(server.artifactRequests).toBe(2);
  expect(server.shards).toBe(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/compact-mobile.png', fullPage: true });
  // Corruption of a persistent artifact triggers a fresh validated download.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('draftroom-analysis-v1', 1);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result,
            tx = db.transaction('rows', 'readwrite'),
            store = tx.objectStore('rows'),
            get = store.getAll();
          get.onsuccess = () => {
            for (const row of get.result) {
              if (row.compressed) {
                new Uint8Array(row.compressed)[20] ^= 1;
                store.put(row);
              }
            }
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
        };
      }),
  );
  await page.reload();
  await example(page);
  await analyze(page);
  expect(server.artifactRequests).toBe(4);
  expect(server.shards).toBe(0);
});
for (const mode of ['corrupt', 'wrong', 'missing'])
  test('compact ' + mode + ' falls back to raw rows without changing the result', async ({ page }) => {
    const server = await backend(page);
    server.compact = mode;
    await page.goto('/analysis');
    await example(page);
    await analyze(page);
    expect(server.shards).toBeGreaterThan(0);
    await expect(page.locator('.analysis-metrics>div').first().locator('strong')).toHaveText('-0.200');
    const details = await diagnostics(page);
    expect(details).toContain('Source raw');
    expect(details).toContain('Fallback due to');
  });
test('canceling a compact download cannot restore an obsolete result', async ({ page }) => {
  const server = await backend(page);
  server.compact = 'good';
  server.compactDelay = 700;
  await page.goto('/analysis');
  await example(page);
  await page.getByRole('button', { name: /^Analy(ze|sis)$/ }).click();
  await expect.poll(() => server.artifactRequests).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Pick Ahri Mid ally', exact: true }).click();
  await button(page, 'Cancel').click();
  await page.waitForTimeout(1000);
  await expect(page.locator('.analysis-metrics')).toHaveCount(0);
  expect(server.shards).toBe(0);
});
test('existing v1 row caches are preserved and used without an unnecessary compact download', async ({
  page,
}) => {
  const server = await backend(page);
  await page.goto('/analysis');
  await example(page);
  const f = analysisFixture(),
    c = new AnalysisCorpus(
      champions.map((c) => c.id),
      f,
    );
  const rows = c
    .keys({ picks: [], bans: [], seed: 0 })
    .concat(f.allies)
    .filter((k, i, a) => a.indexOf(k) === i)
    .map((key) => {
      const p = c.pack(key, f.raw(key));
      return { ...p, with: [...p.with], vs: [...p.vs], withKnown: [...p.withKnown], vsKnown: [...p.vsKnown] };
    });
  await page.evaluate(
    ({ rows, snapshot }) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('draftroom-analysis-v1', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          db.createObjectStore('rows', { keyPath: 'id' }).createIndex('snapshot', 'snapshot');
          db.createObjectStore('snapshots', { keyPath: 'id' });
        };
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result,
            tx = db.transaction(['rows', 'snapshots'], 'readwrite');
          for (const row of rows)
            tx.objectStore('rows').put({
              ...row,
              id: snapshot + '/' + row.key,
              snapshot,
              with: Float64Array.from(row.with),
              vs: Float64Array.from(row.vs),
              withKnown: Uint8Array.from(row.withKnown),
              vsKnown: Uint8Array.from(row.vsKnown),
            });
          tx.objectStore('snapshots').put({ id: snapshot, touched: Date.now() });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
        };
      }),
    { rows, snapshot: analysisSnapshot },
  );
  await analyze(page);
  expect(server.artifactRequests).toBe(0);
  expect(server.shards).toBe(0);
  expect(await diagnostics(page)).toContain('from browser cache');
});

test('imports complete teams locally, edits uniform enemy pools and reports exact results without saving profiles', async ({
  page,
}) => {
  const server = await backend(page, true);
  server.compact = 'good';
  const pools = [['122', '164'], ['122', '56'], ['84'], ['51'], ['267']];
  server.players = ROLES.map((r, i) => ({
    id: 'scout-' + i,
    name: 'Scout ' + r,
    main_role: r,
    rank: null,
    version: 1,
    role_pools: { Top: [], Jungle: [], Mid: [], ADC: [], Support: [], [r]: pools[i] },
  }));
  server.players[0].role_pools.Mid = ['13'];
  server.teams = [
    {
      id: 'team',
      name: 'Scouted team',
      version: 1,
      roster: Object.fromEntries(ROLES.map((r, i) => [r, 'scout-' + i])) as ScoutTeam['roster'],
    },
  ];
  await page.goto('/analysis');
  await example(page);
  await page.getByRole('button', { name: 'Import enemy team', exact: true }).click();
  await page.getByLabel('Search scouting library').fill('Scouted');
  await page.getByRole('button', { name: 'Open library' }).click();
  await expect(page.getByRole('button', { name: 'Edit team Scouted team' })).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel('Search scouting library')).toHaveValue('Scouted');
  await page.getByRole('button', { name: 'Scouted team 5/5 players' }).click();
  await expect(page.getByRole('combobox', { name: /enemy population/ })).toHaveCount(0);
  await analyze(page);
  expect(await diagnostics(page)).toContain('3 legal enemy compositions');
  await expect(page.locator('.analysis-metrics>div').first().locator('strong')).toHaveText('+0.333');
  await expect(page.locator('.analysis-metrics>div').filter({ hasText: 'Worst 10% average' })).toBeVisible();
  await expect(page.locator('.enemy-threats tbody tr')).toHaveCount(4);
  await expect(page.locator('.enemy-threats')).toContainText('33.3%');
  await button(page, 'Pick Darius Top enemy').hover();
  await button(page, 'Remove Darius from enemy Top pool').click();
  await settled(page);
  await expect(page.locator('.analysis-metrics>div').first().locator('strong')).toHaveText('+1.000');
  expect(server.players[0].role_pools.Top).toEqual(['122', '164']);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/analysis-scouting-mobile.png', fullPage: true });
});
test('infers singleton exotic enemies and refuses an imported empty role without a silent general fallback', async ({
  page,
}) => {
  const server = await backend(page);
  server.compact = 'good';
  await page.goto('/analysis');
  await example(page);
  await addCandidate(page, 'enemy', 'Jungle', 'Renata Glasc');
  await analyze(page);
  expect(await diagnostics(page)).toContain('2 legal enemy compositions');
  expect(await diagnostics(page)).toContain('Fixed champion');
  server.players = [
    {
      id: 'empty',
      name: 'Empty profile',
      main_role: 'Mid',
      rank: null,
      version: 1,
      role_pools: { Top: [], Jungle: [], Mid: ['13'], ADC: [], Support: [] },
    },
  ];
  await page.getByRole('button', { name: 'Import enemy Top player', exact: true }).click();
  await page.getByRole('button', { name: 'Empty profile Mid', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Analy(ze|sis)$/ })).toBeDisabled();
  await expect(page.getByRole('status').filter({ hasText: 'imported Top enemy pool is empty' })).toBeVisible();
  await button(page, 'Empty profile options, Top enemy').click();
  const options = page.getByRole('group', { name: 'Player options' });
  await expect(options).toContainText('Empty profile');
  await expect(options.getByRole('button')).toHaveText(['Import player', 'Clear role']);
  await page.keyboard.press('Escape');
  await expect(options).toBeHidden();
  await button(page, 'Empty profile options, Top enemy').click();
  await button(page, 'Clear role').click();
  await analyze(page);
});

async function searchTeam(page: Page) {
  const server = await backend(page);
  server.compact = 'good';
  const pools = [
    ['58', '43'],
    ['64', '13'],
    ['103', '7'],
    ['202', '22'],
    ['89', '40'],
  ];
  server.players = ROLES.map((r, i) => ({
    id: 'ally-' + i,
    name: 'Ally ' + r,
    main_role: r,
    rank: null,
    version: 1,
    role_pools: { Top: [], Jungle: [], Mid: [], ADC: [], Support: [], [r]: pools[i] },
  }));
  server.players[0].role_pools.Mid = ['13'];
  server.teams = [
    {
      id: 'allies',
      name: 'Search team',
      version: 1,
      roster: Object.fromEntries(ROLES.map((r, i) => [r, 'ally-' + i])) as ScoutTeam['roster'],
    },
  ];
  await page.goto('/analysis');
  await page.getByRole('button', { name: 'Import ally team', exact: true }).click();
  await page.getByRole('button', { name: 'Search team 5/5 players' }).click();
  return server;
}

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
async function batch(page: Page, trigger: string, list: string[], cancel = false) {
  await button(page, trigger).click();
  for (const name of list) {
    await page.getByLabel('Search champions').fill(name);
    await button(page, name).click();
  }
  await button(page, cancel ? 'Cancel' : 'Apply').click();
}
async function countJobs(page: Page) {
  await page.addInitScript(() => {
    const Base = Worker;
    window.Worker = class extends Base {
      postMessage(message: { type: string }) {
        if (message.type !== 'cancel')
          document.body.dataset.jobs = (document.body.dataset.jobs ?? '') + message.type;
        super.postMessage(message);
      }
    };
  });
}
test('catalogue edits are local and undo in one step. Explicit and implicit picks stay distinct', async ({
  page,
}) => {
  const server = await backend(page);
  await page.goto('/analysis');
  const add = 'Add ally Top candidate',
    top = page.getByLabel('Top ally configuration');
  await batch(page, add, ['Darius', 'Renata Glasc'], true);
  await expect(top).toContainText('Solo Queue');
  await expect(button(page, 'Undo')).toBeDisabled();
  await batch(page, add, ['Darius', 'Renata Glasc']);
  await expect(top.locator('.tile')).toHaveCount(2);
  await expect(top.locator('.tile-selected')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(top.locator('.tile')).toHaveCount(0);
  await page.keyboard.press('Control+Shift+z');
  const one = button(page, 'Pick Darius Top ally'),
    two = button(page, 'Pick Renata Glasc Top ally');
  await one.click();
  await two.click();
  await expect(one).toHaveAttribute('aria-pressed', 'false');
  await expect(two).toHaveAttribute('aria-pressed', 'true');
  await two.click();
  await expect(top.locator('.tile-selected')).toHaveCount(0);
  await button(page, add).click();
  await expect(button(page, 'Filter Top')).toHaveAttribute('aria-pressed', 'true');
  await button(page,'Sort alphabetically').click();
  await page.getByLabel('Search champions').pressSequentially('Renata');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Escape');
  await expect(top.locator('.tile')).toHaveCount(2);
  await two.hover();
  await button(page, 'Remove Renata Glasc from ally Top pool').click();
  await expect(top).toContainText('1 available');
  await expect(one).toHaveAttribute('aria-pressed', 'false');
  await batch(page, 'Add analysis ban', ['Darius']);
  await expect(top).toContainText('Unavailable');
  await expect(button(page, 'Analyze')).toBeDisabled();
  await button(page, 'Unban Darius').click();
  await expect(one).toBeEnabled();
  expect(server.shards).toBe(0);
});
test('pool analysis and ranking can be launched independently, switched and revisited without a new job', async ({
  page,
}) => {
  await countJobs(page);
  await searchTeam(page);
  const jobs = (s: string) => expect(page.locator('body')).toHaveAttribute('data-jobs', s);
  await button(page, 'Analyze').click();
  await settled(page);
  await expect(page.locator('.matchup-list')).toHaveCount(0);
  await button(page, 'Worst matchups').click();
  const worst = page.getByRole('dialog', { name: 'Worst matchups' });
  await expect(worst.locator('.matchup-list li')).toHaveCount(5);
  await expect(worst.locator('.face')).toHaveCount(50);
  await worst.getByRole('button', { name: 'Close' }).click();
  await expect(button(page, 'Worst matchups')).toBeFocused();
  await tab(page, 'Enemy threats').click();
  await page.getByLabel('Filter enemy picks by role').selectOption('Top');
  await button(page, 'Find best compositions').click();
  const table = page.locator('.rankTable tbody'),
    rows = table.locator('tr');
  await expect(rows).toHaveCount(5);
  await expect(page.getByLabel('Recommendation diversity')).toHaveValue('overall');
  await page.getByLabel('Recommendation diversity').selectOption('balanced');
  const ids = await rows.evaluateAll((rows) =>
    rows.map((row) => Array.from(row.querySelectorAll('.rankpick'), (el) => el.textContent)),
  );
  for (const a of ids)
    for (const b of ids) if (a !== b) expect(a.filter((id) => b.includes(id)).length).toBeLessThanOrEqual(3);
  await button(page, 'Analysis').click();
  await expect(page.getByLabel('Filter enemy picks by role')).toHaveValue('Top');
  await button(page, 'Best compositions').click();
  await page.getByLabel('Recommendation diversity').selectOption('high');
  await page.getByLabel('Recommendation diversity').selectOption('overall');
  await button(page, 'Show more').click();
  await expect(rows).toHaveCount(25);
  await expect(table.locator('.rankpick.diff')).toHaveCount(0);
  await button(page, 'Sort by Expected advantage').click();
  await expect(page.locator('.rankTable th').nth(6)).toHaveAttribute('aria-sort', 'ascending');
  const original = await rows.allTextContents();
  await jobs('poolsearch');
  await button(page, 'View details').first().click();
  await settled(page);
  await expect(page.locator('.inspect .pics img')).toHaveCount(5);
  await expect(page.locator('.tile-selected')).toHaveCount(0);
  await button(page, '← Back to recommendations').click();
  await expect(page.getByLabel('Recommendation diversity')).toHaveValue('overall');
  expect(await rows.allTextContents()).toEqual(original);
  await button(page, 'Select composition').first().click();
  await settled(page);
  await expect(page.locator('.tile-selected')).toHaveCount(5);
  await expect(page.locator('.analysis-seat.side0 .tile')).toHaveCount(10);
  await expect(button(page, 'Find best compositions')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Undo').click();
  await expect(table).toBeVisible();
  await button(page, 'Pick Karma Top ally').click();
  await expect(page.getByText(/Recommendations expired/)).toBeVisible();
  await expect(table).toHaveCount(0);
  await expect(page.locator('.loading')).toHaveCount(0);
  await jobs('poolsearchrunrunpool');
});
test('last pick defaults to Best overall and permits each feasible alternative', async ({ page }) => {
  await backend(page);
  await page.goto('/analysis');
  await example(page);
  await button(page, 'Pick Renekton Top ally').click();
  await batch(page, 'Add ally Top candidate', ['Ornn', 'Camille', 'Garen', 'Darius']);
  await button(page, 'Find best compositions').click();
  await expect(page.getByLabel('Recommendation diversity')).toHaveValue('overall');
  await expect(page.locator('.rankTable tbody tr')).toHaveCount(5);
  await page.getByLabel('Recommendation diversity').selectOption('balanced');
  await button(page, 'See best overall').click();
  await expect(page.locator('.rankTable tbody tr')).toHaveCount(5);
});
test('a slow search is cancelled on effective pool edits and never reruns implicitly', async ({ page }) => {
  const server = await searchTeam(page);
  server.compactDelay = 650;
  await button(page, 'Find best compositions').click();
  await expect.poll(() => server.artifactRequests).toBe(1);
  await button(page, 'Pick Karma Top ally').hover();
  await button(page, 'Remove Karma from ally Top pool').click();
  await expect(page.locator('.loading')).toHaveCount(0);
  await page.waitForTimeout(700);
  await expect(page.locator('.rankTable')).toHaveCount(0);
  server.compactDelay = 0;
  await button(page, 'Find best compositions').click();
  await expect(page.locator('.rankTable')).toBeVisible();
  expect(await diagnostics(page)).toContain('16 compositions explored');
});
test('can cancel computation phases inside the Worker and retry without stale recommendations', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Base = Worker;
    window.Worker = class extends Base {
      constructor(...args: ConstructorParameters<typeof Base>) {
        super(...args);
        this.addEventListener('message', (event) => {
          const state = window as unknown as { cancelSearchPhase?: string; cancelledSearchPhase?: string };
          if (event.data.type === 'progress' && event.data.phase === state.cancelSearchPhase) {
            state.cancelledSearchPhase = state.cancelSearchPhase;
            state.cancelSearchPhase = undefined;
            document.querySelectorAll('button').forEach((b) => {
              if (b.textContent === 'Cancel') b.click();
            });
          }
        });
      }
    };
  });
  await searchTeam(page);
  const find = page.getByRole('button', { name: 'Find best compositions', exact: true }),
    region = page.getByRole('region', { name: 'Best composition recommendations' });
  for (const phase of ['generating', 'exploring', 'finalizing']) {
    await page.evaluate((phase) => {
      (window as unknown as { cancelSearchPhase: string }).cancelSearchPhase = phase;
    }, phase);
    await find.click();
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as { cancelledSearchPhase: string }).cancelledSearchPhase),
      )
      .toBe(phase);
    await expect(find).toBeEnabled();
    await page.waitForTimeout(150);
    await expect(region).toHaveCount(0);
  }
  await find.click();
  await expect(region).toBeVisible();
});

test('enemy panels use the original distribution, filter locally and stay filtered on refresh', async ({
  page,
}) => {
  const server = await backend(page);
  await page.goto('/analysis');
  await example(page);
  await analyze(page);
  await expect(page.getByRole('tab', { name: 'Allied picks' })).toHaveCount(0);
  const threats = page.getByRole('region', { name: 'Champion insights' });
  const worst = page.getByRole('dialog', { name: 'Worst enemy compositions' });
  const requests = server.shards;
  await expect(threats.locator('tbody tr')).toHaveCount(4);
  const first = threats.locator('tbody tr').first();
  await expect(first).toContainText('Darius');
  await expect(first).toContainText('60.0%');
  await expect(first).toContainText('100.0%');
  await expect(first).toContainText('-0.800');
  await first.locator('td').nth(4).getByRole('button').hover();
  await expect(page.getByRole('tooltip')).toContainText('Lift 1.67×');
  await threats.getByLabel('Filter enemy picks by role').selectOption('Top');
  await expect(threats.locator('tbody tr')).toHaveCount(2);
  await expect(first).toContainText('60.0%');
  await threats.getByRole('button', { name: 'Sort by Impact' }).click();
  await expect(first).toContainText('Camille');
  await threats.getByLabel('Filter enemy picks by role').selectOption('Mid');
  await expect(threats).toContainText('No variable enemy picks');
  await expect(worst).toHaveCount(0);
  await button(page, 'Worst enemy compositions').click();
  await expect(worst).toContainText('complete legal population');
  await expect(worst.getByRole('combobox')).toHaveCount(0);
  await expect(worst.locator('tbody tr')).toHaveCount(3);
  await expect(worst.locator('tbody tr').first()).toContainText('-1.000');
  await expect(worst).toContainText('diversified');
  await page.keyboard.press('Escape');
  expect(server.shards).toBe(requests);
  await addCandidate(page, 'enemy', 'Top', 'Garen');
  await settled(page);
  await expect(page.getByLabel('Filter enemy picks by role')).toHaveValue('Mid');
});
test('exact mean with simulated tails keeps rare choices last in both tail sorts and compares with enumeration', async ({ page }) => {
  const server = await backend(page);
  server.large = server.rare = true;
  await page.goto('/analysis');
  await example(page);
  await analyze(page);
  const details = await diagnostics(page);
  expect(details).toContain('Exact expected advantage');
  expect(details).toContain('Distribution estimated from 100,000 simulated drafts');
  await page.getByLabel('Filter enemy picks by role').selectOption('Top');
  await page.locator('.insights .more').click();
  const rows = page.locator('.enemy-threats tbody tr');
  const sort = button(page, 'Sort by Worst 10% presence');
  for (const direction of ['descending', 'ascending']) {
    await sort.press('Enter');
    await expect(page.locator('.enemy-threats th').nth(4)).toHaveAttribute('aria-sort', direction);
    await expect(rows.last().locator('td').nth(4)).toHaveText('—');
    await expect(rows.first().locator('td').nth(4)).toContainText('%');
  }
  await rows.last().getByRole('button', { name: /Tail statistics unavailable/ }).focus();
  await expect(page.getByRole('tooltip')).toContainText('200 draws');
  await page.keyboard.press('Escape');
  await button(page, 'Set as reference').click();
  await batch(page, 'Add enemy Top candidate', ['Camille']);
  await settled(page);
  expect(await diagnostics(page)).toContain('legal enemy compositions');
  await button(page, 'Compare').click();
  const compare = page.getByRole('dialog', { name: 'Compare' });
  await expect(compare).toContainText('Reference / Exact mean, simulated distribution');
  await expect(compare).toContainText('Current / Exact /');
  await expect(compare).toContainText('Only Worst 10% average and Favorable drafts');
});

test('Monte Carlo enemy panels expand independently on mobile', async ({ page }) => {
  const server = await backend(page);
  server.large = true;
  await page.goto('/analysis');
  await example(page);
  await analyze(page);
  await expect(page.getByRole('tab', { name: 'Allied picks' })).toHaveCount(0);
  const threats = page.getByRole('region', { name: 'Champion insights' });
  const worst = page.getByRole('dialog', { name: 'Worst enemy compositions' });
  await expect(threats).not.toContainText('200 draws');
  expect(await diagnostics(page)).toContain('200 draws');
  await page.setViewportSize({ width: 390, height: 844 });
  for (const section of [threats, worst]) {
    if (section === worst) {
      await button(page, 'Worst enemy compositions').click();
      await expect(worst).toContainText('100,000 simulated draws');
    }
    await expect(section.locator('tbody tr')).toHaveCount(5);
    expect(await section.locator('.analysis-table-wrap').evaluate((el) => el.clientWidth <= innerWidth)).toBe(
      true,
    );
    await section.getByText('Show more').click();
    await expect(section.locator('tbody tr')).toHaveCount(25);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test('suggested bans aggregate flex picks and use the shared ten-ban list', async ({ page }) => {
  await backend(page);
  await page.goto('/analysis');
  await example(page);
  const btn = (name: string) => page.getByRole('button', { name, exact: true });
  for (const name of ['Aatrox', 'Annie', 'Zed', 'Riven', 'Rammus', 'Garen', 'Lux', 'Sona', 'Ashe']) {
    await btn('Add analysis ban').click();
    await page.getByRole('textbox', { name: 'Search champions' }).fill(name);
    await btn(name).click();
    await btn('Apply').click();
  }
  await analyze(page);
  await expect(page.getByRole('tab', { name: 'Enemy threats' })).toHaveAttribute('aria-selected', 'true');
  await page.getByLabel('Filter enemy picks by role').selectOption('Mid');
  const tab = page.getByRole('tab', { name: 'Suggested bans' });
  await tab.click();
  await expect(page.getByLabel('Filter enemy picks by role')).toHaveCount(0);
  await expect(page.locator('.suggested-bans tbody')).toContainText('80.0%');
  await expect(btn('Ban Darius')).toHaveCount(1);
  await btn('Sort by Enemy presence').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.suggested-bans tr').filter({ hasText: 'Darius' }).locator('.analysis-help').focus();
  await expect(page.locator('.analysis-tooltip')).toContainText('enemy-only gain');
  await page.keyboard.press('Escape');
  await btn('Ban Darius').click();
  await settled(page);
  await expect(page.locator('.analysis-bans')).toContainText('10/10');
  await expect(page.locator('.fixedcomp')).toBeVisible();
  await expect(btn('Add analysis ban')).toHaveCount(0);
  await btn('Unban Darius').click();
  await settled(page);
  await expect(tab).toBeVisible();
});

for (const detail of [false, true])
  test(
    'suggested bans from ' +
      (detail ? 'View details' : 'Pool analysis') +
      ' preserve imported allies and invalidate search',
    async ({ page }) => {
      await page.addInitScript(() => {
        const Base = Worker;
        window.Worker = class extends Base {
          postMessage(message: { type: string }) {
            if (message.type !== 'cancel')
              document.body.dataset.jobs = (document.body.dataset.jobs ?? '') + message.type;
            super.postMessage(message);
          }
        };
      });
      await searchTeam(page);
      await page.getByRole('button', { name: 'Find best compositions', exact: true }).click();
      const region = page.getByRole('region', { name: 'Best composition recommendations' });
      await expect(region).toBeVisible();
      if (detail) {
        await page.getByLabel('Recommendation diversity').selectOption('overall');
        await region.getByRole('button', { name: 'Show more' }).click();
        await region
          .locator('tbody tr')
          .filter({ hasText: 'Renekton' })
          .first()
          .getByRole('button', { name: 'View details' })
          .click();
      } else await button(page, 'Analyze').click();
      const tab = page.getByRole('tab', { name: 'Suggested bans' });
      await tab.click();
      const picks = await page.locator('.inspect .pics').evaluateAll((list) => list.map((x) => x.innerHTML));
      await page.getByRole('button', { name: 'Ban Darius', exact: true }).click();
      await settled(page);
      await expect(region).toHaveCount(0);
      expect(await page.locator('.inspect .pics').evaluateAll((list) => list.map((x) => x.innerHTML))).toEqual(
        picks,
      );
      await expect(page.locator('.analysis-seat.side0 .tile-selected')).toHaveCount(0);
      await expect(button(page, 'Pick Karma Top ally')).toBeVisible();
      await expect(page.locator('body')).toHaveAttribute('data-jobs', detail ? 'searchrunrun' : 'searchpoolpool');
      await button(page, 'Find best compositions').click();
      await expect(region).toBeVisible();
    },
  );
test('each exclusion recomputes the next ban without editing custom pools', async ({ page }) => {
  await backend(page);
  await page.goto('/analysis');
  await example(page);
  for (const name of ['Darius', 'Garen', 'Camille']) await addCandidate(page, 'enemy', 'Top', name);
  await addCandidate(page, 'enemy', 'Jungle', 'Nocturne', true);
  await analyze(page);
  await page.getByRole('tab', { name: 'Suggested bans' }).click();
  const btn = (name: string) => page.getByRole('button', { name, exact: true });
  await btn('Ban Darius').click();
  await btn('Ban Garen').click();
  await settled(page);
  await expect(page.locator('.fixedcomp')).toBeVisible();
  for (const name of ['Darius', 'Garen']) {
    await expect(btn('Unban ' + name)).toBeVisible();
    await expect(btn('Pick ' + name + ' Top enemy')).toBeDisabled();
  }
});
test('the five initial insights and report actions fit on desktop, with help and details on demand', async ({
  page,
}) => {
  const server = await backend(page);
  server.large = true;
  await page.goto('/analysis');
  await button(page, 'Analyze').click();
  await settled(page);
  const insights = page.locator('.insights');
  await expect(insights.locator('tbody tr')).toHaveCount(5);
  await expect(insights).not.toContainText(/Positive impact favors allies|too few draws to rank|ⓘ/);
  await expect(insights.locator('th:last-child')).toHaveText('');
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollHeight))
      .toBeLessThanOrEqual(height);
    await expect(button(page, 'Calculation details')).toBeInViewport({ ratio: 1 });
    await expect(button(page, 'Worst matchups')).toBeInViewport({ ratio: 1 });
    const chart = await page.locator('.distribution').boundingBox(),
      table = await insights.boundingBox();
    expect(Math.abs(chart!.height - table!.height)).toBeLessThan(2);
  }
  const impact = button(page, 'Sort by Impact');
  await impact.hover();
  await expect(page.getByRole('tooltip')).toContainText('Positive values');
  await page.mouse.move(1, 1);
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await button(page, 'Sort by Average').focus();
  await page.keyboard.press('Tab');
  await expect(impact).toBeFocused();
  await expect(page.getByRole('tooltip')).toContainText('Positive values');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(insights.locator('th').nth(2)).toHaveAttribute('aria-sort', 'ascending');
  await button(page, 'Calculation details').click();
  const dialog = page.getByRole('dialog', { name: 'Calculation details' });
  await expect(dialog.getByText('Ally synergies', { exact: true }).first()).toBeVisible();
  await expect(dialog.locator('code')).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  const coverage = dialog.locator('details').filter({ hasText: 'Interaction coverage' });
  await coverage.locator('summary').click();
  const table = coverage.locator('.analysis-table-wrap');
  await expect(table).toBeVisible();
  expect(await table.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(table.locator('th').first()).toHaveCSS('overflow-wrap', 'normal');
  await dialog.getByText('Data source and performance').click();
  await expect(dialog.locator('code')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Calculation details')).toBeFocused();
});
test.describe('mobile insights', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('column help opens on touch without changing the sort', async ({ page }) => {
    await backend(page);
    await page.goto('/analysis');
    await example(page);
    await analyze(page);
    const insights = page.getByRole('region', { name: 'Champion insights' });
    const tooltip = page.locator('.analysis-tooltip');
    const impact = button(page, 'Sort by Impact');
    await impact.tap();
    await expect(tooltip).toContainText('Association does not imply causation');
    await expect(insights.locator('th').nth(2)).toHaveAttribute('aria-sort', 'ascending');
    await expect(tooltip).toContainText('Tap again to sort');
    await impact.tap();
    await expect(tooltip).toHaveCount(0);
    await expect(insights.locator('th').nth(2)).toHaveAttribute('aria-sort', 'descending');
    await insights.getByRole('tab', { name: 'Suggested bans' }).tap();
    await button(page, 'Sort by Ban score').tap();
    await expect(tooltip).toContainText('enemy-only benefit');
    const box = await tooltip.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
    await expect(insights.locator('th').nth(1)).toHaveAttribute('aria-sort', 'descending');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});

test('partial scouting replaces the selected side and distinguishes vacancies from an empty pool', async ({
  page,
}) => {
  const server = await backend(page, true);
  server.players = [
    {
      id: 'p',
      name: 'Scout',
      rank: null,
      main_role: 'Jungle',
      role_pools: { Top: [], Jungle: ['56'], Mid: [], ADC: [], Support: [] },
      version: 1,
    },
  ];
  server.teams = [
    {
      id: 't',
      name: 'Partial',
      version: 1,
      roster: { Top: 'p', Jungle: null, Mid: null, ADC: null, Support: null },
    },
  ];
  await page.goto('/analysis');
  await example(page);
  const btn = (name: string) => page.getByRole('button', { name, exact: true });
  const ally = page.locator('.analysis-seat[aria-label*="ally"]');
  const before = await ally.allTextContents();
  await btn('Import enemy team').click();
  // Simulate a concurrent save only after the picker has rendered the earlier version.
  await expect(btn('Partial 1/5 players')).toBeVisible();
  server.teams[0].version++;
  await btn('Partial 1/5 players').click();
  await expect(page.getByText(/Team changed/)).toBeVisible();
  await btn('Retry').click();
  await btn('Partial 1/5 players').click();
  await expect(page.getByLabel('Top enemy configuration')).toContainText('Needs picks');
  await expect(page.getByLabel('Jungle enemy configuration')).toContainText('Solo Queue');
  expect(await ally.allTextContents()).toEqual(before);
});

test('anonymous symmetry, Solo and Duo filters, direct picks and release restore anonymous weights', async ({
  page,
}) => {
  test.setTimeout(90000);
  const server = await backend(page);
  server.large = true;
  await page.goto('/analysis');
  await expect(button(page, 'Find best compositions')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Find best compositions').focus();
  await expect(page.locator('#reason')).toContainText('all five');
  await button(page, 'Analyze').click();
  await settled(page);
  const filter = page.getByLabel('Filter allied picks by role');
  const picks = () =>
    page.locator('.enemy-threats tbody tr').evaluateAll((rows) =>
      rows.map((row) => ({
        name: row.children[0].textContent,
        impact: Math.abs(Number(row.children[2].textContent)),
        appearance: row.children[3].textContent,
        tail: row.children[4].textContent,
      })),
    );
  const allied = await picks();
  expect(allied).toHaveLength(5);
  await tab(page, 'Enemy threats').click();
  expect(await picks()).toEqual(allied);
  await expect(page.locator('.metric strong').first()).toHaveText('+0.000');
  await tab(page, 'Suggested bans').click();
  await expect(page.getByText(/Both teams have identical options/, { exact: false }).first()).toBeVisible();
  await button(page, 'Reset all').click();
  await batch(page, 'Add ally Top candidate', ['Renekton', 'Camille', 'Malphite', 'Darius', 'Garen']);
  await button(page, 'Analyze').click();
  await settled(page);
  await expect(filter).toHaveValue('Top');
  await button(page, 'Select Renekton Top').click();
  await settled(page);
  await expect(button(page, 'Pick Renekton Top ally')).toHaveAttribute('aria-pressed', 'true');
  await tab(page, 'Enemy threats').click();
  await page.getByLabel('Filter enemy picks by role').selectOption('Jungle');
  await page.locator('.enemy-threats tbody button.small').first().click();
  await settled(page);
  const seat = page.getByLabel('Jungle enemy configuration');
  await seat.locator('.tile-selected .asset').click();
  await settled(page);
  await expect(seat).toContainText('Solo Queue');
  await expect(seat.locator('.tile')).toHaveCount(0);
  await expect(page.getByLabel('Filter enemy picks by role')).toHaveValue('Jungle');
  await button(page, 'Pick Renekton Top ally').click();
  await settled(page);
  await batch(page, 'Add ally Jungle candidate', ['Lee Sin', 'Darius']);
  await settled(page);
  await tab(page, 'Allied picks').click();
  await expect(filter).toHaveValue('custom');
  await expect(page.locator('.enemy-threats tbody tr')).toHaveCount(5);
});
test('reference and seeds restore across edits, undo, redo and snapshot changes', async ({ page }) => {
  const server = await searchTeam(page);
  await button(page, 'Analyze').click();
  await settled(page);
  const summary = page.locator('.metric strong'),
    original = await summary.allTextContents();
  await button(page, 'Set as reference').click();
  await button(page, 'Simulation settings').click();
  await page.getByLabel('Simulation seed').fill('144');
  await button(page, 'Apply').click();
  await batch(page, 'Add analysis ban', ['Annie', 'Rammus']);
  await settled(page);
  await button(page, 'Pick Karma Top ally').click();
  await settled(page);
  await button(page, 'Compare').click();
  const dialog = page.getByRole('dialog', { name: 'Compare' });
  await expect(dialog).toContainText('Seed changed');
  await expect(dialog).toContainText('Banned Annie');
  const favorableChange = page
    .locator('.analysis-metrics .metric')
    .filter({ hasText: 'Favorable drafts' })
    .locator('.change');
  await expect(favorableChange).toHaveText(/^[+-]\d+\.\d%$/);
  await expect(dialog.getByRole('row', { name: /Favorable drafts/ }).locator('.change')).toHaveText(
    await favorableChange.innerText(),
  );
  await button(page, 'Restore reference').click();
  await settled(page);
  expect(await summary.allTextContents()).toEqual(original);
  await expect(page.locator('.banned')).toHaveCount(0);
  await expect(page.locator('.tile-selected')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.banned')).toHaveCount(2);
  await page.keyboard.press('Control+y');
  await expect(page.locator('.banned')).toHaveCount(0);
  await button(page, 'Replace reference').click();
  await button(page, 'Clear reference').click();
  await button(page, 'Set as reference').click();
  server.sid = 'c'.repeat(64);
  await button(page, 'Refresh data').click();
  await expect(button(page, 'Compare')).toHaveCount(0);
  await expect(button(page, 'Restore reference')).toHaveCount(0);
  await expect(page.locator('.analysis-metrics')).toHaveCount(0);
});
test('reset team and unselect all are local and reversible. Full import starts a manual preparation', async ({
  page,
}) => {
  const server = await searchTeam(page);
  await button(page, 'Undo').click();
  await expect(page.getByLabel('Top ally configuration')).toContainText('Solo Queue');
  await button(page, 'Redo').click();
  await button(page, 'Pick Renekton Top ally').click();
  await addCandidate(page, 'enemy', 'Top', 'Camille', true);
  await batch(page, 'Add analysis ban', ['Annie']);
  await button(page, 'ally team options').click();
  await button(page, 'Unselect all ally picks').click();
  await expect(page.locator('.analysis-seat.side0 .tile-selected')).toHaveCount(0);
  await expect(page.locator('.analysis-seat.side0 .tile')).toHaveCount(10);
  await expect(page.locator('.analysis-seat.side1 .tile-selected')).toHaveCount(1);
  await button(page, 'ally team options').click();
  await button(page, 'Reset team (ally)').click();
  await expect(page.locator('.analysis-seat.side0 .tile')).toHaveCount(0);
  await button(page, 'Undo').click();
  await button(page, 'Simulation settings').click();
  await page.getByLabel('Simulation seed').fill('998');
  await button(page, 'Apply').click();
  await button(page, 'Analyze').click();
  await settled(page);
  await button(page, 'Import enemy team').click();
  await button(page, 'Search team 5/5 players').click();
  await expect(page.locator('.analysis-results')).toHaveCount(0);
  await expect(page.locator('.banned')).toHaveCount(1);
  await button(page, 'Reset all').click();
  await expect(page.locator('.tile')).toHaveCount(0);
  await expect(page.locator('.banned')).toHaveCount(0);
  await button(page, 'Simulation settings').click();
  await expect(page.getByLabel('Simulation seed')).toHaveValue('998');
  await page.keyboard.press('Escape');
  await button(page, 'Undo').click();
  await expect(page.locator('.tile')).toHaveCount(20);
  expect(server.players[0].role_pools.Top).toEqual(['58', '43']);
});
test('large pools expand by hover, keyboard and tap, selected portraits remain reachable on all viewports', async ({
  page,
}) => {
  await backend(page);
  await page.goto('/analysis');
  const top = page.getByLabel('Top ally configuration');
  for (const [start, end] of [
    [0, 15],
    [15, 25],
    [25, 40],
  ]) {
    await button(page, 'Add ally Top candidate').click();
    await button(page, 'Filter Top').click();
    for (let i = start; i < end; i++) await page.locator('.catalog button[aria-pressed=false]').first().click();
    await button(page, 'Apply').click();
    const more = button(page, 'View all Top ally candidates');
    await more.hover();
    await expect(page.locator('.all-pool:popover-open .tile')).toHaveCount(end);
    await page.mouse.move(1, 1);
    await expect(page.locator('.all-pool:popover-open')).toHaveCount(0);
    await more.press('Enter');
    await page.locator('.all-pool .champion-choice').last().click();
    await page.keyboard.press('Escape');
    await expect(top.locator('.analysis-candidates > .tile-selected')).toHaveCount(1);
  }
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
    await page.waitForTimeout(80);
    await expect(top.locator('.analysis-candidates > .tile-selected')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await top.evaluate((el) => el.clientHeight)).toEqual(
      await page.getByLabel('Jungle ally configuration').evaluate((el) => el.clientHeight),
    );
  }
});
test('fixed matchups expose ten individual scores and no distribution. Undo returns to the same histogram', async ({
  page,
}) => {
  await backend(page);
  await page.goto('/analysis');
  await example(page);
  await analyze(page);
  const svg = page.locator('.analysis-histogram svg');
  expect(Number(await svg.getAttribute('data-domain-min'))).toBe(
    -Number(await svg.getAttribute('data-domain-max')),
  );
  await expect(svg.locator('[data-marker]')).toHaveCount(4);
  await expect(svg.locator('[data-marker="Median"]')).toHaveCount(0);
  await expect(page.locator('.metric')).toHaveCount(3);
  await batch(page, 'Add analysis ban', ['Darius']);
  await settled(page);
  await expect(svg).toHaveCount(0);
  await expect(page.locator('.metric')).toHaveCount(1);
  await expect(page.locator('.pairbutton')).toHaveCount(10);
  await page.locator('.pairbutton').last().focus();
  await expect(page.locator('.fixedteams')).toContainText('Nami');
  const portraits = page.locator('.pairbutton');
  const matrix = page.locator('.matrix-grid');
  const detail = page.locator('.pair-readout');
  await expect(matrix.locator('small')).toHaveCount(9);
  await expect(matrix.getByText('Self')).toHaveCount(1);
  await portraits.first().focus();
  const ally = matrix.getByRole('button', { name: /Renekton vs Camille/ });
  await ally.hover();
  await expect(ally).toHaveAttribute('aria-pressed', 'true');
  await expect(ally).toContainText('+45.00');
  await expect(detail).toContainText('Favors Renekton');
  await expect(detail).toContainText('Contribution to allied advantage +2.000');
  await page.keyboard.press('Escape');
  await expect(detail).toContainText('Select a pair');
  await expect(ally).toHaveAttribute('aria-pressed', 'false');
  await portraits.nth(5).focus();
  const enemy = matrix.getByRole('button', { name: /Camille vs Renekton/ });
  await enemy.focus();
  await expect(enemy).toContainText('-45.00');
  await expect(enemy).toHaveAccessibleName(/Favors Renekton.*allied advantage \+2.000/);
  await expect(detail).toContainText('Contribution to allied advantage +2.000');
  await portraits.nth(2).focus();
  await expect(detail).toContainText('Select a pair');
  const unknown = matrix.getByRole('button', { name: /Ahri \+ Leona/ });
  await unknown.focus();
  await expect(unknown).toContainText('0/2 directions');
  await expect(detail).toContainText('Contribution to allied advantage Unknown');
  await portraits.nth(3).focus();
  const partial = matrix.getByRole('button', { name: /Jhin \+ Renekton/ });
  await expect(partial).toContainText('1/2 directions');
  await expect(partial).toContainText('+0.00');
  await expect(page.locator('.contrib')).toContainText('+2.000');
  await button(page, 'Undo').click();
  await settled(page);
  await expect(svg).toHaveCount(1);
});
test.describe('fixed interactions on touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('keeps the formula and the pair detail in view', async ({ page }) => {
    await backend(page);
    await page.goto('/analysis');
    await example(page);
    await batch(page, 'Add analysis ban', ['Darius']);
    await analyze(page);
    const detail = page.locator('.pair-readout');
    await page.locator('.pairbutton').nth(5).tap();
    await expect(page.locator('.pair-header small')).toBeVisible();
    await expect(page.locator('.pair-header')).toContainText('Sum ÷ 9 = -5.000');
    const height = await detail.evaluate((el) => el.clientHeight);
    await page.getByRole('button', { name: /Camille vs Renekton/ }).tap();
    await expect(detail).toContainText('Favors Renekton');
    expect(await detail.evaluate((el) => el.clientHeight)).toBe(height);
    await page.locator('.pairbutton').first().tap();
    await expect(detail).toContainText('Select a pair');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});

test('rapid edit during sampling supersedes the job and reset clears the last anonymous calculation', async ({
  page,
}) => {
  const server = await backend(page);
  server.large = true;
  await page.goto('/analysis');
  await example(page);
  await page.evaluate(() => {
    (window as unknown as { samplingInterrupt: string }).samplingInterrupt = 'Pick Leona Support ally';
  });
  await button(page, 'Analyze').click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { interruptedAt: number }).interruptedAt ?? 0))
    .toBeGreaterThan(0);
  await settled(page);
  await expect(button(page, 'Pick Leona Support ally')).toHaveAttribute('aria-pressed', 'false');
  await button(page, 'Reset all').click();
  await expect(page.locator('.analysis-results')).toHaveCount(0);
  await button(page, 'Analyze').click();
  await button(page, 'Reset all').click();
  await page.waitForTimeout(500);
  await expect(page.locator('.analysis-results')).toHaveCount(0);
  await button(page, 'Analyze').click();
  await settled(page);
  await button(page, 'Reset all').click();
  await expect(page.locator('.analysis-results')).toHaveCount(0);
});

test.describe('mobile board', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('tap opens a large pool and selects a hidden champion. Cancel does not change the pool', async ({
    page,
  }) => {
    const server = await backend(page);
    server.large = true;
    await page.goto('/analysis');
    await batch(page, 'Add ally Top candidate', ['Renekton', 'Camille', 'Malphite', 'Darius', 'Garen']);
    await button(page, 'View all Top ally candidates').tap();
    await page.locator('.all-pool:popover-open .champion-choice').last().tap();
    await page.locator('.mid').last().tap();
    await expect(page.locator('.all-pool:popover-open')).toHaveCount(0);
    await expect(button(page, 'Pick Garen Top ally')).toHaveAttribute('aria-pressed', 'true');
    await button(page, 'Add ally Top candidate').tap();
    await button(page, 'Remove Garen').tap();
    await button(page, 'Cancel').tap();
    await expect(button(page, 'Pick Garen Top ally')).toHaveAttribute('aria-pressed', 'true');
    await button(page, 'Analyze').tap();
    await settled(page);
    await expect(page.locator('.insightTable')).toBeVisible();
    expect(
      await page.locator('.insights .analysis-table-wrap').evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  });
});

test('seed validation is local and snapshot changes evict both computed views', async ({ page }) => {
  const server = await searchTeam(page);
  await button(page, 'Simulation settings').click();
  await page.getByLabel('Simulation seed').fill('-1');
  await expect(button(page, 'Apply')).toBeDisabled();
  await page.keyboard.press('Escape');
  await button(page, 'Find best compositions').click();
  await button(page, 'View details').first().click();
  await settled(page);
  await button(page, 'Set as reference').click();
  await button(page, '← Back to recommendations').click();
  await button(page, 'Restore reference').click();
  await settled(page);
  await expect(page.locator('.inspect .pics img')).toHaveCount(5);
  await expect(page.locator('.tile-selected')).toHaveCount(0);
  server.sid = 'd'.repeat(64);
  await button(page, 'Refresh data').click();
  await expect(page.locator('.rankTable')).toHaveCount(0);
  await expect(page.locator('.analysis-metrics')).toHaveCount(0);
  await expect(page.locator('.inspect')).toHaveCount(0);
});

// Hold real worker updates so even a very fast enumeration can be inspected
// while a tier is pending. Release the messages in their original order.
async function partialRanking(page: Page) {
  await page.addInitScript(() => {
    const Base = Worker;
    window.Worker = class extends Base {
      constructor(...args: ConstructorParameters<typeof Base>) {
        super(...args);
        let first = true;
        this.addEventListener('message', (event) => {
          if (event.data.type !== 'search-result') return;
          if (first) {
            first = false;
            return;
          }
          event.stopImmediatePropagation();
          window.addEventListener('release-tier', () => this.onmessage?.call(this, event), { once: true });
          if (event.data.result.complete) document.body.dataset.held = 'true';
        });
      }
    };
  });
  const server = await searchTeam(page);
  await button(page, 'Find best compositions').click();
  await expect(page.locator('.rankTable tbody tr')).toHaveCount(5);
  await expect(page.locator('body')).toHaveAttribute('data-held', 'true');
  return server;
}

test('an exact ranking keeps the requested tier, local sort and mode on late updates', async ({ page }) => {
  await partialRanking(page);
  const mode = page.getByLabel('Recommendation diversity');
  const rows = page.locator('.rankTable tbody tr');
  await mode.selectOption('high');
  await mode.selectOption('overall');
  await button(page, 'Sort by Worst 10% average').press('Enter');
  const ranks = () =>
    rows.evaluateAll((rs) => rs.map((r) => Number(r.querySelector('td')!.firstChild!.textContent)).sort((a, b) => a - b));
  expect(await ranks()).toEqual([1, 2, 3, 4, 5]);
  await button(page, 'Show more').press('Enter');
  await expect(page.getByText('Preparing 25 results…')).toBeVisible();
  await expect(rows).toHaveCount(5);
  await page.evaluate(() => window.dispatchEvent(new Event('release-tier')));
  await expect(rows).toHaveCount(25);
  expect(await ranks()).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
  await expect(page.locator('.rankTable th').nth(7)).toHaveAttribute('aria-sort', 'descending');
  await expect(mode).toHaveValue('overall');
  await button(page, 'Show more').click();
  await expect(rows).toHaveCount(32);
  await mode.selectOption('balanced');
  await expect(rows).toHaveCount(5);
  await mode.selectOption('high');
  await expect(rows.first()).toBeVisible();
});

test('opening a lineup early retains the ranking and its selected diversity', async ({ page }) => {
  await partialRanking(page);
  const mode = page.getByLabel('Recommendation diversity');
  await mode.selectOption('balanced');
  await button(page, 'View details').first().click();
  await page.evaluate(() => window.dispatchEvent(new Event('release-tier')));
  await settled(page);
  await button(page, '← Back to recommendations').click();
  await expect(mode).toHaveValue('balanced');
  await expect(page.locator('.rankTable tbody tr')).toHaveCount(5);
});

test('refresh evicts an incomplete ranking and discards late tiers', async ({ page }) => {
  const server = await partialRanking(page);
  server.sid = 'c'.repeat(64);
  await button(page, 'Refresh data').click();
  await page.evaluate(() => window.dispatchEvent(new Event('release-tier')));
  await expect(page.locator('.rankTable')).toHaveCount(0);
  await expect(button(page, 'Find best compositions')).toBeEnabled();
});

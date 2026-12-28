import { expect, test, type Locator, type Page } from '@playwright/test';
import { initialState } from '../../src/data/provider';
import type { Pair, Role, Team } from '../../src/domain/types';

function mirror(team: Team, side: 'blue' | 'red', xinWithTop = .68) {
  const s = initialState('local-player', 'Nico', 'tournament');
  s.phase = 'live';
  s.openDraft = true;
  s.side = side;
  const pick = (role: Role, championId: string) => ({ role, championId });
  const teammates = [pick('Top', '266'), pick('Mid', '1')];
  const opponents = [pick('Top', '13'), pick('Jungle', '107')];
  s.picks[team] = [...teammates, pick('Jungle', '28')];
  s.picks[team === 'ally' ? 'enemy' : 'ally'] = opponents;
  s.bans = { ally: ['157','238','517','84','45'], enemy: ['103','122','89','104','58'] };
  s.roleCatalogue!.entries = ['5', '64', '28', '59', '56', '254'].map((championId, i) =>
    ({championId, role:'Jungle', lanePercent:100, games:20000-i*1000, pickPercent:5}));
  s.dataset.pairs = [];
  // At n = k the two directed observations below recover the specified contribution.
  function interact(a: ReturnType<typeof pick>, b: ReturnType<typeof pick>, relation: Pair['relation'], value: number) {
    const pair = (x: typeof a, y: typeof b, delta2: number) => ({
      candidateChampionId:x.championId, candidateRole:x.role, otherChampionId:y.championId,
      otherRole:y.role, games:625, relation, delta2,
    });
    s.dataset.pairs.push(pair(a,b,2*value), pair(b,a,relation==='vs' ? -2*value : 2*value));
  }
  interact(teammates[0], teammates[1], 'with', -1.305);
  for (const [id, values] of Object.entries({
    '28': [-.45,-.13,-.57,-.245], '5': [xinWithTop,.17,.34,1.24], '64': [.13,-.08,-.45,.31],
  })) {
    const jungler = pick('Jungle', id);
    teammates.forEach((p,i) => interact(jungler, p, 'with', values[i]));
    opponents.forEach((p,i) => interact(jungler, p, 'vs', values[i+2]));
  }
  return {id:'inspection', slug:'inspection', name:"Nico's room", host_id:'local-player',version:0,state:s};
}

async function open(page: Page, room: ReturnType<typeof mirror>) {
  await page.goto('/');
  await page.evaluate(data => {
    localStorage.setItem('draftroom-demo', JSON.stringify(data));
    localStorage.setItem('draftroom-current', data.slug);
  }, room);
  await page.goto('/rooms/inspection/draft');
  await expect(page.locator('.draft-cell')).toHaveCount(10);
}

const white = 'rgb(237, 243, 250)';
const muted = 'rgb(159, 177, 200)';

async function checkPreviewColors(panel: Locator) {
  const values = panel.locator('.advantage-comparison b');
  await expect(values.first()).toHaveCSS('color', white);
  await expect(values.last()).toHaveCSS('color', white);
  await expect(panel.locator('.preview-delta')).toHaveCSS('color', 'rgb(180, 195, 213)');
}

async function checkAlignment(tip: Locator) {
  const centers = await tip.locator('.advantage-preview').evaluate(el => {
    const row = (selector: string) => Array.from(el.querySelectorAll(selector), item => {
      const box = item.getBoundingClientRect();
      return box.x + box.width / 2;
    });
    return [row('.preview-champion, .replacement-caption .preview-arrow'),
            row('.advantage-comparison b, .advantage-comparison .preview-arrow')];
  });
  expect(centers[0]).toHaveLength(3);
  for (let i = 0; i < 3; i++) expect(Math.abs(centers[0][i] - centers[1][i])).toBeLessThan(1);
  expect(await tip.locator('.advantage-comparison b, .preview-delta').evaluateAll(
    values => values.every(el => el.scrollWidth <= el.clientWidth)
  )).toBe(true);
}

for (const team of ['ally','enemy'] as const) {
  for (const side of ['blue','red'] as const) {
    test(`preview and selection keep the allied sign for ${team} on ${side} side`, async ({page}) => {
      await page.setViewportSize(side === 'blue' ? {width:1366,height:768} : {width:1920,height:1080});
      await open(page, mirror(team,side));
      for (const camp of ['ally', 'enemy']) {
        const summary = page.locator(`.${camp} .team-summary`);
        const blue = (camp === 'ally') === (side === 'blue');
        const color = blue ? 'rgb(130, 193, 255)' : 'rgb(255, 150, 160)';
        await expect(summary.locator('.score-title .ic')).toHaveCount(0);
        await expect(summary.locator('.score-title b')).toHaveCSS('color', color);
        await expect(summary.locator('.score-title span')).toHaveText(blue ? 'Blue Side' : 'Red Side');
        await expect(summary.locator('.score-title span')).toHaveCSS('color', color);
        await expect(summary.locator('.coverage button')).toHaveCSS('color', muted);
        await expect(summary.locator('.coverage button .ic')).toBeVisible();
        const offset = await summary.evaluate((el, edge: 'left' | 'right') => {
          const title = el.querySelector('.score-title b')!.getBoundingClientRect();
          const count = el.querySelector('.coverage button')!.getBoundingClientRect();
          return Math.abs(title[edge] - count[edge]);
        }, camp === 'ally' ? 'left' : 'right');
        expect(offset).toBeLessThanOrEqual(1);
      }
      const ally = team === 'ally';
      const current = ally ? '−0.12' : '+0.12', next = ally ? '+0.05' : '−0.05';
      const bar = page.locator('.team-advantage');
      const target = page.getByRole('button', {name:`Pick Xin Zhao Jungle ${team}`,exact:true});
      const tip = page.locator('.contribution-tooltip');
      await expect(bar.locator('.advantage-label b')).toHaveText(current);
      await target.focus();
      const label = tip.locator('.individual-score small');
      await expect(label).toHaveText('Individual score');
      await page.evaluate(() => document.fonts.ready);
      expect(await label.evaluate(el => {
        const text = document.createRange();
        text.selectNodeContents(el);
        return text.getClientRects().length;
      })).toBe(1);
      await expect(tip.locator('.individual-score b')).toHaveText('+0.27');
      const card = (await tip.boundingBox())!;
      const header = (await bar.boundingBox())!;
      expect(card.y).toBeGreaterThan(header.y + header.height);
      expect(card.y + card.height).toBeLessThanOrEqual(page.viewportSize()!.height);
      await expect(tip.locator('.coverage-note')).toHaveCount(0);
      await expect(tip.locator('.contribution-columns span')).toHaveText(
        ally ? ['Ally team / With','Enemy team / Against'] : ['Ally team / Against','Enemy team / With']
      );
      await expect(tip.locator('.contribution-footer')).toContainText('4 / 9 pairs');
      await expect(tip.locator('.replacement-caption')).toHaveText('Evelynn → Xin Zhao');
      const values = tip.locator('.advantage-comparison b');
      await expect(values).toHaveText([current,next]);
      await expect(tip.locator('.preview-delta')).toHaveText(ally ? '(+0.17)' : '(−0.17)');
      await checkAlignment(tip);
      await checkPreviewColors(tip);
      await expect(bar.locator('.advantage-label b')).toHaveText(current);
      await expect(bar.locator('.advantage-label b')).toHaveCSS('color', white);
      await target.press('Enter');
      await expect(bar.locator('.advantage-label b')).toHaveText(next);
      await expect(bar.locator('.advantage-label b')).toHaveCSS('color', white);
      await expect(page.locator(`.${team} .tile-selected[data-champion="5"] .tile-score`)).toHaveText('+0.27');
    });
  }
}

test('adding a champion uses the raw allied difference, including near zero', async ({page}) => {
  // With no jungler the current value is −0.058. The first preview gives +0.046,
  // so the change is +0.104, even though the two displayed numbers differ by 0.11.
  for (const [xinWithTop, next, delta] of [[.59, '+0.05', '(+0.10)'], [-1.8, '−0.06', '(+0.00)']] as const) {
    const room = mirror('ally','blue',xinWithTop);
    room.state.picks.ally = room.state.picks.ally.filter(p => p.role !== 'Jungle');
    await open(page, room);
    await page.getByRole('button', {name:'Pick Xin Zhao Jungle ally', exact:true}).focus();
    const preview = page.locator('.advantage-preview');
    await expect(preview.locator('.replacement-caption')).toHaveText('Add Xin Zhao to Jungle');
    await expect(preview.locator('.portrait')).toHaveCount(1);
    await expect(preview.locator('b')).toHaveText(['−0.06',next]);
    await expect(preview.locator('.preview-delta')).toHaveText(delta);
    await checkPreviewColors(preview);
  }
});

test('a missing calibration keeps both preview values unavailable', async ({page}) => {
  const room = mirror('ally','blue');
  delete room.state.shrinkage;
  room.state.players[0].role = 'Jungle';
  room.state.players[0].pool = ['5'];
  await open(page, room);
  await page.getByRole('button', {name:'Pick Xin Zhao Jungle ally', exact:true}).hover();
  const tip = page.locator('.contribution-tooltip');
  await expect(tip.locator('.individual-score b')).toHaveText('N/A');
  await expect(tip.locator('.advantage-comparison b')).toHaveText(['N/A','N/A']);
  await expect(tip.locator('.preview-delta')).toHaveCount(0);
  await expect(tip.locator('.coverage-note')).toContainText('Calibration unavailable');
  await expect(page.locator('.advantage-label b')).toHaveText('N/A');
});

test('legend explains both sources by mouse and keyboard without changing the draft', async ({page}) => {
  await open(page,mirror('ally','blue'));
  const tip = page.getByRole('tooltip');
  const best = page.getByRole('button',{name:'Best fit',exact:true});
  await best.hover();
  await expect(tip).toContainText('5% role share, 5,000 games');
  await page.keyboard.press('Escape');
  await expect(tip).toHaveCount(0);
  await best.focus();
  await expect(tip).toContainText('every revealed interaction');
  await page.keyboard.press('Tab');
  await expect(tip).toContainText('fewer than five options');
  await page.keyboard.press('Escape');
  await expect(tip).toHaveCount(0);
});

test.describe('touch controls', () => {
  test.use({ hasTouch:true, viewport:{width:390,height:844} });
  test('both pick counters still open coverage on mobile', async ({page}) => {
    await open(page,mirror('enemy','red'));
    for (const camp of ['ally','enemy']) {
      const summary = page.locator(`.${camp} .team-summary`);
      await expect(summary.locator('.score-title span')).toBeHidden();
      const counter = summary.locator('.coverage button');
      await counter.tap();
      await expect(summary.locator('.coverage .board-flyout')).toContainText('interaction directions');
      await expect(counter).toHaveAttribute('aria-expanded','true');
      await counter.tap();
      await expect(counter).toHaveAttribute('aria-expanded','false');
    }
  });
  test('tap to read, switch or dismiss', async ({page}) => {
    await open(page,mirror('enemy','red'));
    const tip=page.getByRole('tooltip');
    const popular=page.getByRole('button',{name:'Popular fallback',exact:true});
    await page.getByRole('button',{name:'Best fit',exact:true}).tap();
    await expect(tip).toContainText('top three');
    await popular.tap();
    await expect(tip).toHaveCount(1);
    await expect(tip).toContainText('fewer than five');
    await popular.tap();
    await expect(tip).toHaveCount(0);
  });
});

test('long names and missing pairs fit beside the expanded pool, even on a narrow board', async ({page}) => {
  const room = mirror('ally','blue');
  const s = room.state;
  s.lineupTeams = {ally:{id:'long',name:'A particularly long team name for this test'}};
  s.picks.ally.find(p => p.role === 'Jungle')!.championId = '20';
  s.players[0].role = 'Jungle';
  s.players[0].pool = ['136','888','4','64','59','113','54','120','5','60','106','254'];
  for (const viewport of [{width:1920,height:1080},{width:1366,height:768},{width:800,height:720}]) {
    await page.setViewportSize(viewport);
    await open(page, room);
    const summary = page.locator('.ally .team-summary');
    await expect(summary.locator('.score-title b')).toHaveText(s.lineupTeams.ally!.name);
    await expect(summary.locator('.score-title span')).toHaveText('Allies');
    await expect(summary.locator('.score-title span')).toHaveCSS('color', muted);
    await expect(summary.locator('.coverage button')).toContainText('3/5 picks');
    await page.locator('.ally[data-drop-role=Jungle] .pool-more').click();
    const grid = page.locator('.pool-grid');
    const tip = page.locator('.contribution-tooltip');
    await grid.locator('[data-champion="136"]').hover();
    await expect(tip.locator('.replacement-caption')).toHaveText('Nunu & Willump → Aurelion Sol');
    const name = tip.locator('.preview-champion span').first();
    await expect(name).toHaveCSS('text-overflow','ellipsis');
    expect(await name.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
    await checkAlignment(tip);
    await expect(tip.locator('.coverage-note')).toContainText('N/A');
    await expect(tip.locator('.contribution-footer')).toContainText('0 / 9 pairs');
    const g = (await grid.boundingBox())!;
    const t = (await tip.boundingBox())!;
    expect(t.x).toBeGreaterThanOrEqual(g.x+g.width);
    expect(t.x+t.width).toBeLessThanOrEqual(viewport.width);
    expect(t.y).toBeGreaterThanOrEqual(0);
    expect(t.y+t.height).toBeLessThanOrEqual(viewport.height);
    expect(await tip.evaluate(el => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.keyboard.press('Escape');
  }
});

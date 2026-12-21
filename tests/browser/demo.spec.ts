import {decide} from './confirm';
import { createGuestRoom } from './create-room';
import {selectMode} from './lobby-mode';
import { test, expect, type Page } from "@playwright/test";
async function openDemo(page: Page) {
  await page.goto("/");
  await createGuestRoom(page, "Nico");
  await page.evaluate(()=>{const r=JSON.parse(localStorage.getItem('draftroom-demo')!);delete r.state.draftMode;delete r.state.openDraft;localStorage.setItem('draftroom-demo',JSON.stringify(r));});await page.reload();
  await expect(page).toHaveURL(/\/rooms\/nicos-room\/setup$/);
}
async function addPool(page: Page, names: string[]) {
  await page.getByRole("button", { name: "Add champion to Top pool" }).click();
  // Exercise the full catalogue, including champions absent from demo role metadata.
  await page.getByRole('button',{name:'Filter Top',exact:true}).click();
  for (const name of names) {
    await page.getByRole("textbox", { name: "Search champions" }).fill(name);
    await page.getByRole("button", { name, exact: true }).click();
    await expect(
      page.getByRole("button", { name, exact: true }),
    ).toHaveAttribute("aria-pressed","true");
  }
  await page.getByRole("button", { name: "Close", exact: true }).click();
}
async function addAndPick(page:Page,role:string,team:string,name:string){
 await page.getByRole('region',{name:`${role} ${team} picks`,exact:true}).locator('.primary-pick button').first().click();
 await page.getByRole('textbox',{name:'Search champions'}).fill(name);await page.getByRole('button',{name,exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await expect(page.getByRole('region',{name:`${role} ${team} picks`,exact:true}).getByRole('button',{name:`Pick ${name} ${role} ${team}`,exact:true})).toHaveAttribute('aria-pressed','true');
}
test("named rooms, host badge, direct joining and the current 173-champion catalogue", async ({
  page,
}) => {
  await openDemo(page);
  await expect(
    page.getByRole("heading", { name: "Nico's room", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Nico's room | Lobby");
  await expect(page.locator(".session > .host-badge")).toBeVisible();
  for (const name of [
    "Ready",
    "Not ready",
    "End room",

    "Available",
    "My role",
  ])
    await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("Riot Data Dragon");
  await expect(page.getByRole("heading", { name: "Draft board" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("button", { name: "Start draft" })).toBeEnabled();
  const top = page.getByRole("group", { name: "Top role" });
  await top.getByRole("button", { name: "Join", exact: true }).click();
  await expect(top.locator(".pool-tile")).toHaveCount(0);
  await expect(top).toHaveCSS("border-top-width", "1px");
  await expect(top).toHaveClass(/mine/);
  await page.getByRole("button",{name:"1 participant"}).click();
  const participants = page.getByRole("region", { name: "Room participants" });
  await expect(participants).toContainText("1/10");
  await expect(participants).toContainText("Top");
  await page.keyboard.press("Escape");
  await addPool(page, ["Zaahen", "Renekton", "Camille"]);
  await expect(top.locator(".pool-tile")).toHaveCount(3);
  await expect
    .poll(() =>
      top
        .locator(".pool-tile img")
        .first()
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThanOrEqual(64);
  const size = await top.locator(".pool-tile").first().boundingBox(),
    add = await page
      .getByRole("button", { name: "Add champion to Top pool" })
      .boundingBox();
  expect(size!.width).toBeGreaterThanOrEqual(38);
  expect(add!.width).toBeGreaterThanOrEqual(27);
  await top.locator(".pool-tile").first().hover();
  await top
    .getByRole("button", { name: "Remove Zaahen from Top pool" })
    .click();
  await expect(top.locator(".pool-tile")).toHaveCount(2);
  await page.screenshot({
    path: "test-results/preparation-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: "test-results/preparation-mobile.png",
    fullPage: true,
  });
});
test("host starts immediately with no assigned role or selected champions", async ({
  page,
}) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Start draft" }).click();
  await expect(page).toHaveURL(/\/rooms\/nicos-room\/draft$/);
  await expect(
    page.getByRole("heading", { name: "Draft board" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Nico's room" }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Nico's room | Draft");
});
test("full-width draft integrates pool candidates, score overlays and disabled picked or banned champions", async ({
  page,
}) => {
  await page.setViewportSize({width:1440,height:1360});
  await openDemo(page);
  await page
    .getByRole("group", { name: "Top role" })
    .getByRole("button", { name: "Join", exact: true })
    .click();
  await addPool(page, ["Renekton", "Darius", "Camille"]);
  await selectMode(page,'open');
  await page.getByRole("button", { name: "Start draft" }).click();
  const top = page.getByRole("region", { name: "Top ally picks" });
  await expect(
    top.getByRole("button", { name: "Pick Renekton Top ally", exact: true }),
  ).toBeVisible();
  await expect(top.locator('[data-champion="58"] .tile-score')).toContainText(
    "+0.00",
  );
  await expect(
    page.getByRole("heading", { name: "Recommendations" }),
  ).toHaveCount(0);
  await expect(page.locator(".rankings")).toHaveCount(0);
  await expect(page.getByText("Unassigned role", { exact: true })).toHaveCount(
    0,
  );
  const heading = await page
      .getByRole("heading", { name: "Draft board" })
      .boundingBox(),
    bans = await page
      .getByRole("region", { name: "Bans", exact: true })
      .boundingBox(),
    row = await page.locator(".board-row").first().boundingBox(),
    board = await page.locator(".integrated-board").boundingBox();
  expect(bans!.y).toBeGreaterThan(heading!.y);
  expect(bans!.y).toBeLessThan(row!.y);
  expect(board!.width).toBeGreaterThan(1100);
  await addAndPick(page,'Bottom','enemy','Jhin');
  await page.getByRole('region',{name:'Bottom enemy picks'}).locator('[data-champion="202"]').dragTo(page.getByRole('region',{name:'Jungle enemy picks'}));
  await addAndPick(page,'Bottom','enemy','Caitlyn');
  await expect(
    top.locator('[data-champion="164"] .tile-score'),
  ).not.toContainText("N/A");
  await top
    .getByRole("button", { name: "Pick Renekton Top ally", exact: true })
    .click();
  await expect(
    top.getByRole("button", { name: "Pick Renekton Top ally", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    top.locator('[data-champion="58"] .tile-score'),
  ).not.toContainText("N/A");
  await page.getByRole("button", { name: "Ban 1 ally", exact: true }).click();
  await page.getByRole("textbox", { name: "Search champions" }).fill("Darius");
  await page.getByRole("button", { name: "Darius", exact: true }).click();
  await expect(
    top.getByRole("button", { name: "Pick Darius Top ally", exact: true }),
  ).toBeDisabled();
  await expect(top.locator('[data-champion="122"]')).toHaveClass(
    /tile-unavailable/,
  );
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  const remove = page.getByLabel("Remove ban Darius");
  await page.mouse.move(0, 0);
  const ban = page.getByRole("button", { name: "Ban 1 ally", exact: true });
  await ban.focus();
  await page.keyboard.press("Tab");
  await expect(remove).toBeFocused();
  await expect(remove).toHaveCSS("opacity", "1");
  await remove.blur();
  await expect(remove).toHaveCSS("opacity", "0");
  await ban.hover();
  await expect(remove).toHaveCSS("opacity", "1");
  await remove.click();
  await expect(
    top.getByRole("button", { name: "Pick Darius Top ally", exact: true }),
  ).toBeEnabled();
  await addAndPick(page,'Top','enemy','Darius');
  await expect(
    top.getByRole("button", { name: "Pick Darius Top ally", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Remove Darius enemy", exact: true })
    .click();
  await expect(
    top.getByRole("button", { name: "Pick Darius Top ally", exact: true }),
  ).toBeEnabled();
  await top.locator('[data-champion="58"]').hover();
  await expect(page.getByRole('tooltip')).toContainText('pairs');
  await expect(page.getByRole('tooltip').getByLabel(/Against Bottom Caitlyn/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('region',{name:'Jungle enemy picks'}).locator('[data-champion="202"]')).toBeVisible();
  await expect(page.getByRole('region',{name:'Bottom enemy picks'}).locator('[data-champion="51"]')).toBeVisible();
  await expect(
    top.getByRole("button", { name: "Pick Renekton Top ally", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({
    path: "test-results/draft-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    top.getByRole("button", { name: "Pick Renekton Top ally", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: "test-results/draft-mobile.png",
    fullPage: true,
  });
});
test("Leave room clears the room and does not restore it after reloading", async ({
  page,
}) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Leave room", exact: true }).click(); await decide(page, 'Cancel');
  await expect(
    page.getByRole("heading", { name: "Nico's room" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Leave room", exact: true }).click(); await decide(page, 'Leave room');
  await expect(page).toHaveURL("http://127.0.0.1:5173/");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Create room" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("draftroom-current")),
  ).toBeNull();
  expect(
    await page.evaluate(() => localStorage.getItem("draftroom-demo")),
  ).toBeNull();
});
test("role swap stays by the identity and an incoming popup closes after five seconds without swapping roles", async ({
  page,
}) => {
  await openDemo(page);
  await page
    .getByRole("group", { name: "Top role" })
    .getByRole("button", { name: "Join", exact: true })
    .click();
  await page.evaluate(() => {
    const r = JSON.parse(localStorage.getItem("draftroom-demo")!);
    r.state.players.push({
      id: "peer",
      name: "Alex",
      role: "ADC",
      pool: ["202"],
    });
    r.version++;
    localStorage.setItem("draftroom-demo", JSON.stringify(r));
  });
  await page.reload();
  const bottom = page.getByRole("group", { name: "Bottom role" }),
    overlay = bottom.getByRole("button", { name: "Swap role with Alex" });
  await expect(overlay).toBeVisible();
  await bottom.hover();
  await expect(overlay).toHaveCSS("opacity", "1");
  await page.screenshot({
    path: "test-results/swap-hover.png",
    fullPage: true,
  });
  await page.clock.install();
  await page.evaluate(() => {
    const r = JSON.parse(localStorage.getItem("draftroom-demo")!);
    localStorage.setItem(
      `draftroom-swaps-${r.id}`,
      JSON.stringify([
        {
          id: "test-swap",
          room_id: r.id,
          requester_id: "peer",
          target_id: "local-player",
          from_role: "ADC",
          to_role: "Top",
          created_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 5000).toISOString(),
        },
      ]),
    );
  });
  await page.reload();
  await expect(
    page.getByRole("dialog", { name: "Role swap request" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/swap-popup.png",
    fullPage: true,
  });
  const bar = page.getByRole("progressbar", {
    name: "Role swap time remaining",
  });
  const initial = Number(await bar.getAttribute("aria-valuenow"));
  await page.clock.fastForward(2000);
  expect(Number(await bar.getAttribute("aria-valuenow"))).toBeLessThan(initial);
  await page.clock.fastForward(3100);
  await expect(
    page.getByRole("dialog", { name: "Role swap request" }),
  ).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Top role" })).toContainText(
    "Nico",
  );
  await expect(page.getByRole("group", { name: "Bottom role" })).toContainText(
    "Alex",
  );
});

test("requester also sees a popup with a draining timer and the other player’s name", async ({
  page,
}) => {
  await openDemo(page);
  await page
    .getByRole("group", { name: "Top role" })
    .getByRole("button", { name: "Join", exact: true })
    .click();
  await page.clock.install();
  await page.evaluate(() => {
    const r = JSON.parse(localStorage.getItem("draftroom-demo")!);
    r.state.players.push({
      id: "peer",
      name: "Mathis",
      role: "Mid",
      pool: ["103"],
    });
    r.version++;
    localStorage.setItem("draftroom-demo", JSON.stringify(r));
    localStorage.setItem(
      `draftroom-swaps-${r.id}`,
      JSON.stringify([
        {
          id: "outgoing-test",
          room_id: r.id,
          requester_id: "local-player",
          target_id: "peer",
          from_role: "Top",
          to_role: "Mid",
          created_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 5000).toISOString(),
        },
      ]),
    );
  });
  await page.reload();
  const dialog = page.getByRole("dialog", { name: "Role swap pending" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Mathis");
  await expect(
    dialog.getByRole("button", { name: "Cancel", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Accept", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole('button',{name:'2 participants'})).toBeVisible();
  await expect(page.getByRole('group',{name:'Mid role'})).toContainText('Mathis');
  await expect(page.getByRole('group',{name:'Top role'})).toContainText('Nico');
  const bar = dialog.getByRole("progressbar");
  const start = Number(await bar.getAttribute("aria-valuenow"));
  await page.clock.fastForward(2500);
  expect(Number(await bar.getAttribute("aria-valuenow"))).toBeLessThan(start);
  await page.screenshot({
    path: "test-results/swap-outgoing.png",
    fullPage: true,
  });
  await page.clock.fastForward(2600);
  await expect(dialog).toHaveCount(0);
});

test('unoccupied ally and enemy seats keep multiple candidates independently of their selected pick',async({page})=>{
 await openDemo(page);await page.getByRole('button',{name:'Start draft'}).click();
 for(const [role,team,first,second] of [['Jungle','ally','Akshan','Elise'],['Top','enemy','Darius','Camille']]){
  const cell=page.getByRole('region',{name:`${role} ${team} picks`,exact:true});
  await page.getByRole('button',{name:`Add ${role}${team==='enemy'?' enemy':''} candidates`,exact:true}).click();
  await expect(page.getByRole('button',{name:`Filter ${role}`,exact:true})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:`Filter ${role}`,exact:true}).click();
  for(const name of [first,second]){await page.getByRole('textbox',{name:'Search champions'}).fill(name);await page.getByRole('button',{name,exact:true}).click();}
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await expect(cell.locator('.tile-selected')).toHaveCount(0);await expect(cell.locator('.draft-champion-tile')).toHaveCount(2);await expect(cell.locator('.board-add')).toHaveCount(1);
  await cell.getByRole('button',{name:`Pick ${first} ${role} ${team}`,exact:true}).click();
  await expect(cell.locator('.tile-selected')).toHaveCount(1);
  await cell.getByRole('button',{name:`Pick ${second} ${role} ${team}`,exact:true}).click();
  await expect(cell.getByRole('button',{name:`Pick ${second} ${role} ${team}`,exact:true})).toHaveAttribute('aria-pressed','true');
  await cell.locator('.remove-pick').click();
  await expect(cell.locator('.tile-selected')).toHaveCount(0);await expect(cell.locator('.draft-champion-tile')).toHaveCount(2);
 }
});
test("represented allies edit candidates separately from their picks", async ({
  page,
}) => {
  await openDemo(page);
  await page
    .getByRole("group", { name: "Top role" })
    .getByRole("button", { name: "Join", exact: true })
    .click();
  await addPool(page, ["Renekton", "Camille"]);
  await page.getByRole("button", { name: "Start draft" }).click();
  const cell = page.getByRole("region", { name: "Top ally picks" });
  await cell
    .getByRole("button", { name: "Add Top candidates", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Search champions" }).fill("Darius");
  await page.getByRole("button", { name: "Darius", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Darius", exact: true }),
  ).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(cell.locator(".tile-selected")).toHaveCount(0);
  await cell.getByRole("button", { name: "Pick Darius Top ally", exact: true }).click();
  await expect(cell.locator(".tile-selected")).toHaveAttribute("data-champion","122");
  await expect(
    cell.getByRole("button", { name: "Pick Darius Top ally", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await cell
    .getByRole("button", { name: "Pick Renekton Top ally", exact: true })
    .click();
  await expect(cell.locator(".tile-selected")).toHaveAttribute(
    "data-champion",
    "58",
  );
  await cell
    .getByRole("button", { name: "Add Top candidates", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Search champions" }).fill("Aatrox");
  await page.getByRole('button',{name:'Filter Top',exact:true}).click();
  await page.getByRole("button", { name: "Aatrox", exact: true }).click();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(
    cell.getByRole("button", { name: "Pick Renekton Top ally", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await cell
    .getByRole("button", { name: "Pick Camille Top ally", exact: true })
    .click();
  await expect(cell.locator(".tile-selected")).toHaveAttribute(
    "data-champion",
    "164",
  );
  await expect(
    cell.getByRole("button", { name: "Pick Renekton Top ally", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await cell.locator(".remove-pick").click();
  await expect(cell.locator(".tile-selected")).toHaveCount(0);
  await expect(
    cell.getByRole("button", { name: "Pick Camille Top ally", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("draftroom-demo")!).state.picks.ally,
    ),
  ).toEqual([]);
  await page.reload();
  await expect(
    cell.getByRole("button", { name: "Pick Darius Top ally", exact: true }),
  ).toBeVisible();
  await expect(
    cell.getByRole("button", { name: "Pick Aatrox Top ally", exact: true }),
  ).toBeVisible();
  await expect(cell.locator(".tile-selected")).toHaveCount(0);
  await expect(cell.locator(".identity-name")).toHaveText("Nico");
  await cell
    .getByRole("button", { name: "Pick Darius Top ally", exact: true })
    .click();
  await page.screenshot({
    path: "test-results/draft-candidates-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: "test-results/draft-candidates-mobile.png",
    fullPage: true,
  });
});

test('room expiration closes the picker, clears the saved room and allows a new room', async ({page}) => {
  await page.clock.install();
  await openDemo(page);
  await page.getByRole('group', {name:'Top role',exact:true}).getByRole('button', {name:'Join',exact:true}).click();
  await page.getByRole('button', {name:'Add champion to Top pool'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.evaluate(() => localStorage.removeItem('draftroom-demo'));
  await page.clock.fastForward(20_001);
  await expect(page.getByRole('alert')).toContainText('This room has expired');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL('/');
  expect(await page.evaluate(() => localStorage.getItem('draftroom-current'))).toBeNull();
  await createGuestRoom(page, 'New host');await page.evaluate(()=>{const r=JSON.parse(localStorage.getItem('draftroom-demo')!);delete r.state.draftMode;delete r.state.openDraft;localStorage.setItem('draftroom-demo',JSON.stringify(r));});await page.reload();
  await expect(page.getByRole('heading',{name:"New host's room",exact:true})).toBeVisible();
});

test('an expired saved room returns to the creation form after reload', async ({page}) => {
  await openDemo(page);
  await page.evaluate(() => {
    localStorage.removeItem('draftroom-demo');
    history.replaceState(null, '', location.pathname + '#test-invitation');
  });
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('This room has expired');
  await expect(page.getByRole('button',{name:'Create room',exact:true})).toBeVisible();
  await expect(page).toHaveURL('/');
});

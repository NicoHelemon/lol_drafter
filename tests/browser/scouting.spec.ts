import {test,expect,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {ROLES,type Role} from '../../src/domain/types';
import {newScoutPlayer,newScoutTeam} from '../../src/lib/scouting';
async function open(page:Page){await page.goto('/');await page.getByRole('button',{name:'Players & teams',exact:true}).click();await expect(page.getByRole('dialog',{name:'Players and teams'})).toBeVisible();}
test('creates player ranks and role pools, creates a complete team, and imports searchable snapshots into both sides',async({page})=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1600,height:1100});await open(page);
 await page.getByRole('button',{name:'New player',exact:true}).click();await page.getByLabel('Player name',{exact:true}).fill('Mathis');
 await page.getByLabel('Rank',{exact:true}).selectOption('Diamond III');
 await page.getByRole('textbox',{name:'Search champions'}).fill('Darius');await page.getByRole('button',{name:'Darius',exact:true}).click();
 await page.getByRole('button',{name:'Save player',exact:true}).click();
 await expect(page.locator('.library-results')).toContainText('Mathis');await expect(page.locator('.library-results')).toContainText('Diamond III');
 mkdirSync('test-results/scouting',{recursive:true});await page.screenshot({path:'test-results/scouting/library.png',fullPage:true});
 await page.getByRole('button',{name:'Close library',exact:true}).click();
 // Seed the four other independent profiles to keep the test focused on the team/import flow.
 await page.evaluate(()=>{const l=JSON.parse(localStorage.getItem('draftroom-scout-library')!);for(const [i,role] of ['Jungle','Mid','ADC','Support'].entries())l.players.push({id:crypto.randomUUID(),name:'Scout '+role,main_role:role,rank:null,role_pools:{Top:[],Jungle:['64'],Mid:['103'],ADC:['202'],Support:['89']},version:1});localStorage.setItem('draftroom-scout-library',JSON.stringify(l));});
 await page.getByRole('button',{name:'Players & teams',exact:true}).click();await page.getByRole('tab',{name:/Teams/}).click();await page.getByRole('button',{name:'New team',exact:true}).click();
 await page.getByLabel('Team name',{exact:true}).fill('Polylan');
 await expect(page.getByRole('button',{name:'Save team',exact:true})).toBeDisabled();
 for(const r of ROLES){const name=r==='Top'?'Mathis':'Scout '+r;await page.getByLabel(`${r==='ADC'?'Bottom':r} team player`,{exact:true}).selectOption({label:r==='Top'?'Mathis · Top · Diamond III':`${name} · ${r==='ADC'?'Bottom':r}`});}
 await page.getByRole('button',{name:'Save team',exact:true}).click();await expect(page.locator('.library-results')).toContainText('Polylan');await page.getByRole('button',{name:'Close library',exact:true}).click();
 await page.getByPlaceholder('Your name').fill('Coach');await page.getByRole('button',{name:'Tournament draft',exact:true}).click();await page.getByRole('button',{name:/Open local demo/}).click();
 await page.getByRole('button',{name:'Import ally team',exact:true}).click();await expect(page.locator('.import-results')).toContainText('Polylan');
 await page.getByRole('textbox',{name:'Search teams',exact:true}).fill('Mathis');await page.getByRole('button',{name:/Polylan/}).click();
 await expect(page.getByRole('group',{name:'Top role',exact:true})).toContainText('Mathis');await expect(page.getByRole('group',{name:'Top role',exact:true})).toContainText('Diamond III');
 await page.getByRole('button',{name:'Import Top enemy player',exact:true}).click();await page.getByRole('textbox',{name:'Search players',exact:true}).fill('math');await page.getByRole('button',{name:/Mathis/}).click();
 await expect(page.getByRole('group',{name:'Top enemy role',exact:true})).toContainText('Mathis');
 await page.getByRole('group',{name:'Top role',exact:true}).getByRole('button',{name:'Join',exact:true}).click();await expect(page.getByRole('group',{name:'Top role',exact:true}).locator('.pool-tile')).toHaveCount(1);
 await page.getByRole('region',{name:'Observers',exact:true}).getByRole('button',{name:'Join observers',exact:true}).click();await expect(page.getByRole('group',{name:'Top role',exact:true}).locator('.pool-tile')).toHaveCount(1);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('draftroom-demo')!).state.players.length)).toBe(1);
 mkdirSync('test-results/scouting',{recursive:true});await page.screenshot({path:'test-results/scouting/lobby.png',fullPage:true});
 await page.getByRole('button',{name:/Start draft/}).click();await expect(page.getByRole('region',{name:'Top ally picks',exact:true})).toContainText('Mathis');await expect(page.locator('.tile-selected')).toHaveCount(0);
 await page.getByRole('button',{name:'Open draft',exact:true}).click();await page.getByRole('button',{name:'Add Top candidates',exact:true}).click();await page.getByRole('textbox',{name:'Search champions'}).fill('Renekton');await page.getByRole('button',{name:'Renekton',exact:true}).click();await page.getByRole('button',{name:'Close',exact:true}).click();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('draftroom-scout-library')!).players.find((p:{name:string})=>p.name==='Mathis').role_pools.Top)).toEqual(['122']);
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('supports creating profiles inline from team positions and a separate sparse pool for each role',async({page})=>{
 await open(page);await page.getByRole('tab',{name:/Teams/}).click();await page.getByRole('button',{name:'New team',exact:true}).click();await page.getByLabel('Team name',{exact:true}).fill('New roster');
 await page.getByRole('button',{name:'New player',exact:true}).nth(2).click();await expect(page.getByLabel('Main role',{exact:true})).toHaveValue('Mid');await page.getByLabel('Player name',{exact:true}).fill('Flex');
 await page.getByRole('textbox',{name:'Search champions'}).fill('Ahri');await page.getByRole('button',{name:'Ahri',exact:true}).click();
 await page.getByRole('tab',{name:'Top 0',exact:true}).click();await page.getByRole('textbox',{name:'Search champions'}).fill('Garen');await page.getByRole('button',{name:'Garen',exact:true}).click();
 await page.getByRole('button',{name:'Save player',exact:true}).click();await expect(page.getByLabel('Team name',{exact:true})).toHaveValue('New roster');
 await expect(page.getByLabel('Mid team player',{exact:true})).not.toHaveValue('');
 const player=await page.evaluate(()=>JSON.parse(localStorage.getItem('draftroom-scout-library')!).players[0]);expect(player.role_pools.Mid).toEqual(['103']);expect(player.role_pools.Top).toEqual(['86']);
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

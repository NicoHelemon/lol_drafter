import {test,expect,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {ROLES} from '../../src/domain/types';
import {selectMode} from './lobby-mode';
const folder='test-results/library-redesign';
async function library(page:Page,tab:'Players'|'Teams'='Players'){await page.getByRole('button',{name:'Library',exact:true}).click();await page.getByRole('tab',{name:new RegExp('^'+tab)}).click();}
async function screenshot(page:Page,name:string){mkdirSync(folder,{recursive:true});await page.screenshot({path:folder+'/'+name+'.png',fullPage:true});}
async function seed(page:Page){await page.goto('/');await page.evaluate(()=>{const roles=['Top','Jungle','Mid','ADC','Support'];localStorage.setItem('draftroom-scout-library',JSON.stringify({players:roles.map((r,i)=>({id:`00000000-0000-4000-8000-00000000000${i+1}`,name:'John '+r,main_role:r,rank:i===0?'Diamond III':i===1?'Diamond I':i===2?'Gold IV':null,role_pools:{Top:['122'],Jungle:['64'],Mid:['103'],ADC:['202'],Support:['89']},version:1})),teams:[]}));});}
test('grids sort alphabetically, filter by tier and main role, and open a full-width editor',async({page})=>{
 await seed(page);await library(page);await expect(page.locator('.library-grid .player-card')).toHaveCount(5);await expect(page.locator('.player-card').first()).toContainText('John ADC');
 await page.getByLabel('Filter rank',{exact:true}).selectOption('Diamond');await expect(page.locator('.player-card')).toHaveCount(2);await page.getByLabel('Sort players',{exact:true}).selectOption('rank');await expect(page.locator('.player-card').first()).toContainText('John Jungle');
 await page.getByLabel('Filter main role',{exact:true}).selectOption('Top');await expect(page.locator('.player-card')).toHaveCount(1);await page.getByLabel('Filter rank',{exact:true}).selectOption('all');await page.getByLabel('Filter main role',{exact:true}).selectOption('all');await page.getByLabel('Sort players',{exact:true}).selectOption('role');await expect(page.locator('.player-card').first()).toContainText('John Top');
 await screenshot(page,'players');await page.getByRole('button',{name:'Edit player John Top',exact:true}).click();await expect(page.locator('.library-grid')).toBeHidden();await expect(page.getByLabel('Player name',{exact:true})).toHaveValue('John Top');await expect(page.locator('.library-editor .rank-badge img')).toHaveAttribute('src','/ranks/diamond.png');
 await page.getByRole('tab',{name:/^Players/}).click();await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await screenshot(page,'players-mobile');
});
test('team autocomplete suggests dynamically and imports replace immediately without dialogs or changing stored profiles',async({page})=>{
 test.setTimeout(120000);await seed(page);await library(page,'Teams');await page.getByRole('button',{name:'Create your first team',exact:true}).click();await expect(page.locator('.library-grid')).toBeHidden();await page.getByLabel('Team name',{exact:true}).fill('Polylan');
 for(const r of ROLES){const label=r==='ADC'?'Bottom':r;await page.getByRole('tab',{name:new RegExp('^'+label+' ')}).click();const input=page.getByRole('combobox',{name:`${label} team player`,exact:true});await input.fill('Joh');await expect(page.getByRole('listbox',{name:`${label} player suggestions`})).toBeVisible();await page.getByRole('option',{name:'John '+r,exact:true}).click();await expect(input).toHaveValue('John '+r);}
 await screenshot(page,'team-editor');await page.getByRole('button',{name:'Save team',exact:true}).click();await expect(page.getByRole('button',{name:'Edit team Polylan',exact:true})).toBeVisible();await page.getByRole('button',{name:'Close library',exact:true}).click();
 await page.getByPlaceholder('Your name').fill('Coach');await expect(page.getByRole('button',{name:'Tournament draft',exact:true})).toHaveCount(0);await page.getByRole('button',{name:/Create room/}).click();await selectMode(page,'open');
 let dialogs=0;page.on('dialog',async d=>{dialogs++;expect(d.message()).toMatch(/Back to lobby/);await d.accept();});
 await page.getByRole('button',{name:'Import ally team',exact:true}).click();await page.getByRole('textbox',{name:'Search teams',exact:true}).fill('John');await page.getByRole('button',{name:/Polylan/}).click();
 const top=page.getByRole('group',{name:'Top role',exact:true});await expect(top).toContainText('John Top');await expect(top.locator('.pool-tile')).toHaveCount(1);
 await page.getByRole('button',{name:'Import Top ally player',exact:true}).click();await page.getByRole('button',{name:/John Top/}).click();await expect(page.getByRole('dialog',{name:'Import player'})).toHaveCount(0);
 await page.getByRole('button',{name:'Remove Top ally profile',exact:true}).click();await expect(top).not.toContainText('John Top');await page.getByRole('button',{name:'Import Top ally player',exact:true}).click();await page.getByRole('button',{name:/John Top/}).click();
 await top.getByRole('button',{name:'Join',exact:true}).click();await expect(top).not.toContainText('John Top');await expect(top.locator('.pool-tile')).toHaveCount(0);await page.getByRole('button',{name:'Import Top ally player',exact:true}).click();await page.getByRole('button',{name:/John Top/}).click();await expect(page.getByRole('region',{name:'Lobby observers',exact:true})).toContainText('Coach');await expect(top.locator('.seat-name')).toHaveCount(0);await expect(top.locator('.pool-tile')).toHaveCount(1);
 await screenshot(page,'open-lobby');await page.getByRole('button',{name:'Start draft',exact:false}).click();await expect(page.getByRole('region',{name:'Screenshot import',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Open draft',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Add Top candidates',exact:true}).click();await page.getByRole('textbox',{name:'Search champions'}).fill('Renekton');await page.getByRole('button',{name:'Renekton',exact:true}).click();await page.getByRole('button',{name:'Close',exact:true}).click();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('draftroom-scout-library')!).players[0].role_pools.Top)).toEqual(['122']);
 await page.getByRole('button',{name:'Back to lobby',exact:true}).click();await expect(top).toContainText('John Top');await expect(top.locator('.pool-tile')).toHaveCount(2);expect(dialogs).toBe(1);
 await selectMode(page,'ranked');await expect(page.getByRole('button',{name:'Import enemy team',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Start draft',exact:false}).click();await expect(page.getByRole('region',{name:'Screenshot import',exact:true})).toHaveCount(0);
});
test('team editor has five simultaneous positions and one search with contextual creation, and protects unsaved edits on tab changes',async({page})=>{
 await seed(page);await library(page,'Teams');await page.getByRole('button',{name:'Create your first team',exact:true}).click();await page.getByLabel('Team name',{exact:true}).fill('New roster');
 await expect(page.getByRole('tablist',{name:'Team positions'}).getByRole('tab')).toHaveCount(5);await expect(page.getByRole('combobox')).toHaveCount(1);await expect(page.getByRole('button',{name:'Create player',exact:true})).toHaveCount(1);await expect(page.getByRole('button',{name:'Save team',exact:true})).toBeDisabled();
 await page.getByRole('tab',{name:/^Mid /}).click();await page.getByRole('combobox',{name:'Mid team player',exact:true}).fill('Joh');await page.getByRole('option',{name:'John Mid',exact:true}).click();await expect(page.getByRole('tab',{name:/^Mid /})).toContainText('John Mid');
 const tabs=await page.getByRole('tablist',{name:'Team positions'}).getByRole('tab').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top));expect(new Set(tabs).size).toBe(5);
 page.once('dialog',d=>d.dismiss());await page.getByRole('tab',{name:/^Players/}).click();await expect(page.getByLabel('Team name',{exact:true})).toHaveValue('New roster');
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await screenshot(page,'team-mobile');
 page.once('dialog',d=>d.accept());await page.getByRole('tab',{name:/^Players/}).click();await expect(page.locator('.player-card')).toHaveCount(5);
});
test('home cards share styling and the lobby mode has a visible explanation',async({page})=>{
 await page.goto('/');const cards=page.locator('.home-navigation-card');await expect(cards).toHaveCount(3);await expect(cards.first()).toHaveText('Create room →');await expect(cards.nth(1)).toHaveText('Library →');await expect(cards.last()).toHaveText('Analyze composition →');await expect(page.locator('.home-menu .primary')).toHaveCount(0);await page.getByPlaceholder('Your name').fill('Coach');await cards.first().click();
 await expect(page.getByRole('radiogroup',{name:'Draft mode'})).toBeVisible();
 await expect(page.locator('#chosen-mode-description')).toContainText('in any order');
 await screenshot(page,'lobby-header');
});

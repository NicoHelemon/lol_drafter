import {swapFixture} from '../fixtures/swaps';
import {test,expect,type Page} from '@playwright/test';
import {initialState} from '../../src/data/provider';
import {DEMO_MODEL} from '../../src/domain/shrinkage';
import type {Dataset,Room} from '../../src/domain/types';
const host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222';
const a='a'.repeat(64),b='b'.repeat(64);
function fixture(phase:'setup'|'live'='live'){
 const make=(sid:string,date:string):Dataset=>({...initialState(host,'Host').dataset,id:sid,snapshotId:sid,fictional:false,source:'Lolalytics',importedAt:date,pairs:[]});
 const datasets={[a]:make(a,'2026-11-18T14:18:00Z'),[b]:make(b,'2026-11-19T14:48:00Z')};
 const s=initialState(host,'Host','ranked');s.phase=phase;s.openDraft=phase==='live';s.dataset=datasets[a];s.players=[{id:host,name:'Host',role:'Top',pool:['58']},{id:guest,name:'Guest',role:null,pool:[]}];
 if(phase==='live'){s.picks={ally:[{role:'Top',championId:'58'}],enemy:[{role:'Top',championId:'122'}]};s.bans.ally[0]='103';}
 return {datasets,current:a,updates:0,room:{id:'33333333-3333-4333-8333-333333333333',slug:'data-room',name:'Data room',host_id:host,version:0,state:s} as Room};
}
async function connect(page:Page,server:ReturnType<typeof fixture>,uid=host,swaps=false){
 await page.addInitScript(()=>localStorage.setItem('draftroom-current','data-room'));
 const user={id:uid,aud:'authenticated',role:'authenticated',is_anonymous:true,created_at:new Date().toISOString(),app_metadata:{provider:'anonymous',providers:['anonymous']},user_metadata:{}};
 const enc=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString('base64url'),now=Math.floor(Date.now()/1000);
 const session={access_token:`${enc({alg:'HS256',typ:'JWT'})}.${enc({sub:uid,role:'authenticated',exp:now+3600,iat:now,is_anonymous:true})}.dGVzdA`,refresh_token:uid,expires_in:3600,expires_at:now+3600,token_type:'bearer',user};
 await page.route('http://127.0.0.1:54321/**',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname,body=req.postDataJSON()??{};let result:unknown=null;
  if(swaps&&p.endsWith('/statistics_shards')&&url.searchParams.get('candidate_key')?.includes('58:Jungle'))return route.fallback();
  if(p==='/auth/v1/signup'||p==='/auth/v1/token')result=session;
  else if(p==='/auth/v1/user')result=user;
  else if(p.endsWith('/rooms'))result=[server.room];
  else if(p.endsWith('/room_members'))result=server.room.state.players.map(v=>({user_id:v.id,last_seen:new Date().toISOString()}));
  else if(p.endsWith('/statistics_current'))result=[{snapshot_id:server.current}];
  else if(p.endsWith('/statistics_snapshots')){const sid=url.searchParams.get('id')?.replace('eq.','')??server.current;const {pairs:_,...metadata}=server.datasets[sid];result={metadata};}
  else if(p.endsWith('/statistics_calibrations'))result=[{model:DEMO_MODEL}];
  else if(p.endsWith('/statistics_role_catalogues')){const sid=url.searchParams.get('snapshot_id')?.replace('eq.','')??server.current;result=[{catalogue:{...initialState(host,'Host').roleCatalogue!,fictional:false,capturedAt:server.datasets[sid].importedAt,...(swaps?{entries:server.room.state.roleCatalogue!.entries}:{})}}];}
  else if(p.endsWith('/statistics_shards')){
   const sid=url.searchParams.get('snapshot_id')?.replace('eq.','')??server.current;
   const keys=(url.searchParams.get('candidate_key')??'').replace(/^in\.\(|\)$/g,'').split(',').map(k=>k.replaceAll('"',''));
   if(swaps)result=keys.map(key=>({candidate_key:key,pairs:server.room.state.dataset.pairs.filter(p=>p.candidateChampionId+':'+p.candidateRole===key)}));
   else result=keys.map(key=>{const [id,role]=key.split(':');return {candidate_key:key,pairs:role==='Top'&&['58','122'].includes(id)?[{relation:'vs',candidateChampionId:id,candidateRole:role,otherChampionId:id==='58'?'122':'58',otherRole:'Top',delta2:(sid===a?1:2)*(id==='58'?1:-1),games:10000}]:[]};});
  }else if(p.endsWith('/rpc/refresh_room_statistics')){
   if(server.room.state.phase==='setup'||uid===host){if(server.room.state.dataset.snapshotId!==server.current){server.room.state.dataset=structuredClone(server.datasets[server.current]);server.room.version++;server.updates++;}}result=server.room;
  }else if(p.endsWith('/rpc/control_draft')){
   if(body.action==='lobby'){server.room.state={...server.room.state,phase:'setup',openDraft:false,draftStep:0,draftHistory:[],picks:{ally:[],enemy:[]},bans:{ally:Array(5).fill(null),enemy:Array(5).fill(null)},dataset:structuredClone(server.datasets[server.current])};server.room.version++;}result=server.room;
  }else if(p.endsWith('/role_swap_requests')||p.endsWith('/pick_swap_requests')||p.endsWith('/rpc/draft_reference_pairs'))result=[];
  else if(p.endsWith('/rpc/account_features'))result={email_login_ready:false};
  else if(p.endsWith('/rpc/my_account_login'))result=null;
  else if(p.endsWith('/rpc/heartbeat'))result=null;
  else if(p.endsWith('/user_profiles'))result=[];
  else if(p.startsWith('/storage/v1/'))return route.fulfill({status:404});
  else throw Error('Unexpected backend request '+p);
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(result)});
 });
 await page.goto('/rooms/data-room/setup');
 await expect(page.getByRole('region',{name:'Room data'})).toContainText('18 Nov 2026');
}
async function detectPublication(page:Page){await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));}
test('a live draft stays stable until its host updates, then both clients show the same new data and keep choices',async({browser})=>{
 const server=fixture(),before=structuredClone(server.room.state);const hc=await browser.newContext(),gc=await browser.newContext();const h=await hc.newPage(),g=await gc.newPage();
 try{
  await connect(h,server);await g.clock.install();await connect(g,server,guest);
  server.current=b;await detectPublication(h);await detectPublication(g);
  await expect(h.getByRole('region',{name:'Room data'})).toContainText('New data available');await expect(g.getByRole('region',{name:'Room data'})).toContainText('New data available');
  await expect(g.getByRole('button',{name:'Update data',exact:true})).toHaveCount(0);expect(server.updates).toBe(0);
  await expect(h.getByRole('region',{name:'Room data'}).locator('time')).toHaveAttribute('datetime',before.dataset.importedAt);
  await h.getByRole('button',{name:'Update data',exact:true}).click();await expect(h.getByRole('region',{name:'Room data'})).toContainText('19 Nov 2026');
  await g.clock.fastForward(21000);await expect(g.getByRole('region',{name:'Room data'})).toContainText('19 Nov 2026');
  expect(server.updates).toBe(1);expect(server.room.state.picks).toEqual(before.picks);expect(server.room.state.bans).toEqual(before.bans);expect(server.room.state.players).toEqual(before.players);
  await expect(h.getByRole('button',{name:'Update data',exact:true})).toHaveCount(0);await expect(h.getByRole('region',{name:'Room data'})).toContainText('Scores recalculated');
 }finally{await hc.close();await gc.close();}
});
test('the lobby adopts new data automatically and returning from a draft adopts the latest publication',async({page})=>{
 const server=fixture('setup');await connect(page,server);server.current=b;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(page.getByRole('region',{name:'Room data'})).toContainText('19 Nov 2026');expect(server.updates).toBe(1);
 server.room.state.phase='live';server.room.state.openDraft=true;await page.reload();await expect(page.getByRole('heading',{name:'Draft board'})).toBeVisible();
 server.current=a;await page.getByRole('button',{name:'Back to lobby',exact:true}).click();
 await expect(page.getByRole('region',{name:'Room preparation'})).toBeVisible();await expect(page.getByRole('region',{name:'Room data'})).toContainText('18 Nov 2026');
});

test('optional swap shards fail separately, retry and never publish stale results to an observer',async({page})=>{
 const server=fixture(), sample=swapFixture(2),s=server.room.state;
 s.picks=sample.picks;s.dataset.pairs=sample.dataset.pairs;
 s.players[0].pool=['58','122','164','54','24'];
 s.rolePools={ally:{Jungle:['64','59','104','11','56']},enemy:{Top:s.players[0].pool,Jungle:['64','59','104','11','56']}};
 s.roleCatalogue!.entries.push(...sample.picks.ally.map((p,i)=>({...p,role:sample.picks.ally[1-i].role,lanePercent:5,games:5000,pickPercent:1})));
 let attempts=0;
 let release!:()=>void;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/statistics_shards?*',async route=>{
   const keys=new URL(route.request().url()).searchParams.get('candidate_key')!;
   if(!keys.includes('58:Jungle'))return route.fallback();
   attempts++;
   if(attempts===1)return route.fulfill({status:400,json:{message:'unavailable'}});
   if(attempts===2)await gate;
   return route.fulfill({json:['58:Jungle','64:Top'].map(key=>({candidate_key:key,pairs:sample.dataset.pairs.filter(p=>p.candidateChampionId+':'+p.candidateRole===key)}))});
 });
 await connect(page,server,guest,true);
 const markers=page.locator('.swap-indicator');
 await expect(page.locator('.swap-retry')).toContainText('Could not load');
 await expect(page.locator('.advantage-label')).toContainText('Draft advantage 0.00');
 await page.getByRole('button',{name:'Retry'}).click();
 await expect(markers).toHaveCount(0);
 await expect.poll(()=>attempts).toBe(2);
 s.picks.ally=s.picks.ally.slice(0,1);server.room.version++;
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(page.locator('.tile-selected')).toHaveCount(1);
 release();
 await page.waitForLoadState('networkidle');
 await expect(markers).toHaveCount(0);
 s.picks.ally=swapFixture(2).picks.ally;server.room.version++;
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(markers).toHaveCount(2);
 await markers.first().click();
 const view=page.locator('.swap-confirm');
 await expect(view).toContainText('View only');
 await expect(view.getByRole('button')).toHaveCount(1);
 await view.getByRole('button',{name:'Close'}).click();
 expect(attempts).toBe(2);
});

test('two lobby sessions keep search local and share role consent, side, pools and start',async({browser})=>{
 const server=fixture('setup');
 const room=server.room;
 room.state.players[1].role='Mid';
 const h=await browser.newPage(),g=await browser.newPage();
 const sync=async(page:Page)=>page.evaluate(()=>window.dispatchEvent(new Event('online')));
 try{
  await connect(h,server);await connect(g,server,guest);
  let pending:object[]=[];
  for(const page of [h,g]){
   await page.route('**/role_swap_requests?*',route=>route.fulfill({json:pending}));
   await page.route('**/rpc/request_role_swap',route=>{
    expect(route.request().postDataJSON().target_id).toBe(guest);
    pending=[{id:'swap',room_id:room.id,requester_id:host,target_id:guest,phase:'setup',from_role:'Top',to_role:'Mid',created_at:new Date().toISOString(),expires_at:new Date(Date.now()+5000).toISOString()}];
    room.version++;
    return route.fulfill({json:room});
   });
   await page.route('**/rpc/respond_role_swap',route=>{
    if(route.request().postDataJSON().accept){room.state.players[0].role='Mid';room.state.players[1].role='Top'}
    pending=[];room.version++;
    return route.fulfill({json:room});
   });
   await page.route('**/rpc/save_room',route=>{
    room.state=route.request().postDataJSON().next_state;room.version++;
    return route.fulfill({json:room});
   });
  }
  await expect(g.getByRole('radio',{name:'Open'})).toBeDisabled();
  await expect(g.getByRole('button',{name:'Red side'})).toBeDisabled();
  await expect(g.getByRole('button',{name:/Start draft/})).toHaveCount(0);
  await expect(h.locator('.load-profile')).toHaveCount(0);
  await g.getByRole('button',{name:'Add champion to Mid pool'}).click();
  const query=g.getByRole('textbox',{name:'Search champions'});
  await query.fill('Ahri');
  await h.getByRole('button',{name:'Red side'}).click();
  await expect(h.locator('.lobby-team.ally')).toHaveAttribute('data-side','red');
  room.state.players[1].pool=['103'];room.state.players.push({id:'observer',role:null,name:'Coach',pool:[]});
  room.state.draftMode='tournament';room.version++;
  await sync(g);
  await expect(g.getByRole('radio',{name:'Tournament'})).toBeChecked();
  await expect(g.locator('.lobby-team.ally')).toHaveAttribute('data-side','red');
  await expect(query).toHaveValue('Ahri');
  await expect(g.getByRole('dialog').locator('.cc-strip button')).toHaveCount(1);
  await g.keyboard.press('Escape');
  await sync(h);await expect(h.getByRole('button',{name:'3 participants'})).toBeVisible();
  for(const answer of ['Decline','Accept']){
   if(answer==='Decline')await h.getByRole('button',{name:'Swap role with Guest'}).click();
   else await h.locator('.drag-grip').dragTo(h.getByRole('group',{name:'Mid role',exact:true}));
   await expect(h.getByRole('dialog',{name:'Role swap pending'})).toBeVisible();
   await sync(g);await g.getByRole('button',{name:answer,exact:true}).click();
   await expect(g.getByRole('dialog')).toHaveCount(0);
   await sync(h);await expect(h.getByRole('dialog')).toHaveCount(0);
   await expect(h.getByRole('group',{name:answer==='Accept'?'Mid role':'Top role',exact:true})).toContainText('Host');
  }
  await h.getByRole('button',{name:/Start draft/}).click();
  await expect(h.locator('.draft-page')).toBeVisible();
  await sync(g);await expect(g.locator('.draft-page')).toBeVisible();
 }finally{await h.close();await g.close()}
});

test('a concurrent ban rejects a stale double click and refreshes availability without losing search',async({page})=>{
 const server=fixture(),room=server.room;
 await connect(page,server);
 let attempts=0;
 await page.route('**/rpc/save_room',async route=>{
  attempts++;
  room.state.bans.enemy[1]='164';room.version++;
  await new Promise(resolve=>setTimeout(resolve,200));
  await route.fulfill({status:400,json:{message:'Conflict: room updated'}});
 });
 await page.getByRole('button',{name:'Choose Support enemy pick'}).click();
 const query=page.getByLabel('Search champions');
 await query.fill('camille');
 const card=page.getByRole('button',{name:'Camille',exact:true});
 await card.evaluate(e=>{if(e instanceof HTMLButtonElement){e.click();e.click()}});
 await expect(card).toBeDisabled();
 await expect(card).toContainText('Banned');
 await expect(query).toHaveValue('camille');
 expect(attempts).toBe(1);
 await query.fill('Renekton');
 await expect(page.getByRole('button',{name:'Renekton',exact:true})).toBeDisabled();
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Add Support enemy candidates'}).click();
 await query.fill('Camille');
 await expect(card).toBeEnabled();
 await expect(card).toContainText('Banned');
});

test('a host change during confirmation invalidates Back to lobby without a stale write', async({page})=>{
 const server=fixture();
 await connect(page,server);
 let writes=0;
 await page.route('**/rpc/control_draft',route=>{writes++;return route.abort()});
 await page.getByRole('button',{name:'Back to lobby',exact:true}).click();
 const modal=page.getByRole('alertdialog');
 await expect(modal.getByText(/cleared for everyone/)).toBeVisible();
 server.room.host_id=guest;
 server.room.version++;
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(modal.getByRole('alert')).toContainText('changed');
 await expect(modal.getByRole('button',{name:'Back to lobby'})).toHaveCount(0);
 await page.keyboard.press('Escape');
 await expect(modal).toHaveCount(0);
 expect(writes).toBe(0);
});

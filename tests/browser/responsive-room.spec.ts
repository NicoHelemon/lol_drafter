import {localOffer,localReply} from '../../src/domain/swapActions';
import {advanceDraft} from '../../src/domain/progression';
import {analysisFixture} from '../fixtures/analysis-state'
import {compactFixture} from '../fixtures/compact-artifact'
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
 return {alternateBans:undefined as Room["state"]["bans"]|undefined,datasets,current:a,updates:0,requests:{} as Record<string,number>,holdReferences:false,references:[] as {picks:{championId:string;role:string}[];release:()=>void}[],room:{id:'33333333-3333-4333-8333-333333333333',slug:'data-room',name:'Data room',host_id:host,version:0,state:s} as Room};
}
async function connect(page:Page,server:ReturnType<typeof fixture>,uid=host,source?:ReturnType<typeof analysisFixture>){
 const artifact=source&&compactFixture(a,source)
 await page.addInitScript(()=>localStorage.setItem('draftroom-current','data-room'));
 const user={id:uid,aud:'authenticated',role:'authenticated',is_anonymous:true,created_at:new Date().toISOString(),app_metadata:{provider:'anonymous',providers:['anonymous']},user_metadata:{}};
 const enc=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString('base64url'),now=Math.floor(Date.now()/1000);
 const session={access_token:`${enc({alg:'HS256',typ:'JWT'})}.${enc({sub:uid,role:'authenticated',exp:now+3600,iat:now,is_anonymous:true})}.dGVzdA`,refresh_token:uid,expires_in:3600,expires_at:now+3600,token_type:'bearer',user};
 await page.route('http://127.0.0.1:54321/**',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname,body=req.postDataJSON()??{};let result:unknown=null;server.requests[p]=(server.requests[p]??0)+1;
  if(p.startsWith('/storage/v1/')){
   if(!artifact)return route.fulfill({status:404})
   if(p.endsWith('manifest.json'))return route.fulfill({json:artifact.descriptor})
   return route.fulfill({body:artifact.compressed,contentType:'application/octet-stream'})
  }
  if(p==='/auth/v1/signup'||p==='/auth/v1/token')result=session;
  else if(p==='/auth/v1/user')result=user;
  else if(p.endsWith('/rooms'))result=[server.room];
  else if(p.endsWith('/room_members'))result=server.room.state.players.map(v=>({user_id:v.id,last_seen:new Date().toISOString()}));
  else if(p.endsWith('/statistics_current'))result=[{snapshot_id:server.current}];
  else if(p.endsWith('/statistics_snapshots')){const sid=url.searchParams.get('id')?.replace('eq.','')??server.current;const {pairs:_,...metadata}=server.datasets[sid];result={metadata};}
  else if(p.endsWith('/statistics_calibrations'))result=[{model:DEMO_MODEL}];
  else if(p.endsWith('/statistics_role_catalogues')){const sid=url.searchParams.get('snapshot_id')?.replace('eq.','')??server.current;result=[{catalogue:source?.catalogue??{...initialState(host,'Host').roleCatalogue!,fictional:false,capturedAt:server.datasets[sid].importedAt}}];}
  else if(p.endsWith('/statistics_shards')){
   const sid=url.searchParams.get('snapshot_id')?.replace('eq.','')??server.current;
   const keys=(url.searchParams.get('candidate_key')??'').replace(/^in\.\(|\)$/g,'').split(',').map(k=>k.replaceAll('"',''));
   result=keys.map(key=>{if(source)return {candidate_key:key,pairs:source.keys.includes(key)?source.raw(key):[]};const [id,role]=key.split(':');return {candidate_key:key,pairs:role==='Top'&&['58','122'].includes(id)?[{relation:'vs',candidateChampionId:id,candidateRole:role,otherChampionId:id==='58'?'122':'58',otherRole:'Top',delta2:(sid===a?1:2)*(id==='58'?1:-1),games:10000}]:[]};});
  }else if(p.endsWith('/rpc/refresh_room_statistics')){
   if(server.room.state.phase==='setup'||uid===host){if(server.room.state.dataset.snapshotId!==server.current){server.room.state.dataset=structuredClone(server.datasets[server.current]);server.room.version++;server.updates++;}}result=server.room;
  }else if(p.endsWith('/rpc/propose_suggested_swap')){
   expect(body.expected_version).toBe(server.room.version)
   const hydrated={...server.room.state,roleCatalogue:source!.catalogue}
   server.room=localOffer({...server.room,state:hydrated},uid,body.offer)
   server.alternateBans=undefined
   result=server.room
  }else if(p.endsWith('/rpc/respond_suggested_swap')){
   server.room=localReply(server.room,uid,body.request_id,body.accept)
   result=server.room
  }else if(p.endsWith('/rpc/control_draft')){
   if((body.action==='undo'||body.action==='redo')&&server.alternateBans){
    const room=server.room
    const bans=room.state.bans
    room.state.bans=server.alternateBans
    server.alternateBans=bans
    room.undo_count=Number(body.action==='redo')
    room.redo_count=Number(body.action==='undo')
    server.room.version++
   }
   if(body.action==='lobby'){server.room.state={...server.room.state,phase:'setup',openDraft:false,draftStep:0,draftHistory:[],picks:{ally:[],enemy:[]},bans:{ally:Array(5).fill(null),enemy:Array(5).fill(null)},dataset:structuredClone(server.datasets[server.current])};server.room.version++;}result=server.room;
  }else if(p.endsWith('/rpc/save_room')){server.room.state=body.next_state;server.room.version++;result=server.room;
  }else if(p.endsWith('/rpc/draft_reference_pairs')){if(server.holdReferences)await new Promise<void>(release=>server.references.push({picks:body.context_picks,release}));result=[];
  }else if(p.endsWith('/role_swap_requests')||p.endsWith('/pick_swap_requests'))result=[];
  else if(p.endsWith('/rpc/account_features'))result={email_login_ready:false};
  else if(p.endsWith('/rpc/my_account_login'))result=null;
  else if(p.endsWith('/rpc/heartbeat'))result=null;
  else if(p.endsWith('/user_profiles'))result=[];
  else throw Error('Unexpected backend request '+p);
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(result)});
 });
 await page.goto('/rooms/data-room/setup');
 await expect(page.getByRole('region',{name:'Room data'})).toContainText('18 Nov 2026');
}

test('accepted picks stay interactive while recommendations are pending, and late responses cannot restore an older selection',async({page})=>{
 const server=fixture();server.room.state.players[0].pool=['58','164','150'];server.holdReferences=true;
 try{
  await connect(page,server);
  const top=page.getByRole('region',{name:'Top ally picks',exact:true});
  await expect(top.locator('[data-champion="58"] .tile-score')).not.toContainText('N/A');
  const camille=top.getByRole('button',{name:'Pick Camille Top ally',exact:true});
  await camille.click();await expect(camille).toHaveAttribute('aria-pressed','true',{timeout:1200});await expect(camille).toBeEnabled();
  await expect.poll(()=>server.references.some(r=>r.picks.some(p=>p.championId==='164'))).toBe(true);
  const gnar=top.getByRole('button',{name:'Pick Gnar Top ally',exact:true});
  await gnar.click();await expect(gnar).toHaveAttribute('aria-pressed','true',{timeout:1200});await expect(gnar).toBeEnabled();
  await expect.poll(()=>server.references.some(r=>r.picks.some(p=>p.championId==='150'))).toBe(true);
  for(const reference of server.references.filter(r=>!r.picks.some(p=>p.championId==='150')))reference.release();
  await expect(gnar).toHaveAttribute('aria-pressed','true');await expect(camille).toHaveAttribute('aria-pressed','false');
  server.holdReferences=false;for(const reference of server.references)reference.release();
  await expect(page.getByText('Updating suggestions…',{exact:true})).toHaveCount(0);
  await expect(gnar).toHaveAttribute('aria-pressed','true');
  expect(server.room.state).not.toHaveProperty('statisticsLoading');expect(server.room.state.dataset.pairs).toEqual([]);
 }finally{server.holdReferences=false;for(const reference of server.references)reference.release();}
});
test('idle participants do not poll swaps each second and unchanged fallback reads do not reload recommendations',async({page})=>{
 const server=fixture();await page.clock.install();await connect(page,server);
 await expect(page.getByRole('region',{name:'Top ally picks',exact:true}).locator('[data-champion="58"] .tile-score')).not.toContainText('N/A');
 await expect.poll(()=>server.requests['/rest/v1/rpc/draft_reference_pairs']).toBe(1);
 const role=server.requests['/rest/v1/role_swap_requests'],pick=server.requests['/rest/v1/pick_swap_requests'];
 await page.clock.fastForward(10000);
 expect(server.requests['/rest/v1/role_swap_requests']).toBe(role);expect(server.requests['/rest/v1/pick_swap_requests']).toBe(pick);
 await page.clock.fastForward(11000);await expect.poll(()=>server.requests['/rest/v1/rooms']).toBeGreaterThan(1);
 expect(server.requests['/rest/v1/rpc/draft_reference_pairs']).toBe(1);
 server.room.version++;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect.poll(()=>server.requests['/rest/v1/role_swap_requests']).toBeGreaterThan(role);
 await expect.poll(()=>server.requests['/rest/v1/pick_swap_requests']).toBeGreaterThan(pick);
});

function projectedRoom(){
 const server=fixture(),source=analysisFixture()
 const state=server.room.state
 source.metadata={...source.metadata,...server.datasets[a],snapshotId:a,pairs:[]}
 for(const e of source.catalogue.entries){e.games=Math.max(5000,e.games); e.lanePercent=100}
 for(const championId of ['150','86','14','23','54','17','2','6']){
  source.keys.push(championId+':Top')
  source.catalogue.entries.push({role:'Top',championId,games:12000,lanePercent:80,pickPercent:1})
 }
 state.bans.ally[0]=null
 state.picks.enemy=[]
 state.rolePools={ally:{Jungle:['64'],Mid:['103'],ADC:['202'],Support:['89']},enemy:{Jungle:['56'],Mid:['84'],ADC:['51'],Support:['267']}}
 return {server,source}
}

test('probability rank includes pool members before ordering portraits by score',async({page})=>{
 const {server,source}=projectedRoom()
 server.room.state.rolePools!.enemy!.Top=['164']
 for(const entry of source.catalogue.entries){
  if(entry.role==='Top')entry.games=entry.championId==='2'?30000:entry.championId==='164'?20000:entry.games
 }
 await page.setViewportSize({width:1366,height:768})
 await page.addInitScript(()=>localStorage.setItem('draftroom-show-best-fits','false'))
 await connect(page,server,host,source)
 await expect(page.locator('.draft-page')).toHaveAttribute('data-evaluation','expected')
 const row=page.getByRole('region',{name:'Top enemy picks'})
 const first=row.locator('.pool-option .champion-choice').first()
 await expect(first).toHaveAccessibleName('Pick Darius Top enemy')
 await expect(first).toHaveAttribute('aria-description',/Suggested pick, 3rd most likely pick/)
 await first.focus()
 await expect(page.locator('.contribution-tooltip .pick-origin')).toContainText('3rd most likely pick')
 await row.getByRole('button',{name:'Pick Camille Top enemy'}).focus()
 await expect(page.locator('.contribution-tooltip .pick-origin')).toContainText('Pool')
})

test('two widths and preferences share one draft, never the local suggestions',async({page,browser,baseURL})=>{
 const {server,source}=projectedRoom()
 const small=await browser.newPage({baseURL,hasTouch:true,viewport:{width:390,height:844}})
 try{
  await page.setViewportSize({width:1920,height:1080})
  await small.addInitScript(()=>localStorage.setItem('draftroom-show-best-fits','false'))
  await Promise.all([connect(page,server,host,source),connect(small,server,host,source)])
  const row=(p:Page)=>p.getByRole('region',{name:'Top enemy picks'})
  for(const client of [page,small]){
   await expect(client.locator('.draft-page')).toHaveAttribute('data-evaluation','expected')
   await expect(row(client).locator('.pool-more')).toHaveCount(0)
  }
  const legend=small.getByRole("button",{name:"Suggested picks",exact:true})
  await legend.tap()
  const help=small.locator(".suggestion-legend .board-flyout")
  await expect(help).toContainText("Most likely pick")
  await expect(help).not.toContainText("Balanced pick")
  await legend.tap()
  await expect(help).toHaveCount(0)
  await expect(row(small).locator(".pool-option .champion-choice").first()).toHaveAttribute("aria-description",/Suggested pick, (?:Most|[0-9]+(?:st|nd|rd|th) most) likely pick/)
  const before=await page.locator('.advantage-label > b').innerText()
  expect(await small.locator('.advantage-label > b').innerText()).toBe(before)
  expect(await row(page).locator('.pool-option').count()).toBeGreaterThan(await row(small).locator('.pool-option').count())
  const target=row(page).getByRole('button',{name:'Pick Darius Top enemy'})
  await target.focus()
  const tip=page.locator('.contribution-tooltip')
  await expect(tip.locator('.individual-score small')).toHaveText('Individual score')
  await expect(tip.locator('.individual-score b')).toHaveText('+2.50')
  await expect(target).toHaveAccessibleDescription(/Individual score \+2.50/)
  await expect(tip.locator('.preview-delta')).toHaveCSS('color','rgb(255, 145, 150)')
  await expect(tip).toContainText('Suggested')
  await expect(tip).toContainText('Revealed interactions')
  await expect(tip.locator('.individual-score b')).toHaveClass('positive')
  const after=await tip.locator('.advantage-comparison b').last().innerText()
  await page.keyboard.press('Enter')
  await expect(page.locator('.advantage-label > b')).toHaveText(after)
  await expect(row(page).locator('.tile-selected .tile-score')).toContainText('+2.50')
  await small.evaluate(()=>window.dispatchEvent(new Event('online')))
  await expect(row(small).locator('.tile-selected')).toHaveAttribute('data-champion','122')
  await expect(small.locator('.advantage-label > b')).toHaveText(after)
  await small.getByRole('button',{name:'About draft advantage'}).tap()
  await expect(small.locator('.projection-help .board-flyout')).toContainText('Expected remainder')
  await small.getByRole('button',{name:'About draft advantage'}).tap()
  await row(small).locator('.pool-option .champion-choice').first().tap()
  await expect.poll(()=>server.room.state.picks.enemy[0]?.championId).not.toBe('122')
  expect(server.room.state.rolePools?.enemy?.Top).toBeUndefined()
  expect(server.room.state).not.toHaveProperty('projection')
 }finally{await small.close()}
})

test('a legal pick can exhaust a different pool, with uniform recovery after removal',async({page})=>{
 const {server,source}=projectedRoom()
 server.room.state.rolePools!.enemy!.Top=['64','164']
 await connect(page,server,host,source)
 const board=page.locator('.draft-page')
 await expect(board).toHaveAttribute('data-evaluation','expected')
 const top=page.getByRole('region',{name:'Top enemy picks'})
 const lee=top.getByRole('button',{name:'Pick Lee Sin Top enemy'})
 await lee.hover()
 await expect(page.locator('.contribution-tooltip')).toContainText('No legal continuation')
 await expect(page.locator('.advantage-preview')).toHaveCount(0)
 await lee.click()
 await expect(board).toHaveAttribute('data-evaluation','revealed')
 await expect(board).toContainText('Revealed picks only')
 await top.locator('.tile-selected').hover()
 await expect(page.locator('.contribution-tooltip')).toContainText('Individual score')
 await top.locator('.remove-pick').click()
 await expect(board).toHaveAttribute('data-evaluation','expected')
 await top.getByRole('button',{name:'Pick Camille Top enemy'}).focus()
 await expect(page.locator('.contribution-tooltip .individual-score b')).toHaveText('-5.00')
 await expect(page.locator('.contribution-tooltip .preview-delta')).toHaveText('(+0.00)')
})

test('an older worker reply cannot replace a newer position or move the focused pick', async({page})=>{
 const {server,source}=projectedRoom()
 await page.addInitScript(()=>{
   const Base=Worker
   window.Worker=class extends Base{
    constructor(...args:ConstructorParameters<typeof Base>){
     super(...args)
     if(!String(args[0]).includes('projection.worker'))return
     let first:MessageEvent|undefined
     this.addEventListener('message',event=>{
       if(!first){
        first=event
        event.stopImmediatePropagation()
        document.documentElement.dataset.held='true'
       }else if(document.documentElement.dataset.held==='true'){
        document.documentElement.dataset.held='released'
        setTimeout(()=>this.dispatchEvent(new MessageEvent('message',{data:first!.data})),30)
       }
     })
    }
   }
 })
 server.room.state.rolePools!.enemy!.Top=['122','164']
 await connect(page,server,host,source)
 await expect(page.locator('html')).toHaveAttribute('data-held','true')
 const cell=page.getByRole('region',{name:'Top enemy picks'})
 const pick=cell.getByRole('button',{name:'Pick Camille Top enemy'})
 await pick.focus()
 const x=(await pick.boundingBox())!.x
 server.room.state.bans.enemy[0]='122'
 server.room.version++
 await page.evaluate(()=>window.dispatchEvent(new Event('online')))
 await expect(page.locator('html')).toHaveAttribute('data-held','released')
 await expect(page.locator('.draft-page')).toHaveAttribute('data-evaluation','expected')
 await expect(page.locator('.contribution-tooltip .individual-score b')).toHaveText('-5.00')
 await expect(page.locator('.contribution-tooltip .preview-delta')).toHaveText('(+0.00)')
 await expect(pick).toBeFocused()
 expect((await pick.boundingBox())!.x).toBeCloseTo(x,0)
 await expect(cell.locator('[data-champion="164"] .tile-score')).toContainText('-5.00')
})

test('projected fit labels use the full eligible catalogue even for a two-champion pool',async({page})=>{
 const {server,source}=projectedRoom()
 for(const championId of ['1','3','7','8','9','10','11','12','13','15','16','18']){
  source.keys.push(championId+':Top')
  source.catalogue.entries.push({role:'Top',championId,games:8000,lanePercent:80,pickPercent:1})
 }
 server.room.state.rolePools!.enemy!.Top=['164','122']
 await connect(page,server,host,source)
 await expect(page.locator('.draft-page')).toHaveAttribute('data-evaluation','expected')
 const top=page.getByRole('region',{name:'Top enemy picks'})
 const tip=page.locator('.contribution-tooltip')
 for(const [name,description] of [['Darius','Excellent fit · Top 5% for this role'],['Camille','Poor fit · Bottom 5% for this role']]){
  await top.getByRole('button',{name:'Pick '+name+' Top enemy'}).focus()
  await expect(tip.locator('.fit-explanation')).toHaveText(description)
  await expect(tip.locator('.individual-score small')).toHaveCount(1)
 }
})

test('mixed candidates share one ranking, with source labels and a keyboard legend',async({page})=>{
 const {server,source}=projectedRoom()
 server.room.state.rolePools!.enemy!.Top=['164']
 await page.setViewportSize({width:1366,height:768})
 await connect(page,server,host,source)
 await expect(page.locator('.draft-page')).toHaveAttribute('data-evaluation','expected')
 const top=page.getByRole('region',{name:'Top enemy picks'})
 const row=top.locator('.pool-option .draft-champion-tile')
 await expect(row.first()).toHaveAttribute('data-champion','122')
 await expect(row.last()).toHaveAttribute('data-champion','164')
 await row.first().hover()
 const tip=page.locator('.contribution-tooltip')
 await expect(tip.locator('.pick-origin')).toContainText('Best pick')
 await expect(tip.locator('.part-value')).toHaveText(['+2.50','+0.00'])
 await expect(tip.locator('.contribution-estimated')).toHaveCount(8)
 expect((await tip.boundingBox())!.width).toBe(392)
 expect((await tip.locator('.contribution-heading').boundingBox())!.height).toBe(81)
 await row.last().locator('button').focus()
 await expect(tip.locator('.pick-origin')).toHaveText('Pool')
 await expect(tip.locator('.individual-score b')).toHaveText('-5.00')
 const legend=page.getByRole('button',{name:'Suggested picks',exact:true})
 await legend.press('Enter')
 const help=page.locator('.suggestion-legend .board-flyout')
 await expect(help).toContainText('Balanced pick')
 await page.keyboard.press('Escape')
 await expect(help).toHaveCount(0)
 await expect(legend).toBeFocused()
 await legend.hover()
 await expect(help).toContainText('Most likely pick')
})

for(const supplied of [true,false]){
 test('nine conditional estimates without picks or bans, pools '+supplied,async({page})=>{
  const {server,source}=projectedRoom()
  const s=server.room.state
  s.picks.ally=[]
  if(supplied)s.rolePools!.enemy!.Top=['122']
  else {s.rolePools={};s.players[0].pool=[]}
  await connect(page,server,host,source)
  await expect(page.locator('.draft-page')).toHaveAttribute('data-evaluation','expected')
  const top=page.getByRole('region',{name:'Top enemy picks'})
  await top.locator('.pool-option .champion-choice').first().focus()
  const tip=page.locator('.contribution-tooltip')
  await expect(tip.locator('.contribution-estimated')).toHaveCount(9)
  await expect(tip.locator('.contribution-footer')).toContainText('0 / 9 pairs')
  await expect(tip.locator('.coverage-note')).toContainText(supplied?'available pools':'based on Solo Queue')
  await expect(tip.locator('.part-value').first()).toHaveText('+0.00')
  await expect(tip.locator('.part-value').last()).toHaveText(await tip.locator('.individual-score b').innerText())
 })
}

test('a simultaneous pick cannot move a different champion under a pressed pointer',async({page})=>{
 const {server,source}=projectedRoom()
 server.room.state.rolePools!.enemy!.Top=['122','164']
 await connect(page,server,host,source)
 const top=page.getByRole('region',{name:'Top enemy picks'})
 await expect(page.locator('.draft-page')).toHaveAttribute('data-evaluation','expected')
 const tile=top.locator('.pool-option [data-champion="164"]')
 await tile.hover()
 const x=(await tile.boundingBox())!.x
 await page.mouse.down()
 server.room.state.picks.enemy=[{role:'Top',championId:'122'}]
 server.room.version++
 await page.evaluate(()=>window.dispatchEvent(new Event('online')))
 await expect(top.locator('.tile-selected')).toHaveAttribute('data-champion','122')
 await expect(page.locator('.draft-page')).toHaveAttribute('data-evaluation','expected')
 await expect(top.locator('[data-champion="122"]')).toHaveCount(1)
 expect((await tile.boundingBox())!.x).toBeCloseTo(x,0)
 await page.mouse.up()
 await page.mouse.move(1,1)
 await expect(top.locator('.pool-option [data-champion="122"]')).toHaveCount(0)
 expect(server.room.state.picks.enemy[0].championId).toBe('122')
 expect(server.updates).toBe(0)
})

function banRoom(){
 const {server,source}=projectedRoom()
 const s=server.room.state
 s.picks.ally=[]
 s.rolePools!.enemy!.Top=['122','164']
 return {server,source,s}
}

test('allied preview, keyboard panel and selector share one next ban without committing early',async({page})=>{
 const {server,source}=banRoom()
 await page.setViewportSize({width:1366,height:768})
 await connect(page,server,host,source)
 const trigger=page.locator('.sb-trigger'), preview=page.locator('.sb-early button')
 await expect(preview).toHaveAccessibleName('Ban Darius')
 await page.getByLabel('Ban 1 ally').hover()
 const panel=page.locator('.sb-short')
 await expect(panel).toContainText('Darius')
 await expect(panel).toContainText('Ban score')
 await expect(panel).not.toContainText('Draft advantage')
 await expect(panel.locator('.sb-option')).toHaveAccessibleDescription(/^Ban score [^,]+$/)
 await panel.locator('.sb-option').hover()
 await page.keyboard.press('Escape')
 await expect(trigger).toBeFocused()
 await page.keyboard.press('Enter')
 await page.keyboard.press('Tab')
 await expect(preview).toBeFocused()
 await page.keyboard.press('Tab')
 await expect(panel.locator('.sb-info')).toBeFocused()
 await page.keyboard.press('Enter')
 await expect(panel).toContainText('Draft advantage')
 await expect(panel).toContainText('Enemy-only gain')
 await expect(panel).toContainText('Pick chance before the ban')
 await expect(panel.locator('.sb-option')).toHaveAccessibleDescription(/draft advantage change/)
 await page.keyboard.press('Tab')
 await expect(panel.locator('.sb-option')).toBeFocused()
 await page.keyboard.press('Tab')
 await expect(panel.locator('.sb-browse')).toBeFocused()
 await page.keyboard.press('Enter')
 const option=page.locator('.sb-wide').getByRole('button',{name:'Ban Darius',exact:true})
 await expect(option).toBeVisible()
 expect(server.room.version).toBe(0)
 const search=page.getByLabel('Search champions')
 await search.fill('Aatrox')
 await expect(page.locator('.sb-wide')).toHaveCount(0)
 await search.fill('')
 await option.press('Enter')
 await expect(page.locator('.sb-wide')).toContainText('No suggested bans')
 expect(server.room.state.bans.ally[0]).toBe('122')
 await page.getByRole('button',{name:'Done'}).click()
 await expect(preview).toHaveCount(0)
 await page.getByLabel('Ban 1 enemy').click()
 await expect(page.locator('.cc-scroll')).toBeVisible()
 await expect(page.locator('.sb-wide')).toHaveCount(0)
})

test('manual pool exhaustion, virtual replacement and remote recovery',async({page})=>{
 const {server,source,s}=banRoom()
 s.rolePools!.enemy!.Top=['164']
 s.rolePools!.enemy!.Jungle=['122','56']
 await connect(page,server,host,source)
 await page.getByLabel('Ban 1 ally').click()
 const strip=page.locator('.sb-wide')
 await expect(strip).toContainText('Darius')
 await page.getByLabel('Search champions').fill('Camille')
 await page.locator('.champion[aria-label="Camille"]').click()
 await expect(strip).toContainText('Suggestions unavailable')
 await page.getByRole('button',{name:'Done'}).click()
 await page.getByLabel('Ban 1 ally').click()
 await expect(strip).toContainText('Starting with Camille unbanned')
 await expect(strip).toContainText('Darius')
 expect(server.room.state.bans.ally[0]).toBe('164')
 await page.keyboard.press('Escape')
 server.room.state.bans.ally[0]=null
 server.room.version++
 await page.evaluate(()=>window.dispatchEvent(new Event('online')))
 await expect(page.locator('.sb-early button')).toHaveAccessibleName('Ban Darius')
})

test('remote pool edits during pointer and keyboard activation cannot commit a new suggestion',async({page})=>{
 const {server,source,s}=banRoom()
 await connect(page,server,host,source)
 await page.getByLabel('Ban 1 ally').click()
 const option=page.locator('.sb-wide .sb-option').first()
 await option.hover()
 await page.mouse.down()
 async function changePool(ids:string[]){
  s.rolePools!.enemy!.Top=ids
  server.room.version++
  await page.evaluate(()=>window.dispatchEvent(new Event('online')))
 }
 await changePool(['86','164'])
 await expect(option).toHaveAccessibleName('Ban Garen')
 await page.mouse.up()
 await option.focus()
 await page.keyboard.down('Space')
 await changePool(['122','164'])
 await expect(option).toHaveAccessibleName('Ban Darius')
 await page.keyboard.up('Space')
 await expect(page.locator('.sb-wide')).toContainText('Darius')
 expect(server.room.version).toBe(2)
 expect(server.room.state.bans.ally.every(id=>!id)).toBe(true)
})

test('Ranked can still duplicate a manual ban across teams',async({page})=>{
 const {server,source,s}=banRoom()
 s.openDraft=false
 s.rankedEnemyPools=s.rolePools!.enemy
 s.bans.enemy[0]='86'
 await connect(page,server,host,source)
 await page.getByLabel('Ban 1 ally').click()
 await expect(page.locator('.sb-wide')).toContainText('Darius')
 await page.getByLabel('Search champions').fill('Garen')
 await page.locator('.champion[aria-label="Garen"]').click()
 await expect(page.locator('.ally .bans img')).toHaveCount(1)
 expect(server.room.state.bans.ally[0]).toBe('86')
 await expect(page.locator('.sb-wide')).toContainText('Darius')
})

test('Tournament only previews the active allied ban in each phase',async({page})=>{
 const {server,source,s}=banRoom()
 s.openDraft=false
 s.draftMode='tournament'
 s.side='blue'
 await connect(page,server,host,source)
 const preview=page.locator('.sb-early button')
 await expect(preview).toHaveCount(1)
 for(const step of [1,6,10,13]){
  while((s.draftStep??0)<step){
   // Use the real checkpoints, skipping optional bans and locking the six picks.
   if(s.draftStep===6)s.picks.ally.push({role:'Top',championId:'58'})
   if(s.draftStep===7)s.picks.enemy.push({role:'Jungle',championId:'56'},{role:'Mid',championId:'84'})
   if(s.draftStep===8)s.picks.ally.push({role:'Jungle',championId:'64'},{role:'Mid',championId:'103'})
   if(s.draftStep===9)s.picks.enemy.push({role:'ADC',championId:'51'})
   Object.assign(s,advanceDraft(s))
  }
  server.room.version++
  await page.evaluate(()=>window.dispatchEvent(new Event('online')))
  await expect(page.locator('.draft-progress')).toContainText((step+1)+'/17')
  await expect(page.getByLabel('Ban 1 ally')).toBeDisabled()
  await expect(preview).toHaveCount(step===13?1:0)
 }
 await preview.click()
 await expect(page.getByLabel('Ban 5 ally').locator('img')).toHaveCount(1)
 await expect(page.locator('.cc-dialog')).toHaveCount(0)
 expect(server.room.state.bans.ally[4]).toBe('122')
 expect(server.room.state.draftStep).toBe(14)
})

test.describe('mobile suggested bans',()=>{
 test.use({viewport:{width:390,height:844},hasTouch:true})
 test('a tap inspects, a new revision disarms, a second tap confirms',async({page})=>{
  const {server,source,s}=banRoom()
  await connect(page,server,host,source)
  await page.getByLabel('Ban 1 ally').tap()
  const strip=page.locator('.sb-wide')
  const tile=strip.locator('.sb-option')
  await expect(strip).toContainText('Ban score')
  await expect(strip).not.toContainText('Draft advantage')
  await strip.locator('.sb-info').tap()
  await expect(strip.locator('.sb-adv')).toContainText('→')
  await expect(strip).toContainText('Enemy-only gain')
  await strip.locator('.sb-info').tap()
  await expect(strip).not.toContainText('Draft advantage')
  await tile.tap()
  await expect(page.locator('.sb-wide')).toContainText('Tap Darius again')
  s.rolePools!.enemy!.Top=['86','164']
  server.room.version++
  await page.evaluate(()=>window.dispatchEvent(new Event('online')))
  await expect(tile).toHaveAccessibleName('Ban Garen')
  await tile.tap()
  await expect(page.locator('.sb-wide')).toContainText('Tap Garen again')
  expect(server.room.version).toBe(1)
  await tile.tap()
  await expect(page.locator('.sb-wide')).toContainText('No suggested bans')
  expect(server.room.state.bans.ally[0]).toBe('86')
 })
})

test('keyboard panel bans directly and a changed header cannot ban a different champion',async({page})=>{
 const {server,source,s}=banRoom()
 await connect(page,server,host,source)
 const preview=page.locator('.sb-early button')
 await preview.hover()
 await page.mouse.down()
 s.rolePools!.enemy!.Top=['86','164']
 server.room.version++
 await page.evaluate(()=>window.dispatchEvent(new Event('online')))
 await expect(preview).toHaveAccessibleName('Ban Garen')
 await page.mouse.up()
 await page.mouse.move(1,1)
 expect(server.room.version).toBe(1)
 await page.locator('.sb-trigger').press('Enter')
 await page.locator('.sb-short .sb-option').press('Enter')
 await expect(page.locator('.ally .bans img')).toHaveCount(1)
 await expect(page.locator('.cc-dialog')).toHaveCount(0)
 expect(server.room.state.bans.ally[0]).toBe('86')
})

test.describe('direct touch bans',()=>{
 test.use({viewport:{width:390,height:844},hasTouch:true})
 for(const surface of ['header','panel']){
  test(surface+' requires two taps on the same suggestion',async({page})=>{
   const {server,source}=banRoom()
   await connect(page,server,host,source)
   await expect(page.locator('.sb-early button')).toHaveCount(1)
   if(surface==='panel')await page.locator('.sb-trigger').tap()
   const tile=page.locator(surface==='panel'?'.sb-short .sb-option':'.sb-early button')
   await tile.tap()
   await expect(page.locator('.sb-short')).toContainText('Tap Darius again')
   expect(server.room.version).toBe(0)
   await tile.tap()
   await expect(page.locator('.ally .bans img')).toHaveCount(1)
   expect(server.room.state.bans.ally[0]).toBe('122')
   await expect(page.locator('.cc-dialog')).toHaveCount(0)
  })
 }
})

function projectedSwapRoom(){
 const {server,source}=projectedRoom()
 const s=server.room.state
 for(const [championId,role] of [['64','Top'],['58','Jungle']] as const){
  source.keys.push(championId+':'+role)
  source.catalogue.entries.push({championId,role,games:5000,lanePercent:5,pickPercent:0})
 }
 s.picks.ally.push({role:'Jungle',championId:'64'})
 s.rolePools!.enemy!.Top=['122']
 return {server,source,s}
}

test('projected swaps follow the bar through a remote edit, ban Undo/Redo and a champion move',async({page})=>{
 const {server,source,s}=projectedSwapRoom()
 await connect(page,server,host,source)
 const arrows=page.locator('.swap-indicator')
 const bar=page.locator('.advantage-label b').first()
 await expect(arrows).toHaveCount(2)
 await expect(arrows.first()).toHaveAccessibleName(/Change in draft advantage \+1.000/)
 await expect(bar).toHaveText('−1.00')
 await arrows.first().hover()
 await page.mouse.down()
 async function update(pool:string[],ban:string|null=null){
  s.bans.enemy[0]=ban
  s.rolePools!.enemy!.Top=pool
  server.room.version++
  await page.evaluate(()=>window.dispatchEvent(new Event('online')))
 }
 await update(['164'])
 await expect(bar).toHaveText('+2.00')
 await expect(arrows).toHaveCount(0)
 await page.mouse.up()
 expect(server.room.version).toBe(1)
 await update(['122','164'])
 await expect(bar).toHaveText('+0.50')
 await expect(arrows).toHaveCount(0)
 await update(['58'])
 await expect(page.locator('.draft-page')).toHaveAttribute('data-evaluation','revealed')
 await expect(arrows).toHaveCount(0)
 await update(['122','164'])
 await expect(bar).toHaveText('+0.50')
 server.alternateBans=structuredClone(s.bans)
 server.room.undo_count=1
 await update(['122','164'],'164')
 await expect(bar).toHaveText('−1.00')
 await expect(arrows).toHaveCount(2)
 const undo=page.getByRole('button',{name:'Undo',exact:true})
 const redo=page.getByRole('button',{name:'Redo',exact:true})
 await undo.click()
 await expect(bar).toHaveText('+0.50')
 await expect(arrows).toHaveCount(0)
 await redo.click()
 await expect(bar).toHaveText('−1.00')
 await expect(arrows).toHaveCount(2)
 await arrows.first().click()
 await expect(bar).toHaveText('0.00')
 expect(server.room.state.picks.ally.find(p=>p.role==='Top')?.championId).toBe('64')
 await expect(undo).toBeEnabled()
 await expect(redo).toBeDisabled()
})

test('suggested swap from the host waits for both seated players in separate sessions',async({page,browser,baseURL})=>{
 const {server,source,s}=projectedSwapRoom()
 const mid='33333333-1111-4111-8111-111111111111'
 s.players=[{id:host,name:'Nico',role:null,pool:[]},{id:guest,name:'Alex',role:'Top',pool:['58']},{id:mid,name:'Léa',role:'Jungle',pool:['64']}]
 const alex=await browser.newPage({baseURL})
 const lea=await browser.newPage({baseURL})
 const reconnect=(p:Page)=>p.evaluate(()=>window.dispatchEvent(new Event('online')))
 try{
  await Promise.all([connect(page,server,host,source),connect(alex,server,guest,source),connect(lea,server,mid,source)])
  for(const p of [page,alex,lea])await expect(p.locator('.swap-indicator')).toHaveCount(2)
  await page.locator('.swap-toggle').click()
  await page.locator('.swap-perform').press('Space')
  await expect(page.locator('.swap-confirm')).toContainText('0 / 2 accepted')
  await Promise.all([reconnect(alex),reconnect(lea)])
  await expect(alex.locator('.swap-confirm [data-mine]')).toContainText('Top')
  await expect(lea.locator('.swap-confirm [data-mine]')).toContainText('Jungle')
  await alex.getByRole('button',{name:'Accept',exact:true}).click()
  await expect(alex.locator('.swap-confirm')).toContainText('1 / 2 accepted')
  expect(server.room.state.picks).toEqual(s.picks)
  await lea.getByRole('button',{name:'Accept',exact:true}).click()
  await expect(lea.locator('.swap-confirm')).toHaveCount(0)
  await Promise.all([reconnect(page),reconnect(alex)])
  for(const p of [page,alex,lea])await expect(p.locator('.advantage-label b').first()).toHaveText('0.00')
  expect(server.room.undo_count).toBe(1)
  expect(server.room.state.players).toEqual(s.players)
 }finally{await alex.close();await lea.close()}
})

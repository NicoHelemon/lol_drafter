import {test,expect,type Page} from '@playwright/test';
import {compactFixture} from '../fixtures/compact-artifact';
import {ROLES,type ScoutPlayer,type ScoutTeam} from '../../src/domain/types';
import {AnalysisCorpus} from '../../src/analysis/model';
import {champions} from '../../src/data/provider';
import {analysisFixture,analysisSnapshot} from '../fixtures/analysis-state';
async function backend(page:Page,registered=false){
 // Trigger the UI change on the actual first sampling message, avoiding a race
 // against a transient progress label on fast machines.
 await page.addInitScript(()=>{const Base=Worker;window.Worker=class extends Base{constructor(...args:ConstructorParameters<typeof Base>){super(...args);this.addEventListener('message',event=>{const w=window as unknown as {samplingInterrupt?:string;interruptedAt?:number};if(w.samplingInterrupt&&event.data.type==='progress'&&event.data.phase==='simulating'){const label=w.samplingInterrupt;w.samplingInterrupt=undefined;w.interruptedAt=event.data.done;document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click();}});}};});
 const server={large:false,sid:analysisSnapshot,shards:0,pointerReads:0,delay:0,fail:false,drop:false,gone:false,compact:'none',artifactRequests:0,compactDelay:0,players:[] as ScoutPlayer[],teams:[] as ScoutTeam[]};const now=Math.floor(Date.now()/1000),user={id:'11111111-1111-4111-8111-111111111111',aud:'authenticated',role:'authenticated',is_anonymous:!registered,app_metadata:{provider:'anonymous',providers:['anonymous']},user_metadata:{},created_at:new Date().toISOString()};const b=(x:unknown)=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const session={access_token:`${b({alg:'HS256',typ:'JWT'})}.${b({sub:user.id,role:'authenticated',is_anonymous:!registered,exp:now+3600,iat:now})}.dGVzdA`,refresh_token:'test-refresh',expires_in:3600,expires_at:now+3600,token_type:'bearer',user};
 await page.context().route('http://127.0.0.1:54321/**',async route=>{
  const req=route.request(),url=new URL(req.url());if(req.method()==='OPTIONS')return route.fulfill({status:200,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
  const path=url.pathname;let value:unknown;
  if(path==='/auth/v1/signup'||path==='/auth/v1/token')value=session;
  else if(path==='/auth/v1/user')value=user;
  else if(path.endsWith('/rpc/scout_spaces'))value=[];
  else if(path.endsWith('/scout_players'))value=server.players;
  else if(path.endsWith('/scout_teams'))value=server.teams;
  else if(path.endsWith('/statistics_current')){server.pointerReads++;value={snapshot_id:server.sid};}
  else if(path.endsWith('/statistics_snapshots')){const sid=url.searchParams.get('id')!.slice(3);value=url.searchParams.get('select')==='id'?(server.gone?[]:[{id:sid}]):{metadata:analysisFixture(sid).metadata};}
  else if(path.endsWith('/statistics_calibrations'))value={model:analysisFixture().model};
  else if(path.endsWith('/statistics_role_catalogues')){
   const catalogue=analysisFixture().catalogue;
   if(server.large)catalogue.entries=ROLES.flatMap((role,r)=>champions.slice(r*16,r*16+14).map(c=>({role,championId:c.id,games:10000,lanePercent:50,pickPercent:5})));
   value={catalogue};
  }
  else if(path.endsWith('/statistics_shards')){server.shards++;if(server.fail)return route.fulfill({status:503,headers:{'access-control-allow-origin':'*'},body:'unavailable'});if(server.delay)await new Promise(r=>setTimeout(r,server.delay));const keys=url.searchParams.get('candidate_key')!.slice(4,-1).split(',');value=server.drop?[]:keys.map(key=>({candidate_key:key,pairs:analysisFixture().raw(key)}));}
  else if(path.startsWith('/storage/v1/')){
   server.artifactRequests++;if(server.compactDelay)await new Promise(r=>setTimeout(r,server.compactDelay));
   const headers={'access-control-allow-origin':'*'};if(server.compact==='none')return route.fulfill({status:404,headers,body:'not found'});
   const sid=path.split('/')[6],a=compactFixture(sid);if(path.endsWith('/manifest.json'))return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(server.compact==='wrong'?{...a.descriptor,snapshotId:'f'.repeat(64)}:a.descriptor)});
   if(server.compact==='missing')return route.fulfill({status:503,headers,body:'unavailable'});const bytes=Buffer.from(a.compressed);if(server.compact==='corrupt')bytes[bytes.length-5]^=1;try{return await route.fulfill({status:200,headers,contentType:'application/octet-stream',body:bytes});}catch{return;}
  }
  else throw Error('Unexpected request from standalone analysis: '+path);
  try{await route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:JSON.stringify(value)});}catch{/* An invalidated load may already have aborted its request. */}
 });return server;
}
async function example(page:Page){
 // Exercise the real manual editor without a production fixture button.
 for(const [role,name] of [['Top','Renekton'],['Jungle','Lee Sin'],['Mid','Ahri'],['Bottom','Jhin'],['Support','Leona']]){
  const pick=page.getByRole('button',{name:`Pick ${name} ${role} ally`,exact:true});
  if(!await pick.count()){
   await page.getByRole('button',{name:`Add ally ${role} candidate`,exact:true}).dispatchEvent('click');
   await page.getByRole('textbox',{name:'Search champions'}).fill(name);
   const champion=page.getByRole('button',{name,exact:true});
   if(!await champion.count())await page.getByRole('button',{name:'Filter '+role,exact:true}).click();
   await champion.dispatchEvent('click');
   await page.getByRole('button',{name:'Close candidate selector'}).dispatchEvent('click');
  }
  if(await pick.getAttribute('aria-pressed')!=='true')await pick.dispatchEvent('click');
 }
}
async function analyze(page:Page){await page.getByRole('button',{name:'Analyze composition',exact:true}).click();await expect(page.getByRole('region',{name:'Composition analysis results',exact:true})).toBeVisible({timeout:30000});}
async function diagnostics(page:Page){const d=page.getByRole('region',{name:'Composition analysis results'}).locator('.analysis-diagnostics');if(!await d.evaluate(el=>(el as HTMLDetailsElement).open))await d.getByText('Calculation details',{exact:true}).click();return d;}

async function addCandidate(page:Page,side:'ally'|'enemy',role:string,name:string,select=false){
 await page.getByRole('button',{name:`Add ${side} ${role} candidate`,exact:true}).click();
 await expect(page.getByRole('button',{name:`Filter ${role}`,exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:`Filter ${role}`,exact:true}).click();
 await page.getByRole('textbox',{name:'Search champions'}).fill(name);await page.getByRole('button',{name,exact:true}).click();await page.getByRole('button',{name:'Close candidate selector',exact:true}).click();
 if(select)await page.getByRole('button',{name:`Pick ${name} ${role} ${side}`,exact:true}).click();
}

test('standalone analysis samples the weighted legal distribution, draws a histogram and reuses memory/disk data',async({page})=>{
 test.setTimeout(120000);const server=await backend(page);await page.addInitScript(()=>localStorage.setItem('draftroom-current','existing-room-kept'));await page.goto('/analysis');await example(page);await analyze(page);
 const results=page.getByRole('region',{name:'Composition analysis results',exact:true});await expect(results).toContainText('Exact distribution over 3 legal enemy compositions');await expect(results).toContainText('not a win probability');await expect(results.getByRole('img',{name:/Distribution of draft advantage/})).toBeVisible();expect(await results.locator('[data-bin]').count()).toBeGreaterThan(1);
 const mean=Number(await results.locator('.analysis-metrics>div').first().locator('b').innerText());expect(mean).toBeCloseTo(-.2,1);await expect(results).toContainText('97.8%');const cold=server.shards;expect(cold).toBeGreaterThan(0);await diagnostics(page);await expect(results).toContainText('1.000');
 await page.screenshot({path:'test-results/analysis-desktop.png',fullPage:true});await page.locator('.analysis-settings').getByText('Simulation settings',{exact:true}).click();await page.getByLabel('Simulation seed',{exact:true}).fill('143');await expect(results).toHaveCount(0);await analyze(page);expect(server.shards).toBe(cold);await diagnostics(page);await expect(page.locator('.analysis-diagnostics')).toContainText('0 downloaded');
 await page.reload();await example(page);await analyze(page);expect(server.shards).toBe(cold);await diagnostics(page);await expect(page.locator('.analysis-diagnostics')).toContainText('from browser cache');
 expect(await page.evaluate(()=>localStorage.getItem('draftroom-current'))).toBe('existing-room-kept');await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/analysis-mobile.png',fullPage:true});
});
test('allies, bans and snapshot changes invalidate results, and low-volume ally roles load on demand',async({page})=>{
 test.setTimeout(120000);const server=await backend(page);await page.goto('/analysis');await example(page);await analyze(page);const before=server.shards;
 await addCandidate(page,'ally','Top','Karma',true);await expect(page.getByRole('region',{name:'Composition analysis results'})).toHaveCount(0);await analyze(page);expect(server.shards).toBe(before+1);
 await page.getByRole('button',{name:'Add analysis ban',exact:true}).click();await page.getByRole('textbox',{name:'Search champions'}).fill('Darius');await page.getByRole('button',{name:'Darius',exact:true}).click();await expect(page.getByRole('region',{name:'Composition analysis results'})).toHaveCount(0);await analyze(page);await expect(page.locator('.analysis-metrics>div').nth(1).locator('b')).toHaveText('0.000');
 server.sid='b'.repeat(64);await page.getByRole('button',{name:'Refresh data',exact:true}).click();await expect(page.getByRole('region',{name:'Composition analysis results'})).toHaveCount(0);await analyze(page);await diagnostics(page);await expect(page.locator('.analysis-diagnostics code')).toHaveText(server.sid);
});
test('changing a pick during loading or sampling prevents stale results from returning',async({page})=>{
 test.setTimeout(120000);const server=await backend(page);server.delay=800;await page.goto('/analysis');await example(page);await page.getByRole('button',{name:'Analyze composition',exact:true}).click();await expect.poll(()=>server.shards).toBeGreaterThan(0);await page.getByRole('button',{name:'Pick Ahri Mid ally',exact:true}).click();await expect(page.locator('.analysis-progress')).toHaveCount(0);await page.waitForTimeout(1000);await expect(page.getByRole('region',{name:'Composition analysis results'})).toHaveCount(0);
 server.delay=0;await example(page);await page.evaluate(()=>{(window as unknown as {samplingInterrupt:string}).samplingInterrupt='Pick Leona Support ally';});await page.getByRole('button',{name:'Analyze composition',exact:true}).click();await expect.poll(()=>page.evaluate(()=>(window as unknown as {interruptedAt:number}).interruptedAt??0)).toBeGreaterThan(0);await page.waitForTimeout(400);await expect(page.getByRole('region',{name:'Composition analysis results'})).toHaveCount(0);await expect(page.getByRole('button',{name:'Analyze composition',exact:true})).toBeEnabled();await example(page);await analyze(page);
});
test('a pinned snapshot does not silently switch to the latest dataset',async({page})=>{
 const server=await backend(page);server.sid='b'.repeat(64);await page.goto('/analysis?snapshot='+analysisSnapshot);await example(page);await analyze(page);await diagnostics(page);await expect(page.locator('.analysis-diagnostics code')).toHaveText(analysisSnapshot);expect(server.pointerReads).toBe(0);
});

test('a failed download is an error, and refreshing during loading cannot publish the old snapshot result',async({page})=>{
 test.setTimeout(120000);const server=await backend(page);server.fail=true;await page.goto('/analysis');await example(page);await page.getByRole('button',{name:'Analyze composition',exact:true}).click();await expect(page.getByRole('alert')).toContainText('download failed (503)');await expect(page.getByRole('region',{name:'Composition analysis results'})).toHaveCount(0);
 server.fail=false;server.delay=500;const previous=server.shards;await page.getByRole('button',{name:'Analyze composition',exact:true}).click();await expect.poll(()=>server.shards).toBeGreaterThan(previous);server.sid='c'.repeat(64);await page.getByRole('button',{name:'Refresh data',exact:true}).click();await page.waitForTimeout(800);await expect(page.getByRole('region',{name:'Composition analysis results'})).toHaveCount(0);server.delay=0;await analyze(page);await diagnostics(page);await expect(page.locator('.analysis-diagnostics code')).toHaveText(server.sid);
 server.sid='d'.repeat(64);await page.getByRole('button',{name:'Refresh data',exact:true}).click();server.delay=1000;const beforeBan=server.shards;await page.getByRole('button',{name:'Analyze composition',exact:true}).click();await expect.poll(()=>server.shards).toBeGreaterThan(beforeBan);await page.getByRole('button',{name:'Add analysis ban',exact:true}).click();await page.getByRole('textbox',{name:'Search champions'}).fill('Darius');await page.getByRole('button',{name:'Darius',exact:true}).click();await page.waitForTimeout(1200);await expect(page.getByRole('region',{name:'Composition analysis results'})).toHaveCount(0);
});

test('a purged snapshot is not cached or scored as an empty corpus',async({page})=>{
 const server=await backend(page);await page.goto('/analysis');await example(page);server.drop=true;server.gone=true;await page.getByRole('button',{name:'Analyze composition',exact:true}).click();await expect(page.getByRole('alert')).toContainText('snapshot is no longer available');await expect(page.getByRole('region',{name:'Composition analysis results'})).toHaveCount(0);
 server.drop=false;server.gone=false;await analyze(page);await expect(page.locator('.analysis-metrics>div').first().locator('b')).toHaveText('-0.200');
});

test('compact path loads all roles once, supports exotic picks, and reuses memory and persistent cache',async({page})=>{
 test.setTimeout(120000);const server=await backend(page);server.compact='good';await page.goto('/analysis');await example(page);await analyze(page);expect(server.shards).toBe(0);expect(server.artifactRequests).toBe(2);await diagnostics(page);await expect(page.locator('.analysis-diagnostics')).toContainText('compact-network');await expect(page.locator('.analysis-metrics>div').first().locator('b')).toHaveText('-0.200');
 await addCandidate(page,'ally','Jungle','Renata Glasc',true);await analyze(page);await diagnostics(page);await expect(page.locator('.analysis-diagnostics')).toContainText('compact-memory');expect(server.artifactRequests).toBe(2);expect(server.shards).toBe(0);
 await page.reload();await example(page);await analyze(page);await diagnostics(page);await expect(page.locator('.analysis-diagnostics')).toContainText('compact-cache');expect(server.artifactRequests).toBe(2);expect(server.shards).toBe(0);await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/compact-mobile.png',fullPage:true});
 // Corruption of a persistent artifact triggers a fresh validated download.
 await page.evaluate(()=>new Promise<void>((resolve,reject)=>{const req=indexedDB.open('draftroom-analysis-v1',1);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction('rows','readwrite'),store=tx.objectStore('rows'),get=store.getAll();get.onsuccess=()=>{for(const row of get.result){if(row.compressed){new Uint8Array(row.compressed)[20]^=1;store.put(row);}}};tx.oncomplete=()=>{db.close();resolve();};};}));await page.reload();await example(page);await analyze(page);expect(server.artifactRequests).toBe(4);expect(server.shards).toBe(0);
});
for(const mode of ['corrupt','wrong','missing'])test('compact '+mode+' falls back to raw rows without changing the result',async({page})=>{
 const server=await backend(page);server.compact=mode;await page.goto('/analysis');await example(page);await analyze(page);expect(server.shards).toBeGreaterThan(0);await expect(page.locator('.analysis-metrics>div').first().locator('b')).toHaveText('-0.200');await diagnostics(page);await expect(page.locator('.analysis-diagnostics')).toContainText('Data path: raw');await expect(page.locator('.analysis-diagnostics')).toContainText('Fallback:');
});
test('canceling a compact download cannot restore an obsolete result',async({page})=>{
 const server=await backend(page);server.compact='good';server.compactDelay=700;await page.goto('/analysis');await example(page);await page.getByRole('button',{name:'Analyze composition',exact:true}).click();await expect.poll(()=>server.artifactRequests).toBeGreaterThan(0);await page.getByRole('button',{name:'Pick Ahri Mid ally',exact:true}).click();await page.waitForTimeout(1000);await expect(page.getByRole('region',{name:'Composition analysis results'})).toHaveCount(0);expect(server.shards).toBe(0);
});
test('existing v1 row caches are preserved and used without an unnecessary compact download',async({page})=>{
 const server=await backend(page);await page.goto('/analysis');await example(page);const f=analysisFixture(),c=new AnalysisCorpus(champions.map(c=>c.id),f);const rows=c.keys({picks:[],bans:[],seed:0}).concat(f.allies).filter((k,i,a)=>a.indexOf(k)===i).map(key=>{const p=c.pack(key,f.raw(key));return {...p,with:[...p.with],vs:[...p.vs],withKnown:[...p.withKnown],vsKnown:[...p.vsKnown]};});
 await page.evaluate(({rows,snapshot})=>new Promise<void>((resolve,reject)=>{const req=indexedDB.open('draftroom-analysis-v1',1);req.onupgradeneeded=()=>{const db=req.result;db.createObjectStore('rows',{keyPath:'id'}).createIndex('snapshot','snapshot');db.createObjectStore('snapshots',{keyPath:'id'});};req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction(['rows','snapshots'],'readwrite');for(const row of rows)tx.objectStore('rows').put({...row,id:snapshot+'/'+row.key,snapshot,with:Float64Array.from(row.with),vs:Float64Array.from(row.vs),withKnown:Uint8Array.from(row.withKnown),vsKnown:Uint8Array.from(row.vsKnown)});tx.objectStore('snapshots').put({id:snapshot,touched:Date.now()});tx.oncomplete=()=>{db.close();resolve();};};}),{rows,snapshot:analysisSnapshot});
 await analyze(page);expect(server.artifactRequests).toBe(0);expect(server.shards).toBe(0);await diagnostics(page);await expect(page.locator('.analysis-diagnostics')).toContainText('from browser cache');
});

test('imports complete teams locally, edits uniform enemy pools and reports exact results without saving profiles',async({page})=>{
 const server=await backend(page,true);server.compact='good';
 const pools=[['122','164'],['122','56'],['84'],['51'],['267']];
 server.players=ROLES.map((r,i)=>({id:'scout-'+i,name:'Scout '+r,main_role:r,rank:null,version:1,role_pools:{Top:[],Jungle:[],Mid:[],ADC:[],Support:[],[r]:pools[i]}}));
 server.players[0].role_pools.Mid=['13'];
 server.teams=[{id:'team',name:'Scouted team',version:1,roster:Object.fromEntries(ROLES.map((r,i)=>[r,'scout-'+i])) as ScoutTeam['roster']}];
 await page.goto('/analysis');await example(page);await page.getByRole('button',{name:'Import enemy team',exact:true}).click();await page.getByLabel('Search scouting library').fill('Scouted');await page.getByRole('button',{name:'Open library'}).click();
 await expect(page.getByRole('button',{name:'Edit team Scouted team'})).toBeVisible();
 await page.goBack();
 await expect(page.getByLabel('Search scouting library')).toHaveValue('Scouted');
 await page.getByRole('button',{name:'Scouted team 5/5 players'}).click();
 await expect(page.getByRole('combobox',{name:/enemy population/})).toHaveCount(0);await analyze(page);await expect(page.getByRole('region',{name:'Composition analysis results'})).toContainText('Exact distribution over 3 legal enemy compositions');await expect(page.locator('.analysis-metrics>div').first().locator('b')).toHaveText('+0.333');await expect(page.locator('.analysis-metrics>div').filter({hasText:'Worst 10% average'})).toBeVisible();
 await expect(page.locator('.enemy-threats tbody tr')).toHaveCount(4);
 await expect(page.locator('.enemy-threats')).toContainText('33.3%');
 await page.getByRole('button',{name:'Remove Darius from enemy Top pool'}).click();await expect(page.getByRole('region',{name:'Composition analysis results'})).toHaveCount(0);await analyze(page);await expect(page.locator('.analysis-metrics>div').first().locator('b')).toHaveText('+1.000');expect(server.players[0].role_pools.Top).toEqual(['122','164']);
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/analysis-scouting-mobile.png',fullPage:true});
});
test('infers singleton exotic enemies and refuses an imported empty role without a silent general fallback',async({page})=>{
 const server=await backend(page);server.compact='good';await page.goto('/analysis');await example(page);await addCandidate(page,'enemy','Jungle','Renata Glasc');await analyze(page);
 await expect(page.getByRole('region',{name:'Composition analysis results'})).toContainText('Exact distribution over 2 legal enemy compositions');await diagnostics(page);await expect(page.locator('.analysis-diagnostics')).toContainText('Fixed champion');
 server.players=[{id:'empty',name:'Empty profile',main_role:'Mid',rank:null,version:1,role_pools:{Top:[],Jungle:[],Mid:['13'],ADC:[],Support:[]}}];
 await page.getByRole('button',{name:'Import enemy Top player',exact:true}).click();await page.getByRole('button',{name:'Empty profile Mid',exact:true}).click();await expect(page.getByRole('button',{name:'Analyze composition',exact:true})).toBeDisabled();await expect(page.getByRole('status').filter({hasText:'imported Top enemy pool is empty'})).toBeVisible();
 await page.getByRole('button',{name:'Remove enemy Top player',exact:true}).click();await analyze(page);
});

test('uses Room seat conventions and a single selectable candidate grid with explicit selections',async({page})=>{
 const server=await backend(page);server.compact='good';await page.goto('/analysis');await example(page);
 const top=page.getByRole('article',{name:'Top ally configuration',exact:true}),jungle=page.getByRole('article',{name:'Jungle ally configuration',exact:true});
 await expect(top.locator('.seat-top')).toContainText('Import player');await expect(top.locator('.player-identity')).toHaveAttribute('data-empty','true');await expect(top.locator('[data-champion="58"]')).toHaveCount(1);await expect(top.getByRole('button',{name:'Pick Renekton Top ally',exact:true})).toHaveAttribute('aria-pressed','true');
 await addCandidate(page,'ally','Top','Darius');
 await expect(top.locator('[data-champion="122"]')).toHaveCount(1);await expect(top.locator('[data-champion="122"]')).not.toHaveClass(/tile-selected/);await expect(top.locator('[data-champion="58"]')).toHaveClass(/tile-selected/);
 await top.getByRole('button',{name:'Pick Darius Top ally',exact:true}).click();await expect(top.locator('[data-champion="122"]')).toHaveClass(/tile-selected/);await expect(top.locator('[data-champion="58"]')).not.toHaveClass(/tile-selected/);
 await expect(page.getByLabel('Lock pick',{exact:true})).toHaveCount(0);await expect(top.getByRole('button',{name:'Change',exact:true})).toHaveCount(0);
 await top.getByRole('button',{name:'Pick Darius Top ally',exact:true}).click();await expect(top.locator('.tile-selected')).toHaveCount(0);await top.getByRole('button',{name:'Pick Darius Top ally',exact:true}).click();
 // The same champion can remain in another role's pool, visibly unavailable until freed.
 server.players=[{id:'flex',name:'Flex player',main_role:'Top',rank:'Diamond IV',version:1,role_pools:{Top:['122'],Jungle:['122','56'],Mid:['13'],ADC:[],Support:[]}}];
 await jungle.getByRole('button',{name:'Import ally Jungle player',exact:true}).click();await page.getByRole('button',{name:'Flex player Top',exact:true}).click();await expect(jungle.locator('.player-identity')).toContainText('Flex player');await expect(jungle.locator('.rank-badge')).toContainText('Diamond IV');await expect(jungle.getByRole('button',{name:'Pick Darius Jungle ally',exact:true})).toBeDisabled();await expect(jungle.locator('[data-champion="122"]')).toHaveClass(/tile-unavailable/);
 await top.getByRole('button',{name:'Remove Darius from ally Top pool',exact:true}).click();await expect(top.locator('[data-champion="122"]')).toHaveCount(0);await expect(jungle.getByRole('button',{name:'Pick Darius Jungle ally',exact:true})).toBeEnabled();
 await page.setViewportSize({width:1440,height:1050});await page.screenshot({path:'test-results/analysis-harmony-desktop.png',fullPage:true});await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/analysis-harmony-mobile.png',fullPage:true});
});

async function searchTeam(page:Page){
 const server=await backend(page);server.compact='good';const pools=[['58','43'],['64','13'],['103','7'],['202','22'],['89','40']];
 server.players=ROLES.map((r,i)=>({id:'ally-'+i,name:'Ally '+r,main_role:r,rank:null,version:1,role_pools:{Top:[],Jungle:[],Mid:[],ADC:[],Support:[],[r]:pools[i]}}));
 server.players[0].role_pools.Mid=['13'];server.teams=[{id:'allies',name:'Search team',version:1,roster:Object.fromEntries(ROLES.map((r,i)=>[r,'ally-'+i])) as ScoutTeam['roster']}];
 await page.goto('/analysis');await page.getByRole('button',{name:'Import ally team',exact:true}).click();await page.getByRole('button',{name:'Search team 5/5 players'}).click();return server;
}
test('keeps details independent, sorts headers, and explicitly selects a recommendation for analysis and variants',async({page})=>{
 const server=await searchTeam(page),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await expect(page.getByRole('button',{name:'Analyze composition',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Find best compositions',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'Find best compositions',exact:true}).click();const region=page.getByRole('region',{name:'Best composition recommendations',exact:true});await expect(region).toBeVisible();await expect(region).toContainText('32 compositions explored');await expect(region).toContainText('5 recommendations');await expect(page.getByLabel('Recommendation diversity')).toHaveValue('balanced');
 const table=region.locator('.recommendation-table tbody'),ids=await table.locator('tr').evaluateAll(rows=>rows.map(row=>Array.from(row.querySelectorAll('.recommendation-picks small')).map(i=>i.textContent)));
 for(const a of ids)for(const b of ids)if(a!==b)expect(a.filter(id=>b.includes(id)).length).toBeLessThanOrEqual(3);
 await expect(region.locator('.recommendation-table thead th')).toHaveCount(7);await expect(page.getByLabel('Sort composition recommendations')).toHaveCount(0);
 await page.getByLabel('Recommendation diversity').selectOption('overall');await region.getByRole('button',{name:'Show more',exact:true}).click();await expect(table.locator('tr')).toHaveCount(25);
 await region.getByRole('button',{name:'Sort by Standard deviation',exact:true}).click();await expect(region.locator('.recommendation-table th').nth(3)).toHaveAttribute('aria-sort','ascending');
 let values=await table.locator('tr').evaluateAll(rows=>rows.map(r=>Number(r.children[3].textContent)));expect(values).toEqual([...values].sort((a,b)=>a-b));
 await region.getByRole('button',{name:'Sort by Standard deviation',exact:true}).click();await expect(region.locator('.recommendation-table th').nth(3)).toHaveAttribute('aria-sort','descending');
 values=await table.locator('tr').evaluateAll(rows=>rows.map(r=>Number(r.children[3].textContent)));expect(values).toEqual([...values].sort((a,b)=>b-a));
 const beforePools=await page.locator('.setup-team.ally .analysis-candidates').evaluateAll(rows=>rows.map(r=>Array.from(r.querySelectorAll('[data-champion]')).map(c=>c.getAttribute('data-champion'))));
 await table.getByRole('button',{name:'View details',exact:true}).first().click();await expect(page.getByRole('region',{name:'Composition analysis results'})).toBeVisible();await expect(page.locator('.setup-team.ally .tile-selected')).toHaveCount(0);
 await expect(page.getByRole('region',{name:'Champion insights'})).toBeVisible();
 await expect(page.getByRole('region',{name:'Worst enemy compositions'})).toBeVisible();
 await expect(page.getByRole('tab',{name:'Allied picks'})).toHaveCount(0);
 await page.getByRole('button',{name:'Back to recommendations'}).click();await expect(table.locator('tr')).toHaveCount(25);await expect(region.locator('.recommendation-table th').nth(3)).toHaveAttribute('aria-sort','descending');
 const requests=server.artifactRequests;await table.getByRole('button',{name:'View details',exact:true}).first().click();await expect(page.getByRole('region',{name:'Composition analysis results'})).toBeVisible();expect(server.artifactRequests).toBe(requests);await page.getByRole('button',{name:'Back to recommendations'}).click();
 await page.getByLabel('Recommendation diversity').selectOption('high');await expect(region).toContainText('4 recommendations');await expect(region).toContainText('meet this diversity level');
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/composition-search-mobile.png',fullPage:true});
 await page.setViewportSize({width:1500,height:1100});await page.screenshot({path:'test-results/composition-search-desktop.png',fullPage:true});
 await table.getByRole('button',{name:'Select composition',exact:true}).first().click();await expect(region).toHaveCount(0);await expect(page.getByRole('button',{name:'Analyze composition',exact:true})).toBeEnabled();await expect(page.locator('.setup-team.ally .tile-selected')).toHaveCount(5);
 expect(await page.locator('.setup-team.ally .analysis-candidates').evaluateAll(rows=>rows.map(r=>Array.from(r.querySelectorAll('[data-champion]')).map(c=>c.getAttribute('data-champion'))))).toEqual(beforePools);
 const top=page.getByRole('article',{name:'Top ally configuration'});await top.locator('.tile-selected .champion-choice').click();await expect(page.getByRole('button',{name:'Find best compositions',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Find best compositions',exact:true}).click();await expect(region).toContainText('2 compositions explored');
 await page.getByRole('button',{name:'Unselect all ally picks',exact:true}).click();await expect(region).toHaveCount(0);await expect(page.getByText('32 legal allied compositions.',{exact:true})).toBeVisible();expect(server.players[0].role_pools.Mid).toEqual(['13']);expect(errors).toEqual([]);
});
test('cancels search loading and invalidates effective pool changes without letting an obsolete search publish',async({page})=>{
 const server=await searchTeam(page);server.compactDelay=600;const button=page.getByRole('button',{name:'Find best compositions',exact:true}),region=page.getByRole('region',{name:'Best composition recommendations',exact:true});
 await button.click();await expect.poll(()=>server.artifactRequests).toBeGreaterThan(0);await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.waitForTimeout(800);await expect(region).toHaveCount(0);await expect(button).toBeEnabled();
 server.compactDelay=0;server.delay=400;await button.click();await page.getByRole('button',{name:'Remove Karma from ally Top pool',exact:true}).click();await expect(page.locator('.analysis-progress')).toHaveCount(0);await page.waitForTimeout(600);await expect(region).toHaveCount(0);
 await button.click();await expect(region).toBeVisible();await expect(region).toContainText('16 compositions explored');
});
test('can cancel computation phases inside the Worker and retry without stale recommendations',async({page})=>{
 await page.addInitScript(()=>{const Base=Worker;window.Worker=class extends Base{constructor(...args:ConstructorParameters<typeof Base>){super(...args);this.addEventListener('message',event=>{const state=window as unknown as {cancelSearchPhase?:string;cancelledSearchPhase?:string};if(event.data.type==='progress'&&event.data.phase===state.cancelSearchPhase){state.cancelledSearchPhase=state.cancelSearchPhase;state.cancelSearchPhase=undefined;document.querySelectorAll('button').forEach(b=>{if(b.textContent==='Cancel')b.click();});}});}};});
 await searchTeam(page);const find=page.getByRole('button',{name:'Find best compositions',exact:true}),region=page.getByRole('region',{name:'Best composition recommendations'});
 for(const phase of ['generating','exploring','finalizing']){await page.evaluate(phase=>{(window as unknown as {cancelSearchPhase:string}).cancelSearchPhase=phase;},phase);await find.click();await expect.poll(()=>page.evaluate(()=>(window as unknown as {cancelledSearchPhase:string}).cancelledSearchPhase)).toBe(phase);await expect(find).toBeEnabled();await page.waitForTimeout(150);await expect(region).toHaveCount(0);}
 await find.click();await expect(region).toBeVisible();
});

test('shows five readable metrics and a symmetric histogram without a median marker',async({page})=>{
 const server=await backend(page);server.compact='good';await page.goto('/analysis');await example(page);await page.getByRole('button',{name:'Unselect all ally picks',exact:true}).click();await expect(page.locator('.setup-team.ally .tile-selected')).toHaveCount(0);await expect(page.locator('.analysis-run .primary')).toHaveCount(1);await analyze(page);const results=page.getByRole('region',{name:'Composition analysis results'});
 await expect(results.locator('.analysis-metrics>div')).toHaveCount(5);await expect(results.locator('.analysis-metrics>div').nth(2)).toContainText('Central 80% interval');await expect(results.locator('.metric-interval>b')).toHaveText('[-1.000, +2.000]');await expect(results.locator('.analysis-balance')).toHaveCount(0);
 const svg=results.locator('.analysis-histogram svg');const domain=await svg.evaluate(el=>[Number(el.getAttribute('data-domain-min')),Number(el.getAttribute('data-domain-max'))]);expect(domain[0]).toBe(-domain[1]);expect(domain[1]).toBeGreaterThanOrEqual(2);await expect(svg.locator('[data-marker]')).toHaveCount(4);await expect(svg.locator('[data-marker="Median"]')).toHaveCount(0);
 await expect(results.getByRole('button',{name:/Incomplete interaction coverage:/})).toBeVisible();await expect(results.locator('.analysis-diagnostics')).toHaveJSProperty('open',false);
 await page.setViewportSize({width:390,height:844});await results.getByRole('button',{name:/The 10th and 90th percentiles/}).focus();await expect(page.getByRole('tooltip',{includeHidden:true})).toBeVisible();const box=await page.getByRole('tooltip',{includeHidden:true}).boundingBox();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(390);await page.keyboard.press('Escape');await expect(page.getByRole('tooltip',{includeHidden:true})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/analysis-ergonomics-details-mobile.png',fullPage:true});await page.setViewportSize({width:1500,height:1100});await page.screenshot({path:'test-results/analysis-ergonomics-details-desktop.png',fullPage:true});
});
test('Unselect all retains imported profiles, candidate pools and bans, and enemy selections use the same toggle convention',async({page})=>{
 const server=await searchTeam(page);await page.getByRole('button',{name:'Pick Karma Top ally',exact:true}).click();await addCandidate(page,'enemy','Top','Darius');await addCandidate(page,'enemy','Top','Camille');
 const enemy=page.getByRole('article',{name:'Top enemy configuration'});await expect(enemy).toContainText('Equal pick chances');await enemy.getByRole('button',{name:'Pick Darius Top enemy',exact:true}).click();await expect(enemy.locator('[data-champion="122"]')).toHaveClass(/tile-selected/);
 await enemy.getByRole('button',{name:'Pick Camille Top enemy',exact:true}).click();await expect(enemy.locator('[data-champion="122"]')).not.toHaveClass(/tile-selected/);await expect(enemy.locator('[data-champion="164"]')).toHaveClass(/tile-selected/);
 await page.getByRole('button',{name:'Add analysis ban',exact:true}).click();await page.getByRole('textbox',{name:'Search champions'}).fill('Akali');await page.getByRole('button',{name:'Akali',exact:true}).click();
 await page.getByRole('button',{name:'Unselect all enemy picks',exact:true}).click();await expect(enemy.locator('.tile-selected')).toHaveCount(0);await expect(enemy.locator('[data-champion]')).toHaveCount(2);await expect(page.getByRole('button',{name:'Unban Akali',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Unselect all ally picks',exact:true}).click();await expect(page.locator('.setup-team.ally .tile-selected')).toHaveCount(0);await expect(page.locator('.setup-team.ally .player-identity')).toContainText(['Ally Top','Ally Jungle','Ally Mid','Ally ADC','Ally Support']);await expect(page.locator('.setup-team.ally [data-champion]')).toHaveCount(10);expect(server.players[0].role_pools.Mid).toEqual(['13']);
});
test('uses the role filter by default, allows exotic additions, and never falls back from an exhausted enemy pool',async({page})=>{
 const server=await backend(page);server.compact='good';await page.goto('/analysis');await example(page);await page.getByRole('button',{name:'Add enemy Jungle candidate',exact:true}).click();await expect(page.getByRole('button',{name:'Filter Jungle',exact:true})).toHaveAttribute('aria-pressed','true');await page.getByRole('textbox',{name:'Search champions'}).fill('Renata');await expect(page.getByRole('button',{name:'Renata Glasc',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Filter Jungle',exact:true}).click();await page.getByRole('button',{name:'Renata Glasc',exact:true}).click();await page.getByRole('button',{name:'Close candidate selector',exact:true}).click();await expect(page.getByRole('article',{name:'Jungle enemy configuration'}).locator('.tile-selected')).toHaveCount(0);await expect(page.getByRole('button',{name:'Analyze composition',exact:true})).toBeEnabled();
 await addCandidate(page,'enemy','Top','Darius');await addCandidate(page,'enemy','Top','Camille');for(const name of ['Darius','Camille']){await page.getByRole('button',{name:'Add analysis ban',exact:true}).click();await page.getByRole('textbox',{name:'Search champions'}).fill(name);await page.getByRole('button',{name,exact:true}).click();}
 await expect(page.getByRole('button',{name:'Analyze composition',exact:true})).toBeDisabled();await expect(page.getByRole('article',{name:'Top enemy configuration'})).toContainText('This pool has no available champions.');await expect(page.getByRole('article',{name:'Top enemy configuration'}).locator('[data-champion]')).toHaveCount(2);await expect(page.getByRole('alert')).toContainText('No legal composition');
});

test('enemy panels use the original distribution, filter locally and reset with the analysis',async({page})=>{
 const server=await backend(page);
 await page.goto('/analysis');await example(page);await analyze(page);
 await expect(page.getByRole('tab',{name:'Allied picks'})).toHaveCount(0);
 const threats=page.getByRole('region',{name:'Champion insights'});
 const worst=page.getByRole('region',{name:'Worst enemy compositions'});
 const requests=server.shards;
 await expect(threats.locator('tbody tr')).toHaveCount(4);
 const first=threats.locator('tbody tr').first();
 await expect(first).toContainText('Darius');
 await expect(first).toContainText('60.0%');
 await expect(first).toContainText('100.0%');
 await expect(first).toContainText('-0.800');
 await expect(first).toContainText('Lift 1.67×');
 await threats.getByLabel('Filter enemy picks by role').selectOption('Top');
 await expect(threats.locator('tbody tr')).toHaveCount(2);
 await expect(first).toContainText('60.0%');
 await threats.getByRole('button',{name:'Sort by Impact'}).click();
 await expect(first).toContainText('Camille');
 await threats.getByLabel('Filter enemy picks by role').selectOption('Mid');
 await expect(threats).toContainText('No variable enemy picks');
 await expect(worst).toContainText('complete legal population');
 await expect(worst.locator('details')).toHaveJSProperty('open',false);
 await expect(worst.getByRole('combobox')).toHaveCount(0);
 await worst.locator('summary').click();
 await expect(worst.locator('tbody tr')).toHaveCount(3);
 await expect(worst.locator('tbody tr').first()).toContainText('-1.000');
 await expect(worst).toContainText('diversified');
 expect(server.shards).toBe(requests);
 await addCandidate(page,'enemy','Top','Darius');
 await expect(worst).toHaveCount(0);await expect(threats).toHaveCount(0);
});

test('Monte Carlo enemy panels expand independently on mobile',async({page})=>{
 const server=await backend(page);server.large=true;
 await page.goto('/analysis');await example(page);await analyze(page);
 await expect(page.getByRole('tab',{name:'Allied picks'})).toHaveCount(0);
 const threats=page.getByRole('region',{name:'Champion insights'});
 const worst=page.getByRole('region',{name:'Worst enemy compositions'});
 await expect(worst).toContainText('100,000 simulated draws');
 await expect(threats).not.toContainText('200 draws');
 await expect(await diagnostics(page)).toContainText('200 draws');
 await worst.locator('summary').click();
 await page.setViewportSize({width:390,height:844});
 for(const section of [threats,worst]){
  await expect(section.locator('tbody tr')).toHaveCount(5);
  expect(await section.locator('.analysis-table-wrap').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await section.getByText('Show more').click();
  await expect(section.locator('tbody tr')).toHaveCount(25);
 }
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('pool analysis uses both teams and survives tab changes without a new job',async({page})=>{
 const server=await searchTeam(page);
 await page.getByRole('button',{name:'Find best compositions'}).click();
 const best=page.getByRole('tab',{name:'Best compositions'}),pool=page.getByRole('tab',{name:'Pool analysis'});
 await expect(best).toHaveAttribute('aria-selected','true');
 await page.getByLabel('Recommendation diversity').selectOption('high');
 const requests=server.artifactRequests;
 await pool.click();
 const results=page.getByRole('region',{name:'Pool analysis results'});
 await expect(results.locator('.analysis-metrics b')).toHaveCount(5);
 const insights=results.getByRole('region',{name:'Champion insights'});
 const allied=insights.getByRole('tab',{name:'Allied picks'}), enemies=insights.getByRole('tab',{name:'Enemy picks'});
 const impact=insights.getByRole('button',{name:'Sort by Impact'});
 const rows=insights.locator('tbody tr');
 await expect(allied).toHaveAttribute('aria-selected','true');
 await expect(insights.getByRole('button',{name:'Sort by Best 10% presence'})).toBeVisible();
 await expect(insights.locator('th').last()).toHaveAttribute('aria-sort','descending');
 await expect(rows).toHaveCount(5);
 await insights.getByRole('button',{name:'Show more'}).click();
 await expect(rows).toHaveCount(10);
 const values=await rows.locator('strong').evaluateAll(xs=>xs.map(x=>Number(x.textContent)));
 expect(values).toEqual([...values].sort((a,b)=>b-a));
 await expect(insights.locator('.ally-positive').first()).toBeVisible();
 await expect(insights.locator('.enemy-negative').first()).toBeVisible();
 await insights.screenshot({path:'test-results/insights-desktop.png'});
 await impact.click();
 await insights.getByLabel('Filter allied picks by role').selectOption('Mid');
 await expect(rows).toHaveCount(2);
 await enemies.click();
 await expect(insights.getByLabel('Filter enemy picks by role')).toHaveValue('all');
 await expect(insights.locator('th').last()).toHaveAttribute('aria-sort','ascending');
 await expect(insights.getByRole('button',{name:'Sort by Worst 10% presence'})).toBeVisible();
 await impact.click();
 await enemies.press('ArrowLeft');
 await expect(allied).toHaveAttribute('aria-selected','true');
 await expect(insights.getByLabel('Filter allied picks by role')).toHaveValue('Mid');
 await expect(insights.locator('th').last()).toHaveAttribute('aria-sort','ascending');
 await enemies.click();
 await expect(insights.locator('th').last()).toHaveAttribute('aria-sort','descending');
 const worst=results.getByRole('region',{name:'Worst matchups'});
 await expect(worst.locator('details')).toHaveJSProperty('open',false);
 await worst.locator('summary').click();
 await expect(worst.locator('li').first().locator('.portrait')).toHaveCount(10);
 await expect(worst.locator('li')).toHaveCount(5);
 await results.getByLabel('Filter enemy picks by role').selectOption('Top');
 await results.getByText('Calculation details',{exact:true}).click();
 const details=await results.locator('.analysis-diagnostics').innerText();
 await best.click();await expect(page.getByLabel('Recommendation diversity')).toHaveValue('high');
 await page.getByRole('button',{name:'View details'}).first().click();
 await expect(page.getByRole('region',{name:'Worst enemy compositions'})).toBeVisible();
 await expect(page.getByRole('tab',{name:'Allied picks'})).toHaveCount(0);
 await page.getByRole('button',{name:'Back to recommendations'}).click();await pool.click();
 await expect(results.getByLabel('Filter enemy picks by role')).toHaveValue('Top');
 expect(await results.locator('.analysis-diagnostics').innerText()).toEqual(details);
 expect(server.artifactRequests).toBe(requests);
 await results.getByText('Calculation details',{exact:true}).click();
 await results.screenshot({path:'test-results/pool-desktop.png'});
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await worst.screenshot({path:'test-results/pool-mobile.png'});
 await allied.click();
 await insights.getByLabel('Filter allied picks by role').selectOption('all');
 await expect(rows).toHaveCount(5);
 await insights.screenshot({path:'test-results/insights-mobile.png'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole('button',{name:'Remove Karma from ally Top pool'}).click();
 await expect(pool).toHaveCount(0);await expect(results).toHaveCount(0);
});

test('an edit during joint evaluation cancels the job and invalidates both tabs',async({page})=>{
 await searchTeam(page);
 await page.getByRole('button',{name:'Find best compositions'}).click();
 await expect(page.getByRole('region',{name:'Best composition recommendations'})).toBeVisible();
 await page.evaluate(()=>{(window as unknown as {samplingInterrupt:string}).samplingInterrupt='Remove Karma from ally Top pool';});
 await page.getByRole('tab',{name:'Pool analysis'}).click();
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {interruptedAt?:number}).interruptedAt)).toBeDefined();
 await expect(page.getByRole('tablist')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Find best compositions'})).toBeEnabled();
 await page.waitForTimeout(250);
 await expect(page.getByRole('region',{name:'Pool analysis results'})).toHaveCount(0);
});

test('anonymous, solo and duo pools bypass ranking and focus variable custom roles',async({page})=>{
 test.setTimeout(90000);
 const server=await backend(page);server.large=true;
 await page.addInitScript(()=>{
  const Base=Worker;
  window.Worker=class extends Base {
   postMessage(message:{type:string}){
    if(message.type==='search')document.body.dataset.ranked='true';
    super.postMessage(message);
   }
  };
 });
 await page.goto('/analysis');
 const btn=(name:string)=>page.getByRole('button',{name,exact:true});
 const result=page.getByRole('region',{name:'Pool analysis results'});
 const filter=result.getByLabel('Filter allied picks by role');
 const run=async()=>{
  await btn('Analyze pools').click();
  await expect(result).toBeVisible({timeout:30000});
  await expect(page.getByRole('tab',{name:'Best compositions'})).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveAttribute('data-ranked','true');
 };
 await expect(page.getByText('Solo Queue pick rates',{exact:true})).toHaveCount(10);
 await run();await expect(filter).toHaveValue('all');
 const visiblePicks=()=>result.locator('.enemy-threats tbody tr').evaluateAll(rows=>rows.map(row=>({
  pick:row.children[0].textContent,role:row.children[1].textContent,
  appearance:row.children[2].textContent,presence:row.children[3].textContent,
  magnitude:Math.abs(Number(row.querySelector('strong')?.textContent))
 })));
 const allied=await visiblePicks();
 expect(allied).toHaveLength(5);
 await result.getByRole('tab',{name:'Enemy picks'}).click();
 expect(await visiblePicks()).toEqual(allied);
 await expect(result.locator('.analysis-metrics b').first()).toHaveText('+0.000');
 await expect(result).toContainText('100,000 simulated draws');
 await result.getByRole('tab',{name:'Suggested bans'}).click();await expect(result.getByRole('status').filter({hasText:/identical options/})).toBeVisible();
 await addCandidate(page,'ally','Top','Darius');
 await expect(result).toHaveCount(0);
 await addCandidate(page,'ally','Top','Garen');
 await run();await expect(filter).toHaveValue('Top');
 const rows=result.locator('.enemy-threats tbody tr');
 await expect(rows).toHaveCount(2);
 await expect(result.locator('.enemy-threats')).toContainText('Darius');
 await filter.selectOption('Jungle');await expect(rows).toHaveCount(5);
 await result.getByRole('tab',{name:'Enemy picks'}).click();
 await expect(result.getByLabel('Filter enemy picks by role')).toHaveValue('all');
 await addCandidate(page,'ally','Jungle','Darius');await addCandidate(page,'ally','Jungle','Lee Sin');
 await run();await expect(filter).toHaveValue('custom');await expect(rows).toHaveCount(4);
 await result.screenshot({path:'test-results/duo-desktop.png'});
 await page.setViewportSize({width:390,height:844});
 await expect(result.getByRole('region',{name:'Worst matchups'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await result.getByRole('region',{name:'Champion insights'}).screenshot({path:'test-results/duo-mobile.png'});
 await btn('Pick Darius Top ally').click();
 await run();await expect(filter).toHaveValue('all'); // Jungle now has only one legal pick.
 await btn('Unselect all ally picks').click();await expect(result).toHaveCount(0);
 await expect(btn('Analyze pools')).toBeEnabled();
});

test('empty imported allies stay incomplete and the primary action follows the last manual candidate',async({page})=>{
 const server=await backend(page);server.large=true;
 server.players=[{id:'empty',name:'Empty profile',main_role:'Mid',rank:null,version:1,role_pools:{Top:[],Jungle:[],Mid:['13'],ADC:[],Support:[]}}];
 await page.goto('/analysis');
 const btn=(name:string)=>page.getByRole('button',{name,exact:true});
 await btn('Import ally Top player').click();await btn('Empty profile Mid').click();
 await expect(page.locator('.analysis-run .primary')).toBeDisabled();
 await expect(page.getByText(/remove the imported allied profile/)).toBeVisible();
 await btn('Remove ally Top player').click();await expect(btn('Analyze pools')).toBeEnabled();
 await example(page);await expect(btn('Analyze composition')).toBeEnabled();
 await btn('Remove Renekton from ally Top pool').click();await expect(btn('Analyze pools')).toBeEnabled();
 await addCandidate(page,'ally','Top','Darius');await expect(btn('Analyze composition')).toBeEnabled();
 await addCandidate(page,'ally','Top','Garen');await expect(btn('Find best compositions')).toBeEnabled();
 await btn('Pick Garen Top ally').click();await expect(btn('Analyze composition')).toBeEnabled();
 await btn('Unselect all ally picks').click();await expect(btn('Find best compositions')).toBeEnabled();
 await btn('Remove Darius from ally Top pool').click();await btn('Remove Garen from ally Top pool').click();
 await expect(btn('Analyze pools')).toBeEnabled();
 await expect(page.getByRole('article',{name:'Top ally configuration'})).toContainText('Solo Queue pick rate');
});

test('removing the last pick during partial simulation cancels stale results',async({page})=>{
 const server=await backend(page);server.large=true;
 await page.goto('/analysis');await addCandidate(page,'ally','Top','Darius',true);
 await page.evaluate(()=>{(window as unknown as {samplingInterrupt:string}).samplingInterrupt='Remove Darius from ally Top pool';});
 const run=page.getByRole('button',{name:'Analyze pools',exact:true});
 await run.click();
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {interruptedAt?:number}).interruptedAt)).toBeDefined();
 await expect(run).toBeEnabled();
 await page.waitForTimeout(500);
 await expect(page.getByRole('region',{name:'Pool analysis results'})).toHaveCount(0);
});

test('suggested bans aggregate flex picks and use the shared ten-ban list',async({page})=>{
 await backend(page);await page.goto('/analysis');await example(page);
 const btn=(name:string)=>page.getByRole('button',{name,exact:true});
 for(const name of ['Aatrox','Annie','Zed','Riven','Rammus','Garen','Lux','Sona','Ashe']){
  await btn('Add analysis ban').click();
  await page.getByRole('textbox',{name:'Search champions'}).fill(name);
  await btn(name).click();
 }
 await analyze(page);
 await expect(page.getByRole('tab',{name:'Enemy picks'})).toHaveAttribute('aria-selected','true');
 await page.getByLabel('Filter enemy picks by role').selectOption('Mid');
 const tab=page.getByRole('tab',{name:'Suggested bans'});
 await tab.click();
 await expect(page.getByLabel('Filter enemy picks by role')).toHaveCount(0);
 await expect(page.locator('.suggested-bans tbody')).toContainText('80.0%');
 await expect(btn('Ban Darius')).toHaveCount(1);
 await btn('Sort by Enemy presence').click();
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('button',{name:/Estimated mean after ban .* for Darius/}).focus();
 await expect(page.locator('.analysis-tooltip')).toContainText('Expected change');
 await page.keyboard.press('Escape');
 await btn('Ban Darius').click();
 await expect(page.getByText(/All ten bans/)).toBeVisible();
 await expect(tab).toHaveAttribute('aria-selected','true');
 await expect(btn('Add analysis ban')).toHaveCount(0);
 await btn('Unban Darius').click();
 await expect(tab).toHaveCount(0);
});

for(const detail of [false,true])test('suggested bans from '+(detail?'View details':'Pool analysis')+' preserve imported allies and invalidate search',async({page})=>{
 await page.addInitScript(()=>{
  const Base=Worker;
  window.Worker=class extends Base{
   postMessage(message:{type:string}){
    if(message.type!=='cancel')document.body.dataset.jobs=(document.body.dataset.jobs??'')+message.type;
    super.postMessage(message);
   }
  };
 });
 await searchTeam(page);
 await page.getByRole('button',{name:'Find best compositions',exact:true}).click();
 const region=page.getByRole('region',{name:'Best composition recommendations'});
 await expect(region).toBeVisible();
 if(detail){
  await page.getByLabel('Recommendation diversity').selectOption('overall');
  await region.getByRole('button',{name:'Show more'}).click();
  await region.locator('tbody tr').filter({hasText:'Renekton'}).first().getByRole('button',{name:'View details'}).click();
 }else await page.getByRole('tab',{name:'Pool analysis'}).click();
 const tab=page.getByRole('tab',{name:'Suggested bans'});
 await tab.click();
 const picks=await page.locator('.analysis-detail-picks').allTextContents();
 await page.getByRole('button',{name:'Ban Darius',exact:true}).click();
 await expect(page.getByText(/No legal ban improves/)).toBeVisible();
 await expect(tab).toHaveAttribute('aria-selected','true');
 await expect(region).toHaveCount(0);
 expect(await page.locator('.analysis-detail-picks').allTextContents()).toEqual(picks);
 await expect(page.locator('.setup-team.ally .tile-selected')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Remove Karma from ally Top pool'})).toBeVisible();
 await expect(page.locator('body')).toHaveAttribute('data-jobs',detail?'searchrunrun':'searchpoolpool');
 if(!detail)await page.getByRole('tab',{name:'Best compositions'}).click();
 await page.getByRole('button',{name:'Refresh recommendations'}).click();
 await expect(region).toBeVisible();
});

test('each exclusion recomputes the next ban without editing custom pools',async({page})=>{
 await backend(page);await page.goto('/analysis');await example(page);
 for(const name of ['Darius','Garen','Camille'])await addCandidate(page,'enemy','Top',name);
 await addCandidate(page,'enemy','Jungle','Nocturne',true);
 await analyze(page);
 await page.getByRole('tab',{name:'Suggested bans'}).click();
 const btn=(name:string)=>page.getByRole('button',{name,exact:true});
 await btn('Ban Darius').click();
 await btn('Ban Garen').click();
 await expect(page.getByText(/No legal ban improves/)).toBeVisible();
 for(const name of ['Darius','Garen']){
  await expect(btn('Unban '+name)).toBeVisible();
  await expect(btn('Remove '+name+' from enemy Top pool')).toHaveCount(1);
 }
});

test('reset controls detach local imports, preserve the other side and retain the seed',async({page})=>{
 const server=await searchTeam(page);
 const original=structuredClone([server.players,server.teams]);
 const btn=(name:string)=>page.getByRole('button',{name,exact:true});
 await expect(btn('Use example composition')).toHaveCount(0);
 await expect(btn('Unselect all ally picks')).toBeDisabled();
 await expect(btn('Reset team (enemy)')).toBeDisabled();
 await page.getByText('Simulation settings',{exact:true}).click();
 await page.getByLabel('Simulation seed').fill('987');
 await btn('Pick Karma Top ally').click();
 await addCandidate(page,'enemy','Top','Darius',true);
 await btn('Add analysis ban').click();
 await page.getByRole('textbox',{name:'Search champions'}).fill('Garen');
 await btn('Garen').click();
 await btn('Find best compositions').click();
 const recommendations=page.getByRole('region',{name:'Best composition recommendations'});
 await expect(recommendations).toBeVisible();
 await btn('Reset team (ally)').click();
 await expect(recommendations).toHaveCount(0);
 await expect(btn('Reset team (ally)')).toBeDisabled();
 await expect(page.locator('.setup-team.ally [data-champion]')).toHaveCount(0);
 await expect(page.locator('.setup-team.ally .imported-player')).toHaveCount(0);
 await expect(page.locator('.setup-team.enemy .tile-selected')).toHaveCount(1);
 await expect(btn('Unban Garen')).toBeVisible();
 await btn('Import ally team').click();await btn('Search team 5/5 players').click();
 await expect(page.locator('.setup-team.ally [data-champion]')).toHaveCount(10);
 await btn('Reset all').click();
 await expect(page.getByText('Solo Queue pick rates',{exact:true})).toHaveCount(10);
 await expect(btn('Unban Garen')).toHaveCount(0);
 await expect(btn('Reset all')).toBeDisabled();
 await expect(page.getByLabel('Simulation seed')).toHaveValue('987');
 expect([server.players,server.teams]).toEqual(original);
});

test('reset all clears running and completed analyses even with ten anonymous seats',async({page})=>{
 const server=await backend(page);server.large=true;server.delay=500;
 await page.goto('/analysis');
 const reset=page.getByRole('button',{name:'Reset all'});
 const run=page.getByRole('button',{name:'Analyze pools'});
 await expect(reset).toBeDisabled();
 await run.click();
 await expect.poll(()=>server.shards).toBeGreaterThan(0);
 await reset.click();
 await expect(page.locator('.analysis-progress')).toHaveCount(0);
 await page.waitForTimeout(650);
 await expect(page.locator('.analysis-results')).toHaveCount(0);
 server.delay=0;await run.click();
 await expect(page.locator('.analysis-results')).toBeVisible({timeout:30000});
 await reset.click();
 await expect(page.locator('.analysis-results')).toHaveCount(0);
 await expect(reset).toBeDisabled();
});

test.describe('mobile insights',()=>{
 test.use({hasTouch:true,viewport:{width:390,height:844}});
 test('column help opens on touch without changing the sort',async({page})=>{
  await backend(page);await page.goto('/analysis');await example(page);await analyze(page);
  const insights=page.getByRole('region',{name:'Champion insights'});
  const tooltip=page.locator('.analysis-tooltip');
  await insights.getByRole('button',{name:/Average change in draft advantage/}).tap();
  await expect(tooltip).toContainText('Association does not imply causation');
  await expect(insights.locator('th').last()).toHaveAttribute('aria-sort','ascending');
  await insights.getByRole('tab',{name:'Suggested bans'}).tap();
  await insights.getByRole('button',{name:/Bans are ranked/}).tap();
  await expect(tooltip).toContainText('enemy-only benefit');
  const box=await tooltip.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x+box!.width).toBeLessThanOrEqual(390);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y+box!.height).toBeLessThanOrEqual(844);
  await expect(insights.locator('th').nth(3)).toHaveAttribute('aria-sort','descending');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 });
});

test('partial scouting replaces the selected side and distinguishes vacancies from an empty pool',async({page})=>{
 const server=await backend(page,true);
 server.players=[{id:'p',name:'Scout',rank:null,main_role:'Jungle',role_pools:{Top:[],Jungle:['56'],Mid:[],ADC:[],Support:[]},version:1}];
 server.teams=[{id:'t',name:'Partial',version:1,roster:{Top:'p',Jungle:null,Mid:null,ADC:null,Support:null}}];
 await page.goto('/analysis');await example(page);
 const btn=(name:string)=>page.getByRole('button',{name,exact:true});
 const ally=page.locator('.analysis-role[aria-label*="ally"]');
 const before=await ally.allTextContents();
 await btn('Import enemy team').click();
 // Simulate a concurrent save only after the picker has rendered the earlier version.
 await expect(btn('Partial 1/5 players')).toBeVisible();
 server.teams[0].version++;
 await btn('Partial 1/5 players').click();
 await expect(page.getByText(/Team changed/)).toBeVisible();
 await btn('Retry').click();
 await btn('Partial 1/5 players').click();
 await expect(page.getByLabel('Top enemy configuration')).toContainText('No candidates for this role');
 await expect(page.getByLabel('Jungle enemy configuration')).toContainText('Solo Queue pick rates');
 expect(await ally.allTextContents()).toEqual(before);
});

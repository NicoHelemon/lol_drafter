import {decide} from './confirm';
import {test,expect,type Page} from '@playwright/test';
import {reconcileRolePools} from '../../src/domain/rolePools';
import {ROLES,type AccountProfile,type Room,type Role} from '../../src/domain/types';
import {champions,initialState} from '../../src/data/provider';
test('public guide leaves the saved account and room untouched and never initializes authentication',async({page})=>{
 const requests:string[]=[];page.on('request',r=>{if(r.url().startsWith('http://127.0.0.1:54321'))requests.push(r.url());});
 await page.addInitScript(()=>{localStorage.setItem('draftroom-current','existing-room');localStorage.setItem('sb-127-auth-token','existing-session-placeholder');});
 await page.goto('/guide');await expect(page.getByRole('navigation',{name:'Guide chapters'})).toBeVisible();
 expect(await page.evaluate(()=>({room:localStorage.getItem('draftroom-current'),session:localStorage.getItem('sb-127-auth-token')}))).toEqual({room:'existing-room',session:'existing-session-placeholder'});expect(requests).toEqual([]);
});
const guest='11111111-1111-4111-8111-111111111111',member='22222222-2222-4222-8222-222222222222';
const pools=()=>({Top:['58'],Jungle:[],Mid:['103'],ADC:[],Support:[]});
function session(registered:boolean){const now=Math.floor(Date.now()/1000),user={id:registered?member:guest,aud:'authenticated',role:'authenticated',email:registered?'player@example.test':undefined,is_anonymous:!registered,email_confirmed_at:registered?new Date().toISOString():undefined,created_at:new Date().toISOString(),app_metadata:{provider:registered?'email':'anonymous',providers:[registered?'email':'anonymous']},user_metadata:{}};const b=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString('base64url');return {access_token:`${b({alg:'HS256',typ:'JWT'})}.${b({sub:user.id,role:'authenticated',exp:now+3600,iat:now,email:user.email,is_anonymous:user.is_anonymous})}.dGVzdA`,refresh_token:registered?'test-registered-refresh':'test-guest-refresh',expires_in:3600,expires_at:now+3600,token_type:'bearer',user};}
async function mock(page:Page,{ready=true,legacy=false,signedIn=false,invitation=false,alreadyMember=false,live=false}={}){
 const anonymous=session(false),account=session(true);
 const state={profile:{user_id:member,display_name:'Nico',role_pools:pools(),version:1,onboarding_complete:true} as AccountProfile,room:null as Room|null,saves:0,requestedEmail:'',createdUid:null as string|null,loginName:legacy?null:'private_nico' as string|null,hasPassword:!legacy,passwordUpdates:0,recoveryRequests:0,signups:0,passwordLogins:[] as string[],invitationIssues:0,invitationToken:'',joins:0,joinError:'',joinedName:''};
 const invited:Room={id:'33333333-3333-4333-8333-333333333333',slug:'invited-room',name:'Invited room',host_id:'44444444-4444-4444-8444-444444444444',version:0,state:initialState('44444444-4444-4444-8444-444444444444','Host','ranked')};
 if(live)invited.state.phase='live';
 if(alreadyMember){invited.state.players.push({id:member,name:'Nico',role:null,pool:[]});state.room=invited;}
 if(signedIn)await page.addInitScript(value=>{if(!localStorage.getItem('sb-127-auth-token'))localStorage.setItem('sb-127-auth-token',JSON.stringify(value));},account);
 await page.route('http://127.0.0.1:54321/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname,body=['POST','PUT'].includes(req.method())?req.postDataJSON():null;let result:unknown=null,status=200;
  if(req.method()==='OPTIONS'){await route.fulfill({status:200,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});return;}
  if(path==='/auth/v1/signup'){
   if(body.password){state.signups++;state.loginName=body.data.login_name;state.hasPassword=true;state.profile={...state.profile,display_name:body.data.display_name,onboarding_complete:false,role_pools:{Top:[],Jungle:[],Mid:[],ADC:[],Support:[]}};result={user:account.user,session:null};}
   else result=anonymous;
  }else if(path==='/functions/v1/account-password-login'){
   state.passwordLogins.push(body.identifier);if(body.password==='valid-password')result={access_token:account.access_token,refresh_token:account.refresh_token};else{status=401;result={message:'Invalid login name, email or password'};}
  }else if(path==='/auth/v1/recover'){state.requestedEmail=body.email;state.recoveryRequests++;result={};}
  else if(path==='/auth/v1/verify'){if(body.token==='12345678')result=account;else{status=403;result={code:'otp_expired',msg:'The email code is invalid or expired'};}}
  else if(path==='/auth/v1/user'){if(req.method()==='PUT'){state.hasPassword=true;state.passwordUpdates++;}result=req.headers().authorization===`Bearer ${account.access_token}`?account.user:anonymous.user;}
  else if(path==='/auth/v1/logout')result={};
  else if(path.endsWith('/account_features'))result={email_login_ready:ready};
  else if(path.endsWith('/user_profiles'))result=[state.profile];
  else if(path.endsWith('/statistics_current'))result=[];
  else if(path.endsWith('/room_members'))result=[{user_id:member,last_seen:new Date().toISOString()}];
  else if(path.endsWith('/rooms')){
   const room=state.room;
   if(!room)result=[];
   else if(url.searchParams.get('select')==='id,name,slug,phase:state->>phase')
    result=[{id:room.id,slug:room.slug,name:room.name,phase:room.state.phase}];
   else result=[room];
  }
  else if(path.endsWith('/role_swap_requests')||path.endsWith('/pick_swap_requests'))result=[];
  else if(path.endsWith('/rpc/account_login_allowed'))result=state.room===null;
  else if(path.endsWith('/rpc/my_account_login'))result={login_name:state.loginName,has_password:state.hasPassword};
  else if(path.endsWith('/rpc/login_name_available'))result=body.proposed_name!=='taken_name';
  else if(path.endsWith('/rpc/set_my_login_name')){state.loginName=body.proposed_name;result=null;}
  else if(path.endsWith('/rpc/scout_spaces')||path.endsWith('/rpc/scout_permissions'))result=[];
  else if(path.endsWith('/scout_players')||path.endsWith('/scout_teams'))result=[];
  else if(path.endsWith('/rpc/save_my_role_pool')){
   if(body.expected_version!==state.profile.version){status=400;result={message:'Conflict: profile updated'};}
   else{state.saves++;state.profile={...state.profile,role_pools:{...state.profile.role_pools,[body.target_role]:body.new_pool},version:state.profile.version+1};result=state.profile;}
  }
  else if(path.endsWith('/rpc/save_my_profile')||path.endsWith('/rpc/save_my_player_profile')){
   if(path.endsWith('/save_my_player_profile')&&!('rank' in state.profile)){status=404;result={code:'PGRST202'};}
   else if(body.expected_version!==state.profile.version){status=400;result={message:'Conflict: profile updated'};}
   else{state.saves++;state.profile={...state.profile,...('new_rank' in body?{rank:body.new_rank,main_role:body.new_main_role}:{}),display_name:body.new_name,role_pools:body.new_pools,version:state.profile.version+1,onboarding_complete:true};result=state.profile;}
  }else if(path.endsWith('/rpc/create_room')){state.createdUid=body.initial_state.players[0].id;state.invitationToken=body.invite_token;if(state.profile.rank)body.initial_state.players[0].rank=state.profile.rank;state.room={id:'33333333-3333-4333-8333-333333333333',slug:'account-room',name:"Room alias's room",host_id:member,version:0,state:body.initial_state};result=state.room;}
  else if(path.endsWith('/rpc/issue_room_invitation')){state.invitationIssues++;result='b'.repeat(72);}
  else if(path.endsWith('/rpc/refresh_room_statistics'))result=state.room;
  else if(path.endsWith('/rpc/join_room')){
   state.joins++;
   if(state.joinError){status=400;result={message:state.joinError};}
   else if(!invitation||body.invite_token!=='b'.repeat(72)){status=400;result={message:'Room not found'};}
   else{state.joinedName=body.nickname;state.room=structuredClone(invited);state.room.state.players.push({id:signedIn||state.passwordLogins.length?member:guest,name:body.nickname,role:null,pool:[]});state.room.version++;result=state.room;}
  }
  else if(path.endsWith('/rpc/save_room')){if(body.expected_version!==state.room!.version){status=400;result={message:'Conflict: room updated'};}else{state.room!.state=reconcileRolePools(state.room!.state,body.next_state);state.room!.version++;result=state.room;}}
  else if(path.endsWith('/rpc/claim_role')){const before=structuredClone(state.room!.state);state.room!.state.players[0].role=body.new_role;if(body.new_role)state.room!.state.players[0].pool=[...state.profile.role_pools[body.new_role as Role]];state.room!.state=reconcileRolePools(before,state.room!.state);state.room!.version++;result=state.room;}
  else if(path.endsWith('/rpc/set_role_candidates')){state.room!.state.players[0].pool=body.champion_ids;state.room!.version++;result=state.room;}
  else if(path.endsWith('/rpc/leave_room')){state.room=null;result=null;}
  else if(path.endsWith('/rpc/heartbeat'))result=null;
  else throw Error('Unhandled mock route '+path);
  await route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(result)});
 });return state;
}
async function open(page:Page){await page.goto('/');await page.getByRole('button',{name:'Sign in',exact:true}).click();}
async function password(page:Page,value='new-valid-password'){await page.getByLabel('New password',{exact:true}).fill(value);await page.getByLabel('Confirm password',{exact:true}).fill(value);}
async function recovery(page:Page){await page.getByRole('button',{name:'Forgot password?',exact:true}).click();await page.getByLabel('Email address',{exact:true}).fill('player@example.test');await page.getByRole('button',{name:'Send recovery code',exact:true}).click();await page.getByLabel('Confirmation code',{exact:true}).fill('12345678');await page.getByRole('button',{name:'Verify code',exact:true}).click();}
const invitedUrl='/rooms/invited-room/setup#'+'b'.repeat(72);
test('a signed-in owner saves scouting profiles with ranks and can close the library without a false unsaved warning',async({page})=>{
 test.setTimeout(60000);
 await mock(page,{signedIn:true});let players:unknown[]=[];let discarded=0;
 page.on('dialog',async d=>{discarded++;await d.dismiss();});
 await page.route('http://127.0.0.1:54321/rest/v1/scout_players?*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(players)}));
 await page.route('http://127.0.0.1:54321/rest/v1/scout_teams?*',r=>r.fulfill({status:200,contentType:'application/json',body:'[]'}));
 await page.route('http://127.0.0.1:54321/rest/v1/rpc/save_scout_player',r=>{const b=r.request().postDataJSON();const p={id:'55555555-5555-4555-8555-555555555555',owner_id:member,name:b.new_name,main_role:b.new_role,rank:b.new_rank,role_pools:b.new_pools,version:1,updated_at:new Date().toISOString()};players=[p];return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(p)});});
 await page.goto('/');await page.getByRole('button',{name:'Library',exact:true}).click();
 await page.getByRole('tab',{name:/^Players/}).click();await page.getByRole('button',{name:'Create your first player',exact:true}).click();await page.getByLabel('Player name',{exact:true}).fill('Scout account');await page.getByLabel('Rank',{exact:true}).selectOption('Diamond III');
 await page.getByRole('button',{name:'Save player',exact:true}).click();await expect(page.locator('.library-results')).toContainText('Scout account');
 await page.getByRole('button',{name:'Close library',exact:true}).click();await expect(page.getByRole('dialog',{name:'Players and teams'})).toHaveCount(0);expect(discarded).toBe(0);
 await page.getByRole('button',{name:'Library',exact:true}).click();await page.getByRole('tab',{name:/^Players/}).click();await page.getByRole('button',{name:/Scout account/}).click();await expect(page.getByLabel('Rank',{exact:true})).toHaveValue('Diamond III');
});
for(const live of [false,true])test(`a signed-in invitee joins automatically once and opens the ${live?'live draft':'lobby'}`,async({page})=>{
 const server=await mock(page,{signedIn:true,invitation:true,live});
 await page.goto(invitedUrl);
 await expect(page.getByRole('region',{name:live?'Draft':'Room preparation',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:/^Join room/})).toHaveCount(0);
 expect(server.joins).toBe(1);expect(server.joinedName).toBe('Nico');
 expect(server.room!.state.players.find(p=>p.id===member)).toMatchObject({name:'Nico',role:null});
 await expect(page).toHaveURL(new RegExp(`/rooms/invited-room/${live?'draft':'setup'}#`));
});
test('an existing room member enters directly without sending a join request',async({page})=>{
 const server=await mock(page,{signedIn:true,invitation:true,alreadyMember:true});await page.goto(invitedUrl);
 await expect(page.getByRole('region',{name:'Room preparation'})).toBeVisible();expect(server.joins).toBe(0);
});
test('an inaccessible room URL without an invitation token never triggers automatic membership',async({page})=>{
 const server=await mock(page,{signedIn:true,invitation:true});await page.goto('/rooms/invited-room/setup');
 await expect(page.getByRole('alert')).toContainText('expired');expect(server.joins).toBe(0);expect(server.room).toBeNull();
});
test('an invalid invitation token is rejected without adding the signed-in user',async({page})=>{
 const server=await mock(page,{signedIn:true,invitation:true});await page.goto('/rooms/invited-room/setup#invalid');
 await expect(page.getByRole('alert')).toContainText('expired');expect(server.joins).toBe(1);expect(server.room).toBeNull();
});
test('an anonymous invitee still enters a display name and explicitly joins',async({page})=>{
 const server=await mock(page,{invitation:true});await page.goto(invitedUrl);
 await expect(page.getByRole('button',{name:/^Join room/})).toBeDisabled();expect(server.joins).toBe(0);
 await page.getByLabel('Display name',{exact:true}).fill('Guest name');expect(server.joins).toBe(0);
 await page.getByRole('button',{name:/^Join room/}).click();await expect(page.getByRole('region',{name:'Room preparation'})).toBeVisible();
 expect(server.joins).toBe(1);expect(server.joinedName).toBe('Guest name');
});
for(const mobile of [false,true])for(const storedSession of ['valid','missing','expired'] as const)test(`an anonymous ${storedSession} session with a reused room address opens Join on the first click (${mobile?'mobile':'desktop'})`,async({page})=>{
 const server=await mock(page,{invitation:true});
 if(mobile)await page.setViewportSize({width:390,height:844});
 await page.addInitScript(()=>localStorage.setItem('draftroom-current','invited-room'));
 if(storedSession!=='missing'){
  const stored=session(false);
  if(storedSession==='expired'){stored.expires_at=Math.floor(Date.now()/1000)-120;stored.expires_in=-120;}
  await page.addInitScript(value=>{if(!localStorage.getItem('sb-127-auth-token'))localStorage.setItem('sb-127-auth-token',JSON.stringify(value));},stored);
 }
 if(storedSession==='expired')await page.route('http://127.0.0.1:54321/auth/v1/token?*',route=>route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({code:'refresh_token_not_found',msg:'Invalid Refresh Token: Refresh Token Not Found'})}));
 const read=page.waitForResponse(r=>new URL(r.url()).pathname==='/rest/v1/rooms'&&r.request().method()==='GET');
 await page.goto(invitedUrl);await read;
 await page.getByLabel('Display name',{exact:true}).fill('Guest name');
 await expect(page.getByRole('button',{name:/^Join room/})).toBeEnabled();
 await expect(page).toHaveURL(new RegExp('/rooms/invited-room/setup#'+'b'.repeat(72)+'$'));
 await expect(page.getByRole('alert')).toHaveCount(0);expect(server.joins).toBe(0);
 await page.getByRole('button',{name:/^Join room/}).click();await expect(page.getByRole('region',{name:'Room preparation'})).toBeVisible();
 expect(server.joins).toBe(1);expect(server.joinedName).toBe('Guest name');
 await page.reload();await expect(page.getByRole('region',{name:'Room preparation'})).toBeVisible();expect(server.joins).toBe(1);
});
test('an anonymous stale room reference preserves the invitation until the server confirms actual expiry',async({page})=>{
 const server=await mock(page,{invitation:true});server.joinError='Room not found';
 await page.addInitScript(()=>localStorage.setItem('draftroom-current','invited-room'));
 const read=page.waitForResponse(r=>new URL(r.url()).pathname==='/rest/v1/rooms'&&r.request().method()==='GET');
 await page.goto(invitedUrl);await read;await page.getByLabel('Display name',{exact:true}).fill('Guest name');
 await expect(page.getByRole('button',{name:/^Join room/})).toBeEnabled();await expect(page.getByRole('alert')).toHaveCount(0);
 await page.getByRole('button',{name:/^Join room/}).click();await expect(page.getByRole('alert')).toContainText('expired');
 await expect(page.getByRole('button',{name:/Create room/})).toBeVisible();expect(server.joins).toBe(1);expect(server.room).toBeNull();
});
test('signing in from an invitation joins automatically after the account dialog closes',async({page})=>{
 const server=await mock(page,{invitation:true});await page.goto(invitedUrl);await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await page.getByLabel('Login name or email',{exact:true}).fill('PRIVATE_NICO');await page.getByLabel('Password',{exact:true}).fill('valid-password');
 await page.getByRole('dialog').getByRole('button',{name:'Sign in',exact:true}).click();
 await expect(page.getByRole('region',{name:'Room preparation'})).toBeVisible();expect(server.joins).toBe(1);expect(server.joinedName).toBe('Nico');
});
test('finishing initial profile setup preserves the invitation and then joins without another click',async({page})=>{
 const server=await mock(page,{signedIn:true,invitation:true});server.profile.onboarding_complete=false;
 await page.addInitScript(()=>localStorage.setItem('draftroom-current','invited-room'));await page.goto(invitedUrl);
 await expect(page.getByRole('heading',{name:'Set up your player profile',exact:true})).toBeVisible();expect(server.joins).toBe(0);
 await page.getByRole('button',{name:'Save profile',exact:true}).click();
 await expect(page.getByRole('region',{name:'Room preparation'})).toBeVisible();expect(server.joins).toBe(1);
});
for(const failure of ['Room is full','Room not found'])test(`a rejected automatic invitation reports ${failure} without retrying in a loop`,async({page})=>{
 const server=await mock(page,{signedIn:true,invitation:true});server.joinError=failure;await page.goto(invitedUrl);
 await expect(page.getByRole('alert')).toContainText(failure==='Room not found'?'expired':failure);expect(server.joins).toBe(1);
 if(failure==='Room not found'){await expect(page.getByRole('button',{name:/Create room/})).toBeVisible();expect(server.room).toBeNull();return;}
 await page.getByRole('button',{name:'Dismiss error',exact:true}).click();
 await page.getByRole('button',{name:'Account menu'}).click();await page.getByRole('button',{name:'My profile',exact:true}).click();await expect(page.getByRole('button',{name:'Close account',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'Close account',exact:true}).click();await expect(page.getByRole('button',{name:/^Join room/})).toBeEnabled();expect(server.joins).toBe(1);
 server.joinError='';await page.getByRole('button',{name:/^Join room/}).click();
 await expect(page.getByRole('region',{name:'Room preparation'})).toBeVisible();expect(server.joins).toBe(2);
});
test('password sign-in closes the dialog, remembers the session and creates rooms with the profile display name',async({page})=>{
 const server=await mock(page);server.profile={...server.profile,main_role:'Top',rank:'Diamond III',role_pools:{...pools(),Jungle:['64'],ADC:['202'],Support:['89']}};await open(page);await page.getByLabel('Login name or email',{exact:true}).fill('PRIVATE_NICO');await page.getByLabel('Password',{exact:true}).fill('wrong-password');await page.getByRole('dialog').getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('alert')).toContainText('Invalid login');
 await page.getByLabel('Password',{exact:true}).fill('valid-password');await page.getByRole('dialog').getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);expect(server.saves).toBe(0);await expect(page.getByLabel('Display name',{exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Account menu'}).click();await page.getByRole('button',{name:'My profile',exact:true}).click();await expect(page.getByRole('dialog',{name:'My profile'})).not.toContainText('private_nico');await page.getByLabel('Display name',{exact:true}).fill('Room name');await page.getByRole('button',{name:'Save profile',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);await page.reload();await expect(page.getByRole('button',{name:'Account menu'})).toContainText('Room name');
 await expect(page.getByLabel('Display name',{exact:true})).toHaveCount(0);await page.getByRole('button',{name:/Create room/}).click();await expect(page.getByRole('region',{name:'Room preparation'})).toBeVisible();expect(server.createdUid).toBe(member);expect(server.room?.state.players[0].name).toBe('Room name');expect(server.loginName).toBe('private_nico');expect(server.profile.display_name).toBe('Room name');await expect(page.getByRole('button',{name:'My profile',exact:true})).toHaveCount(0);
 expect(server.room?.state.players[0].role).toBeNull();
 await page.getByRole('group',{name:'Mid role',exact:true}).getByRole('button',{name:'Join',exact:true}).click();await expect(page.getByRole('group',{name:'Mid role',exact:true}).locator('.rank-badge')).toContainText('Diamond III');await expect(page.getByRole('group',{name:'Mid role',exact:true}).locator('.pool-tile')).toHaveCount(1);await page.getByRole('button',{name:'Add champion to Mid pool',exact:true}).click();await page.getByRole('textbox',{name:'Search champions'}).fill('Akali');await page.getByRole('button',{name:'Akali',exact:true}).click();await page.getByRole('button',{name:'Close',exact:true}).click();expect(server.profile.role_pools.Mid).toEqual(['103']);
 await page.getByRole('button',{name:'Save my Mid pool',exact:true}).click(); await decide(page, 'Replace pool');await expect.poll(()=>server.saves).toBe(2);expect(server.profile).toMatchObject({display_name:'Room name',rank:'Diamond III',main_role:'Top',role_pools:{Top:['58'],Jungle:['64'],Mid:['103','84'],ADC:['202'],Support:['89']}});expect(server.recoveryRequests).toBe(0);
});
test('new registration separates names, rejects a taken name and confirms email only once',async({page})=>{
 const server=await mock(page);await open(page);await page.getByRole('tab',{name:'Create account',exact:true}).click();await page.getByLabel('Email address',{exact:true}).fill('player@example.test');await page.getByLabel('Login name',{exact:true}).fill('taken_name');await page.getByLabel('Password',{exact:true}).fill('new-valid-password');await page.getByLabel('Confirm password',{exact:true}).fill('new-valid-password');await page.getByLabel('Room display name',{exact:true}).fill('Visible room name');await page.getByRole('button',{name:'Create account',exact:true}).click();await expect(page.getByRole('alert')).toContainText('already taken');expect(server.signups).toBe(0);
 await page.getByLabel('Login name',{exact:true}).fill('Private_New');await page.getByRole('button',{name:'Create account',exact:true}).click();await page.getByLabel('Confirmation code',{exact:true}).fill('11111111');await page.getByRole('button',{name:'Verify code',exact:true}).click();await expect(page.getByRole('alert')).toContainText('invalid or expired');await page.getByLabel('Confirmation code',{exact:true}).fill('12345678');await page.getByRole('button',{name:'Verify code',exact:true}).click();await expect(page.getByRole('dialog',{name:'My profile'})).not.toContainText('private_new');await expect(page.getByLabel('Display name',{exact:true})).toHaveValue('Visible room name');expect(server.hasPassword).toBe(true);expect(server.passwordUpdates).toBe(0);await expect(page.getByRole('heading',{name:'Set up your player profile',exact:true})).toBeVisible();await page.reload();await expect(page.getByRole('heading',{name:'Set up your player profile',exact:true})).toBeVisible();await page.getByRole('button',{name:'Edit Mid pool',exact:true}).click();await page.getByRole('textbox',{name:'Search champions'}).fill('Ahri');await page.getByRole('button',{name:'Ahri',exact:true}).click();await page.getByRole('button',{name:'Save profile',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);expect(server.profile.onboarding_complete).toBe(true);expect(server.profile.role_pools.Mid).toEqual(['103']);await page.reload();await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('signed-in legacy account sets its first private login and password without recreating its profile',async({page})=>{
 const server=await mock(page,{legacy:true,signedIn:true});const before=structuredClone(server.profile);await page.goto('/');await page.getByRole('button',{name:'Account menu'}).click();await page.getByRole('button',{name:'My profile',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('Finish setting up your account');await page.getByLabel('Login name',{exact:true}).fill('My_Private_Login');await password(page);await page.getByRole('button',{name:'Save login and password',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);expect(server.loginName).toBe('my_private_login');expect(server.profile).toEqual(before);expect(server.passwordUpdates).toBe(1);expect(server.recoveryRequests).toBe(0);expect(server.signups).toBe(0);
});
test('signed-out legacy account recovers access and adds its first password without losing pools',async({page})=>{
 const server=await mock(page,{legacy:true});const before=structuredClone(server.profile);await open(page);await recovery(page);await page.getByLabel('Login name',{exact:true}).fill('Legacy_Login');await password(page);await page.getByRole('button',{name:'Save login and password',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);expect(server.profile).toEqual(before);expect(server.loginName).toBe('legacy_login');expect(server.recoveryRequests).toBe(1);expect(server.signups).toBe(0);
});
test('forgotten password keeps the existing login name and profile',async({page})=>{
 const server=await mock(page);const before=structuredClone(server.profile);await open(page);await recovery(page);await expect(page.getByLabel('Login name',{exact:true})).toHaveValue('private_nico');await expect(page.getByLabel('Login name',{exact:true})).toBeDisabled();await password(page);await page.getByRole('button',{name:'Save password',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);expect(server.passwordUpdates).toBe(1);expect(server.profile).toEqual(before);
});
test('email setup gate preserves guest entry and password sign-in while blocking new confirmation emails',async({page})=>{
 const server=await mock(page,{ready:false});await open(page);await expect(page.getByRole('dialog')).toContainText('Account email is being configured');await expect(page.getByRole('dialog').getByRole('button',{name:'Sign in',exact:true})).toBeEnabled();await page.getByRole('tab',{name:'Create account',exact:true}).click();await expect(page.getByRole('button',{name:'Create account',exact:true})).toBeDisabled();expect(server.recoveryRequests).toBe(0);await page.getByRole('button',{name:'Close account',exact:true}).click();await page.getByRole('button',{name:'Create room',exact:true}).click();await page.getByLabel('Display name',{exact:true}).fill('Guest');await expect(page.getByRole('dialog').getByRole('button',{name:'Create room'})).toBeEnabled();
});

test('role departure clears candidates and the observers area releases the role while preserving personal lists',async({page})=>{
 const server=await mock(page,{signedIn:true});await page.goto('/');await page.getByRole('button',{name:/Create room/}).click();const mid=page.getByRole('group',{name:'Mid role',exact:true}),top=page.getByRole('group',{name:'Top role',exact:true});await expect(page.getByRole('region',{name:'Lobby observers',exact:true})).toContainText('Nico');await mid.getByRole('button',{name:'Join',exact:true}).click();await expect(mid.locator('.pool-tile')).toHaveCount(1);await top.getByRole('button',{name:'Join',exact:true}).click();await expect(mid.locator('.pool-tile')).toHaveCount(0);await expect(top.locator('.pool-tile')).toHaveCount(1);await mid.getByRole('button',{name:'Join',exact:true}).click();await expect(top.locator('.pool-tile')).toHaveCount(0);await expect(mid.locator('.pool-tile')).toHaveCount(1);await expect(page.locator('.actions').getByRole('button',{name:'Observe',exact:true})).toHaveCount(0);await page.getByRole('region',{name:'Lobby observers',exact:true}).getByRole('button',{name:'Become observer',exact:true}).click();await expect(mid.locator('.pool-tile')).toHaveCount(0);await expect(page.getByRole('region',{name:'Lobby observers',exact:true})).toContainText('Nico');expect(server.profile.role_pools.Mid).toEqual(['103']);expect(server.saves).toBe(0);
});

test('Copy invitation survives returning from home, recovers a lost token and provides a manual clipboard fallback',async({page})=>{
 const server=await mock(page,{signedIn:true});await page.addInitScript(()=>{
  const scope=window as unknown as {copiedInvitations:string[];denyInvitationCopy:boolean};scope.copiedInvitations=[];scope.denyInvitationCopy=false;
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(text:string)=>{if(scope.denyInvitationCopy)throw Error('Clipboard blocked');scope.copiedInvitations.push(text);}}});
 });
 const copied=()=>page.evaluate(()=>(window as unknown as {copiedInvitations:string[]}).copiedInvitations);
 await page.goto('/');await page.getByRole('button',{name:/Create room/}).click();const button=page.getByRole('button',{name:'Copy invitation',exact:true});await button.click();await expect.poll(copied).toHaveLength(1);const original=(await copied())[0];expect(original).toContain('#'+server.invitationToken);expect(server.invitationIssues).toBe(0);
 await page.goto('/');await page.getByRole('link',{name:'Return to room'}).click();await expect(page.getByRole('region',{name:'Room preparation'})).toBeVisible();await button.click();await expect.poll(copied).toEqual([original]);expect(server.invitationIssues).toBe(0);
 await page.evaluate(()=>localStorage.removeItem('draftroom-invitation:22222222-2222-4222-8222-222222222222:account-room'));await page.goto('/');await page.getByRole('link',{name:'Return to room'}).click();await expect(button).toBeVisible();const before=structuredClone(server.room);await button.click();await expect.poll(()=>server.invitationIssues).toBe(1);await expect.poll(copied).toHaveLength(1);expect((await copied())[0]).toContain('#'+'b'.repeat(72));expect(server.room).toEqual(before);
 await page.reload();await expect(button).toBeVisible();await page.evaluate(()=>(window as unknown as {denyInvitationCopy:boolean}).denyInvitationCopy=true);await button.click();const manual=page.getByRole('dialog',{name:'Copy invitation link'});await expect(manual).toBeVisible();await expect(manual.getByLabel('Invitation link',{exact:true})).toHaveValue(new URL('/rooms/account-room/setup#'+'b'.repeat(72),page.url()).href);expect(server.invitationIssues).toBe(1);
 await manual.getByRole('button',{name:'Close invitation link'}).click();await page.getByRole('button',{name:'Leave room',exact:true}).click(); await decide(page, 'Leave room');await expect(page.getByRole('button',{name:/Create room/})).toBeVisible();expect(await page.evaluate(()=>localStorage.getItem('draftroom-invitation:22222222-2222-4222-8222-222222222222:account-room'))).toBeNull();
});

test('new rooms default to Open draft and seat geometry stays aligned across names, ranks, owners and compact pools',async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width:1800,height:1200});const server=await mock(page,{signedIn:true});await page.goto('/');await page.getByRole('button',{name:'Create room',exact:true}).click();
 await expect(page.getByRole('radio',{name:'Open'})).toBeChecked();expect(server.room!.state.openDraft).toBe(true);expect(server.room!.state.draftMode).toBe('tournament');
 await expect(page.getByRole('radio')).toHaveCount(3);
 const s=server.room!.state;s.players=[{id:member,name:'Nicolas',rank:'Diamond III',role:'Mid',pool:['50','69','7','54','516','58','13','517','8','31']},{id:guest,name:'A player with a longer nickname',role:'ADC',pool:['202','51','222','21','22']}];
 s.lineups={ally:{Top:{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',name:'John bot',main_role:'Top',rank:null},Jungle:{id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',name:'A profile with a longer nickname',main_role:'Jungle',rank:'Gold IV'}},enemy:{Jungle:{id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',name:'John doe',main_role:'Jungle',rank:'Challenger'},Support:{id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',name:'Imported support',main_role:'Support',rank:null}}};
 s.rolePools={ally:Object.fromEntries(ROLES.map(r=>[r,['58','122','164','54','86']])),enemy:Object.fromEntries(ROLES.map(r=>[r,['58','122','164','54','86']]))};await page.reload();
 async function aligned(live:boolean){
  const seats=page.locator('.draft-cell');await expect(seats).toHaveCount(10);
  const positions=await seats.evaluateAll(nodes=>nodes.map(n=>{const rect=n.getBoundingClientRect(),identity=n.querySelector('.board-seat,.lobby-seat')!,tile=n.querySelector('.primary-pick,.board-add')!.getBoundingClientRect();// Match the same inset after reflecting the allied desktop cells.
    const fromRight = innerWidth >= 760 && n.classList.contains('ally');
    return {y:tile.top-rect.top,x:fromRight?rect.right-tile.right:tile.left-rect.left,h:identity.getBoundingClientRect().height};}));
  expect(Math.max(...positions.map(p=>p.y))-Math.min(...positions.map(p=>p.y))).toBeLessThanOrEqual(1);expect(Math.max(...positions.map(p=>p.x))-Math.min(...positions.map(p=>p.x))).toBeLessThanOrEqual(1);expect(new Set(positions.map(p=>p.h)).size).toBe(1);
  const overflows=await seats.locator('.board-seat,.lobby-seat').evaluateAll(nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+1).length);expect(overflows).toBe(0);
 }
 await aligned(false);await expect(page.getByRole('group',{name:'Mid role',exact:true}).locator('.identity-name')).toHaveText('Nicolas');await expect(page.getByRole('group',{name:'Mid role',exact:true}).locator('.identity-main')).toContainText('HOST');
 await page.screenshot({path:'test-results/alignment-lobby-desktop.png',fullPage:true});await page.setViewportSize({width:1100,height:1000});await aligned(false);await page.setViewportSize({width:390,height:844});await aligned(false);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/alignment-lobby-mobile.png',fullPage:true});
 await page.setViewportSize({width:1800,height:1200});await page.getByRole('button',{name:'Start draft',exact:false}).click();await aligned(true);await expect(page.getByRole('region',{name:'Mid ally picks',exact:true}).getByRole('button',{name:'Save pool',exact:true})).toBeVisible();
 server.room!.state.picks.ally=[{role:'Top',championId:'58'}];await page.reload();await aligned(true);await page.screenshot({path:'test-results/alignment-draft-desktop.png',fullPage:true});
 await page.setViewportSize({width:1100,height:1000});await aligned(true);await page.setViewportSize({width:390,height:844});await aligned(true);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/alignment-draft-mobile.png',fullPage:true});
});
test('direct library links require account access for anonymous sessions',async({page})=>{
 await mock(page);
 await page.goto('/library');
 await expect(page.getByRole('dialog',{name:'Account access'})).toBeVisible();
 await expect(page.locator('.lib-page')).toHaveCount(0);
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
test('optional preferences, independent pools, large lists and stale versions', async ({ page }) => {
  const server = await mock(page, { signedIn: true });
  const ids = champions.slice(0, 43).map((c) => c.id);
  server.profile = {
    ...server.profile,
    main_role: 'Mid',
    rank: 'Master',
    role_pools: { Top: ids, Jungle: ids.slice(0, 20), Mid: ['103'], ADC: [], Support: [] },
  };
  const btn = (label: string) => button(page, label);
  await page.route('**/rest/v1/statistics_current?*', (r) =>
    r.fulfill({ json: [{ snapshot_id: 'fixture' }] }),
  );
  await page.route('**/rest/v1/statistics_role_catalogues?*', (r) =>
    r.fulfill({ json: [{ catalogue: initialState('demo', 'test').roleCatalogue }] }),
  );
  await page.goto('/');
  await page.getByRole('button',{name:'Account menu'}).click();await btn('My profile').click();
  const main = page.getByLabel('Main role', { exact: true }),
    rank = page.getByLabel('Rank', { exact: true });
  await expect(btn('Edit Mid pool')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.lib-role').first().locator('.lib-tiles button')).toHaveCount(43);
  await expect(page.locator('.lib-role').nth(1).locator('.lib-tiles button')).toHaveCount(20);
  await page.locator('.lib-role').first().locator('.lib-tiles button').last().click();
  await main.selectOption('ADC');
  await rank.selectOption('Diamond II');
  await btn('Edit Support pool').click();
  await expect(main).toHaveValue('ADC');
  await expect(btn('Filter Support')).toHaveAttribute('aria-pressed', 'true');
  await btn('Filter Support').click();
  await btn('Ahri').click();
  await btn('Leona').click();
  await btn('Remove Leona from Support').click();
  await btn('Save profile').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(server.profile).toMatchObject({
    rank: 'Diamond II',
    main_role: 'ADC',
    role_pools: { Top: ids.slice(0, 42), Mid: ['103'], Support: ['103'] },
  });
  await page.reload();
  await page.getByRole('button',{name:'Account menu'}).click();await btn('My profile').click();
  await expect(btn('Edit Bottom pool')).toHaveAttribute('aria-pressed', 'true');
  await main.selectOption('');
  await rank.selectOption('');
  await page.goBack(); await decide(page, 'Cancel');
  await expect(main).toHaveValue('');
  server.profile.version++;
  await btn('Save profile').click();
  await expect(page.getByRole('alert')).toContainText('Conflict');
  await expect(rank).toHaveValue('');
  await btn('Reload profile').click(); await decide(page, 'Discard changes');
  await expect(rank).toHaveValue('Diamond II');
  await main.selectOption('');
  await rank.selectOption('');
  await btn('Save profile').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(server.profile).toMatchObject({
    main_role: null,
    rank: null,
    role_pools: { Mid: ['103'], Support: ['103'] },
  });
});
test('legacy preview rejects unsupported fields without partial writes or lost changes', async ({ page }) => {
  const server = await mock(page, { signedIn: true });
  await page.goto('/');
  await page.getByRole('button',{name:'Account menu'}).click();await button(page, 'My profile').click();
  await page.getByLabel('Rank', { exact: true }).selectOption('Master');
  await button(page, 'Save profile').click();
  await expect(page.getByRole('alert')).toContainText('cannot be saved');
  await expect(page.getByLabel('Rank', { exact: true })).toHaveValue('Master');
  expect(server.saves).toBe(0);
  await page.keyboard.press('Escape'); await decide(page, 'Cancel');
  await expect(button(page, 'Cancel')).toBeVisible();
  await button(page, 'Cancel').click(); await decide(page, 'Discard changes');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
for (const destination of ['library', 'invitation']) {
  test('defer setup after sign-in and continue to ' + destination, async ({ page }) => {
    const server = await mock(page, { invitation: true });
    server.profile = { ...server.profile, onboarding_complete: false, rank: 'Master', main_role: 'Top' };
    const before = structuredClone(server.profile);
    await page.goto(destination === 'library' ? '/' : invitedUrl);
    await button(page, destination === 'library' ? 'Library' : 'Sign in').click();
    await page.getByLabel('Login name or email').fill('private_nico');
    await page.getByLabel('Password', { exact: true }).fill('valid-password');
    await page.getByRole('dialog').getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByLabel('Rank', { exact: true }).selectOption('');
    await button(page, 'Set up later').click(); await decide(page, 'Cancel');
    expect(server.saves).toBe(0);
    await button(page, 'Set up later').click(); await decide(page, 'Set up later');
    if (destination === 'library') await expect(button(page, 'Create your first player')).toBeVisible();
    else {
      await expect(page.getByRole('region', { name: 'Room preparation' })).toBeVisible();
      expect(server.joins).toBe(1);
    }
    expect(server.profile).toEqual({ ...before, version: before.version + 1, onboarding_complete: true });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Set up your player profile' })).toHaveCount(0);
  });
}
test('settings, sign-out and reauthentication leave game fields untouched', async ({ page }) => {
  const server = await mock(page, { signedIn: true });
  server.profile = { ...server.profile, main_role: 'Top', rank: 'Gold I' };
  const before = structuredClone(server.profile);
  await page.goto('/');
  await page.getByRole('button',{name:'Account menu'}).click();await button(page, 'Account settings').click();
  await expect(page.getByRole('dialog')).toContainText('private_nico');
  await button(page, 'Change password').click();
  await password(page);
  await button(page, 'Save password').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(server.passwordUpdates).toBe(1);
  await page.getByRole('button',{name:'Account menu'}).click();await button(page, 'Sign out').click();
  await button(page, 'Sign in').click();
  await page.getByLabel('Login name or email').fill('private_nico');
  await page.getByLabel('Password', { exact: true }).fill('valid-password');
  await page.getByRole('dialog').getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('button',{name:'Account menu'}).click();await button(page, 'My profile').click();
  await expect(page.getByLabel('Rank', { exact: true })).toHaveValue('Gold I');
  expect(server.profile).toEqual(before);
  expect(server.saves).toBe(0);
});

test('access tabs support keyboard navigation and guest entry keeps the invitation', async ({page}) => {
  const server=await mock(page,{invitation:true});
  await page.setViewportSize({width:390,height:844});
  await page.goto(invitedUrl);
  await button(page,'Sign in').click();
  const dialog=page.getByRole('dialog',{name:'Account access'});
  const signIn=dialog.getByRole('tab',{name:'Sign in'});
  const create=dialog.getByRole('tab',{name:'Create account'});
  await expect(signIn).toHaveAttribute('aria-selected','true');
  await page.getByLabel('Password',{exact:true}).fill('not-submitted');
  await signIn.focus();
  await page.keyboard.press('ArrowRight');
  await expect(create).toBeFocused();
  await expect(create).toHaveAttribute('aria-selected','true');
  await expect(page.getByLabel('Password',{exact:true})).toHaveValue('');
  await expect(page.getByLabel('Email address')).toHaveAttribute('autocomplete','email');
  expect(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth)).toBe(true);
  await page.keyboard.press('ArrowLeft');
  await expect(signIn).toBeFocused();
  await button(page,'Continue as a guest').click();
  await expect(dialog).toHaveCount(0);
  await page.getByLabel('Display name',{exact:true}).fill('Visitor');
  await page.getByRole('button',{name:/^Join room/}).click();
  await expect(page.getByRole('region',{name:'Room preparation'})).toBeVisible();
  expect(server.joinedName).toBe('Visitor');
  expect(server.passwordLogins).toEqual([]);
});

for (const create of [false,true]) test('library invitation waits for confirmation after deferred '+(create?'signup':'sign-in'),async({page})=>{
 const server=await mock(page);
 server.profile.onboarding_complete=false;
 let accepted=0;
 await page.route('**/rpc/scout_invitation',route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
  const body=route.request().postDataJSON();
  expect(body.code).toBe('pending-library');
  if(body.accept_link)accepted++;
  return route.fulfill({json:{name:'Friday',joined:false,id:null},headers:{'access-control-allow-origin':'*'}});
 });
 await page.goto('/library#join=pending-library');
 if(create){
  await page.getByRole('tab',{name:'Create account',exact:true}).click();
  for(const [field,value] of Object.entries({'Email address':'player@example.test','Login name':'Private_New','Password':'new-valid-password','Confirm password':'new-valid-password','Room display name':'Visible room name'}))
   await page.getByLabel(field,{exact:true}).fill(value);
  await button(page,'Create account').click();
  await page.getByLabel('Confirmation code',{exact:true}).fill('12345678');
  await button(page,'Verify code').click();
 }else{
  await page.getByLabel('Login name or email').fill('private_nico');
  await page.getByLabel('Password',{exact:true}).fill('valid-password');
  await page.getByRole('dialog').getByRole('button',{name:'Sign in',exact:true}).click();
 }
 await button(page,'Set up later').click();
 await expect(page.getByRole('dialog',{name:'Library invitation'})).toContainText('Friday');
 expect(accepted).toBe(0);
 await button(page,'Cancel').click();
 expect(accepted).toBe(0);expect(new URL(page.url()).hash).toBe('');
});

test('home account menu closes on Escape and outside click, and never shows the private login', async ({ page }) => {
  await mock(page, { signedIn: true });
  await page.goto('/');
  const identity = page.getByRole('button', { name: 'Account menu' });
  await expect(identity).toHaveText('Nico');
  await identity.press('Enter');
  const menu = page.getByRole('group', { name: 'Account', exact: true });
  await expect(menu.getByRole('button')).toHaveText(['My profile', 'Account settings', 'Sign out']);
  await expect(page.locator('body')).not.toContainText('private_nico');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(identity).toBeFocused();
  await identity.click();
  await expect(menu).toBeVisible();
  await page.locator('.home-logo').click();
  await expect(menu).toHaveCount(0);
  await page.getByRole('link', { name: 'Open analysis' }).click();
  await expect(page).toHaveURL(/\/analysis$/);
});

test('returning from an invitation and cancelling Library authentication do not join or redirect', async ({ page }) => {
  const server = await mock(page, { invitation: true });
  await page.goto(invitedUrl);
  await expect(page.getByRole('link', { name: 'Open analysis' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to home' }).click();
  await page.getByRole('button', { name: 'Library' }).click();
  await expect(page.getByRole('dialog')).toContainText('personal and shared libraries');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  expect(server.joins).toBe(0);
});

test('guide practice uses real picks, candidates and history without touching the session or the network backend',async({page})=>{
 const requests:string[]=[]
 page.on('request',r=>{if(r.url().includes(':54321/')||r.url().includes('/lib/client.ts'))requests.push(r.url())})
 await page.addInitScript(()=>{
 localStorage.setItem('draftroom-current','existing-room')
 localStorage.setItem('draftroom-show-best-fits','false')
 localStorage.setItem('sb-127-auth-token','session-placeholder')
 })
 await page.goto('/guide#pick')
 const storage=()=>page.evaluate(()=>({...localStorage}))
 const before=await storage()
 await page.getByText('Try on the board').click()
 const button=(name:string)=>page.getByRole('button',{name,exact:true})
 const vacant=button('Choose Support enemy pick')
 await vacant.click()
 await page.getByLabel('Search champions').fill('ksante')
 await page.getByRole('dialog').getByRole('button',{name:/^K.Sante$/}).click()
 const selected=page.locator('.enemy .primary-pick [data-champion="897"]')
 const prompt=page.locator('.practice-prompt')
 await expect(prompt).toHaveText('K’Sante picked. Support pool unchanged.')
 await expect(selected).toBeVisible()
 await button('Undo').click();await expect(vacant).toBeVisible()
 await expect(prompt).toHaveText('Try K’Sante as enemy Support')
 await button('Redo').click();await expect(selected).toBeVisible()
 await expect(prompt).toHaveText('K’Sante picked. Support pool unchanged.')
 await button('Add Support enemy candidates').click()
 await expect(page.locator('.cc-strip button')).toHaveCount(5)
 await expect(page.locator('.cc-strip')).not.toContainText(/K.Sante/)
 await page.locator('.cc-strip button').first().click()
 await expect(prompt).toHaveText('K’Sante picked. Support pool edited.')
 await page.keyboard.press('Escape')
 await page.getByRole('button',{name:/^Remove K.Sante enemy$/}).click()
 await expect(prompt).toHaveText('Try K’Sante as enemy Support')
 await button('Undo').click()
 await expect(prompt).toHaveText('K’Sante picked. Support pool edited.')
 await button('Draft settings').click()
 await page.getByLabel('Show best fits').uncheck()
 await page.keyboard.press('Escape')
 await button('Reset').click();await expect(vacant).toBeVisible()
 await expect(prompt).toHaveText('Try K’Sante as enemy Support')
 await page.getByRole('link',{name:'Exit practice'}).click()
 await expect(page.locator('h1')).toContainText('outside the pool')
 expect(await storage()).toEqual(before)
 expect(requests).toEqual([])
})

test('a member can browse while the host starts the draft and loses the shortcut on expiry', async ({page}) => {
  const server = await mock(page, {signedIn:true, invitation:true, alreadyMember:true});
  await page.goto(invitedUrl);
  await expect(page.getByRole('region',{name:'Room preparation'})).toBeVisible();
  await page.getByRole('link',{name:'Draftroom',exact:true}).click();
  const shortcut = page.getByRole('link',{name:'Return to room'});
  await expect(shortcut).toHaveAttribute('href','/rooms/invited-room/setup');
  const mutations: string[] = [];
  page.on('request', r => {
    if (/rpc\/(heartbeat|join_room|leave_room)$/.test(r.url())) mutations.push(r.url());
  });
  server.room!.state.phase='live';
  server.room!.version++;
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(shortcut).toHaveAttribute('href','/rooms/invited-room/draft');
  await expect(page).toHaveURL('/');
  expect(mutations).toEqual([]);
  await shortcut.click();
  await expect(page.getByRole('heading',{name:'Draft board'})).toBeVisible();
  expect(server.joins).toBe(0);
  await page.getByRole('link',{name:'Draftroom',exact:true}).click();
  await expect(shortcut).toBeVisible();
  server.room=null;
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(shortcut).toHaveCount(0);
  expect(await page.evaluate(()=>localStorage.getItem('draftroom-current'))).toBeNull();
});

test('failed room creation preserves membership and a successful replacement leaves only the old room', async ({page}) => {
  const server = await mock(page, {signedIn:true, invitation:true, alreadyMember:true});
  const previous = server.room!;
  previous.id = '55555555-5555-4555-8555-555555555555';
  const departures: string[] = [];
  await page.route('**/rpc/leave_room', async route => {
    departures.push(route.request().postDataJSON().room_id);
    await route.fulfill({json:null});
  });
  await page.goto(invitedUrl);
  await expect(page.getByRole('region',{name:'Room preparation'})).toBeVisible();
  await page.getByRole('link',{name:'Draftroom',exact:true}).click();
  const shortcut = page.getByRole('link',{name:'Return to room'});
  await expect(shortcut).toBeVisible();
  await page.route('**/rpc/create_room', route => route.fulfill({status:400,json:{message:'Creation failed'}}), {times:1});
  const create = page.getByRole('button',{name:/Create room/});
  await create.click();
  await decide(page, 'Leave and create room');
  await expect(page.getByRole('alert')).toContainText('Creation failed');
  await expect(shortcut).toHaveAttribute('href','/rooms/invited-room/setup');
  expect(departures).toEqual([]);
  await create.click();
  await decide(page, 'Leave and create room');
  await expect(page).toHaveURL(/\/rooms\/account-room\/setup/);
  expect(departures).toEqual([previous.id]);
});

test('an unavailable membership check keeps the shortcut recoverable without opening the room', async ({ page }) => {
  await mock(page, { signedIn: true, alreadyMember: true });
  await page.addInitScript(() => localStorage.setItem('draftroom-current', 'invited-room'));
  let offline = true;
  await page.route('**/rest/v1/rooms?*', route =>
    offline ? route.fulfill({ status: 500, json: { message: 'Unavailable' } }) : route.fallback(),
  );
  const failed = page.waitForResponse(r => r.url().includes('/rest/v1/rooms?') && r.status() === 500);
  await page.goto('/');
  await failed;
  const shortcut = page.getByRole('link', { name: 'Return to room' });
  await expect(shortcut).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('draftroom-current'))).toBe('invited-room');
  offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(shortcut).toHaveAttribute('href', '/rooms/invited-room/setup');
  await expect(page).toHaveURL('/');
});

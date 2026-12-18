import {useEffect,useState} from 'react';
import {ROLES,type Role,type Team,type State,type ScoutPlayer,type ScoutTeam,type RoleCatalogue} from '../domain/types';
import {RANKS} from '../domain/scouting';
import {roleName} from '../domain/roles';
import {RoleIcon} from './RoleIcon';
import {Search,Portrait,names} from './Champions';
import {accountRoleCatalogue} from '../lib/accounts';
import {readLibrary,saveScoutPlayer,saveScoutTeam,deleteScoutEntry,newScoutPlayer,newScoutTeam,type ScoutLibrary} from '../lib/scouting';
import RankBadge from './RankBadge';
import PlayerSearch from './PlayerSearch';
import {errorMessage} from '../lib/errors';

export function ScoutingLibrary({onClose}:{onClose:()=>void}){
 const [library,setLibrary]=useState<ScoutLibrary>({players:[],teams:[]}),[tab,setTab]=useState<'players'|'teams'>('players'),[query,setQuery]=useState(''),[sort,setSort]=useState('name'),[filterRole,setFilterRole]=useState('all'),[filterRank,setFilterRank]=useState('all'),[player,setPlayer]=useState<ScoutPlayer|null>(null),[team,setTeam]=useState<ScoutTeam|null>(null),[role,setRole]=useState<Role>('Top'),[catalogue,setCatalogue]=useState<RoleCatalogue>(),[busy,setBusy]=useState(true),[error,setError]=useState('');
 const refresh=async()=>setLibrary(await readLibrary());
 useEffect(()=>{let active=true;void readLibrary().then(l=>{if(active)setLibrary(l);}).catch(e=>{if(active)setError(errorMessage(e));}).finally(()=>{if(active)setBusy(false);});void accountRoleCatalogue().then(c=>{if(active)setCatalogue(c);}).catch(()=>{});return()=>{active=false;};},[]);
 const dirty=!!player&&JSON.stringify(player)!==JSON.stringify(library.players.find(p=>p.id===player.id)??newScoutPlayer(player.main_role))||!!team&&JSON.stringify(team)!==JSON.stringify(library.teams.find(t=>t.id===team.id)??newScoutTeam());
 const close=()=>{if(!busy&&(!dirty||confirm('Discard unsaved library changes?')))onClose();};
 async function act(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn();await refresh();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
 function changeTab(next:'players'|'teams'){if(dirty&&!confirm('Discard unsaved library changes?'))return;setTab(next);setPlayer(null);setTeam(null);setQuery('');setError('');}
 function edit(entry:ScoutPlayer|ScoutTeam){if(dirty&&!confirm('Discard unsaved library changes?'))return;if('roster' in entry){setTeam(structuredClone(entry));setPlayer(null);setRole('Top');}else{setPlayer(structuredClone(entry));setRole(entry.main_role);setTeam(null);}setError('');}
 const editing=!!player||!!team;
 const alpha=(a:ScoutPlayer|ScoutTeam,b:ScoutPlayer|ScoutTeam)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base',numeric:true});
 const players=library.players.filter(p=>p.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())&&(filterRole==='all'||p.main_role===filterRole)&&(filterRank==='all'||(filterRank==='none'?!p.rank:p.rank?.split(' ')[0]===filterRank))).sort((a,b)=>(sort==='role'?ROLES.indexOf(a.main_role)-ROLES.indexOf(b.main_role):sort==='rank'?RANKS.indexOf(b.rank??'')-RANKS.indexOf(a.rank??''):0)||alpha(a,b));
 const teams=library.teams.filter(t=>t.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).sort(alpha);
 return <div className="modal-backdrop scouting-backdrop" onClick={close}><section className="modal scouting-library" role="dialog" aria-modal="true" aria-label="Players and teams" onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close();}}}>
  <div className="section-heading"><h2>Players & teams</h2><button aria-label="Close library" disabled={busy} onClick={close}>×</button></div>
  <nav className="library-tabs" role="tablist" aria-label="Library navigation">{(['players','teams'] as const).map(kind=><button key={kind} role="tab" aria-selected={tab===kind} disabled={busy} onClick={()=>changeTab(kind)}>{kind==='players'?'Players':'Teams'} <small>{library[kind].length}</small></button>)}</nav>
  {error&&<p className="account-error" role="alert">{error} <button disabled={busy} onClick={()=>{if(dirty&&!confirm('Discard unsaved library changes and reload?'))return;void act(async()=>{setPlayer(null);setTeam(null);});}}>Reload</button></p>}
  {busy&&!editing&&<p role="status">Loading library…</p>}
  {!editing&&<>
   <div className="library-toolbar"><button className="primary" disabled={busy} onClick={()=>{if(tab==='players'){setPlayer(newScoutPlayer());setRole('Top');}else {setTeam(newScoutTeam());setRole('Top');}}}>New {tab==='players'?'player':'team'}</button><input aria-label="Search library" placeholder={tab==='players'?'Search players…':'Search teams…'} value={query} onChange={e=>setQuery(e.target.value)}/>{tab==='players'&&<><select aria-label="Sort players" value={sort} onChange={e=>setSort(e.target.value)}><option value="name">Name A–Z</option><option value="role">Main role</option><option value="rank">Highest rank</option></select><select aria-label="Filter main role" value={filterRole} onChange={e=>setFilterRole(e.target.value)}><option value="all">All roles</option>{ROLES.map(r=><option key={r} value={r}>{roleName(r)}</option>)}</select><select aria-label="Filter rank" value={filterRank} onChange={e=>setFilterRank(e.target.value)}><option value="all">All ranks</option>{[...new Set(RANKS.map(r=>r.split(' ')[0]))].map(r=><option key={r}>{r}</option>)}<option value="none">Rank not set</option></select></>}</div>
   <div className="library-results library-grid">{tab==='players'?players.map(p=><button key={p.id} className="library-card player-card" aria-label={`Edit player ${p.name}`} disabled={busy} onClick={()=>edit(p)}><RoleIcon role={p.main_role}/><b>{p.name}</b><span>{roleName(p.main_role)}</span><RankBadge rank={p.rank}/></button>):teams.map(t=><button key={t.id} className="library-card team-card" aria-label={`Edit team ${t.name}`} disabled={busy} onClick={()=>edit(t)}><b>{t.name}</b><span className="team-card-roster">{ROLES.map(r=><span key={r}><RoleIcon role={r}/><span>{library.players.find(p=>p.id===t.roster[r])?.name??'Missing player'}</span></span>)}</span></button>)}</div>
   {!busy&&!(tab==='players'?players:teams).length&&<p className="muted">{query||filterRole!=='all'||filterRank!=='all'?'No matching entries.':`No ${tab} yet.`}</p>}
  </>}
  {editing&&<div className="library-editor">
  {busy&&!player&&!team?<p role="status">Loading library…</p>:tab==='players'&&player?<>
   <div className="section-heading"><h3>{player.id?'Edit player':'New player'}</h3></div>
   <div className="library-fields"><label>Player name<input maxLength={32} value={player.name} disabled={busy} onChange={e=>setPlayer({...player,name:e.target.value})}/></label><label>Main role<select aria-label="Main role" value={player.main_role} disabled={busy} onChange={e=>{const r=e.target.value as Role;setPlayer({...player,main_role:r});setRole(r);}}>{ROLES.map(r=><option key={r} value={r}>{roleName(r)}</option>)}</select></label><label>Rank<select aria-label="Rank" value={player.rank??''} disabled={busy} onChange={e=>setPlayer({...player,rank:e.target.value||null})}><option value="">Not specified</option>{RANKS.map(r=><option key={r}>{r}</option>)}</select></label></div><RankBadge rank={player.rank}/>
   <div className="personal-role-tabs" role="tablist" aria-label="Player champion pools">{ROLES.map(r=><button key={r} role="tab" aria-selected={role===r} disabled={busy} onClick={()=>setRole(r)}><RoleIcon role={r}/>{roleName(r)} <small>{player.role_pools[r].length}</small></button>)}</div>
   <div className="pool-tiles library-pool" aria-label={`${roleName(role)} profile candidates`}>{player.role_pools[role].map(id=><div className="pool-tile" key={id}><Portrait id={id}/><button className="remove-champion" aria-label={`Remove ${names[id]} from profile pool`} disabled={busy} onClick={()=>setPlayer({...player,role_pools:{...player.role_pools,[role]:player.role_pools[role].filter(c=>c!==id)}})}>×</button></div>)}</div>
   <Search key={role} initialRole={role} catalogue={catalogue} selected={player.role_pools[role]} blocked={new Set(player.role_pools[role])} disabled={busy} onChoose={id=>setPlayer({...player,role_pools:{...player.role_pools,[role]:[...player.role_pools[role],id]}})}/>
   <div className="library-actions"><button className="primary" disabled={busy||!player.name.trim()} onClick={()=>void act(async()=>{await saveScoutPlayer(player);setPlayer(null);})}>Save player</button>{player.id&&<button disabled={busy} onClick={()=>{if(confirm(`Delete ${player.name} from your library?`))void act(async()=>{await deleteScoutEntry(player,'player');setPlayer(null);});}}>Delete player</button>}</div>
  </>:tab==='teams'&&team?<>
   <h3>{team.id?'Edit team':'New team'}</h3><label>Team name<input maxLength={32} value={team.name} disabled={busy} onChange={e=>setTeam({...team,name:e.target.value})}/></label>
   <div className="personal-role-tabs team-role-tabs" role="tablist" aria-label="Team positions">{ROLES.map(r=><button key={r} role="tab" aria-selected={role===r} disabled={busy} onClick={()=>setRole(r)}><span><RoleIcon role={r}/>{roleName(r)}</span><small>{library.players.find(p=>p.id===team.roster[r])?.name??'Choose player'}</small></button>)}</div>
   <div className="team-roster-editor"><label><span><RoleIcon role={role}/>{roleName(role)}</span><PlayerSearch key={role} role={role} players={library.players} value={team.roster[role]} used={ROLES.filter(other=>other!==role).map(other=>team.roster[other])} disabled={busy} onChoose={id=>setTeam({...team,roster:{...team.roster,[role]:id}})}/></label></div>
   <small className="muted">Five different players, one per role. Their main role is a suggestion; the team position determines which pool is loaded.</small>
   <div className="library-actions"><button className="primary" disabled={busy||!team.name.trim()||ROLES.some(r=>!team.roster[r])||new Set(Object.values(team.roster)).size!==5} onClick={()=>void act(async()=>{await saveScoutTeam(team);setTeam(null);})}>Save team</button>{team.id&&<button disabled={busy} onClick={()=>{if(confirm(`Delete ${team.name}? The player profiles will stay.`))void act(async()=>{await deleteScoutEntry(team,'team');setTeam(null);});}}>Delete team</button>}</div>
  </>:<div className="library-empty"><h3>{tab==='players'?'Player profiles':'Team rosters'}</h3><p>{tab==='players'?'Choose a player or create a profile with a rank and champion pools.':'Choose a team or assemble five player profiles.'}</p></div>}
  </div>}
 </section></div>;
}

export function ScoutImportPicker({team,role,state,busy,onChoose,onClose,onManage}:{team:Team;role:Role|null;state:State;busy:boolean;onChoose:(entry:ScoutPlayer|ScoutTeam)=>void;onClose:()=>void;onManage:()=>void}){
 const [library,setLibrary]=useState<ScoutLibrary>({players:[],teams:[]}),[query,setQuery]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;void readLibrary().then(l=>{if(active)setLibrary(l);}).catch(e=>{if(active)setError(errorMessage(e));}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[]);
 const q=query.trim().toLocaleLowerCase();
 const options=role?[...library.players].sort((a,b)=>Number(b.main_role===role)-Number(a.main_role===role)||a.name.localeCompare(b.name)).filter(p=>p.name.toLocaleLowerCase().includes(q)):library.teams.filter(t=>(t.name+' '+Object.values(t.roster).map(id=>library.players.find(p=>p.id===id)?.name??'').join(' ')).toLocaleLowerCase().includes(q));
 return <div className="modal-backdrop" onClick={()=>{if(!busy)onClose();}}><section className="modal scouting-import" onKeyDown={e=>{if(e.key==="Escape"&&!busy){e.stopPropagation();onClose()}}} role="dialog" aria-modal="true" aria-label={role?'Import player':'Import team'} onClick={e=>e.stopPropagation()}>
  <div className="section-heading"><h2>{role?`Import player for ${roleName(role)}`:'Import team'} <small>{team==='ally'?'Ally team':'Enemy team'}</small></h2><button aria-label="Close import" disabled={busy} onClick={onClose}>×</button></div>
  <input autoFocus aria-label={role?'Search players':'Search teams'} placeholder={role?'Search by player name…':'Search teams or players…'} value={query} onChange={e=>setQuery(e.target.value)}/>
  {loading&&<p role="status">Loading suggestions…</p>}{error&&<p className="account-error" role="alert">{error}</p>}
  <div className="import-results">{options.map(entry=>{
   const used=!!role&&ROLES.some(r=>r!==role&&state.lineups?.[team]?.[r]?.id===entry.id);
   return <button key={entry.id} className="import-result" disabled={busy||used} onClick={()=>onChoose(entry)}><span><b>{entry.name}</b>{'main_role' in entry?<small className="player-facts"><span>{roleName(entry.main_role)} ({entry.rank??'Rank not set'})</span><span>{entry.role_pools[role!].length} candidates for {roleName(role!)}</span></small>:<small className="import-roster">{ROLES.map(r=><span key={r}><RoleIcon role={r}/>{library.players.find(p=>p.id===entry.roster[r])?.name??'Missing player'}</span>)}</small>}</span>{used?<small>Already assigned</small>:<span aria-hidden="true">↗</span>}</button>;
  })}{!loading&&!options.length&&<p className="muted">{query?'No matching entries.':role?'No player profiles yet.':'No teams yet.'}</p>}</div>
  <button disabled={busy} onClick={onManage}>Manage players & teams</button>
 </section></div>;
}

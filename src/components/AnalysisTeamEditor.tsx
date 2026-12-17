import {useEffect,useState} from 'react';
import {ROLES,type Role,type RoleCatalogue} from '../domain/types';
import {roleName} from '../domain/roles';
import {readLibrary,type ScoutLibrary} from '../lib/scouting';
import {errorMessage} from '../lib/errors';
import {type AnalysisTeam,seatPool,editAnalysisPool,importAnalysisPlayer,importAnalysisTeam,removeAnalysisPlayer} from '../analysis/teams';
import {names,Portrait,Search} from './Champions';
import {RoleIcon} from './RoleIcon';
import PlayerIdentity from './PlayerIdentity';

type Picker={role:Role;kind:'pool'|'fixed'};
export default function AnalysisTeamEditor({side,team,onChange,selected,onSelect,catalogue,blocked=new Set<string>()}:{side:'ally'|'enemy';team:AnalysisTeam;onChange:(team:AnalysisTeam)=>void;selected?:Partial<Record<Role,string>>;onSelect?:(role:Role,id?:string)=>void;catalogue?:RoleCatalogue;blocked?:Set<string>}){
 const [picker,setPicker]=useState<Picker|null>(null),[importing,setImporting]=useState<Role|'team'|null>(null),[library,setLibrary]=useState<ScoutLibrary>(),[query,setQuery]=useState(''),[error,setError]=useState('');
 useEffect(()=>{if(!importing)return;let live=true;setLibrary(undefined);setError('');setQuery('');void readLibrary().then(l=>{if(live)setLibrary(l);}).catch(e=>{if(live)setError(errorMessage(e));});return()=>{live=false;};},[importing]);
 const fixed=(role:Role,id?:string)=>{const next=structuredClone(team);next.seats[role].fixed=id;onChange(next);};
 const mode=(role:Role,value:string)=>{const next=structuredClone(team);next.seats[role].poolEnabled=value!=='general';delete next.seats[role].fixed;if(value==='fixed')next.seats[role].fixed='';onChange(next);};
 const title=side==='ally'?'Ally':'Enemy';
 return <section className={`setup-team ${side} analysis-team-editor`} aria-label={`${title} team configuration`}>
  <div className="setup-team-title"><h2>{title} team</h2><button className="small-button scout-import-button" aria-label={`Import ${side} team`} onClick={()=>setImporting('team')}>Import team</button>{team.source&&<span className="imported-team-name">{team.source.name}</span>}</div>
  <div className="analysis-role-grid">{ROLES.map(role=>{
   const seat=team.seats[role],pool=seatPool(seat,role),choice=side==='ally'?selected?.[role]:seat.fixed;
   const kind=seat.fixed!==undefined?'fixed':seat.poolEnabled?'pool':'general';
   const visible=[...new Set([...pool,...(choice?[choice]:[])])];
   const unavailable=(id:string)=>blocked.has(id)&&!(side==='ally'&&choice===id);
   function select(id:string){
    if(choice===id&&!pool.includes(id)){const next=editAnalysisPool(team,role,[...pool,id]);if(side==='enemy')next.seats[role].fixed='';onChange(next);if(side==='ally')onSelect?.(role,'');return;}
    if(side==='ally')onSelect?.(role,choice===id?'':id);else fixed(role,choice===id?'':id);
   }
   function remove(id:string){const next=editAnalysisPool(team,role,pool.filter(c=>c!==id));if(choice===id&&side==='enemy')next.seats[role].fixed='';onChange(next);if(choice===id&&side==='ally')onSelect?.(role,'');}
   return <article className="seat analysis-role" key={role} aria-label={`${roleName(role)} ${side} configuration`}>
    <div className="seat-top"><span className="seat-role"><RoleIcon role={role}/><b>{roleName(role)}</b></span><button className="small-button scout-import-button" aria-label={`Import ${side} ${roleName(role)} player`} onClick={()=>setImporting(role)}>Import player</button></div>
    <PlayerIdentity name={seat.player?.identity.name} rank={seat.player?.identity.rank} className={seat.player?'imported-player':''} actions={seat.player&&<button className="remove-scout" aria-label={`Remove ${side} ${roleName(role)} player`} title="Remove this imported profile from the analysis" onClick={()=>onChange(removeAnalysisPlayer(team,role))}>×</button>}>
     {seat.player&&<small title={`Main role: ${roleName(seat.player.identity.mainRole)}`}>{roleName(seat.player.identity.mainRole)}</small>}
    </PlayerIdentity>
    <div className="analysis-population-control">{side==='enemy'?<select aria-label={`${roleName(role)} enemy population`} value={kind} onChange={e=>mode(role,e.target.value)}><option value="general">General population</option><option value="pool">Pool · equal chances</option><option value="fixed">Fixed champion</option></select>:<span>Candidates · {visible.length}</span>}</div>
    {side==='enemy'&&kind==='general'?<p className="analysis-general-note">At least 5,000 games on this role. Weighted by games.</p>:<>
     <div className="pool-tiles analysis-candidates" aria-label={`${title} ${roleName(role)} candidates`}>
      {visible.map(id=><div className={`draft-champion-tile${choice===id?' tile-selected':''}${unavailable(id)?' tile-unavailable':''}`} key={id} data-champion={id} title={unavailable(id)?`${names[id]} · unavailable: allied pick or ban`:names[id]}>
       <button className="champion-choice" aria-label={`${side==='ally'?'Pick':'Fix'} ${names[id]} ${roleName(role)} ${side}`} aria-pressed={choice===id} disabled={unavailable(id)} title={unavailable(id)?`${names[id]} · unavailable: allied pick or ban`:choice===id?`${names[id]} · click to clear pick`:`${names[id]} · click to select${side==='enemy'?' as fixed champion':''}`} onClick={()=>select(id)}><Portrait id={id}/>{choice===id&&<span className="picked-mark" aria-hidden="true">✓</span>}</button>
       <button className="remove-champion" aria-label={`Remove ${names[id]} from ${side} ${roleName(role)} pool`} title={`Remove ${names[id]} from these candidates`} onClick={()=>remove(id)}>×</button>
      </div>)}
      <button className="add-champion" aria-label={`Add ${side} ${roleName(role)} candidate`} title={side==='enemy'&&kind==='fixed'?'Choose a fixed champion':'Add a candidate'} onClick={()=>setPicker({role,kind:side==='enemy'&&kind==='fixed'?'fixed':'pool'})}>+</button>
     </div>
     {side==='enemy'&&kind==='pool'&&!pool.length&&<small className="account-error">Empty pool: no legal composition.</small>}
     <div className="analysis-selection" title={choice?names[choice]:undefined}>{choice?names[choice]:side==='ally'?'Select a candidate':kind==='fixed'?'Choose a champion':'Equal chances · legal compositions only'}</div>
    </>}
    <div className="analysis-seat-actions">{side==='ally'&&<label className="analysis-lock"><input type="checkbox" disabled={!choice} checked={!!choice&&seat.fixed!==undefined} onChange={e=>fixed(role,e.target.checked?choice:undefined)}/>Lock pick</label>}{(side==='ally'||kind==='fixed')&&<><button className="small-button" aria-label={`Choose ${roleName(role)} ${side}`} onClick={()=>side==='ally'?onSelect?.(role):setPicker({role,kind:'fixed'})}>{choice?'Change':'Choose'}</button>{choice&&<button className="small-button" aria-label={`Clear ${role} ${side}`} title="Clear the pick; keep its candidate pool" onClick={()=>side==='ally'?onSelect?.(role,''):fixed(role,'')}>×</button>}</>}</div>
   </article>;
  })}</div>
  {picker&&<div className="modal-backdrop" onClick={()=>setPicker(null)}><section className="modal analysis-picker" role="dialog" aria-modal="true" aria-label={`Choose ${side} candidate`} onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setPicker(null);}}}><div className="section-heading"><h2>{roleName(picker.role)} · {picker.kind==='pool'?'Add candidates':'Fixed champion'}</h2><button aria-label="Close candidate selector" onClick={()=>setPicker(null)}>×</button></div><Search initialRole={null} catalogue={catalogue} selected={picker.kind==='pool'?seatPool(team.seats[picker.role],picker.role):[]} blocked={new Set([...blocked,...(picker.kind==='pool'?seatPool(team.seats[picker.role],picker.role):[])])} onChoose={id=>{if(picker.kind==='fixed'){fixed(picker.role,id);setPicker(null);}else{onChange(editAnalysisPool(team,picker.role,[...seatPool(team.seats[picker.role],picker.role),id]));if(side==='ally')onSelect?.(picker.role,id);}}}/></section></div>}
  {importing&&<div className="modal-backdrop" onClick={()=>setImporting(null)}><section className="modal scouting-import" role="dialog" aria-modal="true" aria-label={`Import ${side} ${importing==='team'?'team':'player'}`} onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setImporting(null);}}}><div className="section-heading"><h2>Import {title.toLowerCase()} {importing==='team'?'team':'player'}</h2><button aria-label="Close import" onClick={()=>setImporting(null)}>×</button></div><input autoFocus aria-label="Search scouting library" placeholder="Search by name…" value={query} onChange={e=>setQuery(e.target.value)}/>{error&&<p role="alert">{error}</p>}{!library&&!error&&<p role="status">Loading suggestions…</p>}{library&&<div className="import-results">{(importing==='team'?library.teams:library.players).filter(p=>p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).sort((a,b)=>a.name.localeCompare(b.name)).map(entry=><button className="import-result" key={entry.id} onClick={()=>{try{onChange('roster' in entry?importAnalysisTeam(entry,library.players):importAnalysisPlayer(team,importing as Role,entry));setImporting(null);}catch(e){setError(errorMessage(e));}}}><b>{entry.name}</b><small>{'main_role' in entry?roleName(entry.main_role):'Five players'}</small></button>)}{!(importing==='team'?library.teams:library.players).some(p=>p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))&&<p>No matching entries.</p>}</div>}<small>Imports and edits affect this analysis only. All secondary-role pools are retained.</small></section></div>}
 </section>;
}

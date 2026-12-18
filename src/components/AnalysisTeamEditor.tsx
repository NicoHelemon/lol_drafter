import {clearAnalysisSelections} from '../analysis/configuration';
import {useEffect,useState} from 'react';
import {ROLES,type Role,type RoleCatalogue} from '../domain/types';
import {roleName} from '../domain/roles';
import {readLibrary,type ScoutLibrary} from '../lib/scouting';
import {errorMessage} from '../lib/errors';
import {type AnalysisTeam,emptyAnalysisTeam,hasAnalysisTeam,seatPool,editAnalysisPool,importAnalysisPlayer,importAnalysisTeam,removeAnalysisPlayer} from '../analysis/teams';
import {names,Portrait,Search} from './Champions';
import {RoleIcon} from './RoleIcon';
import PlayerIdentity from './PlayerIdentity';

type Picker={role:Role};
export default function AnalysisTeamEditor({side,team,onChange,catalogue,blocked=new Set<string>()}:{side:'ally'|'enemy';team:AnalysisTeam;onChange:(team:AnalysisTeam)=>void;catalogue?:RoleCatalogue;blocked?:Set<string>}){
 const [picker,setPicker]=useState<Picker|null>(null),[importing,setImporting]=useState<Role|'team'|null>(null),[library,setLibrary]=useState<ScoutLibrary>(),[query,setQuery]=useState(''),[error,setError]=useState('');
 useEffect(()=>{if(!importing)return;let live=true;setLibrary(undefined);setError('');setQuery('');void readLibrary().then(l=>{if(live)setLibrary(l);}).catch(e=>{if(live)setError(errorMessage(e));});return()=>{live=false;};},[importing]);
 const fixed=(role:Role,id?:string)=>{const next=structuredClone(team);next.seats[role].fixed=id;onChange(next);};
 const title=side==='ally'?'Ally':'Enemy';
 return <section className={`setup-team ${side} analysis-team-editor`} aria-label={`${title} team configuration`}>
  <div className="setup-team-title"><h2>{title} team</h2><button className="small-button scout-import-button" aria-label={`Import ${side} team`} onClick={()=>setImporting('team')}>Import team</button>{team.source&&<span className="imported-team-name">{team.source.name}</span>}
   <div className="team-resets">
    <button className="small-button" aria-label={`Unselect all ${side} picks`} disabled={!ROLES.some(r=>team.seats[r].fixed)} onClick={()=>onChange(clearAnalysisSelections(team))}>Unselect all</button>
    <button className="small-button" aria-label={`Reset team (${side})`} disabled={!hasAnalysisTeam(team)} onClick={()=>onChange(emptyAnalysisTeam())}>Reset team</button>
   </div>
  </div>
  <div className="analysis-role-grid">{ROLES.map(role=>{
   const seat=team.seats[role],pool=seatPool(seat,role),choice=seat.fixed;
   const visible=[...new Set([...pool,...(choice?[choice]:[])])];
   const unavailable=(id:string)=>blocked.has(id)&&choice!==id;
   function select(id:string){fixed(role,choice===id?undefined:id);}
   function remove(id:string){const next=editAnalysisPool(team,role,pool.filter(c=>c!==id));if(choice===id)delete next.seats[role].fixed;onChange(next);}
   return <article className="seat analysis-role" key={role} aria-label={`${roleName(role)} ${side} configuration`}>
    <div className="seat-top"><span className="seat-role"><RoleIcon role={role}/><b>{roleName(role)}</b></span><button className="small-button scout-import-button" aria-label={`Import ${side} ${roleName(role)} player`} onClick={()=>setImporting(role)}>Import player</button></div>
    <PlayerIdentity name={seat.player?.identity.name} rank={seat.player?.identity.rank} className={seat.player?'imported-player':''} actions={seat.player&&<button className="remove-scout" aria-label={`Remove ${side} ${roleName(role)} player`} title="Remove this imported profile from the analysis" onClick={()=>onChange(removeAnalysisPlayer(team,role))}>×</button>}>
     {seat.player&&<small title={`Main role: ${roleName(seat.player.identity.mainRole)}`}>{roleName(seat.player.identity.mainRole)}</small>}
    </PlayerIdentity>
     <div className="pool-tiles analysis-candidates" aria-label={`${title} ${roleName(role)} candidates`}>
      {visible.map(id=><div className={`draft-champion-tile${choice===id?' tile-selected':''}${unavailable(id)?' tile-unavailable':''}`} key={id} data-champion={id} title={unavailable(id)?`${names[id]} · unavailable: selected champion or ban`:names[id]}>
       <button className="champion-choice" aria-label={`Pick ${names[id]} ${roleName(role)} ${side}`} aria-pressed={choice===id} disabled={unavailable(id)} title={unavailable(id)?`${names[id]} · unavailable: selected champion or ban`:choice===id?`${names[id]} · click to clear pick`:`${names[id]} · click to impose this champion`} onClick={()=>select(id)}><Portrait id={id}/>{choice===id&&<span className="picked-mark" aria-hidden="true">✓</span>}</button>
       <button className="remove-champion" aria-label={`Remove ${names[id]} from ${side} ${roleName(role)} pool`} title={`Remove ${names[id]} from these candidates`} onClick={()=>remove(id)}>×</button>
      </div>)}
      <button className="add-champion" aria-label={`Add ${side} ${roleName(role)} candidate`} title="Add candidates without selecting them" onClick={()=>setPicker({role})}>+</button>
     </div>
    {!choice&&(!pool.length
      ? seat.player?<p className="analysis-pool-note account-error">No candidates for this role. Add candidates or remove the profile.</p>:<p className="analysis-pool-note">Solo Queue pick rates</p>
      : pool.every(unavailable)?<p className="analysis-pool-note account-error">This pool has no available champions.</p>
      : pool.filter(id=>!unavailable(id)).length>1&&<p className="analysis-pool-note">Equal pick chances</p>)}
   </article>;
  })}</div>
  {picker&&<div className="modal-backdrop" onClick={()=>setPicker(null)}><section className="modal analysis-picker" role="dialog" aria-modal="true" aria-label={`Choose ${side} candidate`} onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setPicker(null);}}}><div className="section-heading"><h2>{roleName(picker.role)} · Add candidates</h2><button aria-label="Close candidate selector" onClick={()=>setPicker(null)}>×</button></div><Search initialRole={picker.role} catalogue={catalogue} selected={team.seats[picker.role].fixed?[team.seats[picker.role].fixed!]:[]} pinned={seatPool(team.seats[picker.role],picker.role)} blocked={new Set([...blocked,...seatPool(team.seats[picker.role],picker.role)])} onChoose={id=>onChange(editAnalysisPool(team,picker.role,[...seatPool(team.seats[picker.role],picker.role),id]))}/></section></div>}
  {importing&&<div className="modal-backdrop" onClick={()=>setImporting(null)}><section className="modal scouting-import" role="dialog" aria-modal="true" aria-label={`Import ${side} ${importing==='team'?'team':'player'}`} onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setImporting(null);}}}><div className="section-heading"><h2>Import {title.toLowerCase()} {importing==='team'?'team':'player'}</h2><button aria-label="Close import" onClick={()=>setImporting(null)}>×</button></div><input autoFocus aria-label="Search scouting library" placeholder="Search by name…" value={query} onChange={e=>setQuery(e.target.value)}/>{error&&<p role="alert">{error}</p>}{!library&&!error&&<p role="status">Loading suggestions…</p>}{library&&<div className="import-results">{(importing==='team'?library.teams:library.players).filter(p=>p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).sort((a,b)=>a.name.localeCompare(b.name)).map(entry=><button className="import-result" key={entry.id} onClick={()=>{try{onChange('roster' in entry?importAnalysisTeam(entry,library.players):importAnalysisPlayer(team,importing as Role,entry));setImporting(null);}catch(e){setError(errorMessage(e));}}}><b>{entry.name}</b><small>{'main_role' in entry?roleName(entry.main_role):'Five players'}</small></button>)}{!(importing==='team'?library.teams:library.players).some(p=>p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))&&<p>No matching entries.</p>}</div>}<small>Imports and edits affect this analysis only. All secondary-role pools are retained.</small></section></div>}
 </section>;
}

import {useEffect,useId,useState} from 'react';
import type {Role,ScoutPlayer} from '../domain/types';
import {roleName} from '../domain/roles';
import {RoleIcon} from './RoleIcon';
import RankBadge from './RankBadge';
export default function PlayerSearch({role,players,value,used,disabled,onChoose}:{role:Role;players:ScoutPlayer[];value:string;used:string[];disabled:boolean;onChoose:(id:string)=>void}){
 const chosen=players.find(p=>p.id===value),[query,setQuery]=useState(chosen?.name??''),[open,setOpen]=useState(false),[active,setActive]=useState(0),id=useId();
 useEffect(()=>setQuery(chosen?.name??''),[value,chosen?.name]);
 const needle=(query===chosen?.name?'':query).trim().toLocaleLowerCase();
 const results=players.filter(p=>!used.includes(p.id)&&p.name.toLocaleLowerCase().includes(needle)).sort((a,b)=>a.name.localeCompare(b.name));
 const choose=(p:ScoutPlayer)=>{onChoose(p.id);setQuery(p.name);setOpen(false);};
 return <div className="player-search" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node)){setOpen(false);setQuery(chosen?.name??'');}}}>
  <input role="combobox" aria-label={`${roleName(role)} team player`} aria-autocomplete="list" aria-expanded={open} aria-controls={id} aria-activedescendant={open&&results[active]?`${id}-${active}`:undefined} autoComplete="off" disabled={disabled} placeholder="Search players…" value={query} onFocus={()=>{setOpen(true);setActive(0);}} onChange={e=>{setQuery(e.target.value);setActive(0);setOpen(true);}} onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false);setQuery(chosen?.name??'');}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setOpen(true);setActive(n=>results.length?(n+(e.key==='ArrowDown'?1:results.length-1))%results.length:0);}else if(e.key==='Enter'&&open&&results[active]){e.preventDefault();choose(results[active]);}}}/>
  {open&&<div role="listbox" id={id} aria-label={`${roleName(role)} player suggestions`} className="player-suggestions">{results.map((p,i)=><button type="button" role="option" id={`${id}-${i}`} aria-selected={p.id===value} aria-label={p.name} tabIndex={-1} className={i===active?'focused':''} key={p.id} onMouseDown={e=>e.preventDefault()} onMouseEnter={()=>setActive(i)} onClick={()=>choose(p)}><b>{p.name}</b><span><RoleIcon role={p.main_role}/>{roleName(p.main_role)}<RankBadge rank={p.rank}/></span></button>)}{!results.length&&<p className="muted">No matching players.</p>}</div>}
 </div>;
}

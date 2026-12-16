import {useEffect,useRef,useState} from 'react';
import {lobbyMode,type LobbyMode} from '../domain/progression';
import type {State} from '../domain/types';
export const MODES:{id:LobbyMode;label:string;description:string}[]=[
 {id:'ranked',label:'Ranked draft',description:'Enter bans together, then follow ranked pick order.'},
 {id:'tournament',label:'Tournament draft',description:'Follow tournament ban and pick order.'},
 {id:'open',label:'Open draft',description:'Pick and ban freely for both teams, in any order.'},
];
export default function DraftModeSelect({state,disabled,onChange}:{state:State;disabled:boolean;onChange:(mode:LobbyMode)=>void}){
 const [open,setOpen]=useState(false),root=useRef<HTMLDivElement>(null),toggle=useRef<HTMLButtonElement>(null),items=useRef<(HTMLButtonElement|null)[]>([]);
 const selected=MODES.find(m=>m.id===lobbyMode(state))!;
 useEffect(()=>{if(disabled)setOpen(false);},[disabled]);
 useEffect(()=>{if(!open)return;items.current[MODES.indexOf(selected)]?.focus();const close=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[open,selected]);
 return <div className="lobby-mode" ref={root}>
  <span className="muted">Draft mode</span>
  <button ref={toggle} aria-label="Draft mode" aria-haspopup="listbox" aria-expanded={open} aria-describedby="chosen-mode-description" disabled={disabled} title={selected.description} onClick={()=>setOpen(!open)} onKeyDown={e=>{if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();setOpen(true);}}}>{selected.label}<span aria-hidden="true">⌄</span></button>
  <small id="chosen-mode-description">{selected.description}</small>
  {open&&<div className="mode-options" role="listbox" aria-label="Draft mode options">{MODES.map((m,i)=><button ref={el=>{items.current[i]=el;}} key={m.id} role="option" aria-label={m.label} aria-selected={selected.id===m.id} title={m.description} onClick={()=>{setOpen(false);toggle.current?.focus();if(m.id!==selected.id)onChange(m.id);}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();setOpen(false);toggle.current?.focus();}else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();const n=e.key==='Home'?0:e.key==='End'?2:(i+(e.key==='ArrowDown'?1:2))%3;items.current[n]?.focus();}else if(e.key==='Tab')setOpen(false);}}><b>{m.label}</b><small>{m.description}</small></button>)}</div>}
 </div>;
}

import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {useBoardPopover} from './BoardPopover';
import {names} from './Champions';
import type {candidates} from '../domain/candidates';

type Option=ReturnType<typeof candidates>[number];

export function arrangePool(options:Option[],explicit:string[],bestFits:string[]){
 const own=new Set(explicit);
 const available=options.filter(o=>!o.selected&&!o.blocked);
 return [
  ...available.filter(o=>own.has(o.id)),
  ...available.filter(o=>!own.has(o.id)),
  ...options.filter(o=>o.blocked)
 ].map(option=>({option,source:own.has(option.id)?'Pool':bestFits.includes(option.id)?'Best fit':'Popular'}));
}

// Reserve the counter only when the complete row doesn't fit. Its fixed
// measured width is independent of the number of hidden champions.
export function poolCapacity(width:number,size:number,gap:number,counter:number,count:number){
 const fit=(space:number)=>Math.max(0,Math.floor((space+gap)/(size+gap)));
 return fit(width)>=count?count:fit(width-counter-gap);
}

export default function CompactPool({options,explicit,bestFits,label,render,onClose}:{
 options:Option[];explicit:string[];bestFits:string[];label:string;
 render:(option:Option,close?:()=>void)=>ReactNode;onClose:()=>void;
}){
 return <PoolStrip items={arrangePool(options,explicit,bestFits)} {...{label,render,onClose}}/>;
}

export function PoolStrip<T extends {id:string;blocked?:boolean}>({items,label,render,onClose}:{
 items:{option:T;source?:string}[];label:string;
 render:(option:T,close?:()=>void)=>ReactNode;onClose?:()=>void;
}){
 const row=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
 const [limit,setLimit]=useState(0),[mode,setMode]=useState<'closed'|'hover'|'pinned'>('closed');
 const open=mode!=='closed';
 const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const cancel=()=>clearTimeout(timer.current);
 useEffect(()=>cancel,[]);
 const hidden=items.length-limit;
 function close(){cancel();setMode('closed');onClose?.();}
 function enter(e:React.PointerEvent){
  cancel();
  if(mode!=='closed'||e.pointerType!=='mouse'||e.buttons)return;
  function reveal(){
   if(document.querySelector('.pool-grid[data-mode="hover"]')){timer.current=setTimeout(reveal,120);return;}
   // Never displace an explicitly opened panel or interrupt a drag.
   if(!button.current?.matches(':hover')||document.querySelector('.board-flyout:not([hidden]),.swap-content:not([hidden]),[role="dialog"]'))return;
   setMode('hover');
  }
  timer.current=setTimeout(reveal,150);
 }
 function leave(){
  cancel();
  if(mode==='hover')timer.current=setTimeout(close,240);
 }
 function pin(){cancel();setMode('pinned');}
 useBoardPopover(open,close,button,panel);
 useLayoutEffect(()=>{
  const node=row.current!,measure=node.querySelector<HTMLElement>('.pool-measure')!;
  function resize(){
   const gap=parseFloat(getComputedStyle(node).columnGap);
   const {width,height}=measure.getBoundingClientRect();
   setLimit(poolCapacity(node.getBoundingClientRect().width,width,gap,height,items.length));
  }
  resize();
  const observer=new ResizeObserver(resize);
  observer.observe(node);observer.observe(measure);
  return ()=>observer.disconnect();
 },[items.length]);
 return <div className="draft-options" ref={row}>
  <i className="pool-measure" aria-hidden="true"/>
  {items.slice(0,limit).map(({option,source},i)=><div className="pool-option" key={option.id}
   data-divider={i>0&&source!=='Pool'&&items[i-1].source==='Pool'||undefined}>{render(option)}</div>)}
  {(hidden>0||open)&&<button ref={button} className="pool-more" aria-expanded={open}
    aria-label={`Expand ${label} pool, ${hidden} more`}
    onPointerEnter={enter} onPointerLeave={leave}
    onClick={()=>mode==='pinned'?close():pin()}>{hidden>0?'+'+hidden:'×'}</button>}
  {open&&<div ref={panel} data-mode={mode} onPointerEnter={cancel} onPointerLeave={leave} onFocusCapture={pin}
    className="board-flyout pool-grid" role="region" aria-label={label+' pool'}>
    <strong>{label} {items[0]?.source?'alternatives':'pool'}</strong>
    {items.map(({option,source})=><div key={option.id} title={names[option.id]}>
     {render(option,()=>{close();button.current?.focus({preventScroll:true});})}
     <b>{names[option.id]}</b>{source&&<small>{source}{option.blocked?' (used)':''}</small>}
    </div>)}
  </div>}
 </div>;
}

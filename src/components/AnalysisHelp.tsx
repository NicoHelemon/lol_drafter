import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import type {Coverage} from '../analysis/model';
/** Portals keep help readable outside horizontally scrolling tables and narrow cards. */
export function MetricHelp({text,icon='ⓘ'}:{text:string;icon?:string}){
 const button=useRef<HTMLButtonElement>(null);
 const [anchor,setAnchor]=useState<{left:number;top:number;width:number;above:boolean}>();
 function show(element:HTMLElement){const box=element.getBoundingClientRect(),width=Math.min(280,window.innerWidth-32),above=box.top>window.innerHeight-box.bottom;setAnchor({left:Math.max(16,Math.min(box.right-width,window.innerWidth-width-16)),top:above?box.top-8:box.bottom+8,width,above});}
 useEffect(()=>{if(!anchor)return;const close=()=>{if(button.current&&document.activeElement===button.current){const box=button.current.getBoundingClientRect();if(box.bottom>0&&box.top<window.innerHeight){show(button.current);return;}}setAnchor(undefined);};window.addEventListener('scroll',close,true);window.addEventListener('resize',close);return()=>{window.removeEventListener('scroll',close,true);window.removeEventListener('resize',close);};},[anchor]);
 return <><button ref={button} type="button" className="analysis-help" aria-label={text} onPointerEnter={e=>{if(e.pointerType==='mouse')show(e.currentTarget);}}
 onPointerLeave={e=>{if(e.pointerType==='mouse')setAnchor(undefined);}}
 onPointerDown={e=>{if(e.pointerType==='touch')e.currentTarget.focus({preventScroll:true});}} onFocus={e=>show(e.currentTarget)} onBlur={()=>setAnchor(undefined)} onClick={e=>{e.preventDefault();e.currentTarget.focus({preventScroll:true});show(e.currentTarget);}} onKeyDown={e=>{if(e.key==='Escape')setAnchor(undefined);}}>{icon}</button>{anchor&&createPortal(<span className="analysis-tooltip" role="tooltip" aria-hidden="true" style={{left:anchor.left,top:anchor.top,width:anchor.width,bottom:'auto',right:'auto',transform:anchor.above?'translateY(-100%)':undefined}}>{text}</span>,document.body)}</>;
}
export function CoverageWarning({coverage}:{coverage:Coverage}){return coverage.missing>0?<span className="coverage-warning"><MetricHelp icon="⚠" text={`Incomplete interaction coverage: ${coverage.missing.toPrecision(3)} of ${coverage.total} pairs per scenario are unknown on average. Unknown interactions contribute zero to the index; they remain distinct from observed neutral interactions.`}/></span>:null;}

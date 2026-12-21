import {useId,useLayoutEffect,useRef,useState,type ReactNode,type RefObject} from 'react';

// Fixed positioning keeps the row geometry unchanged. Re-anchor on resize,
// scrolling and asynchronous changes to the contents.
export function useBoardPopover(open:boolean,close:()=>void,button:RefObject<HTMLButtonElement|null>,panel:RefObject<HTMLDivElement|null>,align:'trigger'|'viewport-end'='trigger'){
 const dismiss=useRef(close);
 dismiss.current=close;
 useLayoutEffect(()=>{
  const trigger=button.current,box=panel.current;
  if(!open||!trigger||!box)return;
  function position(){
   if(!trigger||!box)return;
   const rect=trigger.getBoundingClientRect(),below=innerHeight-rect.bottom-14,above=rect.top-14;
   const up=below<box.scrollHeight && above>below;
   box.style.maxHeight=Math.max(100,Math.min(innerHeight*.76,up?above:below))+'px';
   const right=align==='viewport-end'?innerWidth-8:Math.min(rect.right,innerWidth-8);
   box.style.left=Math.max(8,right-box.offsetWidth)+'px';
   box.style.top=Math.max(8,Math.min(up?rect.top-box.offsetHeight-6:rect.bottom+6,innerHeight-box.offsetHeight-8))+'px';
  }
  function outside(e:Event){
   if(e.target instanceof Node&&!box?.contains(e.target)&&!trigger?.contains(e.target))dismiss.current();
  }
  function escape(e:KeyboardEvent){
   if(e.key==='Escape'&&!e.defaultPrevented){
    dismiss.current();
    trigger?.focus({preventScroll:true});
   }
  }
  position();
  const observer=new ResizeObserver(position);
  observer.observe(box);observer.observe(trigger);
  window.addEventListener('resize',position);
  window.addEventListener('scroll',position,true);
  document.addEventListener('pointerdown',outside);
  document.addEventListener('focusin',outside);
  document.addEventListener('keydown',escape);
  return ()=>{
   observer.disconnect();
   window.removeEventListener('resize',position);
   window.removeEventListener('scroll',position,true);
   document.removeEventListener('pointerdown',outside);
   document.removeEventListener('focusin',outside);
   document.removeEventListener('keydown',escape);
  };
 },[open,button,panel,align]);
}

export default function BoardPopover({label,children,title,className='',show=false,forced=false}:{
 label:ReactNode;title?:string;children:ReactNode;className?:string;show?:boolean|string;forced?:boolean;
}){
 const [expanded,setExpanded]=useState(false);
 const id=useId(),button=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
 const open=expanded||forced;
 useLayoutEffect(()=>{if(show)setExpanded(true);},[show]);
 useBoardPopover(open,()=>setExpanded(false),button,panel);
 return <div className={'board-pop '+className}>
  <button ref={button} title={title} aria-expanded={open} aria-controls={id} onClick={()=>setExpanded(!expanded)}>{label}</button>
  <div className="board-flyout" ref={panel} hidden={!open} id={id}>{children}</div>
 </div>;
}

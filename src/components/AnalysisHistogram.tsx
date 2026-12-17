import {useEffect,useId,useRef,useState} from 'react';
import type {SimulationResult} from '../analysis/simulation';
import {scoreLabel} from '../domain/candidates';
export default function AnalysisHistogram({result}:{result:SimulationResult}){
 const id=useId(),figure=useRef<HTMLElement>(null),[width,setWidth]=useState(800);
 useEffect(()=>{const el=figure.current;if(!el)return;const resize=new ResizeObserver(([entry])=>setWidth(Math.max(360,Math.min(800,Math.round(entry.contentRect.width)))));resize.observe(el);return()=>resize.disconnect();},[]);
 const left=60,right=20,top=25,bottom=245,plot=width-left-right;
 const lo=Math.min(-1,...result.histogram.map(b=>b.index)),hi=Math.max(1,...result.histogram.map(b=>b.index+1)),maxY=Math.max(.1,Math.ceil(Math.max(...result.histogram.map(b=>b.mass))*10)/10);
 const x=(value:number)=>left+(value*10-lo)/(hi-lo)*plot,y=(mass:number)=>bottom-mass/maxY*(bottom-top);
 const markers=[{name:'Mean',value:result.mean,color:'#e8c47e',dash:''},{name:'Q10',value:result.q10,color:'#88bff3',dash:'5 4'},{name:'Median',value:result.median,color:'#c8d0dd',dash:'2 3'},{name:'Q90',value:result.q90,color:'#88bff3',dash:'5 4'}];
 const ticks=[...new Set([lo/10,0,hi/10,...[1,2,3].map(i=>Math.round((lo+(hi-lo)*i/4))/10)])].sort((a,b)=>a-b);
 return <figure className="analysis-histogram" ref={figure}>
  <svg viewBox={`0 0 ${width} 292`} role="img" aria-labelledby={`${id}-title ${id}-description`}>
   <title id={`${id}-title`}>Distribution of draft advantage</title><desc id={`${id}-description`}>Each bin spans 0.1 draft-index point. Bar heights show probability mass. Negative scores favor the enemy; positive scores favor your allies. Mean {scoreLabel(result.mean)}, Q10 {scoreLabel(result.q10)}, median {scoreLabel(result.median)}, Q90 {scoreLabel(result.q90)}.</desc>
   {[0,1,2,3,4].map(i=>{const mass=maxY*i/4;return <g key={i}><line x1={left} x2={width-right} y1={y(mass)} y2={y(mass)} className="hist-grid"/><text x={left-9} y={y(mass)+4} textAnchor="end">{(mass*100).toFixed(0)}%</text></g>;})}
   <text x={left} y={14}>Probability mass</text>
   {result.histogram.map(bin=>{const bx=x(bin.index/10),bw=Math.max(1,plot/(hi-lo)-2),zero=bin.zero/result.N,total=bin.mass;return <g key={bin.index} data-bin={bin.index}><rect x={bx+1} y={y(total)} width={bw} height={bottom-y(total)} fill={bin.index<0?'#e28a96':'#74cfaf'}><title>{`[${(bin.index/10).toFixed(1)}, ${((bin.index+1)/10).toFixed(1)}): ${(100*total).toFixed(2)}% · ${bin.count.toLocaleString('en-US')} scenarios`}</title></rect>{zero>0&&<rect x={bx+1} y={y(zero)} width={bw} height={bottom-y(zero)} fill="#8594aa"><title>{`Exactly zero: ${(100*zero).toFixed(2)}%`}</title></rect>}</g>;})}
   <line x1={x(0)} x2={x(0)} y1={top} y2={bottom} className="hist-zero"/>
   {markers.map(m=><line key={m.name} x1={x(m.value)} x2={x(m.value)} y1={top} y2={bottom} stroke={m.color} strokeWidth={m.name==='Mean'?2:1} strokeDasharray={m.dash} opacity=".85"><title>{m.name}: {scoreLabel(m.value)}</title></line>)}
   {ticks.map(t=><text key={t} x={x(t)} y={bottom+18} textAnchor="middle">{t.toFixed(1)}</text>)}
   <text x={left+plot/2} y="284" textAnchor="middle">Draft index · ally score − enemy score</text>
  </svg>
  <figcaption><span className="hist-key negative">Negative</span><span className="hist-key positive">Positive</span>{result.neutral>0&&<span className="hist-key neutral">Exactly zero</span>}{markers.map(m=><span key={m.name} className="hist-marker" style={{borderColor:m.color}}>{m.name} <b>{scoreLabel(m.value)}</b></span>)}</figcaption>
 </figure>;
}

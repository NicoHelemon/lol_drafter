import {useEffect,useId,useRef,useState} from 'react';
import {HISTOGRAM_DENOMINATOR as D,HISTOGRAM_WIDTH,type SimulationResult} from '../analysis/simulation';
import {formatIndex as scoreLabel,histogramDomain} from '../analysis/presentation';
export default function AnalysisHistogram({result}:{result:SimulationResult}){
 const id=useId(),figure=useRef<HTMLElement>(null),[width,setWidth]=useState(800);
 useEffect(()=>{const el=figure.current;if(!el)return;const resize=new ResizeObserver(([entry])=>setWidth(Math.max(360,Math.min(800,Math.round(entry.contentRect.width)))));resize.observe(el);return()=>resize.disconnect();},[]);
 const left=60,right=20,top=25,bottom=245,plot=width-left-right;
 const {lo,hi}=histogramDomain(result.histogram),maxY=Math.max(.1,Math.ceil(Math.max(...result.histogram.map(b=>b.mass))*10)/10);
 const x=(value:number)=>left+(value*D-lo)/(hi-lo)*plot,y=(mass:number)=>bottom-mass/maxY*(bottom-top);
 const markers=[{name:'Mean',value:result.mean,color:'#e8c47e',dash:''},{name:'Q10',value:result.q10,color:'#88bff3',dash:'5 4'},{name:'Q90',value:result.q90,color:'#88bff3',dash:'5 4'}];
 const target=width<500?4:7,range=(hi-lo)/D,rough=range/target,power=10**Math.floor(Math.log10(rough)),step=[1,2,2.5,5,10].map(n=>n*power).find(n=>n>=rough)??10*power;
 const ticks:number[]=[];for(let i=Math.ceil(lo/D/step);i<=Math.floor(hi/D/step);i++)ticks.push(Number((i*step).toPrecision(12)));
 const tickDecimals=Math.max(1,Math.min(3,Math.ceil(-Math.log10(step))+(step/power===2.5?1:0)));const barWidth=plot/(hi-lo),gap=Math.min(1,barWidth*.15);
 return <figure className="analysis-histogram" ref={figure}>
  <svg viewBox={`0 0 ${width} 292`} role="img" data-domain-min={lo/D} data-domain-max={hi/D} aria-labelledby={`${id}-title ${id}-description`}>
   <title id={`${id}-title`}>Distribution of draft advantage</title><desc id={`${id}-description`}>Each bin spans {HISTOGRAM_WIDTH} draft-index point. Bar heights show probability mass. Negative scores favor the enemy; positive scores favor your allies. Mean {scoreLabel(result.mean)}, Q10 {scoreLabel(result.q10)}, Q90 {scoreLabel(result.q90)}.</desc>
   {[0,1,2,3,4].map(i=>{const mass=maxY*i/4;return <g key={i}><line x1={left} x2={width-right} y1={y(mass)} y2={y(mass)} className="hist-grid"/><text x={left-9} y={y(mass)+4} textAnchor="end">{(mass*100).toFixed(0)}%</text></g>;})}
   <text x={left} y={14}>Probability mass</text>
   {result.histogram.map(bin=>{const bx=x(bin.index/D),bw=barWidth-gap,zero=bin.zeroMass??bin.zero/result.N,total=bin.mass;
    const negative=result.symmetric&&bin.index<0;
    const interval=(negative?'(':'[')+(bin.index/D).toFixed(3)+', '+((bin.index+1)/D).toFixed(3)+(negative?']':')');
    return <g key={bin.index} data-bin={bin.index}><rect x={bx+gap/2} y={y(total)} width={bw} height={bottom-y(total)} fill={bin.index<0?'#e28a96':'#74cfaf'}><title>{`${interval}: ${(100*total).toFixed(2)}% · ${bin.count.toLocaleString('en-US')} ${result.symmetric?'weighted matchups':result.method==='exact'?'compositions':'scenarios'}`}</title></rect>{zero>0&&<rect x={bx+gap/2} y={y(zero)} width={bw} height={bottom-y(zero)} fill="#8594aa"><title>{`Exactly zero${result.symmetric?' (half on each side)':''}: ${(100*zero).toFixed(2)}%`}</title></rect>}</g>;})}

   {markers.map(m=><line key={m.name} data-marker={m.name} x1={x(m.value)} x2={x(m.value)} y1={top} y2={bottom} stroke={m.color} strokeWidth={m.name==='Mean'?2:1} strokeDasharray={m.dash} opacity=".85"><title>{m.name}: {scoreLabel(m.value)}</title></line>)}
   <line x1={x(0)} x2={x(0)} y1={top} y2={bottom} className="hist-zero"/>
   {ticks.map(t=><text key={t} className={t===0?'hist-zero-tick':undefined} x={x(t)} y={bottom+18} textAnchor="middle">{t.toFixed(tickDecimals)}</text>)}
   <text x={left+plot/2} y="284" textAnchor="middle">Draft index · ally score − enemy score</text>
  </svg>
  <figcaption><span className="hist-keys"><span className="hist-key negative">Negative</span><span className="hist-key positive">Positive</span>{result.neutral>0&&<span className="hist-key neutral">Exactly zero</span>}</span><span className="hist-markers">{markers.map(m=><span key={m.name} className="hist-marker" style={{borderColor:m.color}}>{m.name} <b>{scoreLabel(m.value)}</b></span>)}</span></figcaption>
 </figure>;
}

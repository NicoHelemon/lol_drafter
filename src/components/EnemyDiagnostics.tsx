import {useEffect, useId, useState} from 'react';
import type {SimulationResult} from '../analysis/simulation';
import type {Diversity} from '../analysis/search';
import {MIN_APPEARANCES, WORST_LIMIT, type EnemyDiagnostics, type Threat} from '../analysis/enemies';
import {formatIndex} from '../analysis/presentation';
import {ROLES} from '../domain/types';
import {roleName} from '../domain/roles';
import {RoleIcon} from './RoleIcon';
import {MetricHelp} from './AnalysisHelp';
import {names, Portrait} from './Champions';

type Metric = 'appearance' | 'presence' | 'impact';
function metrics(allied: boolean): [Metric, string, string][] {
  const tail = allied ? 'Best' : 'Worst';
  return [
    ['appearance', 'Appearance', allied
      ? 'Chance of picking this champion in this role after bans, selections and champion uniqueness.'
      : 'Chance of facing this champion in this role after picks, bans and champion uniqueness.'],
    ['presence', tail+' 10% presence', 'Share of the '+tail.toLowerCase()+' 10% of outcomes containing this pick. Tied scores share the remaining probability proportionally. Lift compares this share with appearance.'],
    ['impact', 'Impact', 'Mean allied advantage with this pick minus the overall mean. '+(allied
      ? 'A positive value is an association, not a recommendation for the next pick.'
      : 'Negative values indicate worse outcomes. This association does not establish causation.')],
  ];
}
const percent = (x: number) => x > 0 && x < .0005 ? '<0.1%' : x < 1 && x > .9995 ? '>99.9%' : (100*x).toFixed(1)+'%';
const score = (x: number) => formatIndex(Math.abs(x) < .0005 ? 0 : x);

function useTableState(ascending: boolean, initialRole='all') {
  const [role, setRole] = useState(initialRole);
  const [limit, setLimit] = useState(5);
  const [sort, setSort] = useState<{key: Metric; ascending: boolean}>({key:'impact', ascending});
  return {role,setRole,limit,setLimit,sort,setSort};
}

type Props={data:EnemyDiagnostics;result:SimulationResult;onBan:(id:string)=>void;working:boolean;full:boolean;openBans?:boolean};
function Insights({data,result,openBans,...actions}:Props) {
  const id = useId();
  const variable = data.alliedPicks?.some(t=>t.status!=='fixed' && t.status!=='impossible');
  const tabs = [...(variable?['Allied picks']:[]),'Enemy threats','Suggested bans'];
  const [tab,setTab]=useState(openBans?'Suggested bans':tabs[0]);
  const allied=tab==='Allied picks', bans=tab==='Suggested bans';
  const [banLimit,setBanLimit]=useState(5);
  const [order,setOrder]=useState<BanOrder>({key:'score',ascending:false});
  useEffect(()=>{
    if(openBans){
      const button=document.getElementById(id+'Suggested-bans');
      button?.focus({preventScroll:true});
      button?.closest('section')?.scrollIntoView({block:'start'});
    }
  },[openBans,id]);
  // Include feasible unseen and rare alternatives when identifying variable roles.
  const partial = result.allyPopulation?.some(p=>!p.source);
  const custom = partial ? result.allyPopulation!.filter(p=>p.source==='pool' &&
    data.alliedPicks?.some(t=>t.role===p.role && t.status!=='fixed' && t.status!=='impossible')
  ).map(p=>p.role) : [];
  const initial = custom.length>1 ? 'custom' : custom[0] ?? 'all';
  const allyState = useTableState(false,initial), enemyState = useTableState(true);
  const {role,setRole,limit,setLimit,sort,setSort} = allied ? allyState : enemyState;
  const threats = allied ? data.alliedPicks! : data.threats;
  const title = 'Champion insights';
  const filtered = threats.filter(t => role === 'all' || t.role === role || (role==='custom' && custom.includes(t.role)));
  const rows = filtered.filter(t => t.status === 'ranked').sort((a,b) =>
    (a[sort.key]! - b[sort.key]!) * (sort.ascending ? 1 : -1) ||
    ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || Number(a.championId) - Number(b.championId));
  const count = (status: Threat['status']) => filtered.filter(t => t.status === status).length;
  const sampled = result.method === 'monte-carlo';
  return <section className="enemy-panel" aria-label={title}>
    <div className="section-heading">
      <h2>{title}</h2>
      {!bans && <select aria-label={allied?'Filter allied picks by role':'Filter threats by role'} value={role} onChange={e => {setRole(e.target.value); setLimit(5);}}>
        <option value="all">All roles</option>
        {allied && custom.length>1 && <option value="custom">Custom pools</option>}
        {ROLES.map(r => <option key={r} value={r}>{roleName(r)}</option>)}
      </select>}
    </div>
    <div className="analysis-tabs insight-tabs" role="tablist" aria-label="Champion insights">
      {tabs.map((label,i)=><button key={label} role="tab" id={id+label.replace(' ','-')} aria-controls={id}
        aria-selected={label===tab} tabIndex={label===tab?0:-1} onClick={()=>setTab(label)}
        onKeyDown={e=>{
          if (e.key==='ArrowLeft'||e.key==='ArrowRight') {
            e.preventDefault();
            const next=tabs[(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length];
            setTab(next);
            document.getElementById(id+next.replace(' ','-'))?.focus();
          }
        }}>{label}</button>)}
    </div>
    <div id={id} role="tabpanel" aria-labelledby={id+tab.replace(' ','-')}>
    {bans ? <BanTable {...actions} data={data.bans} sampled={sampled} order={order} setOrder={setOrder} limit={banLimit} more={()=>setBanLimit(banLimit+20)}/> : <>
    <p className="analysis-interpretation">
      {allied?'Positive impact means higher allied advantage when this champion is picked. Impact measures association, not causation.'
        :'Negative impact means lower allied advantage when this pick appears.'}
      {' '}Overall mean <strong>{score(result.mean)}</strong>.
      {!allied && result.allyTeams && ' An enemy pick can also change which allies are available. Impact measures association, not causation.'}
    </p>
    {rows.length > 0 && <div className="analysis-table-wrap">
      <table className="recommendation-table enemy-threats">
        <thead><tr><th scope="col">Champion</th><th scope="col">Role</th>
          {metrics(allied).map(([key,label,help]) => <th key={key} scope="col" aria-sort={key !== sort.key ? 'none' : sort.ascending ? 'ascending' : 'descending'}>
            <button className="recommendation-sort" aria-label={'Sort by '+label}
              onClick={() => setSort({key, ascending: key === sort.key ? !sort.ascending : key === 'impact' && !allied})}>
              {label}{key === sort.key && (sort.ascending ? ' ↑' : ' ↓')}
            </button> <MetricHelp text={help}/>
          </th>)}
        </tr></thead>
        <tbody>{rows.slice(0,limit).map(t => <tr key={t.role+t.championId}>
          <td><span className="enemy-name"><Portrait id={t.championId}/>{names[t.championId]}</span></td>
          <td><span className="enemy-name"><RoleIcon role={t.role}/>{roleName(t.role)}</span></td>
          <td>{percent(t.appearance)}{sampled && <small>{t.count.toLocaleString('en-US')} {result.symmetric?'weighted draws':'draws'}</small>}</td>
          <td>{percent(t.presence)}<small>Lift {t.lift!.toFixed(2)}×</small></td>
          <td><strong className={t.impact! <= -.0005 ? 'enemy-negative' : allied && t.impact! >= .0005 ? 'ally-positive' : ''}>{score(t.impact!)}</strong><small>Mean {score(t.mean!)}</small></td>
        </tr>)}</tbody>
      </table>
    </div>}
    {rows.length > limit && <button className="small-button" onClick={()=>setLimit(limit+20)}>Show more</button>}
    <p className="analysis-interpretation">
      {!rows.length && (allied?'No variable allied picks to rank for this filter. ':'No variable threats to rank. ')}
      {count('fixed') > 0 && `Guaranteed picks excluded (${count('fixed')}). Their impact is zero by construction, regardless of strength. `}
      {sampled && `At least ${MIN_APPEARANCES} ${result.symmetric?'weighted draws':'draws'} required per champion and role. ${count('rare')} below threshold · ${count('unseen')} possible but unseen. `}
      {count('impossible') > 0 && `${count('impossible')} incompatible with champion uniqueness.`}
    </p>
    </>}
    </div>
  </section>;
}

export default function EnemyPanels({data,result,...actions}:Props) {
  const [mode,setMode] = useState<Diversity>('balanced');
  const [limit,setLimit] = useState(5);
  const allies=result.allyTeams;
  const title=allies?'Worst matchups':'Worst enemy compositions';
  const rows = data.worst[mode];
  const coverage = result.coverage.overall;
  return <>
    <Insights {...actions} data={data} result={result}/>
    <section className="enemy-panel" aria-label={title}>
      <div className="section-heading">
        <h2>{title}</h2>
        <label>Diversity <MetricHelp text={allies?"Count champion changes on each side, ignoring roles, then add the two counts. Balanced requires two changes and High requires three.":"Minimum different champions between any two teams, ignoring roles. Balanced requires two and High requires three."}/>
          <select aria-label={allies?'Matchup diversity':'Enemy composition diversity'} value={mode} onChange={e=>{setMode(e.target.value as Diversity);setLimit(5);}}>
            <option value="overall">Best overall</option><option value="balanced">Balanced</option><option value="high">High</option>
          </select>
        </label>
      </div>
      <p className="analysis-interpretation">
        {result.method==='exact' ? 'Lowest allied advantage across the complete legal population.' :
          `Lowest allied advantage observed in ${result.N.toLocaleString('en-US')} simulated draws. The sample may miss worse teams.`}
        {allies?' Repeated matchups appear once.':' Repeated teams appear once.'} {rows.length === WORST_LIMIT && `Showing up to ${WORST_LIMIT} ${allies?'matchups':'teams'}.`}
      </p>
      {allies?<ol className="matchup-list">
        {rows.slice(0,limit).map((i,rank)=><li key={i}>
          <span className="matchup-rank">#{rank+1}</span>
          <div className="matchup-sides">{[allies,result.teams].map((team,side)=>
            <div key={side} className="matchup-side">
              <b>{side?'Enemy':'Ally'}</b>
              <div className="recommendation-picks">{ROLES.map((role,r)=>{
                const id=result.championIds[team[5*i+r]];
                return <span key={role} title={roleName(role)+' · '+names[id]}>
                  <Portrait id={id}/><small>{names[id]}</small>
                </span>;
              })}</div>
            </div>)}</div>
          <strong aria-label={'Allied advantage '+score(result.scores[i])}>{score(result.scores[i])}</strong>
        </li>)}
      </ol>:<div className="analysis-table-wrap">
        <table className="recommendation-table enemy-worst">
          <thead><tr><th scope="col">Rank</th><th scope="col"><div className="recommendation-picks">{ROLES.map(r=><span key={r}><RoleIcon role={r}/>{roleName(r)}</span>)}</div></th><th scope="col">Allied advantage</th></tr></thead>
          <tbody>{rows.slice(0,limit).map((i,rank)=><tr key={i}>
            <td>{rank+1}</td><td><div className="recommendation-picks">{ROLES.map((role,r)=>{
              const id=result.championIds[result.teams[5*i+r]];
              return <span key={role} title={roleName(role)+' · '+names[id]}><Portrait id={id}/><small>{names[id]}</small></span>;
            })}</div></td><td>{score(result.scores[i])}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      {rows.length > limit && <button className="small-button" onClick={()=>setLimit(limit===5?25:WORST_LIMIT)}>Show more</button>}
    </section>
    {(coverage.missing>0 || coverage.one>0) && <p className="analysis-interpretation enemy-coverage">
      Overall coverage · {coverage.missing.toPrecision(3)} unknown and {coverage.one.toPrecision(3)} one-direction pairs per scenario on average. Missing directions contribute zero. See Calculation details.
    </p>}
  </>;
}

const banColumns = [
  ['ally','Ally presence'],['enemy','Enemy presence'],['score','Ban score']
] as const;
type BanOrder={key:typeof banColumns[number][0]; ascending:boolean};
const signed=(x:number)=>x>0&&x<.00005?'<+0.0001':(x>0?'+':'')+x.toFixed(4);

function BanTable({data,sampled,order,setOrder,limit,more,full,working,onBan}:Pick<Props,'full'|'working'|'onBan'> & {
  data:EnemyDiagnostics['bans']; sampled:boolean; order:BanOrder; setOrder:(order:BanOrder)=>void; limit:number; more:()=>void;
}){
  if(full)return <p role="status">All ten bans are used. Remove a ban in Team configuration to make room.</p>;
  if(data.symmetric)return <p role="status">Both teams have identical options and weights. A shared ban leaves mean advantage at zero.</p>;
  if(!data.suggestions.length)return <p role="status">{sampled
    ? 'No clear positive ban in this sample. Small or uncertain gains are omitted.'
    : 'No legal ban improves mean advantage with a positive benefit from removing the enemy pick.'}</p>;
  const rows=[...data.suggestions].sort((a,b)=>(a[order.key]-b[order.key])*(order.ascending?1:-1));
  return <>
    <p className="analysis-interpretation">Bans are ranked by expected benefit across all roles, accounting for enemy threats and the loss of allied options.{' '}
      <MetricHelp text="The score caps the expected change in draft index at the benefit of removing the enemy pick alone. This avoids rewarding the removal of weak allied picks. The score is not a win probability."/>
    </p>
    <table className="recommendation-table suggested-bans">
      <thead><tr><th scope="col">Champion</th>
        {banColumns.map(([key,label])=><th key={key} scope="col" aria-sort={order.key!==key?'none':order.ascending?'ascending':'descending'}>
          <button className="recommendation-sort" aria-label={'Sort by '+label}
            onClick={()=>setOrder({key,ascending:key===order.key&&!order.ascending})}>
            {label}{order.key===key&&(order.ascending?' ↑':' ↓')}
          </button>
        </th>)}
        <th scope="col">Action</th>
      </tr></thead>
      <tbody>{rows.slice(0,limit).map(row=><tr key={row.championId}>
        <td><span className="enemy-name"><Portrait id={row.championId}/>{names[row.championId]}</span></td>
        <td>{percent(row.ally)}</td><td>{percent(row.enemy)}</td>
        <td><strong className="ally-positive">{signed(row.score)}</strong>{' '}
          <MetricHelp text={`Estimated mean after ban ${signed(row.after)}. Expected change ${signed(row.globalGain)} for ${names[row.championId]}.`}/>
        </td>
        <td><button className="small-button" disabled={working} aria-label={'Ban '+names[row.championId]} onClick={()=>onBan(row.championId)}>Ban</button></td>
      </tr>)}</tbody>
    </table>
    {rows.length>limit&&<button className="small-button" onClick={more}>Show more</button>}
  </>;
}

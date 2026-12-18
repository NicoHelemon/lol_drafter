import {useState} from 'react';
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
const metrics: [Metric, string, string][] = [
  ['appearance', 'Appearance', 'Chance of facing this champion in this role after picks, bans and champion uniqueness.'],
  ['presence', 'Worst 10% presence', 'Share of the worst 10% of outcomes containing this pick. Tied scores share the remaining probability proportionally. Lift compares this share with appearance.'],
  ['impact', 'Impact', 'Mean allied advantage with this pick minus the overall mean. Negative values indicate worse outcomes. This association does not establish causation.'],
];
const percent = (x: number) => x > 0 && x < .0005 ? '<0.1%' : x < 1 && x > .9995 ? '>99.9%' : (100*x).toFixed(1)+'%';
const score = (x: number) => formatIndex(Math.abs(x) < .0005 ? 0 : x);

function Threats({threats, result}: {threats: Threat[]; result: SimulationResult}) {
  const [role, setRole] = useState('all');
  const [limit, setLimit] = useState(5);
  const [sort, setSort] = useState<{key: Metric; ascending: boolean}>({key:'impact', ascending:true});
  const filtered = threats.filter(t => role === 'all' || t.role === role);
  const rows = filtered.filter(t => t.status === 'ranked').sort((a,b) =>
    (a[sort.key]! - b[sort.key]!) * (sort.ascending ? 1 : -1) ||
    ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || Number(a.championId) - Number(b.championId));
  const count = (status: Threat['status']) => filtered.filter(t => t.status === status).length;
  const sampled = result.method === 'monte-carlo';
  return <section className="enemy-panel" aria-label="Enemy threats">
    <div className="section-heading">
      <h2>Enemy threats</h2>
      <select aria-label="Filter threats by role" value={role} onChange={e => {setRole(e.target.value); setLimit(5);}}>
        <option value="all">All roles</option>
        {ROLES.map(r => <option key={r} value={r}>{roleName(r)}</option>)}
      </select>
    </div>
    <p className="analysis-interpretation">Negative impact means lower allied advantage when this pick appears. Overall mean <strong>{score(result.mean)}</strong>.{result.allyTeams&&' An enemy pick can also change which allies are available. Impact measures association, not causation.'}</p>
    {rows.length > 0 && <div className="analysis-table-wrap">
      <table className="recommendation-table enemy-threats">
        <thead><tr><th scope="col">Champion</th><th scope="col">Role</th>
          {metrics.map(([key,label,help]) => <th key={key} scope="col" aria-sort={key !== sort.key ? 'none' : sort.ascending ? 'ascending' : 'descending'}>
            <button className="recommendation-sort" aria-label={'Sort by '+label}
              onClick={() => setSort({key, ascending: key === sort.key ? !sort.ascending : key === 'impact'})}>
              {label}{key === sort.key && (sort.ascending ? ' ↑' : ' ↓')}
            </button> <MetricHelp text={help}/>
          </th>)}
        </tr></thead>
        <tbody>{rows.slice(0,limit).map(t => <tr key={t.role+t.championId}>
          <td><span className="enemy-name"><Portrait id={t.championId}/>{names[t.championId]}</span></td>
          <td><span className="enemy-name"><RoleIcon role={t.role}/>{roleName(t.role)}</span></td>
          <td>{percent(t.appearance)}{sampled && <small>{t.count.toLocaleString('en-US')} draws</small>}</td>
          <td>{percent(t.presence)}<small>Lift {t.lift!.toFixed(2)}×</small></td>
          <td><strong className={t.impact! < -.0005 ? 'enemy-negative' : ''}>{score(t.impact!)}</strong><small>Mean {score(t.mean!)}</small></td>
        </tr>)}</tbody>
      </table>
    </div>}
    {rows.length > limit && <button className="small-button" onClick={()=>setLimit(limit+20)}>Show more</button>}
    <p className="analysis-interpretation">
      {!rows.length && 'No variable threats to rank. '}
      {count('fixed') > 0 && `Guaranteed picks excluded (${count('fixed')}). Their impact is zero by construction, regardless of strength. `}
      {sampled && `At least ${MIN_APPEARANCES} draws required per champion and role. ${count('rare')} below threshold · ${count('unseen')} possible but unseen. `}
      {count('impossible') > 0 && `${count('impossible')} incompatible with champion uniqueness.`}
    </p>
  </section>;
}

export default function EnemyPanels({data, result}: {data: EnemyDiagnostics; result: SimulationResult}) {
  const [mode,setMode] = useState<Diversity>('balanced');
  const [limit,setLimit] = useState(5);
  const allies=result.allyTeams;
  const title=allies?'Worst matchups':'Worst enemy compositions';
  const rows = data.worst[mode];
  const coverage = result.coverage.overall;
  return <>
    <Threats threats={data.threats} result={result}/>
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

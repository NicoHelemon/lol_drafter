export default function RankBadge({rank}:{rank:string|null}){
 return <span className="rank-badge" data-hint={rank??undefined}>{rank&&<img src={`/ranks/${rank.split(' ')[0].toLowerCase()}.png`} alt="" aria-hidden="true"/>}<span>{rank??'Rank not set'}</span></span>;
}

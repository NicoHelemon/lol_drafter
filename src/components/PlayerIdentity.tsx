import type {ReactNode} from 'react';
import RankBadge from './RankBadge';

/** The same two rows are reserved for every seat, including an unoccupied seat. */
export default function PlayerIdentity({name,rank,online,host=false,isYou=false,actions,children,className=''}:{
 name?:string;rank?:string|null;online?:boolean;host?:boolean;isYou?:boolean;
 actions?:ReactNode;children?:ReactNode;className?:string;
}){
 const labels=<>{host&&<b className="host-badge">HOST</b>}{isYou&&<small>you</small>}</>;
 const besideName=isYou&&!!rank;
 return <div className={`player-identity ${className}`} data-empty={!name}>
  <div className="identity-main">
   <span className="identity-name"><i aria-hidden="true" className={`identity-presence${online===undefined?' placeholder':online?' online':' offline'}`}/><b data-hint={name}>{name}</b></span>
   {besideName&&labels}
   {actions&&<div className="identity-actions">{actions}</div>}
  </div>
  <div className="identity-details">
   {rank!==undefined&&<RankBadge rank={rank}/>}
   {!besideName&&labels}
   {children}
  </div>
 </div>;
}

import type {PackedRow} from './model';
interface CachedRow extends PackedRow {id:string;snapshot:string}
function request<T>(req:IDBRequest<T>){return new Promise<T>((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function complete(tx:IDBTransaction){return new Promise<void>((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
/** Public statistics only. Keep two immutable snapshots; never store auth tokens or player profiles. */
export class AnalysisRowCache {
 available=true;private db?:Promise<IDBDatabase|null>;
 private open(){return this.db??=new Promise<IDBDatabase|null>(resolve=>{
  try{const req=indexedDB.open('draftroom-analysis-v1',1);req.onupgradeneeded=()=>{const rows=req.result.createObjectStore('rows',{keyPath:'id'});rows.createIndex('snapshot','snapshot');req.result.createObjectStore('snapshots',{keyPath:'id'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>{this.available=false;resolve(null);};req.onblocked=()=>{this.available=false;resolve(null);};}catch{this.available=false;resolve(null);}
 });}
 async read(snapshot:string,keys:string[],signature:string){
  try{const db=await this.open();if(!db)return [];
   const tx=db.transaction('rows','readonly'),values=await Promise.all(keys.map(key=>request<CachedRow|undefined>(tx.objectStore('rows').get(`${snapshot}/${key}`))));return values.filter((v):v is CachedRow=>!!v&&v.signature===signature);
  }catch{this.available=false;return [];}
 }
 async write(snapshot:string,rows:PackedRow[]){
  try{const db=await this.open();if(!db)return;const tx=db.transaction(['rows','snapshots'],'readwrite'),done=complete(tx);for(const row of rows)tx.objectStore('rows').put({...row,id:`${snapshot}/${row.key}`,snapshot});tx.objectStore('snapshots').put({id:snapshot,touched:Date.now()});await done;
   const metadata=await request<{id:string;touched:number}[]>(db.transaction('snapshots','readonly').objectStore('snapshots').getAll());
   for(const old of metadata.sort((a,b)=>b.touched-a.touched).slice(2)){
    const prune=db.transaction(['rows','snapshots'],'readwrite'),finished=complete(prune),cursor=prune.objectStore('rows').index('snapshot').openCursor(IDBKeyRange.only(old.id));cursor.onsuccess=()=>{const row=cursor.result;if(row){row.delete();row.continue();}};prune.objectStore('snapshots').delete(old.id);await finished;
   }
  }catch{this.available=false;}
 }
}

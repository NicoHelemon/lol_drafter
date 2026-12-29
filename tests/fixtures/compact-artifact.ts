import {execFileSync} from 'node:child_process';
import {analysisFixture,analysisSnapshot} from './analysis-state';
const cache=new Map<string,{descriptor:Record<string,unknown>;compressed:Buffer}>();
/** Use the REAL Python producer to test the cross-language binary contract. */
export function compactFixture(sid=analysisSnapshot,fixture?:ReturnType<typeof analysisFixture>){
 if(!fixture&&cache.has(sid))return cache.get(sid)!;
 const f=fixture??analysisFixture(sid),{pairs:_,...metadata}=f.metadata;
 const result=JSON.parse(execFileSync('python3',['-c',`import sys,json,tempfile,base64
from pathlib import Path
sys.path.insert(0,'scripts/statistics')
from analysis_artifact import generate
from pipeline import encoded
x=json.load(sys.stdin)
with tempfile.TemporaryDirectory() as folder:
 Path(folder,'role-catalogue.json').write_bytes(encoded(x['catalogue']))
 a=generate(folder,{'metadata':x['metadata']},x['groups'],x['model'])
 print(json.dumps({'descriptor':a['descriptor'],'compressed':base64.b64encode(a['bytes']).decode()}))`],{input:JSON.stringify({metadata,catalogue:f.catalogue,model:f.model,groups:Object.fromEntries(f.keys.map(k=>[k,f.raw(k)]))}),maxBuffer:2000000}).toString());
 const value={descriptor:result.descriptor,compressed:Buffer.from(result.compressed,'base64')};if(!fixture)cache.set(sid,value);return value;
}

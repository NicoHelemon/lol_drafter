import {it,expect} from 'vitest';
import {webcrypto} from 'node:crypto';
import {AnalysisCorpus,prepareAnalysis} from '../src/analysis/model';
import {decodeArtifact,type ArtifactDescriptor} from '../src/analysis/compact';
import {Simulation} from '../src/analysis/simulation';
import {ROLES} from '../src/domain/types';
import {champions} from '../src/data/provider';
import {analysisFixture} from './fixtures/analysis-state';
import {compactFixture} from './fixtures/compact-artifact';
Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
const ids=champions.map(c=>c.id);
function fixture(){const f=analysisFixture(),a=compactFixture(),raw=new AnalysisCorpus(ids,f);for(const k of f.keys)raw.apply(raw.pack(k,f.raw(k)));raw.apply(raw.pack('888:Jungle',[]));return {f,a,raw,compact:new AnalysisCorpus(ids,f)};}
async function decode(){const x=fixture();x.compact.loadCompact(await decodeArtifact(Uint8Array.from(x.a.compressed).buffer,x.a.descriptor as unknown as ArtifactDescriptor,x.compact));return x;}
function simulate(c:AnalysisCorpus,mode=0){const picks=ROLES.map((role,i)=>({role,championId:[mode===1?'43':'58',mode===2?'888':'64','103','202','89'][i]})),p=prepareAnalysis(c,{picks,bans:[],seed:312}),s=new Simulation(p,312,10000);while(!s.done)s.step();return s.finish();}
it('Python compact data preserves exact scores, coverage, quantiles and component means including exotic allies',async()=>{const {raw,compact}=await decode();for(const exotic of [0,1,2]){const a=simulate(raw,exotic),b=simulate(compact,exotic);expect(b).toEqual(a);}expect(compact.has('888:Jungle')).toBe(true);});
it('preserves oriented matchups, symmetric synergies, known zeros and absent directions',async()=>{const {raw,compact,f}=await decode();for(const a of f.keys)for(const b of f.keys)for(const r of ['with','vs'] as const){const x=raw.interaction(raw.decode(a),raw.decode(b),r),y=compact.interaction(compact.decode(a),compact.decode(b),r);expect(y.value===null?y.value:Math.abs(y.value)).toBe(x.value===null?x.value:Math.abs(x.value));if(x.value!==null)expect(y.value).toBeCloseTo(x.value,14);expect(y.directions).toBe(x.directions);}});
it('rejects a corrupt file, wrong snapshot/model/catalogue and incomplete dimensions before adoption',async()=>{const {a,compact,f}=fixture(),d=a.descriptor as unknown as ArtifactDescriptor;const bytes=Uint8Array.from(a.compressed);bytes[bytes.length-5]^=1;await expect(decodeArtifact(bytes.buffer,d,compact)).rejects.toThrow('checksum');const good=Uint8Array.from(a.compressed).buffer;for(const context of [{...f,metadata:{...f.metadata,snapshotId:'b'.repeat(64)}},{...f,model:{...f.model,k:900}},{...f,catalogue:{...f.catalogue,entries:[]}}])await expect(decodeArtifact(good,d,new AnalysisCorpus(ids,context))).rejects.toThrow();expect(compact.isCompact).toBe(false);});
it('honors cancellation while a compact file is being validated',async()=>{const {a,compact}=fixture(),c=new AbortController();c.abort();await expect(decodeArtifact(Uint8Array.from(a.compressed).buffer,a.descriptor as unknown as ArtifactDescriptor,compact,c.signal)).rejects.toThrow();expect(compact.isCompact).toBe(false);});
it('rejects invalid masks, unknown nonzero values and malformed matrix dimensions',async()=>{const {a,compact}=fixture(),data=await decodeArtifact(Uint8Array.from(a.compressed).buffer,a.descriptor as unknown as ArtifactDescriptor,compact);data.withMask[0]=4;expect(()=>compact.loadCompact(data)).toThrow('Invalid compact interaction');data.withMask[0]=0;data.with[0]=1;expect(()=>compact.loadCompact(data)).toThrow('Invalid compact interaction');data.with[0]=0;expect(()=>compact.loadCompact({...data,vs:new Float64Array(0)})).toThrow('dimensions');expect(compact.isCompact).toBe(false);});

import type {AnalysisCorpus,CompactInteractions} from './model';
export const ARTIFACT_BUCKET='statistics-analysis';
export interface ArtifactDescriptor {version:number;snapshotId:string;file:string;sha256:string;decodedSha256:string;compressedBytes:number;decodedBytes:number}
export interface CachedArtifact {snapshot:string;signature:string;descriptor:ArtifactDescriptor;compressed:ArrayBuffer}
export function canonical(value:unknown):string {if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical((value as Record<string,unknown>)[k])).join(',')+'}';return JSON.stringify(value);}
async function sha(buffer:ArrayBuffer){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))].map(n=>n.toString(16).padStart(2,'0')).join('');}
export function validateDescriptor(raw:unknown,corpus:AnalysisCorpus):ArtifactDescriptor {
 const d=raw as ArtifactDescriptor,maxDecoded=corpus.width*(corpus.width-1)/2*18+1000000;
 if(!d||d.version!==1||d.snapshotId!==corpus.context.metadata.snapshotId||!Number.isInteger(d.compressedBytes)||d.compressedBytes<20||d.compressedBytes>maxDecoded||!Number.isInteger(d.decodedBytes)||d.decodedBytes<12||d.decodedBytes>maxDecoded||!(/^[a-f0-9]{64}$/.test(d.sha256)&&/^[a-f0-9]{64}$/.test(d.decodedSha256))||d.file!==`analysis-${d.sha256}.bin.gz`)throw Error('Invalid compact manifest');return d;
}
export async function decodeArtifact(compressed:ArrayBuffer,descriptor:ArtifactDescriptor,corpus:AnalysisCorpus,signal?:AbortSignal):Promise<CompactInteractions>{
 const d=validateDescriptor(descriptor,corpus);signal?.throwIfAborted();if(compressed.byteLength!==d.compressedBytes||await sha(compressed)!==d.sha256)throw Error('Compact download checksum mismatch');
 const reader=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),bytes=new Uint8Array(d.decodedBytes);let offset=0;
 try{while(true){signal?.throwIfAborted();const chunk=await reader.read();if(chunk.done)break;if(offset+chunk.value.length>bytes.length)throw Error('Compact payload exceeds declared size');bytes.set(chunk.value,offset);offset+=chunk.value.length;}}catch(e){await reader.cancel().catch(()=>{});throw e;}
 signal?.throwIfAborted();if(offset!==bytes.length||await sha(bytes.buffer)!==d.decodedSha256)throw Error('Compact payload checksum mismatch');
 const view=new DataView(bytes.buffer),decoder=new TextDecoder('utf-8',{fatal:true});if(decoder.decode(bytes.subarray(0,8))!=='DRAANA01')throw Error('Unsupported compact format');const headerSize=view.getUint32(8,true);if(headerSize>1000000||headerSize+12>bytes.length)throw Error('Invalid compact header');const h=JSON.parse(decoder.decode(bytes.subarray(12,12+headerSize))),{pairs:_,...metadata}=corpus.context.metadata;
 if(h.version!==1||h.representation!=='consolidated-float64-triangle'||h.snapshotId!==d.snapshotId||canonical(h.championIds)!==canonical(corpus.ids)||canonical(h.roles)!==canonical(['Top','Jungle','Mid','ADC','Support'])||canonical(h.model)!==canonical(corpus.context.model)||canonical(h.catalogue)!==canonical(corpus.context.catalogue)||canonical(h.metadata)!==canonical(metadata))throw Error('Compact snapshot, calibration or catalogue mismatch');
 const start=Math.ceil((headerSize+12)/8)*8,n=corpus.width*(corpus.width-1)/2;if(start+n*18!==bytes.length)throw Error('Invalid compact payload length');
 // DataView also supports the rare big-endian JS host; no Float32 conversion.
 const floats=(at:number)=>Float64Array.from({length:n},(_,i)=>view.getFloat64(at+i*8,true));
 return {with:floats(start),vs:floats(start+n*8),withMask:bytes.slice(start+n*16,start+n*17),vsMask:bytes.slice(start+n*17)};
}

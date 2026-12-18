// Offline Chromium benchmark. Reuses one already-downloaded compact snapshot.
// node scripts/statistics/benchmark_composition_search.mjs SNAPSHOT_DIR OUTPUT_DIR [--quick]
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import {build} from 'esbuild';
import {chromium} from '@playwright/test';
const [source,output,flag]=process.argv.slice(2);if(!source||!output)throw Error('Provide snapshot and output directories');
await fs.mkdir(output,{recursive:true});
const context=JSON.parse(await fs.readFile(path.join(source,'context.json'),'utf8')),generation=JSON.parse(await fs.readFile(path.join(source,'generation.json'),'utf8'));
const bundle=path.join(output,'search-browser.mjs');await build({entryPoints:['benchmarks/composition-search.ts'],bundle:true,platform:'browser',format:'esm',outfile:bundle});
const encoded=Buffer.from(await fs.readFile(bundle)).toString('base64'),b64=(await fs.readFile(path.join(source,'snapshot/analysis-v1',generation.descriptor.file))).toString('base64');
const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Offline composition search benchmark</title>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH??'/usr/bin/chromium',headless:true});
try{
 const page=await browser.newPage();await page.goto(`http://127.0.0.1:${server.address().port}`);
 const snapshot=await page.evaluate(async({encoded,context,descriptor,b64})=>{window.__search=await import('data:text/javascript;base64,'+encoded);return window.__search.setup(context,descriptor,b64);},{encoded,context:{metadata:context.metadata,catalogue:context.catalogue,model:context.model},descriptor:generation.descriptor,b64});
 const cases=flag==='--quick'?[[3,'general',20261217]]:[[3,'general',20261217],[5,'general',20261217],[5,'general',42],[5,'general',71232],[8,'general',20261217],[10,'general',20261217],[12,'general',20261217],[5,'scout',20261217],[10,'scout',20261217],[12,'scout',20261217],[8,'scout-wide',20261217],[8,'scout-wide',42],[8,'scout-wide',71232]];
 const rows=[];for(const [n,kind,seed] of cases){const r=await page.evaluate(([n,kind,seed])=>window.__search.bench(n,kind,seed),[n,kind,seed]);rows.push(r);await fs.writeFile(path.join(output,'chromium-search.json'),JSON.stringify({snapshot,chromium:browser.version(),rows},null,2));console.log(JSON.stringify({n,kind,seed,ms:r.ms,explored:r.result.explored,finalists:r.result.finalists,exact:r.result.exact,stages:r.result.stages}));}
 if(flag!=='--quick'){const reference=await page.evaluate(()=>window.__search.reference(8,'scout-wide'));await fs.writeFile(path.join(output,'scout-wide-8-exact-reference.json'),JSON.stringify(reference,null,2));console.log(JSON.stringify({referenceCount:reference.count,referenceMs:reference.ms}));}
}finally{await browser.close();await new Promise(r=>server.close(r));}

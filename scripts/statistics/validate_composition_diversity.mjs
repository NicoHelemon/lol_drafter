// Reuses archived search/reference results. No simulations, score calculations or downloads.
// node scripts/statistics/validate_composition_diversity.mjs RESULTS_DIR OUTPUT_DIR
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const [source,output]=process.argv.slice(2);if(!source||!output)throw Error('Provide existing results and output directories');
await fs.mkdir(output,{recursive:true});
const referenceFile=path.join(source,'scout-wide-8-exact-reference.json'),searchFile=path.join(source,'chromium-search.json');
const referenceBytes=await fs.readFile(referenceFile),searchBytes=await fs.readFile(searchFile),reference=JSON.parse(referenceBytes),experiment=JSON.parse(searchBytes);
assert.equal(reference.count,31744);assert.equal(reference.N,3000);
const modulePath=path.resolve(output,'production-diversity.mjs');
await build({stdin:{contents:"export {diverseRecommendations,championDistance} from './src/analysis/search.ts';export {ROLES} from './src/domain/types.ts';export {champions} from './src/data/provider.ts';",resolveDir:process.cwd(),sourcefile:'diversity-validation-entry.ts'},bundle:true,platform:'node',format:'esm',outfile:modulePath});
const {diverseRecommendations,championDistance,ROLES,champions}=await import(pathToFileURL(modulePath).href),names=new Map(champions.map(c=>[c.id,c.name]));
const rows=reference.top.map(row=>({...row,picks:row.id.split(':').map((championId,r)=>({championId,role:ROLES[r]}))})),referenceRanks=new Map(rows.map((r,i)=>[r.id,i+1]));
for(let i=1;i<rows.length;i++)assert.ok(rows[i-1].mean>=rows[i].mean,'Reference prefix is not ordered by mean');
const human=row=>({id:row.id,mean:row.mean,referenceRank:referenceRanks.get(row.id)??null,picks:row.picks.map(p=>({...p,name:names.get(p.championId)}))});
const minimumDistance=rows=>Math.min(...rows.flatMap((a,i)=>rows.slice(i+1).map(b=>championDistance(a.picks,b.picks))));
const comparisons=[];
for(const mode of ['overall','balanced','high']){
 const ideal=diverseRecommendations(rows,mode,5);assert.equal(ideal.length,5,'The archived prefix is too short to determine the exact diversified top five');
 const maximumReferenceRank=Math.max(...ideal.map(r=>referenceRanks.get(r.id)));
 // Once the greedy scan has accepted five results in an exact ranking prefix,
 // none of the unarchived, lower-ranked rows can affect that selection.
 for(const seed of [20261217,42,71232]){
  const trial=experiment.rows.find(r=>r.kind==='scout-wide'&&r.n===reference.n&&r.seed===seed);assert.ok(trial);assert.equal(trial.result.explored,reference.count);assert.equal(trial.result.exact,false);assert.ok(trial.result.recommendations.every(r=>r.method==='exact'));
  const actual=diverseRecommendations(trial.result.recommendations,mode,5),ids=new Set(actual.map(r=>r.id)),overlap=ideal.filter(r=>ids.has(r.id)).length;
  const knownMeans=new Map(rows.map(r=>[r.id,r.mean])),sumMeanGap=ideal.reduce((s,r)=>s+r.mean,0)-actual.reduce((s,r)=>s+(knownMeans.get(r.id)??r.mean),0);
  comparisons.push({mode,seed,referenceCount:ideal.length,actualCount:actual.length,overlap,orderIdentical:ideal.map(r=>r.id).join('|')===actual.map(r=>r.id).join('|'),maximumReferenceRank,minimumChampionDistance:minimumDistance(actual),referenceMeanSumMinusActualMeanSum:sumMeanGap,retention:Object.fromEntries(Object.entries(trial.selections).map(([phase,list])=>[phase,ideal.filter(r=>list.includes(r.id)).length])),reference:ideal.map(human),progressive:actual.map(human)});
 }
}
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),result={snapshot:experiment.snapshot,sourceCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),seeds:[20261217,42,71232],alliedCompositions:reference.count,enemyCompositions:reference.N,referencePrefixLength:rows.length,productionSelector:'src/analysis/search.ts:diverseRecommendations',newSimulations:0,newScoreCalculations:0,sources:{reference:{file:referenceFile,sha256:sha(referenceBytes)},search:{file:searchFile,sha256:sha(searchBytes)}},comparisons};
await fs.writeFile(path.join(output,'diversity-validation.json'),JSON.stringify(result,null,2)+'\n');
const header=['mode','seed','reference_count','actual_count','overlap','same_order','last_reference_rank','minimum_distance','sum_mean_gap','retained_refinement','retained_finalists'];
const csv=[header.join(','),...comparisons.map(r=>[r.mode,r.seed,r.referenceCount,r.actualCount,r.overlap,r.orderIdentical,r.maximumReferenceRank,r.minimumChampionDistance,r.referenceMeanSumMinusActualMeanSum,r.retention.refining,r.retention.finalizing].join(','))].join('\n')+'\n';
await fs.writeFile(path.join(output,'diversity-validation.csv'),csv);
console.log(csv);

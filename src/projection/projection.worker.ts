import { projectedSwaps } from './swaps';
import { AnalysisRowCache } from '../analysis/cache';
import { ARTIFACT_BUCKET, canonical, decodeArtifact, validateDescriptor } from '../analysis/compact';
import { AnalysisCorpus, type AnalysisContext } from '../analysis/model';
import { champions } from '../data/provider';
import { compile, project } from './engine';
import type { Request, Reply } from './room';

const cache = new AnalysisRowCache();
let current:
  | { key: string; promise: Promise<ReturnType<typeof compile>>; controller: AbortController }
  | undefined;
async function load(context: AnalysisContext, signal: AbortSignal) {
  const sid = context.metadata.snapshotId!;
  if (!/^[a-f0-9]{64}$/.test(sid)) throw Error('Invalid snapshot');
  const corpus = new AnalysisCorpus(
    champions.map((c) => c.id),
    context,
  );
  const cached = await cache.readArtifact(sid, corpus.signature);
  if (cached) {
    try {
      corpus.loadCompact(await decodeArtifact(cached.compressed, cached.descriptor, corpus, signal));
    } catch {
      signal.throwIfAborted();
      await cache.removeArtifact(sid);
    }
  }
  if (!corpus.isCompact) {
    const url = import.meta.env.VITE_SUPABASE_URL;
    if (!url) throw Error('Missing statistics endpoint');
    const base = url + '/storage/v1/object/public/' + ARTIFACT_BUCKET + '/' + sid + '/v1/';
    const manifest = await fetch(base + 'manifest.json', { signal });
    if (!manifest.ok) throw Error('Missing projection manifest');
    const descriptor = validateDescriptor(await manifest.json(), corpus);
    const response = await fetch(base + descriptor.file, { signal });
    if (!response.ok) throw Error('Missing projection data');
    const compressed = await response.arrayBuffer();
    corpus.loadCompact(await decodeArtifact(compressed, descriptor, corpus, signal));
    void cache.writeArtifact({ snapshot: sid, signature: corpus.signature, descriptor, compressed });
  }
  signal.throwIfAborted();
  return compile(corpus);
}

function prepare(context: AnalysisContext) {
  const key = canonical(context);
  if (current?.key === key) return current.promise;
  current?.controller.abort();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  const promise = load(context, controller.signal).finally(() => clearTimeout(timeout));
  current = { key, promise, controller };
  return promise;
}
let latest = 0;
self.onmessage = async ({ data: { id, job } }: MessageEvent<Request>) => {
  latest = id;
  let reply: Reply;
  try {
    const data = await prepare(job.context);
    if (id !== latest) return;
    const result = project(data, job.lineup, job.banAction ?? false);
    if (result.projection && !job.banAction?.replacing)
      result.projection.swaps = projectedSwaps(data, job.lineup, result.projection);
    reply = { id, ...result };
  } catch {
    if (id !== latest) return;
    current = undefined;
    reply = { id, reason: 'Projection data unavailable for this snapshot.' };
  }
  self.postMessage(reply);
};

# Composition analysis — statistical contract and 1A history

The current compact loading path and 0.025-bin implementation are documented in [COMPACT_ANALYSIS.md](COMPACT_ANALYSIS.md). The 1A measurements below are historical baselines.

Entry: **Analyze composition**, the third home card, or `/analysis`. Choose one ally per role, optionally add up to ten bans, then click **Analyze composition**. **Reset all** restores ten anonymous roles, clears bans and results, and preserves the simulation seed. The page does not read, modify or join a room, and uses saved player profiles only to import local candidate pools. See [stage 2A](SCOUTING_ANALYSIS.md) for mixed enemy populations and exact small-space evaluation. `?snapshot=<64-character id>` pins a retained snapshot; otherwise the page reads the current published snapshot on entry or explicit refresh.

## Statistical contract

- General-population enemy eligibility: at least 5,000 games **on that role**, without a role-share or pickrate filter. Allies can be any champion–role, including exotic picks.
- Remove allies and bans from every enemy role. Draw the five roles independently, weighted by role games. Reject the entire draw if a champion repeats; retain repeated legal teams. A matching preflight distinguishes impossible role assignments from inefficient rejection sampling.
- For large enemy spaces, keep 100,000 accepted scenarios with a deterministic unsigned 32-bit seed. The seed is reproducible for identical inputs and snapshot; ordering is numeric champion ID and fixed role order.
- Reuse the production direction adjustment and consolidation. Apply shrinkage once to each original Delta 2, then consolidate; missing directions contribute zero. An unobserved interaction remains explicitly unknown, while a known zero retains its direction count.
- For complete teams, the existing advantage is `D = (2/45) × (sum 10 ally synergies + sum 25 ally→enemy matchups − sum 10 enemy synergies)`. There is no new calibration or attenuation.
- Use raw scores for moments, signs and histogram membership. Variance is the empirical population variance. Quantiles are the smallest observed value reaching the requested cumulative probability (`ceil(p × N) − 1`). Histogram bins are `[k/40, (k+1)/40)` (0.025 point); exact zeros have a separate overlay.
- Coverage counts 45 unique interactions per scenario, split into 10/25/10, with zero, one or two usable directions. The displayed coverage is the fraction with at least one direction; diagnostics retain all counts.

Each result retains the accepted five champion IDs (indices into its champion ID table) and unrounded score per scenario, plus mean contributions, coverage and timings. They stay in memory, not persistent storage. Changing allies, bans, seed or snapshot hides results immediately and cancels/ignores obsolete jobs, including jobs still loading data.

## Legacy loading and row cache (1A fallback)

The independent Web Worker handles downloads, JSON parsing, adjustment, matrix preparation, sampling and statistics. It reads the existing authenticated statistics tables using the browser's regular session, including anonymous sessions. No migration, management token or new database permission is needed.

The worker requests the eligible enemy rows plus the five ally rows, in batches of 20 with two concurrent requests. It compacts and discards each raw batch. Direction values use Float64 arrays; availability masks are separate. Preparation requires both directional rows to have finished loading: an HTTP error or failed load cannot silently become an unknown interaction. A successful empty row is a known absence of source data only after verifying that the published snapshot still exists; snapshot purging cannot silently become an empty corpus.

Rows are reused in memory and IndexedDB, keyed by immutable snapshot, champion–role, format version, champion ordering and calibration. Only public statistics are cached; auth tokens and profiles are excluded. The persistent cache retains two snapshots. If IndexedDB is unavailable, in-tab reuse still works. New ally picks fetch only rows not already cached; bans and seed changes need no interaction downloads.

**Remaining cost:** a cold cache still transfers the original large JSON corpus (about 72 MB decoded for the diagnostic snapshot's eligible cohort). The worker protects responsiveness, but cannot remove network transfer or database serialization. The cache is not an optimization of the first visit or a newly published snapshot. Timing diagnostics distinguish loading, preparation, sampling and summary calculation; decoded JSON bytes are not compressed wire bytes.

## Loading decision implemented in 1B: static artifact versus compact SQL read

| Approach | Transfer and storage | Server calculation | Maintenance |
| --- | --- | --- | --- |
| 1A existing shards + local compact cache | Large first transfer; subsequent composition edits reuse compact rows. Dense corpus is about 13.5 MB for 173 × 5 champion–roles, plus working arrays and transient raw batches. | Existing shard reads and JSON serialization on each cold visit. | No backend change; compatible with current snapshot lifecycle. |
| Daily compact snapshot artifact | One compressed, immutable CDN object per retained snapshot; HTTP/browser caching. Complete coverage can overfetch relative to a single composition, but removes repeated JSON field names and unused source fields. | Adjust/consolidate once during daily publication; object delivery afterward. | Add generation, validation, upload, versioned manifest and cleanup to the publisher. Coordinate publication and retention with snapshots. |
| Compact SQL/RPC read | Tailored numeric arrays for the enemy cohort and arbitrary allies; reusable by snapshot. No extra artifact storage. | Project/consolidate rows on each uncached query, with database CPU and response serialization. | Add and secure a SQL function, validate both directions and missingness, benchmark query cost. Requires a Supabase migration. |

**Decision for 1B:** use the daily artifact for this broad, stable analysis workload. The existing publisher already collects and verifies all raw rows locally before promoting `statistics_current`, making it a natural generation point. A compact SQL read remains useful for small targeted queries or if artifact publication proves too costly operationally. The artifact is implemented in 1B; the compact SQL endpoint remains unnecessary for this workload.

The artifact must preserve **all** champion–role combinations and their available interactions, not just the ≥5,000-game cohort: exotic allies and future scouting need them. Store consolidated Float64 values and 0/1/2-direction availability separately, with explicit matchup orientation, champion/role ordering, snapshot ID, calibration identity, format version and content hash. Do not shrink consolidated values again. Measure complete-artifact size before choosing sparse versus dense layout; the earlier ~4.4 MB JSON projection covered the eligible cohort and is **not** a size estimate for the complete artifact.

The implemented order deliberately protects raw publication: promote the verified
raw snapshot first, then optionally generate/upload the content-addressed object
to Supabase Storage and expose its manifest after the object is ready. An artifact
failure does not roll back raw publication; clients can fall back to shards.
Retention follows existing snapshot protections, with best-effort orphan cleanup.
A daily Netlify rebuild is unnecessary, and no compact SQL/RPC migration was
needed. See [COMPACT_ANALYSIS.md](COMPACT_ANALYSIS.md) for the actual storage,
validation and credential contract rather than treating this design comparison
as an outstanding implementation plan.

## Validation

`tests/composition-analysis.test.ts` covers weighted flex sampling, whole-draw rejection, score parity with the production engine, contributions, direction coverage, known zero versus unknown, decimal histogram boundaries, legal-assignment preflight, sampling limits, malformed data and cache reuse without double adjustment.

`tests/browser/analysis.spec.ts` runs the actual Worker with a controlled backend: selection, histogram, memory and IndexedDB reuse, lazy exotic allies, pins, errors and stale-result cancellation. Existing site tests remain part of CI. Browser screenshots check desktop/mobile layout. Live-snapshot measurements and release checks are recorded separately when performed.

## First measurements on real data

A local production build in headless Chromium, with an empty browser cache, analyzed Renekton / Lee Sin / Ahri / Jhin / Leona, no bans, seed 20261216, snapshot `b293f5acadc2129e9b5696ec5690aa9f41ad8e9c01b431d853c36b8c9902b773`.

| Phase | First run | Same tab | After page reload |
| --- | ---: | ---: | ---: |
| Load/compact or restore | 6.960 s | 0.014 s | 0.284 s |
| Prepare | 0.053 s | 0.127 s | 0.069 s |
| Sample 100,000 accepted teams | 0.295 s | 0.526 s | 0.284 s |
| Summarize | 0.046 s | 0.062 s | 0.044 s |
| Worker total | 7.354 s | 0.728 s | 0.682 s |

These are individual measurements on this Cloud machine, not performance guarantees. Both warm runs downloaded zero interaction shards. Same-seed scores reproduced exactly. Mean -0.086453; standard deviation 0.184670; Q10 -0.320415; median -0.089347; Q90 +0.150669; favorable share 31.414%. The three mean contributions were -0.081605, -0.013466 and +0.008619.

Separately, on the 16 December diagnostic corpus (`fe2ed0f…049a5`), 1,000 generated matchups agreed with the production scoring engine to a maximum absolute difference of `1.11e-16`. The headless journey checked memory/disk reuse, the 45-pair coverage, contributions, desktop/mobile rendering and absence of room reads/mutations. Current browser time varies with network, storage and concurrent load.

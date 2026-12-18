# Composition analysis — stage 2A

> The probability, exact-evaluation and identity-retention contracts below remain
> current. Stage 2B is now implemented; its [implementation and UI rules](../analysis/find-best-compositions.md)
> supersede the initial separate-lock interface. Overview: [PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md).

The standalone `/analysis` page supports saved-player/team imports, locally edited candidate pools, a manually selected five-champion ally composition, and mixed enemy populations. It does not read or write rooms. Imports only read the existing scouting library; no new Supabase migration, policies, RPCs or Storage format are required. Saved profiles/teams are never changed by analysis edits.

## Player identity and role flexibility

`AnalysisTeam.seats` maps the currently assigned role to its configuration. An imported seat contains an `AnalysisPlayer` with stable ID, name, main role and source version, the **complete original five-role pools**, and a separate complete editable copy. The assigned seat is independent of the main role. Manual seats retain their own candidate pool. Team ID/name/version are retained as source metadata.

Importing Nicolas into Mid does not relabel his main role or discard his Top pool. Moving an already imported player to another seat keeps all locally edited secondary-role pools and removes the duplicate seat assignment. The two sides are independent. Edits copy arrays rather than aliasing the library or imported baseline.

A fixed ally pick is distinct from its candidate pool. In the current editor,
adding a candidate does not select it. Clicking a candidate explicitly selects
and imposes it for analysis/search; clicking it again releases that constraint.
There is no separate “Lock pick” control. Imported pools do not automatically
select a champion, although a singleton already determines the role's only
possibility. Removing an imported identity returns that seat to manual configuration.

The Worker receives a **derived role population**, not the authoritative player configuration. Keep `AnalysisTeam` as the source when adding later role permutations: enumerate feasible player–role assignments from each player's full pools, deduplicate compositions by role-ordered champion IDs, and retain a feasible assignment witness per composition. This is not implemented in 2A. No rank, mastery, personal winrate or subjective preference enters any score/probability.

## Enemy probability model

Each role independently selects one of:

- `general`: unchanged eligibility of at least 5,000 games on that role, weighted by role game counts.
- `pool`: explicitly supplied champions, uniform before legality conditioning, without any popularity, role-share or game-count threshold.
- `fixed`: a singleton explicit pool.

An absent configuration means general population. An explicitly empty pool, including after bans/ally exclusions, is an error, never a fallback to general. Pools are unique champion IDs; choices are sorted numerically, retaining deterministic sampling order. All allies and bans are excluded from every enemy role. A bipartite matching preflight detects impossible assignments even when individual pools are nonempty. All ten chosen champions must differ.

The legal distribution is the product of initial role probabilities conditioned on no repeated champion. Renormalizing each role after ally/ban exclusions gives the same conditioned joint distribution. Flex champions occurring in several fixed-role pools are allowed possibilities, but may appear only once in a realized composition.

The compact snapshot contains all roles and needs no changes. The legacy fallback loads general rows only for general roles, plus selected allies and explicitly supplied enemy roles, preserving exotic directions and missing-versus-zero coverage.

## Exact versus Monte Carlo

`ExactAnalysis` traverses the full Cartesian product if its upper bound is **at most 50,000 combinations**, including combinations later rejected. This conservative bound controls traversal time even with many duplicate champions. Enumeration yields between chunks for cancellation, stores each legal role-ordered composition once, and normalizes its product weight across all legal compositions. Five uniform pools therefore produce equal legal weights. Results expose the method and the number of legal compositions evaluated. Above the bound, the existing deterministic rejection sampler produces 100,000 accepted teams, with unchanged random stream and scoring.

Exact probabilities weight every statistic, histogram bin, mean contribution and direction-coverage count. Quantiles use the weighted inverse CDF. Individual analysis and search share
[`weightedQuantiles`](../../src/analysis/weighted.ts). Both total and prefix masses use compensated
summation. A shortfall of at most `4 × Number.EPSILON × target mass` counts as equality
to absorb Float64 normalization and summation errors. The same boundary splits the lower
10% tail. This tolerance scales with the weights and never rounds the scores. Uniform exact distributions use the same raw-score description routine as equally weighted samples, avoiding floating accumulation around rank boundaries. Histogram bins remain `[k/40,(k+1)/40)` with probability mass in the ordinate. Weighted exact-zero overlays use probability mass, not zero-count divided by composition count.

“Worst 10% average” is the lower expected shortfall: sort raw scores and average the bottom 10% of probability mass, splitting an observation at the boundary. Monte Carlo uses the lowest 10,000 scores of 100,000; exact distributions use their conditioned weights. No statistic uses histogram-bin representatives.

## Validation and threshold measurements

Real snapshot: `b293f5acadc2129e9b5696ec5690aa9f41ad8e9c01b431d853c36b8c9902b773`. Frozen 1B baseline: `9ee487c`. Four 100,000-team runs (reference and Renata jungle, seeds 20261216 and 42) have identical SHA-256 hashes for scores/teams and identical pre-existing metrics, contributions and coverage. Reference mean remains `-0.08645273072386739`; lower expected shortfall is `-0.40429129197731056`.

An exact 50,000-composition calculation on real interactions took about **107 ms** in Node on the Cloud machine. A separate Chromium microbenchmark with disjoint uniform pools, nontrivial matchup/synergy values and 50,000 legal compositions measured enumeration plus statistics:

| Chromium CPU rate | Three observed totals |
|---|---|
| Normal | 228, 147, 84 ms |
| 4× slowdown | 356, 211, 179 ms |
| 6× slowdown | 279, 394, 680 ms |

These include JIT/warm-up variability, not downloads or preparation. CPU throttling approximates a slower device; it is not a physical-phone benchmark. Execution in the actual app stays in its Worker. The conservative product cap also bounds score/team/weight storage to approximately 1.3 MB of typed payloads, plus working arrays and statistics temporaries. This threshold can be revisited with real mobile measurements.

Tests cover mixed and uniform probabilities, fixed/exotic enemies, bans/shared champions, explicit exhausted pools, Hall conflicts, exact/Monte Carlo agreement within sampling error, weighted expected shortfall with a fractional boundary, deterministic enumeration chunks, complete identity/pool retention, local-edit isolation, and import/results invalidation through the actual browser Worker. Existing loading, corruption, caches, snapshot pins and cancellation paths remain covered.

## Extensions not implemented

Automatic ally enumeration/ranking is delivered in [2B](../analysis/find-best-compositions.md).
Automatic player-role permutations, scouting-library sharing, ban suggestions,
unknown-role flex modeling and game theory remain unimplemented. A separate
future optimization stage is not an instruction to start one.

## Room visual conventions

The editor uses Room team-title colors and import placement, `PlayerIdentity` (including rank as display-only import metadata), seat headers, candidate sizes, and the existing `champion-choice`, `tile-selected`, `picked-mark`, `tile-unavailable`, add and remove styles. Analysis-specific CSS is scoped to its own editor; Room components and global styles are unchanged. Statistical tiles such as `DraftChampion` are not used because they require a live room score and contributions that are not relevant to this configuration screen.

Selected champions and candidate pools share one deduplicated grid. Clicking a
candidate selects it; clicking it again clears its explicit selection while
keeping the candidate. Removing a selected candidate also clears the selection.
Adding candidates does not select them. An enemy selection fixes its champion;
otherwise the population follows the general/pool/singleton rules documented in
2B. Picks in other roles and bans remain visible but unavailable in imported
pools. Each slot reserves the same identity rows for consistent grid alignment.
Local edits remain independent of saved profiles.

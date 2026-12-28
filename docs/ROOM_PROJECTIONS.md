# Compact Room projections (5B.2)

The Room worker consumes the existing compact statistics artifact for **the Room snapshot**. It checks both checksums, role order, champion ids, calibration, catalogue and metadata before compiling interactions. Only this public artifact can enter the shared IndexedDB cache. No session token, Room identifier, player record or candidate list is needed to download it. No schema change. Draft analysis keeps its own execution path.

## What is estimated

D is final allied advantage. Each unordered pair contributes its already adjusted interaction twice divided by 45 with today's unit weights. Allied synergies add, enemy synergies subtract, matchups use the allied direction. Missing directions retain the existing zero contribution. Known interactions are the terms between fixed picks only. At ten picks the expected remainder is exactly zero.

Open roles use the effective Room pool (uniform before conditioning), otherwise Solo Queue games at the role from 5,000 games. Ranked uses its temporary enemy data. Bans remove choices. A depleted pool stays constrained. Fixed picks replace the row without erasing its reference weights. We never remove a picked champion from other rows prematurely.

The laboratory's subset product over champions counts legal assignments. Each bit denotes a role slot. A champion contributes either nothing or one weighted choice, never two. The coefficient of all ten bits is the partition. The second polynomial carries the pair score. Removing the terms incident on a champion and reopening one bit yields the mass and final mean for each forced choice, even outside the original support. These are exact finite sums up to floating point error. No sampling, seed or win probability.

A matching checks global feasibility independently. Small conditional masses trigger another matching and, when feasible, a direct non-subtractive mass calculation with incident scores. Each active row must reconstruct the partition and mean. Failed numerical checks degrade the whole estimate. A missing reference for a single reopened role instead keeps the bar and any computable replacement.

The reference weights are initial weights times compatible mass for the other nine slots, normalised anew. Pick impact is the forced mean minus this reference for allies, reversed for enemies. The preview always uses forced mean minus current mean, allied perspective. Impacts cannot be summed.

## Selection

The general reference replaces only the target role. Suggestions require 5% role share, at least 5,000 games, a legal continuation and at least one direction for every revealed pair. Hybrid order reserves best and most likely first, then ranks by positive general impact times conditional frequency, frequency, numeric id. Deduplicate before filling the measured space. An already selected or personal choice consumes no extra suggestion slot. Sort each visible group by unrounded personal impact. Suggestions never change reference weights.

PREVIEW_FIT_GAP in src/projection/engine.ts is initially 0.20. At least 20 eligible champions, one vote each, including an eligible incumbent. Use interpolated P5/P95, distance to median and the displayed sign. The 2/5 relation to the historical individual score applies to differences with nine other picks fixed only.

## Preview calibration check

500 synthetic observations across 100 drafts per snapshot, targeting an open enemy slot. Columns count cases with at least one Excellent / Poor option anywhere in the eligible catalogue, then cases with either mark in six available tiles under hybrid selection. A case may have both signs. Role and stage rows use no explicit pool. For pool sensitivity, only the target gets the top one or eight remaining eligible-by-volume-and-share champions, before checking pair coverage. No bans.

| Group | Cases | 17 Dec 2026 | 18 Dec 2026 |
| --- | ---: | --- | --- |
| Top | 100 | 3 / 18 / 3 | 4 / 19 / 5 |
| Jungle | 100 | 33 / 17 / 33 | 35 / 15 / 35 |
| Mid | 100 | 19 / 21 / 19 | 14 / 23 / 14 |
| Bottom | 100 | 19 / 39 / 20 | 16 / 42 / 17 |
| Support | 100 | 12 / 23 / 14 | 9 / 19 / 11 |
| 2 picks | 100 | 1 / 7 / 1 | 1 / 6 / 1 |
| 4 picks | 100 | 4 / 10 / 5 | 4 / 13 / 5 |
| 6 picks | 100 | 19 / 18 / 19 | 14 / 18 / 14 |
| 8 picks | 100 | 27 / 38 / 28 | 27 / 39 / 29 |
| 9 picks | 100 | 35 / 45 / 36 | 32 / 42 / 33 |
| No pool | 500 | 86 / 118 / 89 | 78 / 118 / 82 |
| One | 500 | 85 / 114 / 85 | 77 / 114 / 77 |
| Eight | 500 | 86 / 118 / 36 | 78 / 118 / 35 |

The threshold is selective early, with substantial role differences. Changing one baseline shifts all impacts together, so distances to median stay fixed but the sign requirement and visible set can change. The two adjacent snapshots overlap heavily in their 14-day windows. These correlated cases measure display frequency, not predictive performance or an optimal threshold. On 17 Dec the port reproduced both leading scores and identities and the second visible champion on all 500 reference rows.

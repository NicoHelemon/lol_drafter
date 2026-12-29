# Compact Room projections (5B.2)

> See [collective swaps](collective-swaps/README.md) for the action and consent layer added in migration 035. Projection math stays unchanged.

The Room worker consumes the existing compact statistics artifact for **the Room snapshot**. It checks both checksums, role order, champion ids, calibration, catalogue and metadata before compiling interactions. Only this public artifact can enter the shared IndexedDB cache. No session token, Room identifier, player record or candidate list is needed to download it. No schema change. Draft analysis keeps its own execution path.

## What is estimated

D is final allied advantage. Each unordered pair contributes its already adjusted interaction twice divided by 45 with today's unit weights. Allied synergies add, enemy synergies subtract, matchups use the allied direction. Missing directions retain the existing zero contribution. Known interactions are the terms between fixed picks only. At ten picks the expected remainder is exactly zero.

Open roles use the effective Room pool (uniform before conditioning), otherwise Solo Queue games at the role from 5,000 games. Ranked uses its temporary enemy data. Bans remove choices. A depleted pool stays constrained. Fixed picks replace the row without erasing its reference weights. We never remove a picked champion from other rows prematurely.

The laboratory's subset product over champions counts legal assignments. Each bit denotes a role slot. A champion contributes either nothing or one weighted choice, never two. The coefficient of all ten bits is the partition. The second polynomial carries the pair score. Removing the terms incident on a champion and reopening one bit yields the mass and final mean for each forced choice, even outside the original support. These are exact finite sums up to floating point error. No sampling, seed or win probability.

A matching checks global feasibility independently. Small conditional masses trigger another matching and, when feasible, a direct non-subtractive mass calculation with incident scores. Each active row must reconstruct the partition and mean. Failed numerical checks degrade the whole estimate. A missing reference for a reopened role still permits both the bar and legal forced scores.

## Individual score

The portrait shows the conditional expectation of the champion’s own final score. Impose the champion, including an outsider, and use the compatible assignments of the other nine slots. The polynomial already computes the incident part of the collective numerator. Accumulate it separately in the same loop, divide by compatible mass and multiply by +5/2 for allies or −5/2 for enemies. Each adjusted interaction enters the collective result twice with denominator 45, and the individual result once with denominator 9. This conversion assumes the current equal unit weights. The recovery path retains the incident sum during the traversal for the forced edge alone. When all nine partners are fixed, use the original adjusted interactions directly, opponents first, without intermediate scaling.

The worker also retains the same incident terms by partner slot. A packed array stores ten values per champion-role including a zero for Self (138,400 bytes for 173 champions). Each cell uses the same conditional mass as the total. In direct recovery the forced pick is certain, so each partner’s compatible mass times the corresponding interaction gives its numerator. Multiply by ±45/2 to recover the champion’s perspective in raw interaction units. Hovering only reads these results.

The tooltip groups cells by fixed versus open roles, excluding the previous holder. Divide each group sum by nine. Only documented revealed pairs count toward coverage. Missing pairs remain N/A with a zero contribution. Without a projection, hide the split and estimates. Preserve the engine total rounded to cents T. For unrounded contributions R and E in cents, the nearest integer to (R + T − E) / 2 minimises combined squared display error. Show the other contribution as T minus this integer. These adjustments never enter ranking or computation. This is statistical compatibility, not win probability or a tier list.

The worker checks that the allied mean of five scores minus the enemy mean reconstructs D in expectation to within 1e−8. Fixed roles contribute the selected champion’s score. For open roles, average using the reference weights times compatible mass, renormalised after enforcing uniqueness. Scores are independent of the target’s own pool given a legal imposition, including a singleton. An unavailable choice has no numerical score.

The allied preview subtracts the current mean from the forced mean. Other roles can change distribution as a result. The 2/5 rule for score differences only holds with the other nine picks fixed. Internal pick impact still compares the forced mean to the reopened reference, with reversed sign for enemies.

## Selection and display

Suggestions require 5% role share, at least 5,000 games, a legal continuation and at least one direction for every revealed pair. For selection, substitute general weights at this role only. Reserve the best expected collective choice and the most likely choice, then rank by positive general impact times conditional frequency, frequency and numeric id. A selected or personal choice consumes no extra suggestion slot. Frequency alone remains available. Available pool picks get first claim on row capacity. Fill only free spots from the deduplicated list. Sort all retained choices together by descending unrounded Individual score, then numeric id, with missing scores last. Keep unavailable entries at the end. Freeze the inspected order during recalculation while updating availability. Suggestions never change reference weights.

Pool takes precedence over automatic labels. With Prioritize fit on, Best pick takes precedence over Most likely pick when both select the same champion. Balanced pick indicates a positive weighted gain. Frequency fills use the one-based position in `slot.frequent` before any display filtering. Rank one reads Most likely pick, followed by 2nd most likely pick, 3rd most likely pick and so on. With Prioritize fit off, every projected suggestion uses this probability rank. Without a projection, the fallback shows no probability rank.

The December 17 laboratory comparison reproduced the two winners and top-three overlap in all 500 rows of the supplied CSV. The winners agreed in 491 cases. Maximum collective loss for the individual winner was 0.004164. Two-champion pool scores and impacts matched within 5e−9. Comparing to d0a9ddb on the same 500 drafts, the mean, known share, all forced means, probabilities, internal impacts and both suggestion lists were identical before display sorting.

## Contour sensitivity

Use interpolated P5/P95 from at least 20 eligible champions with one vote each, including an eligible incumbent. Require a matching nonzero displayed sign and a minimum absolute distance from the median. The preview uses **0.50** in `PREVIEW_FIT_GAP`. Without a pool, 0.40 marks around 40% of rows and over two thirds at nine picks. At 0.60 the mark almost disappears early. 0.50 keeps the historical scale and marks 15–18% overall, rising to 31–36% at nine picks.

Each cell counts cases with an Excellent or Poor fit among the first six visible portraits, in December **17 / 18 / 27** order. Same 100 synthetic drafts, five stages per draft, open enemy role, no bans. Stage and role rows use no explicit pools. Pool variants change the target only. One and eight use the most played remaining champions passing volume and role share. Two uses the supplied pair for that case. Changing the target pool affects visibility through membership and space, even when forced scores are identical.

| Group | Cases per snapshot | 0.40 | 0.50 | 0.60 |
| --- | ---: | ---: | ---: | ---: |
| Top | 100 | 35 / 33 / 34 | 3 / 5 / 16 | 1 / 1 / 2 |
| Jungle | 100 | 51 / 56 / 46 | 33 / 35 / 17 | 19 / 18 / 6 |
| Mid | 100 | 34 / 38 / 36 | 19 / 14 / 13 | 9 / 6 / 5 |
| Bottom | 100 | 38 / 41 / 33 | 20 / 17 / 5 | 8 / 5 / 2 |
| Support | 100 | 37 / 34 / 50 | 14 / 10 / 24 | 5 / 6 / 11 |
| 2 picks | 100 | 3 / 3 / 5 | 1 / 0 / 1 | 0 / 0 / 0 |
| 4 picks | 100 | 21 / 24 / 20 | 6 / 5 / 7 | 2 / 0 / 2 |
| 6 picks | 100 | 41 / 40 / 37 | 18 / 14 / 9 | 7 / 4 / 1 |
| 8 picks | 100 | 60 / 65 / 64 | 28 / 29 / 27 | 13 / 14 / 9 |
| 9 picks | 100 | 70 / 70 / 73 | 36 / 33 / 31 | 20 / 18 / 14 |
| Pool size 0 | 500 | 195 / 202 / 199 | 89 / 81 / 75 | 42 / 36 / 26 |
| Pool size 1 | 500 | 195 / 202 / 199 | 89 / 81 / 75 | 42 / 36 / 26 |
| Pool size 2 | 500 | 210 / 215 / 203 | 99 / 95 / 77 | 50 / 43 / 28 |
| Pool size 8 | 500 | 59 / 63 / 83 | 37 / 34 / 28 | 19 / 15 / 8 |

At 0.50 without pools, Excellent appears in 86 / 77 / 75 cases, Poor in 6 / 6 / 6. Both can appear together. The hybrid selection favors strong options. These frequencies reflect the visible shortlist. The repeated cases and overlapping 14-day snapshots are correlated. They cannot establish predictive quality or an optimal threshold.

## Suggested bans in Compact Rooms (5C.3)

One worker result feeds the allied preview (up to three), the hover panel and the catalogue (up to ten). These are alternatives for one action. Roles, pick preferences and display capacity do not change the ranking. Use the same effective weights, forced picks and globally unique completions as the projected bar. For each champion sum the following over free slots in the excluded team(s).

- Removed mass is the sum of the compatible pick probabilities p.
- The gain is the sum of p × (current mean − forced mean), divided by one minus the removed mass.

Uniqueness makes the events disjoint. Below 1e−6 remaining mass, re-evaluate the restricted problem with matching and stable moment recovery. A candidate with no legal continuation is skipped. An impossible reference disables suggestions and leaves manual entry available. A symmetric reference has zero global gain.

Rank by the smaller of the enemy-only and global gains, both strictly above 1e−12. Break exact ties by ascending numeric ID. Keep scores at least one quarter of the best eligible raw score. This relative filter and the ten-entry limit only apply in Rooms. The panel and selector show the champion name and Ban score by default. The info button reveals the before and after levels of Draft advantage, the global change, the enemy-only gain and both pre-ban pick probabilities. Round the two levels and the change independently to three decimals. Positive gains rounding to zero display as `< +0.001`.

Open replacements use a separate local projection with the old ban released and excluded from the ranking. The live projection remains intact. Ranked and Tournament use the existing slot and team rules. Clicking an allied suggestion in the header or popover bans it in the next legal slot through the normal versioned Room save. On touch, tap the same champion again to confirm. Browse champions and the ban slots still open the catalogue. A revision or target change remounts the options and clears touch confirmation. Nothing new is persisted or sent to participants.

### December 17 reference checks

- 1259 gives Yunara, Corki, Viktor. Fifth is Xayah with Ban score +0.004 and Draft advantage +0.017 → +0.044 (+0.027).
- 1321 retains Olaf, Cho’Gath and Zeri.
- 425 permits a manual ban of Aphelios, making the enemy ADC pool infeasible. Replacing it restores a valid reference with Ahri as an option. Undo restores the original preview.

These checks use the laboratory snapshot and simulated Rooms. Current suggestions depend on the Room snapshot.

## Suggested swaps (5D)

The worker returns both teams’ swaps with the resting projection. Permuting occupied roles leaves every open-slot marginal unchanged. Count each changed fixed pair once and weight the changes against open slots by those marginals. The panel uses revealed interactions only during an explicit fallback. Pending positions expose no actionable recommendation. See [calculation and coverage](statistics/SUGGESTED_SWAPS.md) and [reference checks](projected-swaps/README.md).

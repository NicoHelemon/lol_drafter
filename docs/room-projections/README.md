# 5B.2 Compact review

[Engine, reference distributions and fit threshold](../ROOM_PROJECTIONS.md)

The captures use a simulated shared Room and the 18 December statistics in a production build. No real accounts or Room writes. The connection indicator reflects the mock backend without a live Realtime channel.

| Viewport | Mixed board and personal pick | Enemy suggestion | Suggested picks |
| --- | --- | --- | --- |
| 1366 × 768 | [Ambessa](pool-1366.webp) | [Graves](tip-1366.webp) | [Hover](legend-1366.webp) |
| 1920 × 1080 | [Ambessa](pool-1920.webp) | [Graves](enemy-1920.webp) | [Keyboard](legend-1920.webp) |
| 390 × 844 | [Ambessa](tip-390.webp) | [Graves](enemy-390.webp) | [Touch](legend-390.webp) |

[Full mobile board](board-390.webp) / [Allied addition](tip-1920.webp) / [Bar at 1366 px](bar-1366.webp) / [Bar on mobile](bar-390.webp)

At 1366 px, allied Top has two pool picks and three suggestions. Read from Camille toward the left. Singed and K’Sante precede Ambessa and Malphite, with Garen last. On mobile, only the two pool picks fit. Their places are protected. The live-data example for Ambessa gives −0.21 revealed and +0.05 estimated for −0.16. The separate synthetic reference tests +0.02 and +0.03 for +0.05.

## Conditional cells compared with a36d83f

All 500 laboratory drafts produced the same team means, individual scores, forced means, probabilities, internal impacts and suggestion lists. Each legal matrix sum divided by nine reproduced the previous score within 1e−8.

Engine time in milliseconds with the 18 December corpus already in memory. Each cell gives the median and interpolated p95 for 40 paired samples after ten warmups, alternating execution order on shared Linux. These figures exclude rendering and network time.

| Scenario | a36d83f | With conditional cells |
| --- | ---: | ---: |
| Empty board | 91.06 / 132.18 | 96.13 / 136.35 |
| Overlapping pools of eight | 8.49 / 14.22 | 9.42 / 13.97 |
| Partial draft | 20.67 / 26.58 | 21.50 / 24.61 |
| Complete draft | 5.83 / 16.93 | 6.37 / 20.65 |

## Original preview timings (2e11801)

See [PR #30](https://github.com/NicoHelemon/lol_drafter/pull/30) for the paired comparison with projected Individual score.

Milliseconds, median / interpolated p95. Headless Chromium on shared Linux, simulated desktop and touch viewports. No actual phone, network latency or remote synchronization measurement. The local backend serves the real compressed artifact (~3.4 MB) and metadata. Routine Room RPCs and shard responses are simulated. No bandwidth or CPU throttling. Results include UI scheduling, the worker and two animation frames after the expected state appears in the DOM.

| Viewport | Open slots | Navigation to projection | Cold edit to projection | Warm edit to projection |
| --- | --- | ---: | ---: | ---: |
| 1366 × 768 | Anonymous | 1333 / 1584 | 714 / 1009 | 238 / 307 |
| 1366 × 768 | Overlapping | 1204 / 1331 | 643 / 771 | 130 / 174 |
| 390 × 844 | Anonymous | 1177 / 1285 | 656 / 746 | 225 / 313 |
| 390 × 844 | Overlapping | 1060 / 1186 | 568 / 654 | 111 / 146 |

Each row starts with zero picks. Overlapping pools give both teams the same eight most played eligible champions in each role. Navigation and cold edits each use ten fresh contexts and empty statistics caches. Cold edits click the first available ally tile while the initial projection is pending. Warm edits alternate a pick and Undo twice in each of ten contexts (40 observations). The first edit benefits from loading already in progress. These small samples are for comparing local scenarios, not service-level guarantees.

## Failure and interaction checks

The bar uses the allied perspective. Graves scores +0.60 for the enemy team and reduces allied advantage by 0.15. Garen scores −0.71 for the enemy team and increases allied advantage by 0.29. Both previews use the collective difference before rounding. Draft advantage before, after and change are rounded independently. The displayed individual contributions always add up to the displayed Individual score. These screenshots predate [projected swaps](../projected-swaps/README.md). The practice board has no production snapshot and illustrates the fallback.

The browser suite uses a small generated artifact and mocked shared Room. Compare two widths with different local preferences, keyboard selection, touch replacement, an exhausted pool and recovery, a response deliberately replayed after a later ban, and missing artifact fallback. Only the shared choices are saved. The board preserves the original direct-pick checks.

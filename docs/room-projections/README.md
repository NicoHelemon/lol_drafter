# 5B.2 Compact review

[Engine, reference distributions and fit threshold](../ROOM_PROJECTIONS.md)

The captures use a simulated shared Room and the 18 December statistics in a production build. No real accounts or Room writes. The connection indicator reflects the mock backend without a live Realtime channel.

- [1366 × 768, bar](bar-1366.webp)
- [1366 × 768, enemy replacement](tip-1366.webp)
- [1920 × 1080, allied addition](tip-1920.webp)
- [390 × 844, full scrolling board](board-390.webp)
- [390 × 844, touch explanation](bar-390.webp)
- [390 × 844, touch inspection of Garen](tip-390.webp)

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

The bar uses the allied perspective. Graves scores +0.60 for the enemy team and reduces allied advantage by 0.15. Garen scores −0.71 for the enemy team and increases allied advantage by 0.29. Both previews use the collective difference before rounding. The two values on a replacement card are independently rounded. Swaps still compare revealed interactions only. The practice board has no production snapshot and illustrates the fallback.

The browser suite uses a small generated artifact and mocked shared Room. Compare two widths with different local preferences, keyboard selection, touch replacement, an exhausted pool and recovery, a response deliberately replayed after a later ban, and missing artifact fallback. Only the shared choices are saved. The board preserves the original direct-pick checks.

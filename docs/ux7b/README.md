# UX-7B — User guide

Review against `3a08ea9` (UX-7A, PR #23). The public entry point is `/guide`. Overview highlights 17 questions across the four existing chapters. The full index has 36 articles. All [35 existing links](../ux7a/README.md#35-articles) remain valid. The added question is **How do I ban a champion in a room?** at `#ban`. The existing `#bans` explains statistical recommendations.

![Overview at 1366 × 768](overview1366.webp)

[1920 × 1080](overview1920.webp) / [1440 × 900](overview1440.webp) / [1280 × 650](overview1280.webp) / [960 × 768](overview960.webp) / [800 × 720](overview800.webp) / [390 × 844, full page](overview390.webp)

| Navigation and actions | Analysis and methods |
|---|---|
| ![Search for ban](results.webp) | ![Exact and simulated outcomes](statistics.webp) |
| ![Two exchanges with consent](moves.webp) | ![Compare a ban](compare.webp) |
| ![Practice after the pick](practice-end.webp) | ![Choosing a lineup](find.webp) |

[Mobile practice](practice-mobile.webp) / [Green arrows](swaps.webp) / [Screenshot import](screenshot.webp) / [Entering bans](ban.webp)

## Editorial review

* **Live draft** — distinguished a pick, a role candidate and a generated suggestion. Split the mode descriptions from ban entry. Explained when the other player must accept and what moves with each role. The five-second requests are separate. A draft reset can be undone. Returning to the lobby clears history. Lobby and live guide links lead to `#room` and `#pick`.
* **Library & profile** — clarified the destination of Save pool, shared editing and linked profile membership. A vacant team slot preserves a human in the lobby. In analysis it leaves an anonymous role. Imports keep their own snapshot after a linked profile is withdrawn.
* **Draft analysis** — distinguished the joint pool population from the enemy distribution conditional on a specific lineup. Sorting does not rerun the search. Covered automatic refresh, reference lifetime, restrictions and conditional appearance rates.
* **Scores & stats** — checked all nine articles against the scoring and analysis modules. The denominators stay at 9 and 5. Synergies are symmetric and matchups change sign. A missing direction contributes zero, so a lone observed direction has half weight. For a single replacement with the rest fixed, the change in advantage on that side is 2/5 of the individual score change, before rounding.
* **Interpretation** — ties remain in the denominator of Favorable drafts. Discrete outcomes at a tail boundary contribute only the required probability mass. Mirroring preserves the independent sample count. Ban score takes the smaller gain. After ban estimates the new global mean. Compare uses unrounded values, which explains +0.043 even though the displayed means are −0.049 and −0.005. No unresolved discrepancy requiring an engine change was found. None of these metrics estimates match win probability.

## Local search

The index removes common function words, normalizes selected plurals and punctuation, then considers exact fields, phrases and term matches. Every meaningful term must match. Video instructions are searchable. First results are covered by [executable assertions](../../tests/guide.test.ts).

| Query | First article |
|---|---|
| how do I ban a champion / how to ban | `#ban` |
| add a champion | `#pool` |
| change my pick / remove a champion | `#undo` |
| swap players / swap champions | `#moves` |
| import screenshot | `#screenshot` |
| save my pool | `#profile` |
| invite friends | `#room` |
| share a team | `#shared` |
| reset a draft | `#reset` |
| compare a ban | `#compare` |
| find the best team | `#find` |
| win rate | `#data` |
| draft score | `#scores` |
| missing data | `#missing` |
| monte carlo | `#simulation` |
| worst 10% | `#worst` |

The generic add query targets candidates. Removal prioritizes correcting a pick, with candidate editing also available. Explicit terms such as “suggested bans” and “draft modes” retain their own articles.

## Media

Sizes in decimal MB. Every clip is silent at 1280 × 720 and 24 fps. Links open the corresponding source files. The two encodings are alternatives.

| Clip | Seconds | WebM | MP4 | WebP | Total |
|---|---:|---:|---:|---:|---:|
| portrait | 12 | [2.266](../../public/guide/portrait.webm) | [1.940](../../public/guide/portrait.mp4) | [0.124](../../public/guide/portrait.webp) | 4.330 |
| moves | 18 | [1.450](../../public/guide/moves.webm) | [1.653](../../public/guide/moves.mp4) | [0.066](../../public/guide/moves.webp) | 3.169 |
| swaps | 13 | [2.614](../../public/guide/swaps.webm) | [2.282](../../public/guide/swaps.mp4) | [0.047](../../public/guide/swaps.webp) | 4.942 |
| screenshot | 14 | [3.232](../../public/guide/screenshot.webm) | [2.900](../../public/guide/screenshot.mp4) | [0.058](../../public/guide/screenshot.webp) | 6.190 |
| compare | 21 | [3.629](../../public/guide/compare.webm) | [2.880](../../public/guide/compare.mp4) | [0.042](../../public/guide/compare.webp) | 6.551 |
| find | 19 | [5.037](../../public/guide/find.webm) | [3.978](../../public/guide/find.mp4) | [0.095](../../public/guide/find.webp) | 9.110 |
| **Five new clips** | **85** | 15.963 | 13.692 | 0.308 | 29.963 |

New files total 29,963,078 bytes. No video or cover is needed on Overview. Only the poster loads on article entry. Video playback starts on request.

## Regeneration

See [the PR 27 shot list](../compact-advantage/README.md#guide-et-séquences-à-réenregistrer) for the five clips that still show earlier labels. Capture **Draft advantage** from the allied perspective in Rooms and **Expected advantage** for the distribution mean. The updated posters and step descriptions are separate from the original video encodings.

Capture one lesson at a time in Chromium with Playwright at 1366 × 768 CSS pixels, device scale 2, defaults for zoom and language. Work locally with the fictional setups below. Wait for fonts, portraits and calculations, then save viewport screenshots in a scratch `frames/` folder. The [shot list](../../scripts/render-guide.cjs) gives each PNG stem, crop, pointer coordinates, captions and times. Recapture changed UI and adjust coordinates as needed. The renderer composes captured states and pointer motion. It is not a real-time recording of network or OCR latency.

* **moves** — Open draft, Milo Top with Renekton, Lynx Jungle with Lee Sin. Use two participant contexts as in the [shared room tests](../../tests/browser/shared.spec.ts). Capture the portrait drag, Lynx’s Accept dialog and the new board. Repeat using Milo’s central role handle. Both approvals are needed. The clip uses two local sessions.
* **swaps** — host observing, imported records on both sides. In role order, Jayce, Lee Sin, Akali, Jhin, Senna face Malphite, Sylas, Lissandra, Corki, Leona. Wait for complete pair data, hover on Jayce’s green arrows, then click. Verify the actual result before captioning. The December 18 snapshot gave +0.27966, displayed as **Change in draft advantage +0.280**.
* **screenshot** — use the canvas fixture in [screenshot-import.spec.ts](../../tests/browser/screenshot-import.spec.ts) with the actual recognition worker. Capture the empty Open board, file picker panel, progress, notice and board after Escape. This synthetic fixture yielded five picks and ten bans. An actual client screenshot can give partial results.
* **compare / find** — use the following disjoint pools with no bans or selections. Capture the initial board, Analyze, Set as reference, Suggested bans, Ban on Yunara and Compare. Start again on the original board for Find best compositions, View details and Select composition. The clips use the product engines with locally supplied December 18 pair data and simulated library responses. A later dataset can change the ranking or recommended ban. Check labels and results before reusing captions.

| Role | Northstar | Ember Five |
|---|---|---|
| Top | Garen, Darius, Malphite | Yone, Aatrox, Jax |
| Jungle | Lee Sin, Viego, Jarvan IV | Graves, Kayn, Sylas |
| Mid | Ahri, Yasuo, Zed | Viktor, Akali, Syndra |
| Bottom | Jhin, Kai’Sa, Ezreal | Caitlyn, Yunara, Jinx |
| Support | Thresh, Lulu, Nami | Nautilus, Blitzcrank, Karma |

Copy `scripts/render-guide.cjs` into the scratch directory. Use Node, DejaVu Sans, FFmpeg with libvpx and x264, and `npm install --no-save @napi-rs/canvas` there. No runtime dependency or source frames are shipped. For example, run

```sh
id=moves
node render-guide.cjs "$id" | ffmpeg -f rawvideo -pix_fmt rgba -s 1280x720 -framerate 24 -i - \
  -an -c:v libvpx-vp9 -threads 4 -row-mt 1 -speed 4 -crf 32 -b:v 0 -g 48 -pix_fmt yuv420p "$id.webm" \
  -an -c:v libx264 -threads 3 -preset fast -crf 23 -g 48 -pix_fmt yuv420p -movflags faststart "$id.mp4"
```

Use CRF 27 and 20 respectively for moves and screenshot to match the original encode. Review the WebP cover, both videos and step offsets before copying into `public/guide`. Update [videos.ts](../../src/guide/videos.ts) and run the [guide checks](../ui/VISUAL_USER_GUIDE.md). The original K’Sante files remain unchanged.

## Validation

See [guide browser tests](../../tests/browser/user-guide.spec.ts) and [practice isolation tests](../../tests/browser/accounts-auth.spec.ts). The guide uses no backend data. Practice computes feedback from the actual enemy Support pick and initial candidate membership on every render. Undo, Redo, removing a pick and Reset use the existing local board state. Desktop and touch checks use Chromium emulation. Hardware mobile browsers and other playback engines remain unverified.

The local production build passed alongside 379 Vitest tests, 86 statistics tests and nine targeted Playwright tests. The latter cover all 36 articles, 25 chapter links across the six videos, the seven review viewports, keyboard and touch navigation, image enlargement and the isolated practice board. FFprobe confirmed the expected durations and single video stream in all twelve files.

# UX-7A | User guide review

This preview starts from `fa29a8e` after UX-6C. Open **User guide** and try searching with `/`, jumping to the third step of the video and picking K’Sante in practice. The default article remains “How do I pick a champion outside the pool?” for comparison. No database change, production deployment or new dependency is required for review.

## Visual comparison

[![Documentation A on the left and UX-7A on the right, both at 1366 × 768](comparison.webp)](comparison.webp)

The left capture hides the prototype selector so the two product headers share an origin. In Chromium at 1366 × 768, both sidebars start at x 41 and span 266 px. Both titles begin at (348, 141), video frames at (348, 235) with a width of 622 px, and step columns at (998, 235). The implementation uses the same Inter weights, muted separators, gold navigation state, SVG outlines and dark surfaces.

The live section has twelve entries instead of eight. Shorter desktop windows use 46 px category rows and 34 px minimum article rows. Contents collapses below 996 px. At 750 px and below the example follows the media. The logo links back to Draftroom. Native video controls appear on demand. The example heading follows the product’s punctuation convention.

| Initial article | |
| --- | --- |
| [1920 × 1080](guide1920.webp) | [1440 × 900](guide1440.webp) |
| [1366 × 768](guide1366.webp) | [1280 × 650](guide1280.webp) |
| [960 × 768](guide960.webp) | [800 × 720](guide800.webp) |
| [390 × 844](guide390.webp) | [Mobile contents](drawer.webp) |

| [Collapsed categories](collapsed.webp) | [Local search](results.webp) |
| --- | --- |
| ![Collapsed chapters](collapsed.webp) | ![Results for ban](results.webp) |
| [Short answer](simple.webp) | [Illustrated answer](illustrated.webp) |
| ![Account question](simple.webp) | ![Draft analysis example](illustrated.webp) |
| [Statistical detail](statistics.webp) | [Video controls](playing.webp) |
| ![Expanded symmetry explanation](statistics.webp) | ![Search in the video](playing.webp) |
| [Practice](practice.webp) | [Search outside the role](practice-search.webp) |
| ![Open draft exercise](practice.webp) | ![Finding K’Sante](practice-search.webp) |
| [Completed exercise](practice-end.webp) | [Mobile exercise](practice-mobile.webp) |
| [Mobile illustrated article](illustrated-mobile.webp) | [Video file](../../public/guide/portrait.mp4) |

## 35 articles

The entries below use the exact navigation labels. Each leads to a question with a short answer. Longer explanations and equations open on demand.

### Live draft

- **Picks outside your pool** — How do I pick a champion outside the pool? (`/guide#pick`)
- **Create or join a room** — Can I run a draft for five players on my own? (`/guide#room`)
- **Candidate pools** — How do I add candidates without picking them? (`/guide#pool`)
- **Replace or undo a pick** — How do I correct a pick? (`/guide#undo`)
- **Roles and swaps** — How do I move a champion without moving the player? (`/guide#moves`)
- **Draft modes and bans** — Which draft mode should I use? (`/guide#modes`)
- **Start another game** — What stays when I reset a draft? (`/guide#reset`)
- **Screenshot import** — Can I paste a screenshot of champion select? (`/guide#screenshot`)
- **Participants and roles** — Who can enter picks and change roles? (`/guide#roles`)
- **Catalogue and filters** — Why is a champion missing from the list? (`/guide#catalogue`)
- **Best fits and fallbacks** — Why do I see champions I never added? (`/guide#fits`)
- **Suggested swaps** — What do the green arrows do? (`/guide#swaps`)

### Draft analysis

- **Picks and possibilities** — How do I test a draft with unknown picks? (`/guide#analysis`)
- **Best compositions** — When should I use Find best compositions? (`/guide#find`)
- **Compare a ban** — How can I check whether a ban helps? (`/guide#compare`)
- **Picks and threats** — Which picks help us or make our drafts harder? (`/guide#insights`)
- **Suggested bans** — Why is a dangerous enemy missing from Suggested bans? (`/guide#bans`)
- **Updating results** — When do results update? (`/guide#refresh`)

### Library & profile

- **Saved players** — How do I save a player for later drafts? (`/guide#players`)
- **Incomplete teams** — Can I save a team before I know all five players? (`/guide#teams`)
- **Teams and imports** — What does importing a team replace? (`/guide#imports`)
- **Personal champion pools** — Will editing a pool in a room change my profile? (`/guide#profile`)
- **Account settings** — Where do I change my password? (`/guide#account`)
- **Shared libraries** — How can we scout the same opponents together? (`/guide#shared`)
- **Editing together** — Why can I open a shared player but not edit it? (`/guide#editing`)
- **Linked profiles** — Who can see my personal pools? (`/guide#sharing`)

### Scores & stats

- **Draft advantage** — What does the number between the teams mean? (`/guide#scores`)
- **Champion scores** — Why does a champion rank higher than another? (`/guide#individual`)
- **Data and win rates** — Can I read the Draft index as a win rate? (`/guide#data`)
- **Missing interactions** — What does Provisional mean? (`/guide#missing`)
- **Unknown roles and weights** — How are unknown champions chosen? (`/guide#population`)
- **Exact or Monte Carlo** — How many drafts does Analyze evaluate? (`/guide#simulation`)
- **Reading the distribution** — How often do the allies have an advantage? (`/guide#distribution`)
- **Worst 10% average** — How should I read Worst 10% average? (`/guide#worst`)
- **Ranking and diversity** — How are the best compositions ranked? (`/guide#ranking`)

## Product checks and clarifications

- The large portrait selects or replaces a pick. A small available option picks immediately. The outer + edits candidates. Removing a candidate preserves the pick. A selected champion can appear on the board without joining the saved pool. See [RoomCatalogue](../../src/components/RoomCatalogue.tsx) and [role pools](../../src/domain/rolePools.ts).
- Role filters use the share of that champion’s games in a role. Popularity describes frequency in the selected context. Searching can surface off-role champions. [Best fits](../../src/domain/bestFits.ts) require extra volume, coverage and distinct scores. Fallbacks can remain when best fits are disabled.
- The prototype’s reset explanation needed a distinction between a new game and a new lobby. Ranked enemy edits survive Reset draft and undo within a run. They are discarded for the next start. The saved enemy preparation returns in Open and Tournament. Undo restores the [draft position](../../src/domain/draftHistory.ts), not candidate edits.
- [Swaps](../statistics/SUGGESTED_SWAPS.md) respect seat ownership, consent and pending requests. Complex cycles stay advisory. [Partial imports](../partial-teams/README.md) preserve seated humans opposite vacancies. [Linked profiles](../linked-profiles/README.md) stay synchronized inside a library. Independent imports survive revocation. Copy to library applies to scouting records.
- The prototype’s +0.50 to +0.20 example holds for the change in advantage under a same-role replacement with other picks unchanged. The individual and team divisors remain 9 and 5. The [two directions](../../src/domain/interactions.ts) use a fixed divisor of two even when one is missing. Index values and favorable shares have no calibrated conversion to win rate.
- [Pool analysis](../analysis/pool-analysis.md) conditions weights on ten distinct picks. A combined distribution and a [search for the best allied lineup](../analysis/find-best-compositions.md) can weight allied configurations differently. Exact limits are 50,000 enemy combinations for one fixed lineup and 100,000 joint combinations for pool analysis. Symmetric simulations split one unit between each draw and its mirror. Ranking requires 200 appearances per champion and role in simulation. [Ban diagnostics](../analysis/suggested-bans.md) have separate requirements. The worst tenth uses fractional boundary mass, unlike a percentile threshold. No estimator, eligibility rule or permission was changed.

## Media and practice

The reference movie supplied pacing. Playwright captured the real Open draft and catalogue at 1366 × 768 with 2× pixel density, fictional players, intercepted room responses and the December 18 statistics fixture. The recording uses actual interface states at hover, opening, each typed letter, selection and return. The resulting enemy pick was ID 897 in Support. Its explicit pool stayed Thresh, Leona, Lulu, Janna and Braum.

A separate render pass composed the captured states with camera crops, eased cursor motion, two brief click rings and four short captions. FFmpeg encoded one silent 12-second, 1280 × 720 lesson at 24 fps in VP9 WebM and H.264 MP4 for browser compatibility. Only the poster loads initially. Steps seek to 1, 3 and 6 seconds. Browser controls provide pause, seeking and full screen where supported. All instructions are also readable without video.

Twelve WebP illustrations use current application captures, including reviewed UX-6 fixtures and a crop of the profile sharing confirmation. The [capture script](../../scripts/capture-guide.mjs) automates review screens without modifying the published assets. A future video pipeline could reuse the same Playwright actions, derive camera targets from element bounds, assert the before/after state and render approved captions. Human review is still needed for timing and legibility.

**Try on the board** lazy-loads the same DraftPage and RoomCatalogue. A single fictional host can experiment with picks, bans, candidates, moves and undo. Reset reconstructs the fixture. Exit or Escape returns to the guide. The example uses the existing synthetic provider, so scores and suggestions differ from the recorded snapshot. Room writes are injected by the caller. Practice keeps them in memory and disables persistence of draft settings. Snapshot fragments load only for a real snapshot. The exercise has no backend client, account access, profile saving, library access or multiplayer consent simulation.

## Validation and UX-7B

The [test inventory](../../tests/guide.test.ts) checks fragments, related links, assets and query relevance. [Browser coverage](../../tests/browser/user-guide.spec.ts) includes entry points, deep links, history, image enlargement, keyboard controls, video seeks, all articles at mobile width and the seven review sizes. The [account test](../../tests/browser/accounts-auth.spec.ts) seeds session and room markers, checks picks and history, and verifies storage and backend isolation. See [maintenance instructions](../ui/VISUAL_USER_GUIDE.md).

Review the default article, wording, placement of practice and usefulness of the first clip before recording more. The gallery covers Chromium. Physical phones, Safari controls and screen reader behavior still merit hands-on review. The guide has no progress tracking or automatic prompts.

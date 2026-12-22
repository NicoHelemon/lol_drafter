import type { Article } from './model';
export const analysis: Article[] = [
  {
    id: 'analysis',
    name: 'Picks and possibilities',
    title: 'How do I test a draft with unknown picks?',
    answer:
      'Leave unknown roles empty. Add candidates for players you know and select any champions already decided. **Analyze** evaluates the legal outcomes, even with ten unknown roles.',
    image: 'analysis',
    steps: [
      'Use **+** and **Apply**, or choose **Import player** or **Import team**. Add bans to exclude champions on both sides.',
      'Click a portrait to fix that champion in gold. Click again to release it. A single available candidate is effectively fixed.',
      'Run **Analyze**. For example, leave enemy Jungle open to test your bottom lane against a range of junglers.',
    ],
    note: 'A player with an empty pool needs candidates. A pool exhausted by bans or other picks cannot silently become an unknown role.',
    keywords:
      'draft analysis analyze configuration empty unknown roles anonymous picks fixed forced candidates champion pool ban exclusions',
    related: ['refresh', 'find', 'population', 'imports'],
  },
  {
    id: 'find',
    name: 'Best compositions',
    title: 'When should I use Find best compositions?',
    answer:
      'Use it to rank allied lineups by expected advantage. Give all five allied roles explicit options and leave more than one legal lineup. Unknown enemies are allowed.',
    image: 'ranking',
    steps: [
      'Fix any picks you need to keep. Run **Find best compositions**.',
      'Use **View details** to inspect a lineup without changing your board. Compare its worst outcomes with the leader’s.',
      'Choose **Select composition** to fix the five allied picks while keeping your pools.',
    ],
    note: 'Sorting a column reorders the returned recommendations. To search a new configuration, run the search again.',
    keywords:
      'find best compositions rank ranking optimization optimise optimize lineup shortlist recommendations team',
    related: ['ranking', 'analysis', 'worst'],
  },
  {
    id: 'compare',
    name: 'Compare a ban',
    title: 'How can I check whether a ban helps?',
    answer: 'Run **Analyze** and choose **Set as reference** before changing the bans.',
    steps: [
      'Check **Enemy threats** and **Suggested bans** for a champion to test.',
      'Add one ban. Wait for the updated results and open **Compare**.',
      'Compare **Expected advantage** and **Worst 10% average**. Use **Restore reference** to try a different ban from the same starting point.',
    ],
    note: 'A ban can cost your team a valuable pick. The temporary reference keeps the setup, seed and results. Reloading the data clears it.',
    keywords: 'compare ban difference reference restore comparison before after baseline',
    related: ['bans', 'insights', 'worst'],
  },
  {
    id: 'insights',
    name: 'Picks and threats',
    title: 'Which picks help us or make our drafts harder?',
    answer:
      'In a pool analysis, **Allied picks** ranks the highest impacts first. **Enemy threats** puts the most negative shifts first. Both measure advantage for allies.',
    sections: [
      [
        'Read the columns',
        '**Impact** is the mean index with this champion in this role minus the overall mean. **Appearance** is the share of legal scenarios containing that pick. An impact can reflect other picks that tend to appear alongside it.',
      ],
      [
        'Find recurring problems',
        'Compare an enemy’s **Worst 10%** presence with its overall appearance. For example, 30% in the worst outcomes against 10% overall means it appears three times as often there. **Best 10%** does the same for strong allied outcomes.',
      ],
      [
        'Inspect a specific lineup',
        'Filter by role or switch to **All roles**. Use **Select** to fix a pick. With five fixed allies, check **Enemy threats** and **Worst enemy compositions**. With variable allies, **Worst matchups** shows both sides.',
      ],
    ],
    details: [
      [
        'Which picks qualify?',
        'Guaranteed and impossible picks cannot be ranked. Monte Carlo rankings require 200 appearances per champion and role, using weighted counts for mirrored draws. Ties at a tail boundary share the remaining probability proportionally.',
      ],
    ],
    keywords: 'allied picks impact enemy threats appearance presence lift worst matchups best 10% rank',
    related: ['bans', 'distribution', 'population'],
  },
  {
    id: 'bans',
    name: 'Suggested bans',
    title: 'Why is a dangerous enemy missing from Suggested bans?',
    answer:
      'The ban must help after removing that champion from both teams and also help when only enemy appearances are removed. A strong allied option can cancel the benefit.',
    sections: [
      [
        'Compare the estimates',
        'The **Ban score** uses the smaller gain. **After ban** uses the gain from removing the champion globally. All roles count together.',
      ],
      [
        'Try the change',
        '**Ban** adds the exclusion to both sides and updates the active analysis. A previous composition ranking needs a new search. A fresh sample can differ from the estimate.',
      ],
    ],
    details: [
      [
        'Evidence required',
        'At least one legal outcome must remain and both gains must be positive. In simulation, at least 100 enemy appearances and 100 remaining scenarios are required. Each gain must exceed 2.5 times its paired standard error. Structurally symmetric pools produce no suggested bans.',
      ],
    ],
    keywords: 'suggested bans ban score global gain after ban enemy presence recommendation',
    related: ['compare', 'insights', 'simulation'],
  },
  {
    id: 'refresh',
    name: 'Updating results',
    title: 'When do results update?',
    answer:
      'After the first **Analyze**, valid board edits trigger a new analysis. Importing a team, resetting everything or reloading the data ends automatic updates. Run **Analyze** again.',
    sections: [
      [
        'Keep the pools',
        'Use **Unselect all** to release fixed picks while retaining players, candidates and bans. **Undo** and **Redo** step through local configurations.',
      ],
      [
        'Clear the setup',
        '**Reset team** removes that side’s imported players and pools. **Reset all** also clears the other side, bans and results. The simulation seed stays available in **Simulation settings**.',
      ],
    ],
    note: 'Analysis edits stay on this board. They do not update a live room or a saved player.',
    keywords:
      'refresh reload data recalculation automatic undo redo unselect all reset team seed simulation settings',
    related: ['analysis', 'find', 'compare'],
  },
];

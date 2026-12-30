import type { Article } from './model';
export const stats: Article[] = [
  {
    id: 'scores',
    name: 'Draft advantage',
    title: 'What does the number between the teams mean?',
    answer:
      '**Draft advantage** estimates the final allied lead across legal drafts. Inspect the bar to see known interactions and the expected remainder. Positive values favor allies on the left. Negative values favor enemies on the right, even when allies play red side.',
    image: 'index',
    sections: [
      [
        'Reading the bar',
        'At ten picks, with an allied score of **+0.04** and an enemy score of **+0.24**, the bar reads **Draft advantage −0.20**. The marker stays white on either side. A small lead can round to **0.00**.',
      ],
    ],
    note: 'A lead of 0.20 describes champion interactions. It cannot tell you how likely you are to win.',
    details: [
      [
        'What fills the open roles',
        'Picks are fixed. A pool starts with equal weights. Otherwise the model uses Solo Queue game counts from 5,000 games in the role. Bans and unique picks can change the odds. If no legal draft remains, the bar uses revealed picks only.',
      ],
      [
        'How the final team score works',
        'Average the five individual scores for each team. For open roles, weight each possible champion by their probability in legal drafts. Each synergy counts for both teammates and each matchup affects the two teams in opposite directions. The bar stops at one point on either side, but the number can go further.',
      ],
    ],
    keywords:
      'draft score draft advantage team score advantage bar middle difference lead win rate probability chance',
    related: ['individual', 'data', 'distribution'],
  },
  {
    id: 'individual',
    name: 'Champion scores',
    title: 'Why does a champion rank higher than another?',
    answer:
      '**Individual score** averages a champion’s interactions with the other nine picks. **Revealed** sums interactions with known picks and **Estimated** sums expected interactions with open roles, each divided by nine. The matrix shows each interaction before division. These scores describe statistical compatibility, not win chances or a tier list. In **Revealed picks only** mode, the score uses those known interactions divided by nine. A positive score for an enemy champion favors the enemy. A strong lane matchup can be outweighed by weak interactions elsewhere.',
    image: 'grid',
    steps: [
      'Hover or focus a candidate. Allies stay on the left and enemies on the right. **With** and **Against** follow the champion’s team. Only documented pairs count toward coverage. Estimated cells turn into portraits as picks are revealed.',
      'For an available candidate, compare **Draft advantage** before and after the pick. The change in parentheses is mint when it favors allies and red when it favors enemies. Previewing a pick leaves the bar unchanged.',
    ],
    details: [
      [
        'Inspect a fixed matchup in Draft analysis',
        'Under **Individual scores**, select a portrait to see its interactions. Hover, focus or tap a pair to see who benefits and how much it contributes to allied **Draft advantage**. A positive interaction for an enemy can reduce allied advantage. Press Escape to clear the detail.',
      ],
      [
        'Individual score and advantage',
        'The score assumes this champion takes the role, even if they are outside your pool. Their own pool does not change their score. Picking them can change the options for other roles, so the preview compares both drafts directly. With the other nine picks fixed, a same-role replacement worth 0.50 more in Individual score changes Draft advantage by 2/5 × 0.50 before rounding. That means +0.20 for an allied replacement or −0.20 for an enemy replacement.',
      ],
      [
        'Excellent fit and Poor fit',
        'With projections, at least 20 eligible champions must have a score for the role. Each counts once, including an eligible current pick. Excellent fit requires a score at or above the 95th percentile, at least 0.50 above the median and positive after rounding. Poor fit requires a score at or below the 5th percentile, at least 0.50 below the median and negative after rounding.',
      ],
      [
        'Counting a complete draft',
        'There are 10 pairs of allies, 25 opposing pairs and 10 pairs of enemies. Add allied synergies and allied matchup values, subtract enemy synergies and multiply by 2/45 to get Draft advantage.',
      ],
    ],
    keywords:
      'individual champion score synergy synergies interaction matchup fit formula contribution team score',
    related: ['scores', 'missing', 'data'],
  },
  {
    id: 'data',
    name: 'Data and win rates',
    title: 'Is Draft advantage a win rate?',
    answer:
      'No. Draftroom measures how the selected champions have interacted in recorded games. It does not model your team’s skill, champion mastery or execution.',
    sections: [
      [
        'Where the numbers come from',
        'Draftroom uses Lolalytics Delta 2 values and game counts by champion and role. The data covers global Emerald+ Solo/Duo over a 14-day window. A snapshot contains observations from many matches, including games shared by multiple pairs.',
      ],
      [
        'Which snapshot is active?',
        'Check the data date in the header. A live draft keeps its snapshot until the host uses **Update data**. Refreshing the scores keeps picks, bans and candidates.',
      ],
    ],
    details: [
      [
        'How small samples are handled',
        'For a direction observed over n games, the adjusted value is Delta 2 × n / (n + k). The calibration estimates k from the dataset. A larger k pulls the same observation closer to zero. If no stable variation is estimated, valid observations shrink to zero.',
      ],
      [
        'Combining directions',
        'For allies, average both adjusted values. Each teammate gets the same synergy. Against opponents, subtract the reverse value from the forward value and divide by two. Reversing the matchup reverses the sign. Draft advantage has no calibrated conversion into a match win probability.',
      ],
    ],
    keywords:
      'data statistics win rate winrate probability chance odds source lolalytics dataset update delta 2 shrinkage calibration sample',
    related: ['missing', 'individual', 'distribution'],
  },
  {
    id: 'missing',
    name: 'Missing interactions',
    title: 'Why is the score provisional?',
    image: 'coverage',
    answer:
      'Some picks or interaction directions are missing. Select the pick counter under either team name, such as **4/5 picks**, to see how many picks, pairs and directions are covered.',
    sections: [
      [
        'One direction available',
        'A dot marks a partially covered pair. A missing direction contributes zero. The pair is still divided by two, so the single estimate contributes half its adjusted value.',
      ],
      [
        'Neither direction available',
        'Open slots show **Estimated** when a projection is available and a dash otherwise. **N/A** marks missing data for a revealed pair. A measured zero counts as known. Missing calibration makes adjusted scores unavailable.',
      ],
    ],
    note: 'An off-role pick can have less evidence behind it. Check coverage even when all ten champions are selected.',
    keywords: 'missing data coverage provisional pairs directions unknown zero incomplete confidence warning',
    related: ['data', 'scores'],
  },
  {
    id: 'population',
    name: 'Unknown roles and weights',
    title: 'How are unknown champions chosen?',
    answer:
      'In Draft analysis, an anonymous role with no candidates uses champions with at least 5,000 games in that role. Champions with more games there receive more weight. Candidates you add yourself start with equal weights and no popularity cutoff.',
    sections: [
      [
        'Remove impossible choices',
        'Bans and fixed picks restrict the available champions. A legal draft needs ten distinct champions. A champion shared by two pools can appear only once.',
      ],
      [
        'Why the percentages change',
        'If Top has A or B and Jungle has B or C, the three legal pairs are A/B, A/C and B/C. With equal starting weights and no other conflicts, Top gets A two thirds of the time.',
      ],
    ],
    details: [
      [
        'Joint weighting',
        'Multiply the role weights across both teams and normalize over legal matchups. Simulation rejects an entire conflicting draw. Removing duplicates one role at a time would change the distribution. A global pool analysis can give more weight to allied lineups that leave more enemy options open.',
      ],
    ],
    keywords:
      'population anonymous unknown general default weights uniform pool frequency duplicates legal champion role 5000',
    related: ['simulation', 'analysis', 'ranking'],
  },
  {
    id: 'simulation',
    name: 'Exact or Monte Carlo',
    title: 'How many drafts does Analyze evaluate?',
    answer:
      'For small configurations, **Analyze** evaluates every legal outcome with its weight. For larger ones, the mean, pick probabilities, impacts and ban gains are calculated exactly. The distribution, coverage and tail statistics use **100,000** accepted Monte Carlo draws. If exact means are unavailable, the analysis labels its estimates. Check **Calculation details** for the method and sample size.',
    sections: [
      [
        'Repeat a simulation',
        'Keep the dataset, pools, selections and seed unchanged. Change the seed in **Simulation settings** to check how sensitive a small difference is to sampling. Repeated matchups count each time.',
      ],
      [
        'What exact means',
        'Exact results remove sampling noise for the specified pools. The champion data and assumptions about who could pick what still limit the conclusions.',
      ],
    ],
    details: [
      [
        'When the method changes',
        'For a single fixed allied lineup, exact evaluation covers up to 50,000 enemy combinations. A joint pool analysis uses a limit of 100,000 combinations across both teams. These limits use the product of option counts before rejecting duplicate champions. Composition search ranks by exact mean and evaluates the distribution separately. With the same inputs, exact means agree in View details. Simulated distribution statistics can vary.',
      ],
      [
        'Why identical teams balance exactly',
        'When both sides have identical role options with proportional weights, swapping teams reverses the sign of Draft advantage. In simulation each draw and its mirror split one weight. This gives a zero mean, equal favorable and unfavorable shares, opposite pick impacts and no suggested bans. The independent draw count stays at 100,000.',
      ],
    ],
    keywords:
      'monte carlo montecarlo exact simulation draws sample seed random symmetry mirror method calculation details',
    related: ['population', 'distribution', 'bans'],
  },
  {
    id: 'distribution',
    name: 'Reading the distribution',
    title: 'How often do the allies have an advantage?',
    answer:
      '**Favorable drafts** is the share of modeled drafts where **Draft advantage** is strictly positive. Ties count in the total and contribute nothing to the favorable share. A value of 60% means allies lead in 60% of modeled drafts.',
    image: 'distribution',
    sections: [
      [
        'Center and spread',
        '**Expected advantage** is the weighted mean of **Draft advantage** across scenarios. A few large gains can raise it even if most drafts are unfavorable. **Standard deviation** measures the spread around the mean.',
      ],
      [
        'Reading the bars',
        'Each bar covers a range of Draft advantage. Its height shows the probability of that range. Green favors allies, red favors enemies and gray marks exact ties. **Middle 80%** runs from the 10th to the 90th percentile.',
      ],
    ],
    details: [
      [
        'Precision and ties',
        'The engine uses unrounded scores for the mean, population standard deviation and tail statistics. Histogram bins are 0.025 points wide. Quantiles are score thresholds. Ties can place more than 80% of the weight between the two displayed bounds.',
      ],
    ],
    note: 'A favorable draft is a positive model score. It does not guarantee a win.',
    keywords:
      'distribution expected advantage expectation histogram mean favorable drafts win rate quantile standard deviation spread variance',
    related: ['worst', 'simulation', 'data'],
  },
  {
    id: 'worst',
    name: 'Worst 10% average',
    title: 'How should I read Worst 10% average?',
    answer:
      'It is the mean Draft advantage across the least favorable 10% of modeled outcomes, weighted by their probability. For lineups with similar expected advantage, a higher value suggests a less severe downside.',
    sections: [
      [
        'Compare two lineups',
        'Suppose both average +0.10. One averages −0.35 in its worst tenth and the other −0.15. The second holds up better in that part of the distribution.',
      ],
      [
        'Look for the cause',
        'Inspect **Worst matchups** or **Worst enemy compositions**. Compare recurring enemy picks with their usual appearance rates.',
      ],
    ],
    details: [
      [
        'Averages and thresholds',
        'Start at the lowest Draft advantage and accumulate exactly 10% of probability. If 6% scores −0.50 and the next 8% scores −0.20, take only 4% from that second group. The tail mean is −0.38. The 10th percentile is −0.20.',
      ],
    ],
    keywords: 'worst 10% average worst ten percent downside risk robustness tail quantile percentile',
    related: ['distribution', 'insights', 'find'],
  },
  {
    id: 'ranking',
    name: 'Ranking and diversity',
    title: 'How are the best compositions ranked?',
    answer:
      '**Find best compositions** ranks lineups by mean allied advantage against compatible enemy drafts. An exact ranking checks every legal allied lineup. If numerical checks fail and the search uses a shortlist, a warning explains that it may miss a better lineup.',
    sections: [
      [
        'Diversity',
        '**Best overall** opens by default. All modes start with the same best lineup and scan the full ranking before limiting the list to 50. **Balanced** requires at least two different champions from each lineup already kept. **High** requires three. Moving the same five champions to different roles adds no diversity.',
      ],
      [
        'Check the finalists',
        'Inspect the weakest outcomes before selecting a lineup. The highest mean can come with a larger downside. Changing the seed can affect simulated distributions. Exact means and their ranks stay the same. Sorting only reorders the 5, 25 or 50 displayed results. Rank always follows the mean within the selected mode.',
      ],
    ],
    details: [
      [
        'How search differs from Analyze',
        'Search evaluates a fixed allied lineup against the enemy distribution conditioned on that lineup. Each distinct finalist is evaluated once. Calculation details shows the distribution method and compatible scenario count for each lineup. With a shared sample of 100,000 drafts, these counts can differ. Rare matchups may be evaluated separately. Global analysis instead weights the legal matchups jointly.',
      ],
      [
        'Search limits',
        'Search allows up to two million allied combinations before duplicate checks and one million legal allied lineups, subject to a memory budget. Reduce the largest pools or fix a pick if the search is too large.',
      ],
    ],
    keywords:
      'ranking algorithm diversity balanced high best overall shortlist expected advantage optimize search budget',
    related: ['find', 'population', 'worst'],
  },
];

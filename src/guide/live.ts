import type { Article } from './model';
export const live: Article[] = [
  {
    id: 'pick',
    name: 'Picks outside your pool',
    title: 'How do I pick a champion outside the pool?',
    answer: 'Click the **large portrait** beside the role and select a champion. The pool stays unchanged.',
    video: 'portrait',
    note: 'Click any available small portrait to pick a visible candidate or suggestion directly.',
    keywords: 'pick direct outside champion pool lock in choose off role flex ksante',
    related: ['pool', 'undo', 'modes'],
  },
  {
    id: 'room',
    name: 'Create or join a room',
    title: 'How do I create or join a room?',
    answer:
      'Open an invitation link to join as a guest, or create a room to host a draft. You can run both teams yourself from Observers.',
    image: 'lobby',
    steps: [
      'Select **Create room** and enter a display name if prompted.',
      'Use **Copy invitation** to share the link. Guests can take an allied role with **Join**.',
      'Choose the mode and your side on the map. Select **Start draft** when ready.',
    ],
    sections: [
      [
        'Return to a room',
        'Select the Draftroom logo to go home and keep your seat. Use **Return to room** from Home, Library or Draft analysis in the same browser. If the draft has started, you go straight to the board.',
      ],
    ],
    note: 'Allies stay on the left even on Red Side. Blue Side picks first in Ranked and Tournament.',
    keywords: 'invite invitation link friends guest login solo start create room return resume reopen home red blue map side',
    related: ['roles', 'modes', 'reset'],
  },
  {
    id: 'pool',
    name: 'Candidate pools',
    title: 'How do I add a champion to a pool?',
    answer:
      'Use **+** at the outer edge of the row. A check marks each candidate in the pool. The large portrait shows the pick.',
    image: 'catalogue',
    steps: [
      'Select champions to add them. Select a checked portrait to remove it. Everyone in the room sees each change immediately.',
      'Choose **Done**. Hover over **+N** to see more options, or click it to keep the grid open.',
      'During the draft, select a small available portrait when you want to commit a pick.',
    ],
    note: 'Removing a candidate leaves an existing pick in place. The board can also show suggestions outside the pool.',
    keywords: 'champion pool candidates add remove edit plus +N expand hidden more alternatives',
    related: ['pick', 'catalogue', 'fits', 'profile'],
  },
  {
    id: 'undo',
    name: 'Replace or undo a pick',
    title: 'How do I change or remove a pick?',
    answer:
      'Click the selected large portrait to replace it. In **Open draft**, use **×** to remove it. In a guided draft the host can undo a completed turn.',
    sections: [
      [
        'Shared history',
        '**History** lists recent events. The host can use **Undo** (Ctrl + Z) and **Redo** (Ctrl + Y) for up to 60 draft changes. A new pick after Undo clears Redo.',
      ],
      [
        'What changes together?',
        'Undo restores picks, bans and turn progress for everyone. Candidate lists stay as edited. A suggested swap takes one Undo, even when several champions move. Manual moves and role changes can clear the undo history.',
      ],
    ],
    keywords:
      'undo redo history mistake correct replace remove champion clear pick change pick rollback shortcuts keyboard',
    related: ['pick', 'moves', 'reset'],
  },
  {
    id: 'moves',
    name: 'Swap champions or players',
    video: 'moves',
    title: 'How do I move a champion without moving the player?',
    answer:
      'Drag the **champion portrait** to another role on the same team. If both slots have picks, the champions trade places.',
    sections: [
      [
        'Moving the player too',
        'Drag your role handle to change seats with your pick. During a live draft, dropping it on the observer strip at the bottom makes you an observer.',
      ],
      [
        'Consent',
        'Two seated allies must both agree to a champion trade. Requesting your own trade counts as your approval. A role exchange needs the other player’s approval. Both requests expire after five seconds.',
      ],
    ],
    note: 'Changing one of the affected picks can invalidate a pending request.',
    keywords: 'swap exchange switch drag drop champion player move role trade consent permission approve',
    related: ['swaps', 'roles', 'undo'],
  },
  {
    id: 'modes',
    name: 'Draft modes',
    title: 'Which draft mode should I use?',
    answer:
      'The host chooses the mode in the lobby. Ranked and Tournament follow a turn order without a timer.',
    sections: [
      [
        'Open',
        'Enter, replace or remove picks and bans in any order. This mode also supports screenshot import.',
      ],
      [
        'Ranked',
        'Enter both teams’ bans before the picks. Opponents start unknown. Enemy profiles and pools prepared in the lobby are saved for Open and Tournament.',
      ],
      [
        'Tournament',
        'Follow the active side. Each team bans three champions before the first picks and two more later. Both teams can have prepared pools.',
      ],
    ],
    keywords: 'ban order pick order open ranked tournament turns phase locked',
    related: ['ban', 'reset', 'room'],
  },
  {
    id: 'ban',
    name: 'Ban a champion',
    title: 'How do I ban a champion in a room?',
    answer:
      'Select a **+** in the team’s ban row above the picks, then choose an available champion. The host and seated players can enter bans.',
    image: 'board',
    sections: [
      [
        'Suggested bans',
        'Hover over the allied ban row to compare options for your next ban. Click a suggestion in the header or panel to ban immediately. On touchscreens, tap once to inspect and again to ban. Select **Browse champions** or a ban slot to open the catalogue. The list updates after each ban.',
      ],
      [
        'Ban score',
        'Select the info icon beside **Suggested bans** to see both gains in allied advantage and the pick chances before the ban. One estimate blocks the champion for enemies alone. **Draft advantage** shows the result for both teams losing access. The smaller gain determines the ranking. Replacing a ban starts with the old champion available again.',
      ],
      [
        'Open',
        'Keep choosing champions for the same team until all five slots are full or select **Done**. Use **×** on a ban to remove it.',
      ],
      [
        'Ranked',
        'Fill the ban slots for both sides. The host can choose **Skip remaining bans** to start picking early.',
      ],
      [
        'Tournament',
        'Select the active ban slot on the indicated side. The host can choose **No ban** to pass that turn.',
      ],
    ],
    keywords: 'ban champion add enter remove skip lock exclude suggested bans ban score',
    related: ['modes', 'undo', 'compare'],
  },
  {
    id: 'reset',
    name: 'Start another game',
    title: 'What stays when I reset a draft?',
    answer:
      'The host can use **Reset draft** to clear picks, bans and turn progress. **Undo** can restore the previous draft. The room keeps its participants, roles and candidate pools, including enemy candidates entered during Ranked.',
    sections: [
      [
        'Change sides or mode',
        'Use **Back to lobby**. Picks, bans and undo history are cleared. Ranked enemy edits do not carry over to the next draft.',
      ],
      [
        'Leave the group',
        '**Leave room** removes only you. If the host leaves, another participant takes over. The last departure deletes the room. Closing a tab can leave your seat reserved.',
      ],
    ],
    note: 'Rooms expire after two hours without presence or 24 hours from creation. Save personal pools or keep reusable lineups in Library.',
    keywords:
      'reset draft rematch next game restart leave quit exit back lobby clear expiration temporary disconnect',
    related: ['modes', 'undo', 'profile'],
  },
  {
    id: 'screenshot',
    name: 'Screenshot import',
    video: 'screenshot',
    title: 'Can I paste a screenshot of champion select?',
    answer:
      'In **Open draft**, the host can paste a screenshot with Ctrl + V outside a text field. You can also drop the image on the board or use **Import screenshot**.',
    sections: [
      [
        'Before importing',
        'Recognition runs on your device. Crop to the game client and keep the pick and ban rows visible. Existing selections stay in place.',
      ],
      [
        'After importing',
        'Check both teams. Uncertain portraits and picks in progress can be skipped. Enter missing picks yourself. If the image conflicts with the board, correct the conflict and try again.',
      ],
    ],
    keywords: 'screenshot capture clipboard paste image recognition upload import photo screen shot',
    related: ['undo', 'pick'],
  },
  {
    id: 'roles',
    name: 'Participants and roles',
    title: 'Who can enter picks and change roles?',
    answer:
      'The host can pick for either team. A seated player can pick for their own role, for allied roles without a human and for enemies, subject to the current turn.',
    image: 'participants',
    sections: [
      [
        'Taking a seat',
        'Up to ten people can join. Five can hold allied roles. Use **Join** in the lobby or take a free role on the board. Taking an imported player’s seat replaces that entry.',
      ],
      [
        'Observers',
        'Open **Participants** to manage seats or become an observer. The host can transfer control to another participant.',
      ],
    ],
    note: 'An observer without host permissions cannot commit a pick or ban. Participants can edit candidate lists together during a draft.',
    keywords: 'permissions host spectator observer participants join transfer seats access guest',
    related: ['room', 'moves', 'imports'],
  },
  {
    id: 'catalogue',
    name: 'Catalogue and filters',
    title: 'Why is a champion missing from the list?',
    answer:
      'Search by name to include matches outside the active role filter. Select the highlighted role again to browse all champions. Filtering never changes the destination role.',
    image: 'search',
    sections: [
      [
        'Search and sorting',
        'Type a few letters. Off-role matches appear under **Other roles**. Sort by name or popularity to browse the list.',
      ],
      [
        'Unavailable champions',
        'Check for **Picked** or **Banned**. A champion can appear only once in a draft.',
      ],
    ],
    note: 'The role filter normally includes champions who play at least 5% of their own games there. This differs from their share of all picks in that role.',
    keywords: 'catalog catalogues search filter alphabetical popularity sort other roles missing champion',
    related: ['pick', 'pool', 'population'],
  },
  {
    id: 'fits',
    name: 'Suggested picks',
    title: 'Why do I see champions I never added?',
    answer:
      'Available pool picks get the first spots. Suggestions fill the gaps without changing your pool or the forecast. All candidates are then sorted together by **Individual score** before rounding. The highest score is closest to the role on desktop.',
    image: 'grid',
    steps: [
      'Hover or focus a portrait to see **Pool** or a gold star with the reason for a suggestion. Open **Suggested picks** at the bottom of the board for the legend.',
      'With **Prioritize fit** on, **Best pick** gives this team the highest projected draft advantage among eligible picks. **Most likely pick** ranks first by pick probability for this role in the current draft. If one champion wins both, only **Best pick** appears.',
      'A **Balanced pick** combines popularity with a positive gain in team advantage over the baseline for this role. Remaining spots are filled by probability. Switch **Prioritize fit** off in **Draft settings** to use probability alone on this device.',
      '**2nd most likely pick**, **3rd most likely pick** and similar labels count all eligible champions for the role, including pool picks. The most likely pick has no number. The rank stays the same wherever the portrait appears.',
    ],
    details: [
      [
        'How projections choose suggestions',
        'A champion needs at least 5,000 games in the role, at least 5% of their games there and at least one usable direction for every revealed pair. A legal draft must remain possible. The best pick for the team’s expected advantage and the most likely pick get priority. Remaining options are weighted by frequency and their positive effect on team advantage compared with typical picks for the role. The best pick for the team can differ from the highest individual score.',
      ],
    ],
    keywords: 'best fit fits star stars recommendation popular fallback filler default suggestions',
    related: ['scores', 'individual', 'pool'],
  },
  {
    id: 'swaps',
    name: 'Suggested swaps',
    video: 'swaps',
    title: 'What do the green swap arrows do?',
    answer:
      'Hover or focus the arrows to see the best eligible swap. Swaps start from the bar’s current advantage and use the same projections for open roles. When the bar falls back to revealed picks, swaps do too. **Change in draft advantage** always uses the allied perspective. A positive change favors allies and a negative change favors enemies.',
    sections: [
      [
        'Swap or propose',
        'Select any green arrow to apply the best swap for that team. On touchscreens, review it and confirm. The host and seated players can propose any listed swap, even for other players. Spectators can inspect the details. Players keep their roles and pools.',
      ],
      [
        'More choices',
        'Open **Suggested swaps** beside **Suggested picks**. Compare the new champions and the change in **Draft advantage**. Select **Swap** or **Propose** on the exact row you want. The change in parentheses uses unrounded values.',
      ],
      [
        'Who agrees?',
        'Only allied players whose champion changes need to accept. Proposing counts as your approval if you are one of them. Everyone gets the same five seconds. The last approval moves all champions at once. A decline, cancellation, timeout or draft change cancels the request. Enemy picks and unoccupied roles require no votes.',
      ],
    ],
    details: [
      [
        'Reading the order',
        'The short list keeps swaps that improve on every simpler option. **Show all** includes smaller improvements too. Both lists put the biggest gain for that team first. For example, +0.100 → −0.200 (−0.300) favors enemies.',
      ],
      [
        'When arrows appear',
        'Only roles with picks are compared. A new assignment needs an explicit candidate or at least 5% role share and 5,000 games there. Changed interactions need coverage. Arrows require an improvement of at least 0.020 for the team making the swap, measured before rounding. Equal improvements favor fewer moves.',
      ],
    ],
    keywords: 'green arrows suggested swaps trade gain improvement alternatives pareto',
    related: ['moves', 'scores', 'roles'],
  },
];

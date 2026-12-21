import type { Article } from './model';
export const live: Article[] = [
  {
    id: 'pick',
    name: 'Picks outside your pool',
    title: 'How do I pick a champion outside the pool?',
    answer: 'Click the **large portrait** beside the role and select a champion. The pool stays unchanged.',
    video: 'portrait',
    steps: [
      'Click the empty **Support** portrait on the enemy side.',
      'Type `ksante`. You can omit spaces and punctuation.',
      'Select **K’Sante** under **Other roles**. The pick stays in Support.',
    ],
    note: 'If the champion is already visible, click the small portrait to pick immediately.',
    keywords: 'pick direct outside champion pool lock in choose off role flex ksante',
    related: ['pool', 'undo', 'modes'],
  },
  {
    id: 'room',
    name: 'Create or join a room',
    title: 'Can I run a draft for five players on my own?',
    answer:
      'Yes. As host you can stay in Observers and enter picks for both teams. Guests can join without an account.',
    image: 'lobby',
    steps: [
      'Select **Create room** and enter a display name if prompted.',
      'Use **Copy invitation** to share the link. Guests can take an allied role with **Join**.',
      'Choose the mode and your side on the map. Select **Start draft** when ready.',
    ],
    note: 'Allies stay on the left even on Red Side. Blue Side picks first in Ranked and Tournament.',
    keywords: 'invite invitation link friends guest login solo start create room red blue map side',
    related: ['roles', 'modes', 'reset'],
  },
  {
    id: 'pool',
    name: 'Candidate pools',
    title: 'How do I add candidates without picking them?',
    answer:
      'Use **+** at the outer edge of the row. A check marks each candidate in the pool. The large portrait shows the pick.',
    image: 'catalogue',
    steps: [
      'Select a champion to add them. Select a checked champion to remove them. Room changes apply immediately.',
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
    title: 'How do I correct a pick?',
    answer:
      'Click the selected large portrait to replace it. In **Open draft**, use **×** to remove it. In a guided draft the host can undo a completed turn.',
    sections: [
      [
        'Shared history',
        '**History** lists recent events. The host can use **Undo** (Ctrl + Z) and **Redo** (Ctrl + Y) for up to 60 draft changes. A new pick after Undo discards the redo path.',
      ],
      [
        'What changes together?',
        'Undo restores picks, bans and turn progress for everyone. Candidate lists stay as edited. Reassigning occupied roles or moving picks between roles can clear the undo history.',
      ],
    ],
    keywords: 'undo redo history mistake correct replace remove clear pick rollback shortcuts keyboard',
    related: ['pick', 'moves', 'reset'],
  },
  {
    id: 'moves',
    name: 'Roles and swaps',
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
        'Switching roles with another participant requires their approval. For a champion trade between two occupied allied seats, both players must agree. The request expires after five seconds.',
      ],
    ],
    note: 'Move requests can expire if someone changes a pick. Check the board before trying again.',
    keywords: 'swap exchange switch drag drop champion player move role trade consent permission approve',
    related: ['swaps', 'roles', 'undo'],
  },
  {
    id: 'modes',
    name: 'Draft modes and bans',
    title: 'Which draft mode should I use?',
    answer:
      'Choose **Open** for free entry, **Ranked** for grouped bans or **Tournament** for alternating ban and pick phases. Only the host can change the mode in the lobby.',
    image: 'board',
    steps: [
      'In **Open**, select a ban slot. Keep choosing champions for that side until all five slots are full, or choose **Done**.',
      'In **Ranked**, enter both sets of bans before picking. Use **Skip remaining bans** to advance early as host.',
      'In **Tournament**, follow the active side. Each side bans three champions before the first picks and two more later. The host can use **No ban**.',
    ],
    note: 'Ranked starts with unknown opponents. Prepared enemy players and pools return in Open or Tournament. Both guided modes advance as choices are completed, without a timer.',
    keywords: 'ban bans pick order open ranked tournament turns phase skip locked',
    related: ['reset', 'undo', 'room'],
  },
  {
    id: 'reset',
    name: 'Start another game',
    title: 'What stays when I reset a draft?',
    answer:
      '**Reset draft** clears picks, bans and turn progress. The room keeps its participants, roles and candidate pools, including enemy candidates entered during Ranked.',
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
    title: 'Can I paste a screenshot of champion select?',
    answer:
      'In **Open draft**, the host can paste a screenshot with Ctrl + V outside a text field. You can also drop the image on the board or use **Import screenshot**.',
    sections: [
      [
        'Before importing',
        'Crop to the game client. Recognition runs on your device. Compatible picks, bans and existing role assignments stay in place.',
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
    steps: [
      'Up to ten people can join. Five can hold allied roles. Other participants observe and can inspect scores.',
      'Use **Join** in the lobby or select a free role on the draft board. Taking a seat occupied by an imported player replaces that entry.',
      'Open **Participants** to manage seats or become an observer. The host can transfer control to another participant.',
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
    steps: [
      'Type a few letters. Matches outside the role appear under **Other roles**.',
      'Sort alphabetically or by popularity. The percentage describes pick frequency in the displayed context.',
      'Check for **Banned** or **Picked** before trying to select a champion.',
    ],
    note: 'The role filter normally includes champions who play at least 5% of their own games there. This differs from their share of all picks in that role.',
    keywords: 'catalog catalogues search filter alphabetical popularity sort other roles missing champion',
    related: ['pick', 'pool', 'population'],
  },
  {
    id: 'fits',
    name: 'Best fits and fallbacks',
    title: 'Why do I see champions I never added?',
    answer:
      '**Show best fits** in **Draft settings** adds up to three high-scoring options. Popular fallbacks fill gaps when fewer than five options are available. Neither edits your saved pool.',
    image: 'grid',
    steps: [
      'Check the symbols against the legend below the board. Hover or focus a portrait to see the interactions behind its score.',
      'Turn off **Show best fits** to hide those suggestions on your device. Popular fallbacks can still appear.',
    ],
    details: [
      [
        'How a best fit qualifies',
        'A champion needs at least 5,000 games in the role, at least 5% of their games there and at least one usable direction for every revealed pair. The ranking needs comparable, distinct scores. A best fit may already be a candidate.',
      ],
    ],
    keywords: 'best fit fits star stars recommendation popular fallback filler default suggestions',
    related: ['scores', 'individual', 'pool'],
  },
  {
    id: 'swaps',
    name: 'Suggested swaps',
    title: 'What do the green arrows do?',
    answer:
      'Hover or focus the arrows to see the best eligible reassignment for that team. The gain is measured from that team’s perspective.',
    sections: [
      [
        'Two champions',
        'Select an arrow to swap or request consent if you have permission. On touch, review the action before confirming. Players keep their roles.',
      ],
      [
        'More choices',
        '**View alternatives** or **View swaps** opens the details when there are competing options or a complex move. A cycle of three or more champions is advisory. **Show all** reveals gains beyond the initial trade-offs.',
      ],
    ],
    details: [
      [
        'When arrows appear',
        'Only occupied roles are compared. A new assignment needs an explicit candidate or at least 5% role share and 5,000 games there. Changed interactions need coverage. Arrows require an unrounded gain of at least +0.020. Equal gains favor fewer moves.',
      ],
    ],
    keywords: 'green arrows suggested swaps trade gain improvement alternatives pareto',
    related: ['moves', 'scores', 'roles'],
  },
];

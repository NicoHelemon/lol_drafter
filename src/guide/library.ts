import type { Article } from './model';
export const library: Article[] = [
  {
    id: 'players',
    name: 'Saved players',
    title: 'How do I save a player for later drafts?',
    answer:
      'In **Library**, choose the destination library and select **New player** under **Players**. A scouting record can describe anyone, including someone without a Draftroom account.',
    steps: [
      'Enter a name and main role. Rank is optional.',
      'Add candidates for each role the player can cover. The main role is a default, so fill in secondary pools too.',
      'Choose **Save player**. Teams in this library can now use the record.',
    ],
    note: 'Editing the player updates teams that reference the record. Deleting the player leaves those places vacant. Previous imports stay independent.',
    keywords: 'library scouting saved player record create edit delete personal private champion pool',
    related: ['teams', 'profile', 'shared'],
  },
  {
    id: 'teams',
    name: 'Incomplete teams',
    title: 'Can I save a team before I know all five players?',
    answer:
      'Yes. In **Teams**, choose **New team**, name the team and fill only the known roles. Save an empty team as a starting point. At least one player is required to import it.',
    sections: [
      [
        'Assigning players',
        'Use a different player for each filled slot. The roster shows the pool for the assigned role, which can differ from the main role. A shared team can combine scouting records and linked profiles.',
      ],
      [
        'Keeping records',
        'Players saved while building a team remain in Library even if you discard the team. Deleting a team leaves the players available.',
      ],
    ],
    keywords: 'team partial incomplete roster create team vacant slot missing role assigned player',
    related: ['imports', 'players', 'sharing'],
  },
  {
    id: 'imports',
    name: 'Teams and imports',
    title: 'What does importing a team replace?',
    answer:
      '**Import team** replaces one side. **Import player** replaces one role. Choose the source library and check the intended roles before importing.',
    sections: [
      [
        'In the lobby',
        'A filled slot replaces the existing player and loads the assigned pool. A displaced human moves to Observers and keeps their identity and rank. A vacancy clears previous scouting entries but preserves a seated ally and their room pool.',
      ],
      [
        'In Draft analysis',
        'A team replaces that side’s preparation. Vacancies become anonymous. Imported players bring their five pools. Click a name to use **Import player** or **Clear role**.',
      ],
      [
        'After importing',
        'The room or analysis has a separate copy. Later library edits, deletions and changes to sharing do not update that copy. Import again to take a new snapshot.',
      ],
    ],
    keywords:
      'import team import player replace clear role copy scouting room analysis vacant slots participant',
    related: ['teams', 'profile', 'analysis'],
  },
  {
    id: 'profile',
    name: 'Personal champion pools',
    title: 'Will editing a pool in a room change my profile?',
    answer:
      'Room edits stay in that room. When signed in, choose **Save pool** on your role to update that role in **My profile**.',
    image: 'profile',
    steps: [
      'Open **My profile** to edit the display name and defaults for each role.',
      'Optionally set **Main role** and **Rank**. Neither assigns a seat or changes a draft score.',
      'Use **Save profile**. Your saved pool loads when you take that role in a room.',
    ],
    note: 'Your rank is captured for the room. Replacing a participant with an imported player does not transfer their rank to the imported player.',
    keywords: 'my profile account personal champion pool save pool save profile main role rank',
    related: ['account', 'sharing', 'pool'],
  },
  {
    id: 'account',
    name: 'Account settings',
    title: 'Where do I change my password?',
    answer:
      'Sign in and open **Account settings** for login details and **Change password**. Use **My profile** for the display name other players see, rank and champion pools.',
    note: 'Guests can join rooms. Sign in to keep personal pools across rooms and access your libraries.',
    keywords: 'login sign in password email name settings security account guest',
    related: ['profile', 'room'],
  },
  {
    id: 'shared',
    name: 'Shared libraries',
    title: 'How can we scout the same opponents together?',
    answer:
      'Choose **Create library** from the library menu. Members can create, edit, import and delete shared scouting records. Your personal library stays private.',
    steps: [
      'The owner opens **Invite members** and shares the link. The link can admit multiple members for seven days unless revoked or replaced.',
      'Each teammate signs in and accepts the invitation. Membership alone does not share a personal profile.',
      'Use **Members** to review access. The owner can remove members or transfer ownership.',
    ],
    note: 'Check the active library before saving. A scouting player copied with **Copy to library** becomes a separate record, including all five pools.',
    keywords:
      'invite member invitation shared library collaborative create library multiplayer owner permissions link transfer remove copy',
    related: ['editing', 'sharing', 'players'],
  },
  {
    id: 'editing',
    name: 'Editing together',
    title: 'Why can I open a shared player but not edit it?',
    answer:
      'A shared player or team can have one editor at a time. The pencil marks a record being edited. Other members can still read the saved version.',
    sections: [
      [
        'Taking a turn',
        'Choose **Edit** when the record becomes available. Save or close the editor to release it. If the editing reservation expires, reload the current version before editing again.',
      ],
      [
        'Personal profiles',
        'Only the account holder can edit a linked profile. Even the library owner cannot change another member’s personal pools.',
      ],
    ],
    keywords: 'locked lock lease edit pencil conflict read only simultaneous collaboration',
    related: ['shared', 'sharing'],
  },
  {
    id: 'sharing',
    name: 'Linked profiles',
    title: 'Who can see my personal pools?',
    answer:
      'Sharing is optional for each library. Under **Members**, choose **Share my player profile** to let current and future members see your display name, main role, rank and all five pools.',
    image: 'share',
    steps: [
      'Confirm with **Share profile**. Members can assign your profile to a team and import it.',
      'Edits in **My profile** update the linked record. Only you can change it.',
      'Use **Stop sharing my profile** to revoke access. Your places in that library’s teams become vacant.',
    ],
    note: 'Previously imported copies remain usable. Sharing again does not refill the old slots. Linked profiles cannot be copied with the scouting record command.',
    keywords: 'share privacy consent linked profile revoke stop sharing remove permissions copy member',
    related: ['shared', 'imports', 'profile'],
  },
];

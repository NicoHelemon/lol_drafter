interface Clip {
  title: string;
  description: string;
  duration: number;
  steps: [seconds: number, instruction: string][];
  practice?: boolean;
}

// A clip ID is also the basename of its WebP cover and both encodings in public/guide.
const clips = {
  portrait: {
    title: 'Enemy Support',
    description: 'Pick K’Sante as enemy Support outside the pool',
    duration: 12,
    practice: true,
    steps: [
      [1, 'Click the empty **Support** portrait on the enemy side.'],
      [3, 'Type `ksante`. You can omit spaces and punctuation.'],
      [6, 'Select **K’Sante** under **Other roles**. The pick stays in Support.'],
    ],
  },
  moves: {
    title: 'Top and Jungle',
    description: 'Milo trades champions with Lynx, then trades roles. Lynx accepts each request.',
    duration: 18,
    steps: [
      [0, 'Drag Renekton onto Lee Sin.'],
      [3.5, 'Lynx accepts. Only the champions switch places.'],
      [9, 'Drag the **Top** role handle to Jungle.'],
      [12, 'Lynx accepts again. Milo moves to Jungle with Lee Sin.'],
    ],
  },
  swaps: {
    title: 'Jayce and Akali',
    description: 'Preview a +0.280 change in draft advantage and swap two allied champions in unoccupied seats.',
    duration: 13,
    steps: [
      [0, 'Hover over the green arrows on Jayce.'],
      [3, 'Check the new roles and the change beside **Draft advantage** (+0.280).'],
      [6, 'Select the arrows to swap. Neither role has a human player here.'],
      [8, 'Check Akali in Top, Jayce in Mid and **Draft advantage** (+0.17).'],
    ],
  },
  screenshot: {
    title: 'Import an image',
    description: 'Import a test image into an Open draft and check five picks and ten bans.',
    duration: 14,
    steps: [
      [0, 'Open **Import screenshot**.'],
      [3, 'Use **Choose image** to select a cropped screenshot.'],
      [6, 'Wait for the import message.'],
      [10.5, 'Check the picks, roles and bans. Correct any mistakes on the board.'],
    ],
  },
  compare: {
    title: 'Banning Yunara',
    description:
      'Compare expected advantage, the worst tenth and favorable drafts before and after banning Yunara.',
    duration: 21,
    steps: [
      [0, 'Run **Analyze** with both pools in place.'],
      [3, 'Choose **Set as reference**.'],
      [6.5, 'Open **Suggested bans** and select **Ban** for Yunara.'],
      [12, 'Wait for the update and open **Compare**.'],
      [15.5, 'Read the change in **Expected advantage** (+0.043).'],
    ],
  },
  find: {
    title: 'From pools to picks',
    description: 'Review the top recommendation, inspect its distribution and fix all five allied picks.',
    duration: 19,
    steps: [
      [0, 'Run **Find best compositions**.'],
      [3.5, 'Choose **View details** for a lineup.'],
      [7.5, 'Check the distribution and enemy threats. Your board stays unchanged.'],
      [11, 'Choose **Select composition**.'],
      [14.5, 'All five picks are fixed. The other candidates stay in their pools.'],
    ],
  },
} satisfies Record<string, Clip>;
export type VideoId = keyof typeof clips;
export const videos: Record<VideoId, Clip> = clips;
export const timestamp = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

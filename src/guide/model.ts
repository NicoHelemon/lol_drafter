import type { VideoId } from './videos';
export const categories = {
  draft: 'Live draft',
  analyze: 'Draft analysis',
  lib: 'Library & profile',
  trend: 'Scores & stats',
};
export type Category = keyof typeof categories;
export interface Article {
  id: string;
  name: string;
  title: string;
  answer: string;
  keywords: string;
  steps?: string[];
  sections?: [string, string][];
  details?: [string, string][];
  image?: keyof typeof illustrations;
  video?: VideoId;
  note?: string;
  related: string[];
}
export const illustrations = {
  lobby: 'The lobby with the side selector, invitation button and the expanded Top pool.',
  participants: 'Participants grouped by allied role with an observer underneath.',
  catalogue: 'Top candidates with selected champions, a role filter and sorting controls.',
  search: 'K’Sante appears under Other roles when searching from enemy Support.',
  board: 'Open draft with five allied picks, four enemy picks and Draft advantage −0.20. Enemy Support is open.',
  grid: 'Graves is Best for team for the enemy. Revealed +0.62 and Estimated −0.02 give an Individual score of +0.60. Replacing Lee Sin changes allied Draft advantage from +0.02 to −0.13 (−0.15).',
  profile: 'My profile with main role, rank, five separate pools and the champion catalogue.',
  analysis: 'Draft analysis with two imported teams, draft distribution and Allied picks.',
  ranking: 'Ranked allied lineups with expected advantage, worst outcomes and selection controls.',
  distribution: 'Expected advantage −0.049 and 41.4% favorable drafts above the distribution and Allied picks.',
  coverage: 'The allied 5/5 picks counter opens coverage for five scored picks, 40 of 40 pairs and 80 of 80 directions.',
  index: 'Draft advantage +0.02 after seven picks. Known interactions contribute +0.08 and the expected remainder is −0.06.',
  share: 'Confirmation explaining which profile fields are shared with current and future members.',
};

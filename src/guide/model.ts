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
  board: 'Open draft with a free enemy Support pick, five bans per team and the advantage bar.',
  grid: 'Expanded Top options alongside the five rows of a champion’s interaction table.',
  profile: 'My profile with main role, rank, five separate pools and the champion catalogue.',
  analysis: 'Draft analysis with two imported teams, draft distribution and Allied picks.',
  ranking: 'Ranked allied lineups with expected advantage, worst outcomes and selection controls.',
  distribution: 'Draft distribution next to the champion impact and appearance columns.',
  index: 'Allies at +0.04 and enemies at +0.24. The central bar shows Enemy advantage +0.20.',
  share: 'Confirmation explaining which profile fields are shared with current and future members.',
};

import Top from './analysis/roles/top.svg';
import Jungle from './analysis/roles/jungle.svg';
import Mid from './analysis/roles/middle.svg';
import ADC from './analysis/roles/bottom.svg';
import Support from './analysis/roles/utility.svg';
import type { Role } from '../domain/types';

export const roles: Record<Role, string> = { Top, Jungle, Mid, ADC, Support };
const paths = {
  history: 'M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l4 2',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5M12 8h.01',
  guide: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
  copy: 'M8 8h13v13H8zM16 5V3H3v13h2',
  leave: 'M10 4H4v16h6M9 12h12l-5-5m5 5-5 5',
  users:
    'M14 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4a3 3 0 0 1 0 6m1 4q5 0 5 6',
  picture: 'M3 4h18v16H3zM3 16l6-6 5 5 3-3 4 4M16 8h.1',
  save: 'M4 4h12l4 4v12H4ZM8 4v6h7V4M8 20v-6h8v6',
  right: 'm9 5 7 7-7 7',
  facts: 'M4 3h16v18H4zM8 8h8M8 12h8M8 16h5',
  undo: 'M9 4 4 9l5 5 M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 4l5 5-5 5 M20 9H10a6 6 0 0 0 0 12h3',
  reset: 'M3 11a9 9 0 1 1 2.7 7M3 4v7h7',
  analyze: 'M3 3v18h18M7 16v-4m5 4V5m5 11V9',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  best: 'm12 2 2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2Z M20 2v4m-2-2h4',
  ban: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM5.6 5.6l12.8 12.8',

  link: 'M4 3v18M4 5c6-5 10 4 16-1v11c-6 5-10-4-16 1',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  down: 'm5 9 7 7 7-7',
  back: 'M20 12H4m7 7-7-7 7-7',
  check: 'm4 12 5 5L20 6',
  import: 'M12 3v12l-5-5m5 5 5-5M4 15v5h16v-5',
  user: 'M20 21v-2a6 6 0 0 0-6-6h-4a6 6 0 0 0-6 6v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  menu: 'M5 12h.1M12 12h.1M19 12h.1',
  team: 'M12 2 3 5v6q0 6 9 11 9-5 9-11V5ZM12 3v18',
  sliders: 'M4 7h6m4 0h6M4 17h10m4 0h2M10 4v6h4V4ZM14 14v6h4v-6Z',

  chart: 'M2 18h20M3 15 7 9l4 3 6-8 4 6',
};
export function Icon({ name, size = 16 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      className="ic"
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'menu' ? 3.4 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Brand({ size = 25 }: { size?: number }) {
  return (
    <>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 1L23 12L12 23L1 12Z M12 6L18 12L12 18L6 12Z"
          fill="none"
          stroke="#f2ce87"
          strokeWidth="1.6"
        />
        <path d="M12 7L17 12L12 17Z" fill="#f2ce87" />
      </svg>
      <span>
        DRAFT<em className="gold">ROOM</em>
      </span>
    </>
  );
}

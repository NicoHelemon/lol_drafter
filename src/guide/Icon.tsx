const paths = {
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  check: 'M4 12l5 5L20 6',
  draft: 'M3 3l4 1 11 11-3 3L4 7z M13 20l7-7 M17 17l4 4M14 7l3-3 4-1-1 4-3 3 M4 13l7 7M7 17l-4 4',
  trend: 'M5 20v-6m7 6V9m7 11V4',
  lib: 'M3 4h4v16H3z M10 4v16 M14 5l4-1 4 15-4 1z M3 8h4',
  analyze: 'M3 3v18h18M7 16v-4m5 4V5m5 11V9',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5m0-9v.5',
  close: 'M6 6l12 12M18 6 6 18',
  right: 'm9 5 7 7-7 7',
  down: 'm5 9 7 7 7-7',
  big: 'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',
  play: 'M7 4v16l13-8z',
  cursor: 'M4 3l6 18 3-8 8-3z',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.2M3 12h.2M3 18h.2',
};
export function Icon({ name, size = 16 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      className="ic"
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === 'play' && size > 16 ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

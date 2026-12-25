import { drawing } from './svg';

/** Interface icons: a 24-unit grid, one ink weight, round joins. The only icon set of both modes. */
export const ICONS = {
  anchor:
    '<circle cx="12" cy="5" r="2.2"/><path d="M12 7.2V21M8 10.5h8M4 13.5c.4 4.4 4 7.5 8 7.5s7.6-3.1 8-7.5M4 13.5l-1.5 2M20 13.5l1.5 2"/>',
  book: '<path d="M7 3.5h12.5v17H7a2.5 2.5 0 0 1-2.5-2.5V6A2.5 2.5 0 0 1 7 3.5zM8.5 3.5v17M12 8h4.5M12 11.5h4.5"/>',
  boon: '<path d="M7 4h11v13a3 3 0 0 0 3 3H9a3 3 0 0 1-3-3V6.5A2.5 2.5 0 0 0 3.5 4H7M9.5 8.5h5M9.5 12.5h5"/>',
  bridge:
    '<path d="M2.5 9h19M2.5 9v10M21.5 9v10M6 19v-3a6 6 0 0 1 12 0v3M8 9V5.5M16 9V5.5M12 9V5.5"/>',
  cards:
    '<rect x="8.5" y="3.5" width="11" height="15" rx="1.6"/><path d="M8.5 6 5 7.2a1.6 1.6 0 0 0-1 2l3.3 10a1.6 1.6 0 0 0 2 1l5-1.7"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  crown: '<path d="M4 18h16l1-10-5 4-4-7-4 7-5-4z"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  flag: '<path d="M6 21.5V3.5M6 4.5c4-2 7.5 2 12.5 0V14c-5 2-8.5-2-12.5 0"/>',
  fold: '<path d="m6 15 6-6 6 6"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/><circle cx="12" cy="12" r="6.6"/>',
  hammer: '<path d="M4 8.5C6 5 9 4 13 4v3.5h3l3 2-2.5 3-3-2H13v0M10.5 7.5 13 10v10.5h-3V10z"/>',
  help: '<path d="M8 9a4 4 0 1 1 5.8 3.6c-1.2.6-1.8 1.4-1.8 2.9M12 19.5v.1"/>',
  home: '<path d="M4 11 12 4l8 7M6 9.5V20h12V9.5M10 20v-5.5h4V20"/>',
  island:
    '<path d="M2.5 19.5c2.4-1.7 4-1.7 6.3 0s4 1.7 6.4 0 4-1.7 6.3 0M5.5 16c.8-4 12.2-4 13 0M12 13V6.5M12 6.5C10 4 7.3 4.3 6 6.5M12 6.5c2-2.5 4.7-2.2 6 0"/>',
  log: '<path d="M4 5.5C7 4 10 4 12 6c2-2 5-2 8-.5V19c-3-1.5-6-1.5-8 .5-2-2-5-2-8-.5zM12 6v13.5"/>',
  minus: '<path d="M5 12h14"/>',
  move: '<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>',
  pen: '<path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19zM14.5 6l3.5 3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  road: '<path d="M8.5 3.5 4 20.5M15.5 3.5l4.5 17M12 4v2.5M12 10.5V13M12 17v3"/>',
  shield:
    '<path d="M12 3c2.5 1.7 5 2.5 8 2.5 0 7-1.5 12-8 15.5-6.5-3.5-8-8.5-8-15.5C7 5.5 9.5 4.7 12 3zM12 3v18"/>',
  ship: '<path d="M3 15h18l-3 5H6zM12 15V3M12 4c4 1.5 6 4.5 6 8h-6M10 7c-2 1.3-3.5 3-4 5h4"/>',
  sword:
    '<path d="M19.5 4.5 9 15M19.5 4.5l-.6 4L10.5 17 7 13.5 15.5 5.1zM5.5 12 12 18.5M8 16l-4 4"/>',
  swords:
    '<path d="M4.5 3.5 16 15M19.5 3.5 8 15M13.5 17.5l5-5M10.5 17.5l-5-5M16 15l4 4.5M8 15l-4 4.5"/>',
  undo: '<path d="M8.5 5 4 9.5 8.5 14M4 9.5h10a5.5 5.5 0 0 1 0 11h-4"/>',
} as const;
export type IconId = keyof typeof ICONS;

export const icon = (id: IconId): SVGElement => drawing('ico', '0 0 24 24', ICONS[id]);

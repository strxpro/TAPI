/**
 * Every icon of the app, in one place: 24×24, one line 1.8 thick with round ends. The shapes are the ones of the
 * original design. Colour comes from the text around (`currentColor`).
 *
 *   <Icon name="search" />   <Icon name="bookmark" filled size={16} />
 */
import type { CSSProperties, ReactNode } from 'react';

const ICONS = {
  // moving about
  back: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M9 5l7 7-7 7" />,
  down: <path d="M6 9l6 6 6-6" />,
  up: <path d="M6 15l6-6 6 6" />,
  arrow: <><path d="M5 12h13" /><path d="M13 6l6 6-6 6" /></>,
  rise: <path d="M12 19V5M5 12l7-7 7 7" />,
  undo: <><path d="M9 6L4 11l5 5" /><path d="M4 11h9a7 7 0 017 7v1" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M4 12l5 5L20 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  more: <><circle cx="6" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="18" cy="12" r="1" /></>,
  refresh: <><path d="M20 11a8 8 0 10-2.6 5.9" /><path d="M20 5v6h-6" /></>,
  swap: <path d="M4 7h11l-3-3M20 17H9l3 3" />,
  drag: <path d="M7 8l-4 4 4 4M17 8l4 4-4 4" />,
  // finding
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.8-3.8" /></>,
  filter: <path d="M4 7h16M7 12h10M10 17h4" />,
  pin: <><path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.2" /></>,
  near: <path d="M4 12l16-8-6.4 16-2.2-6.6z" />,
  map: <><path d="M4 7l5-2 6 2 5-2v12l-5 2-6-2-5 2z" /><path d="M9 5v12M15 7v12" /></>,
  route: <><path d="M5 18c0-2.6 3-2.6 3-5.2S5 10.2 5 7.6" /><circle cx="5" cy="19.4" r="1.7" /><path d="M13.5 6.6h4.2a2.3 2.3 0 010 4.6H13a2.3 2.3 0 000 4.6h5" /><circle cx="12.6" cy="5.4" r="1.5" /></>,
  bookmark: <path d="M6 4h12v16l-6-4.5L6 20z" />,
  bell: <><path d="M18 15V10a6 6 0 10-12 0v5l-1.5 2.5h15z" /><path d="M10 19a2 2 0 004 0" /></>,
  calendar: <><rect x="4" y="5" width="16" height="16" rx="3" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  tag: <><path d="M4 11V5h6l10 10-6 6L4 11z" /><circle cx="8" cy="9" r="1.3" /></>,
  // people and messages
  user: <><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c1.4-3.3 4-5 7-5s5.6 1.7 7 5" /></>,
  people: <><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" /></>,
  chat: <><path d="M20 15a3 3 0 01-3 3H9l-5 3V6a3 3 0 013-3h10a3 3 0 013 3z" /><path d="M8.5 10.5h7M8.5 13.5h4" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M3.6 6.5l8.4 6 8.4-6" /></>,
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a15 15 0 01-15-15z" />,
  share: <><circle cx="18" cy="5.5" r="2.8" /><circle cx="6" cy="12" r="2.8" /><circle cx="18" cy="18.5" r="2.8" /><path d="M8.6 10.7l6.8-3.9M8.6 13.3l6.8 3.9" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17" /></>,
  // tapping, points, coupons
  spark: <path d="M12 3.4l1.9 5 5.1 1.9-5.1 1.9-1.9 5-1.9-5L5 10.3l5.1-1.9z" />,
  sparks: <><path d="M12 3.4l1.9 5 5.1 1.9-5.1 1.9-1.9 5-1.9-5L5 10.3l5.1-1.9z" /><path d="M18.4 15.6l.6 1.7 1.7.6-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6z" opacity=".55" /></>,
  scan: <><path d="M4 8V5.5A1.5 1.5 0 015.5 4H8" /><path d="M16 4h2.5A1.5 1.5 0 0120 5.5V8" /><path d="M20 16v2.5A1.5 1.5 0 0118.5 20H16" /><path d="M8 20H5.5A1.5 1.5 0 014 18.5V16" /><path d="M4 12h16" /></>,
  qr: <><rect x="4" y="4" width="6" height="6" rx="1.6" /><rect x="14" y="4" width="6" height="6" rx="1.6" /><rect x="4" y="14" width="6" height="6" rx="1.6" /><path d="M14 14h3v3h-3zM19 19.5h1M17.5 21v-1" /></>,
  tap: <><path d="M9 11V6.5a2 2 0 114 0V13" /><path d="M13 9.5a2 2 0 114 0V15a5 5 0 01-5 5h-1.5a4.5 4.5 0 01-3.5-1.7L6 16" /></>,
  ticket: <><path d="M4 8.5A2.5 2.5 0 006.5 6h11A2.5 2.5 0 0020 8.5v1a2.5 2.5 0 000 5v1a2.5 2.5 0 01-2.5 2.5h-11A2.5 2.5 0 014 15.5v-1a2.5 2.5 0 000-5z" /><path d="M13 7.5v9" strokeDasharray="2 3" /></>,
  coin: <><circle cx="12" cy="12" r="7.5" /><circle cx="12" cy="12" r="3.4" /></>,
  star: <path d="M12 3.6l2.4 5.2 5.6.8-4.1 3.9 1 5.5-4.9-2.7-4.9 2.7 1-5.5L4 9.6l5.6-.8z" />,
  crown: <path d="M4 18h16M4.5 15L3.5 7.5 8 10.5 12 5l4 5.5 4.5-3-1 7.5z" />,
  flag: <path d="M6 21V4h11l-2.2 3.6L17 11H6" />,
  // kinds of places and things
  cup: <><path d="M5 8h11v6a5 5 0 01-11 0z" /><path d="M16 9h2.4a2.6 2.6 0 010 5.2H16" /><path d="M6 4.5v1.2M10 3.8v1.9M14 4.5v1.2" /></>,
  fork: <><path d="M7 3v7a2.5 2.5 0 005 0V3" /><path d="M9.5 12.5V21" /><path d="M17 3c-1.6 1.4-2.4 3.2-2.4 5.4 0 1.7.8 2.7 2.4 2.9V21" /></>,
  glass: <><path d="M7 4h10l-1.2 6a3.8 3.8 0 01-7.6 0z" /><path d="M12 14v5M9 19h6" /></>,
  cake: <><path d="M4 20h16M5 20v-6a2 2 0 012-2h10a2 2 0 012 2v6" /><path d="M5 16c1.8 1.4 3.4 1.4 4.7 0 1.4 1.4 3.2 1.4 4.6 0 1.4 1.4 3 1.4 4.7 0M12 12V8.6" /><path d="M12 4.2c1 1.1 1.5 1.9 1.5 2.6a1.5 1.5 0 01-3 0c0-.7.5-1.5 1.5-2.6z" /></>,
  music: <><circle cx="7" cy="17.5" r="2.8" /><circle cx="17.5" cy="15" r="2.8" /><path d="M9.8 17.5V7l10.5-2.6V15" /></>,
  film: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M3 9.5h18M8 5v4.5M16 5v4.5M9.8 12.6l4.6 2.6-4.6 2.6z" /></>,
  shop: <><path d="M4 9l2-4h12l2 4" /><path d="M5 9v10h14V9M9 19v-6h6v6" /></>,
  home: <><path d="M4 20h16M6 20V9l6-4.6L18 9v11" /><path d="M10 20v-5h4v5" /></>,
  city: <path d="M4 19V9l4-3v13M11 19V5l4 3v11M18 19v-7l2 1.4V19M3 19h18" />,
  car: <><rect x="3" y="10" width="18" height="8" rx="2" /><path d="M5 10l2-4h10l2 4" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></>,
  bus: <><rect x="4" y="3" width="16" height="18" rx="3" /><path d="M8 21v2M16 21v2M4 11h16" /><circle cx="8" cy="16" r="1" /><circle cx="16" cy="16" r="1" /></>,
  bike: <><circle cx="5" cy="17" r="4" /><circle cx="19" cy="17" r="4" /><path d="M5 17l4-8 5 2 3-5M14 11l2 6M8 5h4" /></>,
  walk: <><circle cx="12" cy="5" r="2" /><path d="M12 9l-3 4v7M12 9l3 4v7M12 9l-2-3-2 1M12 9l2-3 2 1" /></>,
  bed: <><path d="M3 19v-9M3 16h18v3M21 16v-2.5a3 3 0 00-3-3h-8V16" /><circle cx="6.4" cy="12.4" r="1.7" /></>,
  scissors: <><circle cx="6.5" cy="7" r="2.6" /><circle cx="6.5" cy="17" r="2.6" /><path d="M8.7 8.4L20 16.5M8.7 15.6L20 7.5" /></>,
  sun: <><circle cx="12" cy="12" r="3" /><path d="M12 4v2M12 18v2M4 12h2M18 12h2M6.4 6.4l1.4 1.4M16.2 16.2l1.4 1.4M17.6 6.4l-1.4 1.4M7.8 16.2l-1.4 1.4" /></>,
  moon: <path d="M19 14.5A8 8 0 019.5 5a7.5 7.5 0 109.5 9.5z" />,
  // work
  menu: <><rect x="5" y="3" width="14" height="18" rx="3" /><path d="M9 8h6M9 12h6M9 16h3" /></>,
  doc: <><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5" /></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></>,
  camera: <><rect x="3" y="6" width="18" height="14" rx="3" /><circle cx="12" cy="13" r="3.4" /><path d="M8 6l1.4-2h5.2L16 6" /></>,
  edit: <><path d="M4 20l4-1 10-10-3-3L5 16z" /><path d="M14 6l3 3" /></>,
  trash: <path d="M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13" />,
  chart: <path d="M5 20V12M12 20V5M19 20v-6" />,
  box: <><path d="M3 8.5L12 4l9 4.5v7L12 20l-9-4.5z" /><path d="M3 8.5L12 13l9-4.5M12 13v7" /></>,
  stand: <><rect x="4" y="5" width="16" height="12" rx="2.4" /><path d="M8 20h8M9 11h6" /></>,
  download: <><path d="M12 4v11M7.5 11L12 15.5 16.5 11" /><path d="M5 19h14" /></>,
  upload: <><path d="M12 15.5V4M7.5 8.5L12 4l4.5 4.5" /><path d="M5 19h14" /></>,
  money: <path d="M12 4v16M8.5 7.5h6.2a2.6 2.6 0 010 5.2H9.3a2.6 2.6 0 000 5.2H16" />,
  gear: <><circle cx="12" cy="12" r="3.2" /><path d="M12 3.5v2.4M12 18.1v2.4M3.5 12h2.4M18.1 12h2.4M6 6l1.7 1.7M16.3 16.3L18 18M18 6l-1.7 1.7M7.7 16.3L6 18" /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.6v.2" /></>,
  warning: <path d="M12 4.5l8.5 15h-17zM12 10v4.4M12 16.9v.2" />,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2.4" /><path d="M8.5 11V8a3.5 3.5 0 017 0v3" /></>,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3.1" /></>,
  out: <><path d="M10 4H6.5A1.5 1.5 0 005 5.5v13A1.5 1.5 0 006.5 20H10" /><path d="M10 12h10M16 8l4 4-4 4" /></>,
  offline: <path d="M4 4l16 16M5 11.5a10 10 0 013.4-2.2M19 11.5A10 10 0 0011.5 8.2M8.4 15a5 5 0 017.2 0M12 18.6v.1" />,
} as const satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

export interface IconProps {
  name: IconName;
  /** px, default 18. */
  size?: number;
  /** Thickness of the line. 1.8; a tick or a cross on a small button takes 2.4. */
  weight?: number;
  /** A saved bookmark, a given star. */
  filled?: boolean;
  /** Only when nothing beside it says the same. */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

export function Icon({ name, size = 18, weight = 1.8, filled = false, label, className, style }: IconProps) {
  return (
    <svg
      className={`k-icon ${className ?? ''}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {ICONS[name]}
    </svg>
  );
}

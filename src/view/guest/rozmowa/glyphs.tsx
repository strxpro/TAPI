/** Signs only the conversation uses, drawn like the icons of the kit: 24 × 24, one line with round ends. Reactions are filled. */
import type { ReactNode } from 'react';
import type { ReactionKey, TalkEffect, TalkSign } from '../../api/contract';

const solid = (children: ReactNode) => <g fill="currentColor" stroke="none">{children}</g>;

const GLYPHS = {
  mic: <><rect x="9" y="3" width="6" height="11.5" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3" /></>,
  send: <><path d="M20.5 4L3.5 10.5l7 3 3 7z" /><path d="M20.5 4l-10 9.5" /></>,
  play: solid(<path d="M8 5.3c0-1 1-1.6 1.9-1.1l10 6.2c.8.5.8 1.7 0 2.2l-10 6.2c-.8.5-1.9-.1-1.9-1.1z" />),
  pause: solid(<><rect x="6" y="4.5" width="4.5" height="15" rx="1.5" /><rect x="13.5" y="4.5" width="4.5" height="15" rx="1.5" /></>),
  reply: <><path d="M9.5 6L4 11l5.5 5" /><path d="M4 11h9.5a6.5 6.5 0 016.5 6.5V19" /></>,
  forward: <><path d="M14.5 6L20 11l-5.5 5" /><path d="M20 11h-9.5A6.5 6.5 0 004 17.5V19" /></>,
  poll: <path d="M5 20v-7M12 20V4M19 20V10" />,
  dice: <><rect x="4" y="4" width="16" height="16" rx="4.5" /><path d="M8.5 8.5h.01M15.5 15.5h.01M12 12h.01M15.5 8.5h.01M8.5 15.5h.01" strokeWidth="3" /></>,
  sticker: <><path d="M20 12.5V8a4 4 0 00-4-4H8a4 4 0 00-4 4v8a4 4 0 004 4h4.5z" /><path d="M12.5 20c0-4.5 3-7.5 7.5-7.5" /><path d="M8.5 9.5h.01M14 9.5h.01" strokeWidth="2.6" /></>,
  copy: <><rect x="8.5" y="8.5" width="11.5" height="11.5" rx="3" /><path d="M15.5 5.5A2.5 2.5 0 0013 4H7a3 3 0 00-3 3v6a2.5 2.5 0 001.5 2.5" /></>,
  thumbtack: <><path d="M9 4h6l-.7 6 3.2 3.5H6.5L9.7 10z" /><path d="M12 13.5V20.5" /></>,
  quiet: <><path d="M18 14v-4a6 6 0 00-9.3-5M6 9.7V15l-1.5 2.5H17" /><path d="M10 19.5a2 2 0 004 0M4 3.5l16 17" /></>,
  heart: solid(<path d="M12 20.5S3.5 15.5 3.5 9.3A4.7 4.7 0 0112 6.6a4.7 4.7 0 018.5 2.7c0 6.2-8.5 11.2-8.5 11.2z" />),
  haha: <><path d="M5 9.5c.8-1.3 2.6-1.3 3.4 0M15.6 9.5c.8-1.3 2.6-1.3 3.4 0" /><path d="M5.5 13.5h13a6.5 6.5 0 01-13 0z" fill="currentColor" /></>,
  wow: <><path d="M7.5 8.5h.01M16.5 8.5h.01" strokeWidth="4" /><ellipse cx="12" cy="16" rx="2.7" ry="3.4" fill="currentColor" stroke="none" /></>,
  sad: <><path d="M7.5 9h.01M16.5 9h.01" strokeWidth="4" /><path d="M7.5 18.5a5.2 5.2 0 019 0" /></>,
  clap: <><path d="M7.5 13V8.8a1.4 1.4 0 012.8 0V7.2a1.4 1.4 0 012.8 0v1a1.4 1.4 0 012.8 0v5.80a5.2 5.2 0 01-9.5 3l-2.50-3.70a1.45 1.45 0 012.30-1.70z" fill="currentColor" stroke="none" transform="rotate(-14 11 13)" /><path d="M17.5 5.50L19 3.80M19.3 9l2.20-.60M13.5 4.20l.20-2" /></>,
  fire: solid(<path d="M12.5 2.5c.6 3.3 5.7 5.7 5.7 11.3a6.2 6.2 0 01-12.4 0c0-2.8 1.5-4.5 2.7-6 .3 1.5 1 2.3 1.8 2.6-.3-3 .5-6 2.2-7.9z" />),
  yes: <path d="M4 12.5l5.2 5.2L20 6.5" />,
  no: <path d="M6 6l12 12M18 6L6 18" />,
  loud: <><path d="M4 10v4h3.5L13 18.5v-13L7.5 10z" fill="currentColor" /><path d="M16.5 9a4.5 4.5 0 010 6M19 6a8.8 8.8 0 010 12" /></>,
  whisper: <path d="M4 9.5c2.7-2.6 5.3 2.6 8 0s5.3 2.6 8 0M6.5 15c1.9-1.8 3.7 1.8 5.5 0s3.7 1.8 5.5 0" />,
  confetti: <><path d="M4.5 20l3.7-10 6.3 6.3z" /><path d="M13 9c.3-1.7 1.5-2.5 3-2.5M15.5 12c1.7-.7 3.2-.2 4 1M11 4.5h.01M19 5.5h.01M20 17.5h.01" /></>,
  rain: <path d="M7 4L5.5 8M13 4l-1.5 4M19 4l-1.5 4M9.5 11L8 15M15.5 11L14 15M6.5 17.5L5.5 20.5M12.5 17.5l-1 3M18.5 17.5l-1 3" />,
  // the sign of a crew without a picture
  cup: <><path d="M5 8h11v6a5 5 0 01-5 5h-1a5 5 0 01-5-5z" /><path d="M16 9.5h1.5a2.5 2.5 0 010 5H16M8.5 3v2M12.5 3v2" /></>,
  pizza: <><path d="M12 21L3.5 7.5a16 16 0 0117 0z" /><path d="M5.5 10.5a12.5 12.5 0 0113 0" /><path d="M10.5 13.5h.01M13.5 12.5h.01M12 16.5h.01" strokeWidth="2.8" /></>,
  note: <><path d="M9 17.5V5l10-2v12.5" /><circle cx="6.5" cy="17.5" r="2.5" /><circle cx="16.5" cy="15.5" r="2.5" /></>,
  star: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" />,
  moon: <path d="M20 14.5A8.5 8.5 0 119.5 4a6.8 6.8 0 0010.5 10.5z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1" /></>,
  bike: <><circle cx="6" cy="16" r="3.5" /><circle cx="18" cy="16" r="3.5" /><path d="M6 16l3.5-7H15l3 7M9.5 9L13 16h-7M14 6h2" /></>,
  plant: <><path d="M12 20v-9" /><path d="M12 13c0-4 2.5-6.5 7.5-6.5 0 4.5-2.5 6.5-7.5 6.5zM12 11C12 7.5 9.8 5 4.5 5c0 4 2.2 6 7.5 6z" /></>,
  cat: <><path d="M5 20V5l4 3h6l4-3v15z" /><path d="M9.5 12.5h.01M14.5 12.5h.01" strokeWidth="2.6" /><path d="M10.5 16h3" /></>,
  key: <><circle cx="8" cy="15.5" r="4" /><path d="M11 12.5L19.5 4M16 7.5l2.5 2.5M13.5 10l1.5 1.5" /></>,
  flag: <path d="M6 21V4M6 5c4-2.5 7.5 2.5 12 0v8.5c-4.5 2.5-8-2.5-12 0" />,
} as const;

export type GlyphName = keyof typeof GLYPHS;

/** Every reaction, effect and sign of a crew has a drawing here: the compiler minds it. */
export const REACTION_GLYPH: Record<ReactionKey, GlyphName> = { heart: 'heart', haha: 'haha', wow: 'wow', sad: 'sad', clap: 'clap', fire: 'fire', yes: 'yes', no: 'no' };
export const EFFECT_GLYPH: Record<TalkEffect, GlyphName> = { loud: 'loud', whisper: 'whisper', confetti: 'confetti', hearts: 'heart', rain: 'rain' };
export const SIGN_GLYPH: Record<TalkSign, GlyphName> = { cup: 'cup', pizza: 'pizza', note: 'note', star: 'star', moon: 'moon', sun: 'sun', bike: 'bike', dice: 'dice', plant: 'plant', cat: 'cat', key: 'key', flag: 'flag' };

export function Glyph({ name, size = 22, weight = 2.1, className }: { name: GlyphName; size?: number; weight?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {GLYPHS[name]}
    </svg>
  );
}

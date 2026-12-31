import type { CSSProperties, ReactElement } from 'react';
import type { VenueKind } from '../../api/contract';

/**
 * One thing for every kind of place, cut out of coloured paper. It stands where a photograph is missing and on the
 * tile of a kind. Colours come from the hue around it: `a` the paint, `b` its dark side, `w` white, `k` ink.
 */
const cup = (
  <>
    <path className="line-w" strokeWidth="4.5" d="M36 25c-6-6 5-9 0-16M52 26c-6-6 5-10 0-18" />
    <path className="line-w" strokeWidth="7" d="M71 46h6a10 10 0 0 1 0 20h-9" />
    <path className="w" d="M14 38h61v15a30.5 30.5 0 0 1-61 0z" />
    <path className="b" d="M58 38h17v15a30.5 30.5 0 0 1-29 30.400c10-6 14-18 12-45.400z" opacity=".16" />
    <ellipse className="b" cx="44.5" cy="38" rx="30.5" ry="6.5" />
    <ellipse className="a" cx="40" cy="38.5" rx="17" ry="3" />
    <path className="b" d="M7 86h75a7 7 0 0 1-7 6H14a7 7 0 0 1-7-6z" />
  </>
);
const cake = (
  <>
    <path className="b" d="M8 44 64 22c16 2 26 11 28 22l-84 0z" />
    <path className="w" d="M8 40 62 18c17 1 28 10 30 22-6 8-13 1-19 5s-12 5-18 0-12 6-20 2-17 4-27-7z" />
    <path className="a" d="M8 48c9 5 18 2 27 4s12-3 20 1 12-2 18-4 13 4 19-3v14H8z" />
    <path className="w" d="M8 60h84v8H8z" />
    <path className="a" d="M8 68h84v14a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z" />
    <path className="b" d="M78 46v40h10a4 4 0 0 0 4-4V42z" opacity=".22" />
    <circle className="b" cx="60" cy="13" r="8" />
    <path className="line-b" strokeWidth="2.6" d="M61 7c1-4 4-6 8-6" />
  </>
);
const pizza = (
  <>
    <path className="b" d="M10 24C32 8 68 8 90 24l-3 10C66 20 34 20 13 34z" />
    <path className="a" d="M15 31C35 19 65 19 85 31L53 93a3.5 3.5 0 0 1-6 0z" />
    <path className="b" d="M72 24.5 85 31 53 93a3.5 3.5 0 0 1-3 2z" opacity=".2" />
    <circle className="b" cx="38" cy="39" r="8" />
    <circle className="b" cx="61" cy="45" r="8.5" />
    <circle className="b" cx="48" cy="66" r="7.5" />
    <path className="w" d="M50 30c5-3 9-1 9 2-4 2-7 1-9-2zM45 51c-5-2-8 0-9 4 4 1 8 0 9-4zM58 60c4-3 7-2 9 1-3 3-7 3-9-1z" />
  </>
);
const glass = (
  <>
    <path className="line-w" strokeWidth="5" strokeLinecap="round" d="M50 54v32" />
    <path className="w" d="M31 86h38a5 5 0 0 1 5 5v1H26v-1a5 5 0 0 1 5-5z" />
    <path className="w" d="M12 20h76L52.5 58a3.5 3.5 0 0 1-5 0z" />
    <path className="a" d="M23 27h54L52 53.500a3 3 0 0 1-4 0z" />
    <path className="b" d="M61 27h16L52 53.500z" opacity=".24" />
    <circle className="b" cx="36" cy="30" r="7.5" />
    <path className="line-b" strokeWidth="3" d="m34 32 26-26" />
    <path className="b" d="M74 4a14 14 0 0 1 12 21l-12-7z" />
  </>
);
const record = (
  <>
    <circle className="k" cx="48" cy="52" r="44" />
    <g className="line-w" strokeWidth="1.3" opacity=".34"><circle cx="48" cy="52" r="37" /><circle cx="48" cy="52" r="30.5" /><circle cx="48" cy="52" r="24.5" /></g>
    <path className="w" d="M48 52 22 16.500a44 44 0 0 1 21-8.200zM48 52l26 35.500a44 44 0 0 1-21 8.200z" opacity=".16" />
    <circle className="a" cx="48" cy="52" r="17" />
    <path className="b" d="M48 35a17 17 0 0 1 0 34 24 24 0 0 0 0-34z" opacity=".3" />
    <circle className="w" cx="48" cy="52" r="3.6" />
    <path className="line-w" strokeWidth="5" d="M91 7v30L73 58" />
    <circle className="b" cx="91" cy="9" r="7.5" />
  </>
);
const theatre = (
  <>
    <path className="b" d="M44 22c16 5 32 5 48 0 3 34-3 58-24 68C48 80 41 56 44 22z" />
    <path className="line-w" strokeWidth="4" d="M55 46c3-4 8-4 11-1M75 45c3-3 8-3 10 1M58 72c6-7 15-7 21 0" />
    <path className="w" d="M6 11c17 6 34 6 51 0 3 36-4 61-25.5 71C10 72 3 47 6 11z" />
    <path className="a" d="M42 14.500c5-.8 10-2 15-3.5 3 36-4 61-25.5 71C46 66 47 44 42 14.500z" opacity=".55" />
    <path className="b" d="M15 35c3-6 11-6 13 0-4 3-9 3-13 0zM37 35c3-6 11-6 13 0-4 3-9 3-13 0zM17 52c10 5 20 5 30 0-1 11-7 17-15 17s-14-6-15-17z" />
  </>
);
const bag = (
  <>
    <path className="line-b" strokeWidth="5" d="M34 42V24a16 16 0 0 1 32 0v18" />
    <path className="w" d="M17 32h66l7 57a5 5 0 0 1-5 5.500H15a5 5 0 0 1-5-5.500z" />
    <path className="b" d="M67 32h16l7 57a5 5 0 0 1-5 5.500H74z" opacity=".18" />
    <path className="a" d="M50 86C31 74 26 66 26 58a11.5 11.5 0 0 1 24-4 11.5 11.5 0 0 1 24 4c0 8-5 16-24 28z" />
    <path className="line-b" strokeWidth="5" strokeLinecap="round" d="M34 41v1M66 41v1" />
  </>
);
const flower = (
  <>
    <path className="line-b" strokeWidth="5" d="M50 58c0 14-2 24-8 36" />
    <path className="b" d="M47 80c8-15 22-19 34-14-4 14-19 21-34 14z" />
    <g className="w">
      <ellipse cx="50" cy="17" rx="13.5" ry="16" /><ellipse cx="50" cy="17" rx="13.5" ry="16" transform="rotate(72 50 38)" /><ellipse cx="50" cy="17" rx="13.5" ry="16" transform="rotate(144 50 38)" /><ellipse cx="50" cy="17" rx="13.5" ry="16" transform="rotate(216 50 38)" /><ellipse cx="50" cy="17" rx="13.5" ry="16" transform="rotate(288 50 38)" />
    </g>
    <path className="line-b" strokeWidth="2" opacity=".28" d="m50 30 0-14M58 36l13-5M55 45l8 11M45 45l-8 11M42 36l-13-5" />
    <circle className="a" cx="50" cy="38" r="11" />
    <path className="b" d="M52 27.200a11 11 0 0 1 0 21.6 16 16 0 0 0 0-21.600z" opacity=".35" />
  </>
);
const bed = (
  <>
    <path className="b" d="M6 28a5 5 0 0 1 10 0v34h74V52a5 5 0 0 1 6 4v33a4.5 4.5 0 0 1-9 0v-7H15v7a4.5 4.5 0 0 1-9 0z" />
    <path className="w" d="M19 50c0-9 5-13 13-13h6c8 0 12 5 12 13v8H19z" />
    <path className="a" d="M42 52c0-5 3-8 8-8h29c10 0 17 6 17 16v14H16V60h20c4 0 6-3 6-8z" />
    <path className="b" d="M80 44c10 0 16 6 16 16v14H78c6-9 6-20 2-30z" opacity=".22" />
    <path className="w" d="M77 5a14 14 0 1 0 13 20A17 17 0 0 1 77 5z" />
  </>
);
const door = (
  <>
    <path className="b" d="M16 92V46a34 34 0 0 1 68 0v46z" />
    <path className="w" d="M24 92V46a26 26 0 0 1 52 0v46z" />
    <path className="a" d="M24 92V46a26 26 0 0 1 30-25.700V96L24 92z" />
    <path className="b" d="M42 20.800a26 26 0 0 1 12-.5V96l-12-1.600z" opacity=".2" />
    <circle className="b" cx="47" cy="61" r="3.6" />
    <path className="b" d="M8 92h84v5H8z" />
  </>
);

const THINGS: Record<VenueKind, ReactElement> = { cafe: cup, sweets: cake, restaurant: pizza, bar: glass, club: record, culture: theatre, shop: bag, beauty: flower, stay: bed, other: door };

/** The thing of a kind of place, in the hue of the element around it. */
export function Rysunek({ kind, className, style }: { kind: VenueKind; className?: string; style?: CSSProperties }) {
  return (
    <svg className={`rysunek ${className ?? ''}`} style={style} viewBox="0 0 100 100" aria-hidden="true">
      {THINGS[kind]}
    </svg>
  );
}

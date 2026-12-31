import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { pickText, type Locale, type Photo } from '@tapi/api/contract';
import { CITY, VENUE_KINDS } from '@tapi/config/business';
import { cutSpot, photoSpot, type Scene } from '@tapi/kit/okno/place';
import { pinPath } from '@tapi/kit/okno/shape';
import { WORD } from '@tapi/shell/word';
import { hueFor, tones, type Barwa } from '@tapi/theme/tokens';
import { home } from '@/copy/home';
import { data, orNull, venueBy } from '@/lib/data';
import { SAMPLE_FILES } from '@/lib/data/samplePhotos';
import { dateTime, hasText } from '@/lib/format';
import { isLocale } from '@/lib/i18n';
import { photoSource, sampleName } from '@/lib/media';
import { emOf, longest } from '@/lib/rzeczy';

const SIZE = { width: 1200, height: 630 };
/** The window of the picture, and the room around it for the thing that steps out. */
const PIN = { x: 40, y: 50, w: 470, h: 491 };
const ROOM = { w: PIN.w + 80, h: PIN.h + 60 };
const PHOTOS = join(process.cwd(), '..', 'src/view/assets/photos');

/** A picture as a PNG or JPEG address the renderer can read. `null` = not there or not ours. */
async function address(photo: Pick<Photo, 'ref'> & Photo, width: number, solid: boolean): Promise<string | null> {
  const source = photoSource(photo);
  if (!source) return null;
  const name = SAMPLE_FILES[sampleName(photo.ref)];
  if (typeof source !== 'string' && !(photo.ref.startsWith('sample/') && name)) return null;
  const file = typeof source === 'string' ? Buffer.from(await (await fetch(source, { signal: AbortSignal.timeout(4_000) })).arrayBuffer()) : await readFile(join(PHOTOS, name ?? ''));
  const image = sharp(file).rotate().resize({ width: Math.round(width), withoutEnlargement: true });
  const bytes = await (solid ? image.jpeg({ quality: 84 }) : image.png()).toBuffer();
  return `data:image/${solid ? 'jpeg' : 'png'};base64,${bytes.toString('base64')}`;
}

/** The window of the app: the photograph in a pin, and the thing cut out of it a little in front. */
async function framed(photo: Photo | null): Promise<string | null> {
  if (!photo) return null;
  try {
    const { cut } = photo;
    const scene: Scene = {
      ratio: photo.width / photo.height, focal: photo.focal, ...(photo.zoom && { zoom: photo.zoom }),
      cut: cut ? { ratio: cut.width / cut.height, ...(cut.at && { at: cut.at }), ...(cut.pose && { pose: cut.pose }), ...(cut.behind && { behind: cut.behind }) } : null,
    };
    const at = photoSpot(PIN, scene, 0);
    const thing = cut ? cutSpot(PIN, scene, at, 0) : null;
    const [whole, piece] = await Promise.all([address(photo, at.w, true), cut && thing ? address({ ...photo, ref: cut.ref }, thing.w, false) : null]);
    if (!whole) return null;
    const front = piece && thing && cut ? `<image href="${piece}" x="${thing.x}" y="${thing.y}" width="${thing.w}" height="${(thing.w * cut.height) / cut.width}"/>` : '';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${ROOM.w}" height="${ROOM.h}"><clipPath id="a"><path transform="translate(${PIN.x} ${PIN.y})" d="${pinPath(PIN.w, PIN.h)}"/></clipPath><clipPath id="b"><path d="M0 0H${ROOM.w}V${PIN.y + PIN.h * 0.58}H0z"/></clipPath><g clip-path="url(#a)"><path fill="${photo.color}" d="M0 0h${ROOM.w}v${ROOM.h}H0z"/><image href="${whole}" x="${at.x}" y="${at.y}" width="${at.w}" height="${at.w / scene.ratio}"/>${front}</g><g clip-path="url(#b)">${front}</g></svg>`;
    return `data:image/png;base64,${(await sharp(Buffer.from(svg)).png().toBuffer()).toString('base64')}`;
  } catch {
    return null;
  }
}

interface Card { title: string; lines: string[]; photo: Photo | null; hue: Barwa }
async function cardOf(kind: string, id: string, locale: Locale): Promise<Card | null> {
  if (kind === 'strona') return { title: home[locale].title.replace('\n', ' ').replace(/ (\S) /, ' $1\u00a0'), lines: [home[locale].lead], photo: null, hue: 92 };
  if (kind === 'v') {
    const venue = await venueBy(id);
    return venue && {
      title: venue.name, photo: venue.cover, hue: venue,
      lines: [hasText(venue.tagline) ? pickText(venue.tagline, locale) : '', `${VENUE_KINDS[venue.kind][locale]}, ${venue.address}`].filter(Boolean),
    };
  }
  if (kind === 'w') {
    const event = await orNull(data.read('events.get', { eventId: id }));
    return event && { title: pickText(event.title, locale), photo: event.cover, hue: event.venue ?? event.cover?.hue ?? 303, lines: [dateTime(event.startsAt, locale, CITY.timezone), event.place.name] };
  }
  return null;
}

const FONTS = Promise.all(([700, 900] as const).map(async (weight) => ({
  name: 'TAPI Sans', weight, style: 'normal' as const, data: await readFile(join(process.cwd(), 'src/app/og', `tapi-${weight}.ttf`)),
})));

/** As big as the longest word allows, and low enough to leave room for the logo above and the lines below. */
function sizeOf(title: string, width: number, high: number): number {
  const lines = (size: number): number => {
    let [rows, at] = [1, 0];
    for (const word of title.split(' ')) {
      const wide = emOf(word) * size;
      if (at && at + wide > width) { rows += 1; at = 0; }
      at += wide + size * 0.31;
    }
    return rows;
  };
  let size = Math.min(190, (width / longest(title)) * 0.97);
  while (size > 44 && lines(size * 1.03) * size * 0.94 > high) size *= 0.96;
  return Math.round(size);
}

/** The card a chat shows under a link: /og/v/zorzyk?l=en. The window on the left, the name on the right, in the paint of the place. */
export async function GET(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }): Promise<Response> {
  const { kind, id } = await params;
  const wanted = new URL(request.url).searchParams.get('l') ?? '';
  const card = await cardOf(kind, id, isLocale(wanted) ? wanted : 'pl');
  if (!card) return new Response(null, { status: 404 });
  const src = await framed(card.photo);
  const { full, ink } = tones(hueFor(card.hue), 'light');
  const width = src ? 590 : 1_056;
  const { box, parts, pin } = WORD;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: full, color: ink, fontFamily: 'TAPI Sans', fontWeight: 700 }}>
        {src && <img src={src} alt="" width={ROOM.w} height={ROOM.h} style={{ position: 'absolute', left: 0, top: 10 }} />}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', marginLeft: src ? 552 : 72, padding: '60px 0 56px', width }}>
          <svg width="176" height="96" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} fill={ink}>
            {[parts.t, parts.a, parts.p, parts.i, pin].map((d) => <path key={d.slice(0, 12)} fillRule="evenodd" d={d} />)}
          </svg>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div style={{ display: 'flex', fontWeight: 900, fontSize: sizeOf(card.title, width, 366 - 40 * card.lines.reduce((rows, line) => rows + Math.ceil((emOf(line) * 32) / width), 0)), lineHeight: 0.94, letterSpacing: '-0.04em' }}>{card.title}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {card.lines.map((line) => <div key={line} style={{ display: 'flex', fontSize: 32, lineHeight: 1.25 }}>{line}</div>)}
            </div>
          </div>
        </div>
      </div>
    ),
    { ...SIZE, fonts: await FONTS, headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } },
  );
}

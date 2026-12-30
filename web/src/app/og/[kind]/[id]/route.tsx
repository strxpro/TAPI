import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { pickText, type Locale, type Photo } from '@tapi/api/contract';
import { CITY, VENUE_KINDS } from '@tapi/config/business';
import { home } from '@/copy/home';
import { data, orNull, venueBy } from '@/lib/data';
import { dateTime, hasText } from '@/lib/format';
import { isLocale } from '@/lib/i18n';
import { photoSource, sampleName } from '@/lib/media';
import { ACCENTS, groundOf, pairOf } from '@tapi/theme/tokens';

const SIZE = { width: 1200, height: 630 };

/** The picture as a JPEG the renderer can read, cut around its focal point. `null` = a card without a picture. */
async function picture(photo: Photo | null): Promise<string | null> {
  const source = photoSource(photo);
  if (!photo || !source) return null;
  try {
    const file =
      typeof source === 'string'
        ? Buffer.from(await (await fetch(source, { signal: AbortSignal.timeout(4_000) })).arrayBuffer())
        : await readFile(join(process.cwd(), '..', 'src/view/assets/photos', `${sampleName(photo.ref)}.webp`));
    const width = 1_040;
    const height = Math.round((width * photo.height) / photo.width);
    const cut = Math.min(height, SIZE.height * 2);
    const top = Math.round(Math.min(Math.max(photo.focal.y * height - cut / 2, 0), height - cut));
    const jpeg = await sharp(file).rotate().resize(width, height, { fit: 'fill' }).extract({ left: 0, top, width, height: cut }).jpeg({ quality: 78 }).toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
  } catch {
    return null;
  }
}

interface Card { title: string; lines: string[]; photo: Photo | null }
async function cardOf(kind: string, id: string, locale: Locale): Promise<Card | null> {
  if (kind === 'strona') return { title: home[locale].title.replace('\n', ' '), lines: [home[locale].lead], photo: null };
  if (kind === 'v') {
    const venue = await venueBy(id);
    return venue && {
      title: venue.name, photo: venue.cover,
      lines: [hasText(venue.tagline) ? pickText(venue.tagline, locale) : '', `${VENUE_KINDS[venue.kind][locale]}, ${venue.address}`].filter(Boolean),
    };
  }
  if (kind === 'w') {
    const event = await orNull(data.read('events.get', { eventId: id }));
    return event && { title: pickText(event.title, locale), photo: event.cover, lines: [dateTime(event.startsAt, locale, CITY.timezone), event.place.name] };
  }
  return null;
}

const FONTS = Promise.all(['archivo-latin', 'archivo-latin-ext', 'jakarta-latin', 'jakarta-latin-ext'].map(async (file) => ({
  name: file, weight: 400 as const, style: 'normal' as const, data: await readFile(join(process.cwd(), 'src/app/og', `${file}.ttf`)),
})));
const HEAD = 'archivo-latin, archivo-latin-ext';
const TEXT = 'jakarta-latin, jakarta-latin-ext';
const LOGO = 'M20 8V38c0 7 4 10 10 10M10 20H31M44 37a11 11 0 1022 0a11 11 0 10-22 0M66 27V48M88 37a11 11 0 1022 0a11 11 0 10-22 0M88 27V60M133 30V48';
const PIN = 'M133 -1a11 11 0 0111 11c0 7.6-11 12-11 12s-11-4.4-11-12a11 11 0 0111-11z';

/** As big as the longest word and the number of lines allow. */
const sizeOf = (title: string, width: number): number => {
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  return Math.round(Math.min(118, width / (longest * 0.56), Math.sqrt((width * 330) / (title.length * 0.62))));
};

/** The card a chat shows under a link: /og/v/zorzyk?l=en. Paper, the name in large calm letters, the picture of the place. */
export async function GET(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }): Promise<Response> {
  const { kind, id } = await params;
  const wanted = new URL(request.url).searchParams.get('l') ?? '';
  const card = await cardOf(kind, id, isLocale(wanted) ? wanted : 'pl');
  if (!card) return new Response(null, { status: 404 });
  const src = await picture(card.photo);
  const [paper, ink] = groundOf('guest', 'light');
  const [, quiet] = pairOf('nav', 'light');
  const green = ACCENTS.las.hex;
  const width = src ? 600 : 1_040;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: paper, color: ink, fontFamily: TEXT }}>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '56px 0 56px 72px', width: width + 72 }}>
          <svg width="150" height="70" viewBox="4 -5 142 70" fill="none">
            <path d={LOGO} stroke={ink} strokeWidth="9" strokeLinecap="round" />
            <path d={PIN} fill={green} />
            <circle cx="133" cy="10" r="4.6" fill={paper} />
          </svg>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            <div style={{ display: 'flex', fontFamily: HEAD, fontSize: sizeOf(card.title, width), lineHeight: 1, letterSpacing: '-0.04em' }}>{card.title}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {card.lines.map((line) => <div key={line} style={{ display: 'flex', fontSize: 30, lineHeight: 1.35, color: quiet }}>{line}</div>)}
            </div>
          </div>
        </div>
        {src && <img src={src} alt="" width={432} height={550} style={{ position: 'absolute', right: 40, top: 40, objectFit: 'cover', borderRadius: 36 }} />}
      </div>
    ),
    { ...SIZE, fonts: await FONTS, headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } },
  );
}

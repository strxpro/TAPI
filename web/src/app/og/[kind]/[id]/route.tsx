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
import { poster } from '@/lib/letters';
import { photoSource, sampleName } from '@/lib/media';
import { groundOf, pairOf, toneFor, type PlaceTone } from '@tapi/theme/tokens';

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

interface Card { title: string; lines: string[]; photo: Photo | null; tone: PlaceTone | 'biz' | 'home' }
async function cardOf(kind: string, id: string, locale: Locale): Promise<Card | null> {
  if (kind === 'strona') return { title: home[locale].title, lines: [], photo: null, tone: 'home' };
  if (kind === 'v') {
    const venue = await venueBy(id);
    return venue && {
      title: venue.name, photo: venue.cover, tone: toneFor(venue.id),
      lines: [hasText(venue.tagline) ? pickText(venue.tagline, locale) : '', `${VENUE_KINDS[venue.kind][locale]}, ${venue.address}`].filter(Boolean),
    };
  }
  if (kind === 'w') {
    const event = await orNull(data.read('events.get', { eventId: id }));
    return event && { title: pickText(event.title, locale), photo: event.cover, tone: toneFor(event.venue?.id ?? event.id), lines: [dateTime(event.startsAt, locale, CITY.timezone), event.place.name] };
  }
  return null;
}

const FONTS = Promise.all(['anybody-latin', 'anybody-latin-ext'].map(async (file) => ({
  name: file, weight: 800 as const, style: 'normal' as const, data: await readFile(join(process.cwd(), 'src/app/og', `${file}.ttf`)),
})));

/** The card a chat shows under a link: /og/v/zorzyk?l=en. A block in the colours of the place, its name as big as it gets. */
export async function GET(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }): Promise<Response> {
  const { kind, id } = await params;
  const wanted = new URL(request.url).searchParams.get('l') ?? '';
  const card = await cardOf(kind, id, isLocale(wanted) ? wanted : 'pl');
  if (!card) return new Response(null, { status: 404 });
  const src = await picture(card.photo);
  const [field, letters] = card.tone === 'home' ? groundOf('guest', 'light') : pairOf(card.tone, 'light');
  const room = { w: src ? 640 : 1_104, h: card.lines.length ? 400 : 534 };
  const { size, lines } = poster(card.title, room.w, room.h);
  const [ball] = pairOf('action', 'light');
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: groundOf('guest', 'light')[0], padding: 12, fontFamily: 'anybody-latin, anybody-latin-ext', color: letters }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 36, background: field, borderRadius: 72, position: 'relative' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {lines.map((line) => <div key={line} style={{ display: 'flex', fontSize: size, lineHeight: 0.92, whiteSpace: 'nowrap' }}>{line}</div>)}
          </div>
          {card.lines.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: room.w }}>
              {card.lines.map((line) => <div key={line} style={{ display: 'flex', fontSize: 32, lineHeight: 1.15 }}>{line}</div>)}
            </div>
          )}
          {src && <img src={src} alt="" width={420} height={534} style={{ position: 'absolute', right: 36, top: 36, objectFit: 'cover', borderRadius: 210 }} />}
          <div style={{ position: 'absolute', right: src ? 392 : 44, bottom: 40, width: 128, height: 128, borderRadius: 64, background: ball, display: 'flex' }} />
        </div>
      </div>
    ),
    { ...SIZE, fonts: await FONTS, headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } },
  );
}

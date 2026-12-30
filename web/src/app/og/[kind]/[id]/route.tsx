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
  if (kind === 'strona') return { title: home[locale].title, lines: [home[locale].lead], photo: null };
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

/** The card a chat shows under a link: /og/v/kawiarnia?l=en. Colours are placeholders until the brand is chosen. */
export async function GET(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }): Promise<Response> {
  const { kind, id } = await params;
  const wanted = new URL(request.url).searchParams.get('l') ?? '';
  const card = await cardOf(kind, id, isLocale(wanted) ? wanted : 'pl');
  if (!card) return new Response(null, { status: 404 });
  const src = await picture(card.photo);
  const size = card.title.length > 44 ? 56 : card.title.length > 22 ? 68 : 84;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: '#ffffff', color: '#111111' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 64 }}>
          <div style={{ display: 'flex', fontSize: 36, fontWeight: 700 }}>TAPI</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'flex', fontSize: size, lineHeight: 1.05 }}>{card.title}</div>
            {card.lines.map((line) => <div key={line} style={{ display: 'flex', fontSize: 30, lineHeight: 1.3 }}>{line}</div>)}
          </div>
        </div>
        {src && <img src={src} alt="" width={520} height={630} style={{ objectFit: 'cover' }} />}
      </div>
    ),
    { ...SIZE, headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } },
  );
}

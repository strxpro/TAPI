/**
 * The card of Google itself: its rating, its photographs with their authors, its opinions. Google draws it in a frame (assets/google/);
 * nothing of it is read, kept or counted into anything of ours. When Google is silent, the way to Google Maps stays.
 */
import { useEffect, useRef, useState } from 'react';
import { data, useQuery } from '../../api';
import type { GoogleCard, VenueDetail } from '../../api/contract';
import { GOOGLE_HOST, GOOGLE_PAGE } from '../../config/google';
import { open as phone } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { Button, Empty, say, SheetHead, TextButton, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { look } from '../../theme';
import { googleCopy } from './google-copy';
import { googlePage } from './maps-link';
import { Trouble } from './parts';
import './google.css';
import './lokal.css';

const TERMS = 'https://maps.google.com/help/terms_maps/';
const PRIVACY = 'https://policies.google.com/privacy';
/** Longer than this nobody waits for a rating. */
const PATIENCE_MS = 9_000;
const WORD = 'tapi-google';

export default function GoogleSheet({ params }: SheetProps<'google'>) {
  const venue = useQuery('venues.get', { venueId: params.venueId });
  if (venue.status === 'error') return <Trouble error={venue.error} onAgain={venue.refetch} what="thing" />;
  if (venue.status !== 'ready') return <Wait blocks={[0.5, 2]} />;
  return <Sheet venue={venue.data} />;
}

const isNote = (value: unknown): value is { [WORD]: string; height?: unknown } => typeof value === 'object' && value !== null && WORD in value;

function Sheet({ venue }: { venue: VenueDetail }) {
  const t = useT(googleCopy);
  const locale = useLocale();
  const frame = useRef<HTMLIFrameElement>(null);
  const [card, setCard] = useState<GoogleCard | null>(null);
  const [silent, setSilent] = useState(false);
  const [height, setHeight] = useState(0);
  const page = googlePage(venue);

  useEffect(() => {
    let here = true;
    const quiet = () => { if (here) setSilent(true); };
    const timer = setTimeout(quiet, PATIENCE_MS);
    data.call('venues.google', { venueId: venue.id }).then((found) => (found && here ? setCard(found) : quiet()), quiet);
    const hear = ({ source, origin, data: note }: MessageEvent<unknown>) => {
      if (!source || source !== frame.current?.contentWindow || origin !== GOOGLE_HOST || !isNote(note)) return;
      if (note[WORD] === 'failed') quiet();
      if (note[WORD] !== 'shown' || typeof note.height !== 'number') return;
      clearTimeout(timer);
      setHeight(Math.max(0, Math.min(6_000, note.height)));
    };
    addEventListener('message', hear);
    return () => {
      here = false;
      clearTimeout(timer);
      removeEventListener('message', hear);
    };
  }, [venue.id]);

  const go = (url: string) => void phone.url(url).catch(() => say(t('failed'), { urgent: true }));
  const maps = page ? { name: t('openMaps'), onPress: () => go(page) } : undefined;
  return (
    <div className="l-sheet l-googlesheet">
      <SheetHead title={t('title')} sub={venue.name} />
      {silent && !height ? <div role="status"><Empty icon="star" title={t('silent')} {...(maps && { next: maps })}>{t('silentText')}</Empty></div> : (
        <>
          <p className="l-googlesheet-whose">{t('whose')}</p>
          {height ? null : <Wait blocks={[0.6, 2, 1.4]} />}
          {card ? (
            <iframe
              ref={frame}
              title={t('title')}
              src={GOOGLE_PAGE}
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
              // The key goes only to our own page: a message has an address.
              onLoad={() => frame.current?.contentWindow?.postMessage({ [WORD]: 'show', ...card, locale, dark: look() === 'dark' }, GOOGLE_HOST)}
              data-here={height ? '' : undefined}
              style={{ height }}
            />
          ) : null}
          {maps && height ? <Button look="soft" icon="out" onPress={maps.onPress}>{maps.name}</Button> : null}
        </>
      )}
      <p className="l-googlesheet-law"><TextButton onPress={() => go(TERMS)}>{t('terms')}</TextButton><TextButton onPress={() => go(PRIVACY)}>{t('privacy')}</TextButton></p>
    </div>
  );
}

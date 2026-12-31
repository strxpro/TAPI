/** Every photo of one conversation, the newest first, month by month. A touch opens it; from there one step back to the place where it was sent. */
import { useMemo, useState } from 'react';
import type { Id, TalkPhoto } from '../../api/contract';
import { usePages, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Empty, feel, Icon, Photo, Wait } from '../../kit';
import { router } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { copy } from './copy';
import { showIn } from './jump';
import { firstName, hueOf, Trouble, Twarz } from './parts';
import { Viewer } from './Viewer';
import './talk.css';

export default function Gallery({ params: { talkId }, entryKey, active }: ScreenProps<'guest.talk-photos'>) {
  const t = useT(copy);
  const f = useFormat();
  const talk = useQuery('talks.get', { talkId }, { pollMs: false }).data;
  const all = usePages('talks.photos', { talkId }, { ...(active ? {} : { pollMs: false }) });
  const [shown, setShown] = useState<Id | null>(null);
  useLight(entryKey, talk ? hueOf(talk.theme) : null);
  const photos = all.data?.items ?? [];
  const months = useMemo(() => {
    const out: { key: string; photos: TalkPhoto[] }[] = [];
    for (const photo of photos) {
      const key = photo.at.slice(0, 7);
      if (out.at(-1)?.key === key) out.at(-1)?.photos.push(photo);
      else out.push({ key, photos: [photo] });
    }
    return out;
  }, [photos]);
  const oldFirst = useMemo(() => [...photos].reverse(), [photos]);
  const there = (messageId: Id) => {
    setShown(null);
    showIn(talkId, messageId);
    // Back over „about” to the conversation itself.
    router.pop(router.nav.stacks[router.nav.tabs.guest].at(-2)?.name === 'guest.talk-about' ? 2 : 1);
  };
  return (
    <div className="t-room" {...(talk && barwa(hueOf(talk.theme)))}>
      <section className="k-screen t-page">
        <div className="t-page-view" data-scroller="">
          <header className="t-head"><button type="button" className="t-circle" data-press="" aria-label={t('back')} onClick={() => { feel('dotyk'); void router.back(); }}><Icon name="back" size={21} weight={2.5} /></button><h1 className="t-title"><strong>{t('gallery')}</strong>{talk ? <small><span>{talk.name}</span></small> : null}</h1></header>
          {all.status === 'loading' ? <Wait blocks={[0.2, 1, 1]} /> : all.status === 'error' ? <Trouble error={all.error} onAgain={() => void all.refetch()} /> : !photos.length ? <Empty icon="image" title={t('noPhotos')}>{t('noPhotosText')}</Empty> : (
            months.map(({ key, photos: some }) => (
              <section key={key} className="t-month">
                <h2 className="t-h">{new Intl.DateTimeFormat(f.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${key}-15T12:00:00Z`))}</h2>
                <div>
                  {some.map((one, i) => (
                    <button key={one.messageId} type="button" data-press="" data-big={i % 7 === 0 || undefined} aria-label={t('photoFrom', { name: one.me ? t('you') : firstName(one.author.name || t('someone')) })} onClick={() => { feel('rosnie'); setShown(one.messageId); }}>
                      <Photo photo={one.photo} radius={0} style={{ width: '100%', height: '100%' }} /><Twarz who={one.author} size={24} rim />
                    </button>
                  ))}
                </div>
              </section>
            ))
          )}
          {all.hasMore ? <button type="button" className="t-morebtn" data-press="" disabled={all.loadingMore} onClick={() => { feel('dotyk'); void all.loadMore(); }}>{t('older')}<Icon name="down" size={16} weight={2.4} /></button> : null}
        </div>
        {shown ? <Viewer entryKey={entryKey} photos={oldFirst} start={shown} onClose={() => setShown(null)} onShow={there} /> : null}
      </section>
    </div>
  );
}

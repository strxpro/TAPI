/**
 * A day in three takes: morning, day, evening. The windows fill with what the venue has really put out today, and the one whose
 * hour it is now asks for its film. A hint, not a duty: one story is enough.
 */
import { data, useQuery } from '../../api';
import type { BizStory, Id } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon, Photo } from '../../kit';
import { sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { useBiz } from '../lokal/common';
import { copy } from './copy';

const TAKES = [{ id: 'morning', from: 4 }, { id: 'midday', from: 11 }, { id: 'evening', from: 17 }] as const;

export function DayTakes({ venueId, onRecord, busy }: { venueId: Id; onRecord(): void; busy: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const { venue } = useBiz();
  const list = useQuery('biz.stories.list', { venueId }, { enabled: venueId !== '' });
  if (list.status !== 'ready' || !venue) return null;
  /** The day of the venue begins at four: a club still films its evening at two. */
  const read = (at: string | number) => {
    const moved = new Date((typeof at === 'number' ? at : Date.parse(at)) - 4 * 3_600_000);
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: venue.timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(moved);
    const of = (type: string) => parts.find((one) => one.type === type)?.value ?? '';
    return { day: `${of('year')}-${of('month')}-${of('day')}`, hour: Number(of('hour')) + 4 };
  };
  const takeOf = (hour: number) => TAKES.findLastIndex(({ from }) => hour >= from);
  const now = read(data.serverNow());
  const today = list.data.filter(({ live, publishedAt }) => live && read(publishedAt).day === now.day);
  return (
    <div className="r-day">
      {TAKES.map(({ id }, i) => {
        const story: BizStory | undefined = today.find(({ publishedAt }) => takeOf(read(publishedAt).hour) === i);
        const turn = i === takeOf(now.hour);
        const words = <span>{t(id)}<small>{story ? f.time(story.publishedAt, { timeZone: venue.timezone }) : turn ? t('nowTake') : ''}</small></span>;
        if (story) {
          return (
            <button key={id} type="button" className="r-take" data-press="" {...barwa(venue)} aria-label={`${t(id)}: ${t('story')}`} onClick={() => { feel('dotyk'); sheets.open('biz-story', { storyId: story.id }); }}>
              <i>{story.photo ? <Photo photo={story.photo} /> : null}</i>{words}
            </button>
          );
        }
        return turn ? (
          <button key={id} type="button" className="r-take" data-turn="" data-press="" disabled={busy} aria-label={`${t(id)}: ${t('record')}`} onClick={() => { feel('dotyk'); onRecord(); }}>
            <i><Icon name="film" size={24} weight={2.2} /></i>{words}
          </button>
        ) : <div key={id} className="r-take" data-empty=""><i />{words}</div>;
      })}
    </div>
  );
}

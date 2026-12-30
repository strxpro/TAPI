import { data, useMutation, useSession } from '../../api';
import type { InterestId } from '../../api/contract';
import { INTERESTS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Block, feel, Line, Text, Word, type PlaceTone } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Room, sayWhy, useWish } from '../ustawienia/parts';
import { copy } from './copy';

/** Lines of the wall. Words of one line fit side by side in all three languages. */
const WALL: readonly (readonly [InterestId, PlaceTone])[][] = [
  [['coffee', 'pink'], ['breakfast', 'lemon']],
  [['dinner', 'amber'], ['street_food', 'lime'], ['sweets', 'sky']],
  [['live_music', 'indigo'], ['clubs', 'wine']],
  [['art', 'teal'], ['cinema', 'pink'], ['markets', 'amber']],
  [['books', 'forest'], ['vinyl', 'indigo']],
];

export default function Interests(_: ScreenProps<'guest.interests'>) {
  const t = useT(copy);
  const f = useFormat();
  const me = useSession()?.me;
  const update = useMutation('profile.update');
  const [mine, wish] = useWish<InterestId[]>(me?.interests ?? [], async (interests) => {
    const done = await update.run({ interests });
    if (!done.ok) sayWhy(done.error);
    // The order of places in „Miasto” comes from the server and depends on this.
    else data.refreshAll();
    return done.ok;
  });
  const flip = (id: InterestId) => {
    const on = mine.includes(id);
    feel(on ? 'cofnij' : 'zatrzask');
    wish(on ? mine.filter((one) => one !== id) : [...mine, id]);
  };
  return (
    <Room min={620} left={t('likes')} onClose={() => router.back()}>
      {WALL.map((line, row) => (
        <Line key={row} grow={1 + 0.35 * line.filter(([id]) => mine.includes(id)).length}>
          {line.map(([id, tone]) => {
            const on = mine.includes(id);
            return (
              <Block key={id} role="checkbox" checked={on} label={f.pick(INTERESTS[id].name)} tone={on ? tone : 'block'} grow={on ? 1.9 : 1} tempo="choose" pad={on ? '14px 18px' : '14px 12px'} onPress={() => flip(id)}>
                <Word align="middle" valign="middle" max={on ? 140 : 100} {...(!on && { maxSize: 40 })}>{f.pick(INTERESTS[id].name)}</Word>
              </Block>
            );
          })}
        </Line>
      ))}
      <Text kind="small" align="middle" style={{ flex: 'none', padding: '8px 16px 4px' }}>{mine.length ? t('likesSome', { count: mine.length }) : t('likesNone')}</Text>
    </Room>
  );
}

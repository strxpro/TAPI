import { useRef } from 'react';
import { data, usePages } from '../../api';
import type { Broadcast } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Count, Empty, Item, List, Screen, Stack, Text, Wait, Word } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { More, Trouble } from '../ludzie/shared';
import { copy } from './copy';

const back = () => router.back();

/** What waits comes first and big, because it can still be stopped. Then the last result, then the rest. */
export default function Broadcasts({ entryKey }: ScreenProps<'admin.broadcasts'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const pages = usePages('admin.broadcast.list', { limit: 30 });
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const items = pages.data?.items ?? [];
  const waiting = items.filter(({ status }) => status === 'scheduled' || status === 'sending');
  const last = items.find(({ status }) => status === 'sent');
  const rest = items.filter((one) => !waiting.includes(one) && one !== last);
  const open = (one: Broadcast) => () => void sheets.open('send-one', { broadcastId: one.id });
  const now = data.serverNow();
  if (pages.status === 'loading') return <Screen onClose={back} left={t('past')}><Wait blocks={[1.6, 1, 1, 1]} /></Screen>;
  if (pages.status === 'error') return <Screen onClose={back} left={t('past')}><Trouble error={pages.error} onAgain={pages.refetch} /></Screen>;
  if (!items.length) return <Screen onClose={back} left={t('past')}><Stack><Empty title={t('none')} next={{ name: t('first'), onPress: () => router.select('admin.send') }}>{t('noneBody')}</Empty></Stack></Screen>;
  return (
    <Screen scroll scrollRef={box} onClose={back} left={t('past')}>
      {waiting.map((one) => (
        <Block key={one.id} tone="action" height={190} pad="20px 24px 18px" onPress={open(one)} label={`${words.broadcast[one.status]}: ${f.pick(one.title)}`}>
          <Word valign="middle" style={{ marginBottom: 8 }}>{f.pick(one.title)}</Word>
          <Text kind="small">{t('willGo', { when: f.moment(one.sendAt, { now }) })}</Text>
        </Block>
      ))}
      {last ? (
        <Block tone="number" height={items.length === 1 ? 460 : 300} pad="22px 24px 18px" onPress={open(last)} label={`${f.pick(last.title)}. ${t('openedOf', { count: last.people, opened: last.opened })}`}>
          <Count value={last.opened} valign="middle" style={{ marginBottom: 8 }} />
          <Text kind="small">{t('openedOf', { count: last.people, opened: last.opened })}</Text>
          <Text kind="sub" lines={2} style={{ marginTop: 6 }}>{f.pick(last.title)}</Text>
        </Block>
      ) : null}
      {rest.length ? (
        <List tone="card" title={t('history')}>
          {rest.map((one) => (
            <Item key={one.id} onPress={open(one)} sub={`${words.broadcast[one.status]}, ${f.moment(one.sendAt, { now })}`} end={one.status === 'sent' ? `${one.opened}/${one.people}` : undefined}>{f.pick(one.title)}</Item>
          ))}
        </List>
      ) : null}
      <More pages={pages} />
    </Screen>
  );
}

import { useRef } from 'react';
import { data, usePages } from '../../api';
import type { Broadcast } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Count, Empty, Item, List, Screen, SectionHead, Text, Wait, Word } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { More, Trouble } from '../ludzie/shared';
import { Title } from '../parts';
import { copy } from './copy';
import './send.css';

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
  const head = <Title>{t('past')}</Title>;
  if (pages.status === 'loading') return <Screen onClose={back}>{head}<Wait blocks={[1.6, 1, 1, 1]} /></Screen>;
  if (pages.status === 'error') return <Screen onClose={back}>{head}<Trouble error={pages.error} onAgain={pages.refetch} height={330} /></Screen>;
  if (!items.length) return <Screen onClose={back}>{head}<Empty title={t('none')} next={{ name: t('first'), onPress: () => router.select('admin.send') }}>{t('noneBody')}</Empty></Screen>;
  return (
    <Screen scroll scrollRef={box} onClose={back}>
      {head}
      {waiting.map((one) => (
        <Block key={one.id} onPress={open(one)} label={`${words.broadcast[one.status]}: ${f.pick(one.title)}`}>
          <p className="k-eyebrow" data-acc=""><i className="k-live ws-live" />{t('willGo', { when: f.moment(one.sendAt, { now }) })}</p>
          <Word heading={2}>{f.pick(one.title)}</Word>
        </Block>
      ))}
      {last ? (
        <Block onPress={open(last)} label={`${f.pick(last.title)}. ${t('openedOf', { count: last.people, opened: last.opened })}`}>
          <p className="k-eyebrow">{`${t('lastOne')} · ${f.moment(last.sendAt, { now })}`}</p>
          <div className="ws-opened"><Count value={last.opened} /><span>{t('openedShort', { count: last.people })}</span></div>
          <i className="ws-share" aria-hidden="true"><i style={{ transform: `scaleX(${last.people ? last.opened / last.people : 0})` }} /></i>
          <Text kind="body" lines={2}>{f.pick(last.title)}</Text>
        </Block>
      ) : null}
      {rest.length ? (
        <>
          <SectionHead>{t('history')}</SectionHead>
          <List label={t('history')}>
            {rest.map((one) => (
              <Item key={one.id} onPress={open(one)} sub={`${words.broadcast[one.status]}, ${f.moment(one.sendAt, { now })}`} end={one.status === 'sent' ? `${one.opened}/${one.people}` : undefined}>{f.pick(one.title)}</Item>
            ))}
          </List>
        </>
      ) : null}
      <More pages={pages} />
    </Screen>
  );
}

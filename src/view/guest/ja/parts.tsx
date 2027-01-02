/** What the rooms of „Profil” share. */
import { useRef, useState, type ReactNode } from 'react';
import { useMutation, useSession, type ApiError } from '../../api';
import type { Me, Photo as PhotoData, Session } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, Nazwa, Offline, Photo, pinPath, PodpisLokalu, Problem, say, Screen, Wait, ZnakLokalu, type IconName } from '../../kit';
import { gate, router, useScroll } from '../../shell/app';
import type { CardProps } from '../../shell/cards';
import type { GateReason } from '../../shell/sheets';
import { barwa, type Barwa } from '../../theme';
import { DANGER, Group, Pinned, Row, sayWhy } from '../ustawienia/parts';
import { copy } from './copy';
import './ja.css';

type Place = Parameters<typeof PodpisLokalu>[0]['venue'];

/** A place looks like itself: its photograph in a pin with its sign, or the sign alone. Things stand only for what can be had. */
export const Miejsce = ({ venue, size, dim }: { venue: Place & { id: string; cover?: PhotoData | null }; size: number; dim?: boolean }) => (
  <span className="me-place" data-dim={dim || undefined} {...barwa(venue)}>
    <span style={{ width: size, height: (size * 23) / 22, clipPath: `path('${pinPath(size)}')` }}>{venue.cover ? <Photo photo={venue.cover} /> : <ZnakLokalu venue={venue} size={Math.round(size * 0.66)} />}</span>
    {venue.cover ? <ZnakLokalu venue={venue} size={Math.round(size * 0.42)} rim /> : null}
  </span>
);

/** The sign and the name of a place in the second line of a row. */
export const Who = ({ venue, note }: { venue: Place; note?: string | null }) => (
  <span className="me-who"><ZnakLokalu venue={venue} size={24} /><span>{venue.name}{note ? <em>{note}</em> : null}</span></span>
);

/** Waiting, no network, or a failure, in one place for all the lists. */
export function Trouble({ list, rows = 3 }: { list: { status: 'loading' | 'error' | 'ready'; error: ApiError | null; refetch(): void }; rows?: number }) {
  const t = useT(copy);
  if (list.status === 'loading') return <Wait rows={rows} />;
  return list.error?.code === 'offline' ? <Offline onAgain={list.refetch} /> : <Problem title={t('savedFailed')} onAgain={list.refetch}>{t('again')}</Problem>;
}

/** The news that the account is on its way out. */
export function Going({ deletion }: { deletion: NonNullable<Me['deletion']> }) {
  const t = useT(copy);
  const f = useFormat();
  const { done } = glossary[useLocale()];
  const keep = useMutation('account.keep');
  const stay = async () => {
    const answer = await keep.run({});
    if (!answer.ok) {
      if (answer.error?.code !== 'conflict') return sayWhy(answer.error);
      feel('odmowa');
      say(t('tooLate'), { urgent: true });
      return;
    }
    feel('zgoda');
    say(done.accountKept);
  };
  return (
    <section className="me-going" {...barwa(DANGER)}>
      <h2>{t('goneBy', { date: f.date(deletion.dueAt) })}</h2>
      <p>{t('goneText')}</p>
      <Button size="small" busy={keep.busy} onPress={() => void stay()}>{t('keep')}</Button>
    </section>
  );
}

/** Somebody without an account, with new terms or with a block: one sentence and one way out. */
export function Outside({ session, title, text, reason = 'account' }: { session: Session; title?: string; text?: string; reason?: GateReason }) {
  const t = useT(copy);
  const { me } = session;
  const blocked = me?.blocked;
  const [name, why, next] = blocked ? [t('blocked'), blocked.text || t('blockedText'), t('write')]
    : !me ? [title ?? t('strangerTitle'), text ?? t('strangerText'), t('open')]
    : me.name ? [t('newTerms'), t('newTermsText'), t('read')]
    : [t('startTitle'), t('startText'), t('finish')];
  return (
    <section className="me-out">
      <h2>{name}</h2>
      <p>{why}</p>
      <Button arrow={!blocked} onPress={() => (blocked ? router.push('guest.help') : void gate.ask(reason))}>{next}</Button>
      {blocked ? <Group><Row icon="user" onPress={(press) => router.push('guest.account', {}, press)}>{t('yourAccount')}</Row></Group> : null}
      {me ? null : <small>{t('already')}</small>}
    </section>
  );
}

/** A row that unfolds what it holds right under it, so nothing has to be gone back from. */
export function Fold({ title, icon, hue, value, children }: { title: string; icon: IconName; hue: Barwa; value?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="me-fold" data-open={open || undefined}>
      <button type="button" className="u-row" data-press="" aria-expanded={open} onClick={() => { feel('klocek'); setOpen(!open); }}>
        <Pinned icon={icon} hue={hue} />
        <span className="u-row-main"><b>{title}</b></span>
        {value ? <span className="u-row-value">{value}</span> : null}
        <Icon name="down" size={20} weight={2.4} className="u-row-next" />
      </button>
      {open ? <div className="k-quick">{children}</div> : null}
    </div>
  );
}

/** A room of „Profil” as a screen of its own, for links, messages and the search. */
export function RoomScreen({ entryKey, active, title, children }: { entryKey: string; active: boolean; title: string; children(props: CardProps): ReactNode }) {
  const session = useSession();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  return (
    <Screen scroll scrollRef={box} onClose={() => void router.back()} left={<Nazwa as="h1" max={40} lines={1} height={48}>{title}</Nazwa>}>
      {session ? children({ session, active, close: () => void router.back() }) : <Wait rows={4} />}
    </Screen>
  );
}

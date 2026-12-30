/** „Nie wiem”: names run through the block, slower and slower, and it lands on one open place. */
import { useEffect, useRef, useState } from 'react';
import type { LatLng, VenueCard } from '../../api/contract';
import { describeError, useAsk } from '../../api';
import { Block, feel, Photo, say, Stack, Text, toneFor, Word, type BlockHandle } from '../../kit';
import { calm } from '../../motion';
import { useLocale, useT } from '../../i18n/core';
import { copy } from './copy';
import { usePlaceWords } from './hours';
import { openVenue } from './Places';

interface Props {
  /** What is known already: names to run through, and who opens first when all is shut. */
  venues: readonly VenueCard[];
  /** On the screen already: drawing one of them would tell nothing new. */
  beside: readonly VenueCard[];
  near: LatLng | undefined;
  active: boolean;
  rolling: boolean;
  onRolling(on: boolean): void;
  grow: number;
}

/** The first pause between two names and the last one; twelve names in a little over a second. */
const FAST = 46;
const SLOW = 210;
const NAMES = 12;

type State = { step: 'idle' } | { step: 'spin'; venue: VenueCard | null } | { step: 'landed'; venue: VenueCard; shut: boolean };

const first = (venues: readonly VenueCard[]): VenueCard | undefined =>
  venues.filter((venue) => !venue.open.open && venue.open.opensAt).sort((a, b) => ((a.open.opensAt ?? '') < (b.open.opensAt ?? '') ? -1 : 1))[0];

export function Surprise({ venues, beside, near, active, rolling, onRolling, grow }: Props) {
  const t = useT(copy);
  const locale = useLocale();
  const words = usePlaceWords();
  const ask = useAsk('venues.surprise');
  const [state, setState] = useState<State>({ step: 'idle' });
  const block = useRef<BlockHandle>(null);
  const had = useRef<string[]>([]);
  const run = useRef(0);

  // Leaving the handful puts everything back; a running draw is forgotten.
  useEffect(() => {
    if (active && rolling) return;
    if (!active) run.current++;
    if (!rolling) setState({ step: 'idle' });
  }, [active, rolling]);
  useEffect(() => () => void run.current++, []);

  const roll = async () => {
    if (state.step === 'spin') return;
    const mine = ++run.current;
    const here = () => run.current === mine;
    onRolling(true);
    const crowd = venues.filter((venue) => venue.open.open);
    setState({ step: 'spin', venue: crowd[0] ?? null });

    const draw = async (): Promise<VenueCard | null | undefined> => {
      const fresh = await ask.run({ ...(near && { near }), notIds: [...had.current, ...beside.map(({ id }) => id)] });
      if (fresh.ok && fresh.value) return fresh.value;
      const once = await ask.run({ ...(near && { near }), notIds: had.current });
      if (!once.ok) {
        if (here()) say(describeError(once.error, locale).title);
        return undefined;
      }
      if (once.value || !had.current.length) return once.value;
      had.current = [];
      if (here()) say(t('allSeen'));
      const again = await ask.run({ ...(near && { near }) });
      return again.ok ? again.value : undefined;
    };
    const answer = draw();
    if (!calm() && crowd.length > 1) {
      for (let i = 1; i <= NAMES; i++) {
        await new Promise((done) => setTimeout(done, FAST + (SLOW - FAST) * (i / NAMES) ** 2.4));
        if (!here()) return;
        feel('przeskok');
        const venue = crowd[i % crowd.length];
        if (venue) setState({ step: 'spin', venue });
      }
    }
    const drawn = await answer;
    if (!here()) return;
    if (drawn === undefined) {
      setState({ step: 'idle' });
      return onRolling(false);
    }
    const venue = drawn ?? first(venues);
    if (!venue) {
      setState({ step: 'idle' });
      onRolling(false);
      return void say(t('nightTitle'));
    }
    if (drawn) had.current = [...had.current, drawn.id];
    feel('zatrzask');
    block.current?.hit(140, 140, 140, 140);
    setState({ step: 'landed', venue, shut: drawn === null });
  };

  if (state.step === 'idle')
    return <Block grow={grow} onPress={() => void roll()}><Word align="middle" valign="middle">{t('dunno')}</Word></Block>;
  const { venue } = state;
  const landed = state.step === 'landed';
  return (
    <Stack grow={3}>
      <Block
        ref={block}
        grow={3.2}
        tone={venue ? toneFor(venue.id) : 'block'}
        pad="16px 18px 18px"
        {...(landed && venue ? { morph: `roll-${venue.id}`, onPress: openVenue(venue.id), label: `${venue.name}, ${words(venue).line}` } : {})}
        data={{ 'data-roll': state.step }}
      >
        <Word align="middle" valign="middle">{venue?.name ?? t('dunno')}</Word>
        {landed && venue?.cover ? <Photo photo={venue.cover} radius={30} grow={1.5} style={{ margin: '8px -8px 10px' }} /> : null}
        {landed && venue ? <Text kind="small" align="middle">{state.shut ? `${t('nightTitle')}. ${words(venue).line}` : words(venue).line}</Text> : null}
      </Block>
      {landed ? <Block grow={1} onPress={() => void roll()}><Word align="middle" valign="middle">{t('another')}</Word></Block> : null}
    </Stack>
  );
}

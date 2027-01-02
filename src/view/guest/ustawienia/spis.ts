/**
 * Every setting by name, for the search:
 *
 *   const found = useSettings().filter(({ name, words }) => plain(`${name} ${words}`).includes(plain(q)));
 *   <Wiersz … onPress={(press) => one.open(press)}>{one.name}</Wiersz>
 *
 * A setting that lives in the panel opens it there and scrolls to its block.
 */
import { useEffect, type RefObject } from 'react';
import { useSession } from '../../api';
import { useT } from '../../i18n/core';
import { type IconName, type Press } from '../../kit';
import { openPanel, router, sheets } from '../../shell/app';
import { copy, search } from './copy';
import { useStanding, type Part } from './parts';

export interface Setting { id: string; name: string; /** Other words people look for it by. */ words: string; icon: IconName; hue: number; open(press: Press): void }

let way: Part | null = null;
const show = (part: Part) => () => {
  way = part;
  openPanel('settings');
};

/** The block somebody looked for comes to the top once the page has grown. */
export function useWay(page: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const block = way && page.current?.querySelector(`[data-part=${way}]`);
    way = null;
    block?.scrollIntoView({ block: 'start' });
  }, [page]);
}

export function useSettings(): Setting[] {
  const t = useT(copy);
  const w = useT(search);
  const session = useSession();
  const ready = useStanding() === 'ready';
  const push = (name: 'guest.privacy' | 'guest.account' | 'guest.help' | 'guest.feel' | 'guest.interests' | 'guest.profile') => (press: Press) => router.push(name, {}, press);
  return [
    { id: 'looks', name: t('looks'), words: w('looks'), icon: 'moon', hue: 91, open: show('looks') },
    { id: 'language', name: t('language'), words: w('language'), icon: 'globe', hue: 203, open: show('language') },
    { id: 'town', name: t('town'), words: w('town'), icon: 'pin', hue: 37, open: () => void sheets.open('town', {}) },
    { id: 'privacy', name: t('whoSees'), words: `${t('privacy')} ${w('privacy')}`, icon: 'eye', hue: 293, open: push('guest.privacy') },
    { id: 'feel', name: t('feel'), words: `${t('haptics')} ${t('sounds')}`, icon: 'music', hue: 62, open: show('feel') },
    { id: 'help', name: t('help'), words: w('help'), icon: 'info', hue: 232, open: push('guest.help') },
    ...(ready ? [
      { id: 'notify', name: t('notify'), words: w('notify'), icon: 'bell', hue: 325, open: show('notify') },
      { id: 'profile', name: t('yours'), words: t('yoursText'), icon: 'user', hue: 5, open: push('guest.profile') },
      { id: 'interests', name: t('likes'), words: w('likesWords'), icon: 'spark', hue: 325, open: push('guest.interests') },
    ] satisfies Setting[] : []),
    ...(session?.me ? [
      { id: 'account', name: t('accountRow'), words: t('accountRowText'), icon: 'lock', hue: 203, open: push('guest.account') },
      { id: 'out', name: t('signOut'), words: w('out'), icon: 'out', hue: 62, open: () => sheets.open('sign-out') },
      { id: 'erase', name: t('deleteAccount'), words: w('erase'), icon: 'trash', hue: 24, open: () => sheets.open('erase') },
    ] satisfies Setting[] : []),
  ];
}

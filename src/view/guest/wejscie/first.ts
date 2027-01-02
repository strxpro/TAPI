/**
 * The guide shows four things. Everything else says what it is by itself: one sentence, once, when somebody new comes there for the
 * first time. Phones that knew TAPI before are not told what they know.
 */
import { storage } from '../../feel/bridge';
import { defineCopy, tOf } from '../../i18n/core';
import { say } from '../../kit';
import { router } from '../../shell/app';
import { screenOn } from '../../shell/router';

const copy = defineCopy({
  pl: {
    map: 'Na mapie są też miejsca, których jeszcze nie znasz. Zbliż telefon przy kasie, a je odkryjesz.',
    capsule: 'Do kapsuły wrzucacie zdjęcia i słowa, a otwieracie ją razem w wybranym dniu.',
    plan: 'Powiedz, na co masz ochotę, a ułożymy Ci dzień. Każde miejsce możesz wymienić.',
    rewards: 'Punkty dostajesz za wizyty i wymieniasz je na nagrody w lokalach.',
    groups: 'W grupach znajdziesz ludzi, którzy lubią to samo co Ty.',
    postcard: 'Pocztówka zbiera miejsca z jednego dnia. Możesz ją wysłać znajomym.',
    moment: 'Chwilę widzą Twoi znajomi, a po 24 godzinach znika.',
  },
  en: {
    map: 'The map also has places you don’t know yet. Hold your phone at the till to discover them.',
    capsule: 'You all put photos and words into a capsule, and open it together on the day you choose.',
    plan: 'Say what you feel like and we’ll put your day together. You can swap any place.',
    rewards: 'You get points for visits and swap them for rewards at venues.',
    groups: 'In groups you’ll find people who like the same things.',
    postcard: 'A postcard gathers the places of one day. You can send it to friends.',
    moment: 'Your friends see a moment, and after 24 hours it’s gone.',
  },
  it: {
    map: 'Sulla mappa ci sono anche posti che non conosci ancora. Avvicina il telefono alla cassa per scoprirli.',
    capsule: 'Nella capsula mettete foto e parole, e la aprite insieme nel giorno che scegliete.',
    plan: 'Dicci di cosa hai voglia e ti componiamo la giornata. Ogni posto si può cambiare.',
    rewards: 'Prendi punti per le visite e li scambi con premi nei locali.',
    groups: 'Nei gruppi trovi persone a cui piacciono le stesse cose.',
    postcard: 'La cartolina raccoglie i posti di una giornata. Puoi mandarla agli amici.',
    moment: 'I tuoi amici vedono il momento, e dopo 24 ore sparisce.',
  },
});
type About = 'map' | 'capsule' | 'plan' | 'rewards' | 'groups' | 'postcard' | 'moment';
const WHERE: Record<string, About> = {
  'guest.map': 'map', 'guest.capsules': 'capsule', 'guest.capsule-new': 'capsule', 'guest.planner': 'plan', 'guest.draft': 'plan', 'guest.coupons': 'rewards', 'guest.points': 'rewards', 'guest.shop': 'rewards',
  'guest.groups': 'groups', 'guest.postcard': 'postcard', 'guest.moment-new': 'moment',
};
/** What has been said on this phone already. Missing: this phone knew TAPI before. */
const KEY = 'guest.first';
/** The screen stands and has been looked at for a moment, ms. */
const AFTER_MS = 900;

/** The greeting is being shown: this is somebody new. */
export const beginFirst = (): void => { if (storage.get(KEY) === null) void storage.set(KEY, '-').catch(() => {}); };

let started = false;
export function startFirst(): void {
  if (started) return;
  started = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let here = '';
  const look = () => {
    const { name } = screenOn(router.nav);
    if (name === here) return;
    here = name;
    clearTimeout(timer);
    const about = WHERE[name];
    const said = about && storage.get(KEY)?.split(' ');
    if (!about || !said || said.includes(about)) return;
    timer = setTimeout(() => {
      if (document.querySelector('.ws')) return;
      void storage.set(KEY, [...said, about].join(' ')).catch(() => {});
      say(tOf(copy)(about), { at: 'top' });
    }, AFTER_MS);
  };
  router.subscribe(look);
  look();
}

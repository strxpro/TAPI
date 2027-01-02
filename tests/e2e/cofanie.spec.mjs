/**
 * Point 71: on every screen opened from another one a finger that goes to the right, from any place, pushes the screen
 * aside and leads back. Every deep route of the app in real touches; a new one is found by itself.
 */
import { check, enter, expect, place } from './journeys/lib.mjs';
import { free, paramsOf, real, ROUTES, WORLDS } from './journeys/places.mjs';

const TABS = /^(guest\.(city|map|tap|crew|me)|biz\.(today|bookings|redeem|offers|venue)|admin\.(queue|venues|send|people|business))$/;
/**
 * What has the whole glass for a hand of its own, and why:
 * stories and moments go from one to the next under the finger, photographs too, the stamp is a moment that ends by itself,
 * the guide is a map, and two are doors that close by themselves.
 */
const OWN_HAND = ['guest.stories', 'guest.moment', 'guest.moments-here', 'guest.photos', 'guest.stamp', 'guest.guide', 'guest.talk-join', 'guest.invite'];
/** What goes sideways under a finger by itself and is in the middle of its way: a knob, a wheel, a dial, balls, a ruler, a chart, a card that turns over. */
const HANDS = '.plan-stop, .od-knob, .kule, .su-cols, .st-reel, .ka-press, .bp-dial, [data-own-drag], .pz-body, .po-tile';
/** Beside the edge, in the middle, at the thumb; the last one is for the screens that are all hands. */
const POINTS = [[40, 330], [150, 430], [230, 620]];
const SPARE = [[200, 170], [60, 700]];
const EDGE = [12, 430];

const held = (h) => h.page.evaluate(() => globalThis.__shell.router.snapshot().transition?.phase === 'hold');
const still = (h) => h.page.evaluate(() => [...document.querySelectorAll('.layer')].filter((one) => one.style.transform || one.style.opacity || one.hasAttribute('data-aside')).length);
/** Who keeps the finger there, for the message of a failed test. */
const under = (h, [x, y]) => h.page.evaluate(([a, b]) => { let at = document.elementFromPoint(a, b); const way = []; while (at && !at.matches('.layer') && way.length < 6) { way.push(`${at.tagName.toLowerCase()}.${String(at.getAttribute('class')).split(' ')[0]}`); at = at.parentElement; } return way.join(' < '); }, [x, y]);

/** A test has 90 seconds, so the screens of a world are shared among a few. */
const AT_ONCE = 14;
const deep = (world) => Object.keys(ROUTES).filter((name) => name.startsWith(`${world}.`) && !TABS.test(name) && !OWN_HAND.includes(name));
const SHARES = WORLDS.flatMap((world) => Array.from({ length: Math.ceil(deep(world).length / AT_ONCE) }, (_, i) => [world, i + 1, deep(world).slice(i * AT_ONCE, (i + 1) * AT_ONCE)]));

for (const [world, part, names] of SHARES) {
  check(`palec w prawo cofa z każdego ekranu (${world} ${part})`, { world: 'guest' }, async (h) => {
    const it = await real(h);
    if (world !== 'guest') await enter(h, world);
    const home = await place(h);
    const bad = [];
    for (const name of names) {
      const params = paramsOf(it)[name] ?? (free(ROUTES[name]) ? {} : null);
      if (!params) continue;
      await h.page.evaluate(([to, what]) => globalThis.__shell.router.push(to, what, { animate: false }), [name, params]);
      await h.wait(450);
      if ((await place(h)) !== name) continue;
      const own = (at) => h.page.evaluate(([x, y, hands]) => Boolean(document.elementFromPoint(x, y)?.closest(hands)), [...at, HANDS]);
      const spots = [];
      for (const at of POINTS) if (!(await own(at))) spots.push(at);
      if (!spots.length) for (const at of SPARE) if (!spots.length && !(await own(at))) spots.push(at);
      // All of it is for hands: the edge of the glass is left.
      if (!spots.length) spots.push(EDGE);
      for (const at of spots) {
        const near = await h.finger({ x: at[0], y: at[1] });
        await near.move(70, 3, 70);
        if (!(await held(h))) bad.push(`${name} ${at}: ${await under(h, at)}`);
        await h.wait(90);
        await near.up();
        await h.wait(330);
        if ((await place(h)) !== name) { bad.push(`${name} ${at}: cofnął się za wcześnie`); break; }
      }
      if ((await place(h)) === name && spots[0]) await h.drag({ x: spots[0][0], y: spots[0][1] }, [190, 3], { ms: 120 });
      await h.wait(380);
      if ((await place(h)) !== home) { bad.push(`${name}: nie cofnął, jest ${await place(h)}`); await h.page.evaluate(() => { for (let i = 0; i < 6 && globalThis.__shell.router.nav.stacks[globalThis.__shell.router.tab].length > 1; i++) globalThis.__shell.router.pop(9); }); await h.wait(500); }
      if (await still(h)) bad.push(`${name}: coś zostało po ruchu`);
    }
    expect(bad).toEqual([]);
  });
}

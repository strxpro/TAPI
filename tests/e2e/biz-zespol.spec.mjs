import { expect } from './harness.mjs';
import { ask, button, check, go, press } from './biz-start/phone.mjs';

const V = { venueId: 'v-zorzyk' };
const invite = async (api, demo) => {
  const { code } = await api.call('biz.team.invite', { ...V, role: 'staff' });
  await demo.enter('Ola');
  return code;
};

check('B-ZESPOL-01 zaproszenie: kod, wysłanie, unieważnienie', {}, async (h) => {
  await go(h, 'biz.team');
  await press(h, 'Zaproś osobę do panelu');
  await h.page.getByRole('group', { name: 'Kogo?' }).getByRole('button').first().click();
  await h.wait(900);
  const [made] = (await ask(h, 'biz.team.list', V)).value.invites;
  await expect(h.page.getByRole('img', { name: `Kod do zespołu: ${[...made.code].join(' ')}` })).toBeVisible();
  await press(h, 'Wyślij');
  expect(h.calls('share.text')[0].params).toMatchObject({ url: `https://tapi.app/t/${made.code}` });
  await press(h, 'Unieważnij kod');
  await expect.poll(async () => (await ask(h, 'biz.team.list', V)).value.invites.length).toBe(0);
});

check('B-ZESPOL-01 dołączenie kodem prowadzi na Dziś; zużyty kod mówi, co zrobić', { venue: null, starting: true, before: invite }, async (h) => {
  await press(h, 'Dodaj lokal');
  await press(h, 'Mam kod zespołu');
  await h.page.getByRole('textbox', { name: 'Kod zespołu' }).fill(h.extra.toLowerCase());
  await h.wait(700);
  await press(h, 'Dołącz');
  await expect(button(h, /Zmień lokal, teraz: Zorzyk/)).toBeVisible();
  expect((await ask(h, 'biz.venues.mine')).value[0]).toMatchObject({ id: 'v-zorzyk', role: 'staff', access: 'active' });
});

check('B-ZESPOL-01 stary kod', { venue: null, starting: true, allowErrors: true, before: async (api, demo) => {
  const code = await invite(api, demo);
  await api.call('biz.team.join', { code });
  await demo.enter('Ela');
  return code;
} }, async (h) => {
  await press(h, 'Dodaj lokal');
  await press(h, 'Mam kod zespołu');
  await h.page.getByRole('textbox', { name: 'Kod zespołu' }).fill(h.extra);
  await expect(h.page.getByText('Poproś o nowy.')).toBeVisible();
});

check('B-ZESPOL-02 usunięty w trakcie pracy: jedno zdanie i powrót na mapę', { allowErrors: true, before: async (api, demo) => { const code = await invite(api, demo); await api.call('biz.team.join', { code }); } }, async (h) => {
  await expect(button(h, /Zmień lokal, teraz: Zorzyk/)).toBeVisible();
  const { members } = (await ask(h, 'biz.team.list', V)).value;
  await ask(h, 'biz.team.remove', { ...V, memberId: members.find(({ me }) => me).id });
  await expect(h.page.locator('.k-say')).toContainText('Nie masz już dostępu do tego lokalu', { timeout: 20_000 });
  await expect(h.page.locator('.frame')).toHaveAttribute('data-frame', 'guest', { timeout: 10_000 });
});

check('B-ZESPOL-03 ostatni właściciel nie odejdzie, dopóki nie odda roli', { allowErrors: true }, async (h) => {
  await go(h, 'biz.team');
  await press(h, /Hanka/);
  await h.wait(500);
  await h.hold(h.page.locator('.k-hold-hand').last(), 1400);
  await expect(h.page.getByText('Najpierw daj tę rolę komuś z zespołu.')).toBeVisible();
  await h.emit('back', {});
  await h.wait(700);
  await press(h, /Wit Filiżanka/);
  await h.wait(400);
  await h.page.getByRole('radio', { name: 'Właściciel' }).click();
  await expect(h.page.locator('.k-say')).toContainText('Wit Filiżanka: Właściciel');
  expect((await ask(h, 'biz.team.list', V)).value.members.filter(({ role }) => role === 'owner')).toHaveLength(2);
});

check('B-03 obsługa nie zaprasza i nie zmienia ról', { venue: 'v-ulep' }, async (h) => {
  await go(h, 'biz.team');
  await expect(h.page.getByRole('button', { name: /^Zaproś/ })).toHaveCount(0);
  await press(h, /Hanka/);
  await h.wait(400);
  await expect(h.page.getByRole('radio')).toHaveCount(0);
  await expect(h.page.locator('.k-hold-hand')).toBeVisible();
});

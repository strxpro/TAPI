import { call, enter, expect, faults, onScreen, phone } from './admin-ludzie/admin.mjs';
import { test } from './harness.mjs';

const radio = (h, name) => onScreen(h).getByRole('radio', { name });
/** The part of the page under a heading: its rows, as they read. */
const part = (h, title) => onScreen(h).locator('section', { has: h.page.getByRole('heading', { name: title }) }).last();
const rows = (h, title) => part(h, title).locator('.ap-bars > li').allInnerTexts();
const percent = (some, all) => `${Math.round((some / all) * 100)}%`;

test('[A-KTO-01] „Kto i co” otwiera się z Biznesu, a liczby i zdania zgadzają się z danymi', phone, async (h) => {
  await enter(h, 'admin.business');
  const way = onScreen(h).getByRole('button', { name: /^Kto i co/ });
  await way.scrollIntoViewIfNeeded();
  await h.tap(way);
  await expect.poll(() => h.page.evaluate(() => window.router.screen.name)).toBe('admin.crowd');
  const { heardFrom, likes, use } = await call(h, 'admin.crowd.get');
  const [first] = heardFrom.groups;
  await expect(onScreen(h).getByText(new RegExp(`^Najwięcej osób przychodzi .*: ${percent(first.people, heardFrom.people)}\\.$`))).toBeVisible();
  const shown = await rows(h, 'Skąd przychodzą');
  expect(shown[0]).toContain(percent(first.people, heardFrom.people));
  // A group smaller than five has no number anywhere on the page.
  const small = heardFrom.groups.findIndex(({ people }) => people === null);
  expect(small).toBeGreaterThan(0);
  expect(shown[small]).toMatch(/za mało osób$/);
  expect(shown[small]).not.toMatch(/\d/);
  const liked = part(h, 'Co lubią');
  await expect(liked.locator('.ap-bars > li')).toHaveCount(5);
  await liked.getByRole('button', { name: 'Pokaż wszystko' }).scrollIntoViewIfNeeded();
  await h.tap(liked.getByRole('button', { name: 'Pokaż wszystko' }));
  await expect(liked.locator('.ap-bars > li')).toHaveCount(likes.groups.length);

  await onScreen(h).evaluate((el) => { for (const one of el.querySelectorAll('*')) if (one.scrollTop) one.scrollTop = 0; });
  await h.wait(200);
  await h.tap(radio(h, 'Co robią'));
  const all = use.screens.reduce((sum, { opened }) => sum + (opened ?? 0), 0);
  await expect(onScreen(h).getByText(`Najczęściej otwierają Odkrywaj: ${percent(use.screens[0].opened, all)} wszystkich otwarć.`)).toBeVisible();
  expect((await rows(h, 'Gdzie się zatrzymują')).length).toBe(use.steps.length);
  expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('[A-KTO-02] gdy dane nie przyjdą, ekran mówi to i pozwala spróbować jeszcze raz', phone, async (h) => {
  await enter(h, 'admin.business');
  await faults(h, { 'admin.crowd.get': { code: 'offline', times: 9 } });
  await enter(h, 'admin.crowd');
  const again = onScreen(h).getByRole('button', { name: /jeszcze raz|ponownie/i });
  await expect(again).toBeVisible();
  await faults(h, {});
  await h.tap(again);
  await expect(onScreen(h).getByRole('heading', { name: 'Skąd przychodzą' })).toBeVisible();
});

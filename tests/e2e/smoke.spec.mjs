import { expect, test } from './harness.mjs';

const phones = [
  { name: 'jasny, po polsku', locale: 'pl' },
  { name: 'ciemny, po włosku, z ograniczonym ruchem', locale: 'it', theme: 'dark', reducedMotion: true },
  { name: 'bez sieci', offline: true },
  { name: 'zwykła przeglądarka, bez mostu', native: false },
  { name: 'wolny telefon', cpu: 6 },
];

for (const { name, ...phone } of phones) {
  test(`aplikacja się otwiera: ${name}`, phone, async (h) => {
    await expect(h.page.locator('#root')).toHaveText(/\S/);
  });
}

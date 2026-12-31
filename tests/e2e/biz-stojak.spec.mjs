import decodeQR from 'qr/decode.js';
import { asStaff, at, faults, phoneOf, sideways, takeGalgan } from './biz-liczby/demo.mjs';
import { expect, test } from './harness.mjs';

const ordered = { ...(await phoneOf()), ...at('biz_stands') };
// Without a phone's graphics chip the turning model takes every frame there is: standing still, the page answers.
const fresh = { reducedMotion: true, ...(await phoneOf(takeGalgan)), ...at('biz_stands', 'v-galgan') };
const step = async (patches) => ({
  ...(await phoneOf(async (b) => {
    for (const patch of patches) await b.api.call('admin.stands.update', { orderId: 'so-zorzyk', ...patch });
  })), ...at('biz_stands'),
});
const accepted = await step([{ status: 'accepted' }]);
const shipped = await step([{ status: 'accepted' }, { paid: true }, { status: 'shipped', tracking: 'PL600123' }]);
const staff = { ...(await phoneOf(asStaff)), ...at('biz_stands') };
const screen = (h) => h.page.locator('body');
const openOrder = async (h) => {
  await h.tap('role=button[name^="Zamów stojak"]');
  await h.wait(700);
  await h.tap('role=button[name="Dalej, wybierz swój"]');
  await h.wait(500);
};
/** Reads the QR out of a picture, the way a camera would. */
const read = async (h, url) => {
  const { width, height, data } = await h.page.evaluate(async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width / 2, height: image.height / 2 });
    const pen = canvas.getContext('2d');
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
    let bytes = '';
    for (let i = 0; i < data.length; i += 8192) bytes += String.fromCharCode(...data.subarray(i, i + 8192));
    return { width: canvas.width, height: canvas.height, data: btoa(bytes) };
  }, url);
  return decodeQR({ width, height, data: new Uint8Array(Buffer.from(data, 'base64')) });
};

test('[B-STOJAK-01] zamówienie: suma, brak płatności teraz, potwierdzenie i jedno otwarte naraz', fresh, async (h) => {
  await openOrder(h);
  await h.tap('role=radio[name="3 sztuki"]');
  await expect(screen(h)).toContainText('Nic teraz nie płacisz. Odezwiemy się z fakturą');
  await h.page.fill('[name=postCode]', '31-056');
  await h.tap('role=button[name="Zamawiam"]');
  await expect(h.page.getByRole('group', { name: 'Mamy zamówienie' })).toContainText('3 sztuki, 268 zł');
  await expect(h.page.getByRole('button', { name: /^Zamów stojak/ })).toHaveCount(0);
  await h.restart();
  await expect(h.page.getByRole('group', { name: 'Mamy zamówienie' })).toBeVisible();
});

test('[B-STOJAK-02] odmowa serwera: nic nie udajemy, formularz zostaje', { ...fresh, allowErrors: true }, async (h) => {
  await openOrder(h);
  await h.page.fill('[name=postCode]', '31-056');
  await faults(h, { 'biz.stands.order': { code: 'server' } });
  await h.tap('role=button[name="Zamawiam"]');
  await expect(h.page.getByRole('alert').last()).toBeVisible();
  await expect(h.page.locator('[name=postCode]')).toHaveValue('31-056');
});

test('[B-STOJAK-03] alkohol i za długi napis nie przechodzą, zły kod pocztowy wraca do pola', fresh, async (h) => {
  await openOrder(h);
  await h.page.fill('[name=postCode]', '3105');
  await h.page.fill('[name=caption]', 'Piwo za 5 zł');
  await h.tap('role=button[name="Zamawiam"]');
  await expect(h.page.locator('[name=caption]')).toBeFocused();
  await expect(screen(h)).toContainText('Kod ma postać 31-056');
  await expect(h.page.locator('[name=caption]')).toHaveAttribute('maxlength', '24');
});

test('[B-STOJAK-04] obraz do druku ma w środku prawdziwy link i znaki pod kodem', fresh, async (h) => {
  await h.tap('text=GAGAN777');
  await h.wait(600);
  await h.tap('role=button[name^="Zapisz albo wyślij kod"]');
  await expect.poll(() => h.calls('share.image').length).toBe(1);
  const { params } = h.calls('share.image')[0];
  const picture = params.url ?? params.dataUrl ?? params.base64 ?? params.image ?? params.data;
  expect(typeof picture).toBe('string');
  expect(await read(h, picture.startsWith('data:') ? picture : `data:image/png;base64,${picture}`)).toMatch(/GAGAN777$/);
});

test('[B-STOJAK-05] kod do druku wymienia się po przytrzymaniu, kod ze stojaka nie', fresh, async (h) => {
  await h.tap('text=GAGAN777');
  await h.wait(600);
  await expect(screen(h)).toContainText('Stary przestanie działać od razu.');
  await h.hold(h.page.getByRole('button', { name: /^Wymień kod/ }), 1600);
  await expect(screen(h)).toContainText('Nowy kod działa');
  await expect(h.page.getByText('GAGAN777')).toHaveCount(0);
});

test('[B-STOJAK-05] kodu ze środka stojaka nie da się wymienić', ordered, async (h) => {
  await h.tap('text=ZRZYK222');
  await expect(screen(h)).toContainText('Ten kod jest w środku stojaka');
  await expect(h.page.getByRole('button', { name: /^Wymień kod/ })).toHaveCount(0);
});

test('[B-STOJAK-06] nowe zamówienie można odwołać po pytaniu', ordered, async (h) => {
  await h.page.getByRole('button', { name: 'Odwołaj' }).evaluate((one) => one.scrollIntoView({ block: 'center' }));
  await h.tap('role=button[name="Odwołaj"]');
  await h.tap('role=button[name="Zostaw"]');
  await expect(h.page.getByRole('group', { name: 'Mamy zamówienie' })).toBeVisible();
  await h.tap('role=button[name="Odwołaj"]');
  await h.tap('role=button[name="Tak, odwołaj"]');
  await expect(h.page.getByRole('group', { name: 'Odwołane' })).toBeVisible();
  await expect(h.page.getByRole('button', { name: /^Zamów stojak/ })).toBeVisible();
});

test('[B-STOJAK-06] przyjęte: czekamy na przelew', accepted, async (h) => {
  await expect(h.page.getByRole('group', { name: 'Robimy' })).toContainText('Czekamy na przelew, potem wysyłamy.');
});

test('[B-STOJAK-06] w drodze: numer przesyłki, bez odwoływania', shipped, async (h) => {
  const order = h.page.getByRole('group', { name: 'W drodze' });
  await expect(order).toContainText('PL600123');
  await expect(order.getByRole('button')).toHaveCount(0);
});

test('[B-STOJAK-07] ostatnie stuknięcie przy każdym kodzie', ordered, async (h) => {
  await expect(screen(h)).toContainText(/Ostatnie stuknięcie: |Jeszcze nikt nie stuknął/);
});

test('[B-STOJAK-01] obsługa widzi, czyje to jest, a nie pusty ekran', staff, async (h) => {
  await expect(screen(h)).toContainText('To widzi właściciel lokalu');
});

for (const [width, locale] of [[320, 'it'], [390, 'en'], [430, 'pl']]) {
  test(`[W-10] Stojak mieści się na ${width} px (${locale})`, { ...ordered, width, locale, reducedMotion: true }, async (h) => {
    await expect(h.page.getByText('ZRZYK222').first()).toBeAttached();
    expect(await sideways(h)).toBeLessThanOrEqual(0);
  });
}

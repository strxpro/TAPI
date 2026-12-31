/**
 * The one page where the script of Google runs. TAPI shows it in a frame (src/view/guest/lokal/GoogleSheet.tsx), so that script never
 * reaches the app, and the key works only at this address. Google draws its own card (Places UI Kit): we do not read a word of it.
 * The key and the number of the place come in one message from the app; without it the page stays empty.
 */
(() => {
  // The app on a phone, and the same app on this very page.
  const APP = ['https://tapi.local', location.origin];
  const WORD = 'tapi-google';
  let said = false;

  const tell = (is, more) => parent.postMessage({ [WORD]: is, ...more }, '*');
  const failed = () => tell('failed');
  window.gm_authFailure = failed;

  addEventListener('message', ({ source, origin, data }) => {
    if (said || source !== parent || parent === window || !APP.includes(origin) || data?.[WORD] !== 'show') return;
    const { key, placeId, locale, dark } = data;
    if (!/^[\w-]{10,300}$/.test(placeId) || !/^[\w-]{10,200}$/.test(key) || !/^(pl|en|it)$/.test(locale)) return failed();
    said = true;
    document.documentElement.lang = locale;
    document.documentElement.toggleAttribute('data-dark', dark === true);

    const make = (name, inside = [], marks = {}) => {
      const el = document.createElement(name);
      for (const [mark, value] of Object.entries(marks)) el.setAttribute(mark, value);
      el.append(...inside);
      return el;
    };
    const place = make('gmp-place-details-place-request', [], { place: placeId });
    const card = make('gmp-place-details', [
      place, make('gmp-place-rating'), make('gmp-place-media', [], { 'lightbox-preferred': '' }), make('gmp-place-reviews'), make('gmp-place-attribution'),
    ]);
    for (const el of [place, card]) for (const wrong of ['gmp-error', 'gmp-requesterror']) el.addEventListener(wrong, failed);
    card.addEventListener('gmp-load', () => {
      const size = () => tell('shown', { height: Math.ceil(document.body.getBoundingClientRect().height) });
      new ResizeObserver(size).observe(document.body);
      size();
    });
    window.tapiReady = () => {
      google.maps.importLibrary('places').then(() => document.body.append(card), failed);
    };
    const address = new URL('https://maps.googleapis.com/maps/api/js');
    address.search = new URLSearchParams({ key, v: 'weekly', loading: 'async', language: locale, region: 'PL', callback: 'tapiReady' });
    const script = make('script', [], { src: address.href });
    script.onerror = failed;
    document.head.append(script);
  });
  tell('ready');
})();

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeLink, parseLink, type LinkKind } from '../view/api/contract';
import { directionsUrl, iosOf, isAllowedOutside, isLoginBack, isOwnDocument, loginHome, loginReturn, mailOf, mapsFor, mapsUrl, openedLink } from './links';

test('only our own address is our document', () => {
  for (const url of ['https://tapi.local', 'https://tapi.local/', 'https://tapi.local/#/miasto', 'https://tapi.local?x=1']) {
    assert.ok(isOwnDocument(url), url);
  }
  for (const url of [
    '',
    'about:blank',
    'http://tapi.local/',
    'https://tapi.local.evil.com/',
    'https://tapi.local@evil.com/',
    'https://tapi.local:8080/',
    'https://evil.com/https://tapi.local/',
    'https://tapiXlocal/',
    'data:text/html,https://tapi.local',
    ' https://tapi.local/',
  ]) {
    assert.ok(!isOwnDocument(url), url);
  }
});

test('https, phone numbers and mail may leave the app', () => {
  for (const url of [
    'https://tapi.app/s/BR7K2XQM',
    'https://www.instagram.com/tapi/?hl=pl#x',
    'https://example.com:8443/a',
    'https://xn--krakw-3ta.pl/menu',
    'tel:+48123456789',
    'tel:+48 12 345 67 89',
    'mailto:biuro@lokal.pl?subject=Stolik',
    mapsUrl('ios', 50.0614, 19.9366),
    mapsUrl('android', 50.0614, 19.9366),
    mapsUrl('web', -50.0614, -19.9366),
  ]) {
    assert.ok(isAllowedOutside(url), url);
  }
});

test('everything else stays inside', () => {
  for (const url of [
    'http://example.com/',
    'javascript:alert(1)',
    'data:text/html,x',
    'file:///etc/passwd',
    'intent://scan/#Intent;scheme=zxing;end',
    'tapi://s/BR7K2XQM',
    'exp://192.168.0.5:8081',
    'itms-services://?action=download-manifest',
    'sms:+48123456789',
    'facetime:+48123456789',
    'App-Prefs:root',
    'https://tapi.local/',
    'https://localhost/',
    'https://127.0.0.1/',
    'https://[::1]/',
    'https://bank.pl@evil.com/',
    'https://evil.com\\@bank.pl/',
    'https://exa mple.com/',
    'https://example.com/\njavascript:x',
    'https:/example.com',
    'https://',
    'tel:*21*48123456789#',
    'tel:%2A%2306%23',
    'tel:112,,3',
    'mailto:a@b.pl,c@d.pl',
    `https://example.com/${'a'.repeat(2100)}`,
  ]) {
    assert.ok(!isAllowedOutside(url), url);
  }
});

test('a stand, a friend and a shared place open the app from every kind of address', () => {
  assert.equal(openedLink('tapi://s/BR7K2XQM'), 'tapi://s/BR7K2XQM');
  assert.equal(openedLink('https://tapi.app/s/BR7K2XQM?utm=1'), 'tapi://s/BR7K2XQM');
  assert.equal(openedLink('https://www.tapi.app/S/BR7K2XQM/'), 'tapi://s/BR7K2XQM');
  assert.equal(openedLink('exp://192.168.0.5:8081/--/s/BR7K2XQM'), 'tapi://s/BR7K2XQM');
  assert.equal(openedLink('exps://u.expo.dev/--/s/BR7K2XQM'), 'tapi://s/BR7K2XQM');
  assert.equal(openedLink('exps://tapi-pokaz.example.app/--/v/zorzyk'), 'tapi://v/zorzyk');
  assert.equal(openedLink('exps://example.app/ios/tapi/--/v/zorzyk?a=1'), 'tapi://v/zorzyk');
  assert.equal(openedLink('exp://u.expo.dev/3f2b8c1e-5d4a?channel-name=main/--/v/cafe_1'), 'tapi://v/cafe_1');
  for (const url of [null, '', 'exp://192.168.0.5:8081', 'exps://example.app/v/zorzyk', 'exps://example.app/#/--/v/zorzyk', 'https://evil.com/s/BR7K2XQM', 'https://tapi.app.evil.com/s/X', 'tapi://s/', 'tapi://s/a/b', 'tapi://s/<script>', 'https://tapi.app/']) {
    assert.equal(openedLink(url), null, String(url));
  }
});

test('a phone without a mail app still gets the address', () => {
  assert.equal(mailOf('mailto:biuro@lokal.pl?subject=Stolik'), 'biuro@lokal.pl');
  assert.equal(mailOf('tel:+48123456789'), null);
});

test('every link the app makes comes back as the same link', () => {
  const kinds: LinkKind[] = ['venue', 'event', 'stand', 'claim', 'friend', 'room', 'plan', 'team'];
  for (const kind of kinds) {
    const code = kind === 'venue' || kind === 'plan' ? '3f2b8c1e-5d4a-4b6f-9a7c-0e1d2c3b4a59' : 'BR7K2XQM';
    const opened = openedLink(makeLink(kind, code));
    assert.ok(opened, kind);
    assert.deepEqual(parseLink(opened), { kind, code });
  }
});

const WORD = 'a'.repeat(21) + '-_' + 'B'.repeat(20);

test('coming back from Google or Apple is read from every build, and is never a page to open', () => {
  const end = `tapi://auth/${WORD}?code=1234&x=%20y`;
  for (const url of [end, `${end}#`, `exp://abc-anonymous-8081.exp.direct/--/auth/${WORD}?code=1234&x=%20y`, `exps://u.expo.dev/3f2b/--/auth/${WORD}?code=1234&x=%20y#error=1`]) {
    assert.equal(loginReturn(url), end, url);
    assert.equal(openedLink(url), null, url);
  }
  assert.equal(loginReturn(`tapi://auth/${WORD}`), `tapi://auth/${WORD}`);
  for (const url of [
    null,
    '',
    'tapi://auth/',
    'tapi://auth/krotkie?code=1',
    `tapi://auth/${WORD}/more?code=1`,
    `tapi://auth/${'a'.repeat(65)}?code=1`,
    `tapi://s/${WORD}?code=1`,
    `https://tapi.app/auth/${WORD}?code=1`,
    `https://evil.com/--/auth/${WORD}?code=1`,
    `javascript://auth/${WORD}`,
    `tapi://auth/${WORD}?code=${'1'.repeat(4096)}`,
  ]) {
    assert.equal(loginReturn(url), null, String(url));
  }
});

test('nobody is sent back to a phone on a home network, and only to our own address', () => {
  assert.equal(loginHome('tapi://auth/'), 'tapi://auth/');
  assert.equal(loginHome('exp://abc-anonymous-8081.exp.direct/--/auth/'), 'exp://abc-anonymous-8081.exp.direct/--/auth/');
  for (const made of ['exp://192.168.0.5:8081/--/auth/', 'exp://3232235525:8081/--/auth/', 'exp://[fe80::1]:8081/--/auth/', 'https://evil.com/auth/', 'tapi://auth', 'tapi:///auth/', '']) {
    assert.equal(loginHome(made), null, made);
  }
  assert.ok(isLoginBack(`tapi://auth/${WORD}`, 'tapi://auth/'));
  for (const back of ['tapi://auth/', `tapi://auth/${WORD}?x=1`, `tapi://auth/${WORD}/x`, `https://evil.com/${WORD}`, `xtapi://auth/${WORD}`]) assert.ok(!isLoginBack(back, 'tapi://auth/'), back);
  assert.ok(!isLoginBack(`tapi://auth/${WORD}`, null));
});

const APPS = ['apple', 'google', 'waze', 'citymapper'] as const;
const WAYS = ['walk', 'bike', 'car', 'tram'] as const;
const SKOCZOW = { lat: 49.801234, lng: 18.791234, name: 'Bar „Ą & Ż”' };

test('every address of another map is a plain https page the phone may open', () => {
  for (const system of ['ios', 'android', 'web'] as const) {
    for (const ios of [undefined, 16.4, 18.4, 26]) {
      for (const travel of WAYS) {
        for (const app of APPS) {
          const url = directionsUrl(app, SKOCZOW, travel, { system, ...(ios && { ios }) });
          assert.ok(isAllowedOutside(url), url);
          assert.equal(new URL(url).href, url, 'nothing is left for the browser to mend');
        }
      }
    }
  }
  assert.ok(isAllowedOutside(directionsUrl('google', { lat: -33.9, lng: -70.65 }, 'car', { system: 'web' })));
});

test('each of them gets what its maker wrote down', () => {
  const query = (url: string) => Object.fromEntries(new URL(url).searchParams);
  const at = '49.801234,18.791234';
  assert.equal(directionsUrl('apple', SKOCZOW, 'walk', { system: 'ios' }), `https://maps.apple.com/?daddr=${at}&dirflg=w`);
  assert.equal(directionsUrl('apple', SKOCZOW, 'car', { system: 'ios', ios: 17.6 }), `https://maps.apple.com/?daddr=${at}&dirflg=d`);
  assert.equal(directionsUrl('apple', SKOCZOW, 'bike', { system: 'ios', ios: 18.4 }), `https://maps.apple.com/directions?destination=${at}&mode=cycling`);
  assert.deepEqual(query(directionsUrl('google', SKOCZOW, 'tram', { system: 'android' })), { api: '1', destination: at, travelmode: 'transit' });
  assert.deepEqual(query(directionsUrl('google', SKOCZOW, 'bike', { system: 'android' })), { api: '1', destination: at, travelmode: 'bicycling' });
  assert.deepEqual(query(directionsUrl('waze', SKOCZOW, 'car', { system: 'ios' })), { ll: at, navigate: 'yes' });
  assert.deepEqual(query(directionsUrl('citymapper', SKOCZOW, 'tram', { system: 'ios' })), { endcoord: at, endname: 'Bar „Ą & Ż”' });
});

test('only the maps that make sense on this phone and for this way of going', () => {
  assert.deepEqual(mapsFor({ system: 'ios', ios: 18.5 }, 'walk', true), ['apple', 'google']);
  assert.deepEqual(mapsFor({ system: 'ios', ios: 18.5 }, 'bike', true), ['apple', 'google']);
  assert.deepEqual(mapsFor({ system: 'ios', ios: 17 }, 'bike', true), ['google']);
  assert.deepEqual(mapsFor({ system: 'ios', ios: 18.5 }, 'car', true), ['apple', 'google', 'waze']);
  assert.deepEqual(mapsFor({ system: 'android' }, 'tram', true), ['google', 'citymapper']);
  assert.deepEqual(mapsFor({ system: 'android' }, 'tram', false), ['google']);
  assert.deepEqual(mapsFor({ system: 'web' }, 'car', false), ['google', 'waze']);
});

test('the version of the iPhone is read from what it says', () => {
  assert.equal(iosOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'), 18.4);
  assert.equal(iosOf('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15'), 17);
  assert.equal(iosOf('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0'), undefined);
});

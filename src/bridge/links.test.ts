import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeLink, parseLink, type LinkKind } from '../view/api/contract';
import { isAllowedOutside, isOwnDocument, mailOf, mapsUrl, openedLink } from './links';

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

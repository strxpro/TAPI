import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileNameOf, vcardOf, type Contact } from './vcard';

const cafe: Contact = {
  name: 'Żółw; kawa, ciasto', address: 'ul. Próbna 1, Kraków', lat: 50.05, lng: 19.94, phone: '+48 600 100 200', email: 'czesc@zolw.example', updatedAt: '2027-01-05T09:00:00.000Z',
  links: { website: 'https://zolw.example', instagram: 'https://instagram.com/zolw', facebook: null, googleReview: 'https://g.page/r/abc/review', googleProfile: 'https://maps.app.goo.gl/abc' },
};
/** As a phone reads it: folded lines joined again. */
const read = (vcard: string) => vcard.replace(/\r\n /g, '').split('\r\n');

test('a contact has everything the venue has given, and nothing else', () => {
  assert.deepEqual(read(vcardOf(cafe, { page: 'https://tapi.app/v/zolw', note: 'Dane podaje lokal,\nzmienione 5 sty' })), [
    'BEGIN:VCARD', 'VERSION:3.0', 'N:;;;;', 'FN:Żółw\\; kawa\\, ciasto', 'ORG:Żółw\\; kawa\\, ciasto', 'X-ABShowAs:COMPANY', 'TEL;TYPE=WORK,VOICE:+48600100200',
    'EMAIL;TYPE=INTERNET:czesc@zolw.example', 'ADR;TYPE=WORK:;;ul. Próbna 1\\, Kraków;;;;', 'GEO:50.05;19.94', 'URL:https://zolw.example',
    'item1.URL:https://instagram.com/zolw', 'item1.X-ABLabel:Instagram', 'item2.URL:https://maps.app.goo.gl/abc', 'item2.X-ABLabel:Google',
    'item3.URL:https://tapi.app/v/zolw', 'item3.X-ABLabel:TAPI', 'NOTE:Dane podaje lokal\\,\\nzmienione 5 sty', 'REV:2027-01-05T09:00:00.000Z', 'END:VCARD', '',
  ]);
  const bare = vcardOf({ ...cafe, phone: null, email: null, address: '', updatedAt: null, links: { website: null, instagram: null, facebook: null, googleReview: null } });
  assert.deepEqual(read(bare).map((line) => line.split(/[:;]/)[0]), ['BEGIN', 'VERSION', 'N', 'FN', 'ORG', 'X-ABShowAs', 'END', '']);
});

test('no line is longer than 75 bytes and no letter is cut in half', () => {
  const vcard = vcardOf({ ...cafe, name: 'Źdźbło żółtej łąki '.repeat(12) });
  for (const line of vcard.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75, line);
  assert.ok(read(vcard)[3]?.startsWith('FN:Źdźbło żółtej łąki Źdźbło'));
});

test('a venue cannot write its own fields into the contact', () => {
  assert.equal(read(vcardOf({ ...cafe, name: 'A\r\nTEL:112' })).filter((line) => line.startsWith('TEL')).length, 1);
});

test('names for files', () => {
  assert.deepEqual(['Kawiarnia Pod Żółwiem', '„Łódź” & co.', '東京', 'x'.repeat(90)].map(fileNameOf), ['kawiarnia-pod-zolwiem', 'lodz-co', 'tapi', 'x'.repeat(60)]);
});

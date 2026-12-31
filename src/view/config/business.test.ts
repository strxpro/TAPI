import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fillTemplate } from '../api/demo/rules/notify';
import { NOTIFICATIONS, TEXT } from './business';

test('a title of a notification fits a locked phone in every language', () => {
  // The longest things that really stand there; names of venues, events and whole texts have no place in a title.
  const vars = {
    date: '30 wrz', time: '18:30', points: '+10000', stars: 5, plan: 'PRO', what: 'Espositore', taps: 9999, coupons: 9999,
    name: 'Maksymilianna', room: 'x'.repeat(TEXT.roomName), title: 'x'.repeat(TEXT.broadcastTitle),
  };
  for (const [kind, { title }] of Object.entries(NOTIFICATIONS)) {
    for (const [locale, template] of Object.entries(title)) {
      const missing = [...template.matchAll(/\{(\w+)\}/g)].map(([, key = '']) => key).filter((key) => !(key in vars));
      assert.deepEqual(missing, [], `${kind}.${locale}: too long to be in a title`);
      const text = fillTemplate(template, vars);
      assert.ok([...text].length <= 40, `${kind}.${locale}: ${[...text].length} characters, "${text}"`);
    }
  }
});

/** A chapter of the evening (`wieczor.mjs`): „Zostaw wiadomość”, from both sides of the counter. */

/** Ola owns the venue, Darek works there, Celina and Bartek are guests, Ania is the admin. */
export async function letterTalk({ ask, no }, { v }) {
  const at = { venueId: v };
  const boxOf = async (who, args = {}) => (await ask(who, 'biz.letters.list', { ...at, ...args })).items;
  await ask('Celina', 'letters.get', at);
  await no('Celina', 'letters.get', { venueId: 'nie-ma' });
  await no('Celina', 'letters.send', { ...at, text: '   ' });
  await no('Celina', 'letters.send', { ...at, text: 'x'.repeat(501) });
  await no('Celina', 'letters.send', { venueId: 'nie-ma', text: 'Dzień dobry' });
  await no('Darek', 'letters.send', { ...at, text: 'Sam do siebie' });
  await ask('Celina', 'letters.send', { ...at, text: 'Macie dziś stolik na zewnątrz?' });
  await ask('Bartek', 'letters.send', { ...at, text: 'Zostawiłem u Was szalik.' });
  await ask('Ola', 'biz.today.get', at);
  const waiting = await boxOf('Darek', { waiting: true });
  const celina = waiting.find(({ guest }) => guest === 'Celina');
  const bartek = waiting.find(({ guest }) => guest === 'Bartek');
  await no('Celina', 'biz.letters.list', at);
  // The admin acts in every venue, and still does not read what people write to it.
  await no('Ania', 'biz.letters.list', at);
  await no('Ania', 'biz.letters.reply', { ...at, threadId: celina.id, text: 'Hej' });
  await no('Darek', 'biz.letters.reply', { ...at, threadId: celina.id, text: '' });
  await no('Darek', 'biz.letters.reply', { ...at, threadId: v, text: 'Hej' });
  await ask('Darek', 'biz.letters.reply', { ...at, threadId: celina.id, text: 'Tak, dwa są wolne.' });
  await ask('Celina', 'letters.get', at);
  await ask('Celina', 'inbox.list', {});
  await ask('Celina', 'letters.seen', at);
  await ask('Celina', 'letters.get', at);
  await ask('Darek', 'biz.letters.seen', { ...at, threadId: bartek.id });
  await boxOf('Ola', { limit: 1 });
  await ask('Darek', 'biz.letters.seen', { ...at, threadId: bartek.id, done: true });
  await no('Darek', 'biz.letters.seen', { ...at, threadId: v });
  await boxOf('Ola', { waiting: true });

  const { letters } = await ask('Celina', 'letters.get', at);
  await no('Celina', 'reports.create', { target: 'venue_letter', targetId: letters[0].id, reason: 'offensive' });
  await no('Bartek', 'reports.create', { target: 'venue_letter', targetId: letters[1].id, reason: 'offensive' });
  await ask('Celina', 'reports.create', { target: 'venue_letter', targetId: letters[1].id, reason: 'offensive' });
  const { items } = await ask('Ania', 'admin.queue.list', { kinds: ['report'] });
  await ask('Ania', 'admin.queue.decide', { itemId: items.find(({ report }) => report?.social === 'venue_letter').id, approve: true, reason: 'offensive', text: 'Tak nie piszemy do gości.' });
  await ask('Celina', 'letters.get', at);
  await boxOf('Ola');

  await no('Ola', 'biz.letters.close', { ...at, threadId: bartek.id });
  await ask('Ola', 'biz.letters.close', { ...at, threadId: bartek.id, closed: true });
  await no('Bartek', 'letters.send', { ...at, text: 'Jeszcze jedno' });
  await ask('Bartek', 'letters.remove', at);
  await ask('Bartek', 'letters.get', at);
  await no('Bartek', 'letters.send', { ...at, text: 'Od nowa' });
  await ask('Ola', 'biz.letters.close', { ...at, threadId: bartek.id, closed: false });
  await ask('Bartek', 'letters.send', { ...at, text: 'Dzięki, już mam!' });
  await ask('Celina', 'account.export');
  await ask('Celina', 'letters.remove', at);
  await ask('Celina', 'letters.get', at);
  await boxOf('Ola');
}

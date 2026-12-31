/** A chapter of the evening (`wieczor.mjs`) for the panel of a venue: each of these methods once wanted and once refused. */
const DESIGN = { color: 'black', caption: 'Stuknij' };
const ADDRESS = { name: 'Zgodność', street: 'ul. Próbna 1', postCode: '30-001', city: 'Kraków', phone: '+48 600 100 200' };
const INVOICE = { company: 'Zgodność sp. z o.o.', nip: '5260001246', address: 'ul. Próbna 1, Kraków', email: 'faktury@example.com' };

/** Ola owns the venue, Darek works there, Celina is a guest. */
export async function panelEvening({ ask, no }, { v }) {
  await ask('Celina', 'venues.viewed', { venueId: v });
  await no('Celina', 'venues.viewed', { venueId: 'nie-ma' });
  await ask('Ola', 'biz.results.setBill', { venueId: v, averageBillGrosze: 3_500 });
  await no('Ola', 'biz.results.setBill', { venueId: v, averageBillGrosze: 1 });
  await ask('Darek', 'biz.redeem.recent', { venueId: v });
  await no('Celina', 'biz.redeem.recent', { venueId: v });
  const order = { venueId: v, quantity: 20, design: DESIGN, delivery: 'courier', address: ADDRESS };
  await no('Ola', 'biz.stickers.order', { ...order, quantity: 15 });
  const { id: orderId } = await ask('Ola', 'biz.stickers.order', order);
  await ask('Ola', 'biz.stands.cancelOrder', { venueId: v, orderId });
  await ask('Ola', 'biz.invoices.saveData', { venueId: v, invoice: INVOICE });
  await no('Ola', 'biz.invoices.saveData', { venueId: v, invoice: { ...INVOICE, nip: '5260001247' } });
  await ask('Ola', 'biz.invoices.data', { venueId: v });
  await no('Darek', 'biz.invoices.data', { venueId: v });
  await ask('Ola', 'biz.invoices.list', { venueId: v });
  await no('Darek', 'biz.invoices.list', { venueId: v });
  const { by, renew } = await ask('Ola', 'biz.plan.get', { venueId: v });
  if (by === 'paid') await ask('Ola', 'biz.plan.setRenewal', { venueId: v, renew: !renew });
  await no('Darek', 'biz.plan.setRenewal', { venueId: v, renew: false });
}

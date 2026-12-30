import { router, sheets } from '../../shell/app';

export async function newEvening(): Promise<void> {
  const made = await sheets.ask('crew-new', {});
  if (made) router.push('guest.room', { roomId: made.roomId });
}

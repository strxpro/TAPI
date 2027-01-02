/** Today, every year. Somebody born on 29 February has it a day earlier when there is none. */
export function isBirthday(birthday: string | null | undefined, today: string): boolean {
  if (!birthday) return false;
  const year = Number(today.slice(0, 4));
  const leap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
  const day = birthday.slice(5);
  return today.slice(5) === (day === '02-29' && !leap ? '02-28' : day);
}

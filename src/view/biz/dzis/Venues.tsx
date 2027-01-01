import { Item, List, SheetHead, Stack, ZnakLokalu } from '../../kit';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router, worlds } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { PlanTag } from './Plate';
import { Trouble, useHere } from './venue';

/** My venues, and the two ways out of them: back to the city, or one more. */
export default function Venues({ close }: SheetProps<'biz-venues'>) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const { mine, id, status, error, again } = useHere();
  if (status === 'error' && !mine.length) return <Trouble error={error} onAgain={again} />;
  return (
    <Stack gap={14}>
      <SheetHead title={t('mine')} />
      <List>
        {mine.map((venue) => (
          <Item
            key={venue.id}
            start={<ZnakLokalu venue={venue} size={46} />}
            strong={venue.id === id}
            sub={<>{venue.access === 'active' ? (venue.status === 'verified' ? words.role[venue.role] : words.venue[venue.status].title) : words.venue.pending.title}{venue.id === id ? `, ${t('hereNow')}` : ''}</>}
            end={venue.access === 'active' ? <PlanTag venue={venue} /> : undefined}
            onPress={() => {
              worlds.setVenue(venue.id);
              close();
            }}
          >
            {venue.name}
          </Item>
        ))}
      </List>
      <List>
        <Item icon="plus" onPress={() => { close(); router.push('biz.start'); }}>{t('addVenue')}</Item>
        <Item icon="city" onPress={(press) => { close(); void worlds.enter('guest', { origin: press.point }); }}>{t('city')}</Item>
      </List>
    </Stack>
  );
}

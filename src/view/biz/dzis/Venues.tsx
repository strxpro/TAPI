import { Block, Stack, Text, toneFor, Word } from '../../kit';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router, worlds } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { Trouble, useHere } from './venue';

/** My venues by name, each in its own colour. */
export default function Venues({ close }: SheetProps<'biz-venues'>) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const { mine, id, status, error, again } = useHere();
  if (status === 'error' && !mine.length) return <Trouble error={error} onAgain={again} height={320} />;
  return (
    <Stack>
      <Text as="h2" kind="sub" style={{ padding: '18px 74px 16px 16px' }}>{t('mine')}</Text>
      {mine.map((venue) => (
        <Block
          key={venue.id}
          tone={toneFor(venue.id)}
          height={venue.id === id ? 168 : 112}
          pressed={venue.id === id}
          onPress={() => {
            worlds.setVenue(venue.id);
            close();
          }}
        >
          <Word valign="top">{venue.name}</Word>
          <Text kind="small">{venue.access === 'active' ? (venue.status === 'verified' ? words.role[venue.role] : words.venue[venue.status].title) : words.venue.pending.title}</Text>
        </Block>
      ))}
      <Block
        height={84}
        onPress={() => {
          close();
          router.push('biz.start');
        }}
      >
        <Word valign="middle">{t('addVenue')}</Word>
      </Block>
    </Stack>
  );
}

/** „Twoja firma”: the four rooms a venue goes to most, one tap from the panel. */
import { useQuery } from '../../api';
import { PRICES } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, PodpisLokalu, pressOf, say, type IconName, type Press } from '../../kit';
import { sheets, useVenueId, worlds } from '../../shell/app';
import { barwa } from '../../theme';
import { copy as mine } from '../ja/copy';
import { copy } from './copy';
import { Group } from './parts';
import { wantsStand } from './stand';

type Room = 'biz.today' | 'biz.offers' | 'biz.stands' | 'biz.venue';

export function Firm() {
  const t = useT(copy);
  const w = useT(mine);
  const f = useFormat();
  const chosen = useVenueId();
  const all = useQuery('biz.venues.mine').data;
  const venue = all?.find(({ id }) => id === chosen) ?? all?.find(({ access }) => access === 'active') ?? all?.[0];
  const venueId = venue?.id ?? '';
  const working = venue?.access === 'active';
  const today = useQuery('biz.today.get', { venueId }, { enabled: working }).data;
  const owner = working && venue?.role === 'owner';
  const stands = useQuery('biz.stands.list', { venueId }, { enabled: owner }).data;
  if (!venue) return null;

  const go = async (name: Room, press: Press) => {
    if ((await worlds.open({ name, params: {} }, { venueId, origin: press.point })) !== 'refused') return true;
    feel('odmowa');
    say(w('closed'));
    return false;
  };
  const tiles: readonly (readonly [Room, IconName, number, string, string])[] = [
    ['biz.today', 'chart', 78, t('firmToday'), today ? t('firmTaps', { count: today.taps.today }) : ''],
    ['biz.offers', 'tag', 37, t('firmOffers'), t('firmOffersText')],
    ['biz.stands', 'qr', 172, t('firmCode'), t('firmCodeText')],
    ['biz.venue', 'shop', 293, t('firmCard'), t('firmCardText')],
  ];
  return (
    <Group title={t('firm')}>
      <PodpisLokalu venue={venue} size={44} />
      <div className="u-tiles">
        {tiles.map(([room, icon, hue, name, text]) => (
          <button key={room} type="button" data-press="" {...barwa(hue)} onClick={(event) => { feel('dotyk'); void go(room, pressOf(event, event.currentTarget)); }}>
            <Icon name={icon} size={26} weight={2.2} /><span><b>{name}</b>{text ? <small>{text}</small> : null}</span>
          </button>
        ))}
      </div>
      {owner && stands && wantsStand(stands) ? (
        <div className="u-box u-ask-field" {...barwa(78)}>
          <b>{t('firmStand')}</b>
          <p>{t('firmStandText', { price: f.money(PRICES.stand.one) })}</p>
          <Button size="small" onPress={(press) => void go('biz.stands', press).then((there) => there && sheets.open('stand-order', { color: 'black' }))}>{t('firmStandGo')}</Button>
        </div>
      ) : null}
    </Group>
  );
}

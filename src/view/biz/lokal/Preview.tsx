/** The guest's own screen of this venue, only to look at: every touch but the way out stops here. */
import { useMemo, type MouseEvent } from 'react';
import { Button, feel, Icon, Screen, Text } from '../../kit';
import { router } from '../../shell/app';
import { screenOf, type ScreenProps } from '../../shell/routes';
import { useT } from '../../i18n/core';
import { copy } from './copy';
import { useBiz, useGuestSide, useWords } from './common';
import './preview.css';

export default function Preview({ entryKey, active }: ScreenProps<'biz.preview'>) {
  const t = useT(copy);
  const w = useWords();
  const { venueId, venue } = useBiz();
  const guest = useGuestSide();
  const Guest = useMemo(() => screenOf('guest.venue'), []);
  if (!Guest || !venueId) return <Screen left={t('guestEyes')} onClose={() => router.back()}><Text>{w.state.loading}</Text></Screen>;
  const only = (event: MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
    if (event.target instanceof Element && event.target.closest('.k-x')) router.back();
    else feel('opor');
  };
  const wait = venue?.pendingChange;
  // What the guests do not see yet, and why.
  const why = !venue ? t('previewTitle')
    : venue.status !== 'verified' ? `${t('previewHidden')}. ${w.venue[venue.status].title}.`
      : venue.hidden ? `${t('previewHidden')}. ${w.venue.hidden.title}.`
        : wait?.name ? t('pendingName', { name: wait.name }) : wait?.address ? t('pendingAddress', { address: wait.address }) : t('previewTitle');
  return (
    <div className="b-preview">
      <div className="b-preview-room" {...guest} onClickCapture={only} onPointerDownCapture={(event) => !(event.target instanceof Element && event.target.closest('.k-x')) && event.stopPropagation()}>
        <Guest params={{ venueId }} entryKey={`${entryKey}-guest`} active={active} />
      </div>
      <div className="b-preview-bar">
        <div className="bv-eye">
          <span className="k-square"><Icon name="eye" size={16} /></span>
          <p>{why}</p>
          <Button size="small" look="ink" onPress={() => router.back()}>{w.buttons.back}</Button>
        </div>
      </div>
    </div>
  );
}

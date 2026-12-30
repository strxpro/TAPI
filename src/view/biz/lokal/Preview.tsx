/** The guest's own screen of this venue, only to look at: every touch but the way out stops here. */
import { useMemo, type MouseEvent } from 'react';
import { feel, Screen, Text } from '../../kit';
import { router } from '../../shell/app';
import { screenOf, type ScreenProps } from '../../shell/routes';
import { useT } from '../../i18n/core';
import { copy } from './copy';
import { useBiz, useWords } from './common';
import './preview.css';

export default function Preview({ entryKey, active }: ScreenProps<'biz.preview'>) {
  const t = useT(copy);
  const w = useWords();
  const { venueId, venue } = useBiz();
  const Guest = useMemo(() => screenOf('guest.venue'), []);
  if (!Guest || !venueId) return <Screen left={t('guestEyes')} onClose={() => router.back()}><Text>{w.state.loading}</Text></Screen>;
  const only = (event: MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
    if (event.target instanceof Element && event.target.closest('.k-x')) router.back();
    else feel('opor');
  };
  const seen = venue?.status === 'verified' && !venue.hidden;
  return (
    <div className="b-preview">
      <div className="b-preview-room" data-world="guest" onClickCapture={only} onPointerDownCapture={(event) => !(event.target instanceof Element && event.target.closest('.k-x')) && event.stopPropagation()}>
        <Guest params={{ venueId }} entryKey={`${entryKey}-guest`} active={active} />
      </div>
      <div className="b-preview-bar">
        <button type="button" data-tone="active" data-press="" onClick={() => (feel('dotyk'), router.back())}>
          <Text kind="small">{seen ? t('previewTitle') : t('previewHidden')}</Text>
          <Text kind="small">{w.buttons.back}</Text>
        </button>
      </div>
    </div>
  );
}

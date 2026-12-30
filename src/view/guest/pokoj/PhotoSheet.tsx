import { useMutation, useQuery } from '../../api';
import { useT } from '../../i18n/core';
import { Block, Button, Photo, say, Wait } from '../../kit';
import { sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { firstName, Gap, Refusal, Trouble, useWords } from '../ekipa/parts';
import { copy } from './copy';

export default function PhotoSheet({ params: { roomId, photoId }, close }: SheetProps<'room-photo'>) {
  const t = useT(copy);
  const words = useWords();
  const album = useQuery('rooms.photos', { roomId });
  const remove = useMutation('rooms.removePhoto', { onSuccess: () => { say(words.done.removed); close(); } });
  if (album.status === 'loading') return <Wait height={420} blocks={[1]} />;
  if (album.status === 'error') return <Trouble error={album.error} height={320} onAgain={() => void album.refetch()} />;
  const one = album.data.find(({ id }) => id === photoId);
  if (!one?.photo) return <Block height={200}><h2 className="k-text k-row k-mid">{t('noPhotos')}</h2></Block>;
  const name = firstName(one.author.name || t('someone'));
  return (
    <Gap>
      <Photo photo={one.photo} shape="soft" alt={t('photoBy', { name })} style={{ flex: 'none', width: '100%', aspectRatio: `${one.photo.width} / ${one.photo.height}`, maxHeight: '62vh' }} />
      <h2 className="k-text k-sub" style={{ padding: '6px 14px' }}>{t('photoBy', { name })}</h2>
      {one.mine ? <Button tone="block" busy={remove.busy} onPress={() => void remove.run({ roomId, photoId })}>{t('drop')}</Button> : <Button tone="block" onPress={() => sheets.replace('report', { target: 'room_photo', targetId: photoId })}>{words.buttons.report}</Button>}
      <Refusal error={remove.error} />
    </Gap>
  );
}

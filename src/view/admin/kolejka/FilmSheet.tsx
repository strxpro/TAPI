/** The whole film of a reported story, with its sound: what it was reported for may only be heard. */
import { useState } from 'react';
import { useT } from '../../i18n/core';
import { Button, Photo, SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { FilmAgain } from '../../biz/relacje/FilmAgain';
import { copy } from './copy';
import './queue.css';

export default function FilmSheet({ params: { film, photo } }: SheetProps<'admin-film'>) {
  const t = useT(copy);
  const [turn, setTurn] = useState(0);
  const [lost, setLost] = useState<number | null>(null);
  return (
    <>
      <SheetHead title={t('film')} />
      <div className="aq-film" style={{ aspectRatio: `${film.width} / ${film.height}` }}>
        {photo ? <Photo photo={photo} radius={0} /> : null}
        <FilmAgain key={turn} film={film} sound={film.sound} onLost={() => setLost(turn)} />
      </div>
      {/* Nobody decides about a film by its first frame without knowing it. */}
      {lost === turn ? <div className="aq-film-lost" role="status"><p>{t('filmGone')}</p><Button onPress={() => setTurn(turn + 1)}>{t('filmAgain')}</Button></div> : null}
    </>
  );
}

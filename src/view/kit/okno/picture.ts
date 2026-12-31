import { useEffect, useMemo, useState } from 'react';
import type { Photo } from '../../api/contract';
import { useMedia } from '../../api/hooks';
import { light } from '../../theme';
import { sampleOf, sampleUrl, type SampleId } from '../samples';
import type { Cut } from './place';

/** A photo from the data, the id of a sample, an address; `null` = there is none. */
export type Picture = Photo | SampleId | (string & {}) | null | undefined;

const ADDRESS = /^(?:blob|data|https?):/;
export const refOf = (picture: Picture): string | null => (typeof picture === 'string' ? picture : picture?.ref) || null;
export const focalOf = (picture: Picture): { x: number; y: number } => {
  const ref = refOf(picture);
  return (typeof picture === 'object' && picture?.focal) || (ref && !ADDRESS.test(ref) && sampleOf(ref)?.focal) || { x: 0.5, y: 0.5 };
};
/** How much closer a small window looks, 1–3. */
export const zoomOf = (picture: Picture): number => (typeof picture === 'object' && picture?.zoom) || 1;
export const colorOf = (picture: Picture): string | null => {
  const ref = refOf(picture);
  return (typeof picture === 'object' && picture?.color) || (ref && !ADDRESS.test(ref) && sampleOf(ref)?.color) || null;
};
/** The thing cut out of it, when there is one. */
export const cutOf = (picture: Picture): Cut | null => {
  if (typeof picture === 'object' && picture?.cut !== undefined) return picture.cut;
  const ref = refOf(picture);
  return (ref && !ADDRESS.test(ref) && sampleOf(ref)?.cut) || null;
};
/** White letters are written on it, not ink. */
export const isDark = (picture: Picture): boolean => {
  const color = colorOf(picture);
  return color !== null && light(color) < 0.2;
};

/** The address of a picture, once it is known; `gone` = there will be none. */
export function useAddress(ref: string | null): { url: string | null; gone: boolean } {
  const direct = ref !== null && ADDRESS.test(ref);
  const sample = useMemo(() => (ref && !direct ? sampleOf(ref) : null), [ref, direct]);
  const [local, setLocal] = useState<{ ref: string; url: string | null } | null>(null);
  const { url, error } = useMedia(direct || sample ? null : ref);
  useEffect(() => {
    if (!sample || !ref) return;
    let here = true;
    sampleUrl(sample).then((found) => here && setLocal({ ref, url: found }), () => here && setLocal({ ref, url: null }));
    return () => {
      here = false;
    };
  }, [sample, ref]);
  if (!ref) return { url: null, gone: true };
  if (direct) return { url: ref, gone: false };
  if (sample) return { url: local?.ref === ref ? local.url : null, gone: local?.ref === ref && !local.url };
  return { url, gone: error !== null };
}

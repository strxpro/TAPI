import Image from 'next/image';
import type { Photo } from '@tapi/api/contract';
import { photoSource } from '@/lib/media';
import s from '@/styles/site.module.css';

interface Props {
  photo: Photo | null;
  /** What is on it, or "" when the words beside it already say so. */
  alt: string;
  sizes: string;
  first?: boolean;
}

export function Picture({ photo, alt, sizes, first = false }: Props) {
  const source = photoSource(photo);
  if (!photo || !source) return null;
  return (
    <div className={s.photo} style={{ backgroundColor: photo.color }}>
      <Image
        src={source} width={photo.width} height={photo.height} alt={alt} sizes={sizes}
        style={{ objectPosition: `${photo.focal.x * 100}% ${photo.focal.y * 100}%` }}
        {...(first ? { loading: 'eager', fetchPriority: 'high' } : {})}
      />
    </div>
  );
}

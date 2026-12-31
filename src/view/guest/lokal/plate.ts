import type { Photo } from '../../api/contract';

/** A thing cut out at the edge of its photograph (an arm, half a bowl) would end in the air on a plate: then the photograph itself lies there. */
export const onPlate = (photo: Photo | null): Photo | null => {
  const at = photo?.cut?.at;
  return photo && at && (at.x < 0.02 || at.x + at.w > 0.98) ? { ...photo, cut: null } : photo;
};

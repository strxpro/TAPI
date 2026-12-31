import { deleteAsync, getInfoAsync, readAsStringAsync } from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import type { FilmRequest, FilmResult } from '../bridge/protocol';
import { permission } from './phone';
import { freshPhoto } from './photo';

/** One at a time: a film is tens of megabytes, and only one is ever being prepared. */
let held: { id: string; uri: string } | null = null;
let count = 0;

export async function dropFilm(id: string): Promise<void> {
  if (held?.id !== id) return;
  const { uri } = held;
  held = null;
  // A copy the picker made for us. On Android it can be the person's own file: that one stays.
  if (uri.startsWith('file:') && /cache|tmp/i.test(uri)) await deleteAsync(uri, { idempotent: true }).catch(() => {});
}

/**
 * Records or picks with the system's own screens. The iPhone hands a film from the library over as H.264, whatever it was
 * recorded in, and no larger than a story needs; Android gives the file as it is.
 */
export async function getFilm({ from, seconds, sourceSeconds, sourceBytes }: FilmRequest): Promise<FilmResult> {
  if (held) await dropFilm(held.id);
  let picked: ImagePicker.ImagePickerResult;
  if (from === 'camera') {
    const allowed = permission(await ImagePicker.requestCameraPermissionsAsync());
    if (allowed !== 'granted') return { status: 'denied', permission: allowed };
    picked = await ImagePicker.launchCameraAsync({
      mediaTypes: 'videos', videoMaxDuration: seconds,
      ...(Platform.OS === 'ios' && { videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720, videoQuality: ImagePicker.UIImagePickerControllerQualityType.High }),
    });
  } else {
    picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'], exif: false, quality: 1,
      ...(Platform.OS === 'ios' && { videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720 }),
    });
  }
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return { status: 'cancelled' };
  if (asset.type !== 'video') return freshPhoto(asset);

  const id = `film-${++count}`;
  held = { id, uri: asset.uri };
  const refuse = async (status: 'too_long' | 'too_big'): Promise<FilmResult> => {
    await dropFilm(id);
    return { status };
  };
  if ((asset.duration ?? 0) > (sourceSeconds + 1) * 1000) return refuse('too_long');
  const info = await getInfoAsync(asset.uri);
  const bytes = info.exists ? info.size : (asset.fileSize ?? 0);
  if (!bytes) throw new Error('the film is empty');
  if (bytes > sourceBytes) return refuse('too_big');
  return { status: 'film', id, bytes, mime: asset.mimeType ?? 'video/mp4' };
}

/** Read and coded by the system, not here: a megabyte in JavaScript would stop the whole app for a moment. */
export async function filmPart(id: string, at: number, length: number): Promise<{ base64: string }> {
  if (held?.id !== id) throw new Error('no such film');
  return { base64: await readAsStringAsync(held.uri, { encoding: 'base64', position: at, length }) };
}

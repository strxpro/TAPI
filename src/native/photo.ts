import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import type { PhotoRequest, PhotoResult } from '../bridge/protocol';
import { permission } from './phone';

/**
 * Takes or picks one photo with the system's own screens. The result is always a freshly encoded
 * JPEG: smaller, never HEIC, and without the place and time the original file remembers.
 */
export async function getPhoto({ from, maxEdge = 1600, quality = 0.78, square = false }: PhotoRequest): Promise<PhotoResult> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: 'images',
    allowsEditing: square,
    ...(square ? { aspect: [1, 1] } : {}),
    quality: 1,
    exif: false,
  };
  if (from === 'camera') {
    const allowed = permission(await ImagePicker.requestCameraPermissionsAsync());
    if (allowed !== 'granted') return { status: 'denied', permission: allowed };
  }
  // The library needs no permission: the system's picker hands over only what the user taps.
  const picked = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return { status: 'cancelled' };

  const context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > maxEdge) {
    context.resize(asset.width >= asset.height ? { width: maxEdge } : { height: maxEdge });
  }
  const image = await context.renderAsync();
  const { base64, width, height } = await image.saveAsync({ format: SaveFormat.JPEG, compress: quality, base64: true });
  if (!base64) throw new Error('the encoder returned nothing');
  return { status: 'photo', base64, mime: 'image/jpeg', width, height };
}

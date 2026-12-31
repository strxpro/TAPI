import * as Clipboard from 'expo-clipboard';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import type { PhotoRequest, PhotoResult } from '../bridge/protocol';
import { permission } from './phone';

interface Source {
  uri: string;
  width: number;
  height: number;
}

/** Asking first whether there is a picture spares the iPhone's question about pasting when there is none. */
async function pasted(): Promise<Source | undefined> {
  const image = (await Clipboard.hasImageAsync()) ? await Clipboard.getImageAsync({ format: 'png' }) : null;
  return image ? { uri: image.data, ...image.size } : undefined;
}

/**
 * Takes, picks or pastes one photo with the system's own screens. The result is always freshly encoded:
 * smaller, never HEIC, and without the place and time the original file remembers. JPEG, or PNG for a
 * thing without its background, because JPEG would paint the background in.
 */
export async function getPhoto({ from, maxEdge = 1600, quality = 0.78, square = false, cut = false }: PhotoRequest): Promise<PhotoResult> {
  let source: Source | undefined;
  if (from === 'clipboard') {
    source = await pasted();
    if (!source) return { status: 'empty' };
  } else {
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: 'images',
      allowsEditing: square && !cut,
      ...(square && !cut ? { aspect: [1, 1] } : {}),
      // Left to choose, the iPhone hands over a JPEG copy, and the lifted dish has a background again.
      ...(cut ? { preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current } : {}),
      quality: 1,
      exif: false,
    };
    if (from === 'camera') {
      const allowed = permission(await ImagePicker.requestCameraPermissionsAsync());
      if (allowed !== 'granted') return { status: 'denied', permission: allowed };
    }
    // The library needs no permission: the system's picker hands over only what the user taps.
    const picked = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    source = picked.canceled ? undefined : picked.assets[0];
    if (!source) return { status: 'cancelled' };
  }

  return freshPhoto(source, { maxEdge, quality, cut });
}

export async function freshPhoto(source: Source, { maxEdge = 1600, quality = 0.78, cut = false }: Omit<PhotoRequest, 'from'> = {}): Promise<Extract<PhotoResult, { status: 'photo' }>> {
  const context = ImageManipulator.manipulate(source.uri);
  if (Math.max(source.width, source.height) > maxEdge) {
    context.resize(source.width >= source.height ? { width: maxEdge } : { height: maxEdge });
  }
  const image = await context.renderAsync();
  const { base64, width, height } = await image.saveAsync(cut ? { format: SaveFormat.PNG, base64: true } : { format: SaveFormat.JPEG, compress: quality, base64: true });
  if (!base64) throw new Error('the encoder returned nothing');
  return { status: 'photo', base64, mime: cut ? 'image/png' : 'image/jpeg', width, height };
}

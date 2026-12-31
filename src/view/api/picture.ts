/** A clean picture for both engines. Apart from the live one, so the demo does not bring the database client along. */
import { LIMITS, LOGO, MENU_SCAN } from '../config/business';
import { ApiError, type NewPhoto, type PhotoCut } from './contract';
import { FIT_EDGE, placeOf, thingIn } from './cutout';
import { TINT_EDGE, tintOf, type Pixels } from './tint';

const broken = (): ApiError<'server'> => new ApiError('server', { ref: null });
const refused = (why: 'format' | 'too_big'): ApiError<'invalid'> => new ApiError('invalid', { fields: { photo: why } });

const MAX_EDGE = 2_000;
/** A thing in front of a window is never wider than a screen, and it must come quickly. */
const CUT = { look: 1_600, edges: [1_000, 760, 560], bytes: 350_000, quality: 0.86 } as const;

/** Everything but the address, which only the engine knows. */
export type Drawn = Omit<NewPhoto, 'ref' | 'cut'> & { blob: Blob };
export interface DrawOptions {
  /** A thing without its background: transparency stays, the empty edges go. Without transparency: `invalid`. */
  cut?: boolean;
  /** The sign of a venue: a square of at most `LOGO.px`, transparency stays. */
  logo?: boolean;
  edge?: number;
  /** JPEG, tried one by one until the file is small enough. */
  quality?: readonly number[];
}

type Source = HTMLCanvasElement | ImageBitmap | HTMLImageElement;
/** A piece of a picture (by itself the whole) painted so that its longer side has at most `edge` px. */
function paint(source: Source, edge: number, { x, y, w, h } = { x: 0, y: 0, w: source.width, h: source.height }, back?: string) {
  const scale = Math.min(1, edge / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const brush = canvas.getContext('2d', { willReadFrequently: edge <= CUT.look });
  if (!brush) throw broken();
  brush.imageSmoothingQuality = 'high';
  if (back) {
    brush.fillStyle = back;
    brush.fillRect(0, 0, canvas.width, canvas.height);
  }
  brush.drawImage(source, x, y, w, h, 0, 0, canvas.width, canvas.height);
  return { canvas, pixels: (): Pixels => brush.getImageData(0, 0, canvas.width, canvas.height) };
}
const encode = (canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

/**
 * Draws the picture again as a JPEG of at most 2000 px. What the camera hid in the file (place, date, phone)
 * is not drawn, so it never leaves the phone. Counts at once the colour of the picture and where a window should look.
 */
export async function redraw(file: Blob, { cut = false, logo = false, edge = MAX_EDGE, quality = [0.82, 0.68, 0.5] }: DrawOptions = {}): Promise<Drawn> {
  const image = await createImageBitmap(file).catch(() => {
    throw refused('format');
  });
  try {
    const { canvas, blob } = await (logo ? drawLogo(image) : cut ? drawThing(image) : drawPhoto(image, edge, quality));
    const small = paint(canvas, TINT_EDGE).pixels();
    return { blob, width: canvas.width, height: canvas.height, color: logo ? plateOf(small) : averageColor(small), ...tintOf(small) };
  } finally {
    image.close();
  }
}

async function drawPhoto(image: ImageBitmap, edge: number, qualities: readonly number[]): Promise<{ canvas: HTMLCanvasElement; blob: Blob }> {
  // A transparent PNG would turn black.
  const { canvas } = paint(image, edge, undefined, '#fff');
  let blob: Blob | null = null;
  for (const quality of qualities) {
    blob = await encode(canvas, 'image/jpeg', quality);
    if (blob && blob.size <= LIMITS.photoBytes) break;
  }
  if (!blob) throw broken();
  if (blob.size > LIMITS.photoBytes) throw refused('too_big');
  return { canvas, blob };
}

/** WebP, or PNG where the browser cannot write WebP (Safari). Smaller and smaller until it is light. */
async function drawThing(image: ImageBitmap): Promise<{ canvas: HTMLCanvasElement; blob: Blob }> {
  const whole = paint(image, CUT.look);
  const thing = thingIn(whole.pixels());
  if (!thing) throw refused('format');
  let made: { canvas: HTMLCanvasElement; blob: Blob } | null = null;
  for (const edge of CUT.edges) {
    const { canvas } = paint(whole.canvas, edge, thing);
    const blob = await encode(canvas, 'image/webp', CUT.quality);
    if (blob) made = { canvas, blob };
    if (blob && blob.size <= CUT.bytes) break;
  }
  if (!made) throw broken();
  return made;
}

/** The colour behind a sign that does not fill its frame yet. */
const plateOf = (pixels: Pixels): string => {
  const back = backdropOf(pixels);
  return back && back !== 'transparent' ? back : averageColor(pixels);
};
/** One colour behind the whole sign, `transparent`, or `null` when the corners differ: that is a photograph. */
export function backdropOf({ data, width, height }: Pixels): string | null {
  const corners = [0, width - 1, (height - 1) * width, height * width - 1].map((at) => [0, 1, 2, 3].map((part) => data[at * 4 + part] ?? 0));
  if (corners.every(([, , , alpha = 0]) => alpha < 16)) return 'transparent';
  const [first = []] = corners;
  if (corners.some((one) => (one[3] ?? 0) < 240 || one.some((part, i) => Math.abs(part - (first[i] ?? 0)) > 24))) return null;
  return `#${first.slice(0, 3).map((part) => part.toString(16).padStart(2, '0')).join('')}`;
}

/** A wide sign gets room above and below in its own colour, so no letter is lost. A photograph loses its sides instead. */
async function drawLogo(image: ImageBitmap): Promise<{ canvas: HTMLCanvasElement; blob: Blob }> {
  const { width: w, height: h } = image;
  const back = backdropOf(paint(image, TINT_EDGE).pixels());
  const side = back ? Math.max(w, h) : Math.min(w, h);
  let made: { canvas: HTMLCanvasElement; blob: Blob } | null = null;
  for (const edge of [LOGO.px, LOGO.px / 2]) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.max(1, Math.round(Math.min(edge, side)));
    const brush = canvas.getContext('2d');
    if (!brush) throw broken();
    const scale = canvas.width / side;
    brush.imageSmoothingQuality = 'high';
    if (back && back !== 'transparent') {
      brush.fillStyle = back;
      brush.fillRect(0, 0, canvas.width, canvas.width);
    }
    brush.drawImage(image, ((side - w) / 2) * scale, ((side - h) / 2) * scale, w * scale, h * scale);
    const blob = await encode(canvas, 'image/webp', CUT.quality);
    if (blob) made = { canvas, blob };
    if (blob && blob.size <= LOGO.maxBytes) break;
  }
  if (!made) throw broken();
  return made;
}

/**
 * A menu card as a PDF: `null` when the file is something else. It is sent as it is, so whatever the program that made
 * it wrote inside goes too: only the reader sees it, and it is deleted after a day. There is no picture, only the `ref` counts.
 */
export async function menuPdf(file: Blob): Promise<Drawn | null> {
  if (!(await file.slice(0, 5).text()).startsWith('%PDF-')) return null;
  if (file.size > MENU_SCAN.pdfBytes) throw refused('too_big');
  return { blob: new Blob([file], { type: 'application/pdf' }), width: 1, height: 1, color: averageColor({ data: new Uint8ClampedArray(), width: 0, height: 0 }), focal: { x: 0.5, y: 0.5 } };
}

/** The ending that goes with what is really inside. */
export const endingOf = (type: string): 'jpg' | 'png' | 'webp' | 'pdf' =>
  type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : type === 'application/pdf' ? 'pdf' : 'jpg';

/** Shown in the frame until the file arrives. What is transparent has no colour. */
function averageColor({ data }: Pixels): string {
  const sum = [0, 0, 0];
  let seen = 0;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]!;
    seen += alpha;
    for (let c = 0; c < 3; c++) sum[c]! += data[i + c]! * alpha;
  }
  return seen ? `#${sum.map((all) => Math.round(all / seen).toString(16).padStart(2, '0')).join('')}` : '#808080';
}

/**
 * Was this thing cut out of this photograph? Then where it lies in it: give it as `cut.at` and it covers itself exactly.
 * `null`: it comes from another picture and stands in front of the window by its `pose`. Both are addresses from `api.media.url`.
 */
export async function findCut(photoUrl: string, cutUrl: string): Promise<NonNullable<PhotoCut['at']> | null> {
  const open = async (url: string) => {
    const image = new Image();
    if (url.startsWith('http')) image.crossOrigin = 'anonymous';
    image.src = url;
    await image.decode();
    return paint(image, FIT_EDGE).pixels();
  };
  const [photo, thing] = await Promise.all([open(photoUrl), open(cutUrl)]);
  return placeOf(photo, thing);
}

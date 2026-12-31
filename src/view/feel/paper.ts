/** Millimetres. A6 stands by the till, A5 hangs in the window. */
export const PAPER = { A5: [148, 210], A6: [105, 148] } as const;
export type Paper = keyof typeof PAPER;

const POINTS = 72 / 25.4;

/** A one-page PDF with a JPEG as large as fits, in the middle of the sheet. */
export function pdfPage(jpeg: Uint8Array, pixels: { width: number; height: number }, paper: Paper): Uint8Array<ArrayBuffer> {
  const [w, h] = PAPER[paper].map((mm) => mm * POINTS) as [number, number];
  const scale = Math.min(w / pixels.width, h / pixels.height);
  const [iw, ih] = [pixels.width * scale, pixels.height * scale];
  const n = (value: number) => value.toFixed(3);
  const draw = `q ${n(iw)} 0 0 ${n(ih)} ${n((w - iw) / 2)} ${n((h - ih) / 2)} cm /P Do Q`;
  const text = new TextEncoder();
  const parts: Uint8Array[] = [];
  const starts: number[] = [];
  let length = 0;
  const add = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? text.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (body: string, stream?: string | Uint8Array) => {
    starts.push(length);
    add(`${starts.length} 0 obj\n${body}\n`);
    if (stream !== undefined) {
      add('stream\n');
      add(stream);
      add('\nendstream\n');
    }
    add('endobj\n');
  };
  add('%PDF-1.4\n%\u00e2\u00e3\n');
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(w)} ${n(h)}] /Resources << /XObject << /P 4 0 R >> >> /Contents 5 0 R >>`);
  object(`<< /Type /XObject /Subtype /Image /Width ${pixels.width} /Height ${pixels.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
  object(`<< /Length ${draw.length} >>`, draw);
  const table = length;
  add(`xref\n0 ${starts.length + 1}\n0000000000 65535 f \n${starts.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}`);
  add(`trailer\n<< /Size ${starts.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  const file = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    file.set(part, at);
    at += part.length;
  }
  return file;
}

/** Any picture as a page to print. At 300 dots per inch A5 is 1748 × 2480 px, A6 is 1240 × 1748 px. What was transparent is white. */
export async function pdfOf(picture: Blob, paper: Paper): Promise<Blob> {
  const image = await createImageBitmap(picture);
  const { width, height } = image;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('no 2d canvas');
  pen.fillStyle = 'white';
  pen.fillRect(0, 0, width, height);
  pen.drawImage(image, 0, 0);
  image.close();
  const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.95));
  canvas.width = canvas.height = 0;
  if (!jpeg) throw new Error('empty picture');
  return new Blob([pdfPage(new Uint8Array(await jpeg.arrayBuffer()), { width, height }, paper)], { type: 'application/pdf' });
}

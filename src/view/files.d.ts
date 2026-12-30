/** Files that tools/build-view.mjs turns into values. */

declare module '*.css';

declare module '*.woff2' {
  const url: string;
  export default url;
}
declare module '*.png' {
  const url: string;
  export default url;
}
declare module '*.jpg' {
  const url: string;
  export default url;
}
declare module '*.webp' {
  const url: string;
  export default url;
}
declare module '*.avif' {
  const url: string;
  export default url;
}
declare module '*.svg' {
  const url: string;
  export default url;
}
declare module '*.wav' {
  const url: string;
  export default url;
}
declare module '*.mp3' {
  const url: string;
  export default url;
}
declare module '*.glb' {
  const bytes: Uint8Array<ArrayBuffer>;
  export default bytes;
}
/** A bundled module worker as text: `new Blob([source], { type: 'text/javascript' })`. */
declare module 'worker:*' {
  const source: string;
  export default source;
}

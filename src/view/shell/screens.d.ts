/** Default exports of every src/view/<world>/<feature>/index.tsx, collected by tools/build-view.mjs. */
declare module 'tapi:screens' {
  const features: readonly import('./routes').Feature[];
  export default features;
}

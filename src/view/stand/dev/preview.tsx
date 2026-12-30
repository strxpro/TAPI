/** The component on a page, for `check.mjs`. Options come from the address. */
import { createRef, StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Stand3D, type Stand3DHandle, type Stand3DProps } from '../index';

const stand = createRef<Stand3DHandle>();
const log: string[] = [];
let update: ((props: Partial<Stand3DProps> & { shown?: boolean; dark?: boolean }) => void) | null = null;

function Preview() {
  const [{ shown = true, dark = false, ...props }, set] = useState<Partial<Stand3DProps> & { shown?: boolean; dark?: boolean }>({});
  update = (next) => set((before) => ({ ...before, ...next }));
  return (
    <main style={{ background: dark ? '#121214' : '#efeeea', color: dark ? '#fff' : '#111', minHeight: '260vh' }}>
      {shown && (
        <Stand3D
          ref={stand}
          venue="Kawiarnia Pod Wawelem"
          payload="https://tapi.app/s/BR7K2XQM"
          accent="#ff5a36"
          caption="Zbieraj punkty"
          quality="full"
          onReady={(mode) => log.push(`ready:${mode}`)}
          onTouch={() => log.push('touch')}
          {...props}
        />
      )}
    </main>
  );
}

document.body.style.margin = '0';
const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');
createRoot(root).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
Object.assign(window, { preview: { stand, log, set: (props: Partial<Stand3DProps>) => update?.(props) } });

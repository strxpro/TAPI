/** The map with the stand on top of it, as in a sheet: only one of them may hold a WebGL context. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CityMap } from '../../../src/view/map';
import { Stand3D } from '../../../src/view/stand';

function Both() {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <CityMap style={{ position: 'absolute', inset: 0 }} />
      <button type="button" style={{ position: 'absolute', zIndex: 9 }} onClick={() => setOpen(!open)}>Stojak</button>
      {open && <Stand3D venue="Lokal testowy" payload="https://tapi.app/s/BR7K2XQM" quality="full" style={{ position: 'absolute', bottom: 0 }} />}
    </div>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<Both />);

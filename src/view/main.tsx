import { createRoot } from 'react-dom/client';

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');

createRoot(root).render(<h1>TAPI</h1>);

/**
 * Every part of the kit on real screens. Build and look:
 *
 *   node tools/build-view.mjs --entry=src/view/kit/showcase.tsx --out=/tmp/kit.html
 *   open with ?s=city&world=guest&theme=dark
 */
import { createRoot } from 'react-dom/client';
import { fontReady } from './index';
import { setLook, setWorld } from '../theme';
import './showcase.css';
import { SCENES } from './showcase-scenes';

const query = new URLSearchParams(location.search + location.hash.replace('#', '&'));
const name = query.get('s') ?? 'city';
const scene = SCENES[name] ?? SCENES.city;
const theme = query.get('theme');
if (theme === 'dark' || theme === 'light') setLook(theme);
if (scene) setWorld(scene.world);
document.documentElement.style.fontSize = `${Number(query.get('zoom') ?? 100)}%`;
const root = document.getElementById('root');
if (root && scene) void fontReady.then(() => createRoot(root).render(<scene.View />));

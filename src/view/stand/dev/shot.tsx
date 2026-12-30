/** Bare scene and drawing functions for `render.mjs` and `check.mjs`, which drive them from outside. */
import { drawLabel } from '../label';
import { HOME, Spin } from '../motion';
import { Governor } from '../quality';
import { createScene } from '../scene';

Object.assign(window, { stand: { createScene, drawLabel, HOME, Spin, Governor } });

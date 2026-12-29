// Render screenshots/ from the game's own render code, headlessly.
// Uses @napi-rs/canvas when available (NAKPI_CANVAS_PATH or a nearby
// node_modules); the scenes are the same ?shot= states the browser shows.
// Usage: node shots.mjs

import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VIEW } from './game/src/config.js';
import { render } from './game/src/render.js';
import { shotScene } from './game/src/shots.js';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

function loadCanvas() {
  const candidates = [
    process.env.NAPI_CANVAS_PATH,
    '@napi-rs/canvas',
    join(here, '../../check-2026-12-22/scratch-shots/node_modules/@napi-rs/canvas'),
  ].filter(Boolean);
  for (const c of candidates) {
    try { return require(c); } catch { /* try next */ }
  }
  throw new Error('@napi-rs/canvas not found; set NAPI_CANVAS_PATH');
}

const { createCanvas } = loadCanvas();
const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));
mkdirSync(join(here, 'screenshots'), { recursive: true });

for (const shot of shots) {
  const query = new URLSearchParams(shot.query.replace(/^\?/, ''));
  const state = shotScene(query.get('shot') || 'play', Number(query.get('seed') || 1));
  const canvas = createCanvas(VIEW.w, VIEW.h);
  const ctx = canvas.getContext('2d');
  render(ctx, state);
  let quality = 88;
  let buf = canvas.toBuffer('image/jpeg', quality);
  while (buf.length > 250 * 1024 && quality > 40) {
    quality -= 8;
    buf = canvas.toBuffer('image/jpeg', quality);
  }
  writeFileSync(join(here, 'screenshots', shot.name), buf);
  console.log(`${shot.name}: ${VIEW.w}x${VIEW.h} jpeg q${quality}, ${(buf.length / 1024).toFixed(0)} KiB`);
}

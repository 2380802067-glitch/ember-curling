// Ember Ice — Curling Clash: make.fun entrypoint (Node 22+, standard library only).
//
// The game itself is the static site under game/ — open game/index.html in a
// desktop browser, or run `node serve.ts` and visit http://localhost:8080.
// It plays fully offline: plain ES modules on one canvas, synthesised sound,
// no network requests and no external assets.
//
// This program hands the entry in. It copies game/ and screenshots/ from
// beside this file into the output directory (/output in the grader, or
// MAKEFUN_OUTPUT_DIR locally) and writes dossier.json there with the vendored
// make.fun library, under the scorer's caps: at most 4 screenshots of at
// most 256 KiB each, a bounded game tree, and a capped dossier text size.
//
// Local check:  MAKEFUN_OUTPUT_DIR=/tmp/curling-out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const TITLE = 'Ember Ice — Curling Clash';
const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

console.log(`${TITLE}: handing in game/ + screenshots/ -> ${out}`);

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`${TITLE}: dossier.json written (${dossier.length} bytes). Sweep hard!`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`${TITLE}: no dossier.json written — ${err.message}`);
    console.error('Fix the named file, then run this again locally before submitting.');
    process.exitCode = 1;
  } else {
    throw err;
  }
}

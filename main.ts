// Crumble Isles 3D's hand-in program (Node 22, standard library only).
//
// R3: the isle now has two sides (G flips under it for triple Glimmer), a buried Heart that drinks
// Glimmer for healing and lightning shields, three Ancient Relics, and a day-three storm front. The
// four staged screenshots become flip (cover), storm, relic and won.
//
// R2: the run now spans five nights (Night Mites, swarm nights, crafted Sky Anchors and Jump-Pads,
// sky-shards), and screenshots/ holds four staged frames of those features: the swarm at night, a
// Jump-Pad launch toward a shard, a Sky Anchor braced on the rim, and the winning stats screen.
//
// The game itself is game/: plain static files, one index.html and its ES modules, a hand-written
// WebGL renderer and no network request. This program copies game/ and screenshots/ beside it into
// /output and writes /output/dossier.json with the kit's buildDossier, exactly the artifact the
// judge reads; the dossier hashes the copied out/ tree, so game/ and screenshots/ there are the
// bytes that count. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.
//
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.
// Hand it in locally with: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's caps: 160 KiB of dossier text, 4 screenshots under 256 KiB each, 993 entries and
// 48 MiB inside game/, and 1000 bytes per path. Two runs must write the same bytes.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

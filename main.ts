// The Ninth Lantern — hand-in entrypoint.
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with the kit's buildDossier, byte for byte as the gate
// rebuilds it. Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function copyTreeSorted(from: string, to: string): number {
  let count = 0;
  mkdirSync(to, { recursive: true });
  const entries = readdirSync(from, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) {
      count += copyTreeSorted(src, dst);
    } else if (entry.isFile()) {
      cpSync(src, dst);
      count += 1;
    }
  }
  return count;
}

function main(): void {
  const gameDir = join(here, 'game');
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(join(gameDir, 'index.html'))) {
    throw new Error('game/index.html is missing');
  }
  mkdirSync(outputDir, { recursive: true });
  for (const name of ['game', 'screenshots', 'dossier.json']) {
    rmSync(join(outputDir, name), { recursive: true, force: true });
  }
  const gameFiles = copyTreeSorted(gameDir, join(outputDir, 'game'));
  const shotFiles = existsSync(shotsDir)
    ? copyTreeSorted(shotsDir, join(outputDir, 'screenshots'))
    : 0;
  const dossier = buildDossier(here, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 48 * 1024 * 1024,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(
    'The Ninth Lantern: handed in ' + gameFiles + ' game files, ' +
    shotFiles + ' screenshots, dossier ' + dossier.length + ' bytes -> ' + outputDir
  );
}

main();

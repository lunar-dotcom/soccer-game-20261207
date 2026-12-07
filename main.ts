// Verdant Cup Soccer — hand-in program (Node 22, standard library only).
//
// The game itself is the static site under game/ (index.html plus ES modules,
// no network, no build step). This program copies game/ and screenshots/ from
// beside this file into the output directory — /output inside the grader, or
// MAKEFUN_OUTPUT_DIR when run locally — and writes dossier.json there with the
// kit library in vendor/makefun-game.ts, which is copied unchanged.
//
// Grader safety notes, learned the hard way on earlier bounties:
//  - never delete the output directory itself (in the grader it is a
//    root-owned mount point); clear only its contents;
//  - write nothing outside the output directory;
//  - normalize modes (0644 files, 0755 directories) so two runs are
//    byte-identical whatever the checkout's umask was;
//  - copy in sorted order so the result does not depend on readdir order.

import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: only text_max_bytes shapes the dossier bytes; the rest
// make buildDossier refuse an entry the gate would refuse anyway.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function clearDirectoryContents(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function copyTreeSorted(sourceDir: string, targetDir: string): number {
  let copied = 0;
  mkdirSync(targetDir, { recursive: true });
  chmodSync(targetDir, 0o755);
  const entries = readdirSync(sourceDir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const from = join(sourceDir, entry.name);
    const to = join(targetDir, entry.name);
    if (entry.isDirectory()) {
      copied += copyTreeSorted(from, to);
    } else if (entry.isFile()) {
      copyFileSync(from, to);
      chmodSync(to, 0o644);
      copied++;
    }
    // Symlinks and anything exotic are skipped: the gate wants plain files.
  }
  return copied;
}

function handIn(): void {
  clearDirectoryContents(outputDir);
  // Never chmod outputDir itself: in the grader it is a root-owned mount
  // point (mode 0777), and chmod by our user fails with EPERM.
  const gameFiles = copyTreeSorted(join(repoRoot, 'game'), join(outputDir, 'game'));
  let shotFiles = 0;
  const shotsSource = join(repoRoot, 'screenshots');
  if (existsSync(shotsSource)) {
    shotFiles = copyTreeSorted(shotsSource, join(outputDir, 'screenshots'));
  } else {
    mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
    chmodSync(join(outputDir, 'screenshots'), 0o755);
  }
  const dossier = buildDossier(outputDir, caps);
  const dossierPath = join(outputDir, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  chmodSync(dossierPath, 0o644);
  console.log(
    `verdant-cup-soccer: handed in ${gameFiles} game files, ${shotFiles} screenshots, ` +
      `dossier ${Buffer.byteLength(dossier)} bytes -> ${outputDir}`,
  );
}

// When buildDossier refuses, name what is over which cap so a local run
// tells the maker exactly what to fix; the grader keeps its output hidden.
function describeRefusal(err: DossierError): string {
  const lines = [`dossier refused: ${err.message}`];
  const gameDir = join(outputDir, 'game');
  if (existsSync(gameDir)) {
    let files = 0;
    let bytes = 0;
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (entry.isFile()) {
          files++;
          bytes += statSync(path).size;
          const rel = relative(outputDir, path).split(sep).join('/');
          if (Buffer.byteLength(rel) > caps.game_path_max_bytes) {
            lines.push(`  path over ${caps.game_path_max_bytes} bytes: ${rel}`);
          }
        }
      }
    };
    walk(gameDir);
    lines.push(`  game/: ${files} files (cap ${caps.game_max_files}), ${bytes} bytes (cap ${caps.game_max_bytes})`);
  }
  const shotsDir = join(outputDir, 'screenshots');
  if (existsSync(shotsDir)) {
    for (const name of readdirSync(shotsDir).sort()) {
      const size = statSync(join(shotsDir, name)).size;
      const flag = size > caps.screenshots.max_bytes ? '  <-- over cap' : '';
      lines.push(`  screenshots/${name}: ${size} bytes (cap ${caps.screenshots.max_bytes})${flag}`);
    }
  }
  return lines.join('\n');
}

try {
  handIn();
} catch (err) {
  if (err instanceof DossierError) {
    console.error(describeRefusal(err));
    process.exitCode = 1;
  } else {
    throw err;
  }
}

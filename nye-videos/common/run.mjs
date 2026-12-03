// node common/run.mjs <videoDir> search <from> <to>   |   node common/run.mjs <videoDir> run <seed>
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { simulate } from './physics.mjs';
import { NAMES } from './math.mjs';
const [dir, mode, a, b] = process.argv.slice(2);
const scene = await import(pathToFileURL(path.resolve(dir, 'scene.mjs')).href);
if (mode === 'search') {
  for (let sd = +a; sd < +b; sd++) {
    const r = simulate(scene, sd);
    console.log(JSON.stringify({ seed: sd, win: NAMES[r.rank[0]], ...r.summary }));
  }
} else {
  const r = simulate(scene, +a);
  fs.writeFileSync(path.resolve(dir, 'race.json'), JSON.stringify(r));
  console.log('saved', NAMES[r.rank[0]], JSON.stringify(r.summary), 'events', r.events.length);
}

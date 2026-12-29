// Feed the Line without a picture (src/floor/model.ts): plays it with its bot at several frame rates, then as a player who
// does one job at a time. Fails unless the bot gets three stars every time, standing still for at most a fifth of it, and the serial player exactly two.
//   node scripts/floor-sim.mjs [--trace]
import { build } from 'vite';
import { pathToFileURL } from 'node:url';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = mkdtempSync(join(tmpdir(), 'floor-'));
writeFileSync(join(out, 'entry.ts'), `export * from '${process.cwd()}/src/floor/model'; export * from '${process.cwd()}/src/floor/spec';`);
await build({ logLevel: 'silent', build: { lib: { entry: join(out, 'entry.ts'), formats: ['es'], fileName: 'sim' }, outDir: out, emptyOutDir: false } });
const S = await import(pathToFileURL(join(out, 'sim.js')).href); let bad = 0;
for (const [who, hz, want] of [['bot', 60, 3], ['bot', 30, 3], ['bot', 144, 3], ['serial', 60, 2]]) {
  const M = new S.FloorModel(S.AUCKLAND); let idle = 0, busy = 0, two = 0;
  while (!M.done && M.t < 900) { M.step(1 / hz, M.bot(who === 'serial')); const n = Object.values(M.st).filter((q) => q.left > 0).length; if (n) busy += 1 / hz; if (n > 1) two += 1 / hz; if (!M.v) idle += 1 / hz;
    for (const e of M.ev.splice(0)) if (process.argv.includes('--trace') && hz === 60) console.log(`  ${M.t.toFixed(1).padStart(6)} ${e.k} ${e.id} ${e.item || ''}`); }
  console.log(`${who} ${hz} Hz: ${M.done ? 'done' : 'STUCK'} in ${M.t.toFixed(1)} s, ${M.stars()} stars; two or more stations at work ${two.toFixed(0)} s, standing ${idle.toFixed(0)} s`);
  if (who === 'bot' && idle > 0.2 * M.t) { bad++; console.log(`FAIL the bot stands still for ${((100 * idle) / M.t).toFixed(0)}% of its shift: too little to do`); }
  if (M.stars() !== want) { bad++; console.log(`FAIL ${who} at ${hz} Hz: ${M.stars()} stars, wanted ${want}`); }
}
process.exit(bad ? 1 : 0);

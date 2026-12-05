// Tuning harness for the pursuit (src/pursuitSim.ts): bundles it on the fly and plays it with the bot, at the scene's
// own frame rate, then prints the timeline and the score. Fails when the bot misses three stars.
import { build } from 'vite';
import { pathToFileURL } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = mkdtempSync(join(tmpdir(), 'pursuit-'));
await build({ logLevel: 'silent', build: { lib: { entry: 'src/pursuitSim.ts', formats: ['es'], fileName: 'sim' }, outDir: out, emptyOutDir: false } });
const S = await import(pathToFileURL(join(out, 'sim.js')).href);
const g = new S.Pursuit(), bot = new S.Bot(g), dt = 1 / 60; let real = 0, last = '';
const log = (m) => console.log(`${real.toFixed(1).padStart(6)} s  T+${g.hours.toFixed(1).padStart(5)} h  ${m}`);
while (g.phase !== 'won' && g.phase !== 'lost' && real < 900) {
  if (g.phase === 'between') { log(`act one done in ${g.exitH.toFixed(1)} h, Δv ${g.used.toFixed(1)} m/s`); g.startAct2(); bot.stage = 'idle'; }
  const inp = bot.step(dt); for (const [r, a] of bot.puffs) g.puff(r, a);
  g.step(dt, inp); real += dt;
  for (const e of g.ev.splice(0)) if (e !== 'puff' && e !== 'burnOn' && e !== 'burnOff') log(`${e}  range ${(S.range(g.rel) / 1000).toFixed(2)} km`);
  if (g.phase !== last) { log(`phase ${g.phase}`); last = g.phase; }
}
const sc = g.score();
console.log(`\n${g.phase} ${g.why}  stars ${sc.stars}  act one ${g.exitH.toFixed(1)} h (real ${S.REAL_H}, deadline ${S.DEADLINE})  Δv ${g.used.toFixed(1)}/${S.BUDGET}  kos ${sc.kos}  reports ${sc.late1.toFixed(2)} h, ${sc.late2.toFixed(2)} h  hold ${(sc.held * 100).toFixed(0)}%  gas ${(g.gas * 100).toFixed(0)}%  puffs ${g.puffs}  real ${real.toFixed(0)} s`);
if (sc.stars < 3) process.exit(1);

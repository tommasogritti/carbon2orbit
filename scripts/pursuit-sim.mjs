// Tuning harness for the pursuit (src/pursuitSim.ts): bundles it on the fly and plays it with the bot, at the scene's
// own frame rate, then prints the timeline and the score. Fails when either run misses three stars.
import { build } from 'vite';
import { pathToFileURL } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = mkdtempSync(join(tmpdir(), 'pursuit-'));
await build({ logLevel: 'silent', build: { lib: { entry: 'src/pursuitSim.ts', formats: ['es'], fileName: 'sim' }, outDir: out, emptyOutDir: false } });
const S = await import(pathToFileURL(join(out, 'sim.js')).href);
// Two runs: the bot throughout; then act one flown by a stand-in player who presses only what the burn guide shows, a
// quarter of a second late (act two by the bot). --guide or --bot runs one of them; --quiet prints only the results.
const only = process.argv.includes('--guide') ? [true] : process.argv.includes('--bot') ? [false] : [false, true], quiet = process.argv.includes('--quiet');
let failed = false;
for (const GUIDE of only) {
  const g = new S.Pursuit(), bot = new S.Bot(g), guide = new S.Guide(g), lag = [], dt = 1 / 60; let real = 0, last = '', real1 = 0;
  const log = (m) => quiet || console.log(`${real.toFixed(1).padStart(6)} s  T+${g.hours.toFixed(1).padStart(5)} h  ${m}`);
  console.log(GUIDE ? '\n--- act one flown by the burn guide ---' : '--- the bot ---');
  while (g.phase !== 'won' && g.phase !== 'lost' && real < 900) {
    if (g.phase === 'between') { real1 = real; log(`act one done in ${g.exitH.toFixed(1)} h, Δv ${g.used.toFixed(1)} m/s`); g.startAct2(); bot.stage = 'idle'; }
    guide.update();
    let inp = bot.step(dt);
    if (GUIDE && g.act === 1) {
      const k = guide.keys(); lag.push({ ...k, act: guide.stage === 'image' || guide.stage === 'report' });
      const h = lag.length > 15 ? lag.shift() : { ua: 0, ur: 0, act: false };
      inp = { ua: h.ua, ur: h.ur, warp: guide.warp, act: h.act };
    }
    for (const [r, a] of bot.puffs) g.puff(r, a);
    g.step(dt, inp); real += dt;
    for (const e of g.ev.splice(0)) if (!['puff', 'burnOn', 'burnOff', 'deny'].includes(e)) log(`${e}  range ${(S.range(g.rel) / 1000).toFixed(2)} km`);
    if (g.phase !== last) { log(`phase ${g.phase}`); last = g.phase; }
  }
  const sc = g.score();
  console.log(`${quiet ? '' : '\n'}${g.phase} ${g.why}  stars ${sc.stars}  act one ${g.exitH.toFixed(1)} h (real ${S.REAL_H}, deadline ${S.DEADLINE})  Δv ${g.used.toFixed(1)}/${S.BUDGET}  kos ${sc.kos}  reports ${sc.late1.toFixed(2)} h, ${sc.late2.toFixed(2)} h  hold ${(sc.held * 100).toFixed(0)}%  gas ${(g.gas * 100).toFixed(0)}%  puffs ${g.puffs}  real ${real.toFixed(0)} s (act one ${real1.toFixed(0)} s)`);
  if (sc.stars < 3) failed = true;
}
if (failed) process.exit(1);

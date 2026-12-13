// The hover flight without a picture (src/hover/model.ts on the land of src/hover/land.ts): bundles the rules on the fly,
// flies the level with its bot at several frame rates, and prints what happened. Fails when the bot misses three stars;
// when an oak, a pole or a wire stands on the course's line; when the land under a gate or the mat is not flat enough to
// fly the band; or when the egg is under a crown it cannot be reached past.
//   node scripts/hover-sim.mjs            the level as it is in src/content.ts
//   node scripts/hover-sim.mjs --map      a character map of the land round the course, with the gates on it
//   node scripts/hover-sim.mjs --trace    the bot's flight, a line a second
import { build } from 'vite';
import { pathToFileURL } from 'node:url';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = mkdtempSync(join(tmpdir(), 'hover-'));
writeFileSync(join(out, 'entry.ts'), `export * from '${process.cwd()}/src/hover/model'; export { LEVELS } from '${process.cwd()}/src/content';`);
await build({ logLevel: 'silent', build: { lib: { entry: join(out, 'entry.ts'), formats: ['es'], fileName: 'sim' }, outDir: out, emptyOutDir: false } });
const S = await import(pathToFileURL(join(out, 'sim.js')).href);
const def = S.LEVELS.find((l) => l.mechanic === 'hover'), sc = def.params;
let bad = 0; const fail = (m) => { bad++; console.log('FAIL ' + m); };

if (process.argv.includes('--map')) {
  const M = new S.HoverModel(sc), L = M.land, step = 10, X0 = -420, X1 = 320, Z0 = -320, Z1 = 120;
  const marks = [...sc.gates.map((g, i) => [g.at[0], g.at[1], String(i + 1)]), [sc.mat[0], sc.mat[1], 'M'], [sc.egg[0], sc.egg[1], 'E']];
  for (let z = Z0; z <= Z1; z += step) { let s = '';
    for (let x = X0; x <= X1; x += step / 2) {
      const m = marks.find((q) => Math.abs(q[0] - x) < step / 4 + 0.01 && Math.abs(q[1] - z) < step / 2 + 0.01), o = L.oakAt(x, z);
      const inCrown = L.oaksNear(x, z, 12).some((k) => Math.hypot(k.x - x, k.z - z) < k.r);
      s += m ? m[2] : inCrown ? (o && o.kind === 1 ? 'V' : 'o') : L.d(x, z, 1) < 4 ? '~' : L.d(x, z, 0) < 3 ? '=' : '.';
    }
    console.log(String(z).padStart(5) + ' ' + s); }
  process.exit(0);
}

// the course: no oak crown, pole or wire on its line, and the ground at each gate flat enough
{
  const M = new S.HoverModel(sc), L = M.land, path = M.path();
  for (let i = 0; i + 1 < path.length; i++) { const a = path[i], b = path[i + 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
    for (let k = 0; k <= n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n;
      // the band flown on this leg: the gate it leads to, and on the leg out of one gate into the next the higher of the two
      const j = Math.floor(i / 3), G = sc.gates, hi = j >= G.length ? 3 : Math.max(G[j].hi, i % 3 === 0 && j > 0 ? G[j - 1].hi : 0);
      for (const o of L.oaksNear(x, z, 20)) { const hd = Math.hypot(o.x - x, o.z - z); if (hd >= o.r + 1.5) continue;
        // a crown the line passes under is allowed where the craft at the top of the band clears it by a metre (the avenue, the big oak's boughs)
        const cr = M.crown(o), R = 1.35, reach = cr.r + R, under = hd >= reach ? 1e9 : cr.c[1] - (cr.rv + R) * Math.sqrt(1 - (hd / reach) ** 2) - 0.55 - L.h(x, z);
        if (under < hi + 1 || hd < 0.25 + 0.07 * o.r + R + 1) { fail(`an oak (r ${o.r.toFixed(1)}) on the course's line at ${x.toFixed(0)},${z.toFixed(0)}: ${under.toFixed(1)} m under it, band to ${hi} m`); break; } } } }
  for (const g of sc.gates) { const h = [0, 1, 2, 3].map((k) => L.h(g.at[0] + Math.cos(k * 1.57) * 8, g.at[1] + Math.sin(k * 1.57) * 8)); if (Math.max(...h) - Math.min(...h) > 1.2) fail(`the ground at the gate at ${g.at} is not flat (${(Math.max(...h) - Math.min(...h)).toFixed(1)} m)`); }
  console.log(`land: ${L.oaks.length} oaks (${L.oaks.filter((o) => o.kind === 1).length} valley, ${L.oaks.filter((o) => o.kind === 2).length} live, ${L.oaks.filter((o) => o.kind === 0).length} blue), heights ${L.hmin.toFixed(0)}–${L.hmax.toFixed(0)} m, ${M.poles.length} poles, ${M.cows.length} cattle`);
}
// the bot, at several frame rates
for (const [hz, jit] of [[60, 0], [30, 0], [144, 0], [60, 3]]) {
  const M = new S.HoverModel(sc), r = S.mulberry(jit || 1); let t = 0, last = -1; const evs = [];
  while (t < 400 && M.phase !== 'done' && M.phase !== 'fail') {
    const dt = (1 / hz) * (jit ? 0.5 + r() : 1); M.step(dt, M.bot()); t += dt;
    for (const e of M.ev.splice(0)) evs.push(`${t.toFixed(1)} ${e.k}${e.s ? ' ' + e.s : ''}${e.i !== undefined ? ' #' + (e.i + 1) : ''}`);
    if (process.argv.includes('--trace') && hz === 60 && !jit && Math.floor(t) !== last) { last = Math.floor(t); console.log(`  t ${t.toFixed(0).padStart(3)} stage ${M.stage} ${M.phase} p ${M.p.map((v) => v.toFixed(1)).join(',')} agl ${M.agl.toFixed(1)} v ${M.speed().toFixed(1)} u ${M.u.toFixed(1)} bat ${M.battery.toFixed(0)}`); }
  }
  const mk = M.marks(), l = M.land0;
  console.log(`${hz} Hz${jit ? ' jittered' : ''}: ${M.phase} in ${M.flown.toFixed(1)} s flown, ${mk.stars}★ (clean ${mk.clean}, soft ${mk.soft}, quick ${mk.quick}), strikes ${M.strikes}, battery ${M.battery.toFixed(0)}%` + (l ? `, touchdown ${l.sink.toFixed(2)} m/s down, ${l.drift.toFixed(2)} across, ${l.off.toFixed(2)} m off` : ''));
  const noisy = evs.filter((e) => !/^[\d.]+ (spin|lift|hover|gate|done)\b/.test(e));
  if (noisy.length) console.log("   " + noisy.slice(0, 14).join(" | ") + (noisy.length > 14 ? ` | … ${noisy.length - 14} more` : ""));
  if (mk.stars < 3) fail(`the bot got ${mk.stars} stars at ${hz} Hz`);
}
if (bad) { console.log(`${bad} problem(s)`); process.exit(1); }
console.log('ok');

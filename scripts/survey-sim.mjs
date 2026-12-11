// The survey ride without a picture (src/survey/model.ts on the land of src/survey/land.json): bundles the rules on the fly,
// rides the level with its bot at several frame rates, and prints what happened. Fails when the bot misses three stars,
// or when the start, a mark or the site stands where a bike cannot (in the sea, in bush, on a face), or no way leads to it;
// when a pumped jump is not well higher than a hop, or a flip off one cannot be landed; or when the crabs on the shore go wrong.
//   node scripts/survey-sim.mjs            the level as it is in src/content.ts
//   node scripts/survey-sim.mjs --map      a character map of the land, with the marks on it
//   node scripts/survey-sim.mjs --at x,z   what the land is at a place (and the best knoll and cliff-top near it)
//   node scripts/survey-sim.mjs --params f.json   the ride with the params in a file laid over the level's (a second level, tried without adding it)
//   node scripts/survey-sim.mjs --hz 120 --jitter 3   one ride at a frame rate, its frames uneven (the number seeds how)
import { build } from 'vite';
import { pathToFileURL } from 'node:url';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = mkdtempSync(join(tmpdir(), 'survey-'));
writeFileSync(join(out, 'entry.ts'), `export * from '${process.cwd()}/src/survey/model'; export * from '${process.cwd()}/src/survey/land'; export { Crabs, HID } from '${process.cwd()}/src/survey/crabs'; export { LEVELS } from '${process.cwd()}/src/content';`);
await build({ logLevel: 'silent', build: { lib: { entry: join(out, 'entry.ts'), formats: ['es'], fileName: 'sim' }, outDir: out, emptyOutDir: false } });
const S = await import(pathToFileURL(join(out, 'sim.js')).href);
const arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] || ''; };
const def = S.LEVELS.find((l) => l.mechanic === 'survey'), p = arg('--params') ? { ...def.params, ...JSON.parse(readFileSync(arg('--params'), 'utf8')) } : def.params;
const L = S.buildLand(JSON.parse(readFileSync('src/survey/land.json', 'utf8')), S.clearOf(p));   // (the level's own land: its humps keep off the level's places)

if (process.argv.includes('--map')) {
  const ch = ' .:-=+*#%@', step = 50, marks = [...p.marks.map((m, i) => [m[0], m[1], String(i + 1)]), [p.site[0], p.site[1], 'X'], [p.start[0], p.start[1], 'S'], ...(p.egg ? [[p.egg[0], p.egg[1], 'E']] : []), ...(p.secret ? [[p.secret[0], p.secret[1], '?']] : []), ...(p.powerups || []).map((q) => [q[1], q[2], 'K']), ...(p.flocks || []).map((q) => [q[0], q[1], 'o'])];
  for (let z = L.z0; z < L.z0 + L.n * L.step; z += step * 2) { let s = '';
    for (let x = L.x0; x < L.x0 + L.n * L.step; x += step) { const [h, , grow] = S.at(L, x, z); const m = marks.find((q) => Math.abs(q[0] - x) <= step / 2 && Math.abs(q[1] - z) <= step); s += m ? m[2] : h < 0.4 ? ' ' : grow > 1.5 ? '"' : ch[Math.min(9, 1 + Math.floor(h / 30))]; }
    console.log(String(Math.round(z)).padStart(6) + ' ' + s); }
  process.exit(0);
}
if (arg('--at') !== null) {
  for (const pt of arg('--at').split(';')) { const [x, z] = pt.split(',').map(Number), [h, coast, grow, wet] = S.at(L, x, z);
    let knoll = [x, z, h], cliff = null;
    for (let dz = -140; dz <= 140; dz += 10) for (let dx = -140; dx <= 140; dx += 10) { const [hh, cc, gg] = S.at(L, x + dx, z + dz); const g = Math.hypot(S.heightAt(L, x + dx + 8, z + dz) - S.heightAt(L, x + dx - 8, z + dz), S.heightAt(L, x + dx, z + dz + 8) - S.heightAt(L, x + dx, z + dz - 8)) / 16;
      if (hh > knoll[2] && cc > 70 && gg < 0.5) knoll = [x + dx, z + dz, hh]; if (cc > 75 && cc < 110 && g < 0.25 && gg < 0.5 && (!cliff || Math.hypot(dx, dz) < Math.hypot(cliff[0] - x, cliff[1] - z))) cliff = [x + dx, z + dz, hh, cc]; }
    console.log(`${x},${z}: h ${h.toFixed(1)} coast ${coast.toFixed(0)} grow ${grow.toFixed(1)} wet ${wet.toFixed(2)} · knoll ${knoll.map((v) => v.toFixed(0))} · cliff-top ${cliff ? cliff.map((v) => v.toFixed(0)) : 'none'}`); }
  process.exit(0);
}
{ // a place a rider is sent to has to be ground a bike can stand on, with a way to it that crosses no face
  const stops = [['the start', p.start], ...p.marks.map((m, i) => ['mark ' + (i + 1), m]), ['the site', p.site]];
  const bad = stops.flatMap(([name, [x, z]], i) => {
    if (i > 0) { const [fx, fz] = stops[i - 1][1]; if (Math.hypot(x - fx, z - fz) > 80 && S.route(L, [fx, fz], [x, z]).length < 2) return [`no way for a bike from ${stops[i - 1][0]} to ${name} (${x}, ${z}): is it under a cliff?`]; }
    const [h, coast, grow] = S.at(L, x, z), slope = Math.hypot(S.heightAt(L, x + 6, z) - S.heightAt(L, x - 6, z), S.heightAt(L, x, z + 6) - S.heightAt(L, x, z - 6)) / 12;
    const why = h < 3 ? 'in or at the sea' : coast < 30 ? 'on the shore' : grow > S.WALL * 0.8 ? 'in scrub no bike can enter' : slope > 0.6 ? `on a face (slope ${slope.toFixed(2)})` : '';
    return why ? [`${name} (${x}, ${z}) stands ${why}`] : []; });
  // the things to find are not on the way, but they must be somewhere a bike can get to
  for (const [name, q] of [['the egg', p.egg], ['the secret', p.secret], ...(p.powerups || []).map((u) => ['the power-up ' + u[0], [u[1], u[2]]])]) { if (!q) continue;
    if (S.at(L, q[0], q[1])[2] > S.WALL * 0.8) bad.push(`${name} (${q[0]}, ${q[1]}) stands in scrub no bike can enter`); else if (S.route(L, [p.start[0], p.start[1]], [q[0], q[1]]).length < 2) bad.push(`no way for a bike from the start to ${name} (${q[0]}, ${q[1]})`); }
  if (bad.length) { console.log(bad.join('\n')); process.exit(1); } }
/** One ride with the bot: at a frame rate, its frames even or (seeded by `uneven`) uneven with the odd long one, as a browser's are. */
function ride(hz, uneven, say) {
  const g = new S.Survey(L, p), bot = new S.Bot(g), dt = 1 / hz; let dist = 0, vmax = 0, px = g.x, pz = g.z, scrub = 0, bumps = 0, seed = uneven;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), step = () => (!uneven ? dt : rnd() < 0.03 ? 0.05 : dt * (0.6 + 1.6 * rnd()));
  if (say) console.log(`standing on the land: ${g.props.count[1]} cabbage trees, ${g.props.count[6]} kānuka, ${g.props.count[5]} shrubs, ${g.props.count[2]} flax, ${g.props.count[3]} toetoe, ${g.props.count[4]} rocks`);
  const log = (m) => say && console.log(`${g.t.toFixed(1).padStart(6)} s  (${g.x.toFixed(0)}, ${g.z.toFixed(0)}) ${g.y.toFixed(0)} m  ${(g.v * 3.6).toFixed(0)} km/h  ${m}`);
  while (!g.done && g.t < 1200) {
    const d = step(); g.step(d, bot.step(d)); dist += Math.hypot(g.x - px, g.z - pz); px = g.x; pz = g.z; vmax = Math.max(vmax, g.v); if (S.at(L, g.x, g.z)[2] > 1) scrub += d;
    for (const e of g.ev.splice(0)) { if (e.startsWith('bump') || e === 'wall') bumps++; if (!e.startsWith('land') && e !== 'hop') log(e.startsWith('mark:') ? `mark ${+e.slice(5) + 1}: ${p.marks[+e.slice(5)][2]}` : e); }
  }
  return { ok: g.done && g.stars === 3, line: `${g.done ? 'staked' : 'NOT finished'} in ${g.t.toFixed(1)} s (par ${p.par}), ${(dist / 1000).toFixed(2)} km, top ${(vmax * 3.6).toFixed(0)} km/h, ${scrub.toFixed(1)} s in scrub, ${bumps} bump${bumps === 1 ? '' : 's'}, ${g.crashes} spills: ${g.stars} stars` };
}
// The scene steps the rules by the display's own frames, so the bot has to do as well at other rates and when frames come unevenly:
// with --hz or --jitter, that one ride; without, the ride at 60 a second in full and then the others in a line each.
const one = arg('--hz') !== null || arg('--jitter') !== null, rides = one ? [[+arg('--hz') || 60, +arg('--jitter') || 0]] : [[60, 0], [30, 0], [120, 0], [144, 0], [60, 1], [120, 2]]; let bad = false;
rides.forEach(([hz, uneven], i) => { const r = ride(hz, uneven, i === 0); console.log(`${i ? `at ${hz} frames a second${uneven ? ', uneven' : ''}: ` : ''}${r.line}`); if (!r.ok) bad = true; });
if (bad) { console.error('the bot missed three stars'); process.exit(1); }
if (!one) { // jumps and tricks, off level ground and at three frame rates: a tap, a full pump, a backflip let go of past the half, and one tried off a tap
  let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), runs = [], q = { ...p, flocks: [], herds: [] }, mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (let i = 0; runs.length < 60 && i < 60000; i++) { const x = p.site[0] - 300 + 1500 * rnd(), z = p.site[1] - 2900 + 2900 * rnd(), hd = 6.283 * rnd(), [h, c, gr] = S.at(L, x, z); let ok = h > 8 && c > 80 && gr < 0.2;
    for (let d = 0; d < 60 && ok; d += 3) { const a = S.at(L, x + Math.sin(hd) * d, z - Math.cos(hd) * d); ok = Math.abs(a[0] - h) < 0.05 * d + 0.25 && a[2] < 0.4; } if (ok) runs.push([x, z, hd]); }
  const jump = ([x, z, hd], hz, hold, flip) => { const g = new S.Survey(L, q), r = { air: 0, trick: '', spill: '' }; Object.assign(g, { x, z, hd, v: 15 }); g.by = g.y = S.heightAt(L, x, z); let up = false;
    for (let i = 0; i < 5 * hz; i++) { const t = i / hz; g.step(1 / hz, { thr: g.v < 15 && !g.air ? 1 : 0, brake: up && flip && Math.abs(g.flip) < 3.6 ? 1 : 0, steer: 0, hop: t >= 1 - hold && t < 1, act: false, slide: up && flip && Math.abs(g.flip) < 3.6 });
      if (g.air && t > 0.9) { up = true; r.air = g.airT; } for (const e of g.ev.splice(0)) { if (e.startsWith('trick:')) r.trick = e.slice(6); if (e.startsWith('spill:')) { r.spill = e.slice(6); return r; } } if (up && !g.air) break; } return r; };
  for (const hz of [30, 60, 144]) { const clear = runs.filter((r) => !jump(r, hz, 0.6, false).spill), tap = mid(clear.map((r) => jump(r, hz, 0.05, false).air)), pump = mid(clear.map((r) => jump(r, hz, 0.6, false).air)), flips = clear.map((r) => jump(r, hz, 0.6, true)), short = clear.map((r) => jump(r, hz, 0.05, true)), n = flips.filter((r) => r.trick === 'BACKFLIP' && !r.spill).length, m = short.filter((r) => r.spill).length;
    console.log(`jumps at ${hz} frames a second: a tap ${tap.toFixed(2)} s in the air, a full pump ${pump.toFixed(2)} s; a backflip off a pump landed ${n} times in ${clear.length}, off a tap spilled ${m} times in ${clear.length}`);
    if (clear.length < 20 || pump < 1.5 * tap || n < 0.9 * clear.length || m < 0.9 * clear.length) { console.error('the jumps or the tricks have gone wrong'); process.exitCode = 1; } }
  // the crabs, ridden through where they are thickest: none under a wheel (a frame or two in all is let go), none gone down into sand, and prints behind them
  const C0 = new S.Crabs(L), spots = []; for (let z = -2900; z < 300; z += 20) for (let x = -700; x < 1100; x += 20) { const h = S.heightAt(L, x, z); if (h < 0.1 || h > 1) continue; C0.live.clear(); C0.look(x, z, true); const n = [...C0.live.values()].filter((c) => Math.hypot(c.x - x, c.z - z) < 8).length; if (n > 8) spots.push([x, z]); }
  let hit = 0, steps = 0, dug = 0, prints = 0, rides = 0; for (let k = 0; k < 48 && spots.length; k++) { const [sx, sz] = spots[(k * 7) % spots.length], v = [4, 9, 16, 26][k % 4], hd = k * 0.71, fx = Math.sin(hd), fz = -Math.cos(hd), C = new S.Crabs(L); rides++;
    for (let t = 0; t < 60 / v; t += 1 / 60) { const x = sx + fx * (v * t - 30), z = sz + fz * (v * t - 30); C.step(1 / 60, { x, z, crs: hd, v, up: 0 }, t + k); for (const c of C.live.values()) { steps++; if (c.act === S.HID && c.sand > 0.6 && c.lap.h > 0.1) dug++; for (const o of [0.7, -0.7]) if (Math.hypot(c.x - x - fx * o, c.z - z - fz * o) < 0.1 * c.size + 0.05 && c.sink < 0.6) hit++; } } prints += C.prints.made; }
  console.log(`crabs: ${spots.length} places with nine or more, ${rides} rides through them: a wheel on one for ${hit} frames, one down in sand ${dug} of ${steps}, ${Math.round(prints / Math.max(1, rides))} prints a ride`); if (hit > 12 || dug > steps * 0.002 || (rides && prints < 100 * rides)) { console.error('the crabs have gone wrong'); process.exitCode = 1; } }

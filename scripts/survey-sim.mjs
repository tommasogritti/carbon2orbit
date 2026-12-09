// The survey ride without a picture (src/survey/model.ts on the land of src/survey/land.json): bundles the rules on the fly,
// rides the level with its bot at several frame rates, and prints what happened. Fails when the bot misses three stars,
// or when the start, a mark or the site stands where a bike cannot (in the sea, in bush, on a face), or no way leads to it.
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
writeFileSync(join(out, 'entry.ts'), `export * from '${process.cwd()}/src/survey/model'; export * from '${process.cwd()}/src/survey/land'; export { LEVELS } from '${process.cwd()}/src/content';`);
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

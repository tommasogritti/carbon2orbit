// What the `grain` level says in plain words (spec §10.29), with no Phaser in it: the checklist's verdicts, what to do
// about each, what every row does, the two job cards, and the coach's advice. All of it is read from the rules
// (model.ts): nothing here decides a pass, and every sentence about a row was checked by stepping that row in the model.
import { SolidModel, HybridModel, Design, HDesign, Trace, HTrace, Verdict, HVerdict, clamp } from './model';
import type { Check, Job } from '../scenes/guide';   // the shared guide's shapes (types only: no Phaser comes with them)

export const S_KEYS = ['core', 'bore', 'points', 'depth', 'length', 'throat'] as const;
export const H_KEYS = ['ports', 'port', 'length', 'inj', 'ox'] as const;
/** A pressure in MPa beside its limit: to one place, to two when it is within 0.1 of the limit (so 4.07 against 4.0 does not read as 4.0), to three if two would still show the limit itself. */
export const mpa = (p: number, lim: number) => { if (Math.abs(p - lim) >= 0.1e6) return (p / 1e6).toFixed(1); const s = (p / 1e6).toFixed(2); return p !== lim && s === (lim / 1e6).toFixed(2) ? (p / 1e6).toFixed(3) : s; };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fAt = (tr: Trace, t: number) => tr.F[Math.min(tr.F.length - 1, Math.round(t / tr.dt))] || 0;


// ------------------------------------------------------------------ act one
/** How the thrust misses the box, if it does. */
export type Push = 'ok' | 'weak' | 'weakFirst' | 'falls' | 'strong' | 'climbs';
export function pushOf(m: SolidModel, tr: Trace, v: Verdict): Push {
  const b = m.sp.band;
  if (!v.hiOk) return tr.F.findIndex((f) => f > b.hi) * tr.dt < b.t0 + 0.25 ? 'strong' : 'climbs';
  if (v.loOk) return 'ok';
  let any = false; for (let t = b.t0; t <= b.t1 + 1e-9; t += 0.05) if (fAt(tr, t) >= b.lo) any = true;
  return !any ? 'weak' : fAt(tr, b.t0) >= b.lo ? 'falls' : fAt(tr, b.t1) >= b.lo ? 'weakFirst' : 'weak';
}
const PUSH: Record<Push, string> = { ok: 'in the box', weak: 'too weak', weakFirst: 'too weak at first', falls: 'falls out of the box', strong: 'too strong', climbs: 'climbs out of the box' };
/** Where on the trace the thrust misses the box worst: the time, the thrust there, and which way the box is. */
export function pushMiss(m: SolidModel, tr: Trace, v: Verdict): { t: number; f: number; up: boolean } | undefined {
  const b = m.sp.band, p = pushOf(m, tr, v); if (p === 'ok') return undefined;
  if (p === 'strong' || p === 'climbs') { let k = 0; tr.F.forEach((f, i) => { if (f > tr.F[k]) k = i; }); return { t: k * tr.dt, f: tr.F[k], up: false }; }
  let t0 = b.t0, f0 = 1e9; for (let t = b.t0; t <= b.t1 + 1e-9; t += 0.05) { const f = fAt(tr, t); if (f < f0 - 1) { f0 = f; t0 = t; } }
  return { t: t0, f: f0, up: true };
}
/** Act one's checklist: the push, the burn, the pressure and the total, for a prediction or a firing. */
export function solidChecks(m: SolidModel, tr: Trace, v: Verdict): Check[] {
  const sp = m.sp, b = sp.band, lim = (sp.pLimit / 1e6).toFixed(1);
  const none = (key: string, name: string): Check => ({ key, name, ok: false, off: true, word: '', nums: '–', say: '' });
  if (v.burst) return [none('push', 'PUSH'), none('burn', 'BURN'), { key: 'press', name: 'PRESSURE', ok: false, word: 'the case splits', nums: `${(tr.peak / 1e6).toFixed(1)} of ${lim} MPa`, say: 'the case splits', first: true }, none('total', 'TOTAL PUSH')];
  const p = pushOf(m, tr, v), short = tr.tb < b.t1, range = `${Math.round(v.fMin)} to ${Math.round(v.fMax)} N`;
  return [
    { key: 'push', name: 'PUSH', ok: p === 'ok', word: PUSH[p], nums: p === 'ok' ? range : `${range}, wants ${b.lo} to ${b.hi}`, say: p === 'falls' || p === 'climbs' ? 'the push ' + PUSH[p] : PUSH[p] },
    !v.endOk ? { key: 'burn', name: 'BURN', ok: false, word: 'too long', nums: `${tr.tb.toFixed(1)} s, wants out by ${b.end}`, say: 'burns too long' }
      : short ? { key: 'burn', name: 'BURN', ok: false, word: 'too short', nums: `${tr.tb.toFixed(1)} s, wants ${b.t1} or more`, say: 'burns out too soon' }
      : { key: 'burn', name: 'BURN', ok: true, word: 'out in time', nums: `${tr.tb.toFixed(1)} s, by ${b.end}`, say: '' },
    { key: 'press', name: 'PRESSURE', ok: v.peakOk, word: v.peakOk ? 'under the limit' : 'over the limit', nums: `${mpa(tr.peak, sp.pLimit)} of ${lim} MPa`, say: 'over the pressure limit', first: true },
    { key: 'total', name: 'TOTAL PUSH', ok: v.impOk, word: v.impOk ? 'enough' : 'too little', nums: v.impOk ? `${Math.round(tr.impulse)} N·s` : `${Math.round(tr.impulse)} N·s, wants ${sp.impulse}`, say: 'too little push in total' },
  ];
}
/** What to change for the worst thing wrong with act one's design: one sentence, naming rows. */
export function solidFix(m: SolidModel, tr: Trace, v: Verdict): string {
  if (v.ok) return '';
  const k = m.kind(), b = m.sp.band, p = pushOf(m, tr, v), pts = k === 'slots' ? 'SLOTS' : 'POINTS', star = k === 'star' || k === 'slots';
  if (v.burst || !v.peakOk) return 'A wider THROAT lowers the pressure; so does a shorter grain';
  if (p === 'strong') return 'A wider THROAT lowers the push all the way; so does a shorter grain';
  if (p === 'climbs') return k === 'tube' ? 'A tube’s push always climbs: try another CORE' : star ? `More ${pts} or a deeper DEPTH start it higher and flatten it; then a wider THROAT brings it down` : 'A wider THROAT brings it down';
  if (p === 'weakFirst') return k === 'tube' ? 'A tube’s push always climbs: try another CORE, or a wider BORE for more push at the start' : star ? `More ${pts} or a deeper DEPTH start it higher` : 'A narrower THROAT or a longer grain lifts it all the way';
  if (p === 'weak') return k === 'tube' ? 'A narrower THROAT or a longer grain lifts it; another CORE flattens it' : 'A narrower THROAT or a longer grain lifts it all the way';
  if (p === 'falls') return tr.tb < b.t1 ? 'It burns out too soon: a narrower BORE leaves more fuel to burn, and a wider THROAT burns it slower' : star ? `A shallower DEPTH or fewer ${pts} start it lower and hold it up longer; a longer grain lifts it all the way` : 'A longer grain or a narrower THROAT lifts it all the way';
  if (!v.endOk) return 'A narrower THROAT or a longer grain burns it faster; a wider BORE leaves less to burn';
  return 'A longer grain holds more fuel; so does a narrower BORE';
}
/** A miss as one number, nought when the design fits: how far the thrust is outside the box across it, over the top anywhere, the pressure over its limit, the burn past its end and the total short. The coach scores a row's neighbours with it. */
export function solidMiss(m: SolidModel, tr: Trace, v: Verdict): number {
  if (v.ok) return 0; const sp = m.sp, b = sp.band; if (v.burst) return 6;
  let band = 0, n = 0; for (let t = b.t0; t <= b.t1 + 1e-9; t += 0.05) { const f = fAt(tr, t); band += Math.max(0, (b.lo - f) / b.lo) + Math.max(0, (f - b.hi) / b.hi); n++; }
  return 0.02 + (2 * band) / n + Math.max(0, (v.fMax - b.hi) / b.hi) + 2 * Math.max(0, (tr.peak - sp.pLimit) / sp.pLimit) + (v.endOk ? 0 : 0.3 + Math.max(0, tr.tb - b.end) / b.end) + Math.max(0, (sp.impulse - tr.impulse) / sp.impulse);
}
/** What changed between two predictions, in a few words: "A higher start, a shorter burn". */
export function solidDelta(m: SolidModel, prev: Trace, tr: Trace): string {
  const b = m.sp.band, f0 = fAt(prev, b.t0), f1 = fAt(tr, b.t0), out: string[] = [];
  if (prev.burst >= 0 || tr.burst >= 0) return '';
  if (f1 > f0 * 1.05) out.push('a higher start'); else if (f1 < f0 * 0.95) out.push('a lower start');
  if (tr.tb < prev.tb - 0.12) out.push('a shorter burn'); else if (tr.tb > prev.tb + 0.12) out.push('a longer burn');
  return out.length ? cap(out.join(', ')) : 'Little changed';
}
/** What the core's shape does to the push, for the label under the section. */
export const SHAPE_SAYS = { progressive: 'the push climbs as it burns', neutral: 'the push stays flat', regressive: 'the push falls as it burns' } as const;
/** What a row of act one does, for the line under the rows. Row 6 casts, row 7 goes on. */
export function solidTip(m: SolidModel, row: number, weeks: number): string {
  const k = m.kind();
  if (row === 0) return 'CORE: the shape of the hole down the fuel. It decides whether the push climbs, stays flat or falls as the fuel burns.';
  if (row === 1) return k === 'tube' ? 'BORE: a wider hole has more surface burning at the start, so more push at first, and less fuel, so a shorter burn.' : k === 'rod' ? 'BORE: a wider tube round the rod is more push, a much shorter burn, and less fuel.' : 'BORE: a wider hole in the middle leaves less fuel: a shorter burn and less push in total.';
  if (row === 2) return k === 'tube' || k === 'rod' ? `${k === 'tube' ? 'A tube' : 'A rod and tube'} has no points to set.` : `${k === 'slots' ? 'SLOTS: more slots' : 'POINTS: more points'} are more surface burning at the start: a higher start and a shorter burn, flatter or falling.`;
  if (row === 3) return k === 'tube' ? 'A tube has no depth to set.' : k === 'rod' ? 'ROD: a thicker rod is a little more fuel and a little more push. The push stays flat while the rod lasts.' : `DEPTH: deeper ${k === 'slots' ? 'slots' : 'points'} start the push much higher and it falls away, with more pressure. Shallower: a weak start that climbs.`;
  if (row === 4) return 'LENGTH: a longer grain is more push and more pressure all the way, and a shorter burn.';
  if (row === 5) return 'THROAT: the nozzle’s neck. Narrower is more pressure and more push, and a shorter burn; wider is the reverse.';
  if (row === 6) return `Cast this grain and fire it on the stand: ${weeks} weeks. Space or Enter.`;
  return 'On to part two, the booster. Space.';
}
/** A step of a row, as the coach names it: "a longer grain". */
function solidStep(m: SolidModel, key: (typeof S_KEYS)[number], dir: number): string {
  const k = m.kind();
  if (key === 'core') return 'another shape for the hole';
  if (key === 'bore') return dir > 0 ? 'a wider hole' : 'a narrower hole';
  if (key === 'points') return (dir > 0 ? 'more ' : 'fewer ') + (k === 'slots' ? 'slots' : 'points');
  if (key === 'depth') return k === 'rod' ? (dir > 0 ? 'a thicker rod' : 'a thinner rod') : (dir > 0 ? 'deeper ' : 'shallower ') + (k === 'slots' ? 'slots' : 'points');
  if (key === 'length') return dir > 0 ? 'a longer grain, more push all the way' : 'a shorter grain, less push and pressure';
  return dir > 0 ? 'a wider throat, less push and pressure' : 'a narrower throat, more push and a shorter burn';
}

// ------------------------------------------------------------------ act two
/** Act two's checklist: the mass, the Mach number, the pressure, the flame and the case, and what three stars want. */
export function hybridChecks(m: HybridModel, tr: HTrace, v: HVerdict): Check[] {
  const sp = m.sp, light = tr.launch <= sp.mass.launch + 1e-9, lim = (sp.pLimit / 1e6).toFixed(1), st = sp.stars;
  return [
    { key: 'mass', name: 'MASS', ok: light, word: light ? '' : 'too heavy', nums: `${tr.launch.toFixed(1)} of ${sp.mass.launch} kg`, say: 'too heavy', first: true },
    v.through ? { key: 'mach', name: 'SPEED', ok: false, off: true, word: '', nums: '–', say: '' }
      : { key: 'mach', name: 'SPEED', ok: v.machOk, word: v.machOk ? 'fast enough' : 'too slow', nums: `Mach ${tr.mach.toFixed(2)}${v.machOk ? '' : ', wants ' + sp.flight.mach}`, say: 'too slow' },
    { key: 'press', name: 'PRESSURE', ok: v.peakOk, word: v.peakOk ? 'under the limit' : 'over the limit', nums: `${mpa(tr.peak, sp.pLimit)} of ${lim} MPa`, say: 'over the pressure limit' },
    { key: 'flame', name: 'FLAME', ok: !v.through, word: v.through ? 'reaches the case' : 'stays off the case', nums: v.through ? `after ${tr.tb.toFixed(0)} s` : `${Math.round(tr.sliver * 100)} % of the fuel left`, say: 'the flame reaches the case' },
    { key: 'stars', name: 'FOR 3 STARS', star: true, ok: v.q3 && !v.through, word: v.through ? '' : v.clean ? 'clean' : v.lightOk ? 'light' : 'not clean, not light', nums: v.through ? '–' : v.q3 ? (v.clean ? `${Math.round(tr.sliver * 100)} % fuel left` : `${tr.launch.toFixed(1)} kg`) : `${Math.round(st.sliver3 * 100)} % left or ${st.light3} kg`, say: '' },
  ];
}
/** What to change for the worst thing wrong with the booster: one sentence, naming rows. */
export function hybridFix(m: HybridModel, tr: HTrace, v: HVerdict): string {
  const sp = m.sp, n = sp.ports[m.d.ports];
  if (tr.launch > sp.mass.launch + 1e-9) return 'Less OXIDISER, or a shorter grain';
  if (v.through) return n > 1 ? 'Fewer PORTS leave more fuel between a port and the case; or a bigger INJECTOR and less OXIDISER, for a shorter burn' : 'A bigger INJECTOR or less OXIDISER makes a shorter burn; a smaller PORT leaves more fuel to burn through';
  if (!v.peakOk) return 'A smaller INJECTOR lets less oxidiser in: less pressure, for longer';
  if (!v.machOk) return tr.end === 'starved' ? 'The tank could no longer push the oxidiser in: a smaller INJECTOR' : 'More OXIDISER, if the mass allows, or a longer grain';
  return '';
}
export function hybridMiss(m: HybridModel, tr: HTrace, v: HVerdict): number {
  const sp = m.sp, over = tr.launch - sp.mass.launch;
  if (over > 1e-9) return 8 + over / sp.mass.launch;
  if (v.ok) return 0;
  return 0.02 + (v.through ? 3 + tr.oxLeft : 4 * Math.max(0, (sp.flight.mach - tr.mach) / sp.flight.mach)) + (v.peakOk ? 0 : 1 + (5 * (tr.peak - sp.pLimit)) / sp.pLimit);
}
export function hybridDelta(m: HybridModel, prev: HTrace, tr: HTrace): string {
  const out: string[] = [];
  if (Math.abs(tr.mach - prev.mach) >= 0.02 && tr.end !== 'through' && prev.end !== 'through') out.push(tr.mach > prev.mach ? 'faster' : 'slower');
  if (tr.tb < prev.tb - 0.4) out.push('a shorter burn'); else if (tr.tb > prev.tb + 0.4) out.push('a longer burn');
  if (Math.abs(tr.launch - prev.launch) >= 0.3) out.push(tr.launch > prev.launch ? 'heavier' : 'lighter');
  return out.length ? cap(out.join(', ')) : 'Little changed';
}
/** What a row of act two does. Row 5 fires, row 6 signs off. */
export function hybridTip(row: number): string {
  return ['PORTS: holes down the fuel. More of them burn more surface, but leave less fuel between each hole and the case, so the flame gets there sooner.',
    'PORT: how wide the holes start. A small effect: wider leaves a little less fuel before the case.',
    'LENGTH: a longer grain burns more fuel at once: more push and more speed, and more mass.',
    'INJECTOR: a bigger one lets the oxidiser in faster: more push and pressure for a shorter time. It adds no speed.',
    'OXIDISER: more of it is a longer burn and more speed, and more mass.',
    'Fire this booster on the stand. Space or Enter.', 'Sign off the firing that passed: the level ends. Space.'][row] || '';
}
function hybridStep(key: (typeof H_KEYS)[number], dir: number): string {
  if (key === 'ports') return dir > 0 ? 'more holes, more surface burning' : 'fewer holes, more fuel before the case';
  if (key === 'port') return dir > 0 ? 'wider holes to start with' : 'narrower holes to start with';
  if (key === 'length') return dir > 0 ? 'a longer grain, more push and speed' : 'a shorter grain, lighter';
  if (key === 'inj') return dir > 0 ? 'a bigger injector, a shorter and harder burn' : 'a smaller injector, less pressure';
  return dir > 0 ? 'more oxidiser, a longer burn and more speed' : 'less oxidiser, lighter';
}

// ------------------------------------------------------------------ the coach's advice
/** The row to change next and which way, what that step is in words, and every step of every row that brings the design nearer (`better[row]`: left, right). */
export interface Advice { row: number; dir: number; step: string; better: [boolean, boolean][] }
/** Each row's two neighbours are tried and scored by `miss`: a step that lowers it is `better` (a green arrow). The step advised is one towards `near`, the design that fits with the fewest changes, once the search for it has finished (that way is short, and it ends on a design that also fits if the guess is off); until then, the neighbour with the lowest miss. Of the steps towards `near`, the shape (`wrap`) comes first, since it decides what the other rows are; then the row the player is on (`sel`) until it is where it should be, so the same key is pressed again and the rows are not hopped between; then whichever row's step lowers the miss most, so that the first thing the coach asks for is seen to help. */
function advise<D extends Record<string, number>, K extends string & keyof D>(keys: readonly K[], d: D, cand: (k: K, dir: number) => D | undefined, miss: (d: D) => number, near: () => D | undefined, step: (k: K, dir: number) => string, sel = -1, wrap?: K, len = 0): Advice | undefined {
  const cur = miss(d), better = keys.map(() => [false, false] as [boolean, boolean]); let best: { row: number; dir: number; s: number } | undefined;
  keys.forEach((k, row) => [-1, 1].forEach((dir, j) => { const c = cand(k, dir); if (!c) return; const s = miss(c); if (s < cur - 1e-6) { better[row][j] = true; if (!best || s < best.s) best = { row, dir, s }; } }));
  const n = near();
  if (n) {
    const todo: { row: number; dir: number; s: number }[] = [];
    for (let row = 0; row < keys.length; row++) { const k = keys[row]; if (n[k] === d[k]) continue; let dir = k === wrap ? ((n[k] - d[k] + len) % len <= len / 2 ? 1 : -1) : n[k] > d[k] ? 1 : -1; let c = cand(k, dir); if (!c) { if (k === wrap && (c = cand(k, -dir))) dir = -dir; else continue; } todo.push({ row, dir, s: miss(c) }); if (k === wrap) break; }
    if (todo.length) { const p = keys[todo[0].row] === wrap ? todo[0] : todo.find((q) => q.row === sel) || todo.reduce((x, y) => (y.s < x.s - 1e-6 ? y : x)); best = { row: p.row, dir: p.dir, s: 0 }; better[p.row][p.dir > 0 ? 1 : 0] = true; }
  }
  return best ? { row: best.row, dir: best.dir, step: step(keys[best.row], best.dir), better } : undefined;
}
/** The burn rates a design must fit at to be a safe bet: the rate as far as it is known, and, while it is a guess, six tenths of the way to each end of the guess (the rules' own test of a robust design). */
export const rates = (a: number, known: boolean, band: [number, number]) => (known ? [a] : [a, a * (1 - 0.6 * (1 - band[0])), a * (1 + 0.6 * (band[1] - 1))]);
/** Is act one's design a safe bet: does a clean firing of it fit at every one of those rates? On the firing's own grid, which is finer than the search's. */
export const solidSure = (m: SolidModel, d: Design = m.d) => rates(m.aEst(), m.aKnown, m.sp.aBand).every((k) => m.judge(m.fire(d, [], k)).ok);
export const hybridSure = (m: HybridModel, d: HDesign = m.d) => m.light(d) && rates(m.aEst(), m.aKnown, m.sp.aBand).every((k) => m.judge(m.fire(d, k)).ok);
/** Where the coach heads: of the designs the search found, the one fewest changes away that is a safe bet. */
const HEAD = new WeakMap<object, { a: number; d: Record<string, number> }>();
/** The coach keeps heading for the same design while the player is within three rows of it and the rate is the same, so its steps run down the rows in order and do not hop about. */
function held<D extends Record<string, number>>(m: { aEst(): number; d: D; apart(p: D, q: D): number }, find: () => D | undefined): D | undefined {
  const h = HEAD.get(m); if (h && h.a === m.aEst() && m.apart(m.d, h.d as D) < 40) return h.d as D;
  const d = find(); if (d) HEAD.set(m, { a: m.aEst(), d }); return d;
}
function nearSolid(m: SolidModel): Design | undefined {
  const list = m.search().finish().map((p) => ({ d: p.d, c: m.apart(m.d, p.d) - p.margin })).sort((x, y) => x.c - y.c);
  for (const p of list.slice(0, 60)) if (solidSure(m, p.d)) return p.d;
  return m.nearest(m.d)?.d;
}
function nearHybrid(m: HybridModel): HDesign | undefined {
  const list = m.search().finish().map((p) => ({ d: p.d, c: m.apart(m.d, p.d) - p.score * 0.01 })).sort((x, y) => x.c - y.c);
  for (const p of list.slice(0, 60)) if (hybridSure(m, p.d)) return p.d;
  return m.nearest(m.d)?.d;
}
/** The coach's next step for act one's design. `ready`: the search for designs that fit has finished, so the nearest can be asked for. */
export function adviseSolid(m: SolidModel, ready: boolean, sel = -1): Advice | undefined {
  const sp = m.sp, d = m.d, a = m.aEst();
  const off = (k: string, q: Design) => { const kk = m.kind(q); return (k === 'points' && (kk === 'tube' || kk === 'rod')) || (k === 'depth' && kk === 'tube'); };
  const cand = (k: (typeof S_KEYS)[number], dir: number) => { if (off(k, d)) return undefined; const n = k === 'core' ? sp.cores.length : sp[k].length, v = k === 'core' ? (d.core + dir + n) % n : clamp(d[k] + dir, 0, n - 1); if (v === d[k]) return undefined; const c = { ...d, [k]: v }; return m.fits(c) ? c : undefined; };
  const miss = (q: Design) => { const tr = m.predict(q, a); return solidMiss(m, tr, m.judge(tr)); };
  return advise(S_KEYS, d as Design & Record<string, number>, cand as any, miss as any, () => (ready ? (held(m as any, () => nearSolid(m) as any) as any) : undefined), (k, dir) => solidStep(m, k as any, dir), sel, 'core', sp.cores.length);
}
export function adviseHybrid(m: HybridModel, ready: boolean, sel = -1): Advice | undefined {
  const sp = m.sp, d = m.d, a = m.aEst();
  const cand = (k: (typeof H_KEYS)[number], dir: number) => { const v = clamp(d[k] + dir, 0, sp[k].length - 1); if (v === d[k]) return undefined; const c = { ...d, [k]: v }; return m.fits(c) ? c : undefined; };
  const miss = (q: HDesign) => { const tr = m.fire(q, a); return hybridMiss(m, tr, m.judge(tr)); };
  return advise(H_KEYS, d as HDesign & Record<string, number>, cand as any, miss as any, () => (ready ? (held(m as any, () => nearHybrid(m) as any) as any) : undefined), (k, dir) => hybridStep(k as any, dir), sel);
}

// ------------------------------------------------------------------ the job cards
/** The card at the start of each act: three short lines in big type, and under them what the stars want. Every number is the level's own. */
export function jobCard(act: 'solid' | 'hybrid', sp: SolidModel['sp'], hp: HybridModel['sp']): Job {
  const b = sp.band, w = sp.weeks;
  if (act === 'solid') return { kicker: 'PART 1 OF 2 · THE TEST MOTOR',
    job: `Make this small motor push between ${b.lo} and ${b.hi} N until ${+b.t1} seconds after it lights, never harder, and be burnt out by ${+b.end}.`,
    how: 'The shape of the hole in its fuel decides the push. Change the rows on the right until the dashed line runs through the green box.',
    then: 'Cast it, pouring slowly, and fire it on the stand.',
    small: `The checklist at the bottom left ticks each thing the design must do and says in words what is wrong (the box runs from ${b.t0} to ${+b.t1} s; the pressure must stay under ${(sp.pLimit / 1e6).toFixed(0)} MPa, and the push must add up to ${sp.impulse} N·s). Each cast and firing costs ${w.cycle} weeks. Three stars: a firing that fits by week ${w.s3}; two by week ${w.s2}.` };
  const st = hp.stars;
  return { kicker: 'PART 2 OF 2 · THE HYBRID BOOSTER',
    job: `Size this booster so that the rocket it pushes reaches Mach ${hp.flight.mach} at burnout, weighs no more than ${hp.mass.launch} kg at launch, and the flame never reaches the case.`,
    how: 'Liquid oxidiser is pushed down holes in the fuel, which burns back towards the case. Change the rows on the right until every line of the checklist is ticked.',
    then: 'Fire it on the stand, and sign it off.',
    small: `The chamber must also stay under ${(hp.pLimit / 1e6).toFixed(0)} MPa. The first firing measures how fast the fuel burns back, and is not counted. Three stars: a booster that is clean (${Math.round(st.sliver3 * 100)} % of its fuel or less left, the tank empty) or light (${st.light3} kg or less), within ${st.fires3} firings after the measuring one, on a firing the model said would pass.`,
    src: 'Until mid-2009 the team tested at a quarry in Manukau (NZ Herald, October 2009). The stand and its numbers are the game’s own.' };
}

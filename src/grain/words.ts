// What the `grain` level says in plain words (spec §10.29), with no Phaser in it: the checklist's verdicts, what to do
// about each, what every row does, the two job cards, and the coach's advice. All of it is read from the rules
// (model.ts): nothing here decides a pass, and every sentence about a row was checked by stepping that row in the model.
import { SolidModel, HybridModel, Design, HDesign, Trace, HTrace, Verdict, HVerdict, CORE_NAME, clamp } from './model';
import type { Check, Job } from '../scenes/guide';   // the shared guide's shapes (types only: no Phaser comes with them)

export const S_KEYS = ['core', 'bore', 'points', 'depth', 'length', 'throat'] as const;
export const H_KEYS = ['ports', 'port', 'length', 'inj', 'ox'] as const;
/** A pressure in MPa beside its limit: to one place, to two when it is within 0.1 of the limit (so 4.07 against 4.0 does not read as 4.0), to three if two would still show the limit itself. */
export const mpa = (p: number, lim: number) => { if (Math.abs(p - lim) >= 0.1e6) return (p / 1e6).toFixed(1); const s = (p / 1e6).toFixed(2); return p !== lim && s === (lim / 1e6).toFixed(2) ? (p / 1e6).toFixed(3) : s; };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1), low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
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
  if (v.burst || !v.peakOk) return 'A wider THROAT lowers the pressure; so does a shorter LENGTH';
  if (p === 'strong') return 'A wider THROAT lowers the push all the way; so does a shorter LENGTH';
  if (p === 'climbs') return k === 'tube' ? 'A tube’s push always climbs: try another CORE' : star ? `More ${pts} or a deeper DEPTH start it higher and flatten it; then a wider THROAT brings it down` : 'A wider THROAT brings it down';
  if (p === 'weakFirst') return k === 'tube' ? 'A tube’s push always climbs: try another CORE, or a wider BORE for more push at the start' : star ? `More ${pts} or a deeper DEPTH start it higher` : 'A narrower THROAT or a longer LENGTH lifts it all the way';
  if (p === 'weak') return k === 'tube' ? 'A narrower THROAT or a longer LENGTH lifts it; another CORE flattens it' : 'A narrower THROAT or a longer LENGTH lifts it all the way';
  if (p === 'falls') return tr.tb < b.t1 ? 'It burns out too soon: a narrower BORE leaves more fuel to burn, and a wider THROAT burns it slower' : star ? `A shallower DEPTH or fewer ${pts} start it lower and hold it up longer; a longer LENGTH lifts it all the way` : 'A longer LENGTH or a narrower THROAT lifts it all the way';
  if (!v.endOk) return 'A narrower THROAT or a longer LENGTH burns it faster; a wider BORE leaves less to burn';
  return 'A longer LENGTH holds more fuel; so does a narrower BORE';
}
/** A miss as one number, nought when the design fits: how far the thrust is outside the box across it, over the top anywhere, the pressure over its limit, the burn past its end and the total short. The coach scores a row's neighbours with it. */
export function solidMiss(m: SolidModel, tr: Trace, v: Verdict): number {
  if (v.ok) return 0; const sp = m.sp, b = sp.band; if (v.burst) return 6;
  let band = 0, n = 0; for (let t = b.t0; t <= b.t1 + 1e-9; t += 0.05) { const f = fAt(tr, t); band += Math.max(0, (b.lo - f) / b.lo) + Math.max(0, (f - b.hi) / b.hi); n++; }
  return 0.02 + (2 * band) / n + Math.max(0, (v.fMax - b.hi) / b.hi) + 2 * Math.max(0, (tr.peak - sp.pLimit) / sp.pLimit) + (v.endOk ? 0 : 0.3 + Math.max(0, tr.tb - b.end) / b.end) + Math.max(0, (sp.impulse - tr.impulse) / sp.impulse);
}
/** What the core's shape does to the push. */
export const SHAPE_SAYS = { progressive: 'the push climbs as it burns', neutral: 'the push stays flat', regressive: 'the push falls as it burns' } as const;
const SAID = new WeakMap<SolidModel, Map<string, string>>();
/** The same, for the label under the section and the banner, and for a shape whose push climbs how it does beside a tube's with the other rows the same (the push late in the burn over the push early in it, from the prediction). `still`: the shape before did the same. */
export function shapeSays(m: SolidModel, d: Design = m.d, still = false): string {
  const a = m.aEst(), key = a + '|' + S_KEYS.map((k) => d[k]).join(); let memo = SAID.get(m); if (!memo) SAID.set(m, (memo = new Map())); let s = memo.get(key);
  if (s === undefined) {
    const sh = m.shape(d), tube = { ...d, core: m.sp.cores.indexOf('tube') }; s = SHAPE_SAYS[sh];
    if (sh === 'progressive' && m.kind(d) !== 'tube' && tube.core >= 0 && m.fits(tube)) {
      const climb = (q: Trace) => fAt(q, 0.8 * q.tb) / Math.max(1, fAt(q, 0.2 * q.tb)), c = climb(m.predict(d, a)), t = climb(m.predict(tube, a));
      s += c < t * 0.95 ? ', less than a TUBE’s' : c > t * 1.05 ? ', more than a TUBE’s' : ', as much as a TUBE’s';
    }
    if (memo.size > 400) memo.clear(); memo.set(key, s);
  }
  return still ? s.replace('the push climbs', 'the push still climbs').replace('the push falls', 'the push still falls') : s;
}
/** What a row of act one does, for the line under the rows. Row 6 casts, row 7 goes on. */
export function solidTip(m: SolidModel, row: number, weeks: number): string {
  const k = m.kind();
  if (row === 0) return 'CORE: the shape of the hole down the fuel. It decides whether the push climbs, stays flat or falls as the fuel burns.';
  if (row === 1) return k === 'tube' ? 'BORE: a wider hole has more surface burning at the start, so more push at first, and less fuel, so a shorter burn.' : k === 'rod' ? 'BORE: a wider tube round the rod is more push, a much shorter burn, and less fuel.' : 'BORE: a wider hole in the middle leaves less fuel: a shorter burn and less push in total.';
  if (row === 2) return k === 'tube' || k === 'rod' ? `${k === 'tube' ? 'A tube' : 'A rod and tube'} has no points to set.` : `${k === 'slots' ? 'SLOTS: more slots' : 'POINTS: more points'} are more surface burning at the start: a higher start and a shorter burn, flatter or falling.`;
  if (row === 3) return k === 'tube' ? 'A tube has no depth to set.' : k === 'rod' ? 'ROD: a thicker rod is a little more fuel and a little more push. The push stays flat while the rod lasts.' : `DEPTH: deeper ${k === 'slots' ? 'slots' : 'points'} start the push much higher and it falls away, with more pressure. Shallower: a weak start that climbs.`;
  if (row === 4) return 'LENGTH: a longer block of fuel is more push and more pressure all the way, and a shorter burn.';
  if (row === 5) return 'THROAT: the nozzle’s neck. Narrower is more pressure and more push, and a shorter burn; wider is the reverse.';
  if (row === 6) return `Cast this fuel and fire it on the test stand: ${weeks} weeks. Space or Enter.`;
  return 'On to part two, the booster. Space.';
}
/** A step of a row, as the coach names it, with what it is for: "longer, for more push all the way". */
function solidStep(m: SolidModel, key: (typeof S_KEYS)[number], dir: number): string {
  const k = m.kind();
  if (key === 'core') return 'another shape for the hole';
  if (key === 'bore') return dir > 0 ? 'a wider hole, for a shorter burn' : 'a narrower hole, for a longer burn';
  if (key === 'points') return (dir > 0 ? 'more ' : 'fewer ') + (k === 'slots' ? 'slots' : 'points') + (dir > 0 ? ', for a higher start' : ', for a lower start');
  if (key === 'depth') return k === 'rod' ? (dir > 0 ? 'a thicker rod, for a little more push' : 'a thinner rod, for a little less push') : (dir > 0 ? 'deeper ' : 'shallower ') + (k === 'slots' ? 'slots' : 'points') + (dir > 0 ? ', for a much higher start' : ', for a lower start');
  if (key === 'length') return dir > 0 ? 'longer, for more push all the way' : 'shorter, for less push and pressure';
  return dir > 0 ? 'a wider throat, less push and pressure' : 'a narrower throat, more push and a shorter burn';
}
/** The same step once taken, to head the sentence about what it did: "Longer". */
function solidStepName(m: SolidModel, key: (typeof S_KEYS)[number], dir: number): string {
  const k = m.kind(), up = dir > 0;
  if (key === 'bore') return up ? 'Wider BORE' : 'Narrower BORE';
  if (key === 'points') return (up ? 'More ' : 'Fewer ') + (k === 'slots' ? 'SLOTS' : 'POINTS');
  if (key === 'depth') return k === 'rod' ? (up ? 'Thicker ROD' : 'Thinner ROD') : up ? 'Deeper' : 'Shallower';
  if (key === 'length') return up ? 'Longer' : 'Shorter';
  return up ? 'Wider THROAT' : 'Narrower THROAT';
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
    { key: 'stars', name: 'FOR 3 STARS', star: true, ok: v.q3 && !v.through, word: v.through ? '' : v.lightOk ? `light enough: ${tr.launch.toFixed(1)} kg` : v.clean ? `clean: ${Math.round(tr.sliver * 100)} % of the fuel left` : `not yet: ${st.light3} kg, or burn all but ${Math.round(st.sliver3 * 100)} % of the fuel`, nums: v.through ? '–' : '', say: '' },
  ];
}
/** What to change for the worst thing wrong with the booster: one sentence, naming rows. */
export function hybridFix(m: HybridModel, tr: HTrace, v: HVerdict): string {
  const sp = m.sp, n = sp.ports[m.d.ports];
  if (tr.launch > sp.mass.launch + 1e-9) return 'Less OXIDISER, or a shorter LENGTH';
  if (v.through) return n > 1 ? 'Fewer PORTS leave more fuel between a port and the case; or a bigger INJECTOR and less OXIDISER, for a shorter burn' : 'A bigger INJECTOR or less OXIDISER makes a shorter burn; a smaller PORT leaves more fuel to burn through';
  if (!v.peakOk) return 'A smaller INJECTOR lets less oxidiser in: less pressure, for longer';
  if (!v.machOk) return tr.end === 'starved' ? 'The tank could no longer push the oxidiser in: a smaller INJECTOR' : 'More OXIDISER, if the mass allows, or a longer LENGTH';
  return '';
}
export function hybridMiss(m: HybridModel, tr: HTrace, v: HVerdict): number {
  const sp = m.sp, over = tr.launch - sp.mass.launch;
  if (over > 1e-9) return 8 + over / sp.mass.launch;
  if (v.ok) return 0;
  return 0.02 + (v.through ? 3 + tr.oxLeft : 4 * Math.max(0, (sp.flight.mach - tr.mach) / sp.flight.mach)) + (v.peakOk ? 0 : 1 + (5 * (tr.peak - sp.pLimit)) / sp.pLimit);
}
/** What a row of act two does. Row 5 fires, row 6 signs off. */
export function hybridTip(row: number): string {
  return ['PORTS: holes down the fuel. More of them burn more surface, but leave less fuel between each hole and the case, so the flame gets there sooner.',
    'PORT: how wide the holes start. A small effect: wider leaves a little less fuel before the case.',
    'LENGTH: a longer block of fuel burns more of it at once: more push and more speed, and more mass.',
    'INJECTOR: a bigger one lets the oxidiser in faster: more push and pressure for a shorter time. It adds no speed.',
    'OXIDISER: more of it is a longer burn and more speed, and more mass.',
    'Fire this booster on the test stand. Space or Enter.', 'Sign off the firing that passed: the level ends. Space.'][row] || '';
}
function hybridStep(key: (typeof H_KEYS)[number], dir: number): string {
  if (key === 'ports') return dir > 0 ? 'more holes, more surface burning' : 'fewer holes, more fuel before the case';
  if (key === 'port') return dir > 0 ? 'wider holes to start with' : 'narrower holes to start with';
  if (key === 'length') return dir > 0 ? 'longer, for more push and speed' : 'shorter, and lighter';
  if (key === 'inj') return dir > 0 ? 'a bigger injector, a shorter and harder burn' : 'a smaller injector, less pressure';
  return dir > 0 ? 'more oxidiser, a longer burn and more speed' : 'less oxidiser, lighter';
}
const H_NAME: Record<(typeof H_KEYS)[number], [string, string]> = { ports: ['Fewer PORTS', 'More PORTS'], port: ['Narrower PORT', 'Wider PORT'], length: ['Shorter', 'Longer'], inj: ['Smaller INJECTOR', 'Bigger INJECTOR'], ox: ['Less OXIDISER', 'More OXIDISER'] };

// ------------------------------------------------------------------ what a change did, in the checklist's words
/** A line of the checklist whose verdict a change turned: `ok`, it is now ticked. `star`: the three-star line. */
export interface Flip { key: string; ok: boolean; star?: boolean }
/** What a change did: a sentence or two ("Longer: more push, a shorter burn, but it now burns out too soon. Still: too weak."), and the lines it turned. */
export interface Change { text: string; flips: Flip[] }
const NOW_OK: Record<string, string> = { push: 'the push is now in the box', burn: 'it now burns out in time', press: 'the pressure is now under the limit', total: 'the total push is now enough', mass: 'it is now light enough', mach: 'it is now fast enough', flame: 'the flame now stays off the case' };
/** A line that has just become a cross, or a cross of another kind, as a clause: "it now burns out too soon". */
const nowBad = (c: Check) => (c.say.startsWith('the ') ? 'now ' + c.say : c.say.startsWith('burns') ? 'it now ' + c.say : c.key === 'total' ? 'the total push is now too little' : 'it is now ' + c.say);
/** A cross that stays a cross with another word. A push that was too weak and now starts in the box, or ends in it, is said to: that is nearer. */
const nowTurned = (c: Check, p: Check) => (c.key === 'push' && p.word === 'too weak' && c.word === 'falls out of the box' ? 'the push now starts in the box, then falls out of it' : c.key === 'push' && p.word === 'too weak' && c.word === 'too weak at first' ? 'the push now gets into the box, late' : nowBad(c));
/** The failing lines in a few words, as the shared guide's `headline` has them (which this file, having no Phaser in it, cannot import). */
const heads = (cs: Check[]) => cs.filter((c) => !c.ok && !c.off && !c.star).sort((a, b) => (b.first ? 1 : 0) - (a.first ? 1 : 0)).map((c) => c.say).slice(0, 2).join(', and ');
/** The sentence: the step, what moved (`deltas`), the lines now ticked, a push that came nearer, then "but" and the ticks lost and the crosses that changed their word; and, with `still`, the crosses that stay as they were. */
function changed(step: string, deltas: string[], a: Check[], b: Check[], still = true): Change {
  const won: string[] = [], lost: string[] = [], turned: string[] = [], rest: Check[] = [], flips: Flip[] = [];
  b.forEach((c, i) => {
    const p = a[i]; if (c.off || p.off) return void (!c.off && !c.ok && !c.star && rest.push(c));
    if (c.ok !== p.ok) { flips.push({ key: c.key, ok: c.ok, star: c.star }); if (c.star) return; if (c.ok) won.push(c.key === 'burn' && p.word === 'too short' ? 'it now burns long enough' : NOW_OK[c.key]); else lost.push(nowBad(c)); }
    else if (!c.ok && !c.star) { if (c.say !== p.say) { const t = nowTurned(c, p); (t === nowBad(c) ? lost : turned).push(t); } else rest.push(c); }
  });
  let s = [deltas.join(', '), won.join(', and '), turned.join(', and ')].filter(Boolean).join('; ');
  if (lost.length) s += (s ? ', but ' : '') + lost.join(', and ');
  return { text: `${step}: ${s || 'little changed'}.${still && rest.length ? ` Still: ${low(heads(rest))}.` : ''}`, flips };
}
/** How act one's prediction moved: the push while it burns in the box, and how long it burns. */
function solidDeltas(m: SolidModel, prev: Trace, tr: Trace): string[] {
  if (prev.burst >= 0 || tr.burst >= 0) return [];
  const b = m.sp.band, mean = (q: Trace) => { let s = 0, n = 0; for (let t = b.t0; t <= Math.min(b.t1, q.tb) + 1e-9; t += 0.05) { s += fAt(q, t); n++; } return n ? s / n : 0; }, f0 = mean(prev), f1 = mean(tr), out: string[] = [];
  if (f1 > f0 * 1.02) out.push('more push'); else if (f1 < f0 * 0.98) out.push('less push');
  if (tr.tb < prev.tb - 0.05) out.push('a shorter burn'); else if (tr.tb > prev.tb + 0.05) out.push('a longer burn');
  return out;
}
/** What a change to act one's row `key` did. `was`: the design before it; the model holds the design after. */
export function solidChange(m: SolidModel, key: (typeof S_KEYS)[number], dir: number, was: Design, prev: Trace, pv: Verdict, tr: Trace, v: Verdict): Change {
  const a = solidChecks(m, prev, pv), b = solidChecks(m, tr, v);
  if (key === 'core') { const sh = m.shape(); return changed(CORE_NAME[m.kind()], [shapeSays(m, m.d, sh !== 'neutral' && m.shape(was) === sh)], a, b, false); }
  return changed(solidStepName(m, key, dir), solidDeltas(m, prev, tr), a, b);
}
/** What a change to act two's row `key` did. */
export function hybridChange(m: HybridModel, key: (typeof H_KEYS)[number], dir: number, prev: HTrace, pv: HVerdict, tr: HTrace, v: HVerdict): Change {
  const out: string[] = [];
  if (Math.abs(tr.mach - prev.mach) >= 0.02 && !v.through && !pv.through) out.push(tr.mach > prev.mach ? 'more speed' : 'less speed');
  if (tr.tb < prev.tb - 0.4) out.push('a shorter burn'); else if (tr.tb > prev.tb + 0.4) out.push('a longer burn');
  if (Math.abs(tr.launch - prev.launch) >= 0.3) out.push(tr.launch > prev.launch ? 'heavier' : 'lighter');
  if ((!v.peakOk || !pv.peakOk) && Math.abs(tr.peak - prev.peak) > 0.01 * prev.peak) out.push(tr.peak > prev.peak ? 'more pressure' : 'less pressure');
  return changed(H_NAME[key][dir > 0 ? 1 : 0], out, hybridChecks(m, prev, pv), hybridChecks(m, tr, v));
}

// ------------------------------------------------------------------ the coach's advice
/**
 * The row to change next and which way, what that step is in words, and every step of every row that brings the design
 * nearer (`better[row]`: left, right). `led`: the step is on the way to a design found, not only the neighbour that
 * misses least. `more`: how many more presses of this same step follow it on that way. `cost`: the step turns these
 * lines of the checklist from a tick to a cross (their names), and they are ticked again `back` steps later on the way.
 * `flat`: the step is a change of shape, towards one whose push stays flat. `prep`: the step is on the way, but the
 * design misses by more after it than before; `why` is then the sentence that says what it is for (the line of the
 * checklist it saves for the step that follows, in the level's words and checked against the model), and `done` what
 * is so once it is taken.
 */
export interface Advice { row: number; dir: number; step: string; better: [boolean, boolean][]; led: boolean; more: number; cost?: { names: string[]; back: number }; flat?: boolean; prep?: boolean; why?: string; done?: string }
/** What `advise` needs to know of an act: its rows; a design one step along a row from another (undefined if there is none, or it cannot be built); a design's checklist as bits (`mask`, a bit for each of `names` that is ticked) and its miss as one number; a row a design does not have; a step in words; and the row that goes round (the shape) with how many values it has. */
interface Way<D, K> { keys: readonly K[]; fits: (q: D) => boolean; cand: (q: D, k: K, dir: number) => D | undefined; look: (q: D) => { mask: number; miss: number }; names: string[]; off?: (q: D, k: K) => boolean; step: (k: K, dir: number) => string; wrap?: K; len?: number; flat?: (q: D) => boolean;
  /** Line `i` of a design's checklist: its key, its word, and the number behind it. */
  line: (q: D, i: number) => { key: string; word: string; val: number };
  /** A step as a thing ("a narrower hole"); and, for a step that saves the line `key`, what it does about it and what is then so, where the level has better words than the general ones. */
  thing: (k: K, dir: number) => string; gives?: (k: K, dir: number, key: string) => [string, string] | undefined;
  /** Is a design a safe bet (does it fit even if the guessed rate is off)? And what the thing designed is called, and what it does when every line is ticked. */
  sure: (q: D) => boolean; it: string; passes: string }
const bits = (x: number) => { let n = 0; for (; x; x &= x - 1) n++; return n; };
/** What a step back is for, by the line it saves for the step after it (its key, or its key and the word it would have had): which way that line's number has to go, what the step does about it, what the design then still does, and what is so once the step is taken. */
const SAVES: Record<string, [number, string, string, string]> = {
  'burn/too short': [1, 'makes the burn longer', 'still burns long enough', 'The burn is longer now'], 'burn': [-1, 'makes the burn shorter', 'still burns out in time', 'The burn is shorter now'],
  'push/too strong': [-1, 'lowers the push', 'does not push too hard', 'The push is lower now'], 'push/climbs out of the box': [-1, 'lowers the push', 'does not push too hard', 'The push is lower now'], 'push': [1, 'lifts the push', 'still pushes hard enough', 'The push is higher now'],
  'press': [-1, 'lowers the pressure', 'stays under the pressure limit', 'The pressure is lower now'], 'total': [1, 'adds to the push in total', 'still has enough push in total', 'There is more push in total now'],
  'mass': [-1, 'saves weight', 'is still light enough', 'It is lighter now'], 'mach': [1, 'adds speed', 'is still fast enough', 'It is faster now'], 'flame': [1, 'leaves more fuel on the case at the end', 'still keeps the flame off the case', 'More fuel is left on the case now'],
};
/**
 * Why the step `f` (the first of the way `h` from `d`) comes first although the design misses by more after it: the
 * steps after it are tried without it, and the first line of the checklist that one of them would then lose is the
 * line it saves. That is said only if the model agrees that the step moves that line's number the right way. If no
 * line is saved but the steps after it would, without it, reach a design that fits and is no safe bet, the step is
 * there for the margin, and that is said. Otherwise the sentence says no more than that the design headed for needs
 * the step and the steps after it make it up.
 */
function whyFirst<D extends Record<string, number>, K extends string & keyof D>(w: Way<D, K>, d: D, h: { row: number; dir: number; mask: number }[]): { why: string; done?: string } {
  const keys = w.keys, f = h[0], thing = w.thing(keys[f.row], f.dir), first = w.cand(d, keys[f.row], f.dir)!, full = (1 << w.names.length) - 1; let q: D | undefined = d;
  for (let j = 1; j < h.length && q; j++) {
    q = w.cand(q, keys[h[j].row], h[j].dir); if (!q) break;
    const lk = w.look(q).mask, lost = h[j].mask & ~lk;
    if (!lost && lk === full && !w.sure(q)) return { why: `${cap(thing)} first: with that ${w.it} still ${w.passes} if the fuel burns a little faster or slower than the guess. It costs a little for now.`, done: 'The margin for a wrong guess is in now.' };
    if (!lost) continue;
    const i = w.names.findIndex((_, n) => lost & (1 << n)), l = w.line(q, i), s = SAVES[l.key + '/' + l.word] || SAVES[l.key]; if (!s) break;
    if ((w.line(first, i).val - w.line(d, i).val) * s[0] <= 0) break;   // the step does not move that line the way the sentence would say
    const own = w.gives?.(keys[f.row], f.dir, l.key + '/' + l.word);
    return { why: `${cap(thing)} first: that ${own ? own[0] : s[1]}, so it ${s[2]} with ${w.thing(keys[h[j].row], h[j].dir)} next.`, done: `${own ? own[1] : s[3]}.` };
  }
  return { why: `${cap(thing)} first: the design this is heading for needs it. It costs a little for now, and the steps after it more than make it up.` };
}
/**
 * The way from design `d` to `n`, a step of one row at a time, each towards `n` (the shape apart: that is changed first,
 * by `advise`). Of all the orders the steps could be taken in, the one that turns the fewest ticks into crosses; then the
 * one with the fewest changes of row, starting on row `sel` if it can; then the one whose designs on the way miss least.
 * Each step: its row and direction, the ticks it loses (bits), and the checklist and the miss after it. Undefined when there is no
 * way through designs that can be built, or too many to look at. A step after which the design misses by more than
 * before counts against an order (three changes of row's worth), so the first thing asked for is seen to help if any
 * order allows; and so does an order that fits before its end (the first design seen to fit should be the one headed for).
 */
export function hops<D extends Record<string, number>, K extends string & keyof D>(w: Way<D, K>, d: D, n: D, sel = -1): { row: number; dir: number; lose: number; mask: number; miss: number }[] | undefined {
  const dims: { row: number; k: K; dir: number; n: number }[] = [];
  w.keys.forEach((k, row) => { if (k !== w.wrap && n[k] !== d[k] && !w.off?.(d, k)) dims.push({ row, k, dir: n[k] > d[k] ? 1 : -1, n: Math.abs(n[k] - d[k]) }); });
  let size = 1; for (const q of dims) size *= q.n + 1; if (size > 300) return undefined;
  const at = (o: number[]) => { const q: Record<string, number> = { ...d }; dims.forEach((m, i) => (q[m.k] = d[m.k] + m.dir * o[i])); return q as D; };
  const memo = new Map<string, { c: number; i: number }>(), full = (1 << w.names.length) - 1;
  const go = (o: number[], last: number): { c: number; i: number } => {
    const key = o.join() + '|' + last, got = memo.get(key); if (got) return got;
    let r = { c: 1e9, i: -1 }, end = true; const here = at(o), hk = w.look(here), hm = hk.mask;
    dims.forEach((m, i) => {
      if (o[i] >= m.n) return; end = false; const nx = w.cand(here, m.k, m.dir); if (!nx) return;
      const o2 = o.slice(); o2[i]++; const lk = w.look(nx), there = o2.every((x, j) => x >= dims[j].n);
      const c = 100 * bits(hm & ~lk.mask) + (i === last ? 0 : 1) + (lk.miss > hk.miss + 1e-6 ? 3 : 0) + (lk.mask === full && !there ? 30 : 0) + 0.02 * lk.miss + go(o2, i).c; if (c < r.c) r = { c, i };
    });
    if (end) r = { c: 0, i: -1 }; memo.set(key, r); return r;
  };
  const out: { row: number; dir: number; lose: number; mask: number; miss: number }[] = []; let o = dims.map(() => 0), last = dims.findIndex((m) => m.row === sel), cur = d;
  for (;;) {
    const r = go(o, last); if (r.c >= 1e8) return undefined; if (r.i < 0) return out;
    const m = dims[r.i], nx = w.cand(cur, m.k, m.dir)!, b = w.look(nx).mask; out.push({ row: m.row, dir: m.dir, lose: w.look(cur).mask & ~b, mask: b, miss: w.look(nx).miss });
    o = o.slice(); o[r.i]++; last = r.i; cur = nx;
  }
}
/** What the way from `d` to `n` costs, the change of shape apart: a hundred for each tick lost, three for each step that looks like a step back, one for each change of row, and a little for each step (a million: there is no way). `clean`: no tick lost and no step back. */
function costTo<D extends Record<string, number>, K extends string & keyof D>(w: Way<D, K>, d: D, n: D): { c: number; clean: boolean } {
  let from = d; if (w.wrap && n[w.wrap] !== d[w.wrap]) { from = { ...d, [w.wrap]: n[w.wrap] }; if (!w.fits(from)) return { c: 1e6, clean: false }; }
  const h = hops(w, from, n); if (!h) return { c: 1e6, clean: false };
  let c = 0, miss = w.look(from).miss, row = -1, clean = true; for (const q of h) { const back = q.miss > miss + 1e-6; if (q.lose || back) clean = false; c += 100 * bits(q.lose) + (back ? 3 : 0) + (q.row === row ? 0 : 1) + 0.3; miss = q.miss; row = q.row; }
  return { c, clean };
}
/**
 * Each row's two neighbours are tried and scored by their miss: a step that lowers it is `better` (a green arrow). The
 * step advised is one towards `near`, a design that fits and is a safe bet, once the search for those has finished;
 * until then, the neighbour with the lowest miss. Of the steps towards `near`, the shape comes first, since it decides
 * what the other rows are, and always by →, so the shapes are seen on the way; then the steps in the order `hops` finds.
 */
function advise<D extends Record<string, number>, K extends string & keyof D>(w: Way<D, K>, d: D, near: () => D | undefined, sel = -1): Advice | undefined {
  const keys = w.keys, cur = w.look(d).miss, better = keys.map(() => [false, false] as [boolean, boolean]); let best: { row: number; dir: number; s: number } | undefined;
  keys.forEach((k, row) => [-1, 1].forEach((dir, j) => { const c = w.cand(d, k, dir); if (!c) return; const s = w.look(c).miss; if (s < cur - 1e-6) { better[row][j] = true; if (!best || s < best.s) best = { row, dir, s }; } }));
  const n = near(), led = (row: number, dir: number, more: number, rest: Partial<Advice> = {}): Advice => { better[row][dir > 0 ? 1 : 0] = true; return { row, dir, step: w.step(keys[row], dir), better, led: true, more, ...rest }; };
  if (n && w.wrap && n[w.wrap] !== d[w.wrap]) {
    const k = w.wrap, len = w.len || 1, fwd = (n[k] - d[k] + len) % len, dir = w.cand(d, k, 1) ? 1 : w.cand(d, k, -1) ? -1 : 0;
    if (dir) return led(keys.indexOf(k), dir, (dir > 0 ? fwd : len - fwd) - 1, { flat: w.flat?.(n) });
  } else if (n) {
    const h = hops(w, d, n, sel);
    if (h && h.length) {
      const f = h[0]; let more = 0; while (more + 1 < h.length && h[more + 1].row === f.row) more++;
      let cost: Advice['cost']; if (f.lose) { let back = 0; for (let j = 1; j < h.length && !back; j++) if ((h[j].mask & f.lose) === f.lose) back = j; cost = { names: w.names.filter((_, i) => f.lose & (1 << i)), back }; }
      const prep = w.look(w.cand(d, keys[f.row], f.dir)!).miss > cur + 1e-6;
      return led(f.row, f.dir, more, { cost, prep, ...(prep && !f.lose ? whyFirst(w, d, h) : {}) });
    }
    if (!h) {   // no way was found a step at a time: the row the player is on if it differs, else the one whose step misses least
      const todo: { row: number; dir: number; s: number }[] = [];
      keys.forEach((k, row) => { if (n[k] === d[k]) return; const dir = n[k] > d[k] ? 1 : -1, c = w.cand(d, k, dir); if (c) todo.push({ row, dir, s: w.look(c).miss }); });
      if (todo.length) { const p = todo.find((q) => q.row === sel) || todo.reduce((x, y) => (y.s < x.s - 1e-6 ? y : x)); return led(p.row, p.dir, 0); }
    }
  }
  const g = best as { row: number; dir: number; s: number } | undefined;
  return g ? { row: g.row, dir: g.dir, step: w.step(keys[g.row], g.dir), better, led: false, more: 0 } : undefined;
}
/** The burn rates a design must fit at to be a safe bet: the rate as far as it is known, and, while it is a guess, six tenths of the way to each end of the guess (the rules' own test of a robust design). */
export const rates = (a: number, known: boolean, band: [number, number]) => (known ? [a] : [a, a * (1 - 0.6 * (1 - band[0])), a * (1 + 0.6 * (band[1] - 1))]);
/** Is act one's design a safe bet: does a clean firing of it fit at every one of those rates? On the firing's own grid, which is finer than the search's. */
export const solidSure = (m: SolidModel, d: Design = m.d) => rates(m.aEst(), m.aKnown, m.sp.aBand).every((k) => m.judge(m.fire(d, [], k)).ok);
export const hybridSure = (m: HybridModel, d: HDesign = m.d) => m.light(d) && rates(m.aEst(), m.aKnown, m.sp.aBand).every((k) => m.judge(m.fire(d, k)).ok);
/** A design's checklist and miss are worked out once for each burn rate (the coach looks at the same designs again and again). */
const LOOK = new WeakMap<object, { a: number; map: Map<string, { mask: number; miss: number }> }>();
function looked(m: { aEst(): number }, id: string, f: () => { mask: number; miss: number }) {
  let c = LOOK.get(m); if (!c || c.a !== m.aEst() || c.map.size > 4000) LOOK.set(m, (c = { a: m.aEst(), map: new Map() }));
  let r = c.map.get(id); if (!r) c.map.set(id, (r = f())); return r;
}
const mask = (cs: Check[]) => cs.reduce((x, c, i) => x | (c.ok && !c.off && !c.star ? 1 << i : 0), 0);
export function wayS(m: SolidModel): Way<Design & Record<string, number>, (typeof S_KEYS)[number]> {
  const sp = m.sp, a = m.aEst();
  const off = (q: Design, k: string) => { const kk = m.kind(q); return (k === 'points' && (kk === 'tube' || kk === 'rod')) || (k === 'depth' && kk === 'tube'); };
  return {
    keys: S_KEYS, names: ['PUSH', 'BURN', 'PRESSURE', 'TOTAL PUSH'], off, fits: (q) => m.fits(q), wrap: 'core', len: sp.cores.length, flat: (q) => m.shape(q) === 'neutral', step: (k, dir) => solidStep(m, k, dir),
    sure: (q) => sureOnce(m, S_KEYS.map((k) => q[k]).join(), () => solidSure(m, q)), it: 'the motor', passes: 'fits',
    thing: (k, dir) => (k === 'length' ? (dir > 0 ? 'a longer block' : 'a shorter block') : solidStep(m, k, dir).split(',')[0]),
    gives: (k, dir, key) => (k === 'bore' && dir < 0 && key === 'burn/too short' ? ['leaves more fuel to burn', 'There is more fuel to burn now'] : undefined),
    line: (q, i) => { const tr = m.fire(q, [], a), v = m.judge(tr), c = solidChecks(m, tr, v)[i], b = sp.band; let f = 0, n = 0; for (let t = b.t0; t <= Math.min(b.t1, tr.tb) + 1e-9; t += 0.05) { f += fAt(tr, t); n++; }
      return { key: c.key, word: c.word, val: c.key === 'burn' ? tr.tb : c.key === 'press' ? tr.peak : c.key === 'total' ? tr.impulse : n ? f / n : 0 }; },
    cand: (q, k, dir) => { if (off(q, k)) return undefined; const n = k === 'core' ? sp.cores.length : sp[k].length, v = k === 'core' ? (q.core + dir + n) % n : clamp(q[k] + dir, 0, n - 1); if (v === q[k]) return undefined; const c = { ...q, [k]: v }; return m.fits(c) ? c : undefined; },
    look: (q) => looked(m, S_KEYS.map((k) => q[k]).join(), () => { const tr = m.fire(q, [], a), v = m.judge(tr); return { mask: mask(solidChecks(m, tr, v)), miss: solidMiss(m, tr, v) }; }),
  };
}
export function wayH(m: HybridModel): Way<HDesign & Record<string, number>, (typeof H_KEYS)[number]> {
  const sp = m.sp, a = m.aEst();
  return {
    keys: H_KEYS, names: ['MASS', 'SPEED', 'PRESSURE', 'FLAME'], fits: (q) => m.fits(q), step: (k, dir) => hybridStep(k, dir),
    sure: (q) => sureOnce(m, H_KEYS.map((k) => q[k]).join(), () => hybridSure(m, q)), it: 'the booster', passes: 'passes',
    thing: (k, dir) => (k === 'length' ? (dir > 0 ? 'a longer block of fuel' : 'a shorter block of fuel') : k === 'port' ? (dir > 0 ? 'wider holes' : 'narrower holes') : hybridStep(k, dir).split(',')[0]),
    line: (q, i) => { const tr = m.fire(q, a), v = m.judge(tr), c = hybridChecks(m, tr, v)[i]; return { key: c.key, word: c.word, val: c.key === 'mass' ? tr.launch : c.key === 'mach' ? tr.mach : c.key === 'press' ? tr.peak : v.through ? tr.tb / 1000 - 1 : tr.sliver }; },
    cand: (q, k, dir) => { const v = clamp(q[k] + dir, 0, sp[k].length - 1); if (v === q[k]) return undefined; const c = { ...q, [k]: v }; return m.fits(c) ? c : undefined; },
    look: (q) => looked(m, H_KEYS.map((k) => q[k]).join(), () => { const tr = m.fire(q, a), v = m.judge(tr); return { mask: mask(hybridChecks(m, tr, v)), miss: hybridMiss(m, tr, v) }; }),
  };
}
/** Where the coach heads, and for what (`tag`). */
const HEAD = new WeakMap<object, { a: number; tag: string; d: Record<string, number> }>();
/** The coach keeps heading for the same design while the rate is the same and the player is following it (`keep`: the last change was the step it advised) or is within three rows of it, so its steps do not hop about. */
function held<D extends Record<string, number>>(m: { aEst(): number; d: D; apart(p: D, q: D): number }, tag: string, keep: boolean, find: () => D | undefined): D | undefined {
  const h = HEAD.get(m); if (h && h.a === m.aEst() && h.tag === tag && (keep || m.apart(m.d, h.d as D) < 40)) return h.d as D;
  const d = find(); if (d) HEAD.set(m, { a: m.aEst(), tag, d }); return d;
}
/** Of the designs found, nearest first: the first that is a safe bet and whose way loses no tick and has no step back; failing that, of the first four safe bets, the one whose way costs least (so: no tick turned into a cross if any of them can be reached so, then as few steps back as may be). */
function pick<D extends Record<string, number>, K extends string & keyof D>(w: Way<D, K>, d: D, list: D[], sure: (q: D) => boolean): D | undefined {
  let best: D | undefined, bc = 1e9, n = 0;
  for (const q of list) { if (!sure(q)) continue; const r = costTo(w, d, q); if (r.c < bc - 1e-9) { bc = r.c; best = q; } if (r.clean || ++n >= 4) break; }
  return best;
}
/** Whether a design is a safe bet is worked out once for each burn rate too. */
const SURE = new WeakMap<object, { a: number; map: Map<string, boolean> }>();
function sureOnce(m: { aEst(): number }, id: string, f: () => boolean) {
  let c = SURE.get(m); if (!c || c.a !== m.aEst() || c.map.size > 4000) SURE.set(m, (c = { a: m.aEst(), map: new Map() }));
  let r = c.map.get(id); if (r === undefined) c.map.set(id, (r = f())); return r;
}
function nearSolid(m: SolidModel): Design | undefined {
  const list = m.search().finish().map((p) => ({ d: p.d, c: m.apart(m.d, p.d) - p.margin })).sort((x, y) => x.c - y.c).slice(0, 60).map((p) => p.d as Design & Record<string, number>);
  const w = wayS(m); return pick(w, m.d as Design & Record<string, number>, list, w.sure) || m.nearest(m.d)?.d;
}
/** `q3`: of the boosters that would have three stars. */
function nearHybrid(m: HybridModel, q3: boolean): HDesign | undefined {
  const list = m.search().finish().filter((p) => !q3 || p.q3).map((p) => ({ d: p.d, c: m.apart(m.d, p.d) - p.score * 0.01 })).sort((x, y) => x.c - y.c).slice(0, 60).map((p) => p.d as HDesign & Record<string, number>);
  const w = wayH(m); return pick(w, m.d as HDesign & Record<string, number>, list, w.sure) || m.nearest(m.d, q3)?.d;
}
/** The coach's next step for act one's design. `ready`: the search for designs that fit has finished, so the nearest can be asked for. `sel`: the row the player is on. `keep`: the last change was the step advised, so the design headed for stays. */
export function adviseSolid(m: SolidModel, ready: boolean, sel = -1, keep = false): Advice | undefined {
  return advise(wayS(m), m.d as Design & Record<string, number>, () => (ready ? (held(m as any, '', keep, () => nearSolid(m) as any) as any) : undefined), sel);
}
/** The same for the booster. `q3`: head for one that would have three stars. */
export function adviseHybrid(m: HybridModel, ready: boolean, sel = -1, q3 = false, keep = false): Advice | undefined {
  return advise(wayH(m), m.d as HDesign & Record<string, number>, () => (ready ? (held(m as any, q3 ? 'q3' : '', keep, () => nearHybrid(m, q3) as any) as any) : undefined), sel);
}

// ------------------------------------------------------------------ the job cards
/** The card at the start of each act: three short lines in big type. `small` and `src`, what the stars want and a sourced line, are for H's card, under "The details". Every number is the level's own. */
const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export function jobCard(act: 'solid' | 'hybrid', sp: SolidModel['sp'], hp: HybridModel['sp']): Job {
  const b = sp.band, w = sp.weeks;
  if (act === 'solid') return { kicker: 'PART 1 OF 2 · THE TEST MOTOR',
    job: `Make this small motor push between ${b.lo} and ${b.hi} N (newtons) until ${+b.t1} seconds after it lights, never harder, and be burnt out by ${+b.end}.`,
    how: 'The shape of the hole in its fuel decides the push. Change the rows on the right until the dashed line runs through the green box.',
    then: 'Cast it, pouring slowly, and fire it on the test stand.',
    small: `The checklist at the bottom left ticks each thing the design must do and says in words what is wrong (the box runs from ${b.t0} to ${+b.t1} s; the pressure must stay under ${(sp.pLimit / 1e6).toFixed(0)} MPa, and the push must add up to ${sp.impulse} N·s). Each cast and firing costs ${w.cycle} weeks. Three stars: a firing that fits by week ${w.s3}; two by week ${w.s2}.` };
  const st = hp.stars;
  return { kicker: 'PART 2 OF 2 · THE HYBRID BOOSTER',
    job: `Size this booster so that the rocket it pushes reaches Mach ${hp.flight.mach} (${NUM[hp.flight.mach] || hp.flight.mach} times the speed of sound) by the time it stops burning, weighs no more than ${hp.mass.launch} kg at launch, and the flame never reaches the case.`,
    how: 'Liquid oxidiser (what lets the fuel burn) is pushed down holes in the fuel, which burns back towards the case. Change the rows on the right until every line of the checklist is ticked.',
    then: 'Fire it on the test stand, and sign it off.',
    small: `The chamber must also stay under ${(hp.pLimit / 1e6).toFixed(0)} MPa. The first firing measures how fast the fuel burns back, and is not counted. Three stars: a booster that is clean (${Math.round(st.sliver3 * 100)} % of its fuel or less left, the tank empty) or light (${st.light3} kg or less), within ${st.fires3} firings after the measuring one, on a firing the prediction said would pass.`,
    src: 'Until mid-2009 the team tested at a quarry in Manukau (NZ Herald, October 2009). The stand and its numbers are the game’s own.' };
}

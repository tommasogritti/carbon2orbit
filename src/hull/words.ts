// What the `resonance` level says in plain words (spec §10.28, "What the screen says"), with no Phaser in it: the three
// checklists' verdicts, what every row does, what a change did, the three job cards and the coach's next step. All of it
// is read from the rules (model.ts): nothing here decides a pass, and every sentence about a fix, a ply or the loop is
// worked out from the model's own numbers for the state it speaks of.
import { ANGLES, GAIN_STEPS, GAIN_DB, gainAt, gainStep, transmit, copyFix, panelNow } from './model';
import type { HullModel, HullFix, HullSpec, Source, PanelModel, PanelBench, Loop } from './model';
import type { Check, Job } from '../scenes/guide';   // the shared guide's shapes (types only: no Phaser comes with them)

const NUM = ['no', 'once', 'twice'];
/** "once", "twice", "3 times". */
export const times = (n: number) => NUM[n] && n > 0 ? NUM[n] : `${n} times`;
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** A level in dB beside its limit: to one place, to two when one place would read as the limit itself though it is not. */
export const dB = (x: number, lim: number) => { if (x === Infinity) return '∞'; const s = x.toFixed(1); return x !== lim && s === lim.toFixed(1) ? x.toFixed(2) : s; };
const ang = (a: number) => `${a > 0 ? '+' : a < 0 ? '−' : ''}${Math.abs(a)}°`;
/** A line of a checklist whose verdict a change turned: `ok`, it is now ticked. `star`: the three-star line. */
export interface Flip { key: string; ok: boolean; star?: boolean }
/** What a change did, as a sentence or two, and the lines it turned. */
export interface Change { text: string; flips: Flip[]; says?: boolean /* the text already says what to do next */ }
const flipsOf = (a: Check[], b: Check[]): Flip[] => b.flatMap((c, i) => (a[i] && !c.off && !a[i].off && c.ok !== a[i].ok ? [{ key: c.key, ok: c.ok, star: c.star }] : []));

// =================================================================== part one: the hull
export const TOOL_NAMES = ['STIFFENER', 'DAMPING TILE', 'TAKE OFF', 'MOUNTS', 'GENERATOR', 'RUN UP', 'GO ON ▸'] as const;
/** The hull with a set of fixes, as a run-up would record it: the cabin's level at every speed of the run-up (each 10 rpm, the rules' own grid), the loudest and where, how many of those speeds are over the limit, the weight added, whether it passes and with how many stars. */
export interface HullLook { trace: number[]; db: number; rpm: number; over: number; kg: number; ok: boolean; stars: number }
const LOOKS = new WeakMap<HullModel, Map<string, HullLook>>();
export function hullLook(m: HullModel, fx: HullFix = m.fix): HullLook {
  let map = LOOKS.get(m); if (!map) LOOKS.set(m, (map = new Map()));
  const key = JSON.stringify(fx); let r = map.get(key); if (r) return r;
  const sp = m.sp, [lo, hi] = sp.range, trace: number[] = []; let db = -1e9, rpm = lo, over = 0;
  for (let q = lo; q <= hi + 1e-6; q += 10) { const l = m.level(q, fx); trace.push(l); if (l > db) { db = l; rpm = q; } if (l > sp.target + 1e-9) over++; }
  const kg = m.weight(fx), ok = db <= sp.target + 1e-9 && kg <= sp.budget + 1e-9;
  r = { trace, db, rpm, over, kg, ok, stars: !ok ? 0 : kg <= sp.stars.kg3 ? 3 : kg <= sp.stars.kg2 ? 2 : 1 };
  if (map.size > 3000) map.clear(); map.set(key, r); return r;
}
/** Part one's checklist: the cabin, the weight, and what three stars want. */
export function hullChecks(m: HullModel, st: HullLook = hullLook(m)): Check[] {
  const sp = m.sp, quiet = st.db <= sp.target + 1e-9, light = st.kg <= sp.budget + 1e-9, kg = Math.round(st.kg), l3 = st.kg <= sp.stars.kg3 + 1e-9;
  return [
    { key: 'cabin', name: 'CABIN', ok: quiet, word: quiet ? 'quiet enough' : `too loud at ${st.rpm} rpm`, nums: quiet ? `${dB(st.db, sp.target)} dB at most, of ${sp.target}` : `${dB(st.db, sp.target)} dB, wants ${sp.target}`, say: `too loud at ${st.rpm} rpm`, first: true },
    { key: 'weight', name: 'WEIGHT', ok: light, word: light ? 'within the budget' : 'over the budget', nums: `${kg} of ${sp.budget} kg`, say: 'over the weight budget' },
    { key: 'stars', name: 'FOR 3 STARS', star: true, ok: quiet && l3, word: quiet && l3 ? `light enough: ${kg} kg` : l3 ? `${sp.stars.kg3} kg or less: ${kg} so far` : `not yet: ${sp.stars.kg3} kg or less, now ${kg}`, nums: '', say: '' },
  ];
}
/** A source, as a sentence names it, with its label on the plot. */
export const srcName = (s: Source) => (s.kind === 'gen' ? `the generator’s hum (${s.id})` : s.kind === 'prop' ? `the propeller’s blades (${s.id})` : s.order === 1 ? `the engine’s once-a-turn shake (${s.id})` : `the engine’s firing (${s.id})`);
/** A panel, as a sentence names it: its number on the cut-away, and its name. */
export const panelName = (sp: HullSpec, i: number) => `panel ${i + 1} (the ${sp.panels[i].name.toLowerCase()})`;
/** What the cabin hears most of at the loudest speed: a panel driven by a source, the engine through its feet, or its own noise through the air. */
export interface Loud { rpm: number; db: number; kind: 'air' | 'bed' | 'panel'; i: number; src?: Source }
export function loudest(m: HullModel, fx: HullFix = m.fix): Loud {
  const sp = m.sp, r = hullLook(m, fx), mt = sp.mounts[fx.mount]; let best = (sp.air * (r.rpm / sp.rpm[1]) ** 1.5) ** 2, out: Loud = { rpm: r.rpm, db: r.db, kind: 'air', i: -1 };
  for (const s of sp.sources) {
    sp.panels.forEach((pn, i) => { const e = (m.part(i, s, r.rpm, fx) * pn.cab) ** 2; if (e > best) { best = e; out = { rpm: r.rpm, db: r.db, kind: 'panel', i, src: s }; } });
    if (s.kind === 'engine') { const e = (m.force(s, r.rpm) * transmit(m.freq(s, r.rpm, fx), mt) * m.bedNow(fx)) ** 2; if (e > best) { best = e; out = { rpm: r.rpm, db: r.db, kind: 'bed', i: -1, src: s }; } }
  }
  return out;
}
/** Where the loudest is, as a clause: "panel 5, rung by E3", "E1 through the engine’s feet", "the engine’s own noise" (the plot's legend says what E3 is). */
export const loudWhere = (l: Loud) => (l.kind === 'panel' ? `panel ${l.i + 1}, rung by ${l.src!.id}` : l.kind === 'bed' ? `${l.src!.id} through the engine’s feet` : 'the engine’s own noise');
const sameLoud = (a: Loud, b: Loud) => a.kind === b.kind && a.i === b.i && a.src === b.src;
/** What one panel puts into the cabin at its worst over the run-up's speeds: the source that drives it there, the speed, and the level (dB). */
export function panelWorst(m: HullModel, i: number, fx: HullFix = m.fix): { src: Source; rpm: number; db: number } {
  const sp = m.sp, [lo, hi] = sp.range; let best = -1, src = sp.sources[0], rpm = lo;
  for (const s of sp.sources) for (let q = lo; q <= hi + 1e-6; q += 10) { const e = m.part(i, s, q, fx) * sp.panels[i].cab; if (e > best) { best = e; src = s; rpm = q; } }
  return { src, rpm, db: 20 * Math.log10(Math.max(best, 1e-12)) + sp.ref };
}
/** Where a panel rings with a source, as a clause: "at 1240 rpm", or for the generator, which does not follow the engine, "at every engine speed". */
const where = (s: Source, rpm: number) => (s.kind === 'gen' ? 'at every engine speed' : `at ${rpm} rpm`);
/** Of a step on a panel: which shake rings it and where, as "which the propeller’s blades (P) ring at 1660 rpm" (`it`: "the propeller’s blades (P) ring it at 1660 rpm"). */
export const rungBy = (s: Source, rpm: number, it = false) => `${it ? '' : 'which '}${srcName(s)} ${s.kind === 'prop' ? 'ring' : 'rings'}${it ? ' it' : ''} ${where(s, rpm)}`;
/** What is loudest, in a sentence. */
export function hullDiag(m: HullModel, fx: HullFix = m.fix): string {
  const sp = m.sp, l = loudest(m, fx), mt = sp.mounts[fx.mount];
  if (l.kind === 'air') return 'What is left is the engine’s own noise through the bulkhead, which no fix here touches.';
  if (l.kind === 'bed') return fx.mount === 0 ? `Loudest: ${srcName(l.src!)}, straight through the engine’s feet into the hull.` : `Loudest: the engine rocking on its ${low(mt.name).replace(/ \(.*/, '').replace(/, on a raft/, ' mounts')}, driven by ${srcName(l.src!)}.`;
  return `Loudest: ${panelName(sp, l.i)}, rung by ${srcName(l.src!)} ${where(l.src!, l.rpm)}.`;
}
/** The rows that answer what is loudest: one sentence, naming rows (the standing advice, with the coach off). */
export function hullFix(m: HullModel, fx: HullFix = m.fix): string {
  const l = loudest(m, fx);
  if (l.kind === 'air') return 'This is close to as quiet as it gets';
  if (l.kind === 'bed') return fx.mount === 0 ? 'MOUNTS cut it at the engine’s feet' : 'Softer MOUNTS move that boom below the speeds it is run at; firmer ones boom less but let more through';
  if (l.src!.kind === 'gen') return m.sp.mounts[fx.mount].raft ? 'A STIFFENER moves that panel’s pitch off the hum; a DAMPING TILE lowers its peak' : 'The other GENERATOR speed moves the hum; a STIFFENER moves that panel’s pitch off it';
  if (l.src!.kind === 'engine' && fx.mount === 0) return 'MOUNTS cut the engine’s own shake at its feet';
  return 'A STIFFENER lifts that panel’s pitch; a DAMPING TILE lowers its peak';
}
/** What a row of part one does, for the line under the rows. `i`: the panel under the accelerometer. */
export function hullTip(m: HullModel, row: number, i: number): string {
  const sp = m.sp, pn = sp.panels[i], q = m.panel(i), [lo, hi] = sp.range;
  if (row === 0) return `STIFFENER: a rib welded to panel ${i + 1} (where the accelerometer is). It lifts the panel’s pitch, now ${Math.round(q.f)} Hz (shakes a second), so it rings at a higher engine speed. +${pn.kg[0]} kg.`;
  if (row === 1) return `DAMPING TILE: a rubbery tile on panel ${i + 1} (where the accelerometer is). The panel rings at almost the same speed, but less. +${pn.kg[1]} kg.`;
  if (row === 2) return `TAKE OFF: takes one fix off panel ${i + 1}, a tile before a stiffener, and gives its weight back.`;
  if (row === 3) return 'MOUNTS: rubber feet under the engine. Softer ones let less of its own shake (E1, E3) into the hull, but weigh more and boom where E1 meets their pitch.';
  if (row === 4) return `GENERATOR: ${sp.gen[0]} rpm (50 Hz power) or ${sp.gen[1]} (60 Hz). It moves the generator’s hum, G1 and G2, which is there at every engine speed.`;
  if (row === 5) return `RUN UP: runs the engine from ${lo} to ${hi} rpm and records the cabin. Only a run-up that stays under the limit passes. Enter, from any row.`;
  if (row === 7) return 'HOLD A SPEED: the engine is held at the speed under the pointer. The spectrum on the left and the red on the panels show what rings there.';
  return 'GO ON: on to part two, the carbon panel.';
}
/** How much less a panel answers at its own pitch for a change of its fixes (dB): the peak of r/|1 − r² + 2iζr| is 1/(2ζ), scaled by how much the panel moves for a force. */
const peakDrop = (p: HullSpec['panels'][number], s0: number, t0: number, s1: number, t1: number) => { const a = panelNow(p, s0, t0), b = panelNow(p, s1, t1); return 20 * Math.log10((a.amp / a.zeta) / (b.amp / b.zeta)); };
/** What a fix just made did (`was`: the fixes before it; the model holds them as they are now; `tool`: the row used; `i`: the panel under the accelerometer). */
export function hullChange(m: HullModel, was: HullFix, tool: number, i: number): Change {
  const sp = m.sp, fx = m.fix, a = hullLook(m, was), b = hullLook(m, fx), pn = sp.panels[i], f0 = Math.round(m.panel(i, was).f), f1 = Math.round(m.panel(i, fx).f), mt = sp.mounts[fx.mount], T = sp.target;
  let head: string;
  if (tool === 0) head = `Panel ${i + 1} now rings at ${f1} Hz, not ${f0}.`;
  else if (tool === 1) head = `Panel ${i + 1} now rings about ${Math.round(peakDrop(pn, was.stiff[i], was.tile[i], fx.stiff[i], fx.tile[i]))} dB less at its own pitch.`;
  else if (tool === 2) head = fx.tile[i] < was.tile[i] ? `A tile off panel ${i + 1}.` : `A stiffener off panel ${i + 1}: its pitch is back to ${f1} Hz.`;
  else if (tool === 3) head = mt.f ? `${mt.name}, ${mt.kg} kg${mt.raft ? ': the generator rides on the raft too' : ''}.` : 'Bolted down again.';
  else head = `Generator at ${sp.gen[fx.gen]} rpm: its hum is now at ${sp.sources.filter((s) => s.kind === 'gen').map((s) => Math.round(m.freq(s, 0, fx))).join(' and ')} Hz.`;
  let what: string; const la = loudest(m, was), lb = loudest(m, fx), moved = !b.ok && (b.rpm !== a.rpm || !sameLoud(la, lb));
  if (b.ok && !a.ok) what = `That should do it: ${dB(b.db, T)} dB at most, under the limit of ${T}.`;
  else if (!b.ok && a.ok) what = `But the cabin is now too loud at ${b.rpm} rpm: ${dB(b.db, T)} dB.`;
  else if (Math.abs(b.db - a.db) < 0.05 && !moved) what = b.ok ? `Still quiet enough: ${dB(b.db, T)} dB at most.` : `Loudest still ${dB(b.db, T)} dB at ${b.rpm} rpm, ${loudWhere(lb)}.`;
  else if (moved) what = `${b.db > a.db ? 'But the' : 'The'} loudest is now at ${b.rpm} rpm${sameLoud(la, lb) ? '' : `, ${loudWhere(lb)}`}: ${dB(b.db, T)} dB (was ${dB(a.db, T)}).`;
  else if (b.db < a.db) what = b.ok ? `Quieter still: ${dB(b.db, T)} dB at most.` : `Loudest now: ${dB(b.db, T)} dB, down from ${dB(a.db, T)}.`;
  else {
    const l = lb; what = b.ok ? `A little louder, still under the limit: ${dB(b.db, T)} dB at most.` : `But the loudest is now ${dB(b.db, T)} dB, up from ${dB(a.db, T)}.`;
    if (!b.ok && tool <= 1 && l.kind === 'panel' && l.i === i && l.src!.kind !== 'gen') what += ` Its new pitch meets ${srcName(l.src!)} there.`;
  }
  if (a.ok && b.ok && b.stars === 3 && a.stars < 3) what += ' Light enough for 3 stars now.';
  return { text: `${head} ${what}`, flips: flipsOf(hullChecks(m, a), hullChecks(m, b)) };
}
/**
 * The coach's next step in part one. `tool`: the row to use (5: run it up). `panel`: the panel the accelerometer must be on
 * first (−1: it does not matter). `n`: how many presses of it follow one another. `why`: what the step is for, in a clause
 * that the model was asked about. `src` and `rpm`: when the step is on a panel, the shake that rings that panel loudest
 * and the speed it does so at.
 */
export interface HullAdvice { tool: number; panel: number; n: number; why: string; src?: Source; rpm?: number; steps?: string[] /* MOUNTS: the mounts each press steps to */ }
/** A mount as its row names it: FIRM, SOFT, RAFT (BOLTED DOWN for none). */
export const mountLabel = (sp: HullSpec, k: number) => { const mt = sp.mounts[k]; return !mt.f ? 'BOLTED DOWN' : mt.raft ? 'RAFT' : mt.id.toUpperCase(); };
const HEAD = new WeakMap<HullModel, { plan?: HullFix; to?: HullFix }>();
const head = (m: HullModel) => { let h = HEAD.get(m); if (!h) HEAD.set(m, (h = {})); return h; };
/** The lightest fix the rules' own search finds (the bot's plan), worked out once. */
export const hullPlan = (m: HullModel): HullFix => (head(m).plan ||= m.plan());
/** One press of a row, on the panel under the accelerometer: the fixes after it, or undefined if the press would be refused. */
export function pressed(m: HullModel, fx: HullFix, tool: number, i: number): HullFix | undefined {
  const sp = m.sp, n = copyFix(fx), pn = sp.panels[i];
  if (tool === 0) { if (n.stiff[i] >= pn.max) return undefined; n.stiff[i]++; }
  else if (tool === 1) { if (n.tile[i] >= pn.max) return undefined; n.tile[i]++; }
  else if (tool === 2) { if (n.tile[i] > 0) n.tile[i]--; else if (n.stiff[i] > 0) n.stiff[i]--; else return undefined; }
  else if (tool === 3) n.mount = (fx.mount + 1) % sp.mounts.length;
  else if (tool === 4) n.gen = 1 - fx.gen;
  else return undefined;
  return m.weight(n) > sp.budget + 1e-9 ? undefined : n;
}
/** Are these fixes on the way to those: nothing fitted that those do not have, and the mounts and the generator as they started or already there? */
const onWay = (fx: HullFix, to: HullFix) => fx.stiff.every((s, i) => s <= to.stiff[i]) && fx.tile.every((t, i) => t <= to.tile[i]) && fx.mount <= to.mount && (fx.gen === to.gen || fx.gen === 0);
/** Does nothing have to come off these fixes to reach those? (The mounts and the generator can always be changed.) */
const within = (fx: HullFix, to: HullFix) => fx.stiff.every((s, i) => s <= to.stiff[i]) && fx.tile.every((t, i) => t <= to.tile[i]);
/** A fix that passes, reached from these by single presses that each lower the rules' own price (the weight, and 400 for each dB over the limit): what a player who has gone their own way is led to. Undefined if that gets stuck short of a pass. */
function descend(m: HullModel, from: HullFix): HullFix | undefined {
  const sp = m.sp, cost = (f: HullFix) => { const l = hullLook(m, f); return l.kg + 400 * Math.max(0, l.db - sp.target); }; let fx = copyFix(from), c = cost(fx);
  for (let step = 0; step < 40; step++) {
    let nb: HullFix | undefined, nc = c;
    for (let i = 0; i < sp.panels.length; i++) for (const t of [0, 1, 2]) { const q = pressed(m, fx, t, i); if (q) { const qc = cost(q); if (qc < nc - 1e-6) { nc = qc; nb = q; } } }
    for (let k = 1; k < sp.mounts.length; k++) { const q = copyFix(fx); q.mount = (fx.mount + k) % sp.mounts.length; if (m.weight(q) <= sp.budget) { const qc = cost(q); if (qc < nc - 1e-6) { nc = qc; nb = q; } } }
    { const q = pressed(m, fx, 4, 0); if (q) { const qc = cost(q); if (qc < nc - 1e-6) { nc = qc; nb = q; } } }
    if (!nb) break; fx = nb; c = nc;
  }
  return hullLook(m, fx).ok ? fx : undefined;
}
/** Why a stiffener on panel `i` helps, if the model says it does: where the source that rings it loudest meets its pitch before and after. */
function stiffWhy(m: HullModel, fx: HullFix, to: HullFix, i: number): string {
  const sp = m.sp, w = panelWorst(m, i, fx), f0 = m.panel(i, fx).f, f1 = m.panel(i, to).f, s = w.src;
  if (s.kind === 'gen') { const fg = m.freq(s, 0, fx); return Math.abs(f1 - fg) > Math.abs(f0 - fg) ? `it lifts its pitch from ${Math.round(f0)} to ${Math.round(f1)} Hz, off the generator’s hum (${s.id}) at ${Math.round(fg)} Hz` : `it lifts its pitch from ${Math.round(f0)} to ${Math.round(f1)} Hz`; }
  const r1 = (f1 * 60) / s.order, what = s.kind === 'prop' ? 'the blades' : s.order === 1 ? 'the once-a-turn shake' : 'the firing';
  return r1 > sp.range[1] ? `it lifts its pitch from ${Math.round(f0)} to ${Math.round(f1)} Hz, which ${what} only ${s.kind === 'prop' ? 'reach' : 'reaches'} above ${sp.range[1]} rpm` : `it lifts its pitch from ${Math.round(f0)} to ${Math.round(f1)} Hz`;
}
/** The step one press of `tool` on panel `i` takes towards `to`, if any is wanted there. */
const wants = (fx: HullFix, to: HullFix, tool: number, i: number) => (tool === 0 ? fx.stiff[i] < to.stiff[i] : tool === 1 ? fx.tile[i] < to.tile[i] && fx.stiff[i] <= to.stiff[i] : tool === 2 ? fx.tile[i] > to.tile[i] || fx.stiff[i] > to.stiff[i] : tool === 3 ? fx.mount !== to.mount : fx.gen !== to.gen);
/**
 * The coach's next step for the hull as it stands. A hull that would pass is run up. Otherwise the coach heads for the
 * lightest fix found (the bot's plan) while the player's fixes are on the way to it, and for a passing fix near the
 * player's own once they are not; of the presses that lead there it takes the one after which the loudest speed is
 * quietest, so that each step is seen to help. `last`: the press just made, if it was the coach's: a run of presses
 * of one row is finished before another is begun.
 */
export function adviseHull(m: HullModel, last?: { tool: number; panel: number }): HullAdvice | undefined {
  const sp = m.sp, fx = m.fix, st = hullLook(m), h = head(m);
  if (st.ok) return { tool: 5, panel: -1, n: 1, why: '' };
  const plan = hullPlan(m);
  if (onWay(fx, plan)) h.to = plan; else if (!h.to || h.to === plan || !within(fx, h.to)) h.to = descend(m, fx) || plan;
  const to = h.to, all = stepsTo(m, fx, to); if (!all.length) return undefined;
  let best = all[0], bl = hullLook(m, best.fx);
  for (const c of all.slice(1)) { const l = hullLook(m, c.fx); if (l.db < bl.db - 0.05 || (Math.abs(l.db - bl.db) <= 0.05 && l.over < bl.over)) { best = c; bl = l; } }
  const same = last && all.find((c) => c.tool === last.tool && (c.i < 0 || c.i === last.panel)); if (same) best = same;   // a run of presses that was begun is finished: "twice" is kept
  const { tool, i } = best; let n = 1, why = '', src: Source | undefined, rpm: number | undefined;
  if (tool === 3) { n = (to.mount - fx.mount + sp.mounts.length) % sp.mounts.length; const l = loudest(m), nxt = (fx.mount + 1) % sp.mounts.length;
    why = l.src?.kind === 'engine' ? `softer mounts stop ${l.src.id}, the engine’s own shake, at its feet` : sp.mounts[nxt].raft ? 'the raft carries the generator too, and keeps its hum (G1, G2) out of the hull' : 'softer mounts let less of the engine’s shake into the hull';
    const steps: string[] = []; for (let k = 1; k <= n; k++) steps.push(mountLabel(sp, (fx.mount + k) % sp.mounts.length));
    return { tool, panel: -1, n: Math.max(1, n), why, steps }; }
  else if (tool === 4) why = 'it moves the generator’s hum to other pitches';
  else {
    const w = panelWorst(m, i); src = w.src; rpm = w.rpm;
    if (tool === 0) { n = to.stiff[i] - fx.stiff[i]; why = stiffWhy(m, fx, best.fx, i); }
    else if (tool === 1) { n = to.tile[i] - fx.tile[i]; why = 'a tile damps this panel: the same pitch, a lower peak'; }
    else { n = Math.max(1, fx.tile[i] > to.tile[i] ? fx.tile[i] - to.tile[i] : fx.stiff[i] - to.stiff[i]); why = 'the fix this is heading for is lighter without it'; src = undefined; }
  }
  return { tool, panel: tool <= 2 ? i : -1, n: Math.max(1, n), why, src, rpm };
}
/** The single presses that lead from these fixes towards those, each with the fixes after it. */
function stepsTo(m: HullModel, fx: HullFix, to: HullFix): { tool: number; i: number; fx: HullFix }[] {
  const out: { tool: number; i: number; fx: HullFix }[] = [];
  for (const t of [3, 4]) if (wants(fx, to, t, 0)) { const q = pressed(m, fx, t, 0); if (q) out.push({ tool: t, i: -1, fx: q }); }
  for (let i = 0; i < m.sp.panels.length; i++) for (const t of [0, 1, 2]) if (wants(fx, to, t, i)) { const q = pressed(m, fx, t, i); if (q) out.push({ tool: t, i, fx: q }); }
  return out;
}
/** After a pass with fewer than three stars: the one fix that can come off with the hull still passing, the heaviest such; undefined if none can. */
export function lighterHull(m: HullModel): HullAdvice | undefined {
  const sp = m.sp, fx = m.fix; let best: { i: number; kg: number } | undefined;
  for (let i = 0; i < sp.panels.length; i++) { const q = pressed(m, fx, 2, i); if (!q) continue; const l = hullLook(m, q), saved = m.weight(fx) - l.kg; if (l.ok && (!best || saved > best.kg)) best = { i, kg: saved }; }
  return best ? { tool: 2, panel: best.i, n: 1, why: `it still passes without that, ${Math.round(best.kg)} kg lighter` } : undefined;
}
/** With the coach off: the next move, by row name (no counts), from the same advice the coach would give. `sensor`: the panel under the accelerometer. */
export function hullNext(m: HullModel, a: HullAdvice | undefined, sensor: number, last?: { tool: number; panel: number }): string {
  if (!a) return '';
  const sp = m.sp, l = loudest(m), same = l.kind === 'panel' && l.i === a.panel, again = !!last && last.tool === a.tool && (a.panel < 0 || last.panel === a.panel);
  if (a.tool === 5) return 'Next: RUN UP (Enter) to prove it.';
  if (a.tool === 3) { const run = a.steps && a.steps.length > 1 && !a.steps.includes('BOLTED DOWN'), to = a.steps?.[0] || mountLabel(sp, (m.fix.mount + 1) % sp.mounts.length), name = to === 'RAFT' ? 'the RAFT' : to, why = l.src?.kind === 'engine' && !sp.mounts[m.fix.mount].f ? `they stop ${l.src.id} at the engine’s feet` : a.why;
    return again ? `Next: Space on MOUNTS again for ${name}: ${why}.` : `Next: MOUNTS${run ? ` (${a.steps!.join(', then ')})` : `, ${name}`}: ${why}.`; }
  if (a.tool === 4) return `Next: the GENERATOR at ${sp.gen[1 - m.fix.gen]} rpm: ${a.why}.`;
  const p = a.panel + 1, mv = a.panel !== sensor ? ' (← → to it)' : '';
  if (a.tool === 2) return `Next: TAKE OFF ${again ? 'another' : 'a'} fix from panel ${p}${mv}.`;
  if (again) return `Next: another ${TOOL_NAMES[a.tool]} on panel ${p} (Space again).`;
  const by = !a.src || same ? '' : a.src.kind === 'gen' ? `, rung by ${a.src.id} at every speed` : `, rung by ${a.src.id} at ${a.rpm} rpm`;
  return `Next: a ${TOOL_NAMES[a.tool]} on panel ${p}${same ? ', the loud one' : by}${mv}.`;
}
/** A step of part one as keys to press, from where the accelerometer (`sensor`) and the cursor (`tool`) are. `again`: the player has just pressed this very step. */
export function goHull(sp: HullSpec, a: HullAdvice, sensor: number, tool: number, again = false): string {
  const n = sp.panels.length;
  if (a.tool === 5) return 'Enter runs the engine up to prove it.';
  if (a.panel >= 0 && a.panel !== sensor) { const r = (a.panel - sensor + n) % n, k = r <= n - r ? '→' : '←', c = Math.min(r, n - r); return `Press ${k}${c > 1 ? ' ' + times(c) : ''} to put the accelerometer on panel ${a.panel + 1}.`; }
  if (again && a.tool === tool) return `Again: Space, ${a.n > 1 ? `${a.n} more times` : 'once more'}${a.steps ? ` (for ${a.steps[a.steps.length - 1] === 'RAFT' ? 'the RAFT' : a.steps[a.steps.length - 1]})` : ''}.`;
  const name = TOOL_NAMES[a.tool], keys = a.tool === tool ? `Press Space on ${name}` : `${a.tool > tool ? '↓' : '↑'} to ${name}, then Space`;
  return `${keys}${a.n > 1 ? ', ' + times(a.n) + (a.steps ? ` (${a.steps.join(', then ')})` : '') : ''}${a.why ? ': ' + a.why : ''}.`;
}

// =================================================================== part two: the layup
/** The best a cured stack can do on the knobs' own grid (the phases every 15°, the gain's twenty steps): the setting with the most stars and then the widest margin, and the lowest level any setting that does not squeal reaches. */
export interface Best { phase: number; j: number; st: number; gm: number; L: number }
const BEST = new WeakMap<PanelModel, Map<string, { best?: Best; floor: number }>>();
export function bestLoop(pm: PanelModel, plies: number[] = pm.plies): { best?: Best; floor: number } {
  let map = BEST.get(pm); if (!map) BEST.set(pm, (map = new Map()));
  const key = plies.join(); let r = map.get(key); if (r) return r;
  const B = pm.b; let bestK = -1e9, best: Best | undefined, floor = pm.level(pm.modes(plies, null));
  for (let ph = -180; ph < 180; ph += 15) for (let j = 1; j <= GAIN_STEPS; j++) {
    const l = { gain: gainAt(B.gainMax, j), phase: ph, on: true }, L = pm.level(pm.modes(plies, l)); if (L === Infinity) continue;
    const gm = pm.margin(l, plies); if (gm <= 0) continue; if (L < floor) floor = L;
    if (!(L <= B.target)) continue;
    const st = gm >= B.stars.gm3 && plies.length <= B.stars.plies3 ? 3 : gm >= B.stars.gm2 ? 2 : 1, k = st * 1000 + Math.min(gm, 30) * 10;
    if (k > bestK) { bestK = k; best = { phase: ph, j, st, gm, L }; }
  }
  r = { best, floor }; if (map.size > 400) map.clear(); map.set(key, r); return r;
}
export const symmetric = (pl: number[]) => pl.every((a, i) => a === pl[pl.length - 1 - i]);
/** A stack's level with the patch off (the open-loop level). */
export const openLoop = (pm: PanelModel, plies: number[] = pm.plies) => pm.level(pm.modes(plies, null));
/** The open-loop level at or under which a stack is a safe start (the level's own guide, spec §10.28: not a rule). */
export const OPEN_OK = 66;
const spare = (gm: number) => (gm === Infinity ? 'no squeal within reach' : `${gm.toFixed(1)} dB of gain to spare`);
/** The layup's checklist, a prediction: whether the patch will be able to quiet this stack, and what three stars want. (Whether the stack is symmetric is not a rule, so it is not a line here: the scene says it beside them.) */
export function stackChecks(pm: PanelModel, plies: number[] = pm.plies): Check[] {
  const B = pm.b, { best, floor } = bestLoop(pm, plies), T = B.target;
  return [
    { key: 'patch', name: 'PATCH ON', ok: !!best, word: best ? 'can be quiet enough' : 'still too loud', nums: best ? `${dB(best.L, T)} dB, of ${T}` : `${dB(floor, T)} dB at best, wants ${T}`, say: 'the patch will not be able to quiet this stack enough', first: true },
    { key: 'stars', name: 'FOR 3 STARS', star: true, ok: best?.st === 3, word: best?.st === 3 ? `with ${spare(best.gm)}` : best ? `not yet: ${best.gm.toFixed(1)} dB to spare, wants ${B.stars.gm3}` : 'not yet: first quiet enough', nums: '', say: '' },
  ];
}
/** What a row of the layup does. `kind`: a ply, ADD A PLY, CURE AND TEST, or the back bench. */
export function stackTip(B: PanelBench, kind: 'ply' | 'add' | 'cure' | 'egg', i = 0): string {
  if (kind === 'egg') return 'The back bench: Space looks at what lies under the cloth.';
  if (kind === 'add') return `ADD A PLY: one more sheet under the stack, at 0° (up to ${B.plies[1]}). Thicker is stiffer, but the patch moves it less: six is the sweet spot. Space.`;
  if (kind === 'cure') return 'CURE AND TEST: bakes the stack hard and taps it, to hear where it rings. Then the patch. You can re-lay it afterwards. Space or Enter.';
  return `PLY ${i + 1}: ← → turn its fibres. 0° stiffens the panel along its length, 90° across it, ±45° against twisting; the outer plies count most. Space takes it off.`;
}
/** What a change to the stack did. `was`: the stack before it. `what`: the ply turned (its index), or 'add' or 'off'. */
export function stackChange(pm: PanelModel, was: number[], what: number | 'add' | 'off'): Change {
  const now = pm.plies, o0 = openLoop(pm, was), o1 = openLoop(pm, now), b0 = bestLoop(pm, was).best, b1 = bestLoop(pm, now).best, s0 = symmetric(was), s1 = symmetric(now);
  const head = what === 'add' ? `A ply added: ${now.length} plies` : what === 'off' ? `A ply off: ${now.length} plies` : `Ply ${what + 1} at ${ang(now[what])}`;
  let s = `${head}: OPEN LOOP ${o1.toFixed(1)} dB, ${Math.abs(o1 - o0) < 0.05 ? 'as before' : `${o1 < o0 ? 'down' : 'up'} from ${o0.toFixed(1)}`}.`;
  if (s0 !== s1) s += s1 ? ' The stack is symmetric again.' : ' The stack is no longer symmetric.';
  if (!!b0 !== !!b1) s += b1 ? ' The patch will be able to quiet this one.' : ' The patch will not be able to quiet this one.';
  else if (b0 && b1 && (b0.st === 3) !== (b1.st === 3)) s += b1.st === 3 ? ' It could now have three stars.' : ' It could no longer have three stars.';
  return { text: s, flips: flipsOf(stackChecks(pm, was), stackChecks(pm, now)) };
}
/** The symmetric six-ply stacks that the patch can take to three stars: sixty-four stacks, each a search of the knobs' grid (under a tenth of a second in all), worked out once. */
const GOOD = new WeakMap<PanelModel, number[][]>();
export function goodStacks(pm: PanelModel): number[][] {
  let list = GOOD.get(pm); if (list) return list; list = [];
  for (let c = 0; c < 64; c++) { const top: number[] = []; let x = c; for (let i = 0; i < 3; i++) { top.push(ANGLES[x % 4]); x = Math.floor(x / 4); } const pl = [...top, ...top.slice().reverse()]; if (bestLoop(pm, pl).best?.st === 3) list.push(pl); }
  GOOD.set(pm, list); return list;
}
/** The coach's next step in the layup. `row`: the ply (or, past the plies, ADD A PLY and then CURE AND TEST). `dir`: which way to turn it (0: Space). `n`: how many presses. `to`: the stack headed for. */
export interface StackAdvice { kind: 'turn' | 'add' | 'off' | 'cure'; row: number; dir: number; n: number; to?: number[]; text: string }
const SHEAD = new WeakMap<PanelModel, number[]>();
/** The step: a stack that is symmetric and that the patch can take to three stars is cured; one that is not six plies is brought to six; otherwise the plies that differ from the nearest such stack are turned, from the top down (the stack headed for is kept while the player follows). */
export function adviseStack(pm: PanelModel, list: number[][] = goodStacks(pm)): StackAdvice | undefined {
  const pl = pm.plies, n = pl.length, b = bestLoop(pm).best;
  if (symmetric(pl) && b?.st === 3) return { kind: 'cure', row: n + 1, dir: 0, n: 1, text: '' };
  if (n < 6) return { kind: 'add', row: n, dir: 0, n: 6 - n, text: 'Six plies is the sweet spot: fewer are too floppy for the patch' };
  if (n > 6) return { kind: 'off', row: n - 1, dir: 0, n: n - 6, text: 'Six plies is the sweet spot: the patch moves a thicker panel less' };
  if (!list.length) return undefined;
  const diff = (q: number[]) => q.reduce((d, a, i) => d + (a === pl[i] ? 0 : 1), 0), turns = (a: number, t: number) => { const k = (ANGLES.indexOf(t) - ANGLES.indexOf(a) + 4) % 4; return k === 3 ? 1 : k; };
  const cost = (q: number[]) => q.reduce((d, a, i) => d + turns(pl[i], a), 0) + 0.01 * openLoop(pm, q);
  let to = SHEAD.get(pm); const least = Math.min(...list.map(cost));
  if (!to || !list.includes(to) || !diff(to) || cost(to) > least + 1.5) { to = list.reduce((x, y) => (cost(y) < cost(x) - 1e-9 ? y : x)); SHEAD.set(pm, to); }
  const i = to.findIndex((a, k) => a !== pl[k]), k = (ANGLES.indexOf(to[i]) - ANGLES.indexOf(pl[i]) + 4) % 4, all = to.flatMap((a, q) => (a !== pl[q] ? [q + 1] : []));
  const mirror = pl[n - 1 - i] === to[i] && all.length === 1, plyList = `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}`, froms = [...new Set(all.map((q) => ang(pl[q - 1])))], tos = [...new Set(all.map((q) => ang(to![q - 1])))];
  return { kind: 'turn', row: i, dir: k === 3 ? -1 : 1, n: k === 3 ? 1 : k, to, text: mirror ? `ply ${i + 1} must mirror ply ${n - i}: turn it to ${ang(to[i])}` : all.length > 1 ? `turn plies ${plyList}${froms.length === 1 ? ` from ${froms[0]}` : ''} to ${tos.join(' and ')}: with those the patch can quiet this panel` : `turn ply ${i + 1} to ${ang(to[i])}` };
}
/** With the coach off: the layup's next move, by row name. */
export function stackNext(a: StackAdvice | undefined, lastRow = -1): string {
  if (!a) return '';
  if (a.row === lastRow && a.kind === 'turn') return `Next: keep turning ply ${a.row + 1} (${a.dir > 0 ? '→' : '←'}): ${a.text}.`;
  if (a.row === lastRow && a.kind === 'add') return 'Next: ADD A PLY again (Space): six is the sweet spot.';
  if (a.kind === 'cure') return 'Next: CURE AND TEST (Enter): the patch can quiet this stack.';
  if (a.kind === 'add') return `Next: ${low(a.text)}: ADD A PLY (Space).`;
  if (a.kind === 'off') return `Next: ${low(a.text)}: Space on a ply takes it off.`;
  return `Next: ${a.text} (← → on it).`;
}
/** A step of the layup as keys to press, from the row the cursor is on. */
export function goStack(a: StackAdvice, row: number, again = false): string {
  const move = a.row === row ? '' : `${a.row > row ? '↓' : '↑'} to `;
  if (a.kind === 'cure') return 'Enter cures it.';
  if (a.kind === 'add') return `${move ? move + 'ADD A PLY, then Space' : 'Press Space on ADD A PLY'}${a.n > 1 ? ', ' + times(a.n) : ''}.`;
  if (a.kind === 'off') return `${move ? `${move}ply ${a.row + 1}, then Space` : `Press Space on ply ${a.row + 1}`} takes it off.`;
  const k = a.dir > 0 ? '→' : '←';
  if (again && !move) return `Again: ${k}, ${a.n > 1 ? `${a.n} more times` : 'once more'}.`;
  return `${move ? `${move}ply ${a.row + 1}, then ${k}` : `Press ${k} on ply ${a.row + 1}`}${a.n > 1 ? ', ' + times(a.n) : ''}.`;
}

/** With the coach off: what is wrong with the stack and what answers it, in a sentence. `short`: only what is wrong (the next move follows it). */
export function stackFix(pm: PanelModel, short = false): string {
  const pl = pm.plies, { best, floor } = bestLoop(pm), sym = symmetric(pl), T = pm.b.target;
  if (short && best?.st !== 3) return pl.length !== 6 ? `${pl.length} plies` : !sym ? 'The stack is not symmetric' : best ? 'The patch can quiet this stack, but with little gain to spare' : `The patch can get this stack to ${dB(floor, T)} dB at best, and PATCH ON wants ${T}`;
  if (best?.st === 3) return sym ? 'This stack will do: the patch can quiet it with gain to spare. Enter cures it' : 'The patch can quiet this stack, but it is not symmetric: mirror the top half in the bottom half, or Enter cures it as it is';
  if (pl.length !== 6) return `${pl.length} plies: six is the sweet spot (${pl.length < 6 ? 'Space on ADD A PLY' : 'Space on a ply takes it off'})`;
  if (!sym) return 'The stack is not symmetric: turn plies until the bottom half mirrors the top (ply 1 like ply 6, 2 like 5, 3 like 4)';
  return best ? 'The patch can quiet this stack, but with little gain to spare: turn plies (the outer ones count most) and watch the checklist' : 'The patch will not be able to quiet this stack enough: turn plies (the outer ones count most) and watch the checklist';
}

// =================================================================== part three: the loop
export const LOOP_ROWS = ['GAIN', 'PHASE', 'LOOP', 'RE-LAY THE PANEL', 'SIGN IT OFF ▸'] as const;
export const gainName = (B: PanelBench, gain: number) => { const j = gainStep(B.gainMax, gain); return j ? `+${(j * GAIN_DB).toFixed(1)} dB` : 'zero'; };
/** Part three's checklist: the panel as it is now, the margin before a squeal, and what three stars want. */
export function loopChecks(pm: PanelModel, loop: Loop = pm.loop): Check[] {
  const B = pm.b, T = B.target, L = pm.level(pm.modes(pm.plies, loop)), gm = pm.margin(loop, pm.plies), sq = L === Infinity, quiet = L <= T, live = loop.on && loop.gain > 0, st = pm.stars(pm.plies, loop);
  return [
    { key: 'panel', name: 'PANEL', ok: quiet, word: sq ? 'squealing' : quiet ? 'quiet enough' : 'too loud', nums: sq ? `wants ${T} dB` : quiet ? `${dB(L, T)} of ${T} dB` : `${dB(L, T)} dB, wants ${T}`, say: sq ? 'squealing' : 'too loud', first: true },
    !live ? { key: 'margin', name: 'MARGIN', ok: false, off: true, word: '', nums: loop.on ? 'the gain is at zero' : 'the loop is off', say: '' }
      : { key: 'margin', name: 'MARGIN', ok: gm > 0, word: gm <= 0 ? 'squealing' : gm < B.stars.gm3 ? 'close to a squeal' : 'safe', nums: gm <= 0 ? 'too much gain for this phase' : spare(gm), say: 'squealing' },
    { key: 'stars', name: 'FOR 3 STARS', star: true, ok: st === 3, word: st === 3 ? `quiet, with ${B.stars.gm3} dB or more to spare` : quiet && live && gm > 0 ? `not yet: ${gm.toFixed(1)} dB to spare, wants ${B.stars.gm3}` : `wants it quiet, with ${B.stars.gm3} dB to spare`, nums: '', say: '' },
  ];
}
export function loopTip(B: PanelBench, row: number, egg = false): string {
  if (egg) return 'The back bench: Space looks at what lies under the cloth.';
  return [`GAIN: how hard the patch pushes back, in ${GAIN_DB} dB steps. More is quieter, until one of the panel’s modes squeals. ← →.`,
    'PHASE: when the patch pushes (the dial). Its controller answers late, so the push must lead: near 180° it calms the panel. Past +180° it reads −180°, the same point. ← →.',
    'LOOP: switches the patch’s feedback on or off. Off, the panel is as loud as it was when tapped (OPEN LOOP). Space.',
    'RE-LAY THE PANEL: back to the stack, to turn plies and cure again. The loop is switched off; its gain and phase stay. Space.',
    `SIGN IT OFF: ends the level with the panel as it is now. It must be at ${B.target} dB or less. Space or Enter.`][row] || '';
}
/** What a change to the loop did. `was`: the loop before it. `row`: 0 the gain, 1 the phase, 2 the switch. */
export function loopChange(pm: PanelModel, was: Loop, row: number): Change {
  const B = pm.b, T = B.target, now = pm.loop, L0 = pm.level(pm.modes(pm.plies, was)), L1 = pm.level(), g0 = pm.margin(was, pm.plies), g1 = pm.margin();
  const head = row === 0 ? `GAIN ${gainName(B, now.gain)}` : row === 1 ? `PHASE ${ang(now.phase)}${now.phase === -180 && was.phase === 165 ? ' (past +180° it reads −180°, the same point)' : ''}` : now.on ? 'Loop on' : 'Loop off';
  let s: string;
  if (!now.on) s = row === 2 ? `Loop off: the panel is back to ${dB(L1, T)} dB.` : `${head}. Nothing changes yet: the loop is off.`;
  else if (now.gain <= 0) s = `${head}: with the GAIN at zero the patch does not push yet.`;
  else if (L1 === Infinity) s = `${head}: it squeals. The patch now feeds one of the panel’s modes instead of calming it.`;
  else {
    const d = (x: number, y: number) => (Math.abs(x - y) < 0.05 ? 'as before' : `${x < y ? 'down' : 'up'} ${Math.abs(x - y).toFixed(1)}`);
    const lev = L0 === Infinity ? `${dB(L1, T)} dB, and no squeal` : `${dB(L1, T)} dB (${d(L1, L0)})`;
    const plenty = row === 0 && now.gain > was.gain && L0 !== Infinity && Math.abs(L1 - L0) < 0.5 && L1 > T && g1 !== Infinity && g1 >= B.stars.gm3 + 4, gj = gainStep(B.gainMax, now.gain);
    let falls = 0; if (plenty) for (let j = gj + 1; j <= GAIN_STEPS; j++) { const l = { ...now, gain: gainAt(B.gainMax, j) }; if (pm.margin(l, pm.plies) <= 0) break; if (pm.level(pm.modes(pm.plies, l)) <= T) { if (j - gj >= 2) falls = j; break; } }   // where, at this phase, the panel first reaches the limit
    const mar = plenty && falls ? `margin ${g1.toFixed(1)} dB, plenty` : g1 === Infinity ? 'no squeal within reach' : g1 < GAIN_DB ? `margin ${g1.toFixed(1)} dB: one more step of GAIN and it squeals` : g0 === Infinity || g0 <= 0 ? `margin ${g1.toFixed(1)} dB` : `margin ${g1.toFixed(1)} dB (${d(g1, g0)})`;
    s = `${head}: ${lev}, ${mar}.`;
    if (plenty && falls) return { text: `${s} The level only reaches ${T} dB at about +${(falls * GAIN_DB).toFixed(1)}: keep raising GAIN.`, flips: flipsOf(loopChecks(pm, was), loopChecks(pm, now)), says: true };
  }
  return { text: s, flips: flipsOf(loopChecks(pm, was), loopChecks(pm, now)) };
}
/** The coach's next step in part three. `row`: 0 the gain, 1 the phase, 2 the switch, 3 re-lay, 4 sign off. `dir`: which way (0: Space, or Enter for the last). `n`: how many presses. `text`: what it is for. */
export interface LoopAdvice { row: number; dir: number; n: number; text: string; best?: Best }
/**
 * The step. A panel that is as good as this stack gets is signed off. A stack the patch cannot quiet is re-laid. Otherwise
 * the coach heads for the stack's best setting, in an order in which each press shows what it does and none squeals:
 * the loop on; one step of gain, so the patch is seen to bite; the phase round to where the margin is widest; then the
 * gain up to the level wanted. A step that would squeal is never asked for: the phase or the gain is put right first.
 */
export function adviseLoop(pm: PanelModel): LoopAdvice | undefined {
  const B = pm.b, lp = pm.loop, { best } = bestLoop(pm), gj = gainStep(B.gainMax, lp.gain), st = pm.stars();
  if (!best) return { row: 3, dir: 0, n: 1, text: 'No gain and phase make this stack quiet enough' };
  if (lp.on && st >= best.st) return { row: 4, dir: 0, n: 1, text: '', best };
  const safe = (l: Loop) => pm.margin({ ...l, on: true }, pm.plies) > 0, dph = ((((best.phase - lp.phase) % 360) + 540) % 360) - 180, pdir = dph > 0 || dph === -180 ? 1 : -1, pn = Math.abs(dph) / 15;
  const ph1 = { ...lp, phase: ((lp.phase + pdir * 15 + 540) % 360) - 180 }, g1 = { ...lp, gain: gainAt(B.gainMax, 1) };
  /** How many steps of phase, towards the best, until a loop with this gain does not squeal: the coach asks for no more than that before it goes on. */
  const until = (l: Loop) => { let k = 1; while (k < pn && !safe({ ...l, phase: ((lp.phase + pdir * 15 * k + 540) % 360) - 180 })) k++; return k; };
  if (!lp.on) {
    if (gj === 0 || safe(lp)) return { row: 2, dir: 0, n: 1, text: 'Switch the patch on', best };
    return dph ? { row: 1, dir: pdir, n: until(lp), text: 'With this phase it would squeal as soon as it is switched on: bring the PHASE round first', best } : { row: 0, dir: -1, n: Math.max(1, gj - best.j), text: 'With this much gain it would squeal as soon as it is switched on: lower the GAIN first', best };
  }
  if (gj === 0) { if (safe(g1) || !dph) return { row: 0, dir: 1, n: 1, text: 'Give it a little push, to see the patch bite', best };
    return { row: 1, dir: pdir, n: until(g1), text: 'With this PHASE the first step of GAIN would squeal: bring the PHASE round first, towards 180°', best }; }
  if (!safe(lp)) return dph && safe({ ...lp, phase: best.phase }) ? { row: 1, dir: pdir, n: pn, text: 'It squeals because the push comes at the wrong moment: bring the PHASE round', best } : { row: 0, dir: -1, n: 1, text: 'Too much gain: lower it until the squeal stops', best };
  if (dph) return safe(ph1) ? { row: 1, dir: pdir, n: pn, text: `Bring the PHASE round to ${best.phase === -180 ? '180° (−180° on the dial)' : ang(best.phase)}: the margin grows on the way`, best } : { row: 0, dir: -1, n: 1, text: 'One step less GAIN first, so the next step of PHASE does not squeal', best };
  return gj < best.j ? { row: 0, dir: 1, n: best.j - gj, text: `Now raise the GAIN until PANEL reads ${B.target} dB or less`, best } : { row: 0, dir: -1, n: gj - best.j, text: 'A little less GAIN leaves more margin before a squeal', best };
}
/** With the coach off: what is wrong with the loop and what answers it, in a sentence. */
export function loopFix(pm: PanelModel): string {
  const B = pm.b, lp = pm.loop, L = pm.level(), { best } = bestLoop(pm);
  if (L <= B.target) return loopPass(pm);
  if (!best) return 'No gain and phase make this stack quiet enough: Space on RE-LAY THE PANEL';
  if (!lp.on) return 'The loop is off: Space on LOOP switches the patch on';
  if (lp.gain <= 0) return 'The GAIN is at zero: → on GAIN makes the patch push';
  if (L === Infinity) return 'Squealing: lower the GAIN, or bring the PHASE round towards 180°';
  return `Too loud: ${dB(L, B.target)} dB, and it wants ${B.target}. More GAIN is quieter until it squeals; a PHASE near 180° leaves the most margin`;
}
/** With the coach off: the patch's next move, by row name. */
export function loopNext(a: LoopAdvice | undefined, lastRow = -1, T = 0): string {
  if (!a) return '';
  if (a.row === lastRow && a.dir && a.row <= 1) return a.row === 1 ? `Next: keep turning the PHASE (${a.dir > 0 ? '→' : '←'}) towards ${a.best && a.best.phase === -180 ? '180°' : a.best ? ang(a.best.phase) : 'where the margin is widest'}.` : a.dir > 0 ? `Next: keep raising the GAIN (→) until PANEL reads ${T} dB or less.` : `Next: one more step less GAIN (←): ${low(a.text)}.`;
  if (a.row === 4) return 'Next: SIGN IT OFF (Enter).';
  if (a.row === 3) return 'Next: RE-LAY THE PANEL (Space): no gain and phase quiet this stack.';
  const name = LOOP_ROWS[a.row].replace(' ▸', '');
  return `Next: ${low(a.text)} (${a.dir === 0 ? `Space on ${name}` : `${a.dir > 0 ? '→' : '←'} on ${name}`}).`;
}
/** A step of part three as keys to press, from the row the cursor is on. */
export function goLoop(a: LoopAdvice, row: number, again = false): string {
  const name = LOOP_ROWS[a.row].replace(' ▸', ''), k = a.dir > 0 ? '→' : '←';
  if (a.row === 4) return 'Enter signs it off.';
  if (a.dir === 0) return a.row === row ? `Press Space on ${name}.` : `${a.row > row ? '↓' : '↑'} to ${name}, then Space.`;
  if (again && a.row === row) return `Again: ${k}, ${a.n > 1 ? `${a.n} more times` : 'once more'}.`;
  return `${a.row === row ? `Press ${k} on ${name}` : `${a.row > row ? '↓' : '↑'} to ${name}, then ${k}`}${a.n > 1 ? ', ' + times(a.n) : ''}.`;
}
/** The panel as it is, once it is quiet enough: its stars, and the way out. */
export function loopPass(pm: PanelModel): string {
  const B = pm.b, st = pm.stars(), gm = pm.margin(), L = pm.level(), { best } = bestLoop(pm);
  const n = `Quiet enough: ${dB(L, B.target)} dB with ${spare(gm)}, ${st} star${st === 1 ? '' : 's'} for the panel.`;
  if (st >= 3) return `${n} Enter signs it off`;
  return `${n} Enter signs it off now. Three stars want ${B.stars.gm3} dB to spare${best && best.st === 3 ? '' : ': this stack cannot have them, so RE-LAY THE PANEL for those'}`;
}

// =================================================================== the job cards
/** The card at the start of each part: three short lines in big type, each new word with its meaning in passing. `small` and `src` are for H's card, under "The details". Every number is the level's own. */
export function jobCard(part: 'hull' | 'layup' | 'loop', sp: HullSpec, B: PanelBench): Job {
  if (part === 'hull') return { kicker: 'PART 1 OF 3 · THE HULL',
    job: `Make the owner’s cabin quiet: ${sp.target} dB or less at every engine speed from ${sp.range[0]} to ${sp.range[1]} rpm, adding no more than ${sp.budget} kg.`,
    how: 'Run the engine up to see where the cabin is too loud. Then fit fixes to the panels that ring until the line stays under the LIMIT.',
    then: 'Run it up again to prove it.',
    small: `dB (decibels) measure loudness: 10 dB less sounds about half as loud. rpm: the engine’s turns a minute. Hz: shakes a second; each panel rings at a pitch of its own. The checklist at the bottom right says in words whether the cabin is quiet enough and where it is loudest; the dashed line on the chart above it is what a run-up would record now, the white one what the last run-up did record. On the plot at the top right each measured panel is a flat line at the pitch it rings at, and the engine’s and propeller’s shakes are slanted rays: a red dot is a panel ringing at a speed where the cabin is too loud, an amber one a panel ringing loud where the cabin is still under the limit. Every fix adds weight. Three stars: ${sp.stars.kg3} kg or less added; two: ${sp.stars.kg2} kg or less.`,
    src: 'Peter Beck was a project engineer on a yacht in New Plymouth and consulted scientists from Industrial Research about acoustic vibration on it (Metro, 2008). The hull, its panels and every number here are the game’s own.' };
  if (part === 'layup') return { kicker: 'PART 2 OF 3 · THE CARBON PANEL',
    job: 'Build a carbon panel that can be made quiet: a stack of six plies (a ply is one sheet of carbon fibre, all its fibres running one way).',
    how: 'Turn each ply to 0°, 45°, 90° or −45°: the angles decide how stiff the panel is each way, and so the pitches it rings at. The checklist says whether the patch you fit next (a wafer that pushes back on the panel’s shaking) can quiet this stack. Keep it symmetric: the bottom half a mirror of the top.',
    then: 'Cure it (bake it hard) and tap it.',
    small: `OPEN LOOP is the panel’s level with the patch off: the lower the better, and ${OPEN_OK} dB or less is a safe start. The patch takes about 14 dB off it. The ticks on the chart are the pitches this stack will ring at (its modes); an amber one sits on the shaker’s hum, and is loud until the patch calms it. The stack takes ${B.plies[0]} to ${B.plies[1]} plies. A stack that is not symmetric would warp as it cures on a real bench; the game does not score that.` };
  return { kicker: 'PART 3 OF 3 · THE PATCH',
    job: `Quiet the cured panel to ${B.target} dB or less with the piezo patch (a ceramic wafer that feels the panel move and pushes back), without making it squeal.`,
    how: 'Switch the LOOP on (the patch’s feedback), set the PHASE (when it pushes: its controller answers late, so near 180° works) and raise the GAIN (how hard it pushes) a step at a time. Too much gain and the panel squeals.',
    then: 'Sign it off.',
    small: `MARGIN is how many more dB of gain it would take to make it squeal. A squeal trips the amplifier after a second or so and switches the loop off; nothing is lost. Three stars: ${B.target} dB or less with a margin of ${B.stars.gm3} dB or more; two with ${B.stars.gm2} dB or more. If no gain and phase get this stack there, RE-LAY THE PANEL.` };
}

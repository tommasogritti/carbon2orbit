// What the `grain` scene (scenes/Grain.ts) puts on the screen each frame: the HUD's panels (the section, the traces, the
// read-outs, the rows, the casting gauges), laid out by phase so that while a motor burns only the section and the trace
// are over the picture; and, for SD and HD, the moving parts of the 2D pictures (src/grain/view2d.ts): the pour, the
// motor and the booster cut along their length, their plumes, a case splitting, the turn's four pictures. XG draws the
// pictures in 3D (scenes/grain3d.ts) and keeps this file's HUD and labels.
import Phaser from 'phaser';
import { W, H } from '../core';
import { CORE_NAME, clamp } from '../grain/model';
import type { Cast } from '../grain/model';
import { solidChecks, hybridChecks, solidFix, hybridFix, pushMiss, shapeSays, solidTip, hybridTip, mpa } from '../grain/words';
import type { Advice } from '../grain/words';
import { H_KEYS } from '../grain/words';
import { AMBER, DIM, GREEN, RED, WHITE, Pen, mark, arrow, tag, stepLine, checkLine, flashLine, headline, allTicked, tipLine, drawFocus, keyWords, dot } from './guide';
import { LAB, POUR, calCell, CELL, STAND, STACK, stackBar, FINAL, paintSection, paintPorts } from '../grain/view2d';
import type { GrainScene } from './Grain';

type Gfx = Phaser.GameObjects.Graphics; type Box = readonly [number, number, number, number];
export { AMBER, DIM, GREEN, RED, WHITE, mpa };
export const INK = 0x0a0e14;
/** The words on a chart's faint lines. */
const FAINT = '#c9a85e';
/** The section's pictures, pixels across: the design's, and the firing's (the rules' own grid, shown smaller). */
export const N = 384, NS = 192;
export const LEAD = 1.3;          // seconds between FIRE and ignition
export const CURE_S = 3.2;        // seconds the two weeks of a cure take on the screen
export const AFTER_S = 2.4;       // seconds the cell is watched after a motor burns out, while its smoke hangs
export const WRECK_S = 3.2;       // and after a case splits
export const TURN_S = 4.8;        // seconds a caption of the turn holds
/** The last picture's seconds: the booster lights, burns out, and the picture ends. */
export const SIGN = { lit: 2.2, out: 6.8, end: 9.4 };
/** The turn's captions: sourced facts, nobody speaks or acts, and no reason is given for the change (the research notes, O1). Each has its own picture. */
export const TURN: [string, string][] = [
  ['Kept in a safe: a bendy, mouse-grey bar of solid rocket fuel. It stood for three months’ work.', 'Metro, April 2008 · the safe as drawn is the game’s own'],
  ['For his next rocket he would need 197 kg of it.', 'Metro, April 2008 · the stack only stands for the figure'],
  ['That April the company had just acquired a provisional patent for a hybrid fuel.', 'Metro, April 2008 · the folder is the game’s own picture'],
  ['The Ātea-1 that flew burned a hybrid: solid fuel at the back of the booster, and the rest of the booster full of liquid oxidiser under very high pressure.', 'Peter Beck, Science Learning Hub, 2011'],
];
/** The last picture's caption: what the Herald reported of the final ground test, and what is the game's. */
export const LAST: [string, string] = ['7 October 2009: the final ground test of Ātea-1, in an old jet-engine test cell at Air New Zealand’s engineering base in Auckland. Those watching stood behind six layers of glass.', 'NZ Herald, 8 October 2009 · the cell as drawn is the game’s own'];
/** Where the captions' band begins (it is the bottom 22 % of the picture), and how far the stand is panned for the turn's last picture. */
const BAND = 140, TURN_PAN = -84;
/** The HUD's boxes, in screen units. While a motor burns: only the small section and the trace, along the bottom. `BOXN`: on a phone, where the page's buttons lie down the right edge, the right-hand panels sit further left. */
const BOX = { disc: [4, 30, 98, 100], cal: [4, 132, 98, 44], trace: [104, 111, 121, 65], rows: [228, 105, 88, 72], rowsD: [228, 92, 88, 85], discF: [4, 112, 60, 64], traceF: [196, 111, 120, 65], mach: [68, 162, 124, 14] } as const;
const BOXN = { ...BOX, trace: [104, 111, 98, 65], rows: [204, 105, 88, 72], rowsD: [204, 92, 88, 85], traceF: [172, 111, 120, 65], mach: [66, 162, 104, 14] } as const;
/** What is on the screen now: which picture (0 the lab, 1 the cell, 2 the stand, 3 the cast's close-up, 4 the safe, 5 the stack, 6 the folder, 7 the last test's cell through its window), how far the stand is panned, and the panels. While a grain is cast only the small section and the gauges are up, so the pot under its bell jar is clear. */
export interface Lay { view: number; pan: number; disc?: Box; cal?: Box; trace?: Box; rows?: Box; mach?: Box }
export function lay(s: GrainScene): Lay {
  const B = s.narrow ? BOXN : BOX;
  if (s.phase === 'sign') return { view: 7, pan: 0 };
  if (s.act === 'turn') { const i = Math.min(TURN.length - 1, Math.floor(s.turnT / TURN_S)); return i < 3 ? { view: 4 + i, pan: 0 } : { view: 2, pan: TURN_PAN }; }
  if (s.phase === 'fire') return { view: s.act === 'solid' ? 1 : 2, pan: s.act === 'solid' ? 0 : -STAND.pan, disc: B.discF, trace: B.traceF, mach: s.act === 'hybrid' ? B.mach : undefined };
  if (s.act === 'solid' && s.phase !== 'design') return { view: 3, pan: 0, disc: B.discF, rows: B.rows };
  return { view: s.act === 'solid' ? 0 : 2, pan: 0, disc: B.disc, cal: B.cal, trace: B.trace, rows: B.rowsD };   // the design's rows are taller: a line under them says what the chosen row does
}

const panel = (g: Gfx, [x, y, w, h]: Box) => g.fillStyle(INK, 0.92).fillRoundedRect(x, y, w, h, 3).lineStyle(0.4, 0x3a4658, 1).strokeRoundedRect(x, y, w, h, 3);
const dashH = (g: Gfx, x0: number, x1: number, y: number, col: number, a = 0.8) => { g.lineStyle(0.35, col, a); for (let x = x0; x < x1 - 1; x += 3) g.lineBetween(x, y, x + 1.5, y); };
/** A soft round puff from the scene's pool (one texture, tinted and stretched): smoke, or with `add` light. `z` its depth: 10.5 is over the picture's moving parts, 8 under them, 10.95 over the last picture's window. XG has no pool: its picture is all in 3D. */
function blob(s: GrainScene, x: number, y: number, rx: number, ry: number, col: number, a: number, add = false, z = 10.5) {
  const im = s.puffs[s.pi]; if (!im || a <= 0.004) return; s.pi++;
  im.setPosition(x, y).setDisplaySize(2 * rx, 2 * ry).setTint(col).setAlpha(Math.min(1, a)).setBlendMode(add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL).setVisible(true); if (im.depth !== z) im.setDepth(z);
}
/** Light thrown on the picture (HD). */
const soft = (s: GrainScene, x: number, y: number, rx: number, ry: number, col: number, a: number, z = 10.5) => blob(s, x, y, rx * 1.4, ry * 1.4, col, a * 1.5, true, z);
/** A plume: a run of blobs from (x, y) downrange, their half-height going from r0 to r1, their light falling away with the distance. */
const jet = (g: Gfx, x: number, y: number, len: number, r0: number, r1: number, col: number, a: number, n = 16) => { for (let i = 0; i < n; i++) { const u = i / (n - 1), r = r0 + (r1 - r0) * u; g.fillStyle(col, a * (1 - u) * (1 - 0.3 * u)).fillEllipse(x + u * len, y, Math.max((len / n) * 2.6, r * 1.5), 2 * r); } };
/** A puff of smoke with a soft edge. */
const puff = (s: GrainScene, x: number, y: number, r: number, col: number, a: number, z = 10.5) => blob(s, x, y, r * 1.5, r * 1.5, col, a * 1.15, false, z);
/** A curve of n samples through `at`, solid or dashed. */
const curve = (g: Gfx, n: number, at: (i: number) => [number, number], dash = 0) => { let prev: [number, number] | undefined; for (let i = 0; i < n; i++) { const p = at(i); if (prev && (!dash || Math.floor(i / dash) % 2 === 0)) g.lineBetween(prev[0], prev[1], p[0], p[1]); prev = p; } };
const cross = (g: Gfx, x: number, y: number, r: number, col: number, wd = 0.6) => g.lineStyle(wd, col, 1).lineBetween(x - r, y - r, x + r, y + r).lineBetween(x + r, y - r, x - r, y + r);
/** A thing thrown: where it is `t` seconds on, until it lands on `ground` and stays there. `on`: it has landed. */
const fly = (x: number, y: number, vx: number, vy: number, t: number, ground: number) => { const G = 230, tl = (-vy + Math.sqrt(vy * vy + 2 * G * Math.max(0, ground - y))) / G, u = Math.min(t, tl); return { x: x + vx * u, y: Math.min(ground, y + vy * u + 0.5 * G * u * u), on: t >= tl, u, since: t - tl }; };
const quad = (g: Gfx, col: number, a: number, cx: number, cy: number, ang: number, len: number, th: number) => { const c = Math.cos(ang), n = Math.sin(ang), hx = (len / 2) * c, hy = (len / 2) * n, tx = (-th / 2) * n, ty = (th / 2) * c; g.fillStyle(col, a).beginPath().moveTo(cx - hx - tx, cy - hy - ty).lineTo(cx + hx - tx, cy + hy - ty).lineTo(cx + hx + tx, cy + hy + ty).lineTo(cx - hx + tx, cy - hy + ty).closePath().fillPath(); };

// ------------------------------------------------------------------ the frame
export function drawScene(s: GrainScene) {
  const g = s.hud, w = s.world, gl = s.glow, tx = s.tx; g.clear(); w.clear(); s.top.clear(); s.dim.clear(); gl?.clear(); s.back.clear(); s.li = 0; s.demo = -1;
  for (let i = 0; i < s.pi; i++) s.puffs[i].setVisible(false); s.pi = 0;
  for (const l of s.labels) l.setVisible(false);
  for (const k of Object.keys(tx)) tx[k].setVisible(false);
  const story = s.act === 'turn' || s.phase === 'sign', L = lay(s);
  s.pan = L.view !== 2 || story || s.view !== 2 ? L.pan : s.pan + (L.pan - s.pan) * Math.min(1, s.dtNow * (s.phase === 'fire' ? 3.2 : 9)); s.view = L.view;
  if (Math.abs(s.pan - L.pan) < 0.05) s.pan = L.pan;
  s.cl = story ? undefined : s.coach.now(s);
  if (s.t > s.callT) { const [c, bad] = story ? ['', false] as const : idleCall(s); s.call = c; s.callBad = bad; }
  if (s.call && !story && !s.jobDue) { tx.call.setText(keyWords(dot(s.call))).setColor(s.callBad ? RED : AMBER).setX(s.narrow ? 196 : 208).setVisible(true); const b = tx.call.getBounds(); g.fillStyle(INK, 0.72).fillRoundedRect(b.x - 2.5, b.y - 1, b.width + 5, b.height + 2, 2.5); }
  if (!s.x3) { s.bg.forEach((b, i) => b.setVisible(i === L.view).setX(i === 2 ? s.pan : 0)); s.win!.setVisible(L.view === 7); }
  const firing = s.phase === 'fire' && s.fireT >= 0, trS = s.fired, trH = s.hfired, i = s.fireIdx();
  const burn = !firing ? 0 : s.act === 'solid' ? (s.boomT >= 0 || s.fireT > trS!.tb ? 0 : clamp(trS!.P[i] / s.p.solid.pLimit, 0, 1.5)) : s.fireT < trH!.tb ? clamp(trH!.P[i] / s.p.hybrid.pLimit, 0, 1.5) : 0;
  s.hf?.set({ act: L.view, burn, boom: s.boomT >= 0 ? Math.max(0, 1 - s.boomT / 0.5) : 0, pan: s.pan });
  // Peter stands in the lab while a grain is designed; nowhere else is he drawn whole
  const p3 = s.x3 && L.view === 0 ? s.x3.peter() : undefined;
  if (p3) { s.peter.setDisplaySize(1.73 * p3.k * (26.8 / 38), 1.73 * p3.k); s.back.fillStyle(0x000000, 0.22).fillEllipse(p3.x, p3.y - 0.4, 0.62 * p3.k, 0.1 * p3.k); }
  s.peter.setVisible(L.view === 0 && (!s.x3 || !!p3)).setPosition(p3 ? p3.x : LAB.peter, p3 ? p3.y : LAB.floor);
  s.discImg.setVisible(!!L.disc);
  drawSteps(s);
  if (story) { drawStory(s, g, w, L); s.x3?.set(s, L.view, burn); return; }
  paintDisc(s);
  if (L.disc) drawDisc(s, g, L.disc);
  if (s.act === 'solid') {
    if (s.phase === 'design') drawLab(s, g);
    else if (s.phase === 'fire') { if (!s.x3) drawMotor(s, w, gl); }
    else { drawDays(s, s.x3 ? s.x3.days() : calCell, g); if (!s.x3) drawPour(s, w); }
    if (L.trace) traceS(s, g, L.trace);
    if (L.cal) calS(s, g, L.cal);
    if (L.rows) { if (s.phase === 'design') drawRows(s, g, L.rows); else drawCast(s, g, L.rows); }
  } else {
    if (!s.x3) drawBooster(s, w, gl, s.pan);
    if (L.trace) traceH(s, g, L.trace);
    if (L.cal) calH(s, g, L.cal);
    if (L.rows) drawRows(s, g, L.rows);
    if (L.mach) machBar(s, g, L.mach);
  }
  // a firing's verdict in a word, for a few seconds after it; and the coach's outline, the other panels dimmed
  if (s.t < s.stampT && s.phase === 'design') tx.big.setText(s.stamp[0]).setColor(s.stamp[1]).setAlpha(1).setPosition(165, 58).setVisible(true);
  const f = ring(s); if (f) drawFocus(s.dim, s.t, f);
  s.x3?.set(s, L.view, burn);
}
/** The step line along the top: which part of the level this is, and where in it the player is. */
function drawSteps(s: GrainScene) {
  const two = s.act === 'hybrid' || s.phase === 'sign';
  const cur = two ? (s.phase === 'sign' ? 2 : s.phase === 'fire' ? 1 : s.s2 > 0 ? 2 : 0) : s.act !== 'solid' ? 3 : s.phase === 'design' ? (s.s1 > 0 ? 3 : 0) : s.phase === 'fire' ? 2 : 1;
  stepLine(s.pen, 4, 1, two ? 'PART 2 OF 2' : 'PART 1 OF 2', two ? ['SIZE', 'FIRE', 'SIGN OFF'] : ['SHAPE', 'CAST', 'FIRE'], cur);
}
/** How little of its bubbles the mix must still hold before the screen says to pour: a pour begun here, in a thin stream, is a clean one (begun at the old 0.12 it was not quite). The rules (`Cast`) are unchanged: this is only when WAIT ends. */
export const GAS_OK = 0.06;
/** The cast, this second: the one word for it, what to do, its colour, which gauge it comes from, and the banner's sentence. */
export function castNow(c: Cast): { word: string; sub: string; col: string; gauge: number; text: string } {
  const C = c.c, late = c.pot > C.thick;
  if (c.poured <= 0 && c.gas > GAS_OK) return { word: 'WAIT', sub: 'bubbles are still rising out of the mix', col: AMBER, gauge: 0, text: 'Wait: the bubbles must rise out of the mix first. When the BUBBLES bar is down in its green end, hold Space to pour' };
  const text = 'Hold Space to pour, and let go whenever POUR RATE leaves the green. Fill the MOULD before POT LIFE reaches the red';
  if (c.rate > C.ok) return { word: 'STOP', sub: 'let go: too thick a stream traps air', col: RED, gauge: 2, text };
  if (c.rate > 0.42) return { word: 'SLOWER', sub: 'let go for a moment', col: AMBER, gauge: 2, text };
  return { word: 'POUR', sub: late ? 'hold Space: the mix is setting' : 'hold Space', col: GREEN, gauge: late ? 1 : 2, text };
}
/** What the banner says while a motor burns: there is nothing to press. */
export const WATCH = 'Watch, nothing to press: the white line is the real push, the dashed one the prediction.';
export const WATCH_H = 'Watch, nothing to press: the white lines are the real firing, and the bar at the bottom is the speed the rocket would reach.';
/** A step the coach advises, as keys to press: "↓ to LENGTH, then →: longer, for more push all the way, 3 times." When the player has just pressed that very step, only "Again", and how many more. */
export function goWords(s: GrainScene, a: Advice, bare = false): string {
  const k = a.dir > 0 ? '→' : '←', name = s.rows()[a.row].name.replace(' (AND ROD)', ''), core = s.act === 'solid' && a.row === 0, l = s.last;
  if (l && l.row === a.row && l.dir === a.dir && s.row === a.row) return core ? `Again: ${k}.` : `Again: ${k}, ${a.more ? `${a.more + 1} more times` : 'once more'}.`;
  return `${a.row === s.row ? `Press ${k} on ${name}` : `${a.row > s.row ? '↓' : '↑'} to ${name}, then ${k}`}${bare ? '' : ': ' + a.step}${a.more && !core ? `, ${a.more + 1} times` : ''}.`;   // `bare`: the keys only, when the sentence before has said what the step is for
}
/** After a pass in act two, one order at a time. On SIGN OFF, where a pass leaves the cursor: the stars, the way out, and after it the way to three while they can still be had. Off that row: the step towards three, and after it the way back. */
export function passLine(s: GrainScene): string {
  const st = s.s2, n = `Passed, with ${st} star${st === 1 ? '' : 's'}.`, v = s.hpredV, on = s.row === 6, end = on ? 'Space on SIGN OFF ▸ ends the level.' : '↓ to SIGN OFF ▸, then Space, ends the level.';
  if (st >= 3) return `${n} ${end}`;
  if (!s.lead3) return `${n} Three wanted it within ${s.p.hybrid.stars.fires3} firings of the measuring one. ${end}`;
  if (s.star) return on ? `${n} You can finish now: Space on SIGN OFF ▸. Or go for 3: ${goWords(s, s.star, true)}` : `${n} For 3: ${goWords(s, s.star).replace(/^Press/, 'press')} Or ↓ to SIGN OFF ▸, then Space.`;
  return v?.ok && v.q3 && s.hm.light() ? `${n} The booster on the screen would have 3: Enter fires it.` : `${n} ${end}`;
}
/** The coach's outline, if it is to be drawn now: not behind the job card, and not on a row that the banner on the screen does not name. */
const ring = (s: GrainScene) => { const f = s.cl?.focus; return f && !s.jobDue && (!f.name || s.call.includes(f.name)) ? f : undefined; };
/** Does a firing lie on the prediction, so that the dashed line is hidden under the white one? (After the measuring firing of a clean cast it does.) */
const onIt = (a: { F: number[]; tb: number; dt: number }, b: { F: number[]; tb: number; dt: number }, top: number) => { if (Math.abs(a.dt - b.dt) > 1e-9 || Math.abs(a.tb - b.tb) > 0.06) return false; for (let i = 0, n = Math.min(a.F.length, b.F.length); i < n; i += 2) if (Math.abs(a.F[i] - b.F[i]) > top * 0.015) return false; return true; };
/** What a chart's title says of its lines once there is a firing on it. */
const LINES = 'white: the firing · dashed: the prediction', LINES_ON = 'white: the firing, right on the prediction';
const same = (a: object, b: object) => Object.keys(a).every((k) => (a as Record<string, number>)[k] === (b as Record<string, number>)[k]);
/** What the banner at the top says when nothing else has just been said, and whether it is a warning: the coach's line if it has one; else what the screen is for and what to press, or the verdict in words and the row that answers it. A pass is only spoken of while the design that passed is still the one on the screen. */
function idleCall(s: GrainScene): readonly [string, boolean] {
  if (s.cl) return [s.cl.text, s.cl.bad];
  if (s.act === 'solid') {
    if (s.phase === 'cast') return [castNow(s.cast!).text, false];
    if (s.phase === 'cure') return [`Curing: day ${Math.max(1, s.day)} of ${s.p.solid.weeks.cycle * 7}. Nothing to press: the firing comes next`, false];
    if (s.phase === 'fire') return [s.fireT < 0 || s.boomT >= 0 ? '' : WATCH, false];
    const m = s.sm, tr = s.pred[s.pred.length > 1 ? 1 : 0], v = s.predV!, b = s.best1, head = headline(solidChecks(m, tr, v));
    if (b) return same(m.d, b.d) ? [`Passed in week ${b.week}. Space on GO ON ▸ for part two, or cast another.`, false] : [`${v.ok ? 'This one fits too' : head}. GO ON ▸ keeps the pass of week ${b.week}.`, false];
    if (s.showFired && s.result) return [s.result, s.resultBad];
    if (v.ok) return [s.sure ? 'It fits. Enter casts it and fires it.' : 'It fits on the guess, but only just: a little off and the firing would miss. Enter casts it anyway.', false];
    return [`${head}. ${solidFix(m, tr, v)}.`, v.burst || !v.peakOk];
  }
  if (s.phase === 'fire') return [s.fireT < 0 || s.boomT >= 0 ? '' : WATCH_H, false];
  const m = s.hm, tr = s.hpred[s.hpred.length > 1 ? 1 : 0], v = s.hpredV!, b = s.best2, ok = v.ok && m.light(), bad = !m.light() || v.through || !v.peakOk, head = headline(hybridChecks(m, tr, v));
  if (b && same(m.d, b.d)) return [passLine(s), false];
  if (b) return [ok && v.q3 && s.lead3 ? 'This one would have 3 stars. Enter fires it.' : `${ok ? 'This one passes too' : head}. SIGN OFF ▸ signs the firing that passed, at Mach ${b.tr.mach.toFixed(2)}.`, bad];
  if (s.showFired && s.result) return [s.result, s.resultBad];
  if (ok) return [s.sure ? 'It passes on paper. Enter fires it.' : 'It passes on the guess, but only just: a little off and the firing would fail. Enter fires it anyway.', false];
  return [`${head}. ${hybridFix(m, tr, v)}.`, bad];
}

// ------------------------------------------------------------------ the section through the grain
/** Paint the section: the design's (finely), or the firing's as it burns and what is left after it (on the rules' own grid). Painted again only when it changes. */
export function paintDisc(s: GrainScene) {
  const fire = s.phase === 'fire', firing = fire && s.fireT >= 0, i = s.fireIdx(), n = fire ? NS : N, tex = fire ? s.discS : s.disc, img = fire ? s.discDataS : s.discData;
  let key: string;
  if (s.act === 'hybrid' || s.phase === 'sign') {
    const sp = s.p.hybrid, d = s.hm.d, r0 = sp.port[d.port] / 2, tr = s.hfired, lead = fire && !firing, shown = !lead && (firing || s.showFired) && !!tr, lit = firing && s.fireT < tr!.tb;
    key = lit ? '' : `h${n}|${d.ports}|${d.port}|${shown ? s.hm.fires + (s.phase === 'sign' ? 's' : '') : ''}`; if (key && key === s.discKey) return;
    paintPorts(img, n, sp.rg, s.hm.centres(sp.ports[d.ports]), shown ? tr!.R[lit ? i : tr!.R.length - 1] : r0, r0, lit, s.t, r0 + s.hm.web() - sp.wMin, shown && !lit);
  } else {
    const m = s.sm, d = m.d, tr = s.fired, burst = firing && tr!.burst >= 0 && s.fireT >= tr!.burst, over = firing && (burst || s.fireT > tr!.tb);
    const vs = fire || s.phase === 'cure' ? s.voids : [];   // what the cast left in it shows as soon as it is cast, not only once it burns
    key = firing && !over ? '' : `s${n}|${d.core}|${d.bore}|${d.points}|${d.depth}|${over ? 'x' + m.fires : ''}|${vs.length ? 'v' + s.seed : ''}`; if (key && key === s.discKey) return;
    paintSection(img, m.geo(d, n), m.sp.rc, firing ? tr!.W[over ? tr!.W.length - 1 : i] : -1, vs, s.t, over);
  }
  s.discKey = key; tex.getContext().putImageData(img, 0, 0); tex.refresh(); if (s.discImg.texture !== tex) s.discImg.setTexture(tex.key);
}
/** The section's panel: the liner and the case round the picture, a title, and what the core's shape does. */
function drawDisc(s: GrainScene, g: Gfx, box: Box) {
  const [bx, by, bw, bh] = box, big = bw > 80, r = big ? 38 : 24, f = r / 40, cx = bx + bw / 2, cy = by + (big ? 50.4 : 36), solid = s.act === 'solid';
  panel(g, box); s.discImg.setPosition(cx, cy).setDisplaySize(2 * r, 2 * r);
  if (solid) { g.lineStyle(1.3 * f, 0xc4aa78, 1).strokeCircle(cx, cy, r + 0.65 * f); g.lineStyle(3.2 * f, 0x9aa4b0, 1).strokeCircle(cx, cy, r + 2.9 * f); g.lineStyle(0.5 * f, 0xe6ecf2, 0.8).strokeCircle(cx, cy, r + 3.6 * f); g.lineStyle(0.4, 0x3a4048, 1).strokeCircle(cx, cy, r + 4.5 * f); }
  else { g.lineStyle(1.1 * f, 0x963c2e, 1).strokeCircle(cx, cy, r + 0.55 * f); g.lineStyle(3.4 * f, 0x17191d, 1).strokeCircle(cx, cy, r + 2.8 * f); g.lineStyle(0.35, 0x565c68, 0.9); for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; g.lineBetween(cx + Math.cos(a) * (r + 1.3 * f), cy + Math.sin(a) * (r + 1.3 * f), cx + Math.cos(a + 0.09) * (r + 4.3 * f), cy + Math.sin(a + 0.09) * (r + 4.3 * f)); } g.lineStyle(0.4, 0x6a7280, 0.9).strokeCircle(cx, cy, r + 4.5 * f); }
  s.lab(bx + 3, by + 2, !big ? 'CUT ACROSS' : solid ? 'THE FUEL, CUT ACROSS: it burns from the hole outwards' : 'THE FUEL, CUT ACROSS: it burns from the holes outwards');
  if (!big) return;
  if (solid) { const sh = s.sm.shape(); s.lab(cx, by + bh - 1.2, `${CORE_NAME[s.sm.kind()]}: ${shapeSays(s.sm)}`, sh === 'neutral' ? GREEN : AMBER, 0.5, 1); }
  else if (s.showFired && s.hfired?.end === 'through') s.lab(cx, by + bh - 1.2, 'BURNED THROUGH TO THE CASE', RED, 0.5, 1);
  else { const sp = s.p.hybrid, n = sp.ports[s.hm.d.ports]; s.lab(cx, by + bh - 1.2, `${n} PORT${n > 1 ? 'S' : ''}: ${(s.hm.web() * 1000).toFixed(0)} mm of fuel between a port and the case`, n > 1 ? AMBER : GREEN, 0.5, 1); }
}

// ------------------------------------------------------------------ act one's pictures
/** The lab while a grain is designed: the egg's ring when it is chosen, and its glint. */
function drawLab(s: GrainScene, g: Gfx) {
  const e = s.eggAt(), t = s.t;
  if (s.eggSel) g.lineStyle(0.8, 0xffcf6b, 0.6 + 0.4 * Math.sin(t * 6)).strokeCircle(e.x, e.y, e.r);
  else if (!s.eggFound && t % 6 < 0.35) { const k = Math.sin(((t % 6) / 0.35) * Math.PI); g.lineStyle(0.4, 0xffffff, 0.8 * k).lineBetween(e.x - 2 * k, e.y - 5, e.x + 2 * k, e.y - 5).lineBetween(e.x, e.y - 5 - 2 * k, e.x, e.y - 5 + 2 * k); }
  // HD: dust turning in the tubes' light
  if (s.glow) for (let j = 0; j < 30; j++) { const ph = (t * (0.012 + (j % 5) * 0.004) + j * 0.137) % 1, r = 0.8 + (j % 3) * 0.35; blob(s, 108 + ((j * 53.7) % 206) + Math.sin(t * 0.3 + j) * 3, 16 + ph * 84, r, r, 0xfff8e0, 0.55 * Math.sin(ph * Math.PI) * (0.55 + 0.45 * Math.sin(t * 1.3 + j * 2)), true); }
}
/** The wall calendar's days crossed off as the grain cures. */
function drawDays(s: GrainScene, cell: (k: number) => [number, number, number, number] | undefined, g: Gfx) {
  if (s.phase !== 'cure') return;
  for (let k = 0; k < s.day; k++) { const c = cell(k); if (!c) continue; const [x, y, w, h] = c, m = Math.min(w, h) * 0.2; g.lineStyle(Math.max(0.5, w * 0.11), 0xc0303a, 0.95).lineBetween(x + m, y + m, x + w - m, y + h - m).lineBetween(x + w - m, y + m, x + m, y + h - m); }
}
/** The cast's close-up (SD and HD): the pot bubbling under the bell jar, then the gloved hand tipping it over the mould: the stream is as thick as the pour is fast, and what it traps shows as bubbles in the mix. */
function drawPour(s: GrainScene, w: Gfx) {
  const c = s.cast; if (!c) return;
  const P = POUR, t = s.t, x = P.x, iw = P.w, yb = P.y - 2.4, ih = P.h - 2.4, top = P.y - P.h, cure = s.phase === 'cure', inHand = !cure && (c.poured > 0 || c.rate > 0.01), ys = yb - ih * c.poured, MIX = 0x7e7a7c;
  // the mix in the mould, its skin, and the bubbles it kept
  if (c.poured > 0) { w.fillStyle(MIX, 1).fillRect(x - iw / 2, ys, iw, yb - ys); w.fillStyle(0xa6a2a6, 1).fillRect(x - iw / 2, ys, iw, 0.7); for (let j = 0; j < 40; j++) { const hy = yb - ((j * 13.7) % (ih * c.poured + 0.01)); w.fillStyle(0xcfcbd0, 0.5).fillRect(x - iw / 2 + ((j * 7.3) % iw), hy, 0.4, 0.4); } }
  for (const b of s.bub) { const bx = x - iw / 2 + 1.6 + b.u * (iw - 3.2), by = yb - ih * b.h - b.r; if (Math.abs(bx - x) < 2.6) continue; w.fillStyle(0x23201e, 1).fillCircle(bx, by, b.r); w.lineStyle(0.3, 0xe4e0e4, 0.9).strokeCircle(bx, by, b.r); w.fillStyle(0xffffff, 0.8).fillCircle(bx - b.r * 0.35, by - b.r * 0.35, b.r * 0.25); }
  // the mandrel down the middle, held by a spider across the tube's mouth
  w.fillStyle(0x6f7680, 1).fillRect(x - 2, top - 14, 4, P.h + 11.6); w.fillStyle(0xc4cbd4, 1).fillRect(x - 1.6, top - 14, 3.2, P.h + 11.6); w.fillStyle(0xf2f4f8, 0.9).fillRect(x - 1, top - 14, 0.7, P.h + 11.6);
  w.fillStyle(0x3a3f4a, 1).fillRect(x - 5.4, top - 2.8, 10.8, 2.4).fillRect(x - 2.6, top - 16, 5.2, 2.4);
  if (!inHand && !cure) {   // the pot under the bell jar, on the bench behind: the vacuum draws its bubbles up and out
    const [px, py, pw, ph] = P.pot; w.fillStyle(0xe6ebf0, 0.85).fillRoundedRect(px, py, pw, ph, 1); w.fillStyle(MIX, 1).fillRect(px + 1, py + 4.4, pw - 2, ph - 5.4); w.fillStyle(0xa6a2a6, 1).fillRect(px + 1, py + 4.4, pw - 2, 0.6);
    const n = Math.round(c.gas * 18); for (let k = 0; k < n; k++) { const ph2 = (t * (0.7 + (k % 5) * 0.13) + k * 0.37) % 1; w.fillStyle(0xf2f6fa, 0.95 * (1 - ph2 * 0.6)).fillCircle(px + 2 + ((k * 2.7) % (pw - 4)), py + ph - 2 - ph2 * (ph - 4), 0.5 + 0.35 * (k % 3)); }
    return;
  }
  if (!inHand) return;
  // the stream: as thick as the pour is fast; too thick, and it folds air in where it lands
  const [lx, ly] = P.lip, sw = 0.5 + 4.6 * c.rate, wob = c.rate > c.c.ok ? Math.sin(t * 31) * 0.5 * (c.rate - c.c.ok) * 6 : 0;
  if (c.rate > 0.02 && !c.done) { w.fillStyle(MIX, 1).fillRect(lx - sw / 2 + wob, ly, sw, ys - ly + 0.6); w.fillStyle(0xa6a2a6, 0.9).fillRect(lx - sw / 2 + wob, ly, Math.min(0.7, sw * 0.3), ys - ly);
    if (c.rate > c.c.ok) for (let k = 0; k < 5; k++) { const ph = (t * 3 + k * 0.2) % 1; w.fillStyle(0xf2f6fa, 0.9 * (1 - ph)).fillCircle(lx + (k - 2) * 1.6 + wob, ys - ph * 3.4, 0.6 + 0.3 * (k % 2)); } }
  // the beaker tipping about its lip, the mix left in it, the glove's fingers round it, the sleeve away to the right
  const k = 215, th = 0.2 + 1.05 * clamp(c.rate / 0.7, 0, 1), cs = Math.cos(th), sn = Math.sin(th), bw = 0.1, bh = 0.125;
  const at = (u: number, v: number): [number, number] => [lx + (u * cs + v * sn) * k, ly + (-u * sn + v * cs) * k];
  const fill = (col: number, a: number, pts: [number, number][]) => { w.fillStyle(col, a).beginPath(); pts.forEach(([u, v], j) => { const [qx, qy] = at(u, v); if (j) w.lineTo(qx, qy); else w.moveTo(qx, qy); }); w.closePath().fillPath(); };
  const [wx, wy] = at(bw + 0.03, bh * 0.55);
  w.lineStyle(0.074 * k, 0x101216, 1).lineBetween(wx + 6, wy - 1, 330, 58).lineStyle(0.064 * k, 0x23262e, 1).lineBetween(wx + 6, wy - 1, 330, 58); w.lineStyle(0.078 * k, 0x2f5f8e, 1).lineBetween(wx - 2, wy + 1, wx + 9, wy - 1.6).lineStyle(0.07 * k, 0x5c9fd8, 1).lineBetween(wx - 2, wy + 1, wx + 8.4, wy - 1.5);
  w.fillStyle(0x6fb0e6, 1).fillCircle(...at(bw + 0.012, bh * 0.52), 0.056 * k);
  fill(0x15171c, 1, [[-0.004, -0.004], [bw + 0.004, -0.004], [bw * 0.94 + 0.004, bh + 0.004], [bw * 0.06 - 0.004, bh + 0.004]]); fill(0xe9eef2, 1, [[0, 0], [bw, 0], [bw * 0.94, bh], [bw * 0.06, bh]]);
  const left = 1 - 0.8 * c.poured; fill(MIX, 1, [[bw * 0.04, bh * (1 - 0.8 * left)], [bw * 0.97, bh * (1 - 0.8 * left)], [bw * 0.93, bh * 0.97], [bw * 0.08, bh * 0.97]]);
  if (c.rate > 0.02) fill(MIX, 1, [[0, 0], [bw * 0.3, bh * 0.05], [bw * 0.08, bh * (1 - 0.8 * left) + 0.004], [bw * 0.02, bh * 0.2]]);
  const [r0x, r0y] = at(0, 0), [r1x, r1y] = at(bw, 0); w.lineStyle(0.012 * k, 0xffffff, 0.9).lineBetween(r0x, r0y, r1x, r1y);
  for (let j = 0; j < 4; j++) { const v = bh * (0.2 + 0.2 * j), [ax, ay] = at(bw * (0.3 + 0.03 * j), v), [fx, fy] = at(bw * 1.02, v + 0.004);
    w.lineStyle(0.026 * k, 0x2f5f8e, 1).lineBetween(ax, ay, fx, fy).lineStyle(0.021 * k, 0x6fb0e6, 1).lineBetween(ax, ay, fx, fy); w.fillStyle(0x6fb0e6, 1).fillCircle(ax, ay, 0.0105 * k); }
}
/** Act one's motor in the cell, cut along its length: the case, the grain burning back from its core, the nozzle; its white-hot plume and thick white smoke, which hangs after burnout; or the case split, its halves and burning pieces thrown, the cell full of smoke. */
function drawMotor(s: GrainScene, w: Gfx, gl?: Gfx) {
  const sp = s.p.solid, d = s.sm.d, tr = s.fired!, k = CELL.k, y = CELL.y, x0 = CELL.x0, L = sp.length[d.length] * k, R = sp.rc * k, t = s.t;
  const i = s.fireIdx(), burst = s.boomT >= 0, bt = s.boomT, lit = s.fireT >= 0 && s.fireT <= tr.tb && !burst, done = s.fireT > tr.tb && !burst, wb = s.fireT < 0 ? 0 : tr.W[i], F = lit ? tr.F[i] : 0, kind = s.sm.kind(), rb = s.sm.rb(), ro = s.sm.ro();
  const xg = x0 + 3, xn = xg + L, rt = (sp.throat[d.throat] / 2) * k, re = R * 0.72, xe = xn + 16, xm = xg + L * 0.5;
  // the cradles on the rail, and the warning lamp
  for (const cx of [x0 + L * 0.28, x0 + L * 0.82]) { w.fillStyle(0x2f63b4, 1).fillRect(cx - 2.2, y + R + 2.4, 4.4, CELL.rail - (y + R + 2.4)); w.fillStyle(0x1d2026, 1).fillRect(cx - 4, y + R + 1.4, 8, 1.6); }
  if (s.fireT > -LEAD && Math.sin(t * 9) > 0) { w.fillStyle(0xff4a34, 1).fillCircle(CELL.lamp[0], CELL.lamp[1], 2.6); if (gl) soft(s, CELL.lamp[0], CELL.lamp[1], 10, 10, 0xff3020, 0.5); }
  if (burst) return drawBurst(s, w, gl, { xg, xn, xm, L, R, xe, re, rt });
  // the case, the liner, the propellant
  w.fillStyle(0x8f98a4, 1).fillRect(x0, y - R - 1.8, L + 7, 2 * R + 3.6); w.fillStyle(0xd4dae2, 1).fillRect(x0, y - R - 1.8, L + 7, 0.7); w.fillStyle(0x596069, 1).fillRect(x0, y + R + 1.1, L + 7, 0.7);
  w.fillStyle(0x596069, 1).fillRect(x0, y - R - 1.8, 3, 2 * R + 3.6);
  w.fillStyle(0xc4aa78, 1).fillRect(xg, y - R, L, 2 * R); w.fillStyle(done ? 0x2a2624 : 0x8d8a90, 1).fillRect(xg, y - R + 0.6, L, 2 * R - 1.2);
  if (!done) for (let j = 0; j < 60; j++) { const hx = xg + ((j * 37.7) % L), hy = y - R + 1 + ((j * 13.3) % (2 * R - 2)); w.fillStyle(0xd0ccd2, 0.55).fillRect(hx, hy, 0.4, 0.4); }
  // the core: hollow where the mandrel was and where it has burnt; a star's or slots' points reach further, part hollow
  const hot = (a: number) => (lit ? [0xff9a30, 0xffd070, 0xfff2c0][a] : s.fireT >= 0 ? 0x2b2622 : 0x16181d);
  const band = (r0: number, r1: number, col: number, al: number) => { const a = Math.min(R - 0.6, Math.max(0, r0 * k)), b = Math.min(R - 0.6, Math.max(0, r1 * k)); if (b <= a) return; w.fillStyle(col, al).fillRect(xg, y - b, L, b - a).fillRect(xg, y + a, L, b - a); };
  if (!done) { if (kind === 'rod') { band(Math.max(0, ro - wb), rb + wb, hot(0), 1); if (lit) band(Math.max(0, ro - wb) + 0.002, rb + wb - 0.002, hot(1), 1); }
    else { if (kind !== 'tube') band(rb + wb, ro + wb, hot(0), 0.55); band(0, rb + wb, hot(0), 1); if (lit) { band(0, (rb + wb) * 0.7, hot(1), 1); band(0, (rb + wb) * 0.35, hot(2), 1); } } }
  else for (let j = 0; j < 14; j++) { const ex = xg + ((j * 29.3) % L), ey = y - R + 1.4 + ((j * 17.9) % (2 * R - 2.8)); w.fillStyle(0xff8a3c, 0.35 + 0.35 * Math.sin(t * 4 + j)).fillCircle(ex, ey, 0.5); }
  // the nozzle: a steel closure, a graphite throat, a cone
  w.fillStyle(0x596069, 1).fillRect(xn, y - R - 1.8, 4, 2 * R + 3.6); w.fillStyle(0x24262b, 1).fillRect(xn, y - R + 1.5, 6, 2 * R - 3);
  w.fillStyle(lit ? 0xffe0a0 : done ? 0x3a2418 : 0x0c0d10, 1).fillRect(xn, y - rt, 6, 2 * rt);
  w.fillStyle(0x34373e, 1).fillTriangle(xn + 6, y - rt, xe, y - re, xe, y - re - 1.5).fillTriangle(xn + 6, y - rt, xn + 6, y - rt - 2.6, xe, y - re - 1.5).fillTriangle(xn + 6, y + rt, xe, y + re, xe, y + re + 1.5).fillTriangle(xn + 6, y + rt, xn + 6, y + rt + 2.6, xe, y + re + 1.5);
  // the plume: a blinding white core in a short yellow sheath; and the white smoke of a metallised propellant, which rolls down the cell and hangs there after burnout
  const f = clamp(F / sp.band.hi, 0, 1.4), since = s.fireT - tr.tb, smoke = s.fireT < 0 ? 0 : !done ? clamp(s.fireT / 0.5, 0, 1) : clamp(1 - since / (AFTER_S + 0.3), 0, 1);
  if (lit) {
    const Lp = 78 * Math.sqrt(f), fl = 0.9 + 0.1 * Math.sin(t * 43) + 0.06 * Math.sin(t * 71), p = gl || w, al = gl ? 0.6 : 0.85;
    w.fillStyle(0xfff0c0, 0.95).fillTriangle(xn + 6, y - rt, xn + 6, y + rt, xe, y - re + 0.3).fillTriangle(xn + 6, y + rt, xe, y - re + 0.3, xe, y + re - 0.3);
    jet(p, xe, y, Lp * fl, re + 1.2, re + 7, 0xffd890, al * 0.5); jet(p, xe, y, Lp * 0.85 * fl, re + 0.2, re + 3.4, 0xfff0c8, al * 0.8);
    jet(w, xe, y, Lp * 0.62 * fl, re * 0.85, re * 0.6, 0xffffff, 0.95, 12);
    for (let j = 0; j < 16; j++) { const ph = (t * 2.6 + j / 16 + (j % 5) * 0.21) % 1, px = xe + 8 + ph * Lp * 1.25, py = y + Math.sin(j * 7.7) * (2 + 7 * ph); w.fillStyle(0xfff6d8, 0.9 * (1 - ph)).fillRect(px, py, 1.6 * (1 - ph) + 0.4, 0.5); }   // burning specks thrown down the plume
    if (gl) { soft(s, xe + 12, y, 60, 30, 0xfff0d0, 0.34 * f); soft(s, xe + 40, CELL.rail + 8, 80, 7, 0xffd9a0, 0.3 * f); soft(s, xm, y - R - 2, L * 0.7, 3, 0xffe0b0, 0.25 * f); soft(s, x0 - 16, y, 9, 20, 0xffd9a0, 0.18 * f); }
    s.hf?.heat(xe + 30, y - 4, 44, 0.9 * f);
  }
  if (smoke > 0) for (let j = 0; j < 64; j++) {
    const ph = (t * 0.33 + j / 64 + (j % 7) * 0.13) % 1, far = xe + 30 + ph * 190, up = ph * ph * (20 + (j % 5) * 9), px = far + Math.sin(j * 3.3) * 6, py = y - up + Math.sin(j * 5.1 + t * 0.6) * (4 + 10 * ph) + (j % 4) * 3;
    const a = (0.16 - 0.1 * ph) * smoke * (done ? 1 : Math.min(1, f * 1.6)); puff(s, px, py, 7 + ph * 17 + (j % 3) * 2, j % 4 ? 0xf2f1ee : 0xd9d7d2, a * 1.5);
    if (gl && lit && j % 8 === 0) soft(s, px, py, 14, 10, 0xffd9a8, 0.07 * (1 - ph) * f);
  }
}
/** Half of a split case, tumbling: a curved shell, seen now from its back (steel, a highlight along it, scorched) and now from its hollow side (its two cut edges, the liner inside them, char in the trough, still glowing in places). */
function shell(w: Gfx, cx: number, cy: number, ang: number, len: number, R: number, roll: number, t: number) {
  const th = R * (0.95 + 0.55 * Math.abs(Math.cos(roll))), hollow = Math.sin(roll) > 0, e = Math.min(2.6, th * 0.36), x0 = -len / 2, y0 = -th / 2;
  w.save(); w.translateCanvas(cx, cy); w.rotateCanvas(ang);
  w.fillStyle(0x0b0c0f, 1).fillRoundedRect(x0 - 0.5, y0 - 0.5, len + 1, th + 1, e + 0.4); w.fillStyle(0x77808b, 1).fillRoundedRect(x0, y0, len, th, e);
  if (hollow) {
    w.fillStyle(0xc4aa78, 1).fillRoundedRect(x0 + 0.8, y0 + 0.8, len - 1.6, th - 1.6, e * 0.8); w.fillStyle(0x1c1917, 1).fillRoundedRect(x0 + 1.5, y0 + 1.5, len - 3, th - 3, e * 0.6);
    w.fillStyle(0x3b312b, 1).fillRoundedRect(x0 + 2.4, -th * 0.1, len - 4.8, th * 0.28, 0.6);
    for (let j = 0; j < 7; j++) w.fillStyle(0xff8a3c, 0.45 + 0.4 * Math.sin(t * 5 + j * 1.7)).fillCircle(x0 + 3 + ((j * 17.3) % (len - 6)), ((j * 7.7) % Math.max(0.5, th - 3.6)) - (th - 3.6) / 2, 0.5);
  } else {
    w.fillStyle(0x4a5059, 1).fillRoundedRect(x0, th * 0.08, len, th * 0.42, e); w.fillStyle(0xaab2bc, 1).fillRect(x0 + e, -th * 0.3, len - 2 * e, Math.max(0.4, th * 0.07));
    w.fillStyle(0x121317, 0.7).fillEllipse(len * 0.08, 0, len * 0.46, th * 0.9); w.fillStyle(0x121317, 0.55).fillEllipse(-len * 0.3, th * 0.1, len * 0.24, th * 0.7);
  }
  // where it tore from its other half: a ragged edge, burnt
  for (let x = x0 + 2; x < -x0 - 3; x += 3.4) { const dp = 0.7 + ((x * 7.3) % 1.3 + 1.3) % 1.3; w.fillStyle(0x0b0c0f, 1).fillTriangle(x, y0 - 0.6, x + 2.6, y0 - 0.6, x + 1.1, y0 + dp); }
  w.restore();
}
/** A case splits along its length: the flash, the two halves (curved shells) and seven burning pieces thrown, smoke filling the cell, the wreck left on the stand. A failed bench test. The smoke, the flash and the pieces' glow are soft puffs from the scene's pool. */
function drawBurst(s: GrainScene, w: Gfx, gl: Gfx | undefined, m: { xg: number; xn: number; xm: number; L: number; R: number; xe: number; re: number; rt: number }) {
  const bt = s.boomT, y = CELL.y, x0 = CELL.x0, t = s.t, { xm, L, R, xn } = m, ground = CELL.floor + 5, hd = !!gl;
  // the scorch on the wall behind, what stays on the stand: the head closure on the load cell, a torn stub of case, the nozzle fallen on the plinth
  const sc = clamp(bt / 0.3, 0, 1); blob(s, xm, y - 5, 80, 50, 0x040405, 0.85 * sc, false, 8); blob(s, xm + 10, y - 9, 46, 30, 0x040405, 0.8 * sc, false, 8);
  w.fillStyle(0x596069, 1).fillRect(x0, y - R - 1.8, 3, 2 * R + 3.6); w.fillStyle(0x8f98a4, 1).fillTriangle(x0 + 3, y - R - 1.8, x0 + 13, y - R - 3.4, x0 + 3, y - R + 4).fillTriangle(x0 + 3, y + R + 1.8, x0 + 9, y + R + 2.6, x0 + 3, y + R - 5); w.fillStyle(0x2a2624, 1).fillRect(x0 + 3, y - R + 2, 2.4, 2 * R - 4);
  const nz = fly(xn + 4, y, 46, -18, bt, CELL.rail + 4.4); quad(w, 0x596069, 1, nz.x, nz.y, 0.5 + nz.u * 5, 2 * R + 3.6, 4); quad(w, 0x24262b, 1, nz.x + 3, nz.y - 1, 0.5 + nz.u * 5, 2 * R * 0.7, 9);
  // the two halves of the case, thrown and tumbling
  const up = fly(xm, y - R * 0.5, -34, -100, bt, ground), dn = fly(xm, y + R * 0.6, 26, -34, bt, CELL.rail + 5);
  shell(w, up.x, up.y, 0.1 - 5.2 * up.u, L + 4, R, 0.5 + 7 * up.u, t); shell(w, dn.x, dn.y, -0.06 + 3.4 * dn.u, L + 4, R, 2.3 + 5 * dn.u, t);
  // seven burning pieces of propellant, on arcs, with their trails; they burn on where they land
  const hotP: [number, number, number, number, number][] = [];
  for (let j = 0; j < 7; j++) {
    const a = 0.35 + j * 0.4, v = 84 + ((j * 37) % 5) * 13, gy = ground + ((j * 3) % 5) * 1.4 - 3;
    for (let q = 5; q >= 0; q--) { const p = fly(xm, y, Math.cos(a) * v, -Math.sin(a) * v * 0.95 - 18, Math.max(0, bt - q * 0.035), gy); if (p.on && q) continue;
      const glow = p.on ? clamp(1 - p.since / 1.8, 0, 1) : 1;
      if (q) puff(s, p.x, p.y, 0.9 + q * 0.45, 0x8f8a80, 0.3 * (1 - q / 6)); else hotP.push([p.x, p.y, glow, j, p.u]);   // a short grey trail while it flies
      if (glow <= 0) continue;
      if (!q && p.on) for (let z = 0; z < 3; z++) { const ph = (t * 0.7 + z / 3) % 1; puff(s, p.x + Math.sin(z * 2 + t) * 2 * ph, p.y - 2 - ph * 16, 2 + ph * 4, 0xd8d4cc, 0.16 * (1 - ph) * glow); }
    }
  }
  // the smoke: out from the motor, filling the cell in a second and a half, then lifting and thinning
  const grow = clamp(bt / 1.5, 0, 1), thin = 1 - 0.4 * clamp((bt - 1.6) / 1.6, 0, 1);
  for (let j = 0; j < 46; j++) { const a = j * 2.4, q = (0.2 + ((j * 0.37) % 0.8)) * grow, px = xm + 40 * grow + Math.cos(a) * q * 190, py = y - 8 - grow * 16 + Math.sin(a) * q * 56 + Math.sin(t * 0.5 + j) * 2;
    blob(s, px, py, 22 + grow * 32 + (j % 4) * 5, 17 + grow * 24 + (j % 3) * 4, j % 3 ? 0x6f6a63 : 0x9c968b, (0.14 + 0.26 * grow) * thin); }
  // the pieces, over the smoke: small dark chunks, tumbling, each with one burning edge and a small glow; dark once they have burnt out where they lie
  const tp = s.top, SH = [[-1, -0.55], [0.25, -0.8], [1, -0.15], [0.7, 0.65], [-0.45, 0.75]];
  for (const [px, py, glow, j, u] of hotP) {
    const an = j * 1.7 + u * (8 + j * 2.1), c = Math.cos(an), n = Math.sin(an), sz = 1.25 + (j % 3) * 0.3, P = SH.map(([a, b]) => [px + (a * c - b * n) * sz, py + (a * n + b * c) * sz]);
    if (glow > 0) { blob(s, px, py, 2.4, 2.1, 0xff8a2a, 0.75 * glow, true); if (hd) soft(s, px, py, 4, 3, 0xffb060, 0.3 * glow); }
    tp.fillStyle(0x15120f, 1).beginPath().moveTo(P[0][0], P[0][1]); for (let k = 1; k < 5; k++) tp.lineTo(P[k][0], P[k][1]); tp.closePath().fillPath();
    if (glow > 0) { tp.lineStyle(0.55, 0xff8424, glow).beginPath().moveTo(P[1][0], P[1][1]).lineTo(P[2][0], P[2][1]).lineTo(P[3][0], P[3][1]).strokePath();
      tp.lineStyle(0.25, 0xffe7b0, glow * (0.7 + 0.3 * Math.sin(t * 40 + px))).beginPath().moveTo((P[1][0] + P[2][0]) / 2, (P[1][1] + P[2][1]) / 2).lineTo(P[2][0], P[2][1]).lineTo((P[2][0] + P[3][0]) / 2, (P[2][1] + P[3][1]) / 2).strokePath(); }
  }
  // the flash: a white ball that swells and is gone in a third of a second; the screen itself is only tinted
  if (bt < 0.35) { const q = 1 - bt / 0.35; blob(s, xm, y, 60 + bt * 520, 46 + bt * 400, 0xfff0cc, 0.85 * q, true); blob(s, xm, y, 22 + bt * 170, 18 + bt * 130, 0xffffff, q, true); w.fillStyle(0xfff4d8, 0.22 * q).fillRect(0, 0, W, H); }
  if (hd && bt < 0.9) soft(s, xm, y, 150, 90, 0xffd9a8, 0.4 * (1 - bt / 0.9), 8);
}

// ------------------------------------------------------------------ act two's picture
/** The booster's parts along the screen: tank, injector, grain, nozzle. The tank is drawn at two fifths of its length, so the grain keeps its share of the picture. */
function boosterAt(s: GrainScene, pan: number) {
  const sp = s.p.hybrid, d = s.hm.d, R = sp.rg * STAND.kr, Lg = sp.length[d.length] * STAND.k, Lt = (sp.ox[d.ox] / (sp.rhoOx * Math.PI * sp.rg * sp.rg)) * STAND.kt, nz = 14, inj = 3;
  const x1 = STAND.x1 + pan, xg1 = x1 - nz, xg0 = xg1 - Lg, xt1 = xg0 - inj, xt0 = xt1 - Lt;
  return { R, Ro: R + 1.3, Lg, Lt, nz, inj, x1, xg1, xg0, xt1, xt0 };
}
/** Act two's booster on its stand in the quarry, cut along its length: the carbon tank and its oxidiser, the injector, the grain and its ports, the nozzle; its plume, orange and clear with shock diamonds in it, and little smoke; the standing water downrange mirrors the plume. With `s.demo` (the turn's last picture) it burns for show: lit, the tank's level falling, the ports opening. */
function drawBooster(s: GrainScene, w: Gfx, gl: Gfx | undefined, pan: number) {
  const sp = s.p.hybrid, d = s.hm.d, tr = s.hfired, kr = STAND.kr, y = STAND.y, t = s.t, hd = !!gl, { R, Ro, Lg, Lt, inj, x1, xg1, xg0, xt1, xt0 } = boosterAt(s, pan);
  const firing = s.phase === 'fire', i = s.fireIdx(), dm = s.demo, r0 = sp.port[d.port] / 2;
  let lit: boolean, shown: boolean, frac: number, rNow: number, sFl: number;
  if (dm >= 0) { const u = clamp((dm - 0.14) / 0.86, 0, 1); lit = dm > 0.14; shown = lit; frac = 1 - 0.9 * u; rNow = r0 + Math.max(0, s.hm.web() - sp.wMin) * 0.8 * u; sFl = lit ? (0.82 - 0.2 * u) * clamp((dm - 0.14) / 0.04, 0, 1) : 0; }   // the turn's last picture: it burns for as long as the caption is up
  else { const lead = firing && s.fireT < 0; lit = firing && s.fireT >= 0 && s.fireT < tr!.tb; shown = !lead && (firing || s.showFired) && !!tr; frac = !shown ? 1 : firing ? 1 - (1 - tr!.oxLeft) * clamp(s.fireT / tr!.tb, 0, 1) : tr!.oxLeft; rNow = !shown ? r0 : tr!.R[firing ? i : tr!.R.length - 1]; sFl = lit ? clamp(tr!.F[i] / (sp.cf * sp.pLimit * Math.PI * sp.throat * sp.throat / 4), 0, 1.3) : 0; }
  const through = dm < 0 && shown && tr!.end === 'through' && (!firing || s.fireT >= tr!.tb);
  // saddles on the rail, the thrust post and its load cell at the head
  for (const cx of [xt0 + Lt * 0.3, xg0 + Lg * 0.5]) { w.fillStyle(0x1d2026, 1).fillRect(cx - 3.4, y + Ro - 0.6, 6.8, STAND.rail - (y + Ro) + 0.6); w.fillStyle(0x3a3f4a, 1).fillRect(cx - 4.6, y + Ro - 0.6, 9.2, 1.2); }
  w.fillStyle(0x234f92, 1).fillRect(xt0 - Ro - 7.4, y - Ro - 2, 4.2, STAND.rail - (y - Ro - 2)); w.fillStyle(0x3f7fd0, 1).fillRect(xt0 - Ro - 7.4, y - Ro - 2, 1.2, STAND.rail - (y - Ro - 2)); w.fillStyle(0xc9ced4, 1).fillRect(xt0 - Ro - 3.2, y - 2.4, 3.2, 4.8);
  // the carbon case: black, wound; a domed head; the grey sky along its top, so it stands off the rock behind
  w.fillStyle(0x15171b, 1).fillRoundedRect(xt0 - Ro, y - Ro, xg1 - (xt0 - Ro) + 2, 2 * Ro, { tl: Ro, bl: Ro, tr: 0.5, br: 0.5 });
  w.lineStyle(0.3, 0x4e5562, 0.7); for (let x = xt0 - Ro + 5; x < xg1; x += 3.2) w.lineBetween(x, y - Ro + 0.3, x + 1.6, y - R - 0.1);
  w.fillStyle(0x9aa4b4, 0.95).fillRect(xt0 - Ro + 4, y - Ro + 0.3, xg1 - xt0 + Ro - 5, 0.5); w.lineStyle(0.3, 0x9aa4b4, 0.7).beginPath().arc(xt0, y, Ro - 0.3, Math.PI, Math.PI * 1.5).strokePath();
  // the tank, cut open: gas above, the liquid lying along the bottom and falling as it is used
  w.fillStyle(0x222a34, 1).fillRoundedRect(xt0 - R * 0.75, y - R, Lt + R * 0.75, 2 * R, { tl: R * 0.9, bl: R * 0.9, tr: 0, br: 0 });
  if (frac > 0.005) { const hL = 2 * R * frac, q = Math.min(1, frac * 1.6); w.fillStyle(0x86bfe6, 0.95).fillRoundedRect(xt0 - R * 0.75 * q, y + R - hL, Lt + R * 0.75 * q, hL, { tl: frac > 0.6 ? R * 0.9 : 0, bl: R * 0.9 * q, tr: 0, br: 0 }); w.fillStyle(0xd4ecfa, 0.9).fillRect(xt0, y + R - hL, Lt, 0.6 + (lit ? 0.3 * Math.sin(t * 17) : 0)); }
  // the injector: a metal plate with its holes
  w.fillStyle(0xaab2bc, 1).fillRect(xt1, y - R, inj, 2 * R); for (const dy of [-R * 0.5, 0, R * 0.5]) w.fillStyle(0x1a1c20, 1).fillRect(xt1, y + dy - 0.4, inj, 0.8);
  // the grain: pale fuel in its liner, and the ports the cut passes through (one down the middle; of three or four, one nearer the top and one nearer the bottom)
  w.fillStyle(0x963c2e, 1).fillRect(xg0, y - R, Lg, 2 * R); w.fillStyle(shown && !lit ? 0xcdbf9c : 0xe6d8b4, 1).fillRect(xg0, y - R + 0.6, Lg, 2 * R - 1.2);
  const n = sp.ports[d.ports], rho = sp.ring[d.ports] * sp.rg, cs = n === 1 ? [0] : n === 3 ? [-rho * 0.5, rho] : [-rho, rho];
  for (const c of cs) { const cy = y + c * kr, pr = Math.max(0.6, rNow * kr), top = Math.max(y - R + 0.6, cy - pr), bot = Math.min(y + R - 0.6, cy + pr);
    w.fillStyle(lit ? 0xff9a30 : shown ? 0x2e2520 : 0x16181d, 1).fillRect(xg0, top, Lg, bot - top); if (lit) { w.fillStyle(0xffd070, 1).fillRect(xg0, cy - pr * 0.6, Lg, pr * 1.2); w.fillStyle(0xfff2c0, 1).fillRect(xg0, cy - pr * 0.25, Lg, pr * 0.5); } }
  // the nozzle: an ablative block, a throat, a bell
  const rt = Math.max(1.3, (sp.throat / 2) * kr * 0.6), re = R * 0.95;
  w.fillStyle(0x8e3a2c, 1).fillRect(xg1, y - R, 5, 2 * R); w.fillStyle(lit ? 0xffe0a0 : 0x0c0d10, 1).fillRect(xg1, y - rt, 5, 2 * rt);
  w.fillStyle(0x2a2c31, 1).fillTriangle(xg1 + 5, y - rt, x1, y - re, x1, y - re - 1.5).fillTriangle(xg1 + 5, y - rt, xg1 + 5, y - rt - 2.8, x1, y - re - 1.5).fillTriangle(xg1 + 5, y + rt, x1, y + re, x1, y + re + 1.5).fillTriangle(xg1 + 5, y + rt, xg1 + 5, y + rt + 2.8, x1, y + re + 1.5);
  if (lit) {   // a clear orange plume, long and narrow, its shock diamonds bright and the gas between them darker; hardly any smoke
    const Lp = 104 * Math.sqrt(sFl), fl = 0.94 + 0.06 * Math.sin(t * 37) + 0.04 * Math.sin(t * 61), p = gl || w, al = gl ? 0.5 : 0.62;
    w.fillStyle(0xffb050, 0.9).fillTriangle(xg1 + 5, y - rt, xg1 + 5, y + rt, x1, y - re + 0.3).fillTriangle(xg1 + 5, y + rt, x1, y - re + 0.3, x1, y + re - 0.3);
    jet(p, x1, y, Lp * fl, re * 1.08, re * 1.3, 0xe2501a, al * 0.75, 18); jet(p, x1, y, Lp * 0.86 * fl, re * 0.84, re * 0.8, 0xff8f2a, al, 18);
    const pitch = 9 + 5 * sFl; for (let j = 0; j < 8; j++) { const dx = 6 + j * pitch, q = 1 - dx / (Lp * 0.84); if (q <= 0.08) break; w.fillStyle(0x6a2008, 0.5 * q).fillEllipse(x1 + dx - pitch * 0.5, y, pitch * 0.55, re * 1.5 * (0.6 + 0.4 * q)); w.fillStyle(0xffe8a8, 0.9 * q).fillEllipse(x1 + dx, y, (3.4 + 0.5 * Math.sin(t * 50 + j)) * (0.6 + 0.4 * q), re * 1.2 * (0.5 + 0.5 * q)); }
    // the standing water downrange mirrors it; in HD the wet ground, the rail and the rock behind take its light too
    const [px, py, prx, pry] = STAND.puddle, k2 = Math.min(1, sFl) * fl;
    blob(s, px + pan - 6, py, prx * 0.95, pry * 1.15, 0xd8480c, 0.9 * k2, true, 8); blob(s, px + pan - 12, py - 0.2, prx * 0.6, pry * 0.5, 0xff7a20, 0.6 * k2, true, 8); for (let j = 0; j < 4; j++) blob(s, px + pan - 26 + j * 11 + Math.sin(t * 9 + j) * 0.8, py - 0.2, 2.6, pry * 0.42, 0xffd9a0, 0.5 * k2 * (1 - j * 0.18), true, 8);
    if (hd) { soft(s, x1 + 50, y - 4, 96, 40, 0xff8a3a, 0.2 * sFl, 8); soft(s, x1 + 44, STAND.floor + 8, 100, 9, 0xff9a50, 0.3 * sFl, 8); soft(s, x1 + 20, y, 54, 22, 0xff9a4a, 0.22 * sFl); soft(s, x1 - 30, y + Ro + 2, 40, 4, 0xffa860, 0.2 * sFl); for (const [qx, qy, qr] of [[214, STAND.horizon + 40, 30], [150, STAND.horizon + 9, 12]] as const) blob(s, qx + pan, qy, qr * 0.8, 2.2, 0xff8a30, 0.3 * k2, true, 8); }
    s.hf?.heat(x1 + 34, y - 3, 40, 0.8 * sFl);
    for (let j = 0; j < 10; j++) { const ph = (t * 0.5 + j / 10 + (j % 5) * 0.11) % 1; puff(s, x1 + Lp * 0.8 + ph * 40 + Math.sin(j * 3.3) * 3, y - ph * 12 + Math.sin(j * 5.1) * 3, 4 + ph * 8, 0xd8d4cc, 0.05 * (1 - ph)); }
  }
  if (through) {   // the web gone: a jet of flame out through the case's side, up and downstream, sparks thrown from it, a column of smoke; then a hole that glows and goes dark
    const xm = xg0 + Lg * 0.55, yt = y - Ro, bt = s.boomT < 0 ? 9 : s.boomT, live = clamp(1 - bt / 1.9, 0, 1), an = -0.61, dx = Math.cos(an), dy = Math.sin(an);
    if (bt < 7) for (let j = 0; j < 16; j++) { const ph = (t * 0.45 + j / 16) % 1; puff(s, xm + 6 + ph * 50 + Math.sin(j * 3 + t) * 3, yt - 6 - ph * 40, 5 + ph * 13, 0x3a3734, 0.4 * (1 - ph) * clamp(bt / 0.3, 0, 1) * clamp(1.5 - bt / 3.2, 0, 1)); }
    w.fillStyle(0x0c0d10, 1).fillTriangle(xm - 4.6, yt, xm + 4.6, yt, xm, y - R * 0.3); w.fillStyle(0x2a2622, 0.8).fillEllipse(xm + 1, yt + 0.4, 13, 3);
    if (live > 0) {
      const fl = 0.86 + 0.14 * Math.sin(t * 41), Lj = 60 * fl * (0.4 + 0.6 * live), p = gl || w;
      const tri = (q: Gfx, col: number, a: number, hw: number, len: number) => q.fillStyle(col, a).fillTriangle(xm + dy * hw, yt - dx * hw, xm - dy * hw, yt + dx * hw, xm + dx * len, yt + dy * len);
      tri(p, 0xff5a14, gl ? 0.7 : 0.8, 5.4, Lj); tri(w, 0xffa63a, 0.9, 3.5, Lj * 0.8); tri(w, 0xffffff, 0.96, 1.9, Lj * 0.55);
      for (let j = 0; j < 5; j++) { const u = j / 5; blob(s, xm + dx * Lj * (0.1 + 0.8 * u), yt + dy * Lj * (0.1 + 0.8 * u), 9 - 3 * u, 7 - 2 * u, j ? 0xff8a30 : 0xfff0c8, (0.6 - 0.35 * u) * live, true); }
      for (let j = 0; j < 14; j++) { const age = (bt * 1.3 + j * 0.173) % 1, sp2 = 80 + (j % 5) * 22, a2 = an + ((j * 0.37) % 0.9) - 0.45, f = fly(xm, yt, Math.cos(a2) * sp2, Math.sin(a2) * sp2, age * 0.9, STAND.floor + 4);
        w.fillStyle(j % 3 ? 0xffd27a : 0xffffff, (1 - age) * live).fillRect(f.x, f.y, 1.1, 1.1); w.fillStyle(0xff8a30, 0.5 * (1 - age) * live).fillRect(f.x - Math.cos(a2) * 1.6, f.y - Math.sin(a2) * 1.6 - 0.4, 1, 1); }
      if (hd) { soft(s, xm + dx * 20, yt + dy * 20, 44, 32, 0xffa050, 0.4 * live); soft(s, xm + 10, y + Ro, 40, 5, 0xffa050, 0.3 * live); }
    }
    const glow = clamp(1 - (bt - 1.4) / 3, 0, 1);
    if (glow > 0) { w.fillStyle(0xff7a2a, 0.9 * glow).fillEllipse(xm, yt + 0.5, 8, 2.2); w.fillStyle(0xffe0a0, 0.9 * glow).fillEllipse(xm, yt + 0.6, 4, 1.1); blob(s, xm, yt, 10, 7, 0xff8a30, 0.55 * glow, true); }
  }
}
/** The last picture's moving parts, behind the window: the booster held on its frame (whole, not cut away), a puff of grey smoke, then its plume into the exhaust duct and its light on the cell; and over the glass the plume's reflections in the panes, one behind another. */
function drawFinal(s: GrainScene, w: Gfx, gl: Gfx | undefined) {
  const sp = s.p.hybrid, d = s.hm.d, F = FINAL, kf = F.k, y = F.y, x1 = F.x1, t = s.t, T = s.signT, hd = !!gl;
  const R = sp.rg * STAND.kr * kf, Ro = R + 0.8, Lg = sp.length[d.length] * STAND.k * kf, Lt = (sp.ox[d.ox] / (sp.rhoOx * Math.PI * sp.rg * sp.rg)) * STAND.kt * kf, xg1 = x1 - 14 * kf, xt0 = xg1 - Lg - 3 * kf - Lt, re = R * 0.95;
  const on = clamp((T - SIGN.lit) / 0.35, 0, 1) * clamp((SIGN.out - T) / 0.25, 0, 1), lit = on > 0, fl = 0.93 + 0.07 * Math.sin(t * 37) + 0.04 * Math.sin(t * 61);
  // its light on the cell: the wall behind, the floor, the duct's mouth
  if (lit) { blob(s, x1 + 26, y, 74, 46, 0xff9a4a, (hd ? 0.55 : 0.32) * on * fl, true, 8); blob(s, x1 + 10, F.floor + 5, 84, 9, 0xffa050, (hd ? 0.55 : 0.3) * on * fl, true, 8); if (hd) { blob(s, x1 - 44, y - 24, 110, 30, 0xff8a40, 0.22 * on, true, 8); blob(s, F.duct, y, 24, 36, 0xffb060, 0.5 * on * fl, true, 8); } }
  // the saddles, the booster, the straps that hold it down
  const sad = [xt0 + Lt * 0.3, xg1 - Lg * 0.5];
  for (const cx of sad) w.fillStyle(0x1d2026, 1).fillRect(cx - 2.6, y + Ro - 0.4, 5.2, F.rail - (y + Ro) + 0.5);
  w.fillStyle(0x15171b, 1).fillRoundedRect(xt0 - Ro, y - Ro, xg1 - (xt0 - Ro) + 1, 2 * Ro, { tl: Ro, bl: Ro, tr: 0.4, br: 0.4 });
  w.lineStyle(0.25, 0x4e5562, 0.55); for (let x = xt0 - Ro + 4; x < xg1 - 1; x += 2.4) w.lineBetween(x, y - Ro + 0.4, x + 1.3, y + Ro - 0.4);
  w.fillStyle(0x8a94a4, 0.9).fillRect(xt0 - Ro + 3, y - Ro + 0.9, xg1 - xt0 + Ro - 4, 0.5); if (lit) w.fillStyle(0xffa860, 0.55 * on).fillRect(xt0 - Ro + 3, y + Ro - 1.3, xg1 - xt0 + Ro - 4, 0.5);
  for (const cx of sad) { w.fillStyle(0x3f7fd0, 1).fillRect(cx - 1.5, y - Ro - 0.5, 3, 2 * Ro + 1); w.fillStyle(0x234f92, 1).fillRect(cx + 0.5, y - Ro - 0.5, 1, 2 * Ro + 1); }
  w.fillStyle(0x8e3a2c, 1).fillRect(xg1, y - R, 2.4, 2 * R); w.fillStyle(0x2a2c31, 1).beginPath().moveTo(xg1 + 2.4, y - 3).lineTo(x1, y - re - 0.9).lineTo(x1, y + re + 0.9).lineTo(xg1 + 2.4, y + 3).closePath().fillPath();
  // a puff of grey smoke as it is lit; it rolls toward the duct and thins
  const t0 = SIGN.lit - 0.7, sm = clamp((T - t0) / 0.4, 0, 1) * clamp(1 - (T - SIGN.lit - 0.6) / 1.8, 0, 1);
  if (sm > 0) { const u = clamp((T - t0) / 2.6, 0, 1); for (let j = 0; j < 12; j++) { const a = j * 1.9; puff(s, x1 + 3 + u * (10 + j * 3.6) + Math.cos(a) * 3, y + Math.sin(a) * (2 + u * 9) - u * j * 0.6, 3 + u * (7 + (j % 4) * 2), j % 3 ? 0x8f8f8c : 0x6e6e6c, 0.55 * sm); } }
  // the plume, into the duct
  if (lit) {
    const Lp = (F.duct - x1 - 2) * (0.8 + 0.2 * on), p = gl || w, al = gl ? 0.55 : 0.66;
    w.fillStyle(0xffd080, 0.9 * on).fillEllipse(x1 - 0.4, y, 1.8, 2 * re);
    jet(p, x1, y, Lp * fl, re * 1.1, re * 1.5, 0xe2501a, al * 0.75 * on, 14); jet(p, x1, y, Lp * 0.9 * fl, re * 0.84, re * 0.8, 0xff8f2a, al * on, 14);
    const pitch = 6.6; for (let j = 0; j < 6; j++) { const dx = 3.6 + j * pitch, q = 1 - dx / (Lp * 0.95); if (q <= 0.08) break; w.fillStyle(0x6a2008, 0.45 * q * on).fillEllipse(x1 + dx - pitch * 0.5, y, pitch * 0.55, re * 1.5 * (0.6 + 0.4 * q)); w.fillStyle(0xffe8a8, 0.9 * q * on).fillEllipse(x1 + dx, y, (2.3 + 0.4 * Math.sin(t * 50 + j)) * (0.6 + 0.4 * q), re * 1.2 * (0.5 + 0.5 * q)); }
    blob(s, x1 + Lp * 0.42, y, Lp * 0.7, re * 3.2, 0xff9a40, 0.5 * on * fl, true);
  }
  // what hangs in the cell afterwards
  const hz = clamp((T - SIGN.lit) / 2, 0, 1); if (hz > 0) for (let j = 0; j < 8; j++) { const ph = (t * 0.1 + j / 8) % 1; puff(s, x1 - 70 + ph * 140 + Math.sin(j * 4.1) * 10, y - 16 - (j % 3) * 5 + Math.sin(t * 0.4 + j) * 2, 15 + (j % 3) * 6, lit ? 0x9a8674 : 0x7b7a78, (hd ? 0.13 : 0.09) * hz * Math.sin(ph * Math.PI)); }
  // over the window: the plume in the glass, once for each pane, each fainter and a little further off; in HD its light along the reveal too
  if (lit) { const n = hd ? 5 : 2; for (let k = 1; k <= n; k++) blob(s, x1 + 22 + k * 5, y + k * 3.4, 24 - k * 2, 4.6 - k * 0.5, 0xffb070, ((hd ? 0.17 : 0.09) * on * fl) / Math.sqrt(k), true, 10.95);
    if (hd) { const [ox0, , ox1, oy1] = F.outer, [, iy0] = F.inner; blob(s, (ox0 + ox1) / 2 + 34, oy1 - 5, 90, 5, 0xffa050, 0.26 * on * fl, true, 10.95); blob(s, ox1 - 9, y, 7, 46, 0xffa050, 0.2 * on * fl, true, 10.95); blob(s, x1 + 20, iy0 - 6, 70, 4, 0xffa050, 0.12 * on * fl, true, 10.95); } }
}

// ------------------------------------------------------------------ the traces and the read-outs
/** Act one's trace: thrust against time with the box to stay in, the top never to go over and the time to be out by, each named in words; the model's prediction dashed (and, once it fits while the burn rate is a guess, the fastest and slowest it could be, faint); the stand's trace solid; where the line misses, an arrow to the box with the checklist's word. Under it the chamber's pressure with the case's limit. */
function traceS(s: GrainScene, g: Gfx, box: Box) {
  const sp = s.p.solid, m = s.sm, b = sp.band, [bx, by, bw] = box, x0 = bx + 13, x1 = bx + bw - 3, yT = by + 8, yB = by + 38, pT = by + 43, pB = by + 57, tr = s.showFired ? s.fired : undefined, md = s.pred[s.pred.length > 1 ? 1 : 0], P = s.pen;
  let top = b.hi * 1.25, tEnd = b.end + 0.6; for (const q of tr ? [...s.pred, tr] : s.pred) { if (q.tb + 0.3 > tEnd) tEnd = q.tb + 0.3; for (const f of q.F) if (f > top) top = f; }
  const tMax = clamp(Math.ceil(tEnd), 4, 8);
  const fMax = top * 1.08, pMax = sp.pBurst * 1.06;
  const X = (t: number) => x0 + ((x1 - x0) * Math.min(t, tMax)) / tMax, Y = (f: number) => yB - (yB - yT) * clamp(f / fMax, 0, 1), YP = (p: number) => pB - (pB - pT) * clamp(p / pMax, 0, 1);
  const xa = X(b.t0), xb = X(b.t1), xe = X(b.end);
  panel(g, box); g.fillStyle(0x10151d, 1).fillRect(x0, yT, x1 - x0, yB - yT).fillRect(x0, pT, x1 - x0, pB - pT);
  g.fillStyle(0x3fae5a, 0.3).fillRect(xa, Y(b.hi), xb - xa, Y(b.lo) - Y(b.hi)); g.lineStyle(0.35, 0x7fe08a, 0.9).strokeRect(xa, Y(b.hi), xb - xa, Y(b.lo) - Y(b.hi));
  dashH(g, x0, x1, Y(b.hi), 0xff7a5c); g.fillStyle(0xff7a5c, 0.22).fillRect(xe, yT, x1 - xe, yB - yT); g.lineStyle(0.35, 0xff7a5c, 0.8).lineBetween(xe, yT, xe, yB); dashH(g, x0, x1, YP(sp.pLimit), 0xff7a5c);
  for (let q = 0; q <= tMax; q++) { g.lineStyle(0.3, 0x5a6a80, 0.8).lineBetween(X(q), pB, X(q), pB + 1.2); if (q < tMax) s.lab(X(q), pB + 1.4, '' + q, DIM, 0.5, 0); else s.lab(x1 + 2.5, pB + 1.4, q + ' s', DIM, 1, 0); }
  // while it burns, the title's right says how it is going; otherwise what the lines are
  const live = !!tr && s.phase === 'fire', i = s.fireIdx();
  let st: [string, string] = [tr ? (!live && onIt(tr, md, top) ? LINES_ON : LINES) : 'dashed: what this design will do', tr ? WHITE : AMBER];
  if (live && s.fireT >= 0) { const t = s.fireT, f = tr!.F[i];
    st = s.boomT >= 0 ? ['THE CASE SPLIT', RED] : t > tr!.tb ? (s.firedV!.ok ? ['IT FITS', GREEN] : ['IT MISSED', RED]) : t < b.t0 ? ['LIT', AMBER] : f > b.hi ? ['OVER THE BOX', RED] : t <= b.t1 ? (f < b.lo ? ['UNDER THE BOX', RED] : ['IN THE BOX', GREEN]) : t >= b.end ? ['STILL BURNING: TOO LATE', RED] : ['PAST THE BOX: BURNING OUT', AMBER]; }
  s.lab(bx + 2.5, by + 1.6, 'THRUST, N'); s.lab(x1, by + 1.6, st[0], st[1], 1, 0);
  s.lab(x0 - 1, Y(b.hi), '' + b.hi, DIM, 1, 0.5); s.lab(x0 - 1, Y(b.lo), '' + b.lo, DIM, 1, 0.5);
  s.lab((xa + xb) / 2, (Y(b.hi) + Y(b.lo)) / 2, xb - xa > 34 ? 'MUST STAY IN HERE' : 'STAY IN HERE', '#d2f7d8', 0.5, 0.5);
  s.lab(xe + 1.5, yT + 0.4, 'TOO LATE', RED); if (x1 - xe > 22) s.lab(xe + 1.5, yT + 3.7, `out by ${+b.end} s`, '#c8705c');
  s.lab(x0 - 1, (pT + pB) / 2, 'MPa', DIM, 1, 0.5); s.lab(x1 - 1, YP(sp.pLimit) - 0.4, `LIMIT ${(sp.pLimit / 1e6).toFixed(0)}`, RED, 1, 1);
  const step = 4;
  s.pred.forEach((q, j) => { const mid = s.pred.length === 1 || j === 1; if (!mid && (tr || !s.predV!.ok)) return;   // the faint lines wait until the dashed one fits
    g.lineStyle(mid ? 0.5 : 0.3, 0xffcf6b, mid ? 0.95 : 0.5);
    const n = Math.min(Math.ceil(q.F.length / step), Math.floor(tMax / (step * q.dt)) + 1);
    curve(g, n, (k) => [X(k * step * q.dt), Y(q.F[Math.min(q.F.length - 1, k * step)])], mid ? 3 : 0); curve(g, n, (k) => [X(k * step * q.dt), YP(q.P[Math.min(q.P.length - 1, k * step)])], mid ? 3 : 0);
    if (mid && q.burst >= 0 && !tr) { const bx0 = Math.max(X(q.burst), x0 + 2); g.lineStyle(0.6, 0xff7a5c, 1).lineBetween(bx0, yT + 1, bx0, yB).lineBetween(bx0, pT, bx0, pB); cross(g, bx0, YP(sp.pBurst) + 1, 1.8, 0xff7a5c); tag(P, bx0 + 3, (yT + yB) / 2 + 4, 'THE CASE WOULD SPLIT HERE', RED, 0, 0.5); s.lab(bx0 + 3, YP(sp.pBurst) + 1, `${(q.peak / 1e6).toFixed(1)} MPa`, RED, 0, 0.5); } });
  // the faint lines, named where they come down: what the push would be if the guessed burn rate is off
  if (!tr && s.pred.length === 3 && s.predV!.ok) { const yl = yB - 2.4, xf = X(s.pred[2].tb), xs = X(s.pred[0].tb); tag(P, xf - 3.5, yl, 'if the fuel burns faster', FAINT, 1, 0.5); if (xs + 12 < x1) tag(P, xs + 1.5, yl, 'slower', FAINT, 0, 0.5); else if (xs - xf > 14) tag(P, xs - 3.5, yl - 4.4, 'slower', FAINT, 1, 0.5); }
  if (tr) { const upto = s.phase === 'fire' ? (s.fireT < 0 ? 0 : Math.min(tr.F.length, s.fireIdx() + 1 + (s.fireT > tr.tb ? 2 : 0))) : tr.F.length, n = Math.min(Math.ceil(upto / 2), Math.floor(tMax / (2 * tr.dt)) + 1), at = (k: number) => Math.min(tr.F.length - 1, k * 2);
    g.lineStyle(0.7, 0xffffff, 1); curve(g, n, (k) => [X(at(k) * tr.dt), Y(tr.F[at(k)])]); g.lineStyle(0.6, 0xffffff, 1); curve(g, n, (k) => [X(at(k) * tr.dt), YP(tr.P[at(k)])]);
    if (tr.burst >= 0 && upto >= tr.F.length - 1) { cross(g, X(tr.burst), YP(tr.peak) + 1.6, 1.8, 0xff7a5c); s.lab(X(tr.burst) + 3, YP(tr.peak) + 1.6, 'THE CASE SPLIT', RED, 0, 0.5); } }
  // the miss, drawn: an arrow from the line to the box, with the checklist's word; with no miss over the top to name, the top is named
  const q = tr ? (live ? undefined : tr) : md, v = tr ? s.firedV! : s.predV!;
  if (!q || v.hiOk || v.burst) s.lab((xa + xb) / 2, Y(b.hi) - 0.5, 'TOO STRONG', '#c8705c', 0.5, 1);
  if (q && !v.ok && !v.burst) {
    const cs = solidChecks(m, q, v), wd = (k: string) => cs.find((c) => c.key === k)!.word.toUpperCase(), RC = 0xff7a5c, short = v.endOk && q.tb < b.t1; let pm = pushMiss(m, q, v);
    // a burn that ends early: the push after it is the burn's fault (TOO SHORT, below), so the push is looked at only while it burns; if it is under the box there too, both are named, the push's word to the left of where it is lowest
    if (pm && pm.up && short) { let tm = -1, fm = b.lo; for (let t = b.t0; t <= q.tb - 0.15; t += 0.05) { const f = q.F[Math.min(q.F.length - 1, Math.round(t / q.dt))]; if (f < fm - 1) { fm = f; tm = t; } } pm = tm < 0 ? undefined : { t: tm, f: fm, up: true }; }
    if (pm) { const px = clamp(X(pm.t), x0 + 2, x1 - 2), ya = Y(pm.f), yb = pm.up ? Y(b.lo) : Y(b.hi), wide = 3 + wd('push').length * 1.9, right = short ? px - wide < x0 : px + wide < (pm.up ? x1 : xe);
      if (Math.abs(ya - yb) > 3.2) arrow(g, px, ya + (pm.up ? -1 : 1), px, yb + (pm.up ? 0.5 : -0.5), RC);
      tag(P, px + (right ? 2.6 : -2.6), pm.up ? Math.max((ya + yb) / 2, yb + 2.6) : Math.min((ya + yb) / 2, yb - 2.6), wd('push'), RED, right ? 0 : 1, 0.5); }
    if (!v.endOk) { const xt = Math.min(X(q.tb), x1 - 1), ym = yB - 3.2; if (xt - xe > 4) arrow(g, xt, ym, xe + 0.6, ym, RC); tag(P, xe + 2.5, ym - 1.4, 'TOO LONG', RED, 0, 1); }
    else if (q.tb < b.t1) { const xt = X(q.tb), ym = Y(b.lo) + 4; if (xb - xt > 4) arrow(g, xt, ym, xb - 0.4, ym, RC); tag(P, xt, ym + 1.4, 'TOO SHORT', RED, 0, 0); }
    if (!v.peakOk) { let k = 0; q.P.forEach((p, j) => { if (p > q.P[k]) k = j; }); tag(P, clamp(X(k * q.dt), x0 + 15, x1 - 15), YP(sp.pLimit) + 0.6, 'OVER THE LIMIT', RED, 0.5, 0); }
  }
}
/** Act one's checklist: the weeks, and one line for each thing the design (or the firing) must do, a tick or a cross, the verdict in words, then the numbers. */
function calS(s: GrainScene, g: Gfx, box: Box) {
  const sp = s.p.solid, m = s.sm, [bx, by, bw] = box, fired = s.showFired && s.fired && s.phase !== 'fire', tr = fired ? s.fired! : s.pred[s.pred.length > 1 ? 1 : 0], v = fired ? s.firedV! : s.predV!, wk = sp.weeks;
  panel(g, box);
  const now = Math.max(1, m.weeks - (s.phase === 'cure' ? wk.cycle - Math.floor(s.day / 7) : 0)), cx = (i: number) => bx + 27 + i * 5;
  s.lab(bx + 3, by + 2, `WEEK ${now}`, now <= wk.s3 ? GREEN : now <= wk.s2 ? AMBER : RED);
  for (let i = 0; i < wk.budget; i++) g.fillStyle(i < now ? (i < wk.s3 ? 0x7fe08a : i < wk.s2 ? 0xffcf6b : 0xff7a5c) : 0x1c2430, i < now ? 0.95 : 1).fillRect(cx(i), by + 2.4, 4, 3.2);
  for (const q of [wk.s3, wk.s2]) g.lineStyle(0.35, 0xffffff, 0.8).lineBetween(cx(q) - 0.5, by + 1.6, cx(q) - 0.5, by + 9.6);
  s.lab(cx(wk.s3) - 1.4, by + 6.5, `THREE STARS BY WEEK ${wk.s3}`, GREEN, 1, 0); s.lab(cx(wk.s2) - 1.4, by + 6.5, `TWO BY ${wk.s2}`, AMBER, 1, 0);
  s.lab(bx + 3, by + 10.9, `each cast and firing takes ${wk.cycle} weeks`, DIM);
  const cs = solidChecks(m, tr, v), all = allTicked(cs);
  const ttl = s.lab(bx + 3, by + 16.6, fired ? (all ? 'THE FIRING: EVERY LINE TICKED' : 'WHAT THE FIRING DID') : all ? 'EVERY LINE TICKED: CAST IT AND FIRE IT' : m.aKnown ? 'WHAT THIS DESIGN WILL DO' : 'THIS DESIGN, PREDICTED', all ? GREEN : fired ? WHITE : AMBER);
  if (!fired && !all && !m.aKnown && ttl) s.lab(bx + 3 + ttl.width + 1.2, by + 16.6, '(until a firing measures the fuel)', DIM);
  cs.forEach((c, i) => { const y = by + 21.9 + i * 5.3, f = s.flash[c.key]; if (f && !fired) flashLine(g, bx + 1.5, y, bw - 3, f.ok ? 0x7fe08a : 0xff7a5c, s.t - f.t); checkLine(s.pen, bx + 2, y, bw - 5, c); });
}
/** Act two's trace, three strips against time: thrust; the chamber's pressure and its limit; the mixture against the best one, lean above it and rich below. */
function traceH(s: GrainScene, g: Gfx, box: Box) {
  const sp = s.p.hybrid, [bx, by, bw] = box, x0 = bx + 13, x1 = bx + bw - 3, yT = by + 7, yB = by + 26, pT = by + 29, pB = by + 40, oT = by + 43, oB = by + 57, tr = s.showFired ? s.hfired : undefined;
  let tEnd = 5, top = 3000; for (const q of tr ? [...s.hpred, tr] : s.hpred) { if (q.tb > tEnd) tEnd = q.tb; for (const f of q.F) if (f > top) top = f; }
  const tMax = Math.ceil((tEnd + 1) / 6) * 6, fMax = top * 1.12, pMax = sp.pLimit * 1.3, oMax = sp.of * 2.4;
  const X = (t: number) => x0 + ((x1 - x0) * Math.min(t, tMax)) / tMax, Y = (f: number) => yB - (yB - yT) * clamp(f / fMax, 0, 1), YP = (p: number) => pB - (pB - pT) * clamp(p / pMax, 0, 1), YO = (o: number) => oB - (oB - oT) * clamp(o / oMax, 0, 1);
  panel(g, box); g.fillStyle(0x10151d, 1).fillRect(x0, yT, x1 - x0, yB - yT).fillRect(x0, pT, x1 - x0, pB - pT).fillRect(x0, oT, x1 - x0, oB - oT);
  dashH(g, x0, x1, YP(sp.pLimit), 0xff7a5c); dashH(g, x0, x1, YO(sp.of), 0x7fe08a, 0.9);
  for (let q = 0; q <= tMax; q += 6) { g.lineStyle(0.3, 0x5a6a80, 0.8).lineBetween(X(q), oB, X(q), oB + 1.2); if (q < tMax) s.lab(X(q), oB + 1.4, '' + q, DIM, 0.5, 0); else s.lab(x1 + 2.5, oB + 1.4, q + ' s', DIM, 1, 0); }
  const live = !!tr && s.phase === 'fire', md = s.hpred[s.hpred.length > 1 ? 1 : 0], want = sp.flight.mach;
  let st: [string, string] = [tr ? (!live && onIt(tr, md, top) ? LINES_ON : LINES) : 'dashed: what this booster will do', tr ? WHITE : AMBER];
  if (live && s.fireT >= 0) { const k = s.fireIdx(); st = s.fireT >= tr!.tb ? (s.hfiredV!.ok ? ['IT PASSED', GREEN] : [tr!.end === 'through' ? 'THE FLAME REACHED THE CASE' : 'IT MISSED', RED]) : tr!.P[k] > sp.pLimit ? ['OVER THE PRESSURE LIMIT', RED] : [`BURNING: MACH ${tr!.M[k].toFixed(1)} OF ${want}`, tr!.M[k] >= want ? GREEN : AMBER]; }
  s.lab(bx + 2.5, by + 1.4, 'THRUST, kN'); s.lab(x1, by + 1.4, st[0], st[1], 1, 0);
  for (let f = 2000; f < fMax; f += 2000) { g.lineStyle(0.25, 0x5a6a80, 0.5).lineBetween(x0, Y(f), x1, Y(f)); s.lab(x0 - 1, Y(f), '' + f / 1000, DIM, 1, 0.5); }
  s.lab(x0 - 1, (pT + pB) / 2, 'MPa', DIM, 1, 0.5); s.lab(x1 - 1, YP(sp.pLimit) + 0.5, `LIMIT ${(sp.pLimit / 1e6).toFixed(0)}`, RED, 1, 0);
  s.lab(x0 - 1, (oT + oB) / 2, 'MIX', DIM, 1, 0.5); s.lab(x0 + 2, oT + 0.2, 'the mix of fuel and oxidiser: best near BEST', '#7f8da3'); s.lab(x1 - 1, oT + 0.3, 'LEAN', DIM, 1, 0); s.lab(x1 - 1, YO(sp.of), 'BEST', GREEN, 1, 0.5); s.lab(x1 - 1, oB - 0.3, 'RICH', DIM, 1, 1);
  // the label sits clear above the limit's line, on a dark ground of its own: the line does not strike it through
  const over = (x: number) => { const lx = Math.min(x, x1 - 27), ly = YP(sp.pLimit) - 3; g.fillStyle(0x10151d, 0.9).fillRect(lx - 0.8, ly - 1.9, 27.4, 3.8); s.lab(lx, ly, 'OVER THE LIMIT', RED, 0, 0.5); };
  const step = 5;
  s.hpred.forEach((q, j) => { const mid = s.hpred.length === 1 || j === 1; if (!mid && (tr || !s.hpredV!.ok || !s.hm.light())) return;   // the faint lines wait until the dashed ones pass
    g.lineStyle(mid ? 0.5 : 0.3, 0xffcf6b, mid ? 0.95 : 0.5); const n = Math.ceil(q.F.length / step), at = (k: number) => Math.min(q.F.length - 1, k * step);
    curve(g, n, (k) => [X(at(k) * q.dt), Y(q.F[at(k)])], mid ? 3 : 0); curve(g, n, (k) => [X(at(k) * q.dt), YP(q.P[at(k)])], mid ? 3 : 0); curve(g, n - 1, (k) => [X(k * step * q.dt), YO(q.OF[k * step])], mid ? 3 : 0);
    if (mid && q.end === 'through' && !tr) { const e = q.F.length - 2; cross(g, X(q.tb), Y(q.F[e]), 1.5, 0xff7a5c, 0.6); s.lab(X(q.tb) - 2.5, Y(q.F[e]) + 3.4, 'THE FLAME AT THE CASE', RED, 1, 0.5); }
    if (mid && q.peak > sp.pLimit && !tr) { const ko = q.P.findIndex((p) => p > sp.pLimit); cross(g, X(ko * q.dt) + 1.5, YP(q.peak), 1.4, 0xff7a5c, 0.6); over(X(ko * q.dt) + 5); } });
  if (tr) { const upto = s.phase === 'fire' ? (s.fireT < 0 ? 0 : s.fireT >= tr.tb ? tr.F.length : s.fireIdx() + 1) : tr.F.length, n = Math.ceil(upto / 3), at = (k: number) => Math.min(tr.F.length - 1, k * 3);
    g.lineStyle(0.7, 0xffffff, 1); curve(g, n, (k) => [X(at(k) * tr.dt), Y(tr.F[at(k)])]); g.lineStyle(0.6, 0xffffff, 1); curve(g, n, (k) => [X(at(k) * tr.dt), YP(tr.P[at(k)])]); curve(g, Math.max(0, n - 1), (k) => [X(k * 3 * tr.dt), YO(tr.OF[k * 3])]);
    if (tr.end === 'through' && upto >= tr.F.length - 1) { const e = tr.F.length - 2; cross(g, X(tr.tb), Y(tr.F[e]), 1.8, 0xff7a5c); s.lab(X(tr.tb) - 2.5, Y(tr.F[e]) + 3.4, 'THE FLAME AT THE CASE', RED, 1, 0.5); }
    const ko = tr.peak > sp.pLimit ? tr.P.findIndex((p) => p > sp.pLimit) : -1;
    if (ko >= 0 && upto > ko) { const fl = s.phase === 'fire' && Math.sin(s.t * 14) > 0; if (fl) g.lineStyle(0.9, 0xff7a5c, 1).lineBetween(x0, YP(sp.pLimit), x1, YP(sp.pLimit)); cross(g, X(ko * tr.dt) + 1.5, YP(tr.peak), 1.6, 0xff7a5c); over(X(ko * tr.dt) + 5); } }
  // the faint lines, named under the thrust: what the firing would be if the guessed rate is off (left out if the speed's tag is in the way)
  if (!tr && s.hpred.length === 3 && s.hpredV!.ok && s.hm.light() && !(X(md.tb) < x0 + 88 && Y(md.F[Math.max(0, md.F.length - 2)]) + 3 > yB - 6.5)) s.lab(x0 + 3, yB - 0.4, 'faint: if the fuel burns faster or slower', FAINT, 0, 1);
  // where the thrust ends: the speed the rocket would have by then, against the one wanted
  const qe = tr ? (live ? undefined : tr) : md;
  if (qe && qe.end !== 'through') { const e = Math.max(0, qe.F.length - 2), xq = X(qe.tb), left = xq > x1 - (qe.mach >= want ? 22 : 46); tag(s.pen, xq + (left ? -1.5 : 1.5), Math.min(yB - 2.2, Y(qe.F[e]) + 3), qe.mach >= want ? `MACH ${qe.mach.toFixed(2)}` : `MACH ${qe.mach.toFixed(2)} OF ${want}: TOO SLOW`, qe.mach >= want ? GREEN : RED, left ? 1 : 0, 0.5); }
}
/** A Mach gauge: a bar to the Mach number, a tick where it must get to. */
function gauge(s: GrainScene, g: Gfx, x: number, y: number, wd: number, mach: number) {
  const want = s.p.hybrid.flight.mach, top = want * 1.4, ok = mach >= want;
  g.fillStyle(0x1c2430, 1).fillRect(x, y, wd, 3.2); g.fillStyle(ok ? 0x7fe08a : 0xffcf6b, 1).fillRect(x, y + 0.5, wd * clamp(mach / top, 0, 1), 2.2); g.lineStyle(0.4, 0xffffff, 0.9).lineBetween(x + wd / 1.4, y - 0.9, x + wd / 1.4, y + 4.1);
}
/** While the booster burns: the Mach number the rocket it would push has reached, flown as the firing goes. */
function machBar(s: GrainScene, g: Gfx, box: Box) {
  const [bx, by, bw, bh] = box, tr = s.hfired!, m = s.fireT < 0 ? 0 : tr.M[s.fireT >= tr.tb ? tr.M.length - 1 : s.fireIdx()], want = s.p.hybrid.flight.mach;
  panel(g, box); s.lab(bx + 3, by + bh / 2, 'SPEED, IF IT FLEW', WHITE, 0, 0.5); gauge(s, g, bx + 34, by + bh / 2 - 1.6, bw - 68, m);
  s.lab(bx + bw - 3, by + bh / 2, `Mach ${m.toFixed(2)} of ${want}`, m >= want ? GREEN : AMBER, 1, 0.5); s.lab(bx + 34 + (bw - 68) / 1.4, by + 0.6, '' + want, DIM, 0.5, 0);
}
/** Act two's checklist: the launch mass and the firings, then one line for each thing the booster (or the firing) must do, and what three stars want of it. */
function calH(s: GrainScene, g: Gfx, box: Box) {
  const sp = s.p.hybrid, m = s.hm, [bx, by, bw] = box, fired = s.showFired && s.hfired && s.phase !== 'fire', tr = fired ? s.hfired! : s.hpred[s.hpred.length > 1 ? 1 : 0], v = fired ? s.hfiredV! : s.hpredV!;
  panel(g, box);
  const cs = hybridChecks(m, tr, v), mc = cs[0], all = allTicked(cs), mass = tr.launch;
  mark(g, bx + 3.9, by + 3.9, mc.ok); const a = s.lab(bx + 7, by + 2, `MASS ${mc.nums}`, WHITE); let ax = bx + 7 + (a ? a.width : 30) + 1.4;
  if (!mc.ok) { const l = s.lab(ax, by + 2, mc.word, RED); ax += (l ? l.width : 14) + 1.4; }
  // the bar is full at the launch mass allowed; its one mark is the mass three stars want, and says so
  const mx = ax + 0.6, mw = bx + bw - 3 - mx, st = sp.stars, xs = mx + (mw * st.light3) / sp.mass.launch, fm = s.flash.mass;
  if (fm && !fired) flashLine(g, bx + 1.5, by + 2, bw - 3, fm.ok ? 0x7fe08a : 0xff7a5c, s.t - fm.t);
  g.fillStyle(0x1c2430, 1).fillRect(mx, by + 2.4, mw, 3.2); g.fillStyle(mc.ok ? 0x7fe08a : 0xff7a5c, 0.95).fillRect(mx, by + 2.4, mw * clamp(mass / sp.mass.launch, 0, 1), 3.2); g.lineStyle(0.5, 0xffcf6b, 1).lineBetween(xs, by + 1.4, xs, by + 7.4);
  s.lab(xs - 1.2, by + 6.3, `${st.light3} kg or less: three stars`, '#d9b45f', 1, 0);
  const left3 = st.fires3 - m.counted;
  s.lab(bx + 3, by + 11, `FIRINGS ${m.fires}`, m.counted <= st.fires3 ? GREEN : m.counted <= st.fires2 ? AMBER : RED);
  s.lab(bx + bw - 3, by + 11, !m.aKnown ? 'the first one measures, and is not counted' : s.s2 >= 3 ? 'three stars: done' : left3 > 0 ? `for three stars: ${left3} more firing${left3 === 1 ? '' : 's'} allowed` : `three stars wanted it within ${st.fires3} firings`, DIM, 1, 0);
  const ttl = s.lab(bx + 3, by + 16.6, fired ? (all ? `FIRING ${m.fires}: EVERY LINE TICKED` : `WHAT FIRING ${m.fires} DID`) : all ? 'EVERY LINE TICKED: FIRE IT' : m.aKnown ? 'WHAT THIS BOOSTER WILL DO' : 'THIS BOOSTER, PREDICTED', all ? GREEN : fired ? WHITE : AMBER);
  if (!fired && !all && !m.aKnown && ttl) s.lab(bx + 3 + ttl.width + 1.2, by + 16.6, '(until a firing measures the fuel)', DIM);
  cs.slice(1).forEach((c, i) => { const y = by + 21.9 + i * 5.3, f = s.flash[c.key]; if (f && !fired) flashLine(g, bx + 1.5, y, bw - 3, f.ok ? 0x7fe08a : c.star ? 0xffcf6b : 0xff7a5c, s.t - f.t); checkLine(s.pen, bx + 2, y, bw - 5, c); });
}

// ------------------------------------------------------------------ the rows, and the casting gauges in their place
/** The line under the rows, saying what the chosen one does: its height. */
const TIP = 13.5;
const rowsAt = (s: GrainScene, box: Box) => { const n = s.act === 'solid' ? 8 : 7, top = 6; return { y0: box[1] + top, pitch: (box[3] - top - 1 - TIP) / n, xv: box[0] + 37 }; };
/** Which row a point of the screen is on, and which half of its value: −1 the left (one step down), 1 the right (one up), 0 its name. */
export function rowAt(s: GrainScene, x: number, y: number): [number, number] {
  const L = lay(s); if (!L.rows || s.phase !== 'design') return [-1, 0];
  const [bx, , bw] = L.rows, { y0, pitch, xv } = rowsAt(s, L.rows), i = Math.floor((y - y0) / pitch);
  if (x < bx || x > bx + bw || y < y0 || i >= s.rows().length) return [-1, 0];
  return [i, x < xv ? 0 : x < (xv + bx + bw) / 2 ? -1 : 1];
}
/** A row's rectangle and a casting gauge's, for the coach's outline. */
export function rowBox(s: GrainScene, i: number): Box | undefined { const L = lay(s); if (!L.rows || s.phase !== 'design') return undefined; const { y0, pitch } = rowsAt(s, L.rows); return [L.rows[0] + 1.6, y0 + i * pitch + 0.1, L.rows[2] - 3.2, pitch - 0.3]; }
export function gaugeBox(s: GrainScene, i: number): Box | undefined { const L = lay(s); return L.rows ? [L.rows[0] + 1.6, L.rows[1] + 7.7 + i * 10.6, L.rows[2] - 3.2, 10] : undefined; }
function drawRows(s: GrainScene, g: Gfx, box: Box) {
  const [bx, by, bw] = box, rows = s.rows(), { y0, pitch, xv } = rowsAt(s, box), h = pitch - 0.9, solid = s.act === 'solid', last = rows.length - 1;
  panel(g, box); s.lab(bx + 3, by + 1.5, solid ? 'THE MOTOR' : 'THE BOOSTER', WHITE); s.lab(bx + bw - 3, by + 1.5, keyWords('↑ ↓ choose a row · ← → change it'), DIM, 1, 0);
  // the row to use now pulses: CAST AND FIRE (or FIRE) once every line is ticked, GO ON (or SIGN OFF) once a firing has passed; and FIRE again when the booster on the screen would have the three stars the last firing had not
  const ready = (solid ? s.s1 : s.s2) > 0 || (solid ? s.predV!.ok : s.hpredV!.ok && s.hm.light()), pulse = 0.5 + 0.5 * Math.sin(s.t * 5), adv = s.coach.on ? s.adv : undefined, fire3 = !solid && s.lead3 && s.hpredV!.ok && s.hpredV!.q3 && s.hm.light() && !(s.best2 && H_KEYS.every((k) => s.best2!.d[k] === s.hm.d[k]));
  // never two rows asking at once: while the coach leads the step towards three stars (the cursor has left SIGN OFF), no row pulses until the booster is ready, and then it is FIRE
  const use = fire3 ? 5 : !solid && s.lead3 && adv && s.row !== 6 ? -1 : last, fc = ring(s), next = (y: number) => !!fc?.tag && Math.abs(y + 0.1 - fc.box[1]) < 0.05;
  // the coach's row, when it is not the cursor's, carries NEXT: a white tab on the outline's left end, outside the row, so that it covers neither the row's name nor the arrow to press
  const pill = (ym: number) => { const l = s.lab(bx + 0.3, ym, fc!.tag!, '#10151d', 1, 0.5), w = (l ? l.width : 7) + 1.8; g.fillStyle(0xffffff, 0.95).fillRoundedRect(bx + 1.2 - w, ym - 2.3, w, 4.6, 1.1); };
  rows.forEach((r, i) => {
    const y = y0 + i * pitch, sel = s.row === i && !s.eggSel, ym = y + pitch / 2;
    if (r.act) { const hot = ready && i === use; g.fillStyle(sel ? 0x2f5a3a : hot ? 0x234a30 : 0x1a2620, 0.95).fillRoundedRect(bx + 2, y + 0.4, bw - 4, h, 1.4); if (sel || hot) g.lineStyle(hot ? 0.7 : 0.4, 0x7fe08a, hot ? 0.35 + 0.65 * pulse : 1).strokeRoundedRect(bx + 2, y + 0.4, bw - 4, h, 1.4); s.lab(bx + bw / 2, ym, r.name, sel || hot ? WHITE : GREEN, 0.5, 0.5); if (next(y)) pill(ym); return; }
    if (sel) g.fillStyle(0x2a3c5a, 0.95).fillRoundedRect(bx + 2, y + 0.4, bw - 4, h, 1.4);
    s.lab(bx + 4, ym, r.name, r.off ? '#5a6678' : sel ? WHITE : DIM, 0, 0.5); s.lab((xv + bx + bw) / 2, ym, r.val, r.off ? '#5a6678' : sel ? AMBER : WHITE, 0.5, 0.5);
    if (r.off) return;
    // the arrows: with the coach on, green where a step would bring the design nearer, and the one it advises larger and pulsing (not while SIGN OFF is the row that pulses: one thing asks at a time)
    const c = sel ? 0xffcf6b : 0x5a6a80, xl = xv + 4, xr = bx + bw - 6, bt = adv?.better[i], go = adv && adv.row === i && !(!solid && s.lead3 && s.row === 6) ? adv.dir : 0, kl = go < 0 ? 1.15 + 0.25 * pulse : 1, kr = go > 0 ? 1.15 + 0.25 * pulse : 1;
    g.fillStyle(bt?.[0] ? 0x1f4a2c : sel ? 0x3a4c6a : 0x161d28, 1).fillRoundedRect(xv, y + 0.9, 8, h - 1, 1.2); g.fillStyle(bt?.[1] ? 0x1f4a2c : sel ? 0x3a4c6a : 0x161d28, 1).fillRoundedRect(bx + bw - 10, y + 0.9, 8, h - 1, 1.2);
    g.fillStyle(bt?.[0] ? 0x7fe08a : c, 1).fillTriangle(xl - 1.8 * kl, ym, xl + 1.2 * kl, ym - 2 * kl, xl + 1.2 * kl, ym + 2 * kl); g.fillStyle(bt?.[1] ? 0x7fe08a : c, 1).fillTriangle(xr + 1.8 * kr, ym, xr - 1.2 * kr, ym - 2 * kr, xr - 1.2 * kr, ym + 2 * kr);
    if (next(y)) pill(ym);
  });
  tipLine(g, s.tx.tip, bx + 3, y0 + (solid ? 8 : 7) * pitch + 0.6, bw - 6, keyWords(s.eggSel ? 'The shelf next door: Space looks at the rocket pack.' : solid ? solidTip(s.sm, s.row, s.p.solid.weeks.cycle) : hybridTip(s.row)));
}
/** The casting step, where the rows were: what it is for, four gauges each with its verdict in words, the air trapped so far, and what to press; and one big word over the bench for what to do this second. In the cure the gauges are done with: no zones, the bars dimmed, the pour rate at nothing. */
function drawCast(s: GrainScene, g: Gfx, box: Box) {
  const [bx, by, bw] = box, c = s.cast!, C = c.c, x0 = bx + 34, bwid = bw - 38, cure = s.phase === 'cure', now = castNow(c);
  panel(g, box); s.lab(bx + 3, by + 1.8, cure ? 'CURING: NOTHING TO PRESS' : 'FILL THE MOULD, TRAPPING NO AIR', WHITE);
  const bar = (i: number, name: string, v: number, col: number, zone: [number, number, number] | undefined, word: string, wcol: string, end = '', top = false) => { const y = by + 9 + i * 10.6; s.lab(bx + 3, y + 2.2, name, WHITE, 0, 0.5); g.fillStyle(0x1c2430, 1).fillRect(x0, y, bwid, 4.4); if (zone && !cure) g.fillStyle(zone[2], 0.35).fillRect(x0 + bwid * zone[0], y, bwid * (zone[1] - zone[0]), 4.4); g.fillStyle(col, cure ? 0.4 : 1).fillRect(x0, y + 0.8, bwid * clamp(v, 0, 1), 2.8);
    if (zone && top && !cure) { const zx = x0 + bwid * zone[0], zw = bwid * (zone[1] - zone[0]); g.fillStyle(zone[2], 1).fillRect(zx, y, zw, 4.4); g.lineStyle(0.45, zone[2], 1).lineBetween(zx + zw, y - 1, zx + zw, y + 5.4); } /* a narrow zone is drawn over the bar, with a mark at its end, or the bar hides it */ if (!cure) { s.lab(x0, y + 4.7, word, wcol); if (end) s.lab(x0 + bwid, y + 4.7, end, '#c8705c', 1, 0); } };
  const gas = c.gas > GAS_OK, thick = c.pot > C.thick, fast = c.rate > C.ok, edge = !fast && c.rate > 0.42;   // `edge`: where the big word says SLOWER
  bar(0, 'BUBBLES', c.gas * (c.poured < 1 ? 1 : 0), gas ? 0xff7a5c : 0x7fe08a, [0, GAS_OK, 0x7fe08a], gas ? (c.poured > 0 ? 'still rising: they go in too' : 'still rising: wait') : 'gone: pour now', gas ? RED : GREEN, '', true);
  bar(1, 'POT LIFE', c.pot, thick ? 0xff7a5c : 0xffcf6b, [C.thick, 1, 0xff7a5c], thick ? 'setting: finish' : 'time left', thick ? RED : DIM, 'red: too thick to pour');
  bar(2, 'POUR RATE', cure ? 0 : c.rate, fast ? 0xff7a5c : edge ? 0xffcf6b : 0x7fe08a, [0, C.ok, 0x7fe08a], fast ? 'too thick a stream: let go' : edge ? 'nearly too thick: ease off' : c.rate > 0.02 ? 'a thin stream: good' : 'not pouring', fast ? RED : edge ? AMBER : c.rate > 0.02 ? GREEN : DIM);
  bar(3, 'MOULD', c.poured, 0x8d8a90, undefined, `${Math.round(c.poured * 100)} % full`, DIM);
  const y = by + 53, tr = c.trapped;
  s.lab(bx + 3, y, 'AIR TRAPPED', WHITE); mark(g, bx + bw - 5, y + 1.9, tr < C.clean); s.lab(bx + bw - 8, y, tr < C.clean ? 'NONE: GOING WELL' : tr < 0.2 ? 'SOME: IT MAY SPIKE' : 'A LOT: IT MAY SPLIT', tr < C.clean ? GREEN : tr < 0.2 ? AMBER : RED, 1, 0);
  if (cure) { const days = s.p.solid.weeks.cycle * 7; g.fillStyle(0x1c2430, 1).fillRect(bx + 3, y + 11, bw - 6, 3); g.fillStyle(0xffcf6b, 1).fillRect(bx + 3, y + 11, (bw - 6) * clamp(s.day / days, 0, 1), 3); s.lab(bx + bw / 2, y + 5.6, `DAY ${Math.max(1, s.day)} OF ${days}: THEN IT IS FIRED`, AMBER, 0.5, 0); return; }
  g.fillStyle(now.word === 'POUR' ? 0x234a30 : now.word === 'STOP' ? 0x4a2620 : 0x3a3420, 0.95).fillRoundedRect(bx + 2, y + 6.4, bw - 4, 8.6, 1.4);
  s.lab(bx + bw / 2, y + 10.7, keyWords(now.word === 'WAIT' ? 'WAIT: DO NOT POUR YET' : now.word === 'POUR' ? (s.pouring ? 'POURING: KEEP SPACE HELD' : 'HOLD SPACE TO POUR') : now.word === 'STOP' ? 'LET GO OF SPACE' : 'LET GO FOR A MOMENT'), now.col, 0.5, 0.5);
  s.tx.big.setText(now.word).setColor(now.col).setAlpha(1).setPosition(160, 27).setVisible(true); tag(s.pen, 160, 32.6, keyWords(now.sub), WHITE, 0.5, 0, INK);
}

// ------------------------------------------------------------------ the turn's four pictures, and the last one
function drawStory(s: GrainScene, g: Gfx, w: Gfx, L: Lay) {
  const tx = s.tx, sign = s.phase === 'sign'; let cap: string, src: string, k: number, i = -1, u = 0;
  if (sign) { [cap, src] = LAST; k = clamp(Math.min(s.signT, SIGN.end - s.signT) / 0.5, 0, 1); }
  else { i = Math.min(TURN.length - 1, Math.floor(s.turnT / TURN_S)); u = s.turnT - i * TURN_S; [cap, src] = TURN[i]; k = clamp(Math.min(u, TURN_S - u) / 0.4, 0, 1); }
  const tag = (t: Phaser.GameObjects.Text, str: string, x: number, y: number, ax: number, ay: number) => { t.setText(str).setPosition(x, y).setAlpha(k).setVisible(true); g.lineStyle(0.5, 0xffffff, 0.85 * k).lineBetween(x, y + 0.6, ax, ay); g.fillStyle(0xffffff, k).fillCircle(ax, ay, 0.9); };
  if (sign) { if (!s.x3) drawFinal(s, w, s.glow); }
  else if (i === 3) {   // the booster on its stand, cut away and burning: the tank's level falls, the ports open; its two halves named
    s.demo = clamp(u / TURN_S, 0, 1);
    if (!s.x3) drawBooster(s, w, s.glow, L.pan);
    const q = s.x3 ? s.x3.parts() : (() => { const b = boosterAt(s, L.pan); return { ox: [(b.xt0 + b.xt1) / 2, STAND.y - b.R * 0.4], fuel: [(b.xg0 + b.xg1) / 2, STAND.y - b.R * 0.62] }; })();
    tag(tx.tagA, 'OXIDISER', q.ox[0] - 6, q.ox[1] - 18, q.ox[0], q.ox[1]); tag(tx.tagB, 'FUEL', q.fuel[0] + 8, q.fuel[1] - 16, q.fuel[0], q.fuel[1]);
  } else if (i === 1) {   // forty bars on a pallet stand for the 197 kg; one of them is the bar
    const [x0, x1, y, th] = s.x3 ? s.x3.pick() : [...stackBar(STACK.pick[0], STACK.pick[1]), STACK.t];
    const bx = x0 - th / 2 - 1.2, by = y - th / 2 - 1.2, bw = x1 - x0 + th + 2.4, bh = th + 2.4, br = th / 2 + 1.2, pulse = 0.5 + 0.5 * Math.sin(s.t * 5);
    if (s.x3) { g.fillStyle(0xffcf6b, (0.16 + 0.1 * pulse) * k).fillRoundedRect(bx, by, bw, bh, br); g.lineStyle(2.6, 0x0a0d12, 0.6 * k).strokeRoundedRect(bx, by, bw, bh, br); }   // XG: the stack is pale and busy, so the picked bar is tinted, and its outline is thicker and stands on a dark edge
    g.lineStyle(s.x3 ? Math.max(1.3, th * 0.2) : Math.max(0.8, th * 0.12), 0xffcf6b, (s.x3 ? 0.8 + 0.2 * pulse : 0.65 + 0.35 * Math.sin(s.t * 5)) * k).strokeRoundedRect(bx, by, bw, bh, br);
    tx.big.setText('197 kg').setColor(WHITE).setPosition(s.x3 ? 160 : STACK.x + (STACK.cols + 0.5) * STACK.len / 2, s.x3 ? 24 : STACK.y - 10).setAlpha(k).setVisible(true);
    tag(tx.tagA, 'THE BAR', Math.min(288, x1 + 26), y - 11, x1 + th / 2, y);
  }
  g.fillStyle(INK, 0.84).fillRect(0, BAND, W, H - BAND);
  tx.cap.setText(cap).setAlpha(k).setVisible(true); tx.src.setText(src).setAlpha(k).setVisible(true).setY(tx.cap.y + tx.cap.height + 1.6);
  s.lab(W - 4, H - 2.5, keyWords(sign ? 'SPACE OR A CLICK: FINISH' : 'SPACE OR A CLICK: NEXT'), DIM, 1, 1);   // what to press, always
}

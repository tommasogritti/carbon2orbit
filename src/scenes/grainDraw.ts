// What the `grain` scene (scenes/Grain.ts) puts on the screen each frame: the HUD's panels (the section, the traces, the
// read-outs, the rows, the casting gauges), laid out by phase so that while a motor burns only the section and the trace
// are over the picture; and, for SD and HD, the moving parts of the 2D pictures (src/grain/view2d.ts): the pour, the
// motor and the booster cut along their length, their plumes, a case splitting, the turn's four pictures. XG draws the
// pictures in 3D (scenes/grain3d.ts) and keeps this file's HUD and labels.
import Phaser from 'phaser';
import { W, H } from '../core';
import { CORE_NAME, clamp } from '../grain/model';
import { LAB, POUR, calCell, CELL, STAND, SAFE, paintSection, paintPorts } from '../grain/view2d';
import type { GrainScene } from './Grain';

type Gfx = Phaser.GameObjects.Graphics; type Box = readonly [number, number, number, number];
export const AMBER = '#ffcf6b', DIM = '#9fb0c8', GREEN = '#7fe08a', RED = '#ff7a5c', WHITE = '#ffffff', INK = 0x0a0e14;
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
  ['That April the company had just acquired a provisional patent for a hybrid fuel.', 'Metro, April 2008'],
  ['The Ātea-1 that flew burned a hybrid: solid fuel at the back of the booster, and the rest of the booster full of liquid oxidiser under very high pressure.', 'Peter Beck, Science Learning Hub, 2011'],
];
/** The HUD's boxes, in screen units. While a motor burns: only the small section and the trace, along the bottom. */
const BOX = { disc: [4, 30, 98, 104], cal: [4, 136, 98, 40], trace: [104, 111, 121, 65], rows: [228, 105, 88, 72], discF: [4, 112, 60, 64], traceF: [196, 111, 120, 65], mach: [68, 162, 124, 14] } as const;
/** What is on the screen now: which picture (0 the lab, 1 the cell, 2 the stand, 3 the cast's close-up, 4 the safe), how far the stand is panned, and the panels. */
export interface Lay { view: number; pan: number; disc?: Box; cal?: Box; trace?: Box; rows?: Box; mach?: Box }
export function lay(s: GrainScene): Lay {
  if (s.phase === 'sign') return { view: 2, pan: -48 };
  if (s.act === 'turn') return s.turnT < 2 * TURN_S ? { view: 4, pan: 0 } : { view: 2, pan: -48 };
  if (s.phase === 'fire') return { view: s.act === 'solid' ? 1 : 2, pan: s.act === 'solid' ? 0 : -STAND.pan, disc: BOX.discF, trace: BOX.traceF, mach: s.act === 'hybrid' ? BOX.mach : undefined };
  if (s.act === 'solid' && s.phase !== 'design') return { view: 3, pan: 0, disc: BOX.disc, cal: BOX.cal, rows: BOX.rows };
  return { view: s.act === 'solid' ? 0 : 2, pan: 0, disc: BOX.disc, cal: BOX.cal, trace: BOX.trace, rows: BOX.rows };
}

const panel = (g: Gfx, [x, y, w, h]: Box) => g.fillStyle(INK, 0.92).fillRoundedRect(x, y, w, h, 3).lineStyle(0.4, 0x3a4658, 1).strokeRoundedRect(x, y, w, h, 3);
const dashH = (g: Gfx, x0: number, x1: number, y: number, col: number, a = 0.8) => { g.lineStyle(0.35, col, a); for (let x = x0; x < x1 - 1; x += 3) g.lineBetween(x, y, x + 1.5, y); };
/** A soft blob of light for the additive layer. */
const soft = (g: Gfx, x: number, y: number, rx: number, ry: number, col: number, a: number) => { for (let i = 0; i < 10; i++) g.fillStyle(col, a / 10).fillEllipse(x, y, 2 * rx * (1 - i / 11), 2 * ry * (1 - i / 11)); };
/** A plume: a run of blobs from (x, y) downrange, their half-height going from r0 to r1, their light falling away with the distance. */
const jet = (g: Gfx, x: number, y: number, len: number, r0: number, r1: number, col: number, a: number, n = 16) => { for (let i = 0; i < n; i++) { const u = i / (n - 1), r = r0 + (r1 - r0) * u; g.fillStyle(col, a * (1 - u) * (1 - 0.3 * u)).fillEllipse(x + u * len, y, Math.max((len / n) * 2.6, r * 1.5), 2 * r); } };
/** A puff of smoke with a soft edge. */
const puff = (g: Gfx, x: number, y: number, r: number, col: number, a: number) => { g.fillStyle(col, a * 0.4).fillCircle(x, y, r).fillCircle(x, y, r * 0.74).fillCircle(x, y, r * 0.46); };
/** A curve of n samples through `at`, solid or dashed. */
const curve = (g: Gfx, n: number, at: (i: number) => [number, number], dash = 0) => { let prev: [number, number] | undefined; for (let i = 0; i < n; i++) { const p = at(i); if (prev && (!dash || Math.floor(i / dash) % 2 === 0)) g.lineBetween(prev[0], prev[1], p[0], p[1]); prev = p; } };
const cross = (g: Gfx, x: number, y: number, r: number, col: number, wd = 0.6) => g.lineStyle(wd, col, 1).lineBetween(x - r, y - r, x + r, y + r).lineBetween(x + r, y - r, x - r, y + r);
/** A thing thrown: where it is `t` seconds on, until it lands on `ground` and stays there. `on`: it has landed. */
const fly = (x: number, y: number, vx: number, vy: number, t: number, ground: number) => { const G = 230, tl = (-vy + Math.sqrt(vy * vy + 2 * G * Math.max(0, ground - y))) / G, u = Math.min(t, tl); return { x: x + vx * u, y: Math.min(ground, y + vy * u + 0.5 * G * u * u), on: t >= tl, u, since: t - tl }; };
const quad = (g: Gfx, col: number, a: number, cx: number, cy: number, ang: number, len: number, th: number) => { const c = Math.cos(ang), n = Math.sin(ang), hx = (len / 2) * c, hy = (len / 2) * n, tx = (-th / 2) * n, ty = (th / 2) * c; g.fillStyle(col, a).beginPath().moveTo(cx - hx - tx, cy - hy - ty).lineTo(cx + hx - tx, cy + hy - ty).lineTo(cx + hx + tx, cy + hy + ty).lineTo(cx - hx + tx, cy - hy + ty).closePath().fillPath(); };

// ------------------------------------------------------------------ the frame
export function drawScene(s: GrainScene) {
  const g = s.hud, w = s.world, gl = s.glow, tx = s.tx; g.clear(); w.clear(); gl?.clear(); s.back.clear(); s.li = 0;
  for (const l of s.labels) l.setVisible(false);
  for (const k of Object.keys(tx)) tx[k].setVisible(false);
  const story = s.act === 'turn' || s.phase === 'sign', L = lay(s);
  s.pan = L.view !== 2 || story || s.view !== 2 ? L.pan : s.pan + (L.pan - s.pan) * Math.min(1, s.dtNow * (s.phase === 'fire' ? 3.2 : 9)); s.view = L.view;
  if (Math.abs(s.pan - L.pan) < 0.05) s.pan = L.pan;
  if (s.t > s.callT) { const [c, bad] = story ? ['', false] as const : idleCall(s); s.call = c; s.callBad = bad; }
  if (s.call && !story) { tx.call.setText(s.call).setColor(s.callBad ? RED : AMBER).setVisible(true); const b = tx.call.getBounds(); g.fillStyle(INK, 0.72).fillRoundedRect(b.x - 2.5, b.y - 1, b.width + 5, b.height + 2, 2.5); }
  if (!s.x3) s.bg.forEach((b, i) => b.setVisible(i === L.view).setX(i === 2 ? s.pan : 0));
  const firing = s.phase === 'fire' && s.fireT >= 0, trS = s.fired, trH = s.hfired, i = s.fireIdx();
  const burn = !firing ? 0 : s.act === 'solid' ? (s.boomT >= 0 || s.fireT > trS!.tb ? 0 : clamp(trS!.P[i] / s.p.solid.pLimit, 0, 1.5)) : s.fireT < trH!.tb ? clamp(trH!.P[i] / s.p.hybrid.pLimit, 0, 1.5) : 0;
  s.hf?.set({ act: L.view, burn, boom: s.boomT >= 0 ? Math.max(0, 1 - s.boomT / 0.5) : 0, pan: s.pan });
  // Peter stands in the lab while a grain is designed; nowhere else is he drawn whole
  const p3 = s.x3 && L.view === 0 ? s.x3.peter() : undefined;
  if (p3) { s.peter.setDisplaySize(1.73 * p3.k * (26.8 / 38), 1.73 * p3.k); s.back.fillStyle(0x000000, 0.22).fillEllipse(p3.x, p3.y - 0.4, 0.62 * p3.k, 0.1 * p3.k); }
  s.peter.setVisible(L.view === 0 && (!s.x3 || !!p3)).setPosition(p3 ? p3.x : LAB.peter, p3 ? p3.y : LAB.floor);
  s.discImg.setVisible(!!L.disc);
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
  s.x3?.set(s, L.view, burn);
}
const same = (a: object, b: object) => Object.keys(a).every((k) => (a as Record<string, number>)[k] === (b as Record<string, number>)[k]);
/** What the banner at the top says when nothing else has just been said, and whether it is a warning. A pass is only spoken of while the design that passed is still the one on the screen. */
function idleCall(s: GrainScene): readonly [string, boolean] {
  if (s.act === 'solid') {
    if (s.phase === 'cast') { const c = s.cast!; return [c.poured <= 0 && c.gas > 0.12 ? 'Wait: bubbles are still rising out of the mix' : 'Hold Space to pour a thin stream: let go when it thickens, and finish before the pot life is gone', false]; }
    if (s.phase === 'cure') return [`Curing: day ${Math.max(1, s.day)} of ${s.p.solid.weeks.cycle * 7}`, false];
    if (s.phase === 'fire') return ['', false];
    const v = s.predV!, b = s.best1;
    if (v.burst) return [`The model says the case splits, at ${(s.pred[s.pred.length > 1 ? 1 : 0].peak / 1e6).toFixed(1)} MPa: open the THROAT, or shorten the grain`, true];
    if (b) return same(s.sm.d, b.d) ? ['It passed: GO ON ▸ with Space, or cast another', false] : [`${v.ok ? 'The model says this one fits too' : 'The model says: ' + v.why}. GO ON ▸ keeps the pass of week ${b.week}`, false];
    const tip = Math.floor(s.t / 6) % 2 === 1;
    if (s.coach === 1 && tip) return ['Put the dashed curve in the green box: ↑ ↓ choose a row, ← → change it', false];
    if (s.coach === 2 && tip) return ['The section and the dashed curve follow the core. ↑ ↓ choose another row', false];
    if (s.coach === 3 && tip && v.ok) return ['Enter casts this grain and fires it: the first firing measures the burn rate, a guess so far', false];
    return [v.ok ? (s.sm.aKnown ? 'The model says it fits: Enter casts and fires it' : 'It fits on a guessed burn rate: Enter casts and fires it, and measures the rate') : `The model says: ${v.why}. ← → change the chosen row`, !v.peakOk];
  }
  if (s.phase === 'fire') return ['', false];
  if (!s.hm.light()) return [`Over the launch mass: ${s.hm.launch().toFixed(1)} of ${s.p.hybrid.mass.launch} kg`, true];
  const v = s.hpredV!, b = s.best2, bad = v.through || !v.peakOk;
  if (b && same(s.hm.d, b.d)) return [s.s2 === 3 ? 'It passed with three stars: SIGN OFF ▸ with Space' : 'It passed: SIGN OFF ▸ with Space, or fire a better one', false];
  if (b) return [`${v.ok ? 'The model says this one passes too' : 'The model says: ' + v.why}. SIGN OFF ▸ signs the firing that passed, at Mach ${b.tr.mach.toFixed(2)}`, bad];
  return [v.ok ? 'The model says it passes: Enter fires it' : `The model says: ${v.why}. ← → change the chosen row`, bad];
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
    key = firing && !over ? '' : `s${n}|${d.core}|${d.bore}|${d.points}|${d.depth}|${over ? 'x' + m.fires : ''}`; if (key && key === s.discKey) return;
    paintSection(img, m.geo(d, n), m.sp.rc, firing ? tr!.W[over ? tr!.W.length - 1 : i] : -1, firing ? s.voids : [], s.t, over);
  }
  s.discKey = key; tex.getContext().putImageData(img, 0, 0); tex.refresh(); if (s.discImg.texture !== tex) s.discImg.setTexture(tex.key);
}
/** The section's panel: the liner and the case round the picture, a title, and what the core's shape does. */
function drawDisc(s: GrainScene, g: Gfx, box: Box) {
  const [bx, by, bw, bh] = box, big = bw > 80, r = big ? 38 : 24, f = r / 40, cx = bx + bw / 2, cy = by + (big ? 51 : 36), solid = s.act === 'solid';
  panel(g, box); s.discImg.setPosition(cx, cy).setDisplaySize(2 * r, 2 * r);
  if (solid) { g.lineStyle(1.3 * f, 0xc4aa78, 1).strokeCircle(cx, cy, r + 0.65 * f); g.lineStyle(3.2 * f, 0x9aa4b0, 1).strokeCircle(cx, cy, r + 2.9 * f); g.lineStyle(0.5 * f, 0xe6ecf2, 0.8).strokeCircle(cx, cy, r + 3.6 * f); g.lineStyle(0.4, 0x3a4048, 1).strokeCircle(cx, cy, r + 4.5 * f); }
  else { g.lineStyle(1.1 * f, 0x963c2e, 1).strokeCircle(cx, cy, r + 0.55 * f); g.lineStyle(3.4 * f, 0x17191d, 1).strokeCircle(cx, cy, r + 2.8 * f); g.lineStyle(0.35, 0x565c68, 0.9); for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; g.lineBetween(cx + Math.cos(a) * (r + 1.3 * f), cy + Math.sin(a) * (r + 1.3 * f), cx + Math.cos(a + 0.09) * (r + 4.3 * f), cy + Math.sin(a + 0.09) * (r + 4.3 * f)); } g.lineStyle(0.4, 0x6a7280, 0.9).strokeCircle(cx, cy, r + 4.5 * f); }
  s.lab(bx + 3, by + 2, !big ? 'CUT ACROSS' : solid ? 'THE GRAIN, CUT ACROSS' : 'THE FUEL GRAIN, CUT ACROSS');
  if (!big) return;
  if (solid) { const sh = s.sm.shape(); s.lab(cx, by + bh - 2, `${CORE_NAME[s.sm.kind()]} · ${sh.toUpperCase()}`, sh === 'neutral' ? GREEN : AMBER, 0.5, 1); }
  else if (s.showFired && s.hfired?.end === 'through') s.lab(cx, by + bh - 2, 'BURNED THROUGH TO THE CASE', RED, 0.5, 1);
  else { const sp = s.p.hybrid, n = sp.ports[s.hm.d.ports]; s.lab(cx, by + bh - 2, `${n} PORT${n > 1 ? 'S' : ''} · WEB ${(s.hm.web() * 1000).toFixed(0)} mm`, n > 1 ? AMBER : GREEN, 0.5, 1); }
}

// ------------------------------------------------------------------ act one's pictures
/** The lab while a grain is designed: the egg's ring when it is chosen, and its glint. */
function drawLab(s: GrainScene, g: Gfx) {
  const e = s.eggAt(), t = s.t;
  if (s.eggSel) g.lineStyle(0.8, 0xffcf6b, 0.6 + 0.4 * Math.sin(t * 6)).strokeCircle(e.x, e.y, e.r);
  else if (!s.eggFound && t % 6 < 0.35) { const k = Math.sin(((t % 6) / 0.35) * Math.PI); g.lineStyle(0.4, 0xffffff, 0.8 * k).lineBetween(e.x - 2 * k, e.y - 5, e.x + 2 * k, e.y - 5).lineBetween(e.x, e.y - 5 - 2 * k, e.x, e.y - 5 + 2 * k); }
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
  if (s.fireT > -LEAD && Math.sin(t * 9) > 0) { w.fillStyle(0xff4a34, 1).fillCircle(CELL.lamp[0], CELL.lamp[1], 2.6); if (gl) soft(gl, CELL.lamp[0], CELL.lamp[1], 10, 10, 0xff3020, 0.5); }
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
    if (gl) { soft(gl, xe + 12, y, 60, 30, 0xfff0d0, 0.34 * f); soft(gl, xe + 40, CELL.rail + 8, 80, 7, 0xffd9a0, 0.3 * f); soft(gl, xm, y - R - 2, L * 0.7, 3, 0xffe0b0, 0.25 * f); soft(gl, x0 - 16, y, 9, 20, 0xffd9a0, 0.18 * f); }
    s.hf?.heat(xe + 30, y - 4, 44, 0.9 * f);
  }
  if (smoke > 0) for (let j = 0; j < 64; j++) {
    const ph = (t * 0.33 + j / 64 + (j % 7) * 0.13) % 1, far = xe + 30 + ph * 190, up = ph * ph * (20 + (j % 5) * 9), px = far + Math.sin(j * 3.3) * 6, py = y - up + Math.sin(j * 5.1 + t * 0.6) * (4 + 10 * ph) + (j % 4) * 3;
    const a = (0.16 - 0.1 * ph) * smoke * (done ? 1 : Math.min(1, f * 1.6)); puff(w, px, py, 7 + ph * 17 + (j % 3) * 2, j % 4 ? 0xf2f1ee : 0xd9d7d2, a * 1.5);
    if (gl && lit && j % 8 === 0) soft(gl, px, py, 14, 10, 0xffd9a8, 0.07 * (1 - ph) * f);
  }
}
/** A case splits along its length: the flash (under the HUD), the two halves and seven burning pieces thrown, smoke filling the cell, the wreck left on the stand. A failed bench test. */
function drawBurst(s: GrainScene, w: Gfx, gl: Gfx | undefined, m: { xg: number; xn: number; xm: number; L: number; R: number; xe: number; re: number; rt: number }) {
  const bt = s.boomT, y = CELL.y, x0 = CELL.x0, t = s.t, { xm, L, R, xn } = m, ground = CELL.floor + 5;
  // the scorch on the wall behind, what stays on the stand: the head closure on the load cell, a torn stub of case, the nozzle fallen on the plinth
  for (let j = 0; j < 9; j++) w.fillStyle(0x08080a, 0.07 * clamp(bt / 0.3, 0, 1)).fillEllipse(xm + Math.sin(j * 2.1) * 12, y - 6 + Math.cos(j * 1.7) * 8, 90 - j * 6, 56 - j * 4);
  w.fillStyle(0x596069, 1).fillRect(x0, y - R - 1.8, 3, 2 * R + 3.6); w.fillStyle(0x8f98a4, 1).fillTriangle(x0 + 3, y - R - 1.8, x0 + 13, y - R - 3.4, x0 + 3, y - R + 4).fillTriangle(x0 + 3, y + R + 1.8, x0 + 9, y + R + 2.6, x0 + 3, y + R - 5); w.fillStyle(0x2a2624, 1).fillRect(x0 + 3, y - R + 2, 2.4, 2 * R - 4);
  const nz = fly(xn + 4, y, 46, -18, bt, CELL.rail + 4.4); quad(w, 0x596069, 1, nz.x, nz.y, 0.5 + nz.u * 5, 2 * R + 3.6, 4); quad(w, 0x24262b, 1, nz.x + 3, nz.y - 1, 0.5 + nz.u * 5, 2 * R * 0.7, 9);
  // the two halves of the case, thrown
  const up = fly(xm, y - R * 0.5, -34, -100, bt, ground), dn = fly(xm, y + R * 0.6, 26, -34, bt, CELL.rail + 5);
  for (const [h, spin, a0] of [[up, -5.2, 0.1], [dn, 3.4, -0.06]] as const) { const a = a0 + spin * h.u; quad(w, 0x15171c, 1, h.x, h.y, a, L + 5, 4.4); quad(w, 0x8f98a4, 1, h.x, h.y, a, L + 4, 3.4); quad(w, 0xc4aa78, 1, h.x + Math.sin(a) * 1.1, h.y - Math.cos(a) * 1.1, a, L + 2, 1); quad(w, 0x3a3432, 1, h.x - Math.sin(a) * 0.9, h.y + Math.cos(a) * 0.9, a, L * 0.9, 1.2); }
  // seven burning pieces of propellant, on arcs, with their trails; they burn on where they land
  for (let j = 0; j < 7; j++) {
    const a = 0.35 + j * 0.4, v = 84 + ((j * 37) % 5) * 13, gy = ground + ((j * 3) % 5) * 1.4 - 3;
    for (let q = 5; q >= 0; q--) { const p = fly(xm, y, Math.cos(a) * v, -Math.sin(a) * v * 0.95 - 18, Math.max(0, bt - q * 0.035), gy); if (p.on && q) continue;
      const glow = p.on ? clamp(1 - p.since / 1.8, 0, 1) : 1; if (glow <= 0) { w.fillStyle(0x1a1816, 1).fillCircle(p.x, p.y, 1); continue; }
      w.fillStyle(q ? 0xff8a2a : 0xfff0c0, (q ? 0.5 * (1 - q / 6) : 1) * glow).fillCircle(p.x, p.y, q ? 1.5 - q * 0.15 : 1.5 + 0.4 * Math.sin(t * 40 + j));
      if (!q) { w.fillStyle(0xffa040, 0.6 * glow).fillCircle(p.x, p.y, 2.6); if (gl) soft(gl, p.x, p.y, 9, 7, 0xffb060, 0.5 * glow); if (p.on) for (let z = 0; z < 4; z++) { const ph = (t * 0.7 + z / 4) % 1; w.fillStyle(0xd8d4cc, 0.12 * (1 - ph) * glow).fillCircle(p.x + Math.sin(z * 2 + t) * 2 * ph, p.y - ph * 16, 2 + ph * 4); } }
    }
  }
  // the smoke: out from the motor, filling the cell in a second and a half, then thinning
  const grow = clamp(bt / 1.5, 0, 1), thin = 1 - 0.35 * clamp((bt - 1.6) / 1.6, 0, 1);
  for (let j = 0; j < 90; j++) { const a = j * 2.4, q = (0.25 + ((j * 0.37) % 0.75)) * grow, px = xm + 40 * grow + Math.cos(a) * q * 190, py = y - 6 - grow * 10 + Math.sin(a) * q * 62 + Math.sin(t * 0.5 + j) * 2;
    puff(w, px, py, 11 + grow * 17 + (j % 4) * 2, j % 3 ? 0x56524e : 0x8a857c, (0.07 + 0.15 * grow) * thin); }
  if (bt < 0.3) { const q = 1 - bt / 0.3; w.fillStyle(0xfff4d8, 0.55 * q).fillRect(0, 0, W, H); for (let j = 0; j < 7; j++) w.fillStyle(0xfffaf0, 0.3 * q).fillCircle(xm, y, (16 + bt * 260) * (1 - j / 8)); }
  if (gl && bt < 0.6) soft(gl, xm, y, 150, 90, 0xffe0b0, 0.6 * (1 - bt / 0.6));
}

// ------------------------------------------------------------------ act two's picture
/** The booster's parts along the screen: tank, injector, grain, nozzle. The tank is drawn at two fifths of its length, so the grain keeps its share of the picture. */
function boosterAt(s: GrainScene, pan: number) {
  const sp = s.p.hybrid, d = s.hm.d, R = sp.rg * STAND.kr, Lg = sp.length[d.length] * STAND.k, Lt = (sp.ox[d.ox] / (sp.rhoOx * Math.PI * sp.rg * sp.rg)) * STAND.kt, nz = 14, inj = 3;
  const x1 = STAND.x1 + pan, xg1 = x1 - nz, xg0 = xg1 - Lg, xt1 = xg0 - inj, xt0 = xt1 - Lt;
  return { R, Ro: R + 1.3, Lg, Lt, nz, inj, x1, xg1, xg0, xt1, xt0 };
}
/** Act two's booster on its stand, cut along its length: the carbon tank and its oxidiser, the injector, the grain and its ports, the nozzle; its plume, orange and clear with shock diamonds in it, and little smoke. */
function drawBooster(s: GrainScene, w: Gfx, gl: Gfx | undefined, pan: number) {
  const sp = s.p.hybrid, d = s.hm.d, tr = s.hfired, kr = STAND.kr, y = STAND.y, t = s.t, { R, Ro, Lg, Lt, inj, x1, xg1, xg0, xt1, xt0 } = boosterAt(s, pan);
  const firing = s.phase === 'fire', i = s.fireIdx(), lit = firing && s.fireT >= 0 && s.fireT < tr!.tb;
  const lead = firing && s.fireT < 0, shown = !lead && (firing || s.showFired || s.phase === 'sign') && !!tr, frac = !shown ? 1 : firing ? 1 - (1 - tr!.oxLeft) * clamp(s.fireT / tr!.tb, 0, 1) : tr!.oxLeft, rNow = !shown ? sp.port[d.port] / 2 : tr!.R[firing ? i : tr!.R.length - 1], F = lit ? tr!.F[i] : 0;
  const through = shown && tr!.end === 'through' && (!firing || s.fireT >= tr!.tb);
  // saddles on the rail, the thrust post and its load cell at the head
  for (const cx of [xt0 + Lt * 0.3, xg0 + Lg * 0.5]) { w.fillStyle(0x1d2026, 1).fillRect(cx - 3.4, y + Ro - 0.6, 6.8, STAND.rail - (y + Ro) + 0.6); w.fillStyle(0x3a3f4a, 1).fillRect(cx - 4.6, y + Ro - 0.6, 9.2, 1.2); }
  w.fillStyle(0x234f92, 1).fillRect(xt0 - Ro - 7.4, y - Ro - 2, 4.2, STAND.rail - (y - Ro - 2)); w.fillStyle(0x3f7fd0, 1).fillRect(xt0 - Ro - 7.4, y - Ro - 2, 1.2, STAND.rail - (y - Ro - 2)); w.fillStyle(0xc9ced4, 1).fillRect(xt0 - Ro - 3.2, y - 2.4, 3.2, 4.8);
  // the carbon case: black, wound; a domed head
  w.fillStyle(0x15171b, 1).fillRoundedRect(xt0 - Ro, y - Ro, xg1 - (xt0 - Ro) + 2, 2 * Ro, { tl: Ro, bl: Ro, tr: 0.5, br: 0.5 });
  w.lineStyle(0.3, 0x4e5562, 0.7); for (let x = xt0 - Ro + 5; x < xg1; x += 3.2) w.lineBetween(x, y - Ro + 0.3, x + 1.6, y - R - 0.1);
  w.fillStyle(0x6a7280, 0.9).fillRect(xt0 - Ro + 4, y - Ro + 0.4, xg1 - xt0 + Ro - 5, 0.45);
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
    const sFl = clamp(F / (sp.cf * sp.pLimit * Math.PI * sp.throat * sp.throat / 4), 0, 1.3), Lp = 104 * Math.sqrt(sFl), fl = 0.94 + 0.06 * Math.sin(t * 37) + 0.04 * Math.sin(t * 61), p = gl || w, al = gl ? 0.5 : 0.62;
    w.fillStyle(0xffb050, 0.9).fillTriangle(xg1 + 5, y - rt, xg1 + 5, y + rt, x1, y - re + 0.3).fillTriangle(xg1 + 5, y + rt, x1, y - re + 0.3, x1, y + re - 0.3);
    jet(p, x1, y, Lp * fl, re * 1.08, re * 1.3, 0xe2501a, al * 0.75, 18); jet(p, x1, y, Lp * 0.86 * fl, re * 0.84, re * 0.8, 0xff8f2a, al, 18);
    const pitch = 9 + 5 * sFl; for (let j = 0; j < 8; j++) { const dx = 6 + j * pitch, q = 1 - dx / (Lp * 0.84); if (q <= 0.08) break; w.fillStyle(0x6a2008, 0.5 * q).fillEllipse(x1 + dx - pitch * 0.5, y, pitch * 0.55, re * 1.5 * (0.6 + 0.4 * q)); w.fillStyle(0xffe8a8, 0.9 * q).fillEllipse(x1 + dx, y, (3.4 + 0.5 * Math.sin(t * 50 + j)) * (0.6 + 0.4 * q), re * 1.2 * (0.5 + 0.5 * q)); }
    if (gl) { soft(gl, x1 + 20, y, 54, 22, 0xff9a4a, 0.24 * sFl); soft(gl, x1 + 34, STAND.floor + 3, 70, 6, 0xff9a50, 0.3 * sFl); soft(gl, x1 - 30, y + Ro + 2, 40, 4, 0xffa860, 0.2 * sFl); }
    s.hf?.heat(x1 + 34, y - 3, 40, 0.8 * sFl);
    for (let j = 0; j < 10; j++) { const ph = (t * 0.5 + j / 10 + (j % 5) * 0.11) % 1; w.fillStyle(0xd8d4cc, 0.035 * (1 - ph)).fillCircle(x1 + Lp * 0.8 + ph * 40 + Math.sin(j * 3.3) * 3, y - ph * 12 + Math.sin(j * 5.1) * 3, 4 + ph * 8); }
  }
  if (through) {   // the web gone: flame out through the case's side, then a scorched hole
    const xm = xg0 + Lg * 0.55, bt = s.boomT < 0 ? 9 : s.boomT, live = bt < 1.5;
    w.fillStyle(0x0c0d10, 1).fillTriangle(xm - 4, y - Ro, xm + 4, y - Ro, xm, y - R * 0.3);
    if (live) { const p = gl || w, fl = 0.85 + 0.15 * Math.sin(t * 41), q = 1 - bt / 1.5; p.fillStyle(0xff7a1e, 0.75).fillTriangle(xm - 3.4, y - Ro, xm + 3.4, y - Ro, xm + 7, y - Ro - 34 * fl * q); w.fillStyle(0xfff0c0, 0.95).fillTriangle(xm - 1.6, y - Ro, xm + 1.6, y - Ro, xm + 3.4, y - Ro - 18 * fl * q); if (gl) soft(gl, xm + 3, y - Ro - 10, 26, 22, 0xffa050, 0.4 * q); for (let j = 0; j < 12; j++) { const ph = (t * 0.8 + j / 12) % 1; w.fillStyle(0x4a4744, 0.1 * (1 - ph)).fillCircle(xm + 6 + ph * 16 + Math.sin(j * 3) * 3, y - Ro - 30 * q - ph * 24, 3 + ph * 8); } }
    else w.fillStyle(0x2a2622, 0.7).fillEllipse(xm + 1, y - Ro - 1, 10, 2.4);
  }
}

// ------------------------------------------------------------------ the traces and the read-outs
/** Act one's trace: thrust against time with the envelope, the model's prediction dashed (and, while the burn rate is a guess, how far off it may be, faint), the stand's trace solid; under it the chamber's pressure with the case's limit. */
function traceS(s: GrainScene, g: Gfx, box: Box) {
  const sp = s.p.solid, b = sp.band, [bx, by, bw] = box, x0 = bx + 13, x1 = bx + bw - 3, yT = by + 8, yB = by + 38, pT = by + 43, pB = by + 57, tr = s.showFired ? s.fired : undefined;
  let top = b.hi * 1.25, tEnd = b.end + 0.6; for (const q of tr ? [...s.pred, tr] : s.pred) { if (q.tb + 0.3 > tEnd) tEnd = q.tb + 0.3; for (const f of q.F) if (f > top) top = f; }
  const tMax = clamp(Math.ceil(tEnd), 4, 8);
  const fMax = top * 1.08, pMax = sp.pBurst * 1.06;
  const X = (t: number) => x0 + ((x1 - x0) * Math.min(t, tMax)) / tMax, Y = (f: number) => yB - (yB - yT) * clamp(f / fMax, 0, 1), YP = (p: number) => pB - (pB - pT) * clamp(p / pMax, 0, 1);
  panel(g, box); g.fillStyle(0x10151d, 1).fillRect(x0, yT, x1 - x0, yB - yT).fillRect(x0, pT, x1 - x0, pB - pT);
  // the envelope: the box to stay in, never over its top, over by `end`
  g.fillStyle(0x3fae5a, 0.3).fillRect(X(b.t0), Y(b.hi), X(b.t1) - X(b.t0), Y(b.lo) - Y(b.hi)); g.lineStyle(0.35, 0x7fe08a, 0.9).strokeRect(X(b.t0), Y(b.hi), X(b.t1) - X(b.t0), Y(b.lo) - Y(b.hi));
  dashH(g, x0, x1, Y(b.hi), 0xff7a5c); g.fillStyle(0xff7a5c, 0.22).fillRect(X(b.end), yT, x1 - X(b.end), yB - yT); g.lineStyle(0.35, 0xff7a5c, 0.8).lineBetween(X(b.end), yT, X(b.end), yB); dashH(g, x0, x1, YP(sp.pLimit), 0xff7a5c);
  for (let q = 0; q <= tMax; q++) { g.lineStyle(0.3, 0x5a6a80, 0.8).lineBetween(X(q), pB, X(q), pB + 1.2); s.lab(X(q), pB + 1.4, '' + q, DIM, 0.5, 0); }
  s.lab(bx + 2.5, by + 1.6, 'THRUST, N'); s.lab(x1, by + 1.6, tr ? 'THE STAND’S TRACE (DASHED: THE MODEL)' : s.sm.aKnown ? 'THE MODEL' : 'THE MODEL (FAINT: IF THE GUESS IS OFF)', tr ? WHITE : AMBER, 1, 0);
  s.lab(x0 - 1, Y(b.hi), '' + b.hi, DIM, 1, 0.5); s.lab(x0 - 1, Y(b.lo), '' + b.lo, DIM, 1, 0.5); s.lab((X(b.t0) + X(b.t1)) / 2, Y(b.lo) + 0.7, 'THE ENVELOPE', GREEN, 0.5, 0);
  s.lab(x0 - 1, (pT + pB) / 2, 'MPa', DIM, 1, 0.5); s.lab(x1 - 1, YP(sp.pLimit) - 0.4, `LIMIT ${(sp.pLimit / 1e6).toFixed(0)}`, RED, 1, 1); s.lab(x1, pB + 1.4, 's', DIM, 0, 0);
  const step = 4;
  s.pred.forEach((q, j) => { const mid = s.pred.length === 1 || j === 1; g.lineStyle(mid ? 0.5 : 0.3, 0xffcf6b, mid ? 0.95 : 0.5);
    const n = Math.min(Math.ceil(q.F.length / step), Math.floor(tMax / (step * q.dt)) + 1);
    curve(g, n, (k) => [X(k * step * q.dt), Y(q.F[Math.min(q.F.length - 1, k * step)])], mid ? 3 : 0); curve(g, n, (k) => [X(k * step * q.dt), YP(q.P[Math.min(q.P.length - 1, k * step)])], mid ? 3 : 0);
    if (mid && q.burst >= 0 && !tr) { const bx0 = Math.max(X(q.burst), x0 + 2); g.lineStyle(0.6, 0xff7a5c, 1).lineBetween(bx0, yT + 1, bx0, yB).lineBetween(bx0, pT, bx0, pB); cross(g, bx0, YP(sp.pBurst) + 1, 1.8, 0xff7a5c); s.lab(bx0 + 3, (yT + yB) / 2, 'THE MODEL: THE CASE SPLITS HERE', RED, 0, 0.5); s.lab(bx0 + 3, YP(sp.pBurst) + 1, `${(q.peak / 1e6).toFixed(1)} MPa`, RED, 0, 0.5); } });
  if (tr) { const upto = s.phase === 'fire' ? (s.fireT < 0 ? 0 : Math.min(tr.F.length, s.fireIdx() + 1 + (s.fireT > tr.tb ? 2 : 0))) : tr.F.length, n = Math.min(Math.ceil(upto / 2), Math.floor(tMax / (2 * tr.dt)) + 1), at = (k: number) => Math.min(tr.F.length - 1, k * 2);
    g.lineStyle(0.7, 0xffffff, 1); curve(g, n, (k) => [X(at(k) * tr.dt), Y(tr.F[at(k)])]); g.lineStyle(0.6, 0xffffff, 1); curve(g, n, (k) => [X(at(k) * tr.dt), YP(tr.P[at(k)])]);
    if (tr.burst >= 0 && upto >= tr.F.length - 1) { cross(g, X(tr.burst), YP(tr.peak) + 1.6, 1.8, 0xff7a5c); s.lab(X(tr.burst) + 3, YP(tr.peak) + 1.6, 'THE CASE SPLIT', RED, 0, 0.5); } }
}
/** Act one's read-outs: the weeks, and what the model (or the firing) gives against each limit. */
function calS(s: GrainScene, g: Gfx, box: Box) {
  const sp = s.p.solid, m = s.sm, [bx, by, bw] = box, fired = s.showFired && s.fired && s.phase !== 'fire', tr = fired ? s.fired! : s.pred[s.pred.length > 1 ? 1 : 0], v = fired ? s.firedV! : s.predV!, wk = sp.weeks;
  panel(g, box);
  const now = Math.max(1, m.weeks - (s.phase === 'cure' ? wk.cycle - Math.floor(s.day / 7) : 0)), cx = (i: number) => bx + 27 + i * 5;
  s.lab(bx + 3, by + 2, `WEEK ${now}`, now <= wk.s3 ? GREEN : now <= wk.s2 ? AMBER : RED);
  for (let i = 0; i < wk.budget; i++) g.fillStyle(i < now ? (i < wk.s3 ? 0x7fe08a : i < wk.s2 ? 0xffcf6b : 0xff7a5c) : 0x1c2430, i < now ? 0.95 : 1).fillRect(cx(i), by + 2.4, 4, 3.2);
  for (const q of [wk.s3, wk.s2]) g.lineStyle(0.35, 0xffffff, 0.8).lineBetween(cx(q) - 0.5, by + 1.6, cx(q) - 0.5, by + 9.6);
  s.lab(cx(wk.s3) - 1.4, by + 6.5, `THREE STARS BY WEEK ${wk.s3}`, GREEN, 1, 0); s.lab(cx(wk.s2) - 1.4, by + 6.5, `TWO BY ${wk.s2}`, AMBER, 1, 0);
  const row = (i: number, name: string, val: string, ok: boolean) => { s.lab(bx + 3, by + 12.6 + i * 5.3, name, DIM); s.lab(bx + bw - 3, by + 12.6 + i * 5.3, val, ok ? GREEN : RED, 1, 0); };
  s.lab(bx + 3, by + 12.6, fired ? 'THE FIRING' : m.aKnown ? 'THE MODEL' : 'THE MODEL, ON A GUESSED BURN RATE', fired ? WHITE : AMBER);
  row(1, 'PEAK PRESSURE', `${(tr.peak / 1e6).toFixed(1)} / ${(sp.pLimit / 1e6).toFixed(1)} MPa`, v.peakOk && !v.burst);
  row(2, 'THRUST ACROSS THE BOX', `${Math.round(v.fMin)} to ${Math.round(v.fMax)} N`, v.hiOk && v.loOk);
  row(3, 'BURNT OUT', `${tr.tb.toFixed(1)} / ${sp.band.end} s`, v.endOk);
  row(4, 'IMPULSE', `${Math.round(tr.impulse)} / ${sp.impulse} N·s`, v.impOk);
}
/** Act two's trace, three strips against time: thrust; the chamber's pressure and its limit; the mixture against the best one, lean above it and rich below. */
function traceH(s: GrainScene, g: Gfx, box: Box) {
  const sp = s.p.hybrid, [bx, by, bw] = box, x0 = bx + 13, x1 = bx + bw - 3, yT = by + 7, yB = by + 26, pT = by + 29, pB = by + 40, oT = by + 43, oB = by + 57, tr = s.showFired ? s.hfired : undefined;
  let tEnd = 5, top = 3000; for (const q of tr ? [...s.hpred, tr] : s.hpred) { if (q.tb > tEnd) tEnd = q.tb; for (const f of q.F) if (f > top) top = f; }
  const tMax = Math.ceil((tEnd + 1) / 6) * 6, fMax = top * 1.12, pMax = sp.pLimit * 1.3, oMax = sp.of * 2.4;
  const X = (t: number) => x0 + ((x1 - x0) * Math.min(t, tMax)) / tMax, Y = (f: number) => yB - (yB - yT) * clamp(f / fMax, 0, 1), YP = (p: number) => pB - (pB - pT) * clamp(p / pMax, 0, 1), YO = (o: number) => oB - (oB - oT) * clamp(o / oMax, 0, 1);
  panel(g, box); g.fillStyle(0x10151d, 1).fillRect(x0, yT, x1 - x0, yB - yT).fillRect(x0, pT, x1 - x0, pB - pT).fillRect(x0, oT, x1 - x0, oB - oT);
  dashH(g, x0, x1, YP(sp.pLimit), 0xff7a5c); dashH(g, x0, x1, YO(sp.of), 0x7fe08a, 0.9);
  for (let q = 0; q <= tMax; q += 6) { g.lineStyle(0.3, 0x5a6a80, 0.8).lineBetween(X(q), oB, X(q), oB + 1.2); s.lab(X(q), oB + 1.4, '' + q, DIM, 0.5, 0); }
  s.lab(bx + 2.5, by + 1.4, 'THRUST, kN'); s.lab(x1, by + 1.4, tr ? 'THE STAND’S TRACE (DASHED: THE MODEL)' : s.hm.aKnown ? 'THE MODEL' : 'THE MODEL (FAINT: IF THE GUESS IS OFF)', tr ? WHITE : AMBER, 1, 0);
  for (let f = 2000; f < fMax; f += 2000) { g.lineStyle(0.25, 0x5a6a80, 0.5).lineBetween(x0, Y(f), x1, Y(f)); s.lab(x0 - 1, Y(f), '' + f / 1000, DIM, 1, 0.5); }
  s.lab(x0 - 1, (pT + pB) / 2, 'MPa', DIM, 1, 0.5); s.lab(x1 - 1, YP(sp.pLimit) + 0.5, `LIMIT ${(sp.pLimit / 1e6).toFixed(0)}`, RED, 1, 0);
  s.lab(x0 - 1, (oT + oB) / 2, 'MIX', DIM, 1, 0.5); s.lab(x1 - 1, oT + 0.3, 'LEAN', DIM, 1, 0); s.lab(x1 - 1, YO(sp.of), 'BEST', GREEN, 1, 0.5); s.lab(x1 - 1, oB - 0.3, 'RICH', DIM, 1, 1); s.lab(x1, oB + 1.4, 's', DIM, 0, 0);
  const step = 5;
  s.hpred.forEach((q, j) => { const mid = s.hpred.length === 1 || j === 1; g.lineStyle(mid ? 0.5 : 0.3, 0xffcf6b, mid ? 0.95 : 0.5); const n = Math.ceil(q.F.length / step), at = (k: number) => Math.min(q.F.length - 1, k * step);
    curve(g, n, (k) => [X(at(k) * q.dt), Y(q.F[at(k)])], mid ? 3 : 0); curve(g, n, (k) => [X(at(k) * q.dt), YP(q.P[at(k)])], mid ? 3 : 0); curve(g, n - 1, (k) => [X(k * step * q.dt), YO(q.OF[k * step])], mid ? 3 : 0);
    if (mid && q.end === 'through' && !tr) { const e = q.F.length - 2; cross(g, X(q.tb), Y(q.F[e]), 1.5, 0xff7a5c, 0.6); s.lab(X(q.tb) - 2.5, Y(q.F[e]) + 3.4, 'THE FLAME AT THE CASE', RED, 1, 0.5); }
    if (mid && q.peak > sp.pLimit && !tr) { const ko = q.P.findIndex((p) => p > sp.pLimit); cross(g, X(ko * q.dt) + 1.5, YP(q.peak), 1.4, 0xff7a5c, 0.6); s.lab(X(ko * q.dt) + 5, YP(q.peak) + 0.4, 'OVER THE LIMIT', RED, 0, 0.5); } });
  if (tr) { const upto = s.phase === 'fire' ? (s.fireT < 0 ? 0 : s.fireT >= tr.tb ? tr.F.length : s.fireIdx() + 1) : tr.F.length, n = Math.ceil(upto / 3), at = (k: number) => Math.min(tr.F.length - 1, k * 3);
    g.lineStyle(0.7, 0xffffff, 1); curve(g, n, (k) => [X(at(k) * tr.dt), Y(tr.F[at(k)])]); g.lineStyle(0.6, 0xffffff, 1); curve(g, n, (k) => [X(at(k) * tr.dt), YP(tr.P[at(k)])]); curve(g, Math.max(0, n - 1), (k) => [X(k * 3 * tr.dt), YO(tr.OF[k * 3])]);
    if (tr.end === 'through' && upto >= tr.F.length - 1) { const e = tr.F.length - 2; cross(g, X(tr.tb), Y(tr.F[e]), 1.8, 0xff7a5c); s.lab(X(tr.tb) - 2.5, Y(tr.F[e]) + 3.4, 'THE FLAME AT THE CASE', RED, 1, 0.5); }
    const ko = tr.peak > sp.pLimit ? tr.P.findIndex((p) => p > sp.pLimit) : -1;
    if (ko >= 0 && upto > ko) { const fl = s.phase === 'fire' && Math.sin(s.t * 14) > 0; if (fl) g.lineStyle(0.9, 0xff7a5c, 1).lineBetween(x0, YP(sp.pLimit), x1, YP(sp.pLimit)); cross(g, X(ko * tr.dt) + 1.5, YP(tr.peak), 1.6, 0xff7a5c); s.lab(X(ko * tr.dt) + 5, YP(tr.peak) + 0.4, 'OVER THE LIMIT', RED, 0, 0.5); } }
}
/** A Mach gauge: a bar to the Mach number, a tick where it must get to. */
function gauge(s: GrainScene, g: Gfx, x: number, y: number, wd: number, mach: number) {
  const want = s.p.hybrid.flight.mach, top = want * 1.4, ok = mach >= want;
  g.fillStyle(0x1c2430, 1).fillRect(x, y, wd, 3.2); g.fillStyle(ok ? 0x7fe08a : 0xffcf6b, 1).fillRect(x, y + 0.5, wd * clamp(mach / top, 0, 1), 2.2); g.lineStyle(0.4, 0xffffff, 0.9).lineBetween(x + wd / 1.4, y - 0.9, x + wd / 1.4, y + 4.1);
}
/** While the booster burns: the Mach number the rocket it would push has reached, flown as the firing goes. */
function machBar(s: GrainScene, g: Gfx, box: Box) {
  const [bx, by, bw, bh] = box, tr = s.hfired!, m = s.fireT < 0 ? 0 : tr.M[s.fireT >= tr.tb ? tr.M.length - 1 : s.fireIdx()], want = s.p.hybrid.flight.mach;
  panel(g, box); s.lab(bx + 3, by + bh / 2, 'MACH, IF IT FLEW', WHITE, 0, 0.5); gauge(s, g, bx + 34, by + bh / 2 - 1.6, bw - 62, m);
  s.lab(bx + bw - 3, by + bh / 2, `${m.toFixed(2)} / ${want}`, m >= want ? GREEN : AMBER, 1, 0.5); s.lab(bx + 34 + (bw - 62) / 1.4, by + 0.6, '' + want, DIM, 0.5, 0);
}
/** Act two's read-outs: the launch mass, the firings, and what the model (or the firing) gives. */
function calH(s: GrainScene, g: Gfx, box: Box) {
  const sp = s.p.hybrid, m = s.hm, [bx, by, bw] = box, fired = s.showFired && s.hfired && s.phase !== 'fire', tr = fired ? s.hfired! : s.hpred[s.hpred.length > 1 ? 1 : 0], v = fired ? s.hfiredV! : s.hpredV!;
  panel(g, box);
  const mass = m.launch(), ok = m.light(), mx = bx + 43, mw = bw - 46;
  s.lab(bx + 3, by + 2, `MASS ${mass.toFixed(1)} / ${sp.mass.launch} kg`, ok ? GREEN : RED);
  g.fillStyle(0x1c2430, 1).fillRect(mx, by + 2.4, mw, 3.2); g.fillStyle(ok ? 0x7fe08a : 0xff7a5c, 0.95).fillRect(mx, by + 2.4, mw * clamp(mass / (sp.mass.launch * 1.15), 0, 1), 3.2); g.lineStyle(0.35, 0xffffff, 0.8).lineBetween(mx + mw / 1.15, by + 1.6, mx + mw / 1.15, by + 6.4);
  s.lab(bx + 3, by + 7.2, `FIRINGS ${m.fires}`, m.counted <= sp.stars.fires3 ? GREEN : m.counted <= sp.stars.fires2 ? AMBER : RED); s.lab(bx + bw - 3, by + 7.2, m.aKnown ? `${m.counted} OF ${sp.stars.fires3} FOR THREE STARS` : 'THE FIRST MEASURES, FREE', DIM, 1, 0);
  const row = (i: number, name: string, val: string, good: boolean, col?: string) => { s.lab(bx + 3, by + 12.6 + i * 5.3, name, DIM); s.lab(bx + bw - 3, by + 12.6 + i * 5.3, val, col || (good ? GREEN : RED), 1, 0); };
  s.lab(bx + 3, by + 12.6, fired ? `FIRING ${m.fires}` : m.aKnown ? 'THE MODEL' : 'THE MODEL, ON A GUESSED RATE', fired ? WHITE : AMBER);
  row(1, 'MACH', `${tr.mach.toFixed(2)} / ${sp.flight.mach}`, v.machOk); gauge(s, g, bx + 16, by + 17.9, 44, tr.mach);
  row(2, 'PEAK PRESSURE', `${(tr.peak / 1e6).toFixed(1)} / ${(sp.pLimit / 1e6).toFixed(1)} MPa`, v.peakOk);
  row(3, v.through ? 'WEB' : 'FUEL LEFT', v.through ? 'BURNED THROUGH' : `${Math.round(tr.sliver * 100)} %`, !v.through, v.through ? RED : tr.sliver <= sp.stars.sliver3 ? GREEN : AMBER);
  row(4, 'OXIDISER LEFT', `${Math.round(tr.oxLeft * 100)} %`, true, tr.oxLeft <= sp.stars.ox3 ? GREEN : AMBER);
}

// ------------------------------------------------------------------ the rows, and the casting gauges in their place
const rowsAt = (s: GrainScene, box: Box) => { const n = s.act === 'solid' ? 8 : 7, top = 6; return { y0: box[1] + top, pitch: (box[3] - top - 1) / n, xv: box[0] + 37 }; };
/** Which row a point of the screen is on, and which half of its value: −1 the left (one step down), 1 the right (one up), 0 its name. */
export function rowAt(s: GrainScene, x: number, y: number): [number, number] {
  const L = lay(s); if (!L.rows || s.phase !== 'design') return [-1, 0];
  const [bx, , bw] = L.rows, { y0, pitch, xv } = rowsAt(s, L.rows), i = Math.floor((y - y0) / pitch);
  if (x < bx || x > bx + bw || y < y0 || i >= s.rows().length) return [-1, 0];
  return [i, x < xv ? 0 : x < (xv + bx + bw) / 2 ? -1 : 1];
}
function drawRows(s: GrainScene, g: Gfx, box: Box) {
  const [bx, by, bw] = box, rows = s.rows(), { y0, pitch, xv } = rowsAt(s, box), h = pitch - 0.9;
  panel(g, box); s.lab(bx + 3, by + 1.5, s.act === 'solid' ? 'THE MANDREL AND THE NOZZLE' : 'THE BOOSTER', DIM);
  rows.forEach((r, i) => {
    const y = y0 + i * pitch, sel = s.row === i && !s.eggSel, ym = y + pitch / 2;
    if (r.act) { g.fillStyle(sel ? 0x2f5a3a : 0x1a2620, 0.95).fillRoundedRect(bx + 2, y + 0.4, bw - 4, h, 1.4); if (sel) g.lineStyle(0.4, 0x7fe08a, 1).strokeRoundedRect(bx + 2, y + 0.4, bw - 4, h, 1.4); s.lab(bx + bw / 2, ym, r.name, sel ? WHITE : GREEN, 0.5, 0.5); return; }
    if (sel) g.fillStyle(0x2a3c5a, 0.95).fillRoundedRect(bx + 2, y + 0.4, bw - 4, h, 1.4);
    s.lab(bx + 4, ym, r.name, r.off ? '#5a6678' : sel ? WHITE : DIM, 0, 0.5); s.lab((xv + bx + bw) / 2, ym, r.val, r.off ? '#5a6678' : sel ? AMBER : WHITE, 0.5, 0.5);
    if (!r.off) { const c = sel ? 0xffcf6b : 0x5a6a80, xl = xv + 4, xr = bx + bw - 6; g.fillStyle(sel ? 0x3a4c6a : 0x161d28, 1).fillRoundedRect(xv, y + 0.9, 8, h - 1, 1.2).fillRoundedRect(bx + bw - 10, y + 0.9, 8, h - 1, 1.2); g.fillStyle(c, 1).fillTriangle(xl - 1.8, ym, xl + 1.2, ym - 2, xl + 1.2, ym + 2).fillTriangle(xr + 1.8, ym, xr - 1.2, ym - 2, xr - 1.2, ym + 2); }
  });
}
/** The casting step's gauges, where the rows were. */
function drawCast(s: GrainScene, g: Gfx, box: Box) {
  const [bx, by, bw] = box, c = s.cast!, C = c.c, x0 = bx + 34, bwid = bw - 38, cure = s.phase === 'cure';
  panel(g, box); s.lab(bx + 3, by + 1.8, cure ? 'CURING THE GRAIN' : 'CASTING THE GRAIN', DIM);
  const bar = (i: number, name: string, v: number, col: number, zone?: [number, number, number]) => { const y = by + 9 + i * 10.6; s.lab(bx + 3, y + 2.2, name, WHITE, 0, 0.5); g.fillStyle(0x1c2430, 1).fillRect(x0, y, bwid, 4.4); if (zone) g.fillStyle(zone[2], 0.35).fillRect(x0 + bwid * zone[0], y, bwid * (zone[1] - zone[0]), 4.4); g.fillStyle(col, 1).fillRect(x0, y + 0.8, bwid * clamp(v, 0, 1), 2.8); };
  bar(0, 'BUBBLES', c.gas * (c.poured < 1 ? 1 : 0), c.gas > 0.12 ? 0xff7a5c : 0x7fe08a, [0, 0.12, 0x7fe08a]);
  bar(1, 'POT LIFE', c.pot, c.pot > C.thick ? 0xff7a5c : 0xffcf6b, [C.thick, 1, 0xff7a5c]);
  bar(2, 'POUR RATE', c.rate, c.rate > C.ok ? 0xff7a5c : 0x7fe08a, [0, C.ok, 0x7fe08a]);
  bar(3, 'MOULD', c.poured, 0x8d8a90);
  const y = by + 53, tr = c.trapped;
  s.lab(bx + 3, y, 'VOIDS', WHITE); s.lab(bx + bw - 3, y, tr < C.clean ? 'NONE' : tr < 0.2 ? 'SOME' : 'MANY', tr < C.clean ? GREEN : tr < 0.2 ? AMBER : RED, 1, 0);
  if (cure) { const days = s.p.solid.weeks.cycle * 7; g.fillStyle(0x1c2430, 1).fillRect(bx + 3, y + 11, bw - 6, 3); g.fillStyle(0xffcf6b, 1).fillRect(bx + 3, y + 11, (bw - 6) * clamp(s.day / days, 0, 1), 3); s.lab(bx + bw / 2, y + 5.6, `DAY ${Math.max(1, s.day)} OF ${days}`, AMBER, 0.5, 0); }
  else s.lab(bx + bw / 2, y + 8, s.pouring ? 'POURING' : c.poured > 0 ? 'HOLD SPACE TO POUR ON' : c.gas > 0.12 ? 'WAIT FOR THE BUBBLES' : 'HOLD SPACE TO POUR', s.pouring ? AMBER : c.gas > 0.12 && c.poured <= 0 ? DIM : GREEN, 0.5, 0);
}

// ------------------------------------------------------------------ the turn's four pictures, and the sign-off
function drawStory(s: GrainScene, g: Gfx, w: Gfx, L: Lay) {
  const tx = s.tx; let cap: string, src: string, k: number, i = -1;
  if (s.phase === 'sign') { cap = '7 October 2009: the final ground-based test of Ātea-1, at Air New Zealand’s engineering base in Auckland, the NZ Herald reported.'; src = 'NZ Herald, 8 October 2009 · this stand, and the numbers on it, are the game’s'; k = clamp(Math.min(s.signT, 6.5 - s.signT) / 0.5, 0, 1); }
  else { i = Math.min(TURN.length - 1, Math.floor(s.turnT / TURN_S)); const u = s.turnT - i * TURN_S; [cap, src] = TURN[i]; k = clamp(Math.min(u, TURN_S - u) / 0.4, 0, 1); }
  const tag = (t: Phaser.GameObjects.Text, str: string, x: number, y: number, ax: number, ay: number) => { t.setText(str).setPosition(x, y).setAlpha(k).setVisible(true); g.lineStyle(0.5, 0xffffff, 0.85 * k).lineBetween(x, y + 0.6, ax, ay); g.fillStyle(0xffffff, k).fillCircle(ax, ay, 0.9); };
  if (L.view === 2) {   // the booster on its stand, cut away: the tank and the grain named
    if (!s.x3) drawBooster(s, w, s.glow, L.pan);
    if (i >= 0) { const q = s.x3 ? s.x3.parts() : (() => { const b = boosterAt(s, L.pan); return { ox: [(b.xt0 + b.xt1) / 2, STAND.y - b.R * 0.4], fuel: [(b.xg0 + b.xg1) / 2, STAND.y - b.R * 0.62] }; })();
      tag(tx.tagA, 'OXIDISER', q.ox[0] - 6, 30, q.ox[0], q.ox[1]); tag(tx.tagB, 'FUEL', q.fuel[0] + 8, 30, q.fuel[0], q.fuel[1]); }
  } else if (i === 1) {   // the bar, and beside it a ghost of a stack that stands for 197 kg
    const [x, y, wd, h] = SAFE.stack, bar = s.x3 ? s.x3.bar() : [(SAFE.bar[0] + SAFE.bar[1]) / 2, SAFE.bar[2] - 2], rows = 9, bh = h / rows;
    g.fillStyle(0x0a0e14, 0.5 * k).fillRoundedRect(x - 4, y - 14, wd + 8, h + 20, 3);
    for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) { const bx = x + (r % 2 ? 6 : 0) + c * (wd / 2 - 1), by = y + r * bh; g.fillStyle(0x8d8a90, 0.3 * k).fillRoundedRect(bx, by + 0.7, wd / 2 - 5, bh - 1.4, (bh - 1.4) / 2); g.lineStyle(0.4, 0xdcd9e0, 0.75 * k).strokeRoundedRect(bx, by + 0.7, wd / 2 - 5, bh - 1.4, (bh - 1.4) / 2); }
    tx.big.setText('197 kg').setPosition(x + wd / 2, y - 7).setAlpha(k).setVisible(true);
    tag(tx.tagA, 'THE BAR', bar[0], bar[1] - 22, bar[0], bar[1] - 4);
  }
  g.fillStyle(INK, 0.8).fillRect(0, 130, W, H - 130);
  tx.cap.setText(cap).setAlpha(k).setVisible(true); tx.src.setText(src).setAlpha(k).setVisible(true).setY(tx.cap.y + tx.cap.height + 2);
}

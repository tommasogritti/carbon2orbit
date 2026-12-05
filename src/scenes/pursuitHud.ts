// The pursuit's instruments, drawn with the Canvas 2D API at 1280 × 720 on any canvas: the relative-motion plot (the
// target's frame: along its track across, up away from the Earth), the clock, the propellant and the numbers. In SD
// graphics the plot is the whole picture (Pursuit.ts draws this into a texture); in XG it is an instrument over the 3D
// picture (pursuit3d.ts).
import { Pursuit, Guide, range, rate, speed, CAM, KOS, ZONE, HOLD, BOX, HOLD_H, DEADLINE, REAL_H, BUDGET, ORBIT, HOUR } from '../pursuitSim';

export const DIM = 'rgba(205,216,240,.75)', WH = 'rgba(255,255,255,.96)', GR = '#7fe08a', AM = '#ffcf6b', OR = '#ff9b4a', RD = '#ff5d5d', BL = '#7fb4ff', GOLD = '#f2c063';
type C = CanvasRenderingContext2D;
const F = (px: number, w = 600) => `${w} ${px}px "Chakra Petch", system-ui, sans-serif`;
export function txt(c: C, str: string, x: number, y: number, px: number, col: string, al: CanvasTextAlign = 'left', w = 600, sp = 0, shadow = true) {
  c.font = F(px, w); c.textAlign = al; (c as any).letterSpacing = sp + 'px'; if (shadow) { c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = 6; } c.fillStyle = col;
  str.split('\n').forEach((ln, i) => c.fillText(ln, x, y + i * px * 1.3)); c.shadowBlur = 0; (c as any).letterSpacing = '0px';
}
export function plate(c: C, x: number, y: number, w: number, h: number, a = 0.78) { c.fillStyle = `rgba(4,8,18,${a})`; c.beginPath(); (c as any).roundRect(x, y, w, h, 8); c.fill(); c.strokeStyle = 'rgba(160,178,214,.18)'; c.lineWidth = 1; c.stroke(); c.fillStyle = 'rgba(200,214,240,.14)'; c.fillRect(x + 8, y + 0.5, w - 16, 1); }
const km = (m: number) => (m >= 100e3 ? `${(m / 1000).toFixed(0)} km` : m >= 10e3 ? `${(m / 1000).toFixed(1)} km` : m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${m.toFixed(0)} m`);
const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const nice = (v: number) => { const e = Math.pow(10, Math.floor(Math.log10(v))), f = v / e; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * e; };

/** What the plot keeps from frame to frame: its scale (metres per pixel, eased) and how much it stretches the height. */
export interface PlotView { mpp: number; ex: number }
export const plotView = (): PlotView => ({ mpp: 0, ex: 1 });

/** What the scene says, beside the simulation, for the instruments. */
export interface HudState {
  g: Pursuit; t: number; title: string; name: string; role: string; call: string; callT: number; flash: number; between: number;
  /** XG: the 3D camera's own view, for the words over it. */
  view?: 'chase' | 'argus' | 'hold';
}

/** The objective for the phase, and whether it is an alarm. */
export function objective(g: Pursuit): [string, string] {
  if (g.alert) return [g.act === 1 ? 'TARGET MANEUVER DETECTED · SPACE: REPORT TO SPACE SAFARI' : 'TARGET MANEUVERING AWAY · SPACE: REPORT TO SPACE SAFARI', RD];
  switch (g.phase) {
    case 'chase1': return [range(g.rel) < CAM * 3 ? 'MATCH THE TARGET’S MOTION · IMAGE IT INSIDE 2 km' : 'CLOSE ON THE TARGET', AM];
    case 'track': return ['IMAGE 1 TAKEN · KEEP TRACKING THE TARGET', GR];
    case 'chase2': return ['THE TARGET HAS MOVED · CHASE IT DOWN AND IMAGE IT AGAIN', AM];
    case 'exit': return ['IMAGES TAKEN · OPEN THE RANGE PAST 10 km TO LEAVE THE MISSION ZONE', AM];
    case 'between': return ['SCENARIO 3 · HOLDING CLOSE', GOLD];
    case 'approach': return ['MOVE TO THE HOLD POINT, 250 m BEHIND THE SPACECRAFT', AM];
    case 'hold': return [`HOLD POSITION · ${hhmm((g.t2 - g.holdStart) / HOUR)} OF ${HOLD_H} h`, GR];
    case 'away': return ['TARGET REPORTED · TRACKING IT AWAY', GR];
    default: return ['', WH];
  }
}

/** The relative-motion plot in a box: the target at a fixed point, Pioneer, its trail, where it will coast, the zones. */
export function drawPlot(c: C, g: Pursuit, v: PlotView, bx: number, by: number, bw: number, bh: number, t: number, big: boolean) {
  const s = g.rel, d = range(s), span = g.act === 2 ? ORBIT * 1.2 : d > 60e3 ? ORBIT * 4 : ORBIT * 1.6, path = g.ahead(span, big ? 160 : 110);
  // the scale: enough to show Pioneer and the first stretch of its path, eased in log space
  let ext = Math.max(d * 1.15, g.act === 2 ? 420 : 1600);
  for (let i = 0; i < path.length / 3; i++) ext = Math.max(ext, Math.abs(path[i][0]) * 1.05);
  const want = ext / (bw * 0.62); v.mpp = v.mpp ? Math.exp(Math.log(v.mpp) + (Math.log(want) - Math.log(v.mpp)) * 0.08) : want;
  const exW = Math.min(5, Math.max(1, (v.mpp * bw) / 60e3)); v.ex += (exW - v.ex) * 0.08; const ex = v.ex;
  const ox = bx + bw * 0.72, oy = by + bh * 0.48, X = (a: number) => ox + a / v.mpp, Y = (r: number) => oy - (r * ex) / v.mpp;
  c.save(); c.beginPath(); c.rect(bx, by, bw, bh); c.clip();
  // the grid: rings at round distances, the target's track and its local vertical
  const step = nice(v.mpp * bw * 0.16);
  c.strokeStyle = 'rgba(140,170,230,.13)'; c.lineWidth = 1; for (let k = 1; k <= 8; k++) { const rr = (k * step) / v.mpp; c.beginPath(); c.ellipse(ox, oy, rr, rr * ex, 0, 0, 7); c.stroke(); if (k <= 4) txt(c, km(k * step), ox + rr * 0.7071 + 4, oy - rr * ex * 0.7071 - 4, big ? 11 : 9, 'rgba(160,185,235,.5)', 'left', 600, 0.5, false); }
  c.strokeStyle = 'rgba(140,170,230,.3)'; c.setLineDash([2, 6]); c.beginPath(); c.moveTo(bx, oy); c.lineTo(bx + bw, oy); c.moveTo(ox, by); c.lineTo(ox, by + bh); c.stroke(); c.setLineDash([]);
  // the zones: keep-out sphere, the camera's reach, the hold box
  const ring = (rad: number, col: string, dash: number[], fill?: string) => { const rr = rad / v.mpp; if (rr < 2.5) return; c.strokeStyle = col; c.lineWidth = 1.3; c.setLineDash(dash); c.beginPath(); c.ellipse(ox, oy, rr, rr * ex, 0, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } c.stroke(); c.setLineDash([]); };
  ring(KOS, 'rgba(255,93,93,.85)', [4, 3], 'rgba(255,60,60,.08)');
  if (g.chasing) ring(CAM, g.canImage ? 'rgba(127,224,138,.9)' : 'rgba(127,224,138,.45)', [6, 5]);
  if (g.phase === 'exit') ring(ZONE, 'rgba(255,207,107,.6)', [8, 6]);
  if (g.act === 2) { const x0 = X(HOLD.a - BOX.a), x1 = X(HOLD.a + BOX.a), y0 = Y(HOLD.r + BOX.r), y1 = Y(HOLD.r - BOX.r), inn = g.inBoxNow(); c.fillStyle = inn ? 'rgba(127,224,138,.1)' : 'rgba(255,207,107,.08)'; c.fillRect(x0, y0, x1 - x0, y1 - y0); c.strokeStyle = inn ? GR : AM; c.lineWidth = 1.4; c.strokeRect(x0, y0, x1 - x0, y1 - y0); txt(c, 'HOLD', x0 + 4, y0 - 6, big ? 11 : 9, inn ? GR : AM, 'left', 700, 1, false); }
  // the trail, and the path ahead if nothing is fired
  c.lineWidth = 1.6; for (let i = 1; i < g.trail.length; i++) { const p = g.trail[i - 1], q = g.trail[i]; c.strokeStyle = `rgba(127,180,255,${(0.1 + 0.6 * (i / g.trail.length)).toFixed(3)})`; c.beginPath(); c.moveTo(X(p[0]), Y(p[1])); c.lineTo(X(q[0]), Y(q[1])); c.stroke(); }
  c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.4; c.setLineDash([3, 4]); c.beginPath(); path.forEach((p, i) => (i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1])))); c.stroke(); c.setLineDash([]);
  const cl = g.closest(span); if (g.chasing || g.act === 2) { const k = Math.round((cl.at / span) * (path.length - 1)), p = path[Math.min(path.length - 1, k)]; c.strokeStyle = cl.d < CAM ? GR : 'rgba(255,255,255,.7)'; c.lineWidth = 1.4; c.beginPath(); c.arc(X(p[0]), Y(p[1]), 5, 0, 7); c.stroke(); }
  // where the images were taken
  // the target and Pioneer
  c.fillStyle = AM; c.beginPath(); c.moveTo(ox, oy - 7); c.lineTo(ox + 7, oy); c.lineTo(ox, oy + 7); c.lineTo(ox - 7, oy); c.closePath(); c.fill(); c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 1; c.stroke();
  const px = X(s.a), py = Y(s.r), inView = px > bx - 20 && px < bx + bw + 20 && py > by - 20 && py < by + bh + 20;
  if (g.burning) { c.fillStyle = 'rgba(255,179,71,.85)'; c.beginPath(); c.arc(px, py, 9 + Math.random() * 3, 0, 7); c.fill(); }
  c.fillStyle = GOLD; c.beginPath(); c.arc(px, py, 6, 0, 7); c.fill(); c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 1.2; c.stroke();
  c.restore();
  if (!inView) { const ax = Math.max(bx + 14, Math.min(bx + bw - 14, px)), ay = Math.max(by + 14, Math.min(by + bh - 14, py)); c.fillStyle = GOLD; c.beginPath(); c.arc(ax, ay, 5, 0, 7); c.fill(); }
  // labels: which way is which
  txt(c, 'FLIGHT →', bx + bw - 12, oy - 8, big ? 12 : 11, DIM, 'right', 700, 1.5, false);
  txt(c, '↓ EARTH', ox + 8, by + bh - 10, big ? 12 : 11, DIM, 'left', 700, 1.5, false);
  txt(c, 'TARGET', ox + 10, oy + 18, big ? 12 : 11, AM, 'left', 700, 1, false);
  { const close = Math.hypot(px - ox, py - oy) < 44, lx = close ? px - 84 : px - 30, ly = close ? py + 24 : py - 12;   // kept clear of the target's label
    txt(c, 'PIONEER', Math.max(bx + 8, Math.min(bx + bw - 80, lx)), Math.max(by + 18, Math.min(by + bh - 8, ly)), big ? 12 : 11, GOLD, 'left', 700, 1, false); }
  if (ex > 1.2) txt(c, `HEIGHT ×${ex.toFixed(0)}`, bx + 12, by + bh - 10, 11, DIM, 'left', 700, 1, false);
}

/** The readouts, the clock and the propellant, in a column at x. */
export function drawReadouts(c: C, g: Pursuit, x: number, y: number, w: number) {
  const s = g.rel, d = range(s), rows: [string, string, string?][] = [];
  if (g.act === 1) {
    rows.push(['RANGE', km(d)], ['RANGE RATE', `${rate(s) >= 0 ? '+' : '−'}${Math.abs(rate(s)).toFixed(2)} m/s`], ['RELATIVE SPEED', `${speed(s).toFixed(2)} m/s`, speed(s) < 1.2 && d < CAM * 1.5 ? GR : undefined]);
    const cl = g.closest(d > 60e3 ? ORBIT * 4 : ORBIT * 1.6); rows.push([d > 60e3 ? 'CLOSEST, NEXT 4 ORBITS' : 'CLOSEST, NEXT 1.6 ORBITS', `${km(cl.d)} in ${(cl.at / HOUR).toFixed(1)} h`, cl.d < CAM ? GR : undefined]);
    rows.push(['IMAGES', `${g.imgs.length} of 2`]);
  } else {
    rows.push(['RANGE', km(d)], ['FROM HOLD POINT', `${(s.a - HOLD.a).toFixed(0)} m along · ${(s.r - HOLD.r).toFixed(0)} m up`, g.inBoxNow() ? GR : AM], ['RELATIVE SPEED', `${(speed(s) * 1000).toFixed(0)} mm/s`]);
    rows.push(['IN THE BOX', g.boxT > 0 ? `${(g.share() * 100).toFixed(0)} %` : '—', g.share() >= 0.9 || !g.boxT ? undefined : OR], ['PUFFS', `${g.puffs}`]);
  }
  plate(c, x, y, w, 50 + rows.length * 38 + 92);
  txt(c, g.act === 1 ? 'RELATIVE NAVIGATION' : 'STATION KEEPING', x + 14, y + 22, 11, DIM, 'left', 700, 1.5);
  rows.forEach(([l, v, col], i) => { txt(c, l, x + 14, y + 48 + i * 38, 11, DIM, 'left', 700, 1); txt(c, v, x + 14, y + 66 + i * 38, 16, col || WH, 'left', 700); });
  // the clock and the tank
  const yb = y + 50 + rows.length * 38 + 8, bw = w - 28;
  if (g.act === 1) {
    const h = g.hours; txt(c, 'SINCE TASKING', x + 14, yb + 4, 11, DIM, 'left', 700, 1); txt(c, `${hhmm(h)} h`, x + w - 14, yb + 4, 14, h > REAL_H ? OR : WH, 'right', 700);
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x + 14, yb + 12, bw, 7); c.fillStyle = h > REAL_H ? OR : AM; c.fillRect(x + 14, yb + 12, bw * Math.min(1, h / DEADLINE), 7);
    const rx = x + 14 + bw * (REAL_H / DEADLINE); c.fillStyle = GR; c.fillRect(rx - 1, yb + 9, 2, 13); txt(c, `ROCKET LAB · ${REAL_H} h`, rx + 4, yb + 34, 11, GR, 'right', 700, 0.5); txt(c, `GAME DEADLINE ${DEADLINE} h`, x + 14, yb + 34, 11, DIM, 'left', 700, 0.5);
    const left = Math.max(0, 1 - g.used / BUDGET); txt(c, 'PROPELLANT', x + 14, yb + 56, 11, DIM, 'left', 700, 1); txt(c, `Δv ${(BUDGET - g.used).toFixed(1)} m/s`, x + w - 14, yb + 56, 13, left < 0.15 ? OR : WH, 'right', 700);
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x + 14, yb + 64, bw, 7); c.fillStyle = left < 0.15 ? OR : BL; c.fillRect(x + 14, yb + 64, bw * left, 7);
  } else {
    const held = g.holdStart < 0 ? 0 : Math.min(HOLD_H, (g.t2 - g.holdStart) / HOUR); txt(c, 'HOLD', x + 14, yb + 4, 11, DIM, 'left', 700, 1); txt(c, `${hhmm(held)} of ${HOLD_H} h`, x + w - 14, yb + 4, 14, WH, 'right', 700);
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x + 14, yb + 12, bw, 7); c.fillStyle = GR; c.fillRect(x + 14, yb + 12, bw * (held / HOLD_H), 7);
    txt(c, 'COLD GAS', x + 14, yb + 56, 11, DIM, 'left', 700, 1); txt(c, `${(g.gas * 100).toFixed(0)} %`, x + w - 14, yb + 56, 13, g.gas < 0.15 ? OR : WH, 'right', 700);
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x + 14, yb + 64, bw, 7); c.fillStyle = g.gas < 0.15 ? OR : BL; c.fillRect(x + 14, yb + 64, bw * g.gas, 7);
  }
}

/** The words across the top and bottom: the level, who is flying, what to do now, what was just said. */
export function drawHeader(c: C, h: HudState) {
  const g = h.g, [obj, col] = objective(g);
  txt(c, h.title.toUpperCase() + (g.act === 1 ? ' · SCENARIO 2: AN EVASIVE TARGET' : ' · SCENARIO 3: HOLDING CLOSE'), 40, 46, 13, DIM, 'left', 700, 2);
  { const gr = c.createLinearGradient(340, 0, 940, 0); gr.addColorStop(0, 'rgba(2,5,12,0)'); gr.addColorStop(0.2, 'rgba(2,5,12,.5)'); gr.addColorStop(0.8, 'rgba(2,5,12,.5)'); gr.addColorStop(1, 'rgba(2,5,12,0)'); c.fillStyle = gr; c.fillRect(340, 62, 600, 60); }
  const blink = g.alert ? 0.55 + 0.45 * Math.sin(h.t * 9) : 1; c.globalAlpha = blink; txt(c, obj, 640, 84, 22, col, 'center', 700, 1.5); c.globalAlpha = 1;
  if (g.canImage) txt(c, 'IN CAMERA RANGE · SPACE: TAKE THE IMAGE', 640, 112, 15, GR, 'center', 700, 1.5);
  else if (g.chasing && range(g.rel) < CAM * 1.5) txt(c, speed(g.rel) >= 1.2 ? 'TOO FAST FOR A SHARP IMAGE · MATCH THE TARGET’S MOTION' : range(g.rel) <= KOS ? 'INSIDE THE KEEP-OUT SPHERE · BACK OFF' : '', 640, 112, 14, OR, 'center', 700, 1);
  if (h.t < 7) { const a = Math.min(1, h.t * 3) * Math.min(1, (7 - h.t) * 1.5); c.globalAlpha = a; txt(c, h.name.toUpperCase(), 40, 74, 14, WH, 'left', 700, 1.5); txt(c, h.role, 40, 92, 12, AM, 'left', 600, 0.5); c.globalAlpha = 1; }
  const ca = Math.min(1, Math.max(0, (7 - (h.t - h.callT)) * 1.2)); if (ca > 0) { c.globalAlpha = ca; txt(c, h.call, 640, 690, 16, AM, 'center', 600, 0.4); c.globalAlpha = 1; }
}

/** A key cap with an arrow, lit when the guide wants it held. */
function cap(c: C, x: number, y: number, s: number, glyph: string, on: number) {
  c.fillStyle = on ? `rgba(255,190,80,${(0.55 + 0.4 * on).toFixed(2)})` : 'rgba(20,28,46,.85)'; c.beginPath(); (c as any).roundRect(x, y, s, s, 6); c.fill();
  c.strokeStyle = on ? 'rgba(255,230,170,.9)' : 'rgba(160,178,214,.3)'; c.lineWidth = 1.2; c.stroke();
  txt(c, glyph, x + s / 2, y + s * 0.7, s * 0.55, on ? '#1a1206' : 'rgba(205,216,240,.45)', 'center', 700, 0, false);
}
const LEG: Record<string, [string, string]> = {
  drift: ['THE LONG CHASE', 'Lower is faster: drop below the target to catch it up'],
  brake: ['SLOWING DOWN', 'Two burns that stop you 8 km behind it'],
  close: ['THE LAST KILOMETRES', 'Two burns that stop you 900 m behind it'],
  exit: ['LEAVING THE ZONE', 'Higher is slower: climb, and it pulls away ahead'],
  track: ['KEEPING TRACK', 'Stay with it: it may move at any moment'],
};
/**
 * The burn guide (act one): the arrows to hold now, lit on a little keypad, and what is left of the burn; or coast, with
 * how long until the next one; or Space, when there is a picture to take or a move to report.
 */
export function drawGuide(c: C, gd: Guide, x: number, y: number, w: number, t: number) {
  const g = gd.g; if (g.act !== 1 || gd.stage === 'none' || g.over) return;
  const h = 104, [leg, why] = LEG[g.phase === 'exit' ? 'exit' : g.phase === 'track' ? 'track' : gd.leg]; plate(c, x, y, w, h);
  txt(c, `BURN GUIDE · ${leg}`, x + 14, y + 20, 11, DIM, 'left', 700, 1.2);
  const k = gd.keys(), pulse = 0.6 + 0.4 * Math.sin(t * 8), S = 26, kx = x + 14, ky = y + 30;
  cap(c, kx + S + 4, ky, S, '↑', k.ur > 0 ? pulse : 0);
  cap(c, kx, ky + S + 4, S, '←', k.ua < 0 ? pulse : 0); cap(c, kx + S + 4, ky + S + 4, S, '↓', k.ur < 0 ? pulse : 0); cap(c, kx + 2 * (S + 4), ky + S + 4, S, '→', k.ua > 0 ? pulse : 0);
  const tx = kx + 3 * (S + 4) + 12, tw = x + w - 14 - tx, big = Math.hypot(gd.dv.r, gd.dv.a);
  const hrs = (s: number) => (s >= 2 * HOUR ? `${(s / HOUR).toFixed(0)} h` : `${Math.max(1, Math.round(s / 60))} min`);
  if (gd.stage === 'image' || gd.stage === 'report') {
    const rep = gd.stage === 'report'; c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 9);
    txt(c, 'PRESS SPACE', tx, ky + 18, 18, rep ? RD : GR, 'left', 700, 1.5); c.globalAlpha = 1;
    txt(c, rep ? 'to report the target’s move' : 'to take the image', tx, ky + 40, 14, WH, 'left', 600);
  } else if (gd.stage === 'burn' || gd.stage === 'stop') {
    txt(c, gd.stage === 'stop' ? 'HOLD: MATCH ITS MOTION' : 'HOLD TO BURN', tx, ky + 14, 14, AM, 'left', 700, 1);
    txt(c, `${big.toFixed(2)} m/s to go`, tx, ky + 34, 14, WH, 'left', 700);
    const f = gd.total > 0 ? Math.max(0, Math.min(1, 1 - big / gd.total)) : 0;
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(tx, ky + 43, tw, 7); c.fillStyle = AM; c.fillRect(tx, ky + 43, tw * f, 7);
  } else {
    txt(c, g.burning ? 'LET GO: COAST' : 'COAST', tx, ky + 14, 14, g.burning ? OR : GR, 'left', 700, 1);
    txt(c, g.phase === 'exit' ? 'until the range passes 10 km' : g.phase === 'track' ? 'and keep it in sight' : gd.left > 0 ? `next burn in about ${hrs(Math.max(0, gd.leg === 'drift' ? gd.left - ORBIT * 1.5 : gd.left))}` : 'nearly there', tx, ky + 34, 13, WH, 'left', 600);
    if (gd.warp) txt(c, '» time runs fast', tx, ky + 52, 12, DIM, 'left', 700, 0.5);
  }
  txt(c, why, x + 14, y + h - 9, 11, 'rgba(205,216,240,.62)', 'left', 600, 0.2);
}

// The holiday special in orbit (docs/research/christmas-special.md): while the kick stage hands out the presents, Father
// Christmas goes by on his sleigh, each present falls away on the orbit picture and glows as it comes into the air, and
// at the end a "gift cam" follows them all down through re-entry to their parachutes. All of it is drawn with the plain
// canvas 2D API, so the same drawing serves the 2D scene (on a canvas texture over it) and XG (on the 3D view's console
// canvas). A view is given in the context's own coordinates; `k` is how big one unit of the art is in them.
import { snd } from './audio';
import { wrapOf } from './xmas';

type C = CanvasRenderingContext2D;
/** Where to draw: the context's width and height, art scale, the Earth on the orbit picture, and the radius an altitude (km) is drawn at. */
export interface OrbitView { w: number; h: number; k: number; earth: [number, number, number]; rd: (km: number) => number }
interface Fall { name: string; box: string; rib: string; t0: number; th0: number; km0: number; landed: boolean }
/** Where a present let go off the commanded line ends up: the gift cam says so. */
const ROOF = ' · on the roof';

const SLOTS = [0.1, 0.42, 0.26, 0.58, 0.74, 0.9], HZ = 0.4; // where across the frame each present comes down; the horizon, down the frame // where across the frame each present comes down
const SANTA_S = 9, FALL_S = 4.2, CAM_S = 7.4, FALL_CAM = 3.4, WORDS = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT'];
const ease = (u: number) => u * u * (3 - 2 * u), clamp01 = (u: number) => Math.max(0, Math.min(1, u)), sstep = (a: number, b: number, x: number) => ease(clamp01((x - a) / (b - a)));
const rnd = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

export class XmasOrbit {
  t = 0; santa = -1; cam = -1; dir = 1; falls: Fall[] = []; chutes = 0; rushed: boolean[] = [];
  constructor(public names: string[]) {}
  /** A present has left the stage: where it was on the orbit picture (angle, km up). */
  release(i: number, th: number, km: number, rushed = false) { this.rushed[i] = rushed; const [box, rib] = wrapOf(this.names[i]); this.falls.push({ name: this.names[i], box, rib, t0: this.t, th0: th, km0: km, landed: false }); }
  startSanta() { this.santa = this.t; }
  waved = -1;
  /** The player waved: Father Christmas loops the loop, calls out and showers stars. True if he was there to see it. */
  wave() { const u = (this.t - this.santa) / SANTA_S; if (this.santa < 0 || u < 0.08 || u > 0.85 || this.waved >= 0) return false; this.waved = this.t; return true; }
  startCam() { if (this.cam < 0) this.cam = this.t; }
  get camLive() { return this.cam >= 0 && !this.camDone(); }
  /** Cut the gift cam short (the player pressed to skip, two seconds in). */
  skipCam() { if (this.camLive && this.t - this.cam > 2) this.cam = this.t - CAM_S; }
  camDone() { return this.cam >= 0 && this.t - this.cam >= CAM_S; }
  /** Father Christmas or a falling present still on the orbit picture: the gift cam waits for them. */
  get skyBusy() { return (this.santa >= 0 && this.t - this.santa < SANTA_S) || this.falls.some((f) => this.t - f.t0 < FALL_S + 0.2); }
  step(dt: number) {
    this.t += dt;
    if (this.cam >= 0) { const n = this.names.length, c = this.t - this.cam; for (let i = this.chutes; i < n; i++) if (c > camStart(i, n) + FALL_CAM * 0.86) { this.chutes = i + 1; snd.click(); } }
  }

  /** Father Christmas going over, and the presents falling away on the orbit picture. */
  drawSky(c: C, v: OrbitView) {
    const [cx, cy, R] = v.earth, k = v.k;
    for (const f of this.falls) {
      const u = (this.t - f.t0) / FALL_S; if (u > 1.12) continue;
      const pos = (uu: number) => { const e = Math.pow(clamp01(uu), 1.5), km = f.km0 * (1 - e), th = f.th0 + this.dir * 1.25 * uu, r = v.rd(km); return [cx + Math.sin(th) * r, cy - Math.cos(th) * r, km]; };
      const [x, y, km] = pos(u), [x0, y0] = pos(u - 0.02), heat = u < 1 ? sstep(110, 60, km) * (1 - sstep(0.9, 1, u)) : 0;
      if (heat > 0.01) plasma(c, x, y, x - x0, y - y0, heat, k * 0.7);
      if (u < 1) gift(c, x, y, k * 4.2 * (1 - 0.4 * u), f.box, f.rib, u * 6);
      else { const a = 1 - (u - 1) / 0.12; c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a; glowDot(c, x, y, k * 4 * (1.6 - a), '255,230,170'); c.restore(); }
    }
    if (this.santa >= 0) {
      const u = (this.t - this.santa) / SANTA_S, wv = this.waved >= 0 ? clamp01((this.t - this.waved) / 1.6) : 0, lp = Math.sin(wv * Math.PI * 2) * (wv > 0 && wv < 1 ? 1 : 0);
      const x = v.w * (-0.3 + 1.6 * u) - (wv > 0 && wv < 1 ? Math.sin(wv * Math.PI * 2) * v.w * 0.05 : 0), y = v.h * ((v.k > 1 ? 0.27 : 0.34) + 0.03 * Math.sin(u * 9)) + (wv > 0 && wv < 1 ? (1 - Math.cos(wv * Math.PI * 2)) * v.h * 0.07 : 0); // the loop dips, clear of the captions above
      if (u < 1) {
        if (this.waved >= 0) { // a shower of stars where he looped, and his greeting
          const st = this.t - this.waved; c.save(); c.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 40; i++) { const r = rnd(i + 7), a = r() * 6.28, d = st * (20 + r() * 60) * k, al = Math.max(0, 1 - st / 2.2); c.globalAlpha = al; glowDot(c, x + Math.cos(a) * d, y + Math.sin(a) * d + st * st * 8 * k, k * (1 + r() * 1.5), ['255,90,90', '120,255,140', '255,220,120', '140,190,255'][i % 4]); }
          c.restore(); label(c, 'HO HO HO! MERRY CHRISTMAS!', x + 10 * k, y + 22 * k, k * 5, Math.min(1, st * 3) * (1 - sstep(2.6, 3.2, st)), '#ffe98a', 'center');
          label(c, '…baa.', x + 10 * k, y + 29 * k, k * 3.6, sstep(0.9, 1.1, st) * (1 - sstep(2.6, 3.2, st)), '#cfd6ea', 'center'); // the fifth reindeer
        }
        c.save(); c.translate(x, y); c.rotate(-lp * 0.5); sleigh(c, 0, 0, k * 0.8, this.t, true); c.restore();
      }
    }
  }

  private bd?: { key: string; cv: HTMLCanvasElement };
  /** The gift cam's still backdrop (space, the night side with its towns, the line of the air), drawn once at the context's resolution. */
  private backdrop(w: number, h: number, k: number, px: number) {
    const key = `${w}|${h}|${k}|${px}`; if (this.bd?.key === key) return this.bd.cv;
    const cv = document.createElement('canvas'); cv.width = Math.ceil(w * px); cv.height = Math.ceil(h * px);
    const c = cv.getContext('2d')!, r = rnd(5); c.setTransform(px, 0, 0, px, 0, 0);
    const sky = c.createLinearGradient(0, 0, 0, h * 0.6); sky.addColorStop(0, '#010309'); sky.addColorStop(1, '#0b1636'); c.fillStyle = sky; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) { c.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.6})`; c.fillRect(r() * w, r() * h * 0.55, k * 0.25, k * 0.25); }
    const ER = w * 3.2, ex = w * 0.5, ey = h * HZ + ER, hy = (x: number) => ey - Math.sqrt(Math.max(0, ER * ER - (x - ex) ** 2));
    c.fillStyle = '#04080f'; c.beginPath(); c.arc(ex, ey, ER, 0, Math.PI * 2); c.fill();
    c.save(); c.beginPath(); c.arc(ex, ey, ER, 0, Math.PI * 2); c.clip();
    for (let i = 0; i < 260; i++) { const x = r() * w, d = r() ** 1.6, y = hy(x) + h * 0.015 + d * (h - hy(x)), s = k * (0.15 + d * 0.5); c.fillStyle = `rgba(255,${190 + r() * 50},${110 + r() * 60},${0.35 + r() * 0.55})`; c.fillRect(x, y, s * (1 + r() * 2), s); }
    const sea = c.createLinearGradient(0, h * HZ, 0, h); sea.addColorStop(0, 'rgba(40,70,130,.35)'); sea.addColorStop(0.3, 'rgba(10,20,40,0)'); c.fillStyle = sea; c.fillRect(0, 0, w, h);
    c.restore();
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const [wd, col, off] of [[h * 0.05, 'rgba(60,130,255,.22)', 0], [h * 0.016, 'rgba(120,190,255,.55)', 0], [h * 0.006, 'rgba(110,255,150,.35)', h * 0.022]] as [number, string, number][]) { c.strokeStyle = col; c.lineWidth = wd; c.beginPath(); c.arc(ex, ey, ER + off, Math.PI * 1.25, Math.PI * 1.75); c.stroke(); }
    c.restore();
    this.bd = { key, cv }; return cv;
  }
  /** The gift cam: every present coming down through the air, glowing, and then its parachute. Full screen, over everything. */
  drawCam(c: C, w: number, h: number, k: number, hint = '') {
    if (this.cam < 0 || this.camDone()) return;
    const t = this.t - this.cam, n = this.names.length, a = sstep(0, 0.35, t) * (1 - sstep(CAM_S - 0.45, CAM_S, t));
    c.save(); c.globalAlpha = a;
    let shake = 0; for (let i = 0; i < n; i++) { const u = (t - camStart(i, n)) / FALL_CAM; shake = Math.max(shake, u > 0.3 && u < 0.8 ? 1 - Math.abs(u - 0.5) * 2.5 : 0); }
    c.translate((Math.random() - 0.5) * k * 0.9 * shake, (Math.random() - 0.5) * k * 0.9 * shake);
    // space, the night side of the Earth with its towns lit, the thin blue line of the air
    c.fillStyle = '#010309'; c.fillRect(-w, -h, w * 3, h * 3);
    c.drawImage(this.backdrop(w, h, k, c.getTransform().a), 0, 0, w, h);
    // the presents, staggered, each in its own sheath of fire, and then its parachute
    for (let i = 0; i < n; i++) {
      const u = (t - camStart(i, n)) / FALL_CAM; if (u < 0) continue;
      const [box, rib] = wrapOf(this.names[i]), j = i % 4, p0 = [w * (1.12 - 0.05 * j), h * (-0.12 + 0.06 * (i % 3))], p1 = [w * (n > 1 ? SLOTS[i % SLOTS.length] : 0.5), h * (n > 1 ? 0.66 + 0.05 * (i % 3) : 0.62)];
      const at = (uu: number) => { const e = 1 - Math.pow(1 - clamp01(uu), 1.8); return [p0[0] + (p1[0] - p0[0]) * e, p0[1] + (p1[1] - p0[1]) * e]; }; // fast out of space, then slowed by the air
      const fall = Math.min(u, 0.86), [x, y] = at(fall), [xb, yb] = at(fall - 0.03), heat = sstep(0.26, 0.42, u) * (1 - sstep(0.68, 0.84, u)), sz = k * (n > 1 ? 12 + (i % 3) * 2.5 : 22) * (1 - 0.3 * fall);
      if (u < 0.86) { if (heat > 0.01) plasma(c, x, y, x - xb, y - yb, heat, sz / 3.2); gift(c, x, y, sz, box, rib, i * 1.3 + u * 2); if (heat > 0.3) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = (heat - 0.3) * 0.8; gift(c, x, y, sz, '#ff8a3c', '#ffd36a', i * 1.3 + u * 2); c.restore(); } }
      else { const d = u - 0.86, cxx = x - d * k * 6, cyy = y + d * k * 4; chute(c, cxx, cyy, sz, Math.min(1, d * 6)); gift(c, cxx, cyy, sz, box, rib, Math.sin(this.t * 2 + i) * 0.15); const under = cxx > w * 0.8, px = k * (n > 1 ? 4.6 : 6); // near the right edge the label goes under its present, so it runs into nobody's
        label(c, this.names[i] + (this.rushed[i] ? ROOF : ''), under ? Math.min(cxx, w * 0.97 - px * 5) : cxx + sz * 0.9, under ? cyy + sz * 0.85 : cyy - sz * 0.2, px, Math.min(1, d * 4), this.rushed[i] ? '#ffb36a' : '#ffffff', under ? 'center' : 'left'); }
    }
    // the camera's own frame: bars, a recording light, and what this is
    c.fillStyle = '#000'; c.fillRect(-w, -h, w * 3, h + h * 0.085); c.fillRect(-w, h * 0.915, w * 3, h);
    c.fillStyle = Math.floor(this.t * 2) % 2 ? '#ff3b30' : 'rgba(255,59,48,.35)'; c.beginPath(); c.arc(w * 0.04, h * 0.042, k * 1.6, 0, 7); c.fill();
    label(c, 'GIFT CAM · RE-ENTRY', w * 0.04 + k * 3.2, h * 0.042, k * 3.8, 1, '#ffffff');
    label(c, n > 1 ? `${WORDS[n - 1] || n} PRESENTS, ON THEIR WAY DOWN` : 'YOUR PRESENT, ON ITS WAY DOWN', w * 0.5, h * 0.042, k * 4.6, 1, '#ffe98a', 'center');
    if (hint) label(c, hint, w * 0.96, h * 0.042, k * 3.4, sstep(2, 2.4, t), '#aab4d4', 'right');
    label(c, this.names.length > 1 ? 'Wrapped in heat-shield paper. Next: the last mile, by sleigh.' : 'Wrapped in heat-shield paper. Mind the chimneys.', w * 0.5, h * 0.958, k * 3.8, sstep(1.4, 2, t), '#cfd6ea', 'center');
    c.restore();
  }
}
/** When the gift cam picks up present i of n, s. */
const camStart = (i: number, n: number) => 0.35 + i * Math.min(0.55, 2.9 / Math.max(1, n));

function glowDot(c: C, x: number, y: number, r: number, rgb: string) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},.95)`); g.addColorStop(0.35, `rgba(${rgb},.4)`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
/** A body coming into the air at (x, y), moving along (vx, vy): a bow of white-hot gas in front, a long tail of fire behind, sparks. */
function plasma(c: C, x: number, y: number, vx: number, vy: number, heat: number, k: number) {
  const l = Math.hypot(vx, vy) || 1, ux = vx / l, uy = vy / l, nx = -uy, ny = ux, L = k * 30 * heat, W = k * 3.2 * (0.6 + heat * 0.6), fl = 0.85 + Math.random() * 0.3;
  c.save(); c.globalCompositeOperation = 'lighter';
  for (const [s, col] of [[1, '255,90,40'], [0.55, '255,190,110'], [0.22, '255,245,220']] as [number, string][]) {
    const g = c.createLinearGradient(x, y, x - ux * L * s * 1.6, y - uy * L * s * 1.6); g.addColorStop(0, `rgba(${col},${0.85 * heat * fl})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g;
    c.beginPath(); c.moveTo(x + nx * W * s * 1.4 + ux * W * 0.4, y + ny * W * s * 1.4 + uy * W * 0.4); c.lineTo(x - ux * L * s * 1.6, y - uy * L * s * 1.6); c.lineTo(x - nx * W * s * 1.4 + ux * W * 0.4, y - ny * W * s * 1.4 + uy * W * 0.4); c.closePath(); c.fill();
  }
  glowDot(c, x + ux * W * 0.7, y + uy * W * 0.7, W * 2.6 * fl, '255,170,120'); glowDot(c, x + ux * W * 0.5, y + uy * W * 0.5, W * 1.2, '255,250,235');
  for (let i = 0; i < 6; i++) { const d = Math.random() * L, s = (Math.random() - 0.5) * W * 2; c.fillStyle = `rgba(255,${180 + Math.random() * 60},120,${heat})`; c.fillRect(x - ux * d + nx * s, y - uy * d + ny * s, k * 0.5, k * 0.5); }
  c.restore();
}
/** A wrapped present, centred, `s` across, turned by `rot`. */
function gift(c: C, x: number, y: number, s: number, box: string, rib: string, rot: number) {
  c.save(); c.translate(x, y); c.rotate(rot); const h = s / 2;
  c.fillStyle = box; c.strokeStyle = '#0b0c12'; c.lineWidth = s * 0.06; c.beginPath(); (c as any).roundRect(-h, -h * 0.8, s, s * 0.8, s * 0.06); c.fill(); c.stroke();
  c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, -h * 0.8, h, s * 0.8);
  c.fillStyle = rib; c.fillRect(-s * 0.08, -h * 0.8, s * 0.16, s * 0.8); c.fillRect(-h, -s * 0.07, s, s * 0.14);
  for (const d of [-1, 1]) { c.beginPath(); c.moveTo(0, -h * 0.8); c.bezierCurveTo(d * s * 0.42, -h * 1.7, d * s * 0.42, -h * 0.7, 0, -h * 0.8); c.fill(); }
  c.restore();
}
/** A round parachute, red and white, opening over (x, y). */
function chute(c: C, x: number, y: number, s: number, open: number) {
  const R = s * 1.1 * (0.3 + 0.7 * open), top = y - s * 2.4;
  c.save(); c.strokeStyle = 'rgba(230,230,230,.8)'; c.lineWidth = s * 0.03; for (const d of [-1, -0.33, 0.33, 1]) { c.beginPath(); c.moveTo(x + d * R, top); c.lineTo(x, y - s * 0.4); c.stroke(); }
  for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#f4f4f4' : '#e8414a'; c.beginPath(); c.moveTo(x - R + (i * 2 * R) / 6, top); c.lineTo(x - R + ((i + 1) * 2 * R) / 6, top); c.lineTo(x, top - R * 0.95); c.closePath(); c.fill(); }
  c.beginPath(); c.ellipse(x, top, R, R * 0.95, 0, Math.PI, 0); c.strokeStyle = '#0b0c12'; c.lineWidth = s * 0.05; c.stroke(); c.restore();
}
function label(c: C, s: string, x: number, y: number, px: number, a: number, col = '#ffffff', al: CanvasTextAlign = 'left') {
  if (a <= 0) return; c.save(); c.globalAlpha *= a; c.font = `700 ${px}px "Chakra Petch", system-ui, sans-serif`; c.textAlign = al; c.textBaseline = 'middle'; c.shadowColor = 'rgba(0,0,0,.85)'; c.shadowBlur = px * 0.5; c.fillStyle = col; c.fillText(s, x, y); c.restore();
}

/**
 * Father Christmas on his sleigh, four reindeer in front, going left to right at (x, y): the art is about 80 units long,
 * drawn `k` big. Folklore, nobody real; no named reindeer and no red nose.
 */
export function sleigh(c: C, x: number, y: number, k: number, t: number, sheep = false) {
  const OUT = '#0b0c12', ln = (x0: number, y0: number, x1: number, y1: number, col: string, wd: number) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = col; c.lineWidth = wd; c.stroke(); };
  const ell = (ex: number, ey: number, rx: number, ry: number, fill: string, rot = 0) => { c.beginPath(); c.ellipse(ex, ey, rx, ry, rot, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.35; c.stroke(); };
  c.save(); c.translate(x, y); c.scale(k, k); c.lineCap = 'round'; c.lineJoin = 'round';
  c.save(); c.globalCompositeOperation = 'lighter'; glowDot(c, 22, -4, 46, '255,214,150'); for (let i = 0; i < 18; i++) { const a = 1 - i / 18; c.globalAlpha = a; glowDot(c, -16 - i * 3.4, 5 + Math.sin(t * 3 + i * 0.8) * 1.6, 1.6 + a * 1.2, '255,226,140'); } c.restore();
  // a sheep in felt antlers, out in front: it got aboard in Act 1 and nobody checked (drawn where a fifth reindeer would be)
  if (sheep) {
    const dx = 22 + 4 * 12, dy = -2 + Math.sin(t * 9 + 4.4) * 1.4, ph = t * 11 + 1.7 + 3.6; ln(10, -4, dx - 4, dy, '#d8b04a', 0.3);
    c.save(); c.translate(dx, dy);
    for (const [lx, sg] of [[-2.8, 1], [-1.6, -1], [1.8, -1], [3, 1]] as [number, number][]) { const a = Math.sin(ph * (sg > 0 ? 1 : 1.3)) * 0.9 * sg; ln(lx, 1.6, lx + Math.sin(a) * 3.4, 1.6 + Math.cos(a) * 3.4, '#22201e', 0.9); }
    ell(0, 0, 5.2, 3.2, '#f1ece0'); for (const [wx, wy] of [[-3, -1.6], [-0.6, -2.4], [2, -1.8], [-2, 1.4], [1.4, 1.6]]) ell(wx, wy, 1.4, 1.1, '#f7f3ea');
    ell(5.6, -2.4, 1.8, 1.3, '#22201e', 0.3); c.fillStyle = '#ffffff'; c.fillRect(6.2, -3, 0.5, 0.5);
    c.save(); c.translate(5.2, -3.4); c.rotate(0.25); for (const [x0, y0, x1, y1] of [[0, 0, -1.2, -3.4], [-1.2, -3.4, -2.4, -4.4], [-0.8, -2.2, 0.4, -3.4], [0.8, 0, 1.4, -3.2], [1.4, -3.2, 2.6, -3.8]]) ln(x0, y0, x1, y1, '#8a5a2a', 0.55); c.restore();
    c.fillStyle = '#ffd36a'; c.beginPath(); c.arc(4.6, -0.6, 0.55, 0, 7); c.fill();
    c.restore();
  }
  // reindeer, galloping: the back one first so the front ones are on top
  for (let i = 3; i >= 0; i--) {
    const dx = 22 + i * 12, dy = -3 + Math.sin(t * 9 + i * 1.1) * 1.2, ph = t * 11 + i * 0.9;
    ln(10, -4, dx - 4, dy - 0.6, '#d8b04a', 0.3); // the reins
    c.save(); c.translate(dx, dy);
    for (const [lx, sg] of [[-3.6, 1], [-2.4, -1], [2.6, -1], [3.8, 1]] as [number, number][]) { const a = Math.sin(ph) * 0.8 * sg * (lx < 0 ? 1 : -1); const ex = lx + Math.sin(a + (lx < 0 ? -0.5 : 0.5)) * 4.4, ey = 1.6 + Math.cos(a) * 4.2; ln(lx, 1.4, ex, ey, '#5a3a20', 1); ln(ex, ey, ex + 0.3, ey + 0.4, '#1e140c', 1.2); }
    ell(0, 0, 5.2, 2.7, '#8a5a34'); ell(1.6, 1, 2.6, 1.2, '#c8a07a'); ell(-5, -1, 1, 0.8, '#ffffff');
    ln(3.6, -1, 6.2, -5, '#8a5a34', 2.4); ell(7.4, -5.8, 2.3, 1.35, '#8a5a34', 0.3); ell(9.3, -5.1, 0.6, 0.5, '#3a2416');
    ell(6.2, -7, 0.6, 1.1, '#6a4428', -0.5); c.fillStyle = OUT; c.fillRect(7.6, -6.6, 0.55, 0.55);
    for (const [x0, y0, x1, y1] of [[6.6, -7, 5.2, -11], [5.2, -11, 3.8, -12.6], [5.7, -9.6, 7.2, -11.2], [4.9, -11.2, 6.2, -12.8], [7.2, -7.2, 7.6, -11], [7.6, -11, 9, -12]]) ln(x0, y0, x1, y1, '#e2cfa8', 0.55);
    c.fillStyle = '#c8142e'; c.fillRect(1.4, -2.6, 1.3, 5.2); c.fillStyle = '#ffd36a'; for (const by of [-1.6, 0, 1.6]) { c.beginPath(); c.arc(2.05, by, 0.45, 0, 7); c.fill(); }
    c.restore();
  }
  // the sack, Father Christmas, the sleigh
  ell(-9, -7, 4, 4.8, '#7a4a22'); c.save(); c.translate(-9.4, -11.6); c.rotate(-0.3); c.fillStyle = '#2f8fd8'; c.fillRect(-1.6, -1.6, 3.2, 2.6); c.fillStyle = '#ffd36a'; c.fillRect(-0.3, -1.6, 0.6, 2.6); c.restore();
  ell(-2, -7, 4.2, 4.6, '#d8142a'); ln(-6, -5.6, 2, -5.6, '#1b1b22', 1); c.fillStyle = '#ffd36a'; c.fillRect(-2.6, -6.1, 1.2, 1);
  const wave = -1.2 + 0.55 * Math.sin(t * 6), hx = 0.6 + Math.cos(wave) * 5, hy = -9.6 + Math.sin(wave) * 5; ln(0.4, -9.6, hx, hy, '#d8142a', 2); ln(hx, hy, hx + Math.cos(wave) * 0.6, hy + Math.sin(wave) * 0.6, '#ffffff', 2.2); ell(hx + Math.cos(wave) * 1.6, hy + Math.sin(wave) * 1.6, 1.1, 1.1, '#2a1a10');
  ell(-1.4, -13.4, 2.6, 2.6, '#f2c8a0'); ell(-1.2, -11.2, 3, 2.6, '#ffffff'); ell(-0.6, -13.2, 0.6, 0.5, '#e88a7a'); c.fillStyle = OUT; c.fillRect(-0.2, -14.6, 0.5, 0.5);
  c.beginPath(); c.moveTo(-4, -14.8); c.lineTo(1.2, -14.8); c.quadraticCurveTo(-2, -20, -7.4, -17 + Math.sin(t * 5) * 0.8); c.closePath(); c.fillStyle = '#d8142a'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.35; c.stroke();
  ell(-7.6, -16.8 + Math.sin(t * 5) * 0.8, 1, 1, '#ffffff'); c.fillStyle = '#ffffff'; c.beginPath(); (c as any).roundRect(-4.6, -15.6, 6.4, 1.6, 0.8); c.fill();
  c.beginPath(); c.moveTo(-13, -6); c.lineTo(-11, 4); c.lineTo(8, 4); c.quadraticCurveTo(13, 4, 13, -2); c.quadraticCurveTo(13, -6, 10, -6); c.lineTo(9, -2); c.lineTo(-8, -2); c.lineTo(-9, -6); c.closePath();
  const g = c.createLinearGradient(0, -6, 0, 4); g.addColorStop(0, '#ff4a4a'); g.addColorStop(1, '#8a0a1c'); c.fillStyle = g; c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.45; c.stroke();
  ln(-12.4, -4.6, -8.6, -4.6, '#ffd36a', 0.6); ln(-10.8, 2.6, 8, 2.6, '#ffd36a', 0.6);
  ln(-8, 4, -8, 7, '#d8b04a', 0.7); ln(5, 4, 5, 7, '#d8b04a', 0.7);
  c.beginPath(); c.moveTo(-14, 7); c.lineTo(10, 7); c.quadraticCurveTo(16, 7, 15.4, 2.4); c.quadraticCurveTo(15, 0.6, 13.6, 1.6); c.strokeStyle = '#d8b04a'; c.lineWidth = 1.2; c.stroke();
  c.restore();
}

/** Father Christmas's sleigh as a texture (made once), for the title and the map to fly across. Returns its key. */
export function sleighTexture(scene: Phaser.Scene) {
  if (!scene.textures.exists('xmas_fly_sleigh')) { const tx = scene.textures.createCanvas('xmas_fly_sleigh', 160 * 2, 70 * 2)!; tx.context.setTransform(2, 0, 0, 2, 0, 0); sleigh(tx.context as any, 60, 40, 0.8, 0.4, true); tx.refresh(); }
  return 'xmas_fly_sleigh';
}

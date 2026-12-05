// Eyes over the hill, drawn in 2D for SD and HD graphics: the camera's picture under the parachute, worked out through the
// same camera the rules use (model.ts `cam()`), so what is in the brackets on screen is what a picture takes in.
//
// The ground is the land's painted map (land.ts `paintLand`) with the fire's ash laid into it as it spreads, warped onto
// the screen through the camera a few dozen triangles at a time (each triangle an affine piece of the perspective). Over
// it, projected point by point: the burning edge, the crew, and the smoke as puffs along each plume, nearest last.
import type { EyesModel, Cam, V2, V3 } from './model';
import { SMOKE_N } from './model';

type C2 = CanvasRenderingContext2D;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);

/** The picture's canvas and what it is drawn from. `k`: pixels to the scene's unit (the screen is 320 × 180 units). */
/** A painted square of the land the picture is warped from: its canvas, and where it lies (x0, z0, size in metres). */
interface Sheet { c: HTMLCanvasElement; g: C2; box: [number, number, number]; ash: CanvasPattern }
export interface Feed { c: HTMLCanvasElement; g: C2; k: number; coarse: Sheet; fine: Sheet; work: HTMLCanvasElement; wg: C2; hd: boolean; burnT: number; grain?: CanvasPattern }

/** `coarse`: the whole land, painted; `fine`, `box`: the part the level is played over, painted finer. */
export function makeFeed(coarse: HTMLCanvasElement, fine: HTMLCanvasElement, whole: [number, number, number], box: [number, number, number], k: number, hd: boolean): Feed {
  const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const c = mk(Math.round(320 * k), Math.round(180 * k)), work = mk(c.width, c.height);
  // ash: grey-black with a few embers still glowing in it (in the land's own pixels, so it stays put as the camera moves)
  const a = mk(48, 48), ag = a.getContext('2d')!; ag.fillStyle = '#1d1814'; ag.fillRect(0, 0, 48, 48);
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 160; i++) { const v = 16 + r() * 44; ag.fillStyle = `rgb(${v},${v * 0.9},${v * 0.82})`; ag.fillRect(r() * 48, r() * 48, 1 + r() * 2, 1 + r() * 2); }
  for (let i = 0; i < 7; i++) { ag.fillStyle = `rgba(255,${90 + r() * 80},30,${0.5 + r() * 0.5})`; ag.fillRect(r() * 48, r() * 48, 1, 1); }
  const sheet = (src: HTMLCanvasElement, b: [number, number, number]): Sheet => { const cv = mk(src.width, src.height), g = cv.getContext('2d')!; g.drawImage(src, 0, 0); return { c: cv, g, box: b, ash: g.createPattern(a, 'repeat')! }; };
  const f: Feed = { c, g: c.getContext('2d')!, k, coarse: sheet(coarse, whole), fine: sheet(fine, box), work, wg: work.getContext('2d')!, hd, burnT: -1 };
  if (hd) { // a grain finer than the painted land, for the picture low down: grass, stones, twigs
    const n = mk(64, 64), ng = n.getContext('2d')!; ng.fillStyle = 'rgb(128,128,128)'; ng.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 900; i++) { const v = 90 + r() * 80; ng.fillStyle = `rgb(${v},${v},${v})`; ng.fillRect(r() * 64, r() * 64, 1 + r() * 1.5, 1 + r() * 1.5); }
    f.grain = f.wg.createPattern(n, 'repeat')!; f.grain.setTransform(new DOMMatrix().scale(0.25)); // a tile 16 land pixels across: the grain a quarter of a pixel
  }
  return f;
}

/** Lay what has burnt into the ground's maps (only ever more of it). */
export function burn(f: Feed, m: EyesModel) {
  for (const sh of [f.coarse, f.fine]) {
    const g = sh.g, s = sh.c.width / sh.box[2], N = 180;
    g.save(); g.beginPath();
    for (let i = 0; i < N; i++) { const th = (i / N) * Math.PI * 2, r = m.fireAt(th) - 2; const x = (m.fireC[0] + Math.cos(th) * r - sh.box[0]) * s, z = (m.fireC[1] + Math.sin(th) * r - sh.box[1]) * s; if (i) g.lineTo(x, z); else g.moveTo(x, z); }
    g.closePath(); g.fillStyle = sh.ash; g.fill(); g.restore();
  }
}

function tri(g: C2, img: HTMLCanvasElement, s0: V2, s1: V2, s2: V2, u0: V2, u1: V2, u2: V2, grain?: CanvasPattern, gk = 0) {
  const du1x = u1[0] - u0[0], du1y = u1[1] - u0[1], du2x = u2[0] - u0[0], du2y = u2[1] - u0[1], det = du1x * du2y - du1y * du2x;
  if (Math.abs(det) < 1e-6) return;
  const ds1x = s1[0] - s0[0], ds1y = s1[1] - s0[1], ds2x = s2[0] - s0[0], ds2y = s2[1] - s0[1];
  const a = (ds1x * du2y - du1y * ds2x) / det, c = (du1x * ds2x - ds1x * du2x) / det, b = (ds1y * du2y - du1y * ds2y) / det, d = (du1x * ds2y - ds1y * du2x) / det;
  const e = s0[0] - a * u0[0] - c * u0[1], f = s0[1] - b * u0[0] - d * u0[1];
  // a little larger than itself, so no seam shows between neighbours
  const cx = (s0[0] + s1[0] + s2[0]) / 3, cy = (s0[1] + s1[1] + s2[1]) / 3, grow = (p: V2): V2 => { const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1; return [p[0] + (dx / l) * 0.8, p[1] + (dy / l) * 0.8]; };
  const [p0, p1, p2] = [grow(s0), grow(s1), grow(s2)];
  const W = img.width, H = img.height, x0 = clamp(Math.floor(Math.min(u0[0], u1[0], u2[0])) - 2, 0, W), x1 = clamp(Math.ceil(Math.max(u0[0], u1[0], u2[0])) + 2, 0, W);
  const y0 = clamp(Math.floor(Math.min(u0[1], u1[1], u2[1])) - 2, 0, H), y1 = clamp(Math.ceil(Math.max(u0[1], u1[1], u2[1])) + 2, 0, H);
  if (x1 <= x0 || y1 <= y0) return;
  g.save(); g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.closePath(); g.clip();
  g.setTransform(a, b, c, d, e, f); g.drawImage(img, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
  if (grain && gk > 0) { g.globalCompositeOperation = 'overlay'; g.globalAlpha = gk; g.fillStyle = grain; g.fillRect(x0, y0, x1 - x0, y1 - y0); }
  g.restore();
}

const zoom0 = (c: Cam) => 90 / c.tan;

/** Where a point of the world is on the canvas (pixels), and how far in front of the camera; null behind it. */
function proj(m: EyesModel, c: Cam, p: V3, k: number): [number, number, number] | null {
  const s = m.project(c, p); if (!s) return null;
  const v = [p[0] - c.p[0], p[1] - c.p[1], p[2] - c.p[2]], z = v[0] * c.f[0] + v[1] * c.f[1] + v[2] * c.f[2];
  return [s[0] * k, s[1] * k, z];
}

/** The camera's picture: ground, fire, crew, smoke; blurred while it swings (`blur`, 0..1). `dark`: landed, going dark. */
export function drawFeed(f: Feed, m: EyesModel, c: Cam, t: number, blur: number) {
  const g = f.wg, k = f.k, L = m.land, W = f.c.width, H = f.c.height;
  // the fire's ash, every half second
  if (m.tl - f.burnT > 0.5 || f.burnT < 0) { burn(f, m); f.burnT = m.tl; }
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#6f6440'; g.fillRect(0, 0, W, H);
  // the ground, through the camera
  const NX = f.hd ? 14 : 10, NY = f.hd ? 9 : 6, S: V2[] = [], P: V2[] = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const sx = (i / NX) * 320, sy = (j / NY) * 180, p = m.ground(c, sx, sy);
    S.push([sx * k, sy * k]); P.push([p[0], p[2]]);
  }
  const fb = f.fine.box, inFine = (p: V2) => p[0] > fb[0] + 2 && p[1] > fb[1] + 2 && p[0] < fb[0] + fb[2] - 2 && p[1] < fb[1] + fb[2] - 2;
  const uv = (sh: Sheet, p: V2): V2 => { const s = sh.c.width / sh.box[2]; return [(p[0] - sh.box[0]) * s, (p[1] - sh.box[1]) * s]; };
  // the grain shows once a pixel of the painted land is bigger than a pixel of the picture
  const mpp = fb[2] / f.fine.c.width, gk = f.grain ? clamp((((zoom0(c) * k) / Math.max(1, m.agl())) * mpp - 1.2) / 3, 0, 0.55) : 0;
  const one = (a: number, b: number, d: number) => { const sh = inFine(P[a]) && inFine(P[b]) && inFine(P[d]) ? f.fine : f.coarse; tri(g, sh.c, S[a], S[b], S[d], uv(sh, P[a]), uv(sh, P[b]), uv(sh, P[d]), sh === f.fine ? f.grain : undefined, gk); };
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, cc = a + NX + 1, d = cc + 1; one(a, b, d); one(a, d, cc); }
  const zoom = zoom0(c); // the scene's units per metre at one metre away
  // the burning edge: a glow along it, hottest at the head; flames that flicker
  const N = 180, pts: ([number, number, number] | null)[] = [];
  for (let i = 0; i < N; i++) { const th = (i / N) * Math.PI * 2, r = m.fireAt(th), x = m.fireC[0] + Math.cos(th) * r, z = m.fireC[1] + Math.sin(th) * r; pts.push(proj(m, c, [x, L.h(x, z) + 0.5, z], k)); }
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round';
  const pass = (w: number, col: string, heatMin: number) => {
    g.lineWidth = w; g.strokeStyle = col; g.beginPath(); let on = false;
    for (let i = 0; i <= N; i++) { const q = pts[i % N], th = ((i % N) / N) * Math.PI * 2; if (!q || m.edgeHeat(th) < heatMin) { on = false; continue; } const fl = 1 + 0.25 * Math.sin(t * 9 + i * 1.7) * Math.sin(t * 5.3 + i); if (on) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); on = true; void fl; }
    g.stroke();
  };
  const near = (q: [number, number, number] | null) => (q ? clamp((zoom * k * 3) / q[2], 1, 30) : 1); // a 3 m flame band, in pixels at that distance
  const w0 = near(pts[0]);
  pass(w0 * 3.2, 'rgba(255,70,10,0.22)', 0); pass(w0 * 1.6, 'rgba(255,120,30,0.45)', 0); pass(Math.max(1, w0 * 0.6), 'rgba(255,214,140,0.85)', 0.3);
  for (let i = 0; i < N; i += 3) { const q = pts[i]; if (!q) continue; const th = (i / N) * Math.PI * 2, h = m.edgeHeat(th), fl = 0.6 + 0.4 * Math.sin(t * 11 + i * 2.3) * Math.sin(t * 7.1 + i * 0.7);
    const r = near(q) * (2 + 5 * h) * fl; const gr = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], r); gr.addColorStop(0, `rgba(255,190,90,${0.45 * h})`); gr.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = gr; g.fillRect(q[0] - r, q[1] - r, r * 2, r * 2); }
  g.restore();
  // the crew: the appliance, red, and people in yellow by it; once they have a way out, driving along it
  const cp = m.crewAt(), ch = L.h(cp[0], cp[1]), cq = proj(m, c, [cp[0], ch + 1, cp[1]], k);
  if (cq) {
    const ppm = (zoom * k) / cq[2]; // pixels per metre there
    const hd = (() => { if (!m.wayOut) return 0.3; const r = m.sc.routes.find((q) => q.id === m.wayOut!.id)!; const a = r.path[0], b = r.path[1]; return Math.atan2(b[1] - a[1], b[0] - a[0]); })();
    const ax = Math.cos(hd), az = Math.sin(hd), corner = (u: number, v: number) => proj(m, c, [cp[0] + ax * u - az * v, ch + 1.2, cp[1] + az * u + ax * v], k);
    const cs = [corner(-4, -1.25), corner(4, -1.25), corner(4, 1.25), corner(-4, 1.25)];
    if (cs.every(Boolean)) { g.fillStyle = '#c4201a'; g.beginPath(); cs.forEach((q, i) => (i ? g.lineTo(q![0], q![1]) : g.moveTo(q![0], q![1]))); g.closePath(); g.fill(); if (ppm < 0.6) { g.fillStyle = '#e0302a'; g.fillRect(cq[0] - 1, cq[1] - 1, 2, 2); } }
    const cab = corner(3.2, 0); if (cab && ppm > 0.5) { g.fillStyle = '#f2f2ea'; g.fillRect(cab[0] - ppm, cab[1] - ppm, ppm * 2, ppm * 2); }
    if (!m.wayOut || m.crewGo < 2) for (let i = 0; i < 4; i++) { const q = proj(m, c, [cp[0] - 3 + i * 2.2 - az * 4, ch + 0.9, cp[1] + 2 + ax * 4 + Math.sin(t + i) * 0.4], k); if (!q) continue; const r = Math.max(0.8, ppm * 0.45); g.fillStyle = '#ffd21a'; g.beginPath(); g.arc(q[0], q[1], r, 0, 7); g.fill(); }
  }
  // the smoke: puffs down each plume, as the rules' smokeAt() lays it out; far ones first
  const src = m.smokeSources(), w = m.smokeDir, puffs: [number, number, number, number, number][] = [];
  for (let s = 0; s < SMOKE_N; s++) {
    const sx = src[s * 4], sy = src[s * 4 + 1], sz = src[s * 4 + 2], I = src[s * 4 + 3];
    for (let i = 0; i < (f.hd ? 14 : 9); i++) {
      const dd = (i * i) * (f.hd ? 5.5 : 12) + 8 + ((t * 9 + s * 13) % (f.hd ? 30 : 40)), R = 40 + 0.28 * dd, yc = sy + 12 + 150 * (1 - Math.exp(-dd / 350));
      const wob = Math.sin(t * 0.4 + i * 1.3 + s) * R * 0.25;
      const p: V3 = [sx + w[0] * dd - w[1] * wob, yc, sz + w[1] * dd + w[0] * wob], q = proj(m, c, p, k); if (!q || q[2] < 20) continue;
      const a = I * Math.exp(-dd / 1100) * clamp(dd / 30, 0.3, 1);
      puffs.push([q[0], q[1], (R * 1.25 * zoom * k) / q[2], a, q[2] + i * 0.001]);
    }
  }
  puffs.sort((a, b) => b[4] - a[4]);
  for (const [x, y, r, a] of puffs) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(146,136,128,${0.72 * a})`); gr.addColorStop(0.55, `rgba(160,152,146,${0.42 * a})`); gr.addColorStop(1, 'rgba(170,165,160,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  // haze in the distance: the further the picture looks off straight down, the paler its top
  const tilt = Math.acos(clamp(-c.f[1], -1, 1)); if (tilt > 0.2) { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, `rgba(196,190,176,${clamp((tilt - 0.2) * 0.5, 0, 0.35)})`); gr.addColorStop(0.6, 'rgba(196,190,176,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  // onto the picture: blurred by the swing
  const o = f.g; o.setTransform(1, 0, 0, 1, 0, 0);
  o.filter = blur > 0.02 ? `blur(${(blur * 4 * k).toFixed(1)}px)` : 'none'; o.drawImage(f.work, 0, 0); o.filter = 'none';
}

/** A picture's thumbnail for the phone: the bracketed part of a canvas the screen's shape. */
export function thumb(dst: HTMLCanvasElement, src: HTMLCanvasElement) {
  const g = dst.getContext('2d')!, kx = src.width / 320, ky = src.height / 180;
  g.drawImage(src, 62 * kx, 16.5 * ky, 196 * kx, 147 * ky, 0, 0, dst.width, dst.height);
}

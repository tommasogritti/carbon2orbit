// The holiday special in orbit (docs/research/christmas-special.md): Father Christmas is short of presents, so the kick
// stage drops them at the North Pole. Each present falls away on the orbit picture towards the Pole, and at the end a
// "gift cam" watches them all come in through the air and down by parachute into the snow by his igloo, where he waits
// with the sleigh. All of it is drawn with the plain canvas 2D API onto a canvas texture over the scene.
import { snd } from './audio';
import { wrapOf, ELF } from './xmas';

type C = CanvasRenderingContext2D;
/** Where to draw: the context's width and height, art scale, the Earth on the orbit picture, and the radius an altitude (km) is drawn at. */
export interface OrbitView { w: number; h: number; k: number; earth: [number, number, number]; rd: (km: number) => number }
interface Fall { name: string; box: string; rib: string; t0: number; th0: number; km0: number; landed: boolean }
/** Where a present let go off the commanded line ends up: the gift cam says so. */
const ROOF = ' · on the igloo';

const FALL_S = 4.2, FALL_CAM = 3.4, DROP = 1.9, WORDS = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT'];
const ease = (u: number) => u * u * (3 - 2 * u), clamp01 = (u: number) => Math.max(0, Math.min(1, u)), sstep = (a: number, b: number, x: number) => ease(clamp01((x - a) / (b - a)));
const rnd = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
/** The gift cam's ground, in its own 320 × 180 units: the igloo's dome (centre x, base y, half-width, height), where Father Christmas stands, and where the sheep lands. */
const IG = [66, 130, 27, 25], FC = [122, 134], SHEEP = [252, 125], ELF_AT = [106, 136];
const domeY = (x: number) => IG[1] - IG[3] * Math.sqrt(Math.max(0, 1 - ((x - IG[0]) / IG[2]) ** 2));

export class XmasOrbit {
  t = 0; cam = -1; dir = 1; falls: Fall[] = []; chutes = 0; landed = 0; baa = false; rushed: boolean[] = [];
  /** `elfArt`: the crew elf's sprites (standing, then the frames of a wave), if the elf is one of the payloads. */
  constructor(public names: string[], private elfArt: CanvasImageSource[] = []) {}
  /** How many of the payloads are presents (the crew elf is not one). */
  /** With `sharp` set, the cam's own words (its header, caption, footer and hints) are not painted but listed in `words`,
   * for the scene to show as Phaser text: on a phone the overlay is drawn at half size and they came out small and soft. */
  sharp = false; words: { s: string; x: number; y: number; px: number; a: number; col: string; al: CanvasTextAlign }[] = [];
  private word(c: C, s: string, x: number, y: number, px: number, a: number, col = '#ffffff', al: CanvasTextAlign = 'left') {
    if (this.sharp) this.words.push({ s, x, y, px, a: a * c.globalAlpha, col, al }); else label(c, s, x, y, px, a, col, al);
  }
  get np() { return this.names.filter((n) => n !== ELF).length; }
  /** The crew elf, `h` tall, centred on (x, y), tipped by `rot`; `wave` picks a frame of its wave (0: standing). */
  private elf(c: C, x: number, y: number, h: number, rot = 0, wave = 0) {
    const im = this.elfArt[wave % Math.max(1, this.elfArt.length)]; if (!im) return gift(c, x, y, h * 0.8, '#2f8a4a', '#ffd36a', rot);
    c.save(); c.translate(x, y); c.rotate(rot); c.drawImage(im, -h * 12 / 34, -h / 2, h * 24 / 34, h); c.restore();
  }
  /** A present has left the stage: where it was on the orbit picture (angle, km up). */
  release(i: number, th: number, km: number, rushed = false) { this.rushed[i] = rushed; const [box, rib] = wrapOf(this.names[i]); this.falls.push({ name: this.names[i], box, rib, t0: this.t, th0: th, km0: km, landed: false }); }
  waved = -1;
  /** The player waved to Father Christmas on the gift cam: he cheers, calls out and showers stars. True if he was there to see it. */
  wave() { const c = this.t - this.cam, n = this.names.length; if (this.cam < 0 || c < 0.6 || c > (n > 1 ? sheepAt(n) : this.camLen() - 1) || this.waved >= 0) return false; /* not over the sheep's punchline */ this.waved = this.t; return true; }
  startCam() { if (this.cam < 0) this.cam = this.t; }
  /** How long the gift cam runs: the level's six presents and then the stowaway; a gift link's one. */
  camLen() { return this.names.length > 1 ? 13.5 : 7.6; }
  /** Once set, the gift cam keeps its last picture up (the act ends on it) instead of fading back to the stage. */
  hold = false;
  get camLive() { return this.cam >= 0 && !this.camDone(); }
  /** Cut the gift cam short (the player pressed to skip, two seconds in). */
  skipCam() { if (this.camLive && this.t - this.cam > 2) { this.cam = this.t - this.camLen(); this.chutes = this.landed = this.names.length; this.baa = true; } } // and none of the sounds still to come
  camDone() { return this.cam >= 0 && this.t - this.cam >= this.camLen(); }
  /** A falling present still on the orbit picture: the gift cam waits for it. */
  get skyBusy() { return this.falls.some((f) => this.t - f.t0 < FALL_S + 0.2); }
  step(dt: number) {
    this.t += dt;
    if (this.cam < 0) return;
    const n = this.names.length, c = this.t - this.cam;
    for (let i = this.chutes; i < n; i++) if (c > camStart(i, n) + FALL_CAM * 0.86) { this.chutes = i + 1; snd.click(); }
    for (let i = this.landed; i < n; i++) if (c > landAt(i, n)) { this.landed = i + 1; snd.bell(n > 1 ? [79, 83, 86, 91, 95, 98][i % 6] : 86, 0.7); }
    if (n > 1 && !this.baa && c > sheepAt(n) + DROP - 0.1) { this.baa = true; snd.baa(); }
  }

  /** The presents falling away on the orbit picture, each curving down to the North Pole at the top of the Earth. */
  drawSky(c: C, v: OrbitView) {
    const [cx, cy] = v.earth, k = v.k;
    for (const f of this.falls) {
      const u = (this.t - f.t0) / FALL_S; if (u > 1.12) continue;
      let d = (((-f.th0 * this.dir) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); if (d < 0.6) d += Math.PI * 2; // the way round to the Pole, never straight down
      const pos = (uu: number) => { const e = Math.pow(clamp01(uu), 1.5), km = f.km0 * (1 - e), th = f.th0 + this.dir * d * ease(clamp01(uu)), r = v.rd(km); return [cx + Math.sin(th) * r, cy - Math.cos(th) * r, km]; };
      const [x, y, km] = pos(u), [x0, y0] = pos(u - 0.02), heat = u < 1 ? sstep(110, 60, km) * (1 - sstep(0.9, 1, u)) : 0;
      if (heat > 0.01) plasma(c, x, y, x - x0, y - y0, heat, k * 0.7);
      if (u < 1) { if (f.name === ELF) this.elf(c, x, y, k * 6 * (1 - 0.4 * u), u * 6); else gift(c, x, y, k * 4.2 * (1 - 0.4 * u), f.box, f.rib, u * 6); }
      else { const a = 1 - (u - 1) / 0.12; c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a; glowDot(c, x, y, k * 4 * (1.6 - a), '255,230,170'); c.restore(); }
    }
  }

  private bd?: { key: string; cv: HTMLCanvasElement };
  /** The gift cam's still backdrop: night over the North Pole, an aurora, the ice, the igloo, the Pole and the sleigh parked with its team. Drawn once. */
  private backdrop(w: number, h: number, px: number) {
    const key = `${w}|${h}|${px}`; if (this.bd?.key === key) return this.bd.cv;
    const cv = document.createElement('canvas'); cv.width = Math.ceil(w * px); cv.height = Math.ceil(h * px);
    const c = cv.getContext('2d')!, r = rnd(5); c.setTransform(px * w / 320, 0, 0, px * h / 180, 0, 0);
    const sky = c.createLinearGradient(0, 0, 0, 112); sky.addColorStop(0, '#020510'); sky.addColorStop(1, '#0a1c3a'); c.fillStyle = sky; c.fillRect(0, 0, 320, 180);
    for (let i = 0; i < 110; i++) { c.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.6})`; const s = 0.3 + r() * 0.4; c.fillRect(r() * 320, r() * 104, s, s); }
    // the aurora: ribbons of thin upright strips along slow waves, drawn sharp
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const [rgb, y0, y1, x0, x1, ph] of [['90,255,154', 30, 62, 0, 320, 0], ['122,208,255', 42, 70, 0, 320, 2], ['255,106,154', 22, 44, 160, 320, 4]] as [string, number, number, number, number, number][]) {
      for (let x = x0; x < x1; x += 2.2) {
        const wv = Math.sin(x * 0.03 + ph) * 6 + Math.sin(x * 0.011 + ph * 2) * 5, top = y0 + wv, bot = y1 + wv * 0.6, a = 0.5 + 0.5 * Math.sin(x * 0.09 + ph);
        const g = c.createLinearGradient(0, top, 0, bot); g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(0.7, `rgba(${rgb},${0.28 * a})`); g.addColorStop(1, `rgba(${rgb},0)`);
        c.fillStyle = g; c.fillRect(x, top, 2.2, bot - top);
      }
    }
    c.restore();
    // far ice ridges, then the snow
    c.fillStyle = '#7f9cc8'; c.beginPath(); c.moveTo(0, 113); for (let x = 0; x <= 320; x += 16) c.lineTo(x, 104 + r() * 6); c.lineTo(320, 113); c.closePath(); c.fill();
    const sn = c.createLinearGradient(0, 112, 0, 165); sn.addColorStop(0, '#e6eefb'); sn.addColorStop(1, '#9db4d8'); c.fillStyle = sn; c.fillRect(0, 112, 320, 70);
    for (const [x, y, rx] of [[30, 150, 40], [150, 158, 50], [250, 146, 45], [300, 160, 30], [100, 140, 26]]) { c.fillStyle = '#f6f9ff'; c.beginPath(); c.ellipse(x, y, rx, 3.5, 0, 0, Math.PI * 2); c.fill(); }
    for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(r() * 320, 114 + r() * 50, 0.4, 0.4); }
    // the North Pole itself: a striped pole with a gold ball, and its sign
    c.fillStyle = 'rgba(60,80,120,.25)'; c.beginPath(); c.ellipse(296, 124, 6, 1.4, 0, 0, Math.PI * 2); c.fill();
    c.save(); c.beginPath(); c.rect(294.8, 104, 2.4, 20); c.clip(); c.fillStyle = '#ffffff'; c.fillRect(294.8, 104, 2.4, 20); c.strokeStyle = '#d8142a'; c.lineWidth = 1.1; for (let y = 100; y < 126; y += 3) { c.beginPath(); c.moveTo(294, y); c.lineTo(298, y + 2.4); c.stroke(); } c.restore();
    c.fillStyle = '#ffd36a'; c.beginPath(); c.arc(296, 102.4, 2.2, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(295.3, 101.7, 0.6, 0, 7); c.fill();
    c.fillStyle = '#8a5a2a'; c.fillRect(275, 109, 19, 4.4); c.font = '700 3px "Chakra Petch", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff6dc'; c.fillText('NORTH POLE', 284.5, 111.3);
    // the igloo: a dome of snow blocks, a tunnel with a warm light in it, a window, a stovepipe, a wreath and a string of lights
    const [ix, iy, irx, iry] = IG;
    c.fillStyle = 'rgba(60,80,120,.25)'; c.beginPath(); c.ellipse(ix + 8, iy + 1, irx + 14, 3, 0, 0, Math.PI * 2); c.fill();
    const dg = c.createLinearGradient(0, iy - iry, 0, iy); dg.addColorStop(0, '#eef4ff'); dg.addColorStop(1, '#b9cbe6'); c.fillStyle = dg;
    c.beginPath(); c.ellipse(ix, iy, irx, iry, 0, Math.PI, 0); c.closePath(); c.fill();
    c.save(); c.beginPath(); c.ellipse(ix, iy, irx, iry, 0, Math.PI, 0); c.closePath(); c.clip(); c.strokeStyle = 'rgba(60,90,140,.35)'; c.lineWidth = 0.5;
    for (let row = 1; row <= 4; row++) { const y = iy - row * 5.6; c.beginPath(); c.moveTo(ix - irx, y); c.lineTo(ix + irx, y); c.stroke(); for (let x = ix - irx + (row % 2) * 4; x < ix + irx; x += 8) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 5.6); c.stroke(); } }
    c.restore(); c.strokeStyle = 'rgba(60,90,140,.6)'; c.lineWidth = 0.6; c.beginPath(); c.ellipse(ix, iy, irx, iry, 0, Math.PI, 0); c.stroke();
    c.fillStyle = '#dfe8f8'; c.beginPath(); c.moveTo(86, iy); c.lineTo(86, iy - 9); c.quadraticCurveTo(95, iy - 15, 104, iy - 9); c.lineTo(104, iy); c.closePath(); c.fill(); c.stroke();
    c.save(); c.globalCompositeOperation = 'lighter'; glowDot(c, 97, iy - 4, 9, '255,190,90'); c.restore();
    c.fillStyle = '#ffcf70'; c.beginPath(); c.moveTo(92, iy); c.lineTo(92, iy - 5.5); c.quadraticCurveTo(97.5, iy - 10, 103, iy - 5.5); c.lineTo(103, iy); c.closePath(); c.fill();
    c.fillStyle = '#ffcf70'; c.fillRect(50.5, 114.5, 3.4, 3); c.save(); c.globalCompositeOperation = 'lighter'; glowDot(c, 52.2, 116, 6, '255,200,110'); c.restore();
    c.fillStyle = '#3a3a44'; c.fillRect(73, 103, 2, 6);
    c.strokeStyle = '#1f6a34'; c.lineWidth = 1.2; c.beginPath(); c.arc(97.5, iy - 15.5, 2.6, 0, 7); c.stroke(); c.fillStyle = '#d8142a'; c.fillRect(96.6, iy - 13.4, 1.8, 1.4);
    for (let i = 0; i < 9; i++) { const x = ix - irx * 0.85 + i * (irx * 1.7 / 8), y = domeY(x) + 4; c.fillStyle = ['#ff4a4a', '#5aff7a', '#ffd36a', '#6aa8ff'][i % 4]; c.beginPath(); c.arc(x, y, 0.9, 0, 7); c.fill(); }
    c.fillStyle = '#8a5a2a'; c.fillRect(23.4, 121, 1.2, 12); c.fillRect(13.5, 117, 22, 4.4); c.fillStyle = '#fff6dc'; c.fillText('F. CHRISTMAS', 24.5, 119.3);
    // the sleigh, parked, its team standing in front
    c.fillStyle = 'rgba(60,80,120,.25)'; c.beginPath(); c.ellipse(222, 133, 38, 2.6, 0, 0, Math.PI * 2); c.fill();
    sleigh(c, 196, 127, 0.8, 0, false, { parked: true, driver: false });
    this.bd = { key, cv }; return cv;
  }
  /** The gift cam: every present coming in through the air, then down under its parachute into the snow by the igloo. Full screen, over everything. */
  drawCam(c: C, w: number, h: number, hint = '', waveHint = '') {
    this.words = [];
    if (this.cam < 0 || (this.camDone() && !this.hold)) return;
    const L = this.camLen(), t = Math.min(this.t - this.cam, this.hold ? L - 0.46 : Infinity), n = this.names.length, a = sstep(0, 0.35, t) * (1 - sstep(L - 0.45, L, t));
    c.save(); c.globalAlpha = a;
    let shake = 0; for (let i = 0; i < n; i++) { const u = (t - camStart(i, n)) / FALL_CAM; shake = Math.max(shake, u > 0.3 && u < 0.8 ? 1 - Math.abs(u - 0.5) * 2.5 : 0); }
    c.translate((Math.random() - 0.5) * 0.9 * shake * w / 320, (Math.random() - 0.5) * 0.9 * shake * h / 180);
    c.fillStyle = '#020510'; c.fillRect(-w, -h, w * 3, h * 3);
    c.drawImage(this.backdrop(w, h, c.getTransform().a * 320 / w), 0, 0, w, h);
    c.scale(w / 320, h / 180); // from here on, the cam's own 320 × 180 units
    // smoke from the stovepipe
    for (let i = 0; i < 3; i++) { const p = (t * 0.35 + i / 3) % 1; c.fillStyle = `rgba(220,228,240,${0.5 * (1 - p)})`; c.beginPath(); c.arc(74 + p * 6 + Math.sin(p * 6 + i) * 1.5, 101 - p * 22, 1.6 + p * 3, 0, 7); c.fill(); }
    // Father Christmas, by the door: he cheers each present in, and a wave
    let cheer = 0; for (let i = 0; i < Math.min(this.landed, n); i++) { const d = t - landAt(i, n); if (d >= 0 && d < 0.8) cheer = Math.max(cheer, 1 - d / 0.8); }
    const wv = this.waved >= 0 ? this.t - this.waved : -1; if (wv >= 0 && wv < 1.6) cheer = 1;
    fatherChristmas(c, FC[0], FC[1], this.t, cheer);
    // the presents, staggered: in through the air in a sheath of fire, then the parachute, then the snow
    for (let i = 0; i < n; i++) {
      const u = (t - camStart(i, n)) / FALL_CAM; if (u < 0) continue;
      const [box, rib] = wrapOf(this.names[i]), isElf = this.names[i] === ELF, sz = isElf ? 17 : n > 1 ? 9 + (i % 3) * 1.5 : 16, j = i % 4;
      const thing = (x: number, y: number, rot: number) => (isElf ? this.elf(c, x, y, sz, rot) : gift(c, x, y, sz, box, rib, rot));
      const p0 = [358 - 16 * j, -21.6 + 10.8 * (i % 3)], p1 = isElf ? [ELF_AT[0] - 6, 36] : n > 1 ? [150 + i * 18, 40 + (i % 3) * 8] : [170, 46]; // the elf opens its canopy above its spot, so it never drifts across Father Christmas
      const land = this.landing(i, n, sz);
      const at = (uu: number) => { const e = 1 - Math.pow(1 - clamp01(uu), 1.8); return [p0[0] + (p1[0] - p0[0]) * e, p0[1] + (p1[1] - p0[1]) * e]; }; // fast out of space, then slowed by the air
      const tl = t - landAt(i, n), lbl = this.names[i] + (this.rushed[i] ? ROOF : ''), px = n > 1 ? 4.2 : 6, col = this.rushed[i] ? '#ffb36a' : '#ffffff';
      if (u < 0.86) {
        const [x, y] = at(u), [xb, yb] = at(u - 0.03), heat = sstep(0.26, 0.42, u) * (1 - sstep(0.68, 0.84, u));
        if (heat > 0.01) plasma(c, x, y, x - xb, y - yb, heat, sz / 3.2);
        thing(x, y, i * 1.3 + u * 2);
        if (heat > 0.3 && !isElf) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha *= (heat - 0.3) * 0.8; gift(c, x, y, sz, '#ff8a3c', '#ffd36a', i * 1.3 + u * 2); c.restore(); }
      } else if (tl < 0) { // under the parachute, swaying down to its spot
        const d = (t - camStart(i, n) - FALL_CAM * 0.86) / DROP, e = ease(clamp01(d)), x = p1[0] + (land[0] - p1[0]) * e + Math.sin(this.t * 2.2 + i) * 3 * (1 - e), y = p1[1] + (land[1] - p1[1]) * e;
        if (isElf) chute(c, x, y + sz * 0.2, sz * 0.7, Math.min(1, d * 6), '#2f8a4a'); else chute(c, x, y, sz, Math.min(1, d * 6)); thing(x, y, Math.sin(this.t * 2 + i) * 0.15 * (1 - e));
        if (isElf) label(c, lbl, x - sz * 0.55, y - sz * 0.2, px, Math.min(1, d * 4), col, 'right'); else label(c, lbl, x + sz * 0.9, y - sz * 0.2, px, Math.min(1, d * 4), col); // the elf's on its left, clear of Father Christmas
      } else { // down: the parachute folds away, a puff of snow, and it sits where it landed
        if (tl < 0.4) { c.save(); c.globalAlpha *= 1 - tl / 0.4; if (isElf) chute(c, land[0] - tl * 15, land[1] + sz * 0.2 + tl * 6, sz * 0.7, 1 - tl / 0.4, '#2f8a4a'); else chute(c, land[0] - tl * 15, land[1] + tl * 6, sz, 1 - tl / 0.4); c.restore(); }
        if (tl < 0.6) for (let s = 0; s < 6; s++) { const an = Math.PI + (s / 5) * Math.PI, dd = tl * 14; c.fillStyle = `rgba(255,255,255,${0.9 * (1 - tl / 0.6)})`; c.beginPath(); c.arc(land[0] + Math.cos(an) * dd, land[1] + sz * 0.4 + Math.sin(an) * dd * 0.4, 0.9, 0, 7); c.fill(); }
        const sq = tl < 0.15 ? 0.85 + tl : 1, base = isElf ? sz * 0.5 : sz * 0.4; c.save(); c.translate(land[0], land[1] + base); c.scale(1 / sq, sq);
        if (isElf) this.elf(c, 0, -base, sz, 0, tl > 0.3 && tl < 3.3 ? 1 + Math.floor(tl * 9) % 6 : 0); else gift(c, 0, -base, sz, box, rib, this.rushed[i] ? 0.25 : 0); c.restore(); // the elf waves hello
        if (isElf) label(c, lbl, land[0] - sz * 0.45, land[1] - sz * 0.55, px, 1 - sstep(3, 3.6, tl), col, 'right'); // kept up while it waves
        else label(c, lbl, land[0], land[1] - sz * 0.85, px, n > 1 ? 1 - sstep(0.5, 1.1, tl) : 1, col, 'center');
      }
    }
    // the stowaway: a sheep in felt antlers, last, on a parachute of its own, to the front of the team
    if (n > 1) {
      const d = (t - sheepAt(n)) / DROP;
      if (d > 0) {
        const e = ease(clamp01(d)), x = SHEEP[0], y = 20 + (SHEEP[1] - 20) * e;
        if (d < 1) chute(c, x, y - 2, 5, Math.min(1, d * 6), '#3aa060');
        c.save(); c.translate(x, y); c.scale(0.8, 0.8); sheepArt(c, d < 1 ? this.t * 11 : 0); c.restore();
        const ds = (d - 1) * DROP; if (ds > 0) { label(c, '…baa.', x, y - 10, 4, sstep(0, 0.2, ds) * (1 - sstep(1.6, 1.9, ds)), '#cfd6ea', 'center'); label(c, 'That is not a reindeer.', FC[0], 92, 4.2, sstep(0.5, 0.7, ds), '#ffe98a', 'center'); }
      }
    }
    // a wave: a shower of stars over Father Christmas, and his greeting
    if (wv >= 0 && wv < 3.2) {
      c.save(); c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 40; i++) { const r = rnd(i * 7919 + 13); r(); const an = r() * 6.28, d = wv * (20 + r() * 60), al = Math.max(0, 1 - wv / 2.2); c.globalAlpha = a * al; glowDot(c, FC[0] + Math.cos(an) * d, 120 + Math.sin(an) * d + wv * wv * 8, 1 + r() * 1.5, ['255,90,90', '120,255,140', '255,220,120', '140,190,255'][i % 4]); }
      c.restore(); label(c, 'HO HO HO! MERRY CHRISTMAS!', FC[0], 100, 5, Math.min(1, wv * 3) * (1 - sstep(2.6, 3.2, wv)), '#ffe98a', 'center');
    }
    // the camera's own frame: bars, a recording light, and what this is
    c.fillStyle = '#000'; c.fillRect(-320, -180, 960, 180 + 15.3); c.fillRect(-320, 164.7, 960, 180);
    c.fillStyle = Math.floor(this.t * 2) % 2 ? '#ff3b30' : 'rgba(255,59,48,.35)'; c.beginPath(); c.arc(12.8, 7.6, 1.6, 0, 7); c.fill();
    this.word(c, 'GIFT CAM · NORTH POLE', 16, 7.6, 3.8, 1, '#ffffff');
    const np = this.np, word = WORDS[np - 1] || String(np), withElf = np < n;
    this.word(c, n > 1 ? `${word} PRESENTS${withElf ? ' AND AN ELF' : ''}, FOR FATHER CHRISTMAS` : 'YOUR PRESENT, AT THE NORTH POLE', 160, 7.6, 4.6, 1, '#ffe98a', 'center');
    if (hint) this.word(c, hint, 307, 172.4, 3.4, sstep(2, 2.4, t), '#aab4d4', 'right'); // in the bottom bar, clear of the page's corner buttons
    const done = t > landAt(n - 1, n) + 0.3;
    const foot = done ? (n > 1 ? `All ${word.toLowerCase()} ${this.rushed.some(Boolean) ? 'at the igloo' : 'in the snow'}${withElf ? ', and the elf' : ''}. Next: the last mile, by sleigh.` : 'Father Christmas has it. He knows the way to your chimney.') : 'Wrapped in heat-shield paper. Mind the igloo.';
    this.word(c, foot, 160, 172.4, 3.8, sstep(1.4, 2, t), '#cfd6ea', 'center');
    if (waveHint && this.waved < 0) this.word(c, waveHint, FC[0], 140, 3.4, sstep(0.8, 1.2, t) * (1 - sstep(4, 4.5, t)), '#ffe98a', 'center');
    c.restore();
  }
  /** Where present i of n comes to rest (its centre), `sz` big: two rows on the snow; one let go off the line, on the igloo's roof. */
  private landing(i: number, n: number, sz: number): [number, number] {
    if (this.rushed[i]) { const x = this.names[i] === ELF ? 92 : 56 + i * 5; return [x, domeY(x) - sz * (this.names[i] === ELF ? 0.45 : 0.3)]; }
    if (this.names[i] === ELF) return [ELF_AT[0], ELF_AT[1] - sz * 0.5]; // beside Father Christmas, by the door
    if (n === 1) return [160, 144 - sz * 0.4];
    return i < 3 ? [140 + i * 17, 139 - sz * 0.4] : [148 + (i - 3) * 17, 149 - sz * 0.4];
  }
}
/** When the gift cam lands present i of n, and when the stowaway's parachute appears, s. */
const landAt = (i: number, n: number) => camStart(i, n) + FALL_CAM * 0.86 + DROP;
const sheepAt = (n: number) => landAt(n - 1, n) + 0.5;
/** When the gift cam picks up present i of n, s. */
const camStart = (i: number, n: number) => 0.35 + i * Math.min(0.55, 2.9 / Math.max(1, n));

function glowDot(c: C, x: number, y: number, r: number, rgb: string) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},.95)`); g.addColorStop(0.35, `rgba(${rgb},.4)`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
/**
 * A body coming into the air at (x, y), moving along (vx, vy): a white-hot bow in front and a long soft tail of fire
 * behind, cooling from white through gold to red as it trails off, with sparks shed along it. Drawn as overlapping soft
 * blobs, so it has no hard edges; it flickers.
 */
function plasma(c: C, x: number, y: number, vx: number, vy: number, heat: number, k: number) {
  const l = Math.hypot(vx, vy) || 1, ux = vx / l, uy = vy / l, nx = -uy, ny = ux, L = k * 34 * heat, W = k * 3 * (0.6 + heat * 0.6), now = performance.now() / 1000, A = c.globalAlpha;
  c.save(); c.globalCompositeOperation = 'lighter';
  const N = 22;
  for (let i = N - 1; i >= 0; i--) { // the tail, from its cool end up to the body
    const u = i / (N - 1), d = L * u ** 1.15, wob = Math.sin(now * 23 + i * 1.7) * W * 0.25 * u, r = W * (1.25 - 0.85 * u) * (0.9 + 0.2 * Math.sin(now * 31 + i));
    const col = u < 0.18 ? '255,240,215' : u < 0.45 ? '255,190,95' : u < 0.75 ? '255,120,50' : '220,60,35';
    c.globalAlpha = A * heat * (1 - u) ** 0.9 * 0.38; glowDot(c, x - ux * d + nx * wob, y - uy * d + ny * wob, r * 1.6, col);
  }
  c.globalAlpha = A * heat; glowDot(c, x + ux * W * 0.6, y + uy * W * 0.6, W * 2.1 * (0.92 + 0.16 * Math.random()), '255,150,90'); // the bow of hot gas in front
  glowDot(c, x + ux * W * 0.45, y + uy * W * 0.45, W * 1.3, '255,250,235');
  for (let i = 0; i < 10; i++) { // sparks shed along the tail, each with a short streak
    const sd = (now * 1.7 + i * 0.137) % 1, d = L * (0.15 + sd * 0.9), sw = Math.sin(i * 12.9 + Math.floor(now * 1.7 + i * 0.137) * 7.1) * W * (0.6 + sd);
    const px = x - ux * d + nx * sw, py = y - uy * d + ny * sw; c.globalAlpha = A * heat * (1 - sd);
    c.strokeStyle = 'rgba(255,215,150,.9)'; c.lineWidth = k * 0.45; c.lineCap = 'round'; c.beginPath(); c.moveTo(px, py); c.lineTo(px - ux * k * 2.2, py - uy * k * 2.2); c.stroke();
  }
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
/** A round parachute, red (or `alt`) and white, opening over (x, y). */
function chute(c: C, x: number, y: number, s: number, open: number, alt = '#e8414a') {
  const R = s * 1.1 * (0.3 + 0.7 * open), top = y - s * 2.4;
  c.save(); c.strokeStyle = 'rgba(230,230,230,.8)'; c.lineWidth = s * 0.03; for (const d of [-1, -0.33, 0.33, 1]) { c.beginPath(); c.moveTo(x + d * R, top); c.lineTo(x, y - s * 0.4); c.stroke(); }
  for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#f4f4f4' : alt; c.beginPath(); c.moveTo(x - R + (i * 2 * R) / 6, top); c.lineTo(x - R + ((i + 1) * 2 * R) / 6, top); c.lineTo(x, top - R * 0.95); c.closePath(); c.fill(); }
  c.beginPath(); c.ellipse(x, top, R, R * 0.95, 0, Math.PI, 0); c.strokeStyle = '#0b0c12'; c.lineWidth = s * 0.05; c.stroke(); c.restore();
}
function label(c: C, s: string, x: number, y: number, px: number, a: number, col = '#ffffff', al: CanvasTextAlign = 'left') {
  if (a <= 0) return; c.save(); c.globalAlpha *= a; c.font = `700 ${px}px "Chakra Petch", system-ui, sans-serif`; c.textAlign = al; c.textBaseline = 'middle'; c.shadowColor = 'rgba(0,0,0,.85)'; c.shadowBlur = px * 0.5; c.fillStyle = col; c.fillText(s, x, y); c.restore();
}

/**
 * Father Christmas on his sleigh, four reindeer in front, going left to right at (x, y): the art is about 80 units long,
 * drawn `k` big. Folklore, nobody real; no named reindeer and no red nose.
 */
export function sleigh(c: C, x: number, y: number, k: number, t: number, sheep = false, opt: { parked?: boolean; driver?: boolean } = {}) {
  const mv = opt.parked ? 0 : 1, driver = opt.driver !== false;
  const OUT = '#0b0c12', ln = (x0: number, y0: number, x1: number, y1: number, col: string, wd: number) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = col; c.lineWidth = wd; c.stroke(); };
  const ell = (ex: number, ey: number, rx: number, ry: number, fill: string, rot = 0) => { c.beginPath(); c.ellipse(ex, ey, rx, ry, rot, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.35; c.stroke(); };
  c.save(); c.translate(x, y); c.scale(k, k); c.lineCap = 'round'; c.lineJoin = 'round';
  if (mv) { c.save(); c.globalCompositeOperation = 'lighter'; glowDot(c, 22, -4, 46, '255,214,150'); for (let i = 0; i < 18; i++) { const a = 1 - i / 18; c.globalAlpha = a; glowDot(c, -16 - i * 3.4, 5 + Math.sin(t * 3 + i * 0.8) * 1.6, 1.6 + a * 1.2, '255,226,140'); } c.restore(); } // the glow and the trail, in flight
  // a sheep in felt antlers, out in front: it got aboard in Act 1 and nobody checked (drawn where a fifth reindeer would be)
  if (sheep) { const dx = 22 + 4 * 12, dy = -2 + Math.sin(t * 9 + 4.4) * 1.4; ln(10, -4, dx - 4, dy, '#d8b04a', 0.3); c.save(); c.translate(dx, dy); sheepArt(c, t * 11 + 5.3); c.restore(); }
  // reindeer, galloping: the back one first so the front ones are on top
  for (let i = 3; i >= 0; i--) {
    const dx = 22 + i * 12, dy = -3 + Math.sin(t * 9 + i * 1.1) * 1.2 * mv, ph = (t * 11 + i * 0.9) * mv;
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
  // the sack, Father Christmas (unless he is out of it), the sleigh
  ell(-9, -7, 4, 4.8, '#7a4a22'); c.save(); c.translate(-9.4, -11.6); c.rotate(-0.3); c.fillStyle = '#2f8fd8'; c.fillRect(-1.6, -1.6, 3.2, 2.6); c.fillStyle = '#ffd36a'; c.fillRect(-0.3, -1.6, 0.6, 2.6); c.restore();
  if (driver) { // Father Christmas himself, waving
    ell(-2, -7, 4.2, 4.6, '#d8142a'); ln(-6, -5.6, 2, -5.6, '#1b1b22', 1); c.fillStyle = '#ffd36a'; c.fillRect(-2.6, -6.1, 1.2, 1);
    const wave = -1.2 + 0.55 * Math.sin(t * 6), hx = 0.6 + Math.cos(wave) * 5, hy = -9.6 + Math.sin(wave) * 5; ln(0.4, -9.6, hx, hy, '#d8142a', 2); ln(hx, hy, hx + Math.cos(wave) * 0.6, hy + Math.sin(wave) * 0.6, '#ffffff', 2.2); ell(hx + Math.cos(wave) * 1.6, hy + Math.sin(wave) * 1.6, 1.1, 1.1, '#2a1a10');
    ell(-1.4, -13.4, 2.6, 2.6, '#f2c8a0'); ell(-1.2, -11.2, 3, 2.6, '#ffffff'); ell(-0.6, -13.2, 0.6, 0.5, '#e88a7a'); c.fillStyle = OUT; c.fillRect(-0.2, -14.6, 0.5, 0.5);
    c.beginPath(); c.moveTo(-4, -14.8); c.lineTo(1.2, -14.8); c.quadraticCurveTo(-2, -20, -7.4, -17 + Math.sin(t * 5) * 0.8); c.closePath(); c.fillStyle = '#d8142a'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.35; c.stroke();
    ell(-7.6, -16.8 + Math.sin(t * 5) * 0.8, 1, 1, '#ffffff'); c.fillStyle = '#ffffff'; c.beginPath(); (c as any).roundRect(-4.6, -15.6, 6.4, 1.6, 0.8); c.fill();
  }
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

/** The sheep in felt antlers, centred on its body, in the sleigh's units; `ph` swings its legs (0: standing). */
export function sheepArt(c: C, ph: number) {
  const OUT = '#0b0c12', ln = (x0: number, y0: number, x1: number, y1: number, col: string, wd: number) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = col; c.lineWidth = wd; c.stroke(); };
  const ell = (ex: number, ey: number, rx: number, ry: number, fill: string, rot = 0) => { c.beginPath(); c.ellipse(ex, ey, rx, ry, rot, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.35; c.stroke(); };
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [lx, sg] of [[-2.8, 1], [-1.6, -1], [1.8, -1], [3, 1]] as [number, number][]) { const a = Math.sin(ph * (sg > 0 ? 1 : 1.3)) * 0.9 * sg; ln(lx, 1.6, lx + Math.sin(a) * 3.4, 1.6 + Math.cos(a) * 3.4, '#22201e', 0.9); }
  ell(0, 0, 5.2, 3.2, '#f1ece0'); for (const [wx, wy] of [[-3, -1.6], [-0.6, -2.4], [2, -1.8], [-2, 1.4], [1.4, 1.6]]) ell(wx, wy, 1.4, 1.1, '#f7f3ea');
  ell(5.6, -2.4, 1.8, 1.3, '#22201e', 0.3); c.fillStyle = '#ffffff'; c.fillRect(6.2, -3, 0.5, 0.5);
  c.save(); c.translate(5.2, -3.4); c.rotate(0.25); for (const [x0, y0, x1, y1] of [[0, 0, -1.2, -3.4], [-1.2, -3.4, -2.4, -4.4], [-0.8, -2.2, 0.4, -3.4], [0.8, 0, 1.4, -3.2], [1.4, -3.2, 2.6, -3.8]]) ln(x0, y0, x1, y1, '#8a5a2a', 0.55); c.restore();
  c.fillStyle = '#ffd36a'; c.beginPath(); c.arc(4.6, -0.6, 0.55, 0, 7); c.fill();
  c.restore();
}
/** Father Christmas on foot, standing at (x, y) (his boots), about 12 units wide and 22 tall: he waves, and `cheer` (0..1) throws both arms up and bounces him; `phone`, a telephone handset at his ear instead. Folklore, nobody real. */
export function fatherChristmas(c: C, x: number, y: number, t: number, cheer: number, phone = false) {
  const OUT = '#0b0c12', RED = '#d8142a', ln = (x0: number, y0: number, x1: number, y1: number, col: string, wd: number) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = col; c.lineWidth = wd; c.stroke(); };
  const ell = (ex: number, ey: number, rx: number, ry: number, fill: string, rot = 0) => { c.beginPath(); c.ellipse(ex, ey, rx, ry, rot, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.35; c.stroke(); };
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  c.fillStyle = 'rgba(60,80,120,.3)'; c.beginPath(); c.ellipse(x, y + 0.4, 6, 1.2, 0, 0, Math.PI * 2); c.fill();
  c.translate(x, y - cheer * 1.5 * Math.abs(Math.sin(t * 10)));
  ln(-2, -6, -2.4, -1.2, RED, 2.4); ln(2, -6, 2.4, -1.2, RED, 2.4);
  ell(-2.6, -0.8, 2.1, 1.1, '#1b1b22'); ell(2.6, -0.8, 2.1, 1.1, '#1b1b22');
  // the arms: one waving, or both up for a cheer
  const arm = (sx: number, ang: number) => { const hx = sx + Math.cos(ang) * 5, hy = -13 + Math.sin(ang) * 5; ln(sx, -13, hx, hy, RED, 2); ell(hx + Math.cos(ang) * 0.8, hy + Math.sin(ang) * 0.8, 1, 1, '#2a1a10'); };
  arm(-3.6, cheer > 0 ? Math.PI + 1 : Math.PI - 1.2); if (phone) { ln(3.6, -13, 6.6, -13.6, RED, 2); ln(6.6, -13.6, 4.4, -17, RED, 2); } else arm(3.6, cheer > 0 ? -1 : -1.1 + 0.5 * Math.sin(t * 6)); // on the phone: the elbow out, the hand at his ear
  ell(0, -10, 4.8, 5.6, RED); c.fillStyle = '#ffffff'; c.fillRect(-4.4, -5.6, 8.8, 1.4); c.fillRect(-0.6, -15, 1.2, 9.6);
  ln(-4.6, -9.4, 4.6, -9.4, '#1b1b22', 1.2); c.fillStyle = '#ffd36a'; c.fillRect(-0.9, -10, 1.8, 1.2);
  ell(0, -18, 2.6, 2.6, '#f2c8a0'); ell(0, -15.8, 3, 2.8, '#ffffff'); ell(0.4, -17.6, 0.6, 0.5, '#e88a7a'); c.fillStyle = OUT; c.fillRect(-1.1, -19, 0.5, 0.5); c.fillRect(0.9, -19, 0.5, 0.5);
  c.beginPath(); c.moveTo(-2.8, -19.6); c.lineTo(2.8, -19.6); c.quadraticCurveTo(1, -24, -4, -22.6 + Math.sin(t * 5) * 0.6); c.closePath(); c.fillStyle = RED; c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.35; c.stroke();
  ell(-4.2, -22.4 + Math.sin(t * 5) * 0.6, 1, 1, '#ffffff'); c.fillStyle = '#ffffff'; c.beginPath(); (c as any).roundRect(-3.2, -20.4, 6.4, 1.5, 0.75); c.fill();
  if (phone) { c.save(); c.translate(3.6, -17.6); c.rotate(-0.15); c.fillStyle = '#c8102e'; c.strokeStyle = OUT; c.lineWidth = 0.35; c.beginPath(); (c as any).roundRect(-0.8, -3.2, 1.6, 6.4, 0.7); c.fill(); c.stroke(); ell(0.3, -3, 1.3, 0.9, '#c8102e'); ell(0.3, 3, 1.3, 0.9, '#c8102e'); c.restore(); ell(4.6, -16.6, 1, 1, '#2a1a10'); } // an old red telephone handset
  c.restore();
}

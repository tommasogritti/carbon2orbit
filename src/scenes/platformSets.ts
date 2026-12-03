// The indoor platform sets' boards, panels, screens and lettering (drawn into the atlas the shader reads), and each set's light
// (gfx3d/platformIndoor.ts draws the rooms). Every word here is one the level's plain backdrop shows (backdrops.ts), on the
// thing it names; the drawings on screens and boards follow the plain backdrop's too.
import { text, rr, OUT } from '../art';
import { norm } from '../gfx3d/engine';
import type { Sign, SetLight } from './platform3d';

type C = CanvasRenderingContext2D;
const font = (c: C, px: number, weight = 700) => { c.font = `${weight} ${px}px "Chakra Petch"`; };
/** A clock face showing h:m. */
function clock(c: C, w: number, h: number, hr: number, min: number, face = '#f4f2ea', ink = '#15171f') {
  const r = Math.min(w, h) * 0.46, cx = w / 2, cy = h / 2;
  c.fillStyle = face; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill(); c.lineWidth = r * 0.08; c.strokeStyle = ink; c.stroke();
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.lineWidth = r * (i % 3 ? 0.03 : 0.06); c.beginPath(); c.moveTo(cx + Math.sin(a) * r * 0.8, cy - Math.cos(a) * r * 0.8); c.lineTo(cx + Math.sin(a) * r * 0.92, cy - Math.cos(a) * r * 0.92); c.stroke(); }
  const ha = ((hr % 12) + min / 60) / 12 * Math.PI * 2, ma = (min / 60) * Math.PI * 2; c.lineCap = 'round';
  c.lineWidth = r * 0.08; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.sin(ha) * r * 0.5, cy - Math.cos(ha) * r * 0.5); c.stroke();
  c.lineWidth = r * 0.05; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.sin(ma) * r * 0.78, cy - Math.cos(ma) * r * 0.78); c.stroke();
}
/** A panel's background with a thin frame. */
function plate(c: C, w: number, h: number, bg: string, edge = OUT) { rr(c, 0, 0, w, h, Math.min(w, h) * 0.05, bg, edge, Math.min(w, h) * 0.03); }

/** A line of text fitted to a width: px is the largest size, shrunk until it fits. */
function say(c: C, s: string, x: number, y: number, px: number, col: string, maxW: number, align: CanvasTextAlign = 'left', weight = 600) {
  font(c, px, weight); const k = Math.min(1, maxW / Math.max(1, c.measureText(s).width)); font(c, px * k, weight);
  c.fillStyle = col; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y);
}
/** The flags, drawn into a box at (x, y), w by h. */
function usFlag(c: C, x: number, y: number, w: number, h: number) {
  for (let i = 0; i < 13; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#b22234'; c.fillRect(x, y + (i * h) / 13, w, h / 13 + 0.5); }
  const cw = w * 0.4, ch = (h * 7) / 13; c.fillStyle = '#3c3b6e'; c.fillRect(x, y, cw, ch); c.fillStyle = '#ffffff';
  for (let r = 0; r < 9; r++) for (let k = 0; k < (r % 2 ? 5 : 6); k++) { c.beginPath(); c.arc(x + cw * ((r % 2 ? 2 : 1) + k * 2) / 12, y + ch * (r + 1) / 10, Math.max(0.6, ch * 0.035), 0, Math.PI * 2); c.fill(); }
}
function star(c: C, x: number, y: number, r: number, fill: string, edge?: string) {
  c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.4 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath();
  if (edge) { c.lineWidth = r * 0.3; c.strokeStyle = edge; c.stroke(); } c.fillStyle = fill; c.fill();
}
function nzFlag(c: C, x: number, y: number, w: number, h: number) {
  c.fillStyle = '#00247d'; c.fillRect(x, y, w, h); const cw = w / 2, ch = h / 2;
  c.save(); c.beginPath(); c.rect(x, y, cw, ch); c.clip(); c.lineCap = 'butt';
  const diag = (col: string, lw: number) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(x, y); c.lineTo(x + cw, y + ch); c.moveTo(x + cw, y); c.lineTo(x, y + ch); c.stroke(); };
  diag('#ffffff', ch * 0.2); diag('#cc142b', ch * 0.07);
  c.fillStyle = '#ffffff'; c.fillRect(x + cw / 2 - ch * 0.17, y, ch * 0.34, ch); c.fillRect(x, y + ch / 2 - ch * 0.17, cw, ch * 0.34);
  c.fillStyle = '#cc142b'; c.fillRect(x + cw / 2 - ch * 0.1, y, ch * 0.2, ch); c.fillRect(x, y + ch / 2 - ch * 0.1, cw, ch * 0.2); c.restore();
  for (const [sx, sy, r] of [[0.75, 0.2, 0.07], [0.64, 0.46, 0.06], [0.86, 0.41, 0.055], [0.75, 0.8, 0.075]]) star(c, x + w * sx, y + h * sy, h * r, '#cc142b', '#ffffff');
}

// ---------------------------------------------------------------- 2: the workshop
const WORKSHOP: Sign[] = [
  { at: [4.5, 9.2, -13.94], hw: 2.6, hh: 0.35, kind: 2, a: 'APPLIANCE WORKS', bg: '#1a2747', fg: '#c9d3e6' },
  { at: [11, 6.6, -13.94], hw: 0.45, hh: 0.45, kind: 2, draw: (c, w, h) => { c.fillStyle = '#2a2e3a'; c.fillRect(0, 0, w, h); clock(c, w, h, 11, 40); } },   // twenty to midnight
  { at: [13.6, 4.6, -13.94], hw: 0.7, hh: 0.95, kind: 2, draw: (c, w, h) => { plate(c, w, h, '#5b6275');
    text(c, 'TIME CARDS', w / 2, h * 0.08, h * 0.07, '#f4f2ea', 700); text(c, '1999', w / 2, h * 0.16, h * 0.06, '#ffe98a', 700);
    for (let r = 0; r < 6; r++) for (let k = 0; k < 4; k++) { const x = w * (0.1 + k * 0.21), y = h * (0.24 + r * 0.12); rr(c, x, y, w * 0.17, h * 0.1, 2, '#3a3f4f'); rr(c, x + w * 0.02, y - h * 0.02, w * 0.13, h * 0.09, 2, (r * 4 + k) % 5 ? '#f4f2ea' : '#ffe98a'); } } },
  { at: [20.5, 9.0, -5.0], hw: 1.7, hh: 0.35, kind: 2, a: 'TOOL & DIE', bg: '#f2d14a', fg: '#15171f' },
  { at: [29.6, 5.9, -13.94], hw: 2.4, hh: 1.3, kind: 2, draw: (c, w, h) => { plate(c, w, h, '#7a5a34'); c.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < h; y += h / 14) for (let x = 0; x < w; x += w / 26) c.fillRect(x + 3, y + 3, 3, 3);   // a pegboard of tools
    const tl = (x: number, y: number, l: number, col: string, head: number) => { c.fillStyle = col; c.fillRect(w * x - 4, h * y, 8, h * l); c.fillRect(w * x - head / 2, h * y, head, 14); };
    for (let k = 0; k < 9; k++) tl(0.08 + k * 0.1, 0.12, 0.35 + (k % 3) * 0.08, k % 2 ? '#aab2c0' : '#d8452e', 18 + (k % 3) * 8);
    for (let k = 0; k < 6; k++) { c.fillStyle = '#c9ccd2'; c.beginPath(); c.arc(w * (0.12 + k * 0.15), h * 0.78, 10 + k * 3, 0, Math.PI * 2); c.fill(); } } },
  { at: [44, 8.6, -4.6], hw: 2.4, hh: 0.35, kind: 2, a: 'DISHDRAWER LINE', bg: '#e8ecf2', fg: '#1d2a44' },
  { at: [52.6, 1.95, -4.27], hw: 0.3, hh: 0.35, kind: 0, glow: 0.3, tol: 0.06, draw: (c, w, h) => { c.fillStyle = '#04140a'; c.fillRect(0, 0, w, h); c.fillStyle = '#7cf08a'; for (let k = 0; k < 6; k++) c.fillRect(w * 0.12, h * (0.12 + k * 0.13), w * (0.3 + 0.5 * ((k * 37) % 10) / 10), h * 0.05); } },
  { at: [55.0, 5.0, -13.94], hw: 2.0, hh: 1.25, kind: 2, draw: (c, w, h) => { plate(c, w, h, '#f4f6f8', '#8b93a7');   // the whiteboard: the rocket equation, a sketch, a question
    font(c, h * 0.12); c.fillStyle = '#1d3a7a'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('Δv = vₑ ln(m₀ / m₁)', w * 0.06, h * 0.16);
    c.strokeStyle = '#c8102e'; c.lineWidth = 4; c.beginPath(); c.moveTo(w * 0.2, h * 0.85); c.lineTo(w * 0.2, h * 0.45); c.lineTo(w * 0.25, h * 0.33); c.lineTo(w * 0.3, h * 0.45); c.lineTo(w * 0.3, h * 0.85); c.stroke();
    c.strokeStyle = '#1d3a7a'; c.beginPath(); c.moveTo(w * 0.45, h * 0.85); c.lineTo(w * 0.92, h * 0.85); c.moveTo(w * 0.45, h * 0.85); c.lineTo(w * 0.45, h * 0.35); c.stroke();
    c.strokeStyle = '#2f7a47'; c.beginPath(); c.moveTo(w * 0.45, h * 0.8); c.quadraticCurveTo(w * 0.6, h * 0.45, w * 0.9, h * 0.4); c.stroke();
    font(c, h * 0.09); c.fillStyle = '#1d3a7a'; c.fillText('Isp ?', w * 0.72, h * 0.62); } },
  { at: [58.4, 5.3, -13.94], hw: 0.65, hh: 0.95, kind: 2, draw: (c, w, h) => { plate(c, w, h, '#0b0c12', '#5b6275');   // a poster of the Moon
    const g = c.createRadialGradient(w * 0.42, h * 0.38, 2, w * 0.5, h * 0.42, w * 0.38); g.addColorStop(0, '#f4f2ea'); g.addColorStop(1, '#8b8f99'); c.fillStyle = g; c.beginPath(); c.arc(w * 0.5, h * 0.42, w * 0.36, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(60,64,72,.45)'; for (const [x, y, r] of [[0.4, 0.35, 0.07], [0.6, 0.48, 0.05], [0.46, 0.55, 0.04]]) { c.beginPath(); c.arc(w * x, h * y, w * r, 0, Math.PI * 2); c.fill(); }
    text(c, 'TE MARAMA', w / 2, h * 0.88, h * 0.07, '#f4f2ea', 700); } },
  { at: [57.0, 2.19, -6.5], hw: 1.05, hh: 0.33, kind: 0, tol: 0.6, draw: (c, w, h) => { c.fillStyle = '#1c4d8a'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 1;   // the bike on blueprint
    for (let x = 0; x < w; x += 12) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 12) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.strokeStyle = '#e8f0ff'; c.lineWidth = 3; for (const x of [0.3, 0.7]) { c.beginPath(); c.arc(w * x, h * 0.62, h * 0.24, 0, Math.PI * 2); c.stroke(); }
    c.beginPath(); c.moveTo(w * 0.3, h * 0.62); c.lineTo(w * 0.48, h * 0.3); c.lineTo(w * 0.7, h * 0.62); c.moveTo(w * 0.36, h * 0.42); c.lineTo(w * 0.66, h * 0.42); c.stroke(); } },
  { at: [54.2, 2.02, -6.44], hw: 0.32, hh: 0.26, kind: 0, glow: 0.35, tol: 0.08, draw: (c, w, h) => { c.fillStyle = '#021006'; c.fillRect(0, 0, w, h); c.strokeStyle = '#7cf08a'; c.lineWidth = 2;   // the CAD screen: the bike in wireframe
    for (const x of [0.3, 0.7]) { c.beginPath(); c.ellipse(w * x, h * 0.62, w * 0.14, h * 0.22, 0, 0, Math.PI * 2); c.stroke(); } c.beginPath(); c.moveTo(w * 0.3, h * 0.62); c.lineTo(w * 0.5, h * 0.3); c.lineTo(w * 0.7, h * 0.62); c.stroke(); } },
  { at: [70.6, 6.0, -13.94], hw: 1.5, hh: 0.5, kind: 2, a: 'NO PROPELLANT', b: 'MIXING ON SITE', bg: '#f4f2ea', fg: '#c8102e', sub: '#c8102e' },
  { at: [67.6, 3.2, -13.97], hw: 1.6, hh: 1.6, kind: 0, tol: 0.1, draw: (c, w, h) => { c.save(); c.translate(w / 2, h * 0.75); c.scale(0.6, 1); const g = c.createRadialGradient(0, 0, 4, 0, 0, w * 0.5); g.addColorStop(0, 'rgba(8,6,4,.85)'); g.addColorStop(0.5, 'rgba(12,9,6,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-w, -h, 2 * w, 2 * h); c.restore();   // a scorch mark: a plume up the wall
    let sd = 3; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); for (let k = 0; k < 7; k++) { const x = w * (0.38 + 0.24 * rnd()), g2 = c.createLinearGradient(0, h * 0.75, 0, h * (0.1 + 0.3 * rnd())); g2.addColorStop(0, 'rgba(10,8,6,.5)'); g2.addColorStop(1, 'rgba(10,8,6,0)'); c.strokeStyle = g2; c.lineWidth = w * (0.015 + 0.03 * rnd()); c.beginPath(); c.moveTo(x, h * 0.75); c.quadraticCurveTo(x + w * (rnd() - 0.5) * 0.2, h * 0.45, x + w * (rnd() - 0.5) * 0.25, h * (0.12 + 0.25 * rnd())); c.stroke(); } } },
  { at: [74.4, 1.6, -3.6], hw: 0.5, hh: 0.25, kind: 1, a: 'TRAINING', b: 'PROJECT', bg: '#f4f2ea', fg: '#15171f', sub: '#15171f' },
  { at: [79, 5.6, -13.94], hw: 1.0, hh: 0.25, kind: 2, a: 'PRINCES ST', bg: '#1f5a34', fg: '#ffffff' },
];

// ---------------------------------------------------------------- 3: the factory
const MISSIONS_2019 = ['Two Thumbs Up', 'That’s a Funny Looking Cactus', 'Make It Rain', 'Look Ma, No Hands', 'As The Crow Flies', 'Running Out Of Fingers'];
/** The words on an Electron's side, as the plain backdrop paints it: the flags, then the name. */
const electronSide = (c: C, w: number, h: number) => { usFlag(c, w * 0.04, h * 0.3, h * 0.6, h * 0.4); nzFlag(c, w * 0.04 + h * 0.7, h * 0.3, h * 0.8, h * 0.4); say(c, 'ELECTRON', w * 0.62, h * 0.52, h * 0.62, '#f4f6fa', w * 0.6, 'center', 700); };
const FACTORY: Sign[] = [
  { at: [6.5, 10.3, -17.94], hw: 4.0, hh: 0.42, kind: 2, a: 'AUCKLAND · PRODUCTION COMPLEX', bg: '#15171f', fg: '#ffffff' },
  { at: [16.6, 4.3, -17.94], hw: 2.1, hh: 2.6, kind: 2, draw: (c, w, h) => { plate(c, w, h, '#f4f6fa', '#8b93a7');   // the year so far
    say(c, '2019', w / 2, h * 0.09, h * 0.08, '#c8102e', w * 0.8, 'center', 700); c.fillStyle = '#8b93a7'; c.fillRect(w * 0.08, h * 0.155, w * 0.84, Math.max(1, h * 0.005));
    MISSIONS_2019.forEach((m, i) => { const y = h * (0.24 + i * 0.115), r = h * 0.026, x = w * 0.11;
      if (i < 5) { c.fillStyle = '#2f9a4c'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = r * 0.3; c.beginPath(); c.moveTo(x - r * 0.5, y); c.lineTo(x - r * 0.1, y + r * 0.4); c.lineTo(x + r * 0.55, y - r * 0.45); c.stroke(); }
      else { c.strokeStyle = '#8b93a7'; c.lineWidth = r * 0.25; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); }
      say(c, m, w * 0.18, y, h * 0.048, i < 5 ? '#15171f' : '#8b93a7', w * 0.76); });
    say(c, 'next: December', w * 0.92, h * 0.94, h * 0.036, '#c8102e', w * 0.6, 'right', 700); } },
  { at: [24.5, 8.3, -17.94], hw: 2.6, hh: 0.4, kind: 2, a: 'BY HAND: 400+ HOURS', bg: '#8a6238', fg: '#ffffff' },
  { at: [24.5, 6.9, -15.0], hw: 1.15, hh: 0.22, kind: 2, a: 'CARBON FIBRE', bg: '#e8ecf2', fg: '#5b6275' },
  { at: [31.5, 4.4, -17.94], hw: 1.9, hh: 1.4, kind: 2, draw: (c, w, h) => { plate(c, w, h, '#f4f6fa', '#8b93a7');   // a tally of the hours, by hand
    say(c, 'HOURS PER ROCKET', w / 2, h * 0.12, h * 0.1, '#5b6275', w * 0.86, 'center', 700); c.strokeStyle = '#15171f'; c.lineWidth = Math.max(1.5, h * 0.012);
    for (let i = 0; i < 40; i++) { const x = w * (0.1 + (i % 20) * 0.042), y = h * (0.3 + Math.floor(i / 20) * 0.24); c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + h * 0.16); c.stroke();
      if (i % 5 === 4) { c.beginPath(); c.moveTo(x - w * 0.18, y + h * 0.13); c.lineTo(x + w * 0.01, y + h * 0.03); c.stroke(); } }
    say(c, '… × 10', w * 0.9, h * 0.86, h * 0.1, '#c8102e', w * 0.4, 'right', 700); } },
  { at: [43, 7.76, -11.04], hw: 1.6, hh: 0.3, kind: 2, a: 'CURE OVEN', bg: '#c8102e', fg: '#ffffff' },
  { at: [46.4, 9.6, -9.0], hw: 1.45, hh: 0.76, kind: 2, draw: (c, w, h) => usFlag(c, 0, 0, w, h) },
  { at: [49.9, 9.6, -9.0], hw: 1.45, hh: 0.725, kind: 2, draw: (c, w, h) => nzFlag(c, 0, 0, w, h) },
  { at: [56, 8.3, -17.94], hw: 3.6, hh: 0.42, kind: 2, a: 'ONE EVERY 30 DAYS  →  GOAL: ONE A WEEK', bg: '#1f5a34', fg: '#ffffff' },
  { at: [53.5, 1.92, -8.9], hw: 2.6, hh: 0.34, tol: 0.35, draw: electronSide },
  { at: [55.3, 4.55, -14.3], hw: 2.6, hh: 0.34, tol: 0.35, draw: electronSide },
  { at: [66.8, 1.3, -6.59], hw: 0.7, hh: 0.5, tol: 0.06, draw: (c, w, h) => {   // stencilled on the crate
    say(c, 'RUTHERFORD ×10', w / 2, h * 0.2, h * 0.17, '#3a2715', w * 0.92, 'center', 700); say(c, 'HUNTINGTON', w / 2, h * 0.55, h * 0.15, '#3a2715', w * 0.8, 'center', 700); say(c, 'BEACH, CA', w / 2, h * 0.78, h * 0.15, '#3a2715', w * 0.8, 'center', 700); } },
  { at: [80.5, 6.95, -10.88], hw: 1.5, hh: 0.3, kind: 2, a: 'CLEAN ROOM', bg: '#4d9be8', fg: '#ffffff' },
  { at: [82.6, 3.6, -17.94], hw: 0.55, hh: 0.75, kind: 2, draw: (c, w, h) => { plate(c, w, h, '#0b1024', '#f4f6fa');   // Photon, its first flight
    const g = c.createLinearGradient(w * 0.35, h * 0.2, w * 0.65, h * 0.45); g.addColorStop(0, '#f2d14a'); g.addColorStop(1, '#a8801c'); c.fillStyle = g; c.beginPath(); c.arc(w / 2, h * 0.34, w * 0.22, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#30508a'; c.fillRect(w * 0.08, h * 0.3, w * 0.17, h * 0.09); c.fillRect(w * 0.75, h * 0.3, w * 0.17, h * 0.09);
    say(c, 'PHOTON', w / 2, h * 0.68, h * 0.1, '#ffffff', w * 0.84, 'center', 700); say(c, 'APR 2019', w / 2, h * 0.82, h * 0.07, '#aab4d4', w * 0.7, 'center', 600); } },
  { at: [88.2, 8.5, -17.94], hw: 1.5, hh: 0.6, kind: 2, a: 'ROSIE', bg: '#c8102e', fg: '#ffffff' },
  { at: [104, 8.5, -17.94], hw: 2.0, hh: 0.72, kind: 3, glow: 0.6, draw: (c, w, h) => { c.fillStyle = '#07090f'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8b93a7'; c.lineWidth = h * 0.03; c.strokeRect(0, 0, w, h);
    say(c, '12:00:00', w / 2, h * 0.42, h * 0.5, '#7cf08a', w * 0.86, 'center', 700); say(c, 'HOURS PER ROCKET', w / 2, h * 0.82, h * 0.16, '#7cc56b', w * 0.8, 'center', 700); } },
  { at: [95, 6.5, -18.0], hw: 2.4, hh: 0.3, tol: 0.1, a: '140 m² · SIX AXES', fg: '#3c465a' },
  { at: [95, 5.9, -18.0], hw: 2.5, hh: 0.2, tol: 0.1, a: 'MARK · CUT · DRILL · MILL · SAND', fg: '#4a5468' },
];

// ---------------------------------------------------------------- 4: the listing
/** The far wall's screen: Times Square at the opening, live, the curved tower welcoming the ticker (the plain backdrop's). */
function timesSquare(c: C, w: number, h: number) {
  const top = h * 0.1, g = c.createLinearGradient(0, top, 0, h); g.addColorStop(0, '#2f5fb0'); g.addColorStop(0.6, '#8ec0ee'); g.addColorStop(1, '#f0d9b8'); c.fillStyle = g; c.fillRect(0, top, w, h - top);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [x, bw, bh, col] of [[0, 0.16, 0.82, '#3a4563'], [0.13, 0.12, 0.66, '#4b5878'], [0.64, 0.14, 0.86, '#34405e'], [0.76, 0.16, 0.7, '#46527a'], [0.89, 0.12, 0.92, '#2c3652']] as [number, number, number, string][]) {
    c.fillStyle = col; c.fillRect(w * x, h * (1 - bh), w * bw, h * bh);
    for (let y = h * (1 - bh) + 6; y < h * 0.88; y += h * 0.042) for (let wx = w * x + 4; wx < w * (x + bw) - 6; wx += w * 0.024) if (rnd() < 0.6) { c.fillStyle = rnd() < 0.3 ? '#ffe98a' : 'rgba(190,220,255,.55)'; c.fillRect(wx, y, w * 0.012, h * 0.022); } }
  c.fillStyle = '#c8102e'; c.fillRect(w * 0.77, h * 0.48, w * 0.13, h * 0.1); c.fillStyle = '#2f9d8f'; c.fillRect(w * 0.65, h * 0.64, w * 0.11, h * 0.08); c.fillStyle = '#f2d14a'; c.fillRect(w * 0.9, h * 0.66, w * 0.08, h * 0.15);
  const tx = w * 0.29, tw = w * 0.29, tg = c.createLinearGradient(tx, 0, tx + tw, 0); tg.addColorStop(0, '#0a1430'); tg.addColorStop(0.3, '#1b4fb0'); tg.addColorStop(0.55, '#3f8ff0'); tg.addColorStop(1, '#0a1430');
  rr(c, tx, h * 0.19, tw, h * 0.85, tw * 0.09, tg); c.fillStyle = 'rgba(0,0,0,.2)'; for (let y = h * 0.22; y < h; y += h * 0.035) c.fillRect(tx, y, tw, 1.5);
  say(c, 'RKLB', tx + tw / 2, h * 0.36, h * 0.12, '#ffffff', tw * 0.8, 'center', 700); say(c, 'WELCOME', tx + tw / 2, h * 0.46, h * 0.04, '#ffe98a', tw * 0.6, 'center', 700);
  const rx = tx + tw / 2; c.fillStyle = '#f4f6fa'; c.beginPath(); c.moveTo(rx, h * 0.53); c.lineTo(rx - tw * 0.04, h * 0.6); c.lineTo(rx - tw * 0.04, h * 0.78); c.lineTo(rx + tw * 0.04, h * 0.78); c.lineTo(rx + tw * 0.04, h * 0.6); c.closePath(); c.fill();
  c.fillStyle = '#ffb347'; c.beginPath(); c.moveTo(rx - tw * 0.03, h * 0.78); c.lineTo(rx + tw * 0.03, h * 0.78); c.lineTo(rx, h * 0.86); c.closePath(); c.fill();
  say(c, '▲ LISTED TODAY', rx, h * 0.92, h * 0.035, '#7cc56b', tw * 0.7, 'center', 700);
  c.fillStyle = '#2a2e3c'; c.fillRect(0, h * 0.96, w, h * 0.04); c.fillStyle = '#f2c230'; rr(c, w * 0.08, h * 0.89, w * 0.1, h * 0.07, h * 0.015, '#f2c230');   // the street, a taxi
  c.fillStyle = 'rgba(0,0,0,.08)'; for (let y = top; y < h; y += 4) c.fillRect(0, y, w, 1.5);   // scan lines
  c.fillStyle = '#0b0e18'; c.fillRect(0, 0, w, top); c.fillStyle = '#ff5a4a'; c.beginPath(); c.arc(w * 0.03, top / 2, top * 0.22, 0, Math.PI * 2); c.fill();
  say(c, 'LIVE · NASDAQ MARKETSITE · TIMES SQUARE, NEW YORK', w * 0.06, top / 2, top * 0.55, '#ffffff', w * 0.9, 'left', 700);
}
const LISTING: Sign[] = [
  { at: [3.6, 8.3, -14], hw: 3.4, hh: 0.42, kind: 2, a: 'LONG BEACH · HEADQUARTERS', bg: '#101624', fg: '#ffffff' },
  { at: [10.8, 8.3, -14], hw: 3.0, hh: 0.42, kind: 2, a: 'RUTHERFORD PRODUCTION', bg: '#1f5a34', fg: '#ffffff' },
  ...[0, 1, 2, 3, 4, 5].map((i): Sign => ({ at: [3 + 1.6 * i, 4.05, -9.5], hw: 0.36, hh: 0.12, kind: 2, a: 'S/N ' + (211 + i), bg: '#f4f6fa', fg: '#15171f' })),
  { at: [24, 5.6, -8.9], hw: 2.6, hh: 0.35, kind: 2, a: 'MISSION CONTROL', bg: '#101624', fg: '#ffffff' },
  { at: [24, 3.0, -15.57], hw: 3.6, hh: 1.4, kind: 3, glow: 0.15, draw: (c, w, h) => { c.fillStyle = '#0a1630'; c.fillRect(0, 0, w, h);   // the world map, the orbit traced over it
    c.strokeStyle = 'rgba(120,160,220,.18)'; c.lineWidth = 1; for (let k = 1; k < 12; k++) { c.beginPath(); c.moveTo((w * k) / 12, 0); c.lineTo((w * k) / 12, h); c.stroke(); } for (let k = 1; k < 6; k++) { c.beginPath(); c.moveTo(0, (h * k) / 6); c.lineTo(w, (h * k) / 6); c.stroke(); }
    c.fillStyle = '#1d5a44'; for (const pts of [[[0.08, 0.2], [0.22, 0.16], [0.28, 0.3], [0.2, 0.5], [0.24, 0.62], [0.16, 0.58], [0.1, 0.38]], [[0.25, 0.6], [0.3, 0.66], [0.29, 0.86], [0.25, 0.9], [0.23, 0.72]], [[0.44, 0.18], [0.56, 0.14], [0.7, 0.2], [0.78, 0.3], [0.66, 0.42], [0.56, 0.36], [0.48, 0.3]], [[0.47, 0.4], [0.55, 0.42], [0.58, 0.6], [0.52, 0.78], [0.47, 0.6]], [[0.78, 0.62], [0.88, 0.64], [0.86, 0.76], [0.78, 0.74]]]) { c.beginPath(); pts.forEach(([x, y], k) => (k ? c.lineTo(w * x, h * y) : c.moveTo(w * x, h * y))); c.closePath(); c.fill(); }
    c.strokeStyle = '#ffe98a'; c.lineWidth = h * 0.01; c.beginPath(); for (let x = 0; x <= w; x += 4) { const y = h * (0.5 + 0.32 * Math.sin((x / w) * Math.PI * 2.2)); if (x === 0) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(w * 0.71, h * (0.5 + 0.32 * Math.sin(0.71 * Math.PI * 2.2)), h * 0.035, 0, Math.PI * 2); c.fill(); } },
  { at: [35.5, 3.9, -10.5], hw: 2.4, hh: 1.75, kind: 1, draw: (c, w, h) => { plate(c, w, h, '#f4f6fa', '#8b93a7');   // the Neutron whiteboard, March 2021
    say(c, 'NEUTRON', w * 0.06, h * 0.1, h * 0.1, '#c8102e', w * 0.4, 'left', 700); say(c, 'MARCH 2021', w * 0.94, h * 0.1, h * 0.065, '#5b6275', w * 0.4, 'right', 700);
    c.strokeStyle = '#15171f'; c.lineWidth = h * 0.012; c.fillStyle = '#e6e9f0'; const rx = w * 0.2; c.beginPath(); c.moveTo(rx, h * 0.2); c.lineTo(rx + w * 0.05, h * 0.32); c.lineTo(rx + w * 0.06, h * 0.58); c.lineTo(rx + w * 0.04, h * 0.88); c.lineTo(rx - w * 0.04, h * 0.88); c.lineTo(rx - w * 0.06, h * 0.58); c.lineTo(rx - w * 0.05, h * 0.32); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(rx - w * 0.055, h * 0.52); c.lineTo(rx + w * 0.055, h * 0.52); c.moveTo(rx - w * 0.04, h * 0.88); c.lineTo(rx - w * 0.08, h * 0.95); c.moveTo(rx + w * 0.04, h * 0.88); c.lineTo(rx + w * 0.08, h * 0.95); c.stroke();
    const tx = w * 0.64; say(c, '8 t to LEO', tx, h * 0.26, h * 0.085, '#15171f', w * 0.5, 'center', 700); say(c, '40 m tall', tx, h * 0.39, h * 0.085, '#15171f', w * 0.5, 'center', 700); say(c, '4.5 m fairing', tx, h * 0.52, h * 0.085, '#15171f', w * 0.5, 'center', 700);
    say(c, 'reusable', tx, h * 0.66, h * 0.085, '#1f5a34', w * 0.5, 'center', 700); c.strokeStyle = '#1f5a34'; c.beginPath(); c.moveTo(tx - w * 0.2, h * 0.72); c.lineTo(tx + w * 0.2, h * 0.72); c.stroke();
    say(c, '“never” ✗', tx, h * 0.84, h * 0.075, '#c8102e', w * 0.5, 'center', 700); } },
  { at: [46.5, 8.2, -12.5], hw: 3.4, hh: 1.2, kind: 2, draw: (c, w, h) => { plate(c, w, h, '#141a2c', '#55607e');   // three clocks: the bell at 9:30 in New York
    ([['AUCKLAND', 1, 30, 'THU'], ['LONG BEACH', 6, 30, 'WED'], ['NEW YORK', 9, 30, 'WED']] as [string, number, number, string][]).forEach(([city, hr, mn, day], i) => {
      const cx = w * (0.18 + i * 0.32), s = h * 0.58; c.save(); c.translate(cx - s / 2, h * 0.06); clock(c, s, s, hr, mn); c.restore();
      say(c, city, cx, h * 0.74, h * 0.1, 'rgba(255,255,255,.75)', w * 0.28, 'center', 700); say(c, day, cx, h * 0.88, h * 0.08, i ? 'rgba(255,255,255,.5)' : '#ffe98a', w * 0.2, 'center', 700); }); } },
  { at: [46.0, 2.06, -5.95], hw: 0.58, hh: 0.34, tol: 0.04, glow: 0.4, draw: (c, w, h) => { c.fillStyle = '#0b1226'; c.fillRect(0, 0, w, h); c.strokeStyle = '#7cc56b'; c.lineWidth = h * 0.04; c.beginPath();   // the chart
    [[0.08, 0.85], [0.25, 0.7], [0.38, 0.76], [0.55, 0.48], [0.68, 0.52], [0.9, 0.18]].forEach(([x, y], i) => (i ? c.lineTo(w * x, h * y) : c.moveTo(w * x, h * y))); c.stroke(); } },
  { at: [48.8, 2.06, -5.95], hw: 0.58, hh: 0.34, tol: 0.04, glow: 0.4, draw: (c, w, h) => { c.fillStyle = '#0b1226'; c.fillRect(0, 0, w, h);   // the roadshow on video: six faces in tiles
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = w * (0.05 + i * 0.31), y = h * (0.06 + j * 0.47); c.fillStyle = '#27407a'; c.fillRect(x, y, w * 0.28, h * 0.42); c.fillStyle = ['#e8b796', '#c98f6b', '#f0c9a8'][(i + j) % 3]; c.beginPath(); c.arc(x + w * 0.14, y + h * 0.17, h * 0.08, 0, Math.PI * 2); c.fill(); c.fillStyle = '#15171f'; c.fillRect(x + w * 0.07, y + h * 0.28, w * 0.14, h * 0.12); } } },
  { at: [52.6, 1.41, -5.27], hw: 0.3, hh: 0.08, tol: 0.04, a: 'S-4', fg: '#ffffff' },
  { at: [58.6, 6.8, -15.94], hw: 2.8, hh: 2.0, kind: 3, glow: 0.3, draw: (c, w, h) => { c.fillStyle = '#07090f'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8b93a7'; c.lineWidth = h * 0.02; c.strokeRect(0, 0, w, h);   // the board: one ticker out, another in
    say(c, 'VACQ', w / 2, h * 0.2, h * 0.14, 'rgba(255,255,255,.4)', w * 0.5, 'center', 700); c.fillStyle = '#c8102e'; c.fillRect(w * 0.3, h * 0.195, w * 0.4, h * 0.02);
    say(c, 'RKLB', w / 2, h * 0.5, h * 0.26, '#ffe98a', w * 0.8, 'center', 700); say(c, 'NASDAQ · 25 AUG 2021', w / 2, h * 0.8, h * 0.075, '#7cc56b', w * 0.8, 'center', 700); } },
  { at: [58.6, 3.9, -15.94], hw: 2.0, hh: 0.38, kind: 2, a: '$777M TO BUILD', bg: '#1f5a34', fg: '#ffffff' },
  { at: [77.5, 5.8, -15.84], hw: 13.2, hh: 4.8, kind: 3, glow: 0.13, draw: (c, w, h) => { timesSquare(c, w, h); c.fillStyle = 'rgba(0,0,0,.06)'; for (let k = 1; k < 16; k++) c.fillRect((w * k) / 16 - 1, 0, 2, h); for (let k = 1; k < 7; k++) c.fillRect(0, (h * k) / 7 - 1, w, 2); } },
];

// ---------------------------------------------------------------- 5: mission control
const CONTROL: Sign[] = [
  { at: [37.0, 3.3, -5.136], hw: 2.7, hh: 0.8, tol: 0.7, glow: 0.1, draw: (c, w, h) => {   // the motto, glowing on a dark panel let into the portal's wall
    rr(c, 0, 0, w, h, h * 0.04, '#07080c'); c.shadowColor = 'rgba(160,200,255,.9)'; c.shadowBlur = h * 0.06;
    say(c, 'WE GO TO SPACE', w / 2, h * 0.36, h * 0.24, '#e8f2ff', w * 0.86, 'center', 700); say(c, 'TO IMPROVE LIFE ON EARTH', w / 2, h * 0.66, h * 0.24, '#e8f2ff', w * 0.86, 'center', 700); } },
  { at: [44.0, 4.4, -9.15], hw: 0.22, hh: 2.2, tol: 0.3, draw: (c, w, h) => {   // the model's name down its side, its flags below
    c.save(); c.translate(w / 2, h * 0.42); c.rotate(-Math.PI / 2); say(c, 'ELECTRON', 0, 0, w * 0.6, '#f4f6fa', h * 0.6, 'center', 700); c.restore();
    usFlag(c, w * 0.2, h * 0.86, w * 0.6, w * 0.32); nzFlag(c, w * 0.2, h * 0.92, w * 0.6, w * 0.3); } },
  { at: [56.4, 4.4, -13.88], hw: 3.2, hh: 2.3, kind: 3, glow: 0.2, draw: (c, w, h) => { c.fillStyle = '#081426'; c.fillRect(0, 0, w, h);   // a ground track: 635 km at 98 degrees
    c.strokeStyle = 'rgba(80,140,220,.25)'; c.lineWidth = 1.5; for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(0, h * (0.1 + k * 0.2)); c.lineTo(w, h * (0.1 + k * 0.2)); c.stroke(); }
    c.strokeStyle = '#7fd0ff'; c.lineWidth = h * 0.015; c.beginPath(); for (let i = 0; i <= 64; i++) { const t = i / 64, y = h * (0.47 - Math.sin(t * Math.PI * 2 + 0.4) * 0.38); i ? c.lineTo(t * w, y) : c.moveTo(0, y); } c.stroke();
    say(c, '635 KM · 98°', w / 2, h * 0.9, h * 0.075, '#ffe98a', w * 0.6, 'center', 700); } },
  { at: [66.2, 4.4, -13.88], hw: 3.2, hh: 2.3, kind: 3, glow: 0.2, draw: (c, w, h) => { c.fillStyle = '#0a0d18'; c.fillRect(0, 0, w, h);   // the flight's numbers
    ([['ELECTRON · FLIGHT 50', '#ffffff'], ['NO TIME TOULOUSE', '#ffe98a'], ['LC-1 · PAD B · MĀHIA', '#9fd6f5'], ['5 × KINÉIS · IoT', '#9fd6f5'], ['LIFT-OFF 06:13 NZST', '#ff8a70']] as [string, string][]).forEach(([t, col], i) => say(c, t, w / 2, h * (0.14 + i * 0.18), h * 0.08, col, w * 0.86, 'center', 700)); } },
  { at: [84.4, 5.2, -13.86], hw: 4.0, hh: 2.2, kind: 3, glow: 0.35, draw: (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#060a1c'); g.addColorStop(1, '#1a2848'); c.fillStyle = g; c.fillRect(0, 0, w, h);   // the pad, live
    c.fillStyle = '#11131a'; c.fillRect(w * 0.16, h * 0.8, w * 0.68, h * 0.2); for (const x of [0.32, 0.68]) { c.fillStyle = '#4a5066'; c.fillRect(w * x - 2, h * 0.28, 4, h * 0.52); c.fillStyle = '#fff6dc'; c.beginPath(); c.arc(w * x, h * 0.28, h * 0.02, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#15171f'; c.fillRect(w * 0.47, h * 0.36, w * 0.06, h * 0.44); c.strokeStyle = '#5b6275'; c.lineWidth = 1.5; c.strokeRect(w * 0.47, h * 0.36, w * 0.06, h * 0.44);
    say(c, 'LC-1 · LIVE', w / 2, h * 0.1, h * 0.07, '#ff8a70', w * 0.6, 'center', 700); } },
  { at: [92.6, 5.2, -13.86], hw: 3.2, hh: 2.2, kind: 3, glow: 0.35, draw: (c, w, h) => { c.fillStyle = '#07101e'; c.fillRect(0, 0, w, h);   // the clocks
    say(c, 'NZST', w / 2, h * 0.14, h * 0.06, '#9aa3b5', w * 0.4, 'center', 700); say(c, '06:13:00', w / 2, h * 0.29, h * 0.13, '#7cf08a', w * 0.8, 'center', 700);
    say(c, 'UTC', w / 2, h * 0.48, h * 0.06, '#9aa3b5', w * 0.4, 'center', 700); say(c, '18:13:00', w / 2, h * 0.63, h * 0.13, '#7cf08a', w * 0.8, 'center', 700); say(c, 'FRI 21 JUNE', w / 2, h * 0.84, h * 0.07, '#ffe98a', w * 0.7, 'center', 700); } },
  { at: [99.8, 5.2, -13.86], hw: 3.2, hh: 2.2, kind: 3, glow: 0.35, draw: (c, w, h) => { c.fillStyle = '#081426'; c.fillRect(0, 0, w, h);   // telemetry
    say(c, 'TELEMETRY', w / 2, h * 0.09, h * 0.06, '#9aa3b5', w * 0.5, 'center', 700); for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#7fd0ff' : '#7cf08a'; c.fillRect(w * 0.09, h * (0.2 + i * 0.13), w * (0.25 + 0.6 * ((i * 37) % 10) / 10), h * 0.025); } } },
];

// ---------------------------------------------------------------- 6: the factory bay of the Iridium video (the whiteboard)
// The one word of the place: the fascia over the offices (0:02), dark on white, so it does not drown in its own bloom.
const BAY: Sign[] = [
  { at: [-11.5, 4.0, -33.58], hw: 3.4, hh: 0.4, tol: 0.1, a: 'VEHICLE INTEGRATION', fg: '#a9aeb8' },
];

// ---------------------------------------------------------------- 7: the factory hall and the dinner set of the Neutron video (eat the hat)
// The flags side by side under a truss, the tool wall at the end of the hall, the game's own sign on the drape, and ELECTRON
// along each stage in the game's font (the plain backdrop's words: scenes/HatTrick.ts walkHall).
const pegboard = (c: C, w: number, h: number) => {
  c.fillStyle = '#b9a98a'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(60,50,30,.45)';
  for (let y = h * 0.06; y < h; y += h * 0.09) for (let x = w * 0.04; x < w; x += w * 0.065) { c.beginPath(); c.arc(x, y, Math.max(0.8, h * 0.012), 0, Math.PI * 2); c.fill(); }
  for (const [x, y, ww, hh, col] of [[0.1, 0.15, 0.04, 0.35, '#c8102e'], [0.22, 0.12, 0.16, 0.06, '#5f6678'], [0.44, 0.15, 0.035, 0.42, '#23262f'], [0.56, 0.2, 0.2, 0.09, '#f2c230'], [0.15, 0.62, 0.22, 0.07, '#5f6678'], [0.5, 0.66, 0.045, 0.24, '#c8102e'], [0.7, 0.52, 0.18, 0.24, '#3a3c48']] as [number, number, number, number, string][]) { c.fillStyle = col; c.fillRect(x * w, y * h, ww * w, hh * h); }
};
const HAT: Sign[] = [
  { at: [4.5, 4.75, -9.5], hw: 1.3, hh: 0.684, kind: 2, draw: (c, w, h) => usFlag(c, 0, 0, w, h) },
  { at: [7.4, 4.75, -9.5], hw: 1.3, hh: 0.65, kind: 2, draw: (c, w, h) => nzFlag(c, 0, 0, w, h) },
  { at: [11.2, 1.9, -11.94], hw: 0.95, hh: 0.7, kind: 2, draw: pegboard },
  { at: [12.1, 2.3, -0.8], hw: 0.36, hh: 0.13, kind: 2, a: 'SET →', bg: '#101624', fg: '#ffe98a' },
  { at: [2.6, 1.35, -3.8], hw: 1.5, hh: 0.27, tol: 0.16, a: 'ELECTRON', fg: '#f4f4f0' },
  { at: [1.1, 1.35, -6.8], hw: 1.5, hh: 0.27, tol: 0.16, a: 'ELECTRON', fg: '#f4f4f0' },
];

export const INDOOR_SIGNS: Record<number, Sign[]> = { 2: WORKSHOP, 3: FACTORY, 4: LISTING, 5: CONTROL, 6: BAY, 7: HAT };
export const INDOOR_SETS: Record<number, SetLight> = {
  // twenty to midnight, 1999: the sun far below, a low Moon in the window at the time clock; the room under fluorescent tubes
  2: { sun: norm([0.3, -0.6, -0.7]), moon: [...norm([-0.13, 0.025, -0.99]), 0.004] as [number, number, number, number], wx: [0.3, 0.8, 0.2, 0], sky: [9, 0.4, 0, 0], travel: [300, 600],
    exposure: 1.8, grade: [0.3, 1.06, 1, 0.3], tone: [[0.85, 0.95, 1.15, 0.004], [1.08, 1.0, 0.88, 0.85]], ambient: 0x8f9cbc, key: 0xd8e6ff, keyI: 0.35 },
  // 13 November 2019, the morning Rosie was shown: the sun behind the hall and to the left, in through the clerestory and the open door
  3: { sun: norm([-0.35, 0.5, -0.8]), wx: [0.35, 0.8, 0.3, 0], sky: [9, 0.6, 0, 0], travel: [500, 300],
    exposure: 1.25, grade: [0.26, 1.06, 1.02, 0.3], tone: [[0.94, 0.98, 1.06, 0.01], [1.04, 1.0, 0.95, 1.1]], ambient: 0xe2e8f2, key: 0xffffff, keyI: 0.5 },
  // listing day, 25 August 2021: the bell at 9:30 in New York is 6:30 in Long Beach, the sun just up, low through the glass
  4: { sun: norm([-0.3, 0.1, -0.95]), wx: [0.3, 0.8, 0.2, 0], sky: [9, 0.6, 0, 0], travel: [700, 400],
    exposure: 0.9, grade: [0.28, 1.08, 1.04, 0.3], tone: [[0.9, 0.94, 1.12, 0.012], [1.1, 0.98, 0.86, 0.9]], ambient: 0x8f98c0, key: 0xffc890, keyI: 0.6 },
  // 6:13 a.m. on the June solstice: astronomical twilight, the sun far below the east behind the building; the Moon, 99.5% lit, low in the south-west
  5: { sun: norm([0.6, -0.26, -0.76]), moon: [...norm([-0.26, 0.14, -0.955]), 0.012] as [number, number, number, number], wx: [0.25, 0.8, 0.1, 0], sky: [9, 0.4, 0, 0], travel: [300, 650],
    exposure: 1.6, grade: [0.3, 1.08, 1.02, 0.3], tone: [[0.85, 0.95, 1.18, 0.004], [1.06, 1.0, 0.9, 0.9]], ambient: 0x46507a, key: 0xbcd4ff, keyI: 0.35 },
  // the Iridium video's bay (29 June 2026): indoors with no hour to it, so no sun; the back bright and slightly warm, the front dim and
  // cool; the sprites (Peter) under the HD look's cool ambient with a soft warm key from in front and a little to camera left
  6: { sun: norm([0.3, -0.6, -0.7]), wx: [0.3, 0.8, 0.2, 0], sky: [9, 0.4, 0, 0], travel: [300, 600],
    exposure: 1.4, grade: [0.08, 1.02, 1.0, 0.3], tone: [[0.9, 0.96, 1.1, 0.006], [1.05, 1.0, 0.93, 0.9]], ambient: 0x7b859c, key: 0xffeedd, keyI: 0.35 },
  // the Neutron video's factory hall (1 March 2021): indoors with no hour to it, so no sun; bright, even and a little cool under the pendants
  7: { sun: norm([0.3, -0.6, -0.7]), wx: [0.3, 0.8, 0.2, 0], sky: [9, 0.4, 0, 0], travel: [300, 600],
    exposure: 1.3, grade: [0.12, 1.04, 1.0, 0.3], tone: [[0.94, 0.97, 1.06, 0.006], [1.02, 1.0, 0.97, 0.9]], ambient: 0xa9aec0, key: 0xffffff, keyI: 0.35 },
};
/** The dinner set beyond the drape (set 7's other room): dark, the shell's strips and a soft white key, a cool, slightly desaturated grade. scenes/hatset3d.ts blends to it as the camera passes the drape. */
export const HAT_SET_LIGHT: SetLight = { sun: norm([0.3, -0.6, -0.7]), wx: [0.3, 0.8, 0.2, 0], sky: [9, 0.4, 0, 0], travel: [300, 600],
  exposure: 1.1, grade: [0.34, 0.94, 1.0, 0.25], tone: [[0.86, 0.94, 1.14, 0.004], [1.0, 1.0, 1.02, 1.0]], ambient: 0x4a5068, key: 0xf6f4ef, keyI: 0.5 };

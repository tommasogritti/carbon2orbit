// Sleigh Stage's opening (docs/research/christmas-special.md, "The phone call"): before Act 1, Father Christmas rings
// Peter Beck from the North Pole to ask for help. A split screen, the igloo on the left and an office in Auckland on the
// right, and the call as subtitles. The call is made up, as the special's intro card says: the one real thing in it is
// the hat (Beck ate an Electron cap on video in March 2021, as the going-public level tells). The owner asked for it in
// December 2026 as the special's one exception to the rule that real people are given no invented speech.
//
// The Platform scene launches it over itself, paused, and it resumes Platform when the call ends or is skipped. It plays
// once a page load.
import Phaser from 'phaser';
import { W, H, T, cam, just, TOUCH_SCREEN } from '../core';
import { snd } from '../audio';
import { fatherChristmas } from '../xmasOrbit';

const AUTO = new URLSearchParams(location.search).has('auto');
const R = TOUCH_SCREEN ? 2 : 4;
type Who = 'ring' | 'fc' | 'pb';
/** The call, line by line. Peter Beck's words are invented for the special. */
const LINES: [Who, string][] = [
  ['ring', ''],
  ['pb', 'Rocket Lab, Peter speaking.'],
  ['fc', 'Peter! Father Christmas here. I have a problem.'],
  ['fc', 'Five presents are stuck at Māhia, and my sleigh leaves tonight.'],
  ['pb', 'Māhia? We have an Electron on the pad there right now.'],
  ['fc', 'Could your kick stage drop them at my door?'],
  ['pb', 'A polar orbit goes right past it. We can try.'],
  ['fc', 'Do you promise?'],
  ['pb', 'Last time I said never, I ate my hat. So: yes.'],
  ['pb', 'Our crew elf is loading them now. Leave the igloo light on.'],
  ['fc', 'HO HO HO! Merry Christmas, Rocket Lab!'],
];
const dur = (s: string) => (s ? 1.4 + s.length * 0.045 : 1.9);

let played = false;
/** True the first time on this page: the call plays once. */
export function callDue() { if (played) return false; played = true; return true; }

export class XmasCallScene extends Phaser.Scene {
  constructor() { super('XmasCall'); }
  i = 0; t = 0; lt = 0; out = -1; back = '';
  tx!: Phaser.Textures.CanvasTexture; txt: Phaser.GameObjects.Text[] = []; name!: Phaser.GameObjects.Text; say!: Phaser.GameObjects.Text; big!: Phaser.GameObjects.Text; sub!: Phaser.GameObjects.Text;
  init(d: { back: string }) { this.i = 0; this.t = 0; this.lt = 0; this.out = -1; this.back = d.back; this.txt = []; }
  create() {
    cam(this);
    if (this.textures.exists('xmas_call')) this.textures.remove('xmas_call');
    this.tx = this.textures.createCanvas('xmas_call', W * R, H * R)!;
    this.add.image(0, 0, 'xmas_call').setOrigin(0).setScale(1 / R);
    this.events.once('shutdown', () => { if (this.textures.exists('xmas_call')) this.textures.remove('xmas_call'); });
    // the words are Phaser text, so they stay sharp on a phone, where the pictures are drawn at half size
    const t = (x: number, y: number, s: string, col: string, px: number, ox = 0) => { const o = T(this, x, y, s, col, px, '700').setOrigin(ox, 0.5); this.txt.push(o); return o; };
    t(8, 9, 'NORTH POLE', '#ffe98a', 4.6); t(170, 9, 'AUCKLAND · CHRISTMAS EVE', '#ffe98a', 4.6);
    t(8, 16, 'A MADE-UP CALL · HOLIDAY SPECIAL', '#ffffff', 3.8).setAlpha(0.75);
    this.big = t(160, 152, '', '#ffffff', 9, 0.5); this.sub = t(160, 166, 'The North Pole is calling Auckland', '#aab4d4', 4.6, 0.5);
    this.name = t(26, 147.5, '', '#ffffff', 4.4); this.say = t(26, 160, '', '#ffffff', 6.4);
    if (!AUTO) t(312, 176, TOUCH_SCREEN ? 'TAP · NEXT     SKIP ›' : 'SPACE · NEXT    ENTER · SKIP', '#9aa3bf', 4.6, 1);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { if (p.y > this.scale.height * 0.88 && p.x > this.scale.width * 0.78) this.end(); else this.next(); }); // the SKIP label's corner skips
    snd.phone();
  }
  next() { if (this.out >= 0) return; const line = LINES[this.i][1]; if (this.lt * 45 < line.length) { this.lt = line.length / 45; return; } // a press while the line types finishes it
    if (this.i >= LINES.length - 1) return this.end(); this.i++; this.lt = 0; this.cue(); }
  cue() { const [w] = LINES[this.i]; if (this.i === LINES.length - 1) snd.hoho(); else if (w !== 'ring') snd.click(); }
  end() { if (this.out < 0) this.out = this.t; }
  update(_: number, dms: number) {
    const dt = Math.min(0.05, dms / 1000); this.t += dt; this.lt += dt;
    if (this.out >= 0) { if (this.t - this.out > 0.5) { this.scene.resume(this.back); this.scene.stop(); } }
    else {
      if (just('b')) this.end(); else if (just('a')) this.next();
      if (this.lt > dur(LINES[this.i][1]) * (AUTO ? 0.5 : 1)) this.next();
      if (LINES[this.i][0] === 'ring' && this.lt > 0.95 && this.lt - dt <= 0.95) snd.phone();
    }
    this.draw();
  }
  draw() {
    const c = this.tx.context; c.setTransform(R, 0, 0, R, 0, 0); c.clearRect(0, 0, W, H);
    const [who, line] = LINES[this.i], t = this.t, a = this.out >= 0 ? 1 - (t - this.out) / 0.5 : Math.min(1, t / 0.4);
    c.save(); c.globalAlpha = Math.max(0, a);
    northPole(c, t, who === 'fc' || who === 'ring');
    auckland(this, c, t, who === 'pb');
    // the split, and the place names
    c.fillStyle = '#0b0c12'; c.beginPath(); c.moveTo(158, 0); c.lineTo(166, 0); c.lineTo(162, H); c.lineTo(154, H); c.closePath(); c.fill();
    // the subtitle
    const ring = who === 'ring';
    this.big.setText(ring ? (Math.floor(this.lt * 3.3) % 2 === 0 ? '☎ RING RING' : '☎') : '').setVisible(ring); this.sub.setVisible(ring);
    if (!ring) { c.fillStyle = 'rgba(7,9,15,.82)'; c.beginPath(); (c as any).roundRect(18, 140, 284, 32, 3); c.fill(); }
    this.name.setText(ring ? '' : who === 'fc' ? 'FATHER CHRISTMAS' : 'PETER BECK').setColor(who === 'fc' ? '#ff6a6a' : '#7fc4ff');
    this.say.setText(ring ? '' : line.slice(0, Math.ceil(this.lt * 45)));
    c.restore();
    for (const o of this.txt) o.setAlpha(Math.max(0, a) * (o.y === 16 ? 0.75 : 1));
    this.tx.refresh();
  }
}

type C = CanvasRenderingContext2D;
function tag(c: C, s: string, x: number, y: number, col: string, al: CanvasTextAlign = 'left', px = 4.6) {
  if (!s) return; c.save(); c.font = `700 ${px}px "Chakra Petch", system-ui, sans-serif`; c.textAlign = al; c.textBaseline = 'middle'; c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = px * 0.4; c.fillStyle = col; c.fillText(s, x, y); c.restore();
}
/** The left half: inside the igloo, lamp-lit, a window on the aurora, the nice list, an empty sack, and Father Christmas on the phone. */
function northPole(c: C, t: number, talking: boolean) {
  c.save(); c.beginPath(); c.moveTo(0, 0); c.lineTo(162, 0); c.lineTo(158, H); c.lineTo(0, H); c.closePath(); c.clip();
  const wall = c.createRadialGradient(70, 90, 10, 70, 90, 150); wall.addColorStop(0, '#f6dcb4'); wall.addColorStop(0.5, '#a9b8d8'); wall.addColorStop(1, '#43507a'); c.fillStyle = wall; c.fillRect(0, 0, 162, H);
  c.strokeStyle = 'rgba(60,70,110,.35)'; c.lineWidth = 0.6;
  for (let row = 0; row < 12; row++) { const y = row * 12 + 4; c.beginPath(); c.moveTo(0, y); c.lineTo(162, y); c.stroke(); for (let x = (row % 2) * 9; x < 162; x += 18) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 12); c.stroke(); } }
  // a round window on the aurora
  c.save(); c.beginPath(); c.arc(118, 46, 20, 0, 7); c.clip(); const sky = c.createLinearGradient(0, 26, 0, 66); sky.addColorStop(0, '#04081a'); sky.addColorStop(1, '#0c2048'); c.fillStyle = sky; c.fillRect(96, 24, 44, 44);
  c.globalCompositeOperation = 'lighter'; for (let x = 96; x < 140; x += 1.6) { const y0 = 36 + Math.sin(x * 0.2 + t * 0.6) * 4; const g = c.createLinearGradient(0, y0, 0, y0 + 16); g.addColorStop(0, 'rgba(90,255,154,0)'); g.addColorStop(0.6, 'rgba(90,255,154,.35)'); g.addColorStop(1, 'rgba(90,255,154,0)'); c.fillStyle = g; c.fillRect(x, y0, 1.6, 16); }
  c.restore(); c.strokeStyle = '#e8eefb'; c.lineWidth = 2.4; c.beginPath(); c.arc(118, 46, 20, 0, 7); c.stroke();
  // the nice list, very long, pinned to the wall
  c.fillStyle = '#f4ead2'; c.fillRect(14, 22, 22, 70); c.strokeStyle = 'rgba(90,70,40,.5)'; c.lineWidth = 0.5; for (let y = 34; y < 90; y += 3.2) { c.beginPath(); c.moveTo(17, y); c.lineTo(17 + 10 + ((y * 7) % 6), y); c.stroke(); }
  tag(c, 'NICE', 25, 27.5, '#c8102e', 'center', 5); tag(c, 'LIST', 25, 32.5, '#c8102e', 'center', 4.4);
  // the floor, a table with the telephone's base, the empty sack
  c.fillStyle = '#c9d6ee'; c.fillRect(0, 128, 162, 60);
  c.fillStyle = '#7a4a22'; c.fillRect(96, 106, 34, 3); c.fillRect(99, 109, 2.4, 19); c.fillRect(124, 109, 2.4, 19);
  c.fillStyle = '#c8102e'; c.beginPath(); (c as any).roundRect(104, 99, 14, 7, 2); c.fill(); c.fillStyle = '#f4f4f4'; c.beginPath(); c.arc(111, 102.5, 2.2, 0, 7); c.fill();
  c.strokeStyle = '#1b1b22'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(104, 103); c.bezierCurveTo(90, 112, 84, 96, 78, 88); c.stroke(); // the cord, up to his ear
  c.fillStyle = '#7a4a22'; c.beginPath(); c.ellipse(138, 124, 12, 5, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(130, 122); c.quadraticCurveTo(138, 112, 146, 122); c.fill(); tag(c, '5 MISSING', 138, 124, '#ffe98a', 'center', 4);
  c.save(); c.translate(64, 136); c.scale(3.1, 3.1); fatherChristmas(c, 0, 0, t, 0, true); c.restore();
  if (!talking) { c.fillStyle = 'rgba(5,8,20,.35)'; c.fillRect(0, 0, 162, H); }
  c.restore();
}
/** The right half: an office in Auckland on a summer evening, Electron on a screen, and Peter Beck on the phone. */
function auckland(sc: Phaser.Scene, c: C, t: number, talking: boolean) {
  c.save(); c.beginPath(); c.moveTo(162, 0); c.lineTo(W, 0); c.lineTo(W, H); c.lineTo(158, H); c.closePath(); c.clip();
  const wall = c.createLinearGradient(0, 0, 0, H); wall.addColorStop(0, '#20283a'); wall.addColorStop(1, '#131826'); c.fillStyle = wall; c.fillRect(158, 0, 162, H);
  // a window on a summer evening over the harbour, and a screen with Electron on the pad
  const sky = c.createLinearGradient(0, 20, 0, 74); sky.addColorStop(0, '#f2a05a'); sky.addColorStop(0.6, '#f6c58a'); sky.addColorStop(1, '#5a87b8'); c.fillStyle = sky; c.fillRect(176, 20, 60, 54);
  c.fillStyle = '#2b4a72'; c.fillRect(176, 62, 60, 12); c.fillStyle = '#ffe2a0'; c.beginPath(); c.arc(214, 50, 6, 0, 7); c.fill();
  c.strokeStyle = '#0b0c12'; c.lineWidth = 1.4; c.strokeRect(176, 20, 60, 54); c.beginPath(); c.moveTo(206, 20); c.lineTo(206, 74); c.stroke();
  c.fillStyle = '#07090f'; c.fillRect(248, 22, 58, 36); const scr = c.createLinearGradient(0, 24, 0, 56); scr.addColorStop(0, '#2c3d6a'); scr.addColorStop(1, '#ec9a6a'); c.fillStyle = scr; c.fillRect(250, 24, 54, 32);
  c.fillStyle = '#14161c'; c.fillRect(275, 30, 3, 22); c.beginPath(); c.moveTo(275, 30); c.lineTo(276.5, 26.5); c.lineTo(278, 30); c.fill(); c.fillStyle = '#2a2e3c'; c.fillRect(265, 52, 24, 4); // Electron, black, on its pad
  tag(c, 'LC-1 · MĀHIA', 277, 27, '#ffffff', 'center', 2.6); c.fillStyle = Math.floor(t * 2) % 2 ? '#ff3b30' : 'rgba(255,59,48,.3)'; c.beginPath(); c.arc(298, 27, 1, 0, 7); c.fill();
  // tinsel along the top of the window, a little tree on the shelf
  for (let x = 176; x < 236; x += 3) { c.fillStyle = ['#ff4a4a', '#5aff7a', '#ffd36a'][(x / 3) % 3 | 0]; c.beginPath(); c.arc(x, 20 + Math.sin(x * 0.5) * 1.2, 1, 0, 7); c.fill(); }
  // Peter Beck, from the game's portrait, with a phone to his ear
  const bust = sc.textures.get('peter_bust').getSourceImage() as HTMLCanvasElement;
  c.drawImage(bust, 210, 52 + Math.sin(t * 1.6) * 0.4, 76, 86);
  c.save(); c.translate(275, 84); c.rotate(0.3); c.fillStyle = '#1b1d24'; c.strokeStyle = '#5b6275'; c.lineWidth = 0.5; c.beginPath(); (c as any).roundRect(-3, -9, 6, 18, 1.6); c.fill(); c.stroke(); c.restore();
  c.fillStyle = '#e9b38f'; c.beginPath(); c.ellipse(273, 95, 4, 5, 0.3, 0, 7); c.fill(); // his hand on it
  // the desk, a mug and a model Electron
  c.fillStyle = '#3a2a1e'; c.fillRect(158, 132, 162, 6); c.fillStyle = '#2a1e16'; c.fillRect(158, 138, 162, 50);
  c.fillStyle = '#f4f4f4'; c.fillRect(190, 122, 8, 10); c.strokeStyle = '#f4f4f4'; c.lineWidth = 1; c.beginPath(); c.arc(199, 127, 2.4, -1.4, 1.4); c.stroke();
  c.fillStyle = '#12141a'; c.fillRect(296, 104, 4, 28); c.beginPath(); c.moveTo(296, 104); c.lineTo(298, 98); c.lineTo(300, 104); c.fill();
  if (!talking) { c.fillStyle = 'rgba(5,8,20,.35)'; c.fillRect(158, 0, 162, H); }
  c.restore();
}

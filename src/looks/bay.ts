import Phaser from 'phaser';
import { D, S, C2, lg, el } from '../art';
import { bay, BX0, BX1, BY0, BY1 } from '../scenes/Whiteboard';
import { texAt, soft, halo, sheet } from '../hifi';
import type { Look, HiFi } from '../hifi';

// ------------------------------------------------------------------ The whiteboard: the factory bay of the Iridium video
// The light is the video's own (Rocket Lab, "UPDATE | Rocket Lab's Latest Acquisition", 29 June 2026, read from its frames:
// docs/research/iridium-references.md). It is indoors, with no hour to it. The back of the hall is bright (the lit office
// windows, slightly warm, and the ceiling strips); the foreground is dimmer and cool, the white cylinders pale grey-blue and
// their faces near black. The floor softly mirrors the cylinders and the back wall. There is a little haze in front of the
// lights, and the focus is shallow, so the back wall is soft. Peter Beck is lifted off the cool hall by a soft, slightly
// warm key from in front and a little to camera left. The board's gloss shows the bright back of the hall across its top.
// Every layer is the plain `bay()` drawn in its parts. The ink, the printed strips, the magnets and every word stay on the
// HUD camera, out of the post pass, so they are as crisp as in SD.

/** Rows just above `y` mirrored just below it, squeezed by `k` and fading out towards the camera. */
const mirrorBelow = (c: C2, src: HTMLCanvasElement, y: number, alpha: number, k = 0.5) => {
  const m = sheet(320, 180, 2, (t) => {
    t.save(); t.translate(0, y); t.scale(1, -k); t.translate(0, -y); t.drawImage(src, 0, 0, 320, 180); t.restore();
    t.globalCompositeOperation = 'destination-in'; t.fillStyle = lg(t, 0, y, 0, y + 30, [0, 'rgba(0,0,0,1)'], [1, 'rgba(0,0,0,0)']); t.fillRect(0, y, 320, 180 - y); t.clearRect(0, 0, 320, y);
  });
  c.save(); c.globalAlpha = alpha; c.drawImage(m, 0, 0, 320, 180); c.restore();
};

/** The hall, drawn coarse on purpose (the shallow focus), with the cylinders and the windows mirrored in the polished floor. */
function shell(c: C2) {
  bay(c, 1);
  const up = sheet(320, 180, 2, (t) => { bay(t, 4); bay(t, 2); });
  mirrorBelow(c, up, 116, 0.2, 0.5);
  c.fillStyle = lg(c, 0, 100, 0, 180, [0, 'rgba(24,30,46,0)'], [1, 'rgba(24,30,46,.34)']); c.fillRect(0, 100, 320, 80); // the foreground falls off into the dim
}
/** What gives off light: the strips, the windows, and the bloom-catching glow round each. */
function lamps(c: C2) {
  bay(c, 4);
  for (let y = 6; y < 40; y += 7) for (let x = -10 + (y % 14); x < 320; x += 34) halo(c, x + 10, y + 0.7, 16, '236,242,255', 0.22);
  for (let x = 6; x < 320; x += 28) halo(c, x, 79, 22, '255,246,228', 0.18); // the office windows' warm spill
}
/** The board's face: the plain white, the back of the hall's strip lights in its gloss, and a cool fall-off towards the tray. */
function face(c: C2) {
  bay(c, 16);
  c.save(); c.beginPath(); c.rect(BX0, BY0, BX1 - BX0, BY1 - BY0); c.clip();
  c.fillStyle = lg(c, 0, BY0, 0, BY1, [0, 'rgba(80,92,118,0)'], [0.6, 'rgba(80,92,118,.04)'], [1, 'rgba(80,92,118,.11)']); c.fillRect(BX0, BY0, BX1 - BX0, BY1 - BY0);
  c.fillStyle = lg(c, BX0, 0, BX1, 0, [0, 'rgba(60,70,96,.07)'], [0.35, 'rgba(60,70,96,0)']); c.fillRect(BX0, BY0, BX1 - BX0, BY1 - BY0); // the dark cylinders, faintly, in the left of the gloss
  soft(c, 10); for (let i = 0; i < 6; i++) el(c, BX0 + 22 + i * 36, BY0 + 6 + (i % 2) * 3, 13, 1.6, 'rgba(255,255,255,.5)'); soft(c, 0); // the ceiling strips reflected along the top
  c.restore();
}
/** The damp the eraser leaves on the lower board, soft at every edge (scaled across as the wipe runs). */
function wetArea(c: C2) { soft(c, 8); c.fillStyle = 'rgba(184,198,224,1)'; c.fillRect(6, 6, 200, 84); soft(c, 0); }
function damp(c: C2) { soft(c, 6); el(c, 7, 50, 6, 46, 'rgba(112,128,162,.6)'); soft(c, 2); el(c, 12.5, 50, 0.9, 44, 'rgba(255,255,255,.8)'); soft(c, 0); } // the eraser's wet streak: a darker, wet band with a bright leading edge

type Im = Phaser.GameObjects.Image;
/**
 * What the board does as it is drawn on, in HD and in XG alike (scenes/Whiteboard.ts makes one in XG, where the look's own
 * `live` does not run): fresh ink that glints for a moment after the tip, over the ink, and the eraser's wet band crossing the
 * lower board for the sum, with the damp it leaves, under the ink. It reads the scene's numbers from `hf.state`.
 */
export class InkFx {
  glints: Im[] = []; next = 0; was = 0; band: Im; wet: Im;
  /** How strong the band and the damp are: over the 3D board (XG, no post pass) the same tint reads about twice as dark. */
  k: number;
  constructor(readonly hf: HiFi) {
    const s = hf.scene; this.k = hf.sprites ? 0.5 : 1;
    if (!s.textures.exists('hf_wb_wet')) texAt(s, 'hf_wb_wet', 212, 96, 1, wetArea);
    this.band = hf.below(s.add.image(BX0, (BY0 + BY1) / 2 + 20, 'hf_wb_damp').setScale((1 / 2) * 0.9, (1 / 2) * 1.1).setAlpha(0), 'g');
    this.wet = hf.below(s.add.image(BX0, 64, 'hf_wb_wet').setOrigin(0).setScale(1, (BY1 - 64) / 96).setAlpha(0), 'g');
    for (let i = 0; i < 36; i++) { const g = s.add.image(0, 0, 'puff').setScale(S * 0.09).setBlendMode('ADD').setAlpha(0); hf.hud(g); this.glints.push(g); }
  }
  step(dt: number) {
    const st = this.hf.state;
    // the glints: one left behind every few hundredths of a second while the marker draws, each fading as the ink dries
    this.next -= dt;
    if (st.down && this.next <= 0) { this.next = 0.03; const g = this.glints.shift()!; this.glints.push(g); g.setPosition(st.mx, st.my).setAlpha(0.32).setTint(st.red ? 0xffd2d6 : 0xdce6ff); }
    for (const g of this.glints) if (g.alpha > 0) g.setAlpha(Math.max(0, g.alpha - dt * 0.4));
    // the wipe: the wet band crosses the lower board as the scene's wipe runs, and the damp it leaves dries over two seconds
    const w = st.wipe || 0;
    this.band.setX(BX0 + w * (BX1 - BX0)).setAlpha(w > 0 && w < 1 ? Math.sin(Math.PI * w) * 0.6 * this.k : 0);
    if (w > this.was) this.wet.setAlpha(Math.min(0.14 * this.k, this.wet.alpha + (w - this.was) * 0.14 * this.k)).setScale(Math.max(0.01, w * (BX1 - BX0) / 212), (BY1 - 64) / 96);
    else if (w >= 1) this.wet.setAlpha(Math.max(0, this.wet.alpha - dt * 0.05));
    this.was = w;
  }
}
let o: { mir: Im; shadow: Im; fx: InkFx } | undefined;
export const bayLook: Look = {
  build(scene) {
    texAt(scene, 'hf_wb_shell', 320, 180, 2, shell);
    texAt(scene, 'hf_wb_lamps', 320, 180, D, lamps);
    texAt(scene, 'hf_wb_things', 320, 180, 3, (c) => bay(c, 2));
    texAt(scene, 'hf_wb_frame', 320, 180, D, (c) => bay(c, 8));
    texAt(scene, 'hf_wb_face', 320, 180, D, face);
    texAt(scene, 'hf_wb_tray', 320, 180, D, (c) => bay(c, 32));
    texAt(scene, 'hf_wb_damp', 16, 100, 2, damp);
  },
  layers: [{ key: 'hf_wb_shell', w: 320 }, { key: 'hf_wb_lamps', w: 320, add: true, alpha: 0.9 }, { key: 'hf_wb_things', w: 320, lit: true }, { key: 'hf_wb_frame', w: 320, lit: true }, { key: 'hf_wb_face', w: 320 }, { key: 'hf_wb_tray', w: 320, lit: true }],
  ambient: 0x7b859c,
  lights: [
    { x: 24, y: 36, r: 120, color: 0xe8eefc, i: 0.6 }, { x: 86, y: 36, r: 120, color: 0xe8eefc, i: 0.6 }, { x: 200, y: 30, r: 160, color: 0xe8eefc, i: 0.4 }, // the ceiling strips
    { x: 40, y: 80, r: 70, color: 0xfff1dc, i: 0.35 }, // the windows' warm spill on the cylinders' tops
  ],
  heroLight: { r: 44, color: 0xffeedd, i: 0.6, dx: -8, dy: -16 },
  motes: { tint: 0xdfe6ff, count: 40 },
  grade: { threshold: 0.92, bloom: 0.3, exposure: 1.12, contrast: 1.04, saturation: 1.02, shadows: [0.9, 0.96, 1.1], highs: [1.03, 1.0, 0.96], vignette: 0.36, grain: 0.022, fringe: 0.003 },
  live(hf) {
    const s = hf.scene, peter = hf.tags.peter as Im;
    // a contact shadow and a soft reflection under the lead, in the polished floor
    const shadow = hf.below(s.add.image(peter.x, peter.y + 0.4, 'hf_shadow').setScale(0.7, 0.6).setAlpha(0.7), 'peter');
    const mir = hf.below(s.add.image(peter.x, peter.y, peter.texture.key).setOrigin(0.5, 0).setFlipY(true).setScale(peter.scaleX, peter.scaleY * 0.5).setAlpha(0.16).setTint(0x9fb0d8), 'peter');
    o = { mir, shadow, fx: new InkFx(hf) };
  },
  step(hf, dt) {
    if (!o) return;
    const peter = hf.tags.peter as Im;
    o.mir.setTexture(peter.texture.key).setPosition(peter.x, peter.y).setFlipX(peter.flipX); o.shadow.setPosition(peter.x, peter.y + 0.4); // he walks off at the end
    o.fx.step(dt);
  },
  // the scene changes looks or ends: what live() made goes, and the next live() starts afresh (o is module state)
  stop() { if (o) for (const g of [o.mir, o.shadow, o.fx.band, o.fx.wet, ...o.fx.glints]) g.destroy(); o = undefined; },
};

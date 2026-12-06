import Phaser from 'phaser';
import { S } from '../art';
import type { Look } from '../hifi';
import { sx, sy } from '../hull/view2d';

// ------------------------------------------------------------------ QUIET THE HULL: a build shed in New Plymouth, then a lab in Parnell
// No source gives the hour or the weather (the research notes, Q5 and the reference sheet), so they are the game's: a
// grey working day in the shed, daylight through a clerestory, the hull lit by work lamps hung from the trusses and
// a portable lamp inside it; then the lab at Industrial Research in the evening, under fluorescent tubes. The scene draws
// all three pictures (src/hull/view2d.ts, at a finer grain in HD); the look grades them cool in the shadows and warm in
// the lamps, lets the lamps bloom and breathe, and in act two a soft light over the plate. `hf.set({ act })`: 0 the
// shed, 1 the turn, 2 the bench; `ring` 0..1, how hard the loudest panel rings, warms the lamp-light a little.
type Im = Phaser.GameObjects.Image;
let o: { shed: Im[]; bench: Im[] } | undefined;
export const hullLook: Look = {
  build() { /* the scene draws its own pictures */ },
  layers: [],
  grade: { threshold: 0.62, bloom: 0.75, exposure: 1.04, contrast: 1.08, saturation: 1.02, shadows: [0.9, 0.97, 1.1], highs: [1.06, 1.0, 0.92], vignette: 0.46, grain: 0.035, fringe: 0.004 },
  live(hf) {
    const s = hf.scene, puff = (x: number, y: number, k: number, ky: number, tint: number, a: number) => s.add.image(x, y, 'puff').setScale(S * k, S * ky).setTint(tint).setBlendMode('ADD').setAlpha(a).setDepth(5);
    const shed = [40, 110, 180].map((x) => puff(x, 19, 3.2, 1.6, 0xffe2b0, 0.5));
    shed.push(puff(sx(13.2), sy(2.95) + 1.3, 2.4, 2.0, 0xfff0c8, 0.55), puff(102, 26, 22, 1.4, 0xdfe8f0, 0.1));   // the portable lamp in the cabin; daylight through the clerestory
    const bench = [60, 160, 260].map((x) => puff(x, 5, 6, 1.4, 0xeef8e8, 0.35));
    bench.push(puff(162, 70, 8, 6, 0xfff4e0, 0.12));                                                             // the light the tubes put on the plate
    bench.forEach((b) => b.setVisible(false));
    o = { shed, bench };
  },
  step(hf) {
    if (!o) return; const act = hf.state.act ?? 0, ring = hf.state.ring ?? 0, t = hf.t;
    o.shed.forEach((b, i) => b.setVisible(act === 0).setAlpha((i < 3 ? 0.45 : i === 3 ? 0.5 : 0.1) * (1 + 0.04 * Math.sin(t * 2.1 + i * 1.7) + 0.15 * ring)));
    o.bench.forEach((b, i) => b.setVisible(act === 2).setAlpha((i < 3 ? 0.32 : 0.12) * (1 + 0.03 * Math.sin(t * 50 + i))));   // tubes flicker, faintly
  },
  stop() { o = undefined; },
};

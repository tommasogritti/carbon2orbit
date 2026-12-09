import Phaser from 'phaser';
import { S } from '../art';
import type { Look } from '../hifi';
import { CELL, STAND } from '../grain/view2d';

// ------------------------------------------------------------------ THE GREY BAR: a lab at Parnell, a test cell, a stand in a quarry
// No source gives the hour or the light (the research notes, O4), so they are the game's: the laboratory on a working
// day under fluorescent tubes; a block-walled cell lit by one lamp and then by the motor; a quarry's wet floor under a
// grey sky. The scene draws all its pictures (src/grain/view2d.ts, at a finer grain in HD) and the smoke and the light
// in them (scenes/grainDraw.ts); the look grades them, lets the tubes bloom and flicker faintly, and when a motor burns
// throws its light on the room. `hf.set({ act, burn, boom })`: `act` the scene's picture (0 the lab, 1 the cell, 2 the
// stand, 3 and up the close-ups and the last picture, which the look leaves alone); `burn` the chamber's pressure as a
// share of its limit; `boom` 1..0 after a case splits or a web burns through; `pan` how far the stand is panned.
type Im = Phaser.GameObjects.Image;
let o: { lab: Im[]; cell: Im[]; stand: Im[] } | undefined;
export const grainLook: Look = {
  build() { /* the scene draws its own pictures */ },
  layers: [],
  grade: { threshold: 0.66, bloom: 0.8, exposure: 1.03, contrast: 1.07, saturation: 1.03, shadows: [0.92, 0.98, 1.08], highs: [1.05, 1.0, 0.94], vignette: 0.42, grain: 0.03, fringe: 0.004 },
  live(hf) {
    const s = hf.scene, puff = (x: number, y: number, k: number, ky: number, tint: number, a: number) => s.add.image(x, y, 'puff').setScale(S * k, S * ky).setTint(tint).setBlendMode('ADD').setAlpha(a).setDepth(5);
    const lab = [50, 160, 270].map((x) => puff(x, 10, 7, 1.5, 0xeef8e8, 0.4));
    lab.push(puff(160, 60, 26, 9, 0xf2f6ee, 0.07));                                                       // the tubes' light on the benches
    const cell = [puff(CELL.lamp[0], CELL.lamp[1], 2.2, 2.2, 0xff5a40, 0.0), puff(CELL.x0 + 130, CELL.y, 26, 13, 0xfff0d8, 0), puff(CELL.x0 + 120, CELL.y + 30, 30, 4, 0xffe0b0, 0)];   // the lamp; the plume's light on the walls and the floor
    const stand = [puff(STAND.x1 + 26, STAND.y, 16, 9, 0xffb468, 0), puff(STAND.x1 + 20, STAND.floor + 2, 22, 3, 0xffa858, 0), puff(160, 20, 40, 8, 0xe8eef2, 0.08)];   // the plume's light on the quarry's floor; the grey sky's glare
    [...cell, ...stand].forEach((b) => b.setVisible(false));
    o = { lab, cell, stand };
  },
  step(hf) {
    if (!o) return; const act = hf.state.act ?? 0, burn = Math.min(1.3, hf.state.burn ?? 0), boom = hf.state.boom ?? 0, t = hf.t, fl = 1 + 0.08 * Math.sin(t * 43) + 0.05 * Math.sin(t * 67);
    o.lab.forEach((b, i) => b.setVisible(act === 0).setAlpha((i < 3 ? 0.38 : 0.07) * (1 + 0.03 * Math.sin(t * 50 + i))));   // tubes flicker, faintly
    o.cell.forEach((b, i) => b.setVisible(act === 1).setAlpha(i === 0 ? 0 : Math.min(0.9, (i === 1 ? 0.3 : 0.22) * burn * fl + 0.6 * boom)));
    const pan = hf.state.pan ?? 0;
    o.stand.forEach((b, i) => b.setVisible(act === 2).setX(i === 2 ? 160 : STAND.x1 + pan + (i ? 24 : 30)).setAlpha(i === 2 ? 0.08 : Math.min(0.9, (i === 0 ? 0.24 : 0.2) * burn * fl + 0.5 * boom)));
  },
  stop() { o = undefined; },
};

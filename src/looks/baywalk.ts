import { D, C2, lg } from '../art';
import { bayWalk } from '../scenes/bayWalk';
import { texAt, halo, sheet } from '../hifi';
import type { Look } from '../hifi';
import { bayLook } from './bay';

// ------------------------------------------------------------------ The space application equation: the walk across the bay
// The same hall and the same light as the board (looks/bay.ts: the Iridium video's own, 29 June 2026), seen side-on as the
// tracking shot walks across it. Its ambient, the warm key on the lead, the dust and the grade are the board's, so the two
// acts read as one room; only the layers differ: `bayWalk()` drawn in its parts, the hall and its things lit by Light2D, the
// strips and the office windows on a layer of their own that the bloom catches, and the polished floor mirroring the
// cylinders and the windows. Every word, the viewfinder and the take counter are on the HUD.

const mirrorBelow = (c: C2, src: HTMLCanvasElement, y: number, alpha: number, k = 0.5) => { // rows just above y appear just below it, fading towards the camera
  const m = sheet(320, 180, 2, (t) => {
    t.save(); t.translate(0, y); t.scale(1, -k); t.translate(0, -y); t.drawImage(src, 0, 0, 320, 180); t.restore();
    t.globalCompositeOperation = 'destination-in'; t.fillStyle = lg(t, 0, y, 0, y + 34, [0, 'rgba(0,0,0,1)'], [1, 'rgba(0,0,0,0)']); t.fillRect(0, y, 320, 180 - y); t.clearRect(0, 0, 320, y);
  });
  c.save(); c.globalAlpha = alpha; c.drawImage(m, 0, 0, 320, 180); c.restore();
};
function shell(c: C2) {
  bayWalk(c, 1);
  const up = sheet(320, 180, 2, (t) => { bayWalk(t, 4); bayWalk(t, 2); });
  mirrorBelow(c, up, 112, 0.2, 0.5);
  c.fillStyle = lg(c, 0, 112, 0, 180, [0, 'rgba(24,30,46,0)'], [1, 'rgba(24,30,46,.3)']); c.fillRect(0, 112, 320, 68); // the foreground falls off into the dim
}
function lamps(c: C2) {
  bayWalk(c, 4);
  for (let y = 5; y < 36; y += 6.5) for (let x = -12 + (y % 13); x < 320; x += 30) halo(c, x + 9, y + 0.7, 15, '236,242,255', 0.2);
  for (let x = 6; x < 320; x += 26) halo(c, x, 76, 20, '255,246,228', 0.16); // the offices' warm spill
}
export const bayWalkLook: Look = {
  build(scene) {
    texAt(scene, 'hf_bw_shell', 320, 180, 2, shell);
    texAt(scene, 'hf_bw_lamps', 320, 180, D, lamps);
    texAt(scene, 'hf_bw_things', 320, 180, 3, (c) => bayWalk(c, 2));
  },
  layers: [{ key: 'hf_bw_shell', w: 320 }, { key: 'hf_bw_lamps', w: 320, add: true, alpha: 0.9 }, { key: 'hf_bw_things', w: 320, lit: true }],
  get ambient() { return bayLook.ambient; },
  lights: [
    { x: 40, y: 34, r: 130, color: 0xe8eefc, i: 0.6 }, { x: 150, y: 30, r: 140, color: 0xe8eefc, i: 0.5 }, { x: 260, y: 30, r: 140, color: 0xe8eefc, i: 0.45 }, // the ceiling strips
    { x: 60, y: 78, r: 70, color: 0xfff1dc, i: 0.3 }, { x: 200, y: 78, r: 80, color: 0xfff1dc, i: 0.3 }, // the windows' warm spill
  ],
  // the board's own, read when the scene starts (so the order the modules load in does not matter)
  get heroLight() { return bayLook.heroLight; },
  get motes() { return bayLook.motes; },
  get grade() { return bayLook.grade; },
};

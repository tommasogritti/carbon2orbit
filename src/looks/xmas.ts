import Phaser from 'phaser';
import { S, C2, el, line, lg, rg, rng } from '../art';
import { W } from '../core';
import { mahiaFar, mahiaMid } from '../backdrops';
import { texAt, soft, add, halo, sheet } from '../hifi';
import type { HiFi, Look, LightDef } from '../hifi';
import { tiles as mahiaTiles } from './mahia';

// ------------------------------------------------------------------ Sleigh Stage: Christmas Eve at Māhia, a summer evening
// The holiday special's walk down the coast (theme mahia-xmas): the same land as Road to Māhia, the plain drawings' own
// (`mahiaFar`, `mahiaMid`), but on a still, warm December evening instead of a spring squall. A clear sky going from blue
// overhead to apricot at the horizon, the sun low over the bay with a path of light on a calm sea, pink cloud in long
// streaks, the land lit gold from the side, and a little pollen and the odd moth in the air.
const SKY = 380, FAR = 520, MID = 760, SUN = [300, 74], HZ = 101;
const glow: LightDef[] = [{ x: 0, y: 96, r: 240, color: 0xffb870, i: 0.55 }]; // the low sun, kept off to the right of the view

function sky(c: C2) {
  const [sx, sy] = SUN, r = rng(23);
  c.fillStyle = lg(c, 0, 0, 0, HZ, [0, '#2c3f7a'], [0.45, '#6a6ea8'], [0.75, '#d892a0'], [0.92, '#ffbe84'], [1, '#ffd9a0']); c.fillRect(0, 0, SKY, HZ);
  halo(c, sx, sy, 120, '255,190,120', 0.5); halo(c, sx, sy, 34, '255,236,190', 0.9);
  el(c, sx, sy, 7, 7, rg(c, sx, sy, 0, 7, [0, '#fffbea'], [0.7, '#ffe6a8'], [1, '#ffc878']));
  soft(c, 3);
  for (let i = 0; i < 26; i++) { // long thin streaks of cloud, pink underneath where the sun catches them
    const x = r() * (SKY + 60) - 30, y = 14 + r() * 60, rx = 26 + r() * 50, ry = 1.2 + r() * 2.2, near = Math.max(0, 1 - Math.hypot(x - sx, (y - sy) * 2) / 220);
    el(c, x, y, rx, ry, `rgba(${150 + near * 100},${110 + near * 80},${150 - near * 40},${0.35 + r() * 0.25})`);
    el(c, x + 2, y + ry * 0.6, rx * 0.8, ry * 0.5, `rgba(255,${170 + near * 60},${150 + near * 30},${0.25 + near * 0.4})`);
  }
  soft(c, 0);
  // a calm sea: warm near the horizon under the sun, deep blue toward the shore, and a path of light across it
  c.fillStyle = lg(c, 0, HZ, 0, 180, [0, '#f0b070'], [0.08, '#6a7aa0'], [0.45, '#2f5a86'], [1, '#183a5c']); c.fillRect(0, HZ, SKY, 80);
  for (let i = 0; i < 200; i++) { const k = r() ** 1.4, y = HZ + 1 + k * 78, x = r() * SKY; line(c, x, y, x + 2 + k * 8, y, `rgba(20,40,70,${0.12 + r() * 0.16})`, 0.3 + k * 0.4); }
  add(c, () => { for (let i = 0; i < 220; i++) { const k = r() ** 1.2, y = HZ + 1 + k * 70, spread = 6 + k * 50, x = sx + (r() - 0.5) * 2 * spread; line(c, x, y, x + 1 + k * 6, y, `rgba(255,${200 + r() * 40},${130 + r() * 60},${0.25 + r() * 0.45})`, 0.3 + k * 0.4); } }); // the sun's path on the water
  c.fillStyle = lg(c, 0, HZ - 5, 0, HZ + 4, [0, 'rgba(255,220,170,0)'], [0.6, 'rgba(255,220,170,.55)'], [1, 'rgba(255,220,170,0)']); c.fillRect(0, HZ - 5, SKY, 9);
}
function far(c: C2) {
  c.drawImage(sheet(FAR, 180, 3, (t) => { // the long white cloud, blushing
    mahiaFar(t, 4); t.setTransform(3, 0, 0, 3, 0, 0); t.globalCompositeOperation = 'source-atop';
    t.fillStyle = lg(t, 0, 20, 0, 58, [0, 'rgba(255,214,200,.35)'], [1, 'rgba(200,120,140,.45)']); t.fillRect(0, 0, FAR, 180);
  }), 0, 0, FAR, 180);
  c.drawImage(sheet(FAR, 180, 3, (t) => { // the land and the boats, warm in the low light, hazier with distance
    mahiaFar(t, 2); t.setTransform(3, 0, 0, 3, 0, 0); t.globalCompositeOperation = 'source-atop';
    t.fillStyle = lg(t, 0, 60, 0, 112, [0, 'rgba(255,190,150,.32)'], [1, 'rgba(120,90,110,.2)']); t.fillRect(0, 0, FAR, 180);
    t.fillStyle = lg(t, 0, 0, FAR, 0, [0, 'rgba(255,200,120,0)'], [1, 'rgba(255,200,120,.22)']); t.fillRect(0, 0, FAR, 180);
  }), 0, 0, FAR, 180);
}
function mid(c: C2) {
  c.drawImage(sheet(MID, 180, 4, mahiaMid), 0, 0, MID, 180);
  c.save(); c.globalCompositeOperation = 'source-atop';
  c.fillStyle = lg(c, 0, 60, 0, 150, [0, 'rgba(255,196,120,.26)'], [0.6, 'rgba(255,170,110,.12)'], [1, 'rgba(70,40,70,.18)']); c.fillRect(0, 0, MID, 180); // gold from the low sun, a little dusk in the hollows
  const r = rng(12); for (let i = 0; i < 700; i++) { const x = r() * MID, y = 92 + r() * 46; line(c, x, y, x + 0.4 - r() * 0.8, y - 0.6 - r() * 0.8, r() < 0.5 ? 'rgba(40,70,30,.16)' : 'rgba(255,226,150,.16)', 0.25); } // grass standing still, lit on its tips
  c.restore();
}

type Em = Phaser.GameObjects.Particles.ParticleEmitter;
let o: { sea: Phaser.GameObjects.TileSprite[]; pollen: Em } | undefined;
export const xmasLook: Look = {
  build(scene) {
    texAt(scene, 'hf_xm_sky', SKY, 180, 2, sky); texAt(scene, 'hf_xm_far', FAR, 180, 3, far); texAt(scene, 'hf_xm_mid', MID, 180, 4, mid);
    texAt(scene, 'hf_xm_water', 32, 30, 4, (c) => { // the sea in the gaps: calm, with the evening sky in it
      c.fillStyle = lg(c, 0, 0, 0, 30, [0, '#f2c08a'], [0.14, '#4a6e98'], [1, '#15304e']); c.fillRect(0, 2, 32, 28);
      c.beginPath(); c.moveTo(0, 2.4); for (let x = 0; x <= 32; x += 8) c.quadraticCurveTo(x + 4, 1.2, x + 8, 2.4); c.lineTo(32, 5); c.lineTo(0, 5); c.closePath(); c.fillStyle = 'rgba(255,226,180,.6)'; c.fill();
      for (let i = 0; i < 6; i++) line(c, 3 + i * 5, 8 + (i % 3) * 5, 6 + i * 5, 8 + (i % 3) * 5, 'rgba(255,214,160,.35)', 0.4);
    });
    if (!scene.textures.exists('t_hf_mahia')) mahiaTiles(scene); // Road to Māhia's turf and ledges
  },
  layers: [{ key: 'hf_xm_sky', w: SKY }, { key: 'hf_xm_far', w: FAR }, { key: 'hf_xm_mid', w: MID }],
  tiles: 'hf_mahia',
  ambient: 0xd2b4a8,
  lights: glow,
  heroLight: { r: 70, color: 0xffd8a8, i: 0.3, dx: 18, dy: -6 },
  motes: { tint: 0xffe2a0, count: 26 },
  deco: true, mirror: 0, pit: null,
  grade: { threshold: 0.82, bloom: 0.5, exposure: 1.04, contrast: 1.08, saturation: 1.1, shadows: [0.92, 0.84, 1.04], highs: [1.12, 1.02, 0.86], vignette: 0.42, grain: 0.022, fringe: 0.004 },
  live(hf) {
    const s = hf.scene, cam = s.cameras.main;
    for (let i = 0; i < 5; i++) (hf.tags['cloud' + i] as Phaser.GameObjects.Image | undefined)?.setTint(0xffc8c0).setAlpha(0.8); // the scene's own drifting clouds, pink in the evening
    const sea = hf.pits().map(([x0, x1]) => s.add.tileSprite(x0, 150, (x1 - x0) * 4, 30 * 4, 'hf_xm_water').setOrigin(0).setScale(S).setDepth(0.6));
    for (const [x0, x1] of hf.pits()) s.add.particles((x0 + x1) / 2, 151, 'puff', { x: { min: -(x1 - x0) / 2, max: (x1 - x0) / 2 }, speedY: { min: -20, max: -6 }, gravityY: 40, lifespan: { min: 500, max: 900 }, scale: { start: S * 0.1, end: S * 0.03 }, alpha: { start: 0.7, end: 0 }, tint: 0xffe8c8, frequency: 260 }).setDepth(0.7); // a lap of foam
    const pollen = s.add.particles(0, 0, 'puff', { x: { onEmit: () => cam.worldView.x + Math.random() * W } as any, y: { min: 40, max: 150 }, speedX: { min: -8, max: 8 }, speedY: { min: -10, max: 4 }, lifespan: { min: 3000, max: 5000 }, scale: { min: S * 0.04, max: S * 0.08 }, alpha: { start: 0, end: 0.9, ease: 'Sine.easeInOut' } as any, tint: [0xfff0b0, 0xffd080], blendMode: 'ADD', frequency: 180 }).setDepth(6.4);
    o = { sea, pollen };
  },
  step(hf, dt) {
    if (!o) return;
    glow[0].x = hf.scene.cameras.main.worldView.x + W * 0.92; // the sun stays low off to the right, over the bay
    for (const w of o.sea) { w.tilePositionX += 8 * dt * 4; w.y = 150 + Math.sin(hf.t * 0.9 + w.x) * 0.5; }
  },
};

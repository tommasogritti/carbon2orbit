import Phaser from 'phaser';
import { D, S, C2, lg, rg, el } from '../art';
import { walkHall, setHall, CAGE, rib, hoop, HOOPS, TUBES, LAMPS, LAMP_Y, STAGES } from '../scenes/HatTrick';
import { texAt, soft, halo, sheet } from '../hifi';
import type { Look } from '../hifi';

// ------------------------------------------------------------------ Eating the Hat: the two rooms of the Neutron announcement video
// The light is the video's own (Rocket Lab, "Introducing Neutron", 1 March 2021, read from its frames: docs/research/
// eat-the-hat-references.md). The walk is in a bright factory hall with white walls under a dark trussed roof, lit by rows
// of round high-bay pendants: an even, cool light with soft shadows, a glossy floor that mirrors the stages and the orange
// walkway band, a little haze. The dinner is in a dark hangar: the half fairing shell lit by the white strips up its
// meridians and round its hoops, short bright tubes at its foot, a soft white key from in front on the man at the table,
// and blue only beyond the shell, where film lights wash the far walls; a dark mirror floor, a cool, slightly desaturated
// grade. Both rooms are the plain drawings (`walkHall`, `setHall`), redrawn in their parts: the room and its things lit by
// Light2D, the lamps on a layer of their own that the bloom catches. The scene changes from one look to the other while the
// drape is across the picture (`HiFi.swap`). Every word is on the HUD.

const mirrorBelow = (c: C2, src: HTMLCanvasElement, y: number, alpha: number, k = 0.5) => { // rows just above y appear just below it
  c.save(); c.beginPath(); c.rect(0, y, 320, 180 - y); c.clip(); c.globalAlpha = alpha;
  c.translate(0, y); c.scale(1, -k); c.translate(0, -y); c.drawImage(src, 0, 0, 320, 180); c.restore();
};

function walkShell(scene: Phaser.Scene) {
  return (c: C2) => {
    walkHall(c, scene, 1);
    const things = sheet(320, 180, D, (t) => { walkHall(t, scene, 2); walkHall(t, scene, 4); });
    mirrorBelow(c, things, 136, 0.18, 0.45); // the epoxy floor: a soft mirror of the stages and the lamps
    c.fillStyle = lg(c, 0, 114, 0, 126, [0, 'rgba(70,78,96,0)'], [0.8, 'rgba(70,78,96,.16)'], [1, 'rgba(70,78,96,0)']); c.fillRect(0, 114, 320, 12); // where the wall meets the floor
    c.fillStyle = lg(c, 0, 120, 0, 180, [0, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,.16)']); c.fillRect(0, 120, 320, 60); // the floor brightens towards the camera
    c.fillStyle = lg(c, 0, 145, 0, 158, [0, 'rgba(255,170,130,.22)'], [1, 'rgba(255,120,80,0)']); c.fillRect(0, 145, 320, 13); // the gloss on the walkway band
    for (const x of LAMPS) { c.fillStyle = rg(c, x, 150, 2, 40, [0, 'rgba(255,255,255,.2)'], [1, 'rgba(255,255,255,0)']); c.save(); c.translate(x, 150); c.scale(1, 0.2); c.translate(-x, -150); c.fillRect(x - 40, 110, 80, 80); c.restore(); } // each pendant's sheen on the floor
    soft(c, 6); el(c, 160, 70, 170, 26, 'rgba(235,240,250,.08)'); soft(c, 0); // haze towards the back
  };
}
function walkLamps(scene: Phaser.Scene) {
  return (c: C2) => { walkHall(c, scene, 4); for (const x of LAMPS) halo(c, x, LAMP_Y + 0.4, 22, '235,244,255', 0.55); };
}
function setShell(scene: Phaser.Scene) {
  return (c: C2) => {
    setHall(c, scene, 1);
    const lit = sheet(320, 180, D, (t) => { setHall(t, scene, 2); setHall(t, scene, 4); });
    mirrorBelow(c, lit, 150, 0.34, 0.4); // a dark, polished floor
    soft(c, 6); for (const [x, y, w, h, a] of [[40, 70, 50, 40, 0.06], [280, 70, 50, 40, 0.06], [160, 132, 150, 22, 0.05]] as number[][]) el(c, x, y, w, h, `rgba(110,140,220,${a})`); soft(c, 0); // haze hanging in the hangar, bluest by the walls
  };
}
function setLamps(scene: Phaser.Scene) {
  return (c: C2) => {
    setHall(c, scene, 4);
    for (const x of [16, 304]) halo(c, x, 107, 34, '70,130,255', 0.5); // the film lights
    for (const k of TUBES) { const [x] = rib(k, 0.02); halo(c, x, 138, 14, '235,242,255', 0.35); } // the tubes at the shell's foot
    for (let i = 1; i < CAGE.ribs - 1; i++) { const k = -1 + (2 * i) / (CAGE.ribs - 1); for (const t of HOOPS) { const [x, y] = hoop(k, t); halo(c, x, y, 6, '220,232,255', 0.1); } } // where strip meets hoop
  };
}
function key(c: C2) { soft(c, 5); c.fillStyle = lg(c, 0, 0, 0, 120, [0, 'rgba(246,248,252,.35)'], [1, 'rgba(246,248,252,0)']); c.beginPath(); c.moveTo(60, 0); c.lineTo(100, 0); c.lineTo(150, 120); c.lineTo(10, 120); c.closePath(); c.fill(); soft(c, 0); }

type Im = Phaser.GameObjects.Image;
/** What the walk's look made in `live`, so a change of look (the drape) can take it away again. */
let glints: Im[] = [];
export const hatWalkLook: Look = {
  build(scene) {
    texAt(scene, 'hf_hw_shell', 320, 180, D, walkShell(scene)); texAt(scene, 'hf_hw_things', 320, 180, D, (c) => walkHall(c, scene, 2)); texAt(scene, 'hf_hw_lamps', 320, 180, D, walkLamps(scene));
  },
  layers: [{ key: 'hf_hw_shell', w: 320 }, { key: 'hf_hw_things', w: 320, lit: true }, { key: 'hf_hw_lamps', w: 320, add: true, alpha: 0.85 }],
  ambient: 0xa9aec0,
  lights: LAMPS.map((x) => ({ x, y: LAMP_Y + 6, r: 110, color: 0xf2f6ff, i: 0.75 })),
  heroLight: { r: 46, color: 0xffffff, i: 0.45, dy: -6 },
  motes: { tint: 0xffffff, count: 70 },
  grade: { threshold: 0.84, bloom: 0.42, exposure: 1.03, contrast: 1.05, saturation: 1.04, shadows: [0.95, 0.98, 1.07], highs: [1.02, 1.01, 0.98], vignette: 0.32, grain: 0.02, fringe: 0.003 },
  live(hf) {
    const s = hf.scene; // a glint that runs along each carbon stage now and then, as the camera passes
    glints = STAGES.map(([x, y, len]) => s.add.image(x, y + 2, 'puff').setScale(S * 1.6, S * 0.35).setTint(0xffffff).setBlendMode('ADD').setAlpha(0).setData('len', len));
    glints.forEach((g, i) => s.tweens.add({ targets: g, x: g.x + (g.getData('len') as number) - 10, alpha: { from: 0, to: 0.5 }, duration: 2600, delay: i * 1300, repeat: -1, repeatDelay: 3000 }));
  },
  stop() { for (const g of glints) { g.scene?.tweens.killTweensOf(g); g.destroy(); } glints = []; },
};

let o: { key: Im; strips: Im; motor: Im; haze: Phaser.GameObjects.Particles.ParticleEmitter; warm: number } | undefined;
export const hatSetLook: Look = {
  build(scene) {
    texAt(scene, 'hf_hs_shell', 320, 180, D, setShell(scene)); texAt(scene, 'hf_hs_things', 320, 180, D, (c) => setHall(c, scene, 2)); texAt(scene, 'hf_hs_lamps', 320, 180, D, setLamps(scene));
    texAt(scene, 'hf_hs_key', 160, 120, 1, key);
  },
  layers: [{ key: 'hf_hs_shell', w: 320 }, { key: 'hf_hs_things', w: 320, lit: true }, { key: 'hf_hs_lamps', w: 320, add: true }],
  ambient: 0x4a5068,
  lights: [
    { x: 160, y: 40, r: 130, color: 0xf6f4ef, i: 1.0 },   // the key light on the man at the table: a soft white, a touch warmer as he eats
    { x: 16, y: 108, r: 110, color: 0x3d7bff, i: 0.55 }, { x: 304, y: 108, r: 110, color: 0x3d7bff, i: 0.55 }, // the film lights beyond the shell
    { x: 160, y: 70, r: 200, color: 0xdce6ff, i: 0.3 },  // what the lit strips throw back: a white rim on him and the cloth
  ],
  motes: { tint: 0xbcd0ff, count: 40 },
  grade: { threshold: 0.84, bloom: 0.58, exposure: 0.97, contrast: 1.1, saturation: 0.94, shadows: [0.88, 0.94, 1.14], highs: [1.02, 1.02, 1.02], vignette: 0.5, grain: 0.03, fringe: 0.005, streak: 0.22 },
  live(hf) {
    const s = hf.scene, back = <T extends Phaser.GameObjects.GameObject>(q: T) => hf.below(q, 'peter');
    const keyCone = back(s.add.image(160, 0, 'hf_hs_key').setOrigin(0.5, 0).setBlendMode('ADD').setAlpha(0.2));
    const strips = back(s.add.image(0, 0, 'hf_hs_lamps').setOrigin(0).setScale(1 / D).setBlendMode('ADD').setAlpha(0));
    s.tweens.add({ targets: strips, alpha: 0.16, duration: 3200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); // the strips breathe
    const haze = back(s.add.particles(0, 0, 'puff', { x: { min: 20, max: 300 }, y: { min: 120, max: 160 }, lifespan: { min: 6000, max: 11000 }, speedX: { min: -3, max: 3 }, speedY: { min: -2, max: 0 }, scale: { min: S * 1.2, max: S * 3 }, alpha: { values: [0, 0.05, 0] } as any, tint: 0x9fb6ff, blendMode: 'ADD', frequency: 500, advance: 8000 })); // low haze
    const motor = hf.above(s.add.image(198, 128, 'puff').setScale(S * 0.8).setTint(0x7cf08a).setBlendMode('ADD').setAlpha(0), 'jar');
    o = { key: keyCone, strips, motor, haze, warm: 0 };
  },
  stop() { if (!o) return; for (const q of [o.key, o.strips, o.motor]) { q.scene?.tweens.killTweensOf(q); q.destroy(); } o.haze.destroy(); o = undefined; },
  step(hf, dt) {
    if (!o) return;
    const st = hf.state, t = hf.t, run = (st.pulse || 0) > 0 ? 1 : 0, eat = st.reach || 0;
    o.warm += ((st.step >= 4 ? 1 : 0) - o.warm) * Math.min(1, dt * 1.5);
    hf.power(0, 1 + 0.12 * o.warm + run * 0.04 * Math.sin(t * 90)); if (run) hf.shake(0.2); // the blender's hum shakes the table, the light on it, and the camera
    o.key.setAlpha(0.18 + 0.06 * o.warm + 0.03 * eat).setTint(o.warm > 0.5 ? 0xfff2e6 : 0xffffff);
    o.motor.setAlpha(run ? 0.6 + 0.3 * Math.sin(t * 40) : st.step === 2 ? 0.25 : 0).setTint((st.heat || 0) > 0.66 ? 0xff5a3c : 0x7cf08a);
    for (const i of [1, 2]) hf.power(i, 1 + 0.05 * Math.sin(t * 0.7 + i));
  },
};

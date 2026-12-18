// The holiday special's art (docs/research/christmas-special.md): the crew elf who plays it, the presents, the sleigh and the
// props of a summer Christmas at Māhia. Drawn in code like everything else; registered from main.ts with the rest of the art.
import Phaser from 'phaser';
import { tex, rr, el, poly, line, lg, rg, rng, text, OUT, BUSTS, urlLater, C2 } from './art';

/**
 * The presents: one table for everything that shows them. Its order is the order Sleigh Stage's kick stage hands them out
 * (the level's `deploy` list). `a`: with its
 * article, for sentences; `id`: its name in a gift link.
 */
export const GIFT_TABLE = [
  { id: 'pavlova', name: 'Pavlova', a: 'a pavlova', box: '#f4f1ea', ribbon: '#e8414a' },
  { id: 'marmite', name: 'Marmite', a: 'a jar of Marmite', box: '#e9b23a', ribbon: '#7a3b12' },
  { id: 'jandals', name: 'Jandals', a: 'a pair of jandals', box: '#2f8fd8', ribbon: '#ffd36a' },
  { id: 'rutherford', name: 'Toy Rutherford', a: 'a toy Rutherford engine', box: '#20242e', ribbon: '#ff8a3c' },
  { id: 'jersey', name: 'Jersey', a: 'a woolly jersey', box: '#3f9a5a', ribbon: '#e8414a' },
  { id: 'socks', name: 'Socks', a: 'a pair of socks', box: '#c8102e', ribbon: '#ffffff' },
];
/** The secret present: found by emptying the sack in the Chimney Run (`coalFound`), sendable after that. */
/** The crew elf, as the last payload on Sleigh Stage's kick stage: it rides out to the North Pole and comes down by parachute (xmasOrbit.ts). */
export const ELF = 'Crew elf';
export const COAL = { id: 'coal', name: 'Lump of coal', a: 'a lump of coal', box: '#15161c', ribbon: '#ffd36a' };
export const coalFound = () => { try { return localStorage.getItem('c2o_coal') === '1'; } catch { return false; } };
/** Which present a deploy entry names ('Pavlova', or a gift link's 'Pavlova · for Sam'): its place in the table (6 for the coal), or -1. */
/** The last Chimney Run as played: which chimneys rang. A gift link sent after it carries the carol (gift.ts). */
export const carol: { hits?: boolean[]; coal?: boolean } = {};
export const giftIndex = (name: string) => (name.startsWith(COAL.name) ? 6 : GIFT_TABLE.findIndex((g) => name.startsWith(g.name)));
/** A deploy entry's wrapping: [box, ribbon]. */
export const wrapOf = (name: string): [string, string] => { const g = [...GIFT_TABLE, COAL][giftIndex(name)]; return g ? [g.box, g.ribbon] : ['#c8102e', '#ffd36a']; };
export const presentKey = (name: string) => 'xmas_p_' + name.toLowerCase().replace(/[^a-z]/g, '');

const limbOf = (c: C2) => (x0: number, y0: number, ang: number, len: number, w: number, col: string) => { const x1 = x0 + Math.sin(ang) * len, y1 = y0 + Math.cos(ang) * len; line(c, x0, y0, x1, y1, OUT, w + 0.7); line(c, x0, y0, x1, y1, col, w); return [x1, y1]; };

/**
 * The crew elf (24 x 34, like every walking character): a made-up member of the launch crew, no real person. Dressed for
 * Christmas Eve in a New Zealand summer: a red elf hat with a white brim, pointed ears, a green tee under an orange hi-vis
 * vest, khaki shorts and jandals.
 */
function elf(c: C2, leg: number, air = false) {
  const limb = limbOf(c), a = leg * 0.62, skin = '#f1c7a5', skinD = '#ddaa88';
  const jandal = (x: number, y: number) => { rr(c, x - 1.8, y + 0.2, 4.8, 1.1, 0.5, '#2f8fd8', OUT, 0.3); line(c, x + 0.2, y + 0.3, x + 0.9, y - 0.9, '#ffd36a', 0.45); line(c, x + 1.6, y + 0.3, x + 0.9, y - 0.9, '#ffd36a', 0.45); el(c, x + 0.6, y - 0.2, 1.5, 0.8, skin, OUT, 0.25); };
  const legOf = (x: number, ang: number, back: boolean) => { const [kx, ky] = limb(x, 25, ang, 2.6, 3.2, back ? '#8a7a52' : '#a8966a'); const [fx, fy] = limb(kx, ky, ang, 3.6, 2.4, back ? skinD : skin); jandal(fx, fy + 0.6); };
  const arm = (x: number, ang: number, back: boolean) => { const [sx, sy] = limb(x, 18, ang, 2.2, 2.8, back ? '#2c7a44' : '#3f9a5a'); const [hx, hy] = limb(sx, sy, ang, 3.4, 2.1, back ? skinD : skin); el(c, hx, hy + 0.3, 1.15, 1.15, back ? skinD : skin, OUT, 0.3); };
  arm(15.6, a * 0.9 + (air ? -2.2 : 0), true);
  legOf(13.3, -a, true); legOf(10.7, a + (air ? 0.5 : 0), false);
  // a green tee, and the hi-vis vest over it: orange, with two silver stripes
  rr(c, 7.4, 16.6, 9.2, 9.2, 2.2, lg(c, 7.4, 0, 16.6, 0, [0, '#4fae69'], [1, '#2c7a44']), OUT, 0.4);
  rr(c, 7.8, 17, 8.4, 8.6, 1.6, lg(c, 7.8, 0, 16.2, 0, [0, '#ffa34a'], [0.5, '#ff8a1c'], [1, '#d8640c']), OUT, 0.35);
  rr(c, 10.6, 16.8, 2.8, 4.2, 1, lg(c, 7.4, 0, 16.6, 0, [0, '#4fae69'], [1, '#2c7a44'])); // the tee shows at the neck of the vest
  for (const y of [21, 23.4]) rr(c, 7.9, y, 8.2, 0.9, 0.2, '#dfe5ee');
  rr(c, 7.4, 24.4, 9.2, 1.6, 0.6, '#a8966a', OUT, 0.3); // the waistband of the shorts
  // neck and a round face with rosy cheeks
  rr(c, 10.3, 14.4, 3.4, 2.6, 0.8, skinD);
  for (const sg of [-1, 1]) poly(c, [12 + sg * 4.6, 8.6, 12 + sg * 8, 7.2, 12 + sg * 4.9, 11.6], skin, OUT, 0.35); // pointed ears
  c.beginPath(); c.moveTo(7.4, 9.4); c.bezierCurveTo(7.4, 4.2, 16.6, 4.2, 16.6, 9.4); c.bezierCurveTo(16.7, 12.6, 15.2, 14.8, 13.6, 15.3); c.quadraticCurveTo(12, 15.8, 10.4, 15.3); c.bezierCurveTo(8.8, 14.8, 7.3, 12.6, 7.4, 9.4); c.closePath();
  c.fillStyle = lg(c, 6, 4, 18, 16, [0, '#fadbc4'], [1, skinD]); c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.4; c.stroke();
  for (const x of [9, 15]) { c.fillStyle = rg(c, x, 12, 0, 1.6, [0, 'rgba(232,90,80,.38)'], [1, 'rgba(232,90,80,0)']); c.fillRect(x - 2, 10, 4, 4); }
  for (const ex of [10.1, 13.9]) { el(c, ex, 10, 0.55, 0.65, '#1a1410'); el(c, ex + 0.2, 9.8, 0.18, 0.18, '#ffffff'); }
  c.beginPath(); c.moveTo(10.4, 12.8); c.quadraticCurveTo(12, 14.2, 13.6, 12.8); c.strokeStyle = '#9a4a3a'; c.lineWidth = 0.45; c.stroke();
  // a fringe of short brown hair under the hat
  c.beginPath(); c.moveTo(7.6, 8.4); c.quadraticCurveTo(9, 6.2, 12, 6.4); c.quadraticCurveTo(15, 6.2, 16.4, 8.4); c.quadraticCurveTo(14, 7.4, 12.4, 8.2); c.quadraticCurveTo(10, 7.4, 7.6, 8.4); c.closePath(); c.fillStyle = '#6b4424'; c.fill();
  // the hat: a red cone flopping back, a white brim, a white pom-pom
  c.beginPath(); c.moveTo(7, 6.4); c.bezierCurveTo(7.4, 1.6, 12.6, -0.4, 15.4, 1.2); c.bezierCurveTo(13.2, 1.8, 15.8, 4.6, 17, 6.4); c.closePath();
  c.fillStyle = lg(c, 7, 0, 17, 0, [0, '#a80e22'], [0.5, '#e8414a'], [1, '#b8142a']); c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.4; c.stroke();
  c.beginPath(); c.moveTo(7.4, 3.4); c.bezierCurveTo(5.6, 2.2, 4.2, 3, 3.4, 4.6); c.lineTo(5.2, 5.2); c.closePath(); c.fillStyle = '#c8142e'; c.fill(); c.stroke(); // the tip, flopped down behind
  el(c, 3.3, 5, 1.5, 1.5, '#f8f6f0', OUT, 0.35);
  rr(c, 6.4, 5.4, 11.2, 2.2, 1.1, lg(c, 0, 5.4, 0, 7.6, [0, '#ffffff'], [1, '#dcd8ce']), OUT, 0.35);
  arm(8.6, -a * 0.9 + (air ? 2.2 : 0) + 0.2, false);
}
/** The crew elf's portrait (48 x 54): the walking figure at twice the size, head and shoulders. */
function bustElf(c: C2) { c.save(); c.translate(0, 1); c.scale(2, 2); elf(c, 0); c.restore(); }

/** A present, small (12 x 12): a box, its lid, a ribbon both ways and a bow. */
function present(c: C2, box: string, ribbon: string) {
  el(c, 6, 11.2, 4.6, 0.7, 'rgba(0,0,0,.3)');
  rr(c, 1.6, 4.8, 8.8, 6.2, 0.6, lg(c, 1.6, 0, 10.4, 0, [0, box], [1, 'rgba(0,0,0,.35)']), OUT, 0.35); rr(c, 1.6, 4.8, 8.8, 6.2, 0.6, box); c.globalAlpha = 0.3; rr(c, 6, 4.8, 4.4, 6.2, 0.6, '#000'); c.globalAlpha = 1; rr(c, 1.6, 4.8, 8.8, 6.2, 0.6, undefined, OUT, 0.35);
  rr(c, 1, 3.6, 10, 1.8, 0.4, box, OUT, 0.35);
  rr(c, 5.2, 3.6, 1.6, 7.4, 0, ribbon); rr(c, 1, 4.2, 10, 0.7, 0, ribbon);
  for (const d of [-1, 1]) { c.beginPath(); c.moveTo(6, 3.6); c.bezierCurveTo(6 + d * 4, 0.2, 6 + d * 4, 4, 6, 3.6); c.fillStyle = ribbon; c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.3; c.stroke(); }
}

export function makeXmas(scene: Phaser.Scene) {
  // the holiday special's stop on the map: a red bauble with a gold cap and a star (the size of the map's other stops, 18 units)
  tex(scene, 'xmas_bauble', 18, 20, (c) => {
    c.strokeStyle = '#ffd36a'; c.lineWidth = 0.8; c.beginPath(); c.arc(9, 2.2, 1.4, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#c99a2a'; c.fillRect(7, 3.2, 4, 2.4); c.fillStyle = '#ffe08a'; c.fillRect(7, 3.2, 4, 0.8);
    const g = c.createRadialGradient(6.5, 9, 1, 9, 12, 8); g.addColorStop(0, '#ff7a7a'); g.addColorStop(0.5, '#e02a36'); g.addColorStop(1, '#7a0c18');
    c.fillStyle = g; c.beginPath(); c.arc(9, 12, 7.4, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#ffffff'; c.globalAlpha = 0.5; c.lineWidth = 0.6; c.stroke(); c.globalAlpha = 1;
    c.fillStyle = '#ffd36a'; c.fillRect(1.8, 11.2, 14.4, 1.6);
    c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 1.3 : 3; c.lineTo(9 + Math.cos(a) * r, 12 + Math.sin(a) * r); } c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.75)'; c.beginPath(); c.ellipse(6, 8.6, 1.6, 0.9, -0.6, 0, Math.PI * 2); c.fill();
  });
  // an aurora curtain (white, tinted per ribbon) and a four-point sparkle for the climb's star tree
  tex(scene, 'xmas_aurora', 200, 60, (c) => {
    for (let x = 0; x < 200; x += 1.2) {
      const top = 14 + Math.sin(x / 23) * 7 + Math.sin(x / 7.3) * 2, a = 0.35 + 0.35 * Math.sin(x / 5.1) ** 2, fade = Math.min(1, x / 30, (200 - x) / 30);
      const g = c.createLinearGradient(0, top, 0, 60); g.addColorStop(0, `rgba(255,255,255,${a * fade})`); g.addColorStop(0.25, `rgba(255,255,255,${a * 0.6 * fade})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(x, top, 1.3, 60 - top);
    }
  });
  tex(scene, 'xmas_star4', 9, 9, (c) => { c.fillStyle = '#ffffff'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 1 : 4.4; c.lineTo(4.5 + Math.cos(a) * r, 4.5 + Math.sin(a) * r); } c.closePath(); c.fill(); });
  // a fairy-light bulb (tinted per bulb) and its soft glow
  tex(scene, 'xmas_bulb', 2, 3, (c) => { c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(1, 1.8, 0.9, 1.15, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#5a5a5a'; c.fillRect(0.55, 0, 0.9, 0.7); });
  tex(scene, 'xmas_bulbglow', 8, 8, (c) => { const g = c.createRadialGradient(4, 4, 0, 4, 4, 4); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 8, 8); });
  // costumes for Act 1's locals: a Santa hat (gulls) and felt antlers with a bell (sheep and rams)
  tex(scene, 'xmas_hat', 7, 6, (c) => { c.fillStyle = '#d8202a'; c.beginPath(); c.moveTo(0.6, 4.6); c.quadraticCurveTo(2.5, -0.5, 6.2, 1.4); c.lineTo(4.8, 2.4); c.lineTo(6, 4.6); c.closePath(); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); (c as any).roundRect(0.2, 4, 6.4, 1.6, 0.8); c.fill(); c.beginPath(); c.arc(6.1, 1.5, 0.9, 0, Math.PI * 2); c.fill(); });
  tex(scene, 'xmas_antlers', 10, 7, (c) => { c.strokeStyle = '#8a5a2a'; c.lineCap = 'round'; c.lineWidth = 0.9; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(5 + d * 1, 6.5); c.lineTo(5 + d * 2.6, 2.2); c.lineTo(5 + d * 3.8, 0.6); c.moveTo(5 + d * 2.2, 3.4); c.lineTo(5 + d * 4.2, 3); c.moveTo(5 + d * 2.9, 1.6); c.lineTo(5 + d * 2.2, 0.4); c.stroke(); } c.fillStyle = '#ffd36a'; c.beginPath(); c.arc(5, 6.2, 0.8, 0, Math.PI * 2); c.fill(); });
  // a snowflake: a soft white dot with a six-point glint
  // the North Pole on the orbit picture, where the kick stage sends every present: Father Christmas's igloo, and the pole
  tex(scene, 'xmas_pole', 12, 9, (c) => {
    c.fillStyle = '#eef4ff'; c.strokeStyle = '#0b0c12'; c.lineWidth = 0.5; c.beginPath(); c.ellipse(4, 8.6, 3.6, 3.6, 0, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#ffcf70'; c.beginPath(); c.ellipse(5.4, 8.6, 1, 1.4, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#ffffff'; c.fillRect(9.4, 2.4, 1.2, 6.4); c.fillStyle = '#d8142a'; for (const y of [3, 5, 7]) c.fillRect(9.4, y, 1.2, 0.9);
    c.fillStyle = '#ffd36a'; c.beginPath(); c.arc(10, 1.6, 1.2, 0, Math.PI * 2); c.fill();
  });
  tex(scene, 'xmas_flake', 3, 3, (c) => { const g = c.createRadialGradient(1.5, 1.5, 0, 1.5, 1.5, 1.5); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(240,248,255,.8)'); g.addColorStop(1, 'rgba(240,248,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 3, 3);
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 0.12; for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; c.beginPath(); c.moveTo(1.5 - Math.cos(a) * 1.3, 1.5 - Math.sin(a) * 1.3); c.lineTo(1.5 + Math.cos(a) * 1.3, 1.5 + Math.sin(a) * 1.3); c.stroke(); } });
  // the crew elf: standing, six walking frames, the jump, a portrait and a chip ('e')
  [0, 1, 0.5, -0.5, -1, -0.5, 0.5].forEach((l, i) => tex(scene, i === 0 ? 'epeter0' : 'epeterw' + (i - 1), 24, 34, (c) => elf(c, i === 0 ? 0.12 : l)));
  tex(scene, 'epeterj', 24, 34, (c) => elf(c, 0.9, true));
  tex(scene, 'epeter_bust', 48, 54, (c) => bustElf(c));
  tex(scene, 'epeter_chip', 30, 30, (c) => { c.save(); el(c, 15, 15, 13.4, 13.4); c.clip(); c.fillStyle = lg(c, 0, 0, 0, 30, [0, '#3f9a5a'], [1, '#1c4a2a']); c.fillRect(0, 0, 30, 30); c.translate(15 - 24 * 0.6, 0.6); c.scale(0.6, 0.6); bustElf(c); c.restore(); el(c, 15, 15, 13.4, 13.4, undefined, '#ffffff', 1.1); el(c, 15, 15, 14.2, 14.2, undefined, OUT, 0.5); });
  urlLater(BUSTS, 'e', scene, 'epeter_bust');
  for (const g of [...GIFT_TABLE, COAL]) tex(scene, presentKey(g.name), 12, 12, (c) => present(c, g.box, g.ribbon));
  // the easter egg: a jar of New Zealand Marmite, dark glass, a yellow lid and a red-and-yellow label
  tex(scene, 'xmas_marmite', 10, 14, (c) => {
    el(c, 5, 13.3, 3.8, 0.6, 'rgba(0,0,0,.3)');
    rr(c, 1.4, 3.6, 7.2, 9.6, 2.4, lg(c, 1.4, 0, 8.6, 0, [0, '#3a1e0c'], [0.35, '#6a3a18'], [1, '#1e0f06']), OUT, 0.35);
    rr(c, 1.8, 1.2, 6.4, 2.8, 0.8, lg(c, 0, 1.2, 0, 4, [0, '#ffe36a'], [1, '#d8a51a']), OUT, 0.35);
    rr(c, 1.5, 6.6, 7, 3.8, 0.4, '#f2c230'); rr(c, 2.4, 7.2, 5.2, 2.6, 0.6, '#c8102e'); el(c, 3.2, 5.4, 0.5, 1.2, 'rgba(255,255,255,.35)');
  });
  // the goal: the sleigh, which is the kick stage on runners: a gold drum, the Curie nozzle, a red bow, a sack of presents
  tex(scene, 'xmas_sleigh', 64, 46, (c) => {
    el(c, 32, 44.6, 28, 1.6, 'rgba(0,0,0,.3)');
    for (const x of [14, 46]) line(c, x, 36, x, 41.6, '#7a5410', 1.2);
    c.beginPath(); c.moveTo(4, 42); c.lineTo(52, 42); c.bezierCurveTo(60, 42, 62, 36, 58, 33); c.strokeStyle = OUT; c.lineWidth = 2.6; c.stroke(); c.strokeStyle = '#d8b04a'; c.lineWidth = 1.6; c.stroke(); // a runner
    rr(c, 6, 30, 48, 7, 2, lg(c, 0, 30, 0, 37, [0, '#ff5a5a'], [1, '#a80e22']), OUT, 0.45); // the sledge's red body
    for (let x = 10; x < 52; x += 6) el(c, x, 33.6, 0.8, 0.8, '#ffd36a');
    poly(c, [8, 22, 13, 22, 14.4, 30, 6.6, 30], lg(c, 6.6, 0, 14.4, 0, [0, '#3a3c48'], [0.45, '#c2c8d4'], [1, '#23262f']), OUT, 0.35); // Curie's nozzle, at the back
    rr(c, 12, 12, 30, 18, 3, lg(c, 12, 0, 42, 0, [0, '#fff2b8'], [0.35, '#f2c230'], [0.7, '#b8861c'], [1, '#7a5410']), OUT, 0.45); // the gold-wrapped drum
    for (const y of [16, 21, 26]) line(c, 12.4, y, 41.6, y, 'rgba(90,60,10,.5)', 0.4);
    rr(c, 24.8, 12, 4.4, 18, 0, '#e8414a'); // the ribbon round it, and the bow
    for (const d of [-1, 1]) { c.beginPath(); c.moveTo(27, 12); c.bezierCurveTo(27 + d * 12, 0, 27 + d * 13, 12, 27, 12); c.fillStyle = '#e8414a'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.4; c.stroke(); }
    el(c, 27, 11.6, 2, 1.8, '#c8142e', OUT, 0.4);
    c.beginPath(); c.moveTo(42, 30); c.bezierCurveTo(40, 18, 46, 12, 50, 13); c.bezierCurveTo(56, 14, 58, 22, 54, 30); c.closePath(); c.fillStyle = lg(c, 42, 0, 58, 0, [0, '#b8142a'], [1, '#6a0814']); c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.45; c.stroke(); // the sack
    c.save(); c.translate(43.5, 7); present(c, '#2f8fd8', '#ffd36a'); c.restore();
    text(c, 'SLEIGH STAGE', 27, 34.8, 2.6, '#ffffff', 700);
  });
  // a pōhutukawa in red flower (56 x 60): a gnarled trunk, dark leaves, crimson brush-like blossom
  tex(scene, 'xmas_pohutukawa', 56, 60, (c) => {
    const R = rng(7);
    el(c, 28, 58.8, 18, 1.4, 'rgba(0,0,0,.25)');
    for (const [x0, y0, x1, y1, w] of [[28, 59, 26, 36, 5], [26, 40, 14, 26, 3], [27, 38, 40, 24, 3], [26, 44, 34, 30, 2.4]]) { line(c, x0, y0, x1, y1, OUT, w + 0.8); line(c, x0, y0, x1, y1, '#6b5040', w); }
    for (let i = 0; i < 26; i++) { const x = 8 + R() * 40, y = 8 + R() * 26; el(c, x, y, 5 + R() * 4, 4 + R() * 3, lg(c, 0, y - 6, 0, y + 6, [0, '#3f6f3a'], [1, '#1f3f22']), 'rgba(11,12,18,.5)', 0.3); }
    for (let i = 0; i < 70; i++) { const x = 6 + R() * 44, y = 4 + R() * 30; el(c, x, y, 1.2 + R() * 0.8, 1.2 + R() * 0.8, R() > 0.3 ? '#d8142a' : '#ff4a4a'); }
  });
  // a snowman made of sand (22 x 30), in a Santa hat, with shell buttons and driftwood arms
  tex(scene, 'xmas_snowman', 22, 30, (c) => {
    el(c, 11, 29, 9, 1, 'rgba(0,0,0,.25)');
    for (const [y, r] of [[23.6, 6.4], [14.6, 4.8], [7.6, 3.6]] as [number, number][]) el(c, 11, y, r, r, rg(c, 9.6, y - r * 0.4, 0, r * 1.4, [0, '#f4dca0'], [1, '#c8a060']), OUT, 0.4);
    for (const d of [-1, 1]) line(c, 11 + d * 4.2, 13.6, 11 + d * 9.4, 10, '#7a5a3a', 0.8);
    for (const y of [13, 15.6, 22, 25]) el(c, 11, y, 0.7, 0.6, '#ffffff', OUT, 0.2);
    for (const x of [9.8, 12.2]) el(c, x, 7, 0.45, 0.45, '#2a1a10');
    poly(c, [11, 8.2, 14.6, 8.8, 11, 9.2], '#ff8a1c', OUT, 0.2);
    poly(c, [7.4, 5, 14.6, 5, 15.6, 0.6], '#e8414a', OUT, 0.35); el(c, 15.8, 0.8, 1, 1, '#ffffff', OUT, 0.25); rr(c, 7, 4.2, 8, 1.6, 0.8, '#ffffff', OUT, 0.3);
  });
  // a barbecue at the gate (26 x 24), sausages on
  tex(scene, 'xmas_bbq', 26, 24, (c) => {
    el(c, 13, 23.2, 11, 0.8, 'rgba(0,0,0,.25)');
    for (const x of [5, 21]) line(c, x, 13, x, 23, '#3a3c48', 1.2);
    rr(c, 2, 10, 22, 4, 1, lg(c, 0, 10, 0, 14, [0, '#4a4e5e'], [1, '#1b1c23']), OUT, 0.4);
    for (let i = 0; i < 5; i++) rr(c, 4 + i * 3.8, 8.4, 3, 1.4, 0.7, '#a8502a', OUT, 0.25);
    c.beginPath(); c.moveTo(2, 9); c.bezierCurveTo(2, 1, 24, 1, 24, 9); c.lineTo(22, 9); c.bezierCurveTo(22, 3, 4, 3, 4, 9); c.closePath(); c.fillStyle = '#23262f'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.35; c.stroke(); // the hood, open
    rr(c, 8, 16, 10, 1, 0.4, '#5b6275');
  });
  // beach cricket (16 x 22): three stumps and their bails, and a bat leaning on them
  tex(scene, 'xmas_cricket', 16, 22, (c) => {
    el(c, 8, 21.4, 6, 0.6, 'rgba(0,0,0,.25)');
    for (const x of [4, 6.4, 8.8]) rr(c, x - 0.5, 8, 1, 13.4, 0.4, '#f2e6c8', OUT, 0.25);
    rr(c, 3.4, 7.4, 2.8, 0.7, 0.3, '#f2e6c8', OUT, 0.2); rr(c, 6, 7.4, 3.2, 0.7, 0.3, '#f2e6c8', OUT, 0.2);
    c.save(); c.translate(12.6, 21); c.rotate(-0.28); rr(c, -1.3, -12, 2.6, 9, 0.8, '#e8cf9a', OUT, 0.3); rr(c, -0.5, -17, 1, 5.4, 0.4, '#3a3c48', OUT, 0.2); c.restore();
  });
  // a chilly bin (16 x 12)
  tex(scene, 'xmas_chilly', 16, 12, (c) => {
    el(c, 8, 11.4, 7, 0.6, 'rgba(0,0,0,.25)');
    rr(c, 1.4, 4, 13.2, 7, 1, lg(c, 0, 4, 0, 11, [0, '#4d9be8'], [1, '#2a5fa8']), OUT, 0.35);
    rr(c, 1, 2.4, 14, 2.4, 0.8, '#f4f6fa', OUT, 0.35); rr(c, 6, 1, 4, 1.6, 0.6, undefined, '#f4f6fa', 0.6);
  });

  // ---- the launch site, dressed (Sleigh Stage's launch): laid over the site's own drawing, ground line at y = 100 of 150
  tex(scene, 'xmas_site', 320, 150, (c) => siteDress(c));
  tex(scene, 'xmas_site_a', 320, 150, (c) => siteBulbs(c, 0));
  tex(scene, 'xmas_site_b', 320, 150, (c) => siteBulbs(c, 1));
  // the kick stage with its presents stacked on it, 0 to 6 of them (the deploy dial shows the stack going down): the top one is
  // the next to go, so with n aboard the stack is the table's last n, the first of them on top; 'xmas_curie_g<i>' carries present i alone
  // 'xmas_curie<n>e' has the crew elf riding beside the stack, on the stage's rim
  const stack = (key: string, wraps: { box: string; ribbon: string }[], rider = false) => tex(scene, key, 12, 16, (c) => {
    rr(c, 3, 9, 6, 4, 1, lg(c, 0, 9, 0, 13, [0, '#f2d14a'], [1, '#a8801c']), OUT, 0.3); poly(c, [5, 13, 7, 13, 8, 16, 4, 16], '#6a6f7e', OUT, 0.25);
    const at: [number, number, number][] = [[3.4, 6.6, 2.6], [6.4, 6.8, 2.4], [8.6, 7, 2], [4.4, 4.2, 2.4], [7.2, 4.4, 2.2], [5.8, 1.8, 2.2]];
    wraps.forEach(({ box, ribbon: rib }, i) => { const [x, y, w] = at[i]; rr(c, x - w / 2, y, w, w * 0.9, 0.3, box, OUT, 0.25); line(c, x, y, x, y + w * 0.9, rib, 0.45); line(c, x - w / 2, y + w * 0.45, x + w / 2, y + w * 0.45, rib, 0.35); });
    if (rider) { c.save(); c.translate(8.1, 3.4); c.scale(0.165, 0.165); elf(c, 0.12); c.restore(); }
  });
  for (let n = 0; n <= 6; n++) { stack('xmas_curie' + n, GIFT_TABLE.slice(6 - n).reverse()); stack('xmas_curie' + n + 'e', GIFT_TABLE.slice(6 - n).reverse(), true); }
  [...GIFT_TABLE, COAL].forEach((g, i) => stack('xmas_curie_g' + i, [g]));
}

/** Where the dressing's fairy-light bulbs hang, site coordinates: strings off the two lightning masts, a spiral up the strongback, the hangar's roof line, the tree. */
function siteBulbPoints() {
  const pts: [number, number][] = [];
  for (const mx of [120, 196]) for (let k = 0; k <= 8; k++) { const gx = mx - 12 + k * 3; for (let i = 1; i <= 9; i++) { const u = (i - (k % 2) * 0.5) / 9.6; pts.push([mx + (gx - mx) * u, 14 + (99.4 - 14) * u]); } }
  for (let y = 33; y < 97; y += 3.2) pts.push([141 + ((y / 3.2) % 2 < 1 ? 0 : 6.4), y]);
  for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push(u < 0.5 ? [58 + 38 * u, 90 - 12 * u] : [58 + 38 * u, 78 + 12 * (u - 0.5)]); }
  const R = rng(19); for (let i = 0; i < 22; i++) { const y = 78 + R() * 21, half = ((y - 74) / 26) * 8; pts.push([TX + (R() - 0.5) * 2 * half * 0.85, y]); }
  return pts;
}
/** Where the tree stands, site x: between the hangar and the left mast, clear of the consoles. */
const TX = 101;
const BULB = ['#ff4a3a', '#5aff6a', '#ffd36a', '#6aa8ff', '#fff4e0'];
/** The dressing itself (unlit): the tree, stars on the masts, the light strings' wires, a Santa hat on the strongback, a wreath, presents, tinsel on the fence. */
function siteDress(c: C2) {
  // the tree, by the hangar
  rr(c, TX - 1.2, 97, 2.4, 3.4, 0.3, '#5a3a20', OUT, 0.3);
  for (const [y0, h, w] of [[89, 10, 8.4], [83.4, 9, 6.6], [78.2, 7.8, 5], [74, 6.4, 3.4]] as [number, number, number][]) poly(c, [TX - w, y0 + h - 2, TX, y0 - 2, TX + w, y0 + h - 2], lg(c, 0, y0, 0, y0 + h, [0, '#2f7a3f'], [1, '#174a26']), OUT, 0.35);
  const R = rng(23); for (let i = 0; i < 10; i++) { const y = 77 + R() * 20, half = ((y - 74) / 26) * 7.4; el(c, TX + (R() - 0.5) * 2 * half * 0.8, y, 0.8, 0.8, ['#e8414a', '#ffd36a', '#4a8cff'][i % 3], OUT, 0.2); }
  star(c, TX, 71.4, 2.2, '#ffd36a');
  for (const [x, w, col, rib] of [[TX - 6.4, 3.2, '#c8102e', '#ffd36a'], [TX - 2.6, 2.6, '#2f8fd8', '#ffffff'], [TX + 2.8, 3, '#3f9a5a', '#e8414a']] as [number, number, string, string][]) { rr(c, x, 100.4 - w * 0.8, w, w * 0.8, 0.3, col, OUT, 0.3); line(c, x + w / 2, 100.4 - w * 0.8, x + w / 2, 100.4, rib, 0.5); }
  // the light strings' wires, and a star on each mast
  for (const mx of [120, 196]) { for (let k = 0; k <= 8; k++) line(c, mx, 14, mx - 12 + k * 3, 99.6, 'rgba(30,34,44,.55)', 0.22); star(c, mx, 11, 2.2, '#ffd36a'); }
  // a wire zig-zagging up the strongback, and a Santa hat on it
  c.beginPath(); for (let y = 33; y < 97; y += 3.2) { const x = 141 + ((y / 3.2) % 2 < 1 ? 0 : 6.4); if (y === 33) c.moveTo(x, y); else c.lineTo(x, y); } c.strokeStyle = 'rgba(30,34,44,.6)'; c.lineWidth = 0.22; c.stroke();
  c.beginPath(); c.moveTo(138.6, 29.6); c.bezierCurveTo(140, 20, 148, 17, 155, 23); c.bezierCurveTo(151, 22, 148, 24, 150.6, 29.6); c.closePath(); c.fillStyle = lg(c, 138, 0, 152, 0, [0, '#ff4a4a'], [1, '#a80e22']); c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.35; c.stroke();
  rr(c, 137.8, 28.4, 13.6, 2.6, 1.2, '#ffffff', OUT, 0.35); el(c, 155.4, 23.6, 1.6, 1.6, '#ffffff', OUT, 0.3);
  // a wreath on the hangar, and a banner along it
  c.beginPath(); c.arc(86, 93.6, 2.3, 0, Math.PI * 2); c.strokeStyle = '#1f5a2c'; c.lineWidth = 1.5; c.stroke(); for (let i = 0; i < 6; i++) { const a = i * 1.05; el(c, 86 + Math.cos(a) * 2.3, 93.6 + Math.sin(a) * 2.3, 0.45, 0.45, '#e8414a'); }
  poly(c, [84.6, 96.6, 86, 95.4, 87.4, 96.6, 86.6, 97.8], '#e8414a', OUT, 0.2);
  rr(c, 61.4, 86.6, 20, 2.6, 0.4, '#c8102e', OUT, 0.25); text(c, 'MERI KIRIHIMETE', 71.4, 87.95, 1.9, '#ffffff', 700);
  // presents piled by the pad, out of the plume's way
  for (const [x, y, w, h, col, rib] of [[200, 96.4, 5, 3.6, '#c8102e', '#ffd36a'], [205.6, 97, 4, 3, '#3f9a5a', '#e8414a'], [202, 93.2, 3.6, 3.2, '#2f8fd8', '#ffffff'], [209.8, 97.6, 2.8, 2.4, '#e9b23a', '#7a3b12']] as [number, number, number, number, string, string][]) { rr(c, x, y, w, h, 0.3, col, OUT, 0.3); line(c, x + w / 2, y, x + w / 2, y + h, rib, 0.5); line(c, x, y + h / 2, x + w, y + h / 2, rib, 0.4); }
  // tinsel along the fence, red and green swags
  for (let x = 100, i = 0; x < 214; x += 5, i++) { c.beginPath(); c.moveTo(x, 103.4); c.quadraticCurveTo(x + 2.5, 105.2, x + 5, 103.4); c.strokeStyle = i % 2 ? '#e8414a' : '#3fbf5a'; c.lineWidth = 0.55; c.stroke(); }
}
/** The bulbs alone, in two sets that twinkle in turn: a glowing dot for each, drawn to be added over the scene. */
function siteBulbs(c: C2, set: number) {
  siteBulbPoints().forEach(([x, y], i) => { if (i % 2 !== set) return; const col = BULB[(i * 7) % BULB.length]; c.fillStyle = rg(c, x, y, 0, 2.2, [0, col], [0.25, col + 'aa'], [1, col + '00']); c.fillRect(x - 2.2, y - 2.2, 4.4, 4.4); el(c, x, y, 0.45, 0.45, '#ffffff'); });
  if (set === 0) for (const [x, y, r] of [[TX, 71.4, 7], [120, 11, 6], [196, 11, 6]]) { c.fillStyle = rg(c, x, y, 0, r, [0, 'rgba(255,230,150,.95)'], [0.3, 'rgba(255,210,110,.45)'], [1, 'rgba(255,210,110,0)']); c.fillRect(x - r, y - r, r * 2, r * 2); }
}
function star(c: C2, x: number, y: number, r: number, col: string) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.3; c.stroke(); }

/** Dresses the launch scene's site: the decorations over its drawing, and the bulbs twinkling over them (`glow` turns them down where a look blooms). The scene moves them with the ground. */
export function dressSite(scene: Phaser.Scene, ground: Phaser.GameObjects.Image, tint: number, glow = 1) {
  const mk = (key: string) => scene.add.image(ground.x, ground.y, key).setOrigin(ground.originX, ground.originY).setScale(ground.scaleX, ground.scaleY);
  const deco = mk('xmas_site').setTint(tint), a = mk('xmas_site_a').setBlendMode('ADD'), b = mk('xmas_site_b').setBlendMode('ADD');
  for (const [o, d] of [[a, 0], [b, 700]] as [Phaser.GameObjects.Image, number][]) scene.tweens.add({ targets: o, alpha: { from: glow, to: glow * 0.25 }, duration: 700, yoyo: true, repeat: -1, delay: d, ease: 'Sine.easeInOut' });
  return [deco, a, b];
}

/**
 * Snow, in a New Zealand summer: it is Christmas. Flakes drift down over the whole screen, fixed to the camera, swaying.
 * `n` flakes at a time (fewer on touch screens). Returns the emitter, so a scene can thin it out (the launch, as it climbs).
 */
export function snowfall(scene: Phaser.Scene, n = 60, depth = 40) {
  const W = 320, H = 180, touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, life = 7000;
  // fixed to the camera: such an object is drawn zoomed about the canvas's centre (1280 × 720 at ×4), so (0, 0) on screen is (480, 270)
  const cm = scene.cameras.main, ox = (cm.width - cm.width / cm.zoom) / 2, oy = (cm.height - cm.height / cm.zoom) / 2;
  const e = scene.add.particles(ox, oy, 'xmas_flake', {
    x: { min: -20, max: W + 20 }, y: -4, lifespan: life, speedY: { min: 14, max: 30 }, speedX: { min: -8, max: 4 },
    scale: { min: 0.16, max: 0.46 }, alpha: { min: 0.6, max: 1 }, frequency: life / (touch ? n / 2 : n), rotate: { min: 0, max: 360 },
    emitCallback: (p: Phaser.GameObjects.Particles.Particle) => { (p as any).sw = Math.random() * 6.28; },
  }).setScrollFactor(0).setDepth(depth);
  e.addParticleProcessor({ active: true, update: (p: any, dt: number) => { p.sw += dt / 1000 * 1.6; p.x += Math.sin(p.sw) * 0.18; } } as any); // the sway
  e.fastForward(life, 50); // already snowing when the scene opens
  return e;
}

/**
 * Electron as a candy cane, for the holiday special: each rocket texture repainted white with red stripes wound round it,
 * a little shading kept so it still reads round, and a sprig of holly on the fairing. Made once, as `xmas_<key>`.
 */
export function candyRocket(scene: Phaser.Scene) {
  for (const key of ['electron_s1', 'electron_s2', 'electron_s2bare', 'electron_s2free']) {
    const out = 'xmas_' + key; if (scene.textures.exists(out) || !scene.textures.exists(key)) continue;
    const src = scene.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement, w = src.width, h = src.height;
    const tx = scene.textures.createCanvas(out, w, h)!, c = tx.context, u = 4; // 4 px a unit, as tex() draws
    c.drawImage(src, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(248,246,240,.94)'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#d81e2c';
    for (let y = -w * 2; y < h + w; y += u * 4.2) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + w * 0.8); c.lineTo(w, y + w * 0.8 + u * 1.7); c.lineTo(0, y + u * 1.7); c.closePath(); c.fill(); }
    c.fillStyle = '#2f9a4a'; for (let y = -w * 2 + u * 2.1; y < h + w; y += u * 4.2) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + w * 0.8); c.lineTo(w, y + w * 0.8 + u * 0.35); c.lineTo(0, y + u * 0.35); c.closePath(); c.fill(); }
    const sh = c.createLinearGradient(0, 0, w, 0); sh.addColorStop(0, 'rgba(0,0,0,.35)'); sh.addColorStop(0.3, 'rgba(255,255,255,.15)'); sh.addColorStop(0.55, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.45)');
    c.fillStyle = sh; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    if (key === 'electron_s2') { // holly at the fairing's shoulder: two leaves and three berries
      const x = w / 2, y = h * 0.42;
      for (const d of [-1, 1]) { c.fillStyle = '#1f7a3a'; c.beginPath(); c.ellipse(x + d * u * 0.9, y, u * 0.95, u * 0.42, d * 0.5, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = '#ff2a35'; for (const [dx, dy] of [[-0.3, -0.25], [0.3, -0.25], [0, 0.2]]) { c.beginPath(); c.arc(x + dx * u, y + dy * u, u * 0.3, 0, Math.PI * 2); c.fill(); }
    }
    tx.refresh();
  }
}

/**
 * Act 1's costumes: a Santa hat on every gull, antlers and a bell on every sheep and ram, kept on their heads each frame.
 * `at` says where a creature's head is, as fractions of its size from its middle, for a creature facing right.
 */
export function costumes(scene: Phaser.Scene, who: () => { o: Phaser.GameObjects.Image; kind: string }[]) {
  const AT: Record<string, [string, number, number]> = { gull: ['xmas_hat', 0.3, -0.42], ram: ['xmas_antlers', 0.32, -0.5], sheep: ['xmas_antlers', 0.34, -0.48] };
  const hats = new Map<Phaser.GameObjects.Image, Phaser.GameObjects.Image>();
  const step = () => {
    for (const { o, kind } of who()) {
      const a = AT[kind]; if (!a) continue;
      let h = hats.get(o); if (!h) { h = scene.add.image(0, 0, a[0]).setScale(1 / 4).setDepth(o.depth + 0.1); hats.set(o, h); }
      const face = o.flipX ? -1 : 1;
      h.setPosition(o.x + face * a[1] * o.displayWidth, o.y + a[2] * o.displayHeight).setFlipX(o.flipX).setRotation(o.rotation).setVisible(o.visible && o.active).setAlpha(o.alpha);
    }
  };
  scene.events.on('postupdate', step); scene.events.once('shutdown', () => scene.events.off('postupdate', step)); // a scene keeps its listeners when it restarts
}

const BULBS = [0xff4a3a, 0x5aff6a, 0xffd36a, 0x6aa8ff];
/**
 * A string of fairy lights hung between two points, sagging, a bulb every 6 units in four colours that twinkle in two sets.
 */
export function lightString(scene: Phaser.Scene, ax: number, ay: number, bx: number, by: number, depth = 1.5) {
  const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 6)), sag = Math.min(10, Math.abs(bx - ax) * 0.08);
  const at = (u: number) => [ax + (bx - ax) * u, ay + (by - ay) * u + sag * 4 * u * (1 - u)] as const;
  const g = scene.add.graphics().setDepth(depth); g.lineStyle(0.5, 0x1d2a1d, 0.9); g.beginPath(); g.moveTo(ax, ay);
  for (let i = 1; i <= 24; i++) { const [x, y] = at(i / 24); g.lineTo(x, y); } g.strokePath();
  const sets: Phaser.GameObjects.Image[][] = [[], []];
  for (let i = 1; i < n; i++) {
    const [x, y] = at(i / n), col = BULBS[i % 4];
    const glow = scene.add.image(x, y + 1.6, 'xmas_bulbglow').setScale(1 / 4 * 1.6).setTint(col).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth).setAlpha(0.7);
    scene.add.image(x, y, 'xmas_bulb').setOrigin(0.5, 0).setScale(1 / 4 * 1.1).setTint(col).setDepth(depth + 0.01);
    sets[i % 2].push(glow);
  }
  sets.forEach((set, k) => scene.tweens.add({ targets: set, alpha: 0.15, duration: 600, yoyo: true, repeat: -1, delay: k * 600, ease: 'Sine.easeInOut' }));
}

/**
 * The presents you have picked up, in a line behind you: each follows your path a few steps behind the one before.
 * Returns a function that adds one by its texture key.
 */
export function conga(scene: Phaser.Scene, me: Phaser.GameObjects.Sprite, gap = 8) {
  const trail: [number, number][] = [], kids: Phaser.GameObjects.Image[] = [];
  const step = () => {
    const last = trail[0]; if (!last || Math.abs(last[0] - me.x) + Math.abs(last[1] - me.y) > 0.4) { trail.unshift([me.x, me.y]); if (trail.length > 8 * gap) trail.pop(); }
    kids.forEach((k, i) => { const p = trail[Math.min(trail.length - 1, (i + 1) * gap)]; if (p) { k.x += (p[0] - k.x) * 0.5; k.y += (p[1] + 6 - k.y) * 0.5; } });
  };
  scene.events.on('postupdate', step); scene.events.once('shutdown', () => scene.events.off('postupdate', step));
  const add = (key: string, wobble = false) => {
    const k = scene.add.image(me.x, me.y, key).setScale(me.scaleX * 0.8).setDepth(me.depth - 0.1); kids.push(k);
    scene.tweens.add({ targets: k, angle: { from: -6, to: 6 }, duration: 260 + kids.length * 30, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); // a hop in its step
    if (wobble) scene.tweens.add({ targets: k, scaleX: k.scaleX * 1.12, scaleY: k.scaleY * 0.9, duration: 180, yoyo: true, repeat: -1 }); // the pavlova, wobbling
    return k;
  };
  return Object.assign(add, { kids });
}

/**
 * The climb's Christmas sky, 2D only: an aurora in three ribbons above 80 km, and once the fairing is off, a Christmas tree
 * drawn in fifteen stars between the left panels and the rocket, twinkling one after another.
 */
export function climbSky(scene: Phaser.Scene) {
  const ribbons = ([[0x5aff9a, 100, 72], [0x7ad0ff, 175, 62], [0xff6a9a, 240, 78]] as const).map(([tint, x, y], i) => ({ o: scene.add.image(x, y, 'xmas_aurora').setScale(1 / 4 * (0.8 + 0.15 * i), 1 / 4).setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0), x, i }));
  const P: [number, number][] = [[125, 30]];
  for (let k = 1; k <= 5; k++) P.push([125 - 17 * (k / 5), 30 + 42 * (k / 5)], [125 + 17 * (k / 5), 30 + 42 * (k / 5)]);
  P.push([116.5, 72], [125, 72], [133.5, 72], [125, 79]);
  const stars = P.map(([x, y], i) => scene.add.image(x, y, 'xmas_star4').setScale((i === 0 ? 0.42 : 0.2) * (i === 14 ? 0.8 : 1)).setTint(i === 0 ? 0xffd36a : i % 3 === 0 ? 0xffe3a0 : 0xffffff).setAlpha(0));
  const lines = scene.add.graphics().setAlpha(0); lines.lineStyle(0.35, 0xbfd8ff, 1).strokePoints([{ x: 125, y: 30 }, { x: 108, y: 72 }, { x: 142, y: 72 }, { x: 125, y: 30 }] as any, false).lineBetween(125, 72, 125, 79); // the constellation's lines, faint
  let tree = 0;
  return {
    update(altKm: number, fairingOff: boolean, t: number, dt: number) {
      const a = Math.max(0, Math.min(1, (altKm - 80) / 30)) * 0.75;
      for (const r of ribbons) { r.o.setAlpha(a * (0.75 + 0.25 * Math.sin(t * 0.9 + r.i * 2))); r.o.x = r.x + Math.sin((t / 6) * Math.PI * 2 + r.i * 1.7) * 8; r.o.scaleY = 1 / 4 * (1 + 0.12 * Math.sin(t * 0.7 + r.i)); }
      if (fairingOff) tree = Math.min(1, tree + dt / 2.5);
      lines.setAlpha(tree * 0.3);
      stars.forEach((s, i) => { const tw = 0.75 + 0.25 * Math.sin(t * 3 - i * 0.7); s.setAlpha(tree * Math.min(1, tree * 15 - i) * (i === 0 ? 1 : tw)); s.rotation = i === 0 ? t * 0.6 : 0; });
    },
  };
}

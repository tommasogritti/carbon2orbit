// The holiday special's art (docs/research/christmas-special.md): the crew elf who plays it, the presents, the sleigh and the
// props of a summer Christmas at Māhia. Drawn in code like everything else; registered from main.ts with the rest of the art.
import Phaser from 'phaser';
import { tex, rr, el, poly, line, lg, rg, rng, text, OUT, BUSTS, urlLater, C2 } from './art';

/** The presents, as Act 1 collects them and the kick stage hands them out: [name, box colour, ribbon colour]. Their order is the level's. */
export const PRESENTS: [string, string, string][] = [['Pavlova', '#f4f1ea', '#e8414a'], ['Jandals', '#2f8fd8', '#ffd36a'], ['Toy Rutherford', '#20242e', '#ff8a3c'], ['Jersey', '#3f9a5a', '#e8414a'], ['Socks', '#c8102e', '#ffffff'], ['Marmite', '#e9b23a', '#7a3b12']];
/** A deploy entry's wrapping, by the present it names ('Pavlova · Gisborne'): [box, ribbon]. */
export const wrapOf = (name: string): [string, string] => { const p = PRESENTS.find(([n]) => name.startsWith(n)); return p ? [p[1], p[2]] : ['#c8102e', '#ffd36a']; };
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
  // the crew elf: standing, six walking frames, the jump, a portrait and a chip ('e')
  [0, 1, 0.5, -0.5, -1, -0.5, 0.5].forEach((l, i) => tex(scene, i === 0 ? 'epeter0' : 'epeterw' + (i - 1), 24, 34, (c) => elf(c, i === 0 ? 0.12 : l)));
  tex(scene, 'epeterj', 24, 34, (c) => elf(c, 0.9, true));
  tex(scene, 'epeter_bust', 48, 54, (c) => bustElf(c));
  tex(scene, 'epeter_chip', 30, 30, (c) => { c.save(); el(c, 15, 15, 13.4, 13.4); c.clip(); c.fillStyle = lg(c, 0, 0, 0, 30, [0, '#3f9a5a'], [1, '#1c4a2a']); c.fillRect(0, 0, 30, 30); c.translate(15 - 24 * 0.6, 0.6); c.scale(0.6, 0.6); bustElf(c); c.restore(); el(c, 15, 15, 13.4, 13.4, undefined, '#ffffff', 1.1); el(c, 15, 15, 14.2, 14.2, undefined, OUT, 0.5); });
  urlLater(BUSTS, 'e', scene, 'epeter_bust');
  for (const [name, box, ribbon] of PRESENTS) tex(scene, presentKey(name), 12, 12, (c) => present(c, box, ribbon));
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
  // the kick stage with its presents stacked on it, 0 to 6 of them (the deploy dial shows the stack going down)
  for (let n = 0; n <= 6; n++) tex(scene, 'xmas_curie' + n, 12, 16, (c) => {
    rr(c, 3, 9, 6, 4, 1, lg(c, 0, 9, 0, 13, [0, '#f2d14a'], [1, '#a8801c']), OUT, 0.3); poly(c, [5, 13, 7, 13, 8, 16, 4, 16], '#6a6f7e', OUT, 0.25);
    const at: [number, number, number][] = [[3.4, 6.6, 2.6], [6.4, 6.8, 2.4], [8.6, 7, 2], [4.4, 4.2, 2.4], [7.2, 4.4, 2.2], [5.8, 1.8, 2.2]];
    at.slice(0, n).forEach(([x, y, w], i) => { const [box, rib] = wrapOf(PRESENTS[i % PRESENTS.length][0]); rr(c, x - w / 2, y, w, w * 0.9, 0.3, box, OUT, 0.25); line(c, x, y, x, y + w * 0.9, rib, 0.45); line(c, x - w / 2, y + w * 0.45, x + w / 2, y + w * 0.45, rib, 0.35); });
  });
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

/** Dresses the launch scene's site: the decorations over its drawing, and the bulbs twinkling over them. The scene moves them with the ground. */
export function dressSite(scene: Phaser.Scene, ground: Phaser.GameObjects.Image, tint: number) {
  const mk = (key: string) => scene.add.image(ground.x, ground.y, key).setOrigin(ground.originX, ground.originY).setScale(ground.scaleX, ground.scaleY);
  const deco = mk('xmas_site').setTint(tint), a = mk('xmas_site_a').setBlendMode('ADD'), b = mk('xmas_site_b').setBlendMode('ADD');
  for (const [o, d] of [[a, 0], [b, 700]] as [Phaser.GameObjects.Image, number][]) scene.tweens.add({ targets: o, alpha: { from: 1, to: 0.25 }, duration: 700, yoyo: true, repeat: -1, delay: d, ease: 'Sine.easeInOut' });
  return [deco, a, b];
}

import { lg, rg, rr, el, line, rng, parts, OUT, type C2 } from '../art';

/**
 * The factory bay of the Iridium video (29 June 2026; docs/research/iridium-references.md), walked across from the side: the
 * hall of the whiteboard scene (`bay()` in Whiteboard.ts) seen as a tracking shot sees it, with the lead walking from left to
 * right in front of it. On the left the row of white cylinders on their low dark cradles, their navy end faces towards the
 * camera with a ring of bolts and a hub, receding down the hall, a red hose coiled on the nearest and red cables hanging from
 * the roof; across the back the band of lit office windows under a white fascia (lettered VEHICLE INTEGRATION in the video:
 * left plain here, as the board scene leaves it), dark panels above them and rows of strip lights under the roof; on the right
 * dark racking with a few blue-lit points of equipment; underfoot the polished grey floor, darker towards the camera, with
 * two pale painted aisle lines. The whiteboard is not drawn: it is a sprite, pushed to its mark at the right.
 *
 * `part` (art.ts `parts`): 1 the hall (roof, back wall, floor), 2 its things (cylinders, hose, cables, racking), 4 what gives
 * off light (the strips, the windows, the equipment's lamps). The hi-fi look (looks/baywalk.ts) draws them on separate layers.
 */
export function bayWalk(real: C2, part = 7) {
  const pick = parts(real, part), r = rng(41); let c = pick(1);
  c.fillStyle = lg(c, 0, 0, 0, 112, [0, '#3f4550'], [0.4, '#6f7684'], [1, '#8d94a2']); c.fillRect(0, 0, 320, 112);
  rr(c, 0, 40, 320, 1.2, 0, 'rgba(40,44,56,.5)'); for (let x = 0; x < 320; x += 24) line(c, x, 40, x, 58, 'rgba(40,44,56,.3)', 0.4); // the dark panels high up
  rr(c, 30, 46, 120, 8, 0.6, '#262a34'); // the dark banner high on the back wall (its logo left out)
  rr(c, 0, 58, 320, 6.4, 0, '#e2e5ea'); rr(c, 0, 64.4, 320, 0.8, 0, 'rgba(50,56,70,.45)'); // the white fascia over the offices
  rr(c, 0, 65.2, 320, 17, 0, '#5f6674'); for (let x = 0; x < 320; x += 13) line(c, x, 65.2, x, 82.2, '#474d5a', 0.7); // the offices' window wall
  rr(c, 0, 82.2, 320, 30, 0, lg(c, 0, 82, 0, 112, [0, '#646b79'], [1, '#535a67'])); rr(c, 0, 106, 320, 6, 0, '#3e434e'); // the dado
  c.fillStyle = lg(c, 0, 112, 0, 180, [0, '#8a91a0'], [0.4, '#727989'], [1, '#535a69']); c.fillRect(0, 112, 320, 68); // the polished floor, darker towards the camera
  for (const y of [118, 127, 140, 158]) line(c, 0, y, 320, y, 'rgba(40,46,60,.18)', 0.3); // the joints across the hall
  for (let x = -480; x < 800; x += 64) line(c, 160 + (x - 160) * 0.18, 112, x, 180, 'rgba(40,46,60,.14)', 0.3); // and down it
  for (const x0 of [118, 214]) { c.fillStyle = 'rgba(214,216,212,.5)'; c.beginPath(); c.moveTo(160 + (x0 - 160) * 0.18 - 0.4, 112); c.lineTo(160 + (x0 - 160) * 0.18 + 0.4, 112); c.lineTo(x0 + 2.2, 180); c.lineTo(x0 - 2.2, 180); c.closePath(); c.fill(); } // two pale painted aisle lines
  for (let i = 0; i < 140; i++) el(c, r() * 320, 114 + r() * 66, 0.4 + r() * 1.8, 0.1 + r() * 0.2, `rgba(255,255,255,${0.03 + r() * 0.06})`); // lights in the polish
  c = pick(4);
  for (let y = 5; y < 36; y += 6.5) for (let x = -12 + (y % 13); x < 320; x += 30) { rr(c, x, y, 20 - y * 0.25, 1.3, 0.6, '#f6f8fb'); c.fillStyle = rg(c, x + 9, y + 1, 0, 13, [0, 'rgba(255,255,255,.2)'], [1, 'rgba(255,255,255,0)']); c.fillRect(x - 5, y - 7, 30, 16); } // rows of strip lights under the roof
  for (let x = 0; x < 320; x += 13) rr(c, x + 1, 66.6, 11, 14, 0.3, lg(c, 0, 66, 0, 81, [0, '#fbfaf4'], [1, '#e4e6e3'])); // the offices, lit inside, slightly warm
  for (const [x, y] of [[262, 88], [281, 102], [300, 92], [268, 112]]) el(c, x, y, 0.9, 0.9, '#7fb4ff'); // blue lamps on the equipment in the racking
  c = pick(2);
  for (const [x0, x1] of [[60, 34], [20, 8], [96, 70]]) line(c, x0, 0, x1, 74, 'rgba(160,26,36,.85)', 0.5); // red cables hanging from the roof, down to the cylinders
  // the white cylinders on their cradles, faces to the camera, receding down the hall (the nearest at the left)
  for (let i = 4; i >= 0; i--) {
    const R = 27 - i * 3.6, x = 26 + i * 24, cy = 112 - R * 0.95 - i * 1.2, fx = x + R * 0.14;
    rr(c, x - R * 0.55, cy + R * 0.88, R * 1.1, 3, 0.6, '#262a33'); for (const dx of [-0.42, 0.42]) line(c, x + dx * R, cy + R * 0.88, x + dx * R * 1.15, cy + R * 0.98 + 3, '#1f232b', 1.2); // the low dark cradle
    rr(c, x - R * 0.26, cy - R, R * 0.38, R * 2, 0, lg(c, 0, cy - R, 0, cy + R, [0, '#c4c9d2'], [0.45, '#e9ecf0'], [1, '#9fa6b2'])); el(c, x - R * 0.26, cy, R * 0.36, R, lg(c, x - R, 0, x + R, 0, [0, '#b4bac5'], [0.5, '#dfe2e8'], [1, '#a1a8b4']), OUT, 0.4); // the white body, going away
    el(c, fx, cy, R * 0.4, R * 0.97, lg(c, 0, cy - R, 0, cy + R, [0, '#26304a'], [1, '#111726']), OUT, 0.4); el(c, fx, cy, R * 0.37, R * 0.9, undefined, 'rgba(200,206,220,.35)', 0.4); // the navy face, a pale rim
    for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; el(c, fx + Math.cos(a) * R * 0.34, cy + Math.sin(a) * R * 0.86, 0.32, 0.32, 'rgba(190,198,214,.7)'); } // its ring of bolts
    el(c, fx, cy, R * 0.11, R * 0.25, '#3c4458', OUT, 0.3); for (const dy of [-0.18, 0.2]) rr(c, fx, cy + dy * R - 0.9, R * 0.32, 1.8, 0.6, lg(c, 0, cy + dy * R - 1, 0, cy + dy * R + 1, [0, '#aab1bd'], [1, '#5d6474']), OUT, 0.25); // the hub and its spring-loaded rods
  }
  for (let k = 0; k < 4; k++) el(c, 20 + k * 1.2, 112 - 27 * 1.95 + 1 - k * 0.8, 7 - k * 0.6, 1.8, undefined, '#c8202e', 0.9); // a red hose coiled on top of the nearest
  // dark racking down the right, shelves of boxes
  for (const x of [244, 276, 308]) rr(c, x, 52, 2, 60, 0, '#1a2236');
  for (const y of [66, 82, 98]) { rr(c, 240, y, 80, 1.8, 0, '#1c2a52'); for (let x = 248; x < 318; x += 9 + r() * 6) if (r() > 0.3) { const h = 4 + r() * 8; rr(c, x, y - h, 6 + r() * 4, h, 0.4, '#2a2d35', 'rgba(0,0,0,.4)', 0.25); } }
  rr(c, 236, 110, 84, 2, 0, 'rgba(20,24,34,.5)');
}

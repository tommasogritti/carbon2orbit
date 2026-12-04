import Phaser from 'phaser';
import { D, S, C2, el, line, lg, rg, rng, fadeDraw } from '../art';
import { W } from '../core';
import { prairieFar, prairieMid, mojaveFar, mojaveMid, highFar, highMid, lakesFar, lakesMid, usMap, gateYard, kyStreet, cabin, STREET, NAPKIN } from '../roadtrip';
import { texAt, soft, add, halo, sheet, relight } from '../hifi';
import type { HiFi, Look, Grade } from '../hifi';

// ------------------------------------------------------------------ The rocket pilgrimage (road-trip, spec §10.25): the hi-fi looks
// No source gives the weather, the hour or the roads of the trip, so the light here is the game's, as the plain drawings
// are (roadtrip.ts, docs/research/pilgrimage-references.md): a grey late-winter day on the plains, hard sun over the
// Mojave, dusk on a Minnesota street (with old snow lying: January 2006 there was unusually mild), night over the Pacific. Each look keeps the plain drawing's shapes and relights them.

type Img = Phaser.GameObjects.Image;
type Em = Phaser.GameObjects.Particles.ParticleEmitter;
const grade = (o: Partial<Grade>): Grade => ({ threshold: 0.8, bloom: 0.45, exposure: 1.02, contrast: 1.08, saturation: 1.08, shadows: [0.94, 0.98, 1.08], highs: [1.04, 1.01, 0.96], vignette: 0.4, grain: 0.02, fringe: 0.004, ...o });

// ------------------------------------------------------------------ the drives: a road drawn from the ride's own heights
interface Road { asphalt: [string, string]; edge: string; verge: [string, string, string]; speck: string[]; light: string; shade: string; lean: number }
const ROADS: Record<string, Road> = {
  prairie: { asphalt: ['#4c5058', '#383b42'], edge: '#f2d14a', verge: ['#bdb294', '#a69b7c', '#8a7e64'], speck: ['rgba(90,74,50,.4)', 'rgba(244,246,248,.85)', 'rgba(244,246,248,.85)'], light: '255,255,255', shade: '40,54,80', lean: 0.4 },
  mojave: { asphalt: ['#5a5652', '#423e3a'], edge: '#f2d14a', verge: ['#e8cd9c', '#d2ad78', '#a47e52'], speck: ['rgba(90,100,60,.5)', 'rgba(255,244,214,.5)', 'rgba(120,80,50,.4)'], light: '255,236,190', shade: '70,40,30', lean: 0.9 },
  lakes: { asphalt: ['#4c5058', '#383b42'], edge: '#f2d14a', verge: ['#c0baa4', '#a8a28c', '#8a8470'], speck: ['rgba(90,74,50,.4)', 'rgba(244,246,248,.9)', 'rgba(244,246,248,.9)'], light: '255,255,255', shade: '40,54,80', lean: 0.4 },
  range: { asphalt: ['#4c5058', '#383b42'], edge: '#f2d14a', verge: ['#b4aa8a', '#9c9274', '#7e7660'], speck: ['rgba(110,124,100,.6)', 'rgba(244,246,248,.8)', 'rgba(90,80,64,.4)'], light: '255,252,244', shade: '40,54,90', lean: 0.6 },
  canyon: { asphalt: ['#5a5652', '#423e3a'], edge: '#f2d14a', verge: ['#d88e60', '#c0744a', '#9a5a38'], speck: ['rgba(70,96,60,.6)', 'rgba(255,220,190,.45)', 'rgba(110,50,30,.45)'], light: '255,226,190', shade: '80,30,30', lean: 0.8 },
};
/** Each drive's light: cool (grey or crisp, chaff on the wind) or hot (hard sun, dust); its sky, its sun, its two backdrop drawings. */
interface Ride { cool: boolean; sky: [string, string, string]; sun: [number, number]; far: (c: C2, part: number) => void; mid: (c: C2) => void; heat?: boolean; overcast?: boolean }
const RIDES: Record<string, Ride> = {
  prairie: { cool: true, overcast: true, sky: ['#6f8fb4', '#a9bfd6', '#e8eef4'], sun: [96, 30], far: (c, k) => prairieFar(c, k), mid: prairieMid },
  mojave: { cool: false, heat: true, sky: ['#1d5cae', '#6fa6d8', '#f0e4c8'], sun: [300, 26], far: (c, k) => mojaveFar(c, k), mid: mojaveMid },
  range: { cool: true, sky: ['#3f74b4', '#8fb4dc', '#e4ecf2'], sun: [220, 22], far: (c, k) => highFar(c, 'range', k), mid: (c) => highMid(c, 'range') },
  canyon: { cool: false, sky: ['#1f62b8', '#78b0e0', '#f4e2cc'], sun: [130, 20], far: (c, k) => highFar(c, 'canyon', k), mid: (c) => highMid(c, 'canyon') },
  lakes: { cool: true, overcast: true, sky: ['#7a8ca6', '#b4c0d0', '#e4e8ee'], sun: [260, 34], far: (c, k) => lakesFar(c, k), mid: lakesMid },
};
function road(c: C2, x0: number, hf: HiFi, R: Road, TOP: number, TALL: number) {
  const h = hf.world.height!, r = rng(11 + x0), CW = 256, y = (x: number) => h(x) - TOP;
  const body = lg(c, 0, 0, 0, TALL, [0, R.verge[0]], [0.35, R.verge[1]], [1, R.verge[2]]);
  c.beginPath(); c.moveTo(0, TALL); for (let x = x0 - 1; x <= x0 + CW + 1; x += 1) c.lineTo(x - x0, y(x) + 2.8); c.lineTo(CW + 1, TALL); c.closePath(); c.fillStyle = body; c.fill(); // the verge and the embankment under the road
  for (let px = 0; px < CW; px += 1) { const x = x0 + px, d = (h(x + 1) - h(x - 1)) / 2, lit = (d * R.lean + 0.6) / Math.hypot(1, d) - 0.6; if (Math.abs(lit) < 0.004) continue; const a = Math.min(0.22, Math.abs(lit) * 1.2), col = lit > 0 ? R.light : R.shade, top = y(x) + 2.6; c.fillStyle = lg(c, 0, top, 0, top + 34, [0, `rgba(${col},${a})`], [0.4, `rgba(${col},${a * 0.5})`], [1, `rgba(${col},0)`]); c.fillRect(px, top, 1.02, 34); } // slopes toward the light, and away: strongest under the road, fading to nothing below, so no edge shows
  for (let i = 0; i < 520; i++) { const x = x0 + r() * CW, d = 4 + r() * r() * 70; el(c, x - x0, y(x) + d, 0.4 + r() * 1.4, 0.2 + r() * 0.5, R.speck[i % R.speck.length]); } // what lies on the verge: stubble through snow, or creosote and stones
  const run = (off: number, col: string, lw: number) => { c.beginPath(); for (let x = x0 - 2; x <= x0 + CW + 2; x += 2) x === x0 - 2 ? c.moveTo(x - x0, y(x) + off) : c.lineTo(x - x0, y(x) + off); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); };
  run(1.4, R.asphalt[1], 3.4); run(1.0, R.asphalt[0], 2.2); // the road, side on: its top and its edge
  for (let i = 0; i < 260; i++) { const x = x0 + r() * CW; line(c, x - x0, y(x) + 0.4 + r() * 2.4, x - x0 + 0.4 + r() * 1.2, y(x) + 0.4 + r() * 2.4, `rgba(255,255,255,${0.03 + r() * 0.06})`, 0.2); } // the grain of the asphalt
  run(0.25, R.edge, 0.4); run(-0.05, 'rgba(255,255,255,.35)', 0.2); // the yellow edge line, and the light along it
}
/**
 * The headlights' beam: one smooth elliptical glow ahead of the lamp, a gradient that is strongest just in front of it and falls
 * to exactly nothing on an ellipse wholly inside the texture. No shape is filled and nothing is cut, so the beam has no edge
 * anywhere, and its box never shows, however bright the grade. Drawn at RES 3 and shown at 1/3 (LAMP_S), so it is LAMP_W × LAMP_H
 * units in the world (it was once shown at 0.5, three times too big, and the cone's sides read as a hard-edged band).
 * Its origin is the lamp (LAMP_O). It is blended SCREEN, never ADD: Phaser's ADD is (ONE, DST_ALPHA), which darkens whatever lies under
 * the texture's whole box wherever the frame's alpha is below 1 (under hazy, half-transparent layers): that was the dark band that rode with the car.
 */
const LAMP_W = 44, LAMP_H = 14, LAMP_X = 2, LAMP_O = LAMP_X / LAMP_W, LAMP_S = 1 / 3;
function lampTex(scene: Phaser.Scene) {
  if (scene.textures.exists('hf_rt_lamp')) return;
  texAt(scene, 'hf_rt_lamp', LAMP_W, LAMP_H, 3, (c) => {
    const cy = LAMP_H / 2, rx = (LAMP_W - LAMP_X - 2) / 2, ry = cy - 1.5;
    c.save(); c.translate(LAMP_X + rx, cy); c.scale(rx, ry); // the unit circle is the ellipse from the lamp forward
    const g = c.createRadialGradient(-0.6, 0, 0, 0, 0, 1); for (const [o, a] of [[0, 0.55], [0.25, 0.36], [0.5, 0.16], [0.75, 0.04], [1, 0]]) g.addColorStop(o, `rgba(255,246,214,${a})`); c.fillStyle = g;
    c.beginPath(); c.arc(0, 0, 0.999, 0, Math.PI * 2); c.fill(); c.restore(); // a glow centred near the lamp, reaching zero before the ellipse's rim
  });
}
const SKY = 400, FAR = 520, MID = 760;
const rideGrade = (K: Ride): Grade => K.cool && !K.overcast ? grade({ threshold: 0.9, bloom: 0.26, exposure: 1.0, contrast: 1.12, saturation: 1.02, shadows: [0.9, 0.96, 1.12], highs: [1.04, 1.02, 0.98], vignette: 0.4 })
  : K.cool ? grade({ threshold: 0.94, bloom: 0.2, exposure: 0.94, contrast: 1.14, saturation: 0.96, shadows: [0.88, 0.95, 1.12], highs: [1.0, 1.01, 1.03], vignette: 0.4 })
  : grade({ threshold: 0.88, bloom: 0.32, exposure: 1.0, contrast: 1.16, saturation: 1.12, shadows: [0.92, 0.94, 1.08], highs: [1.08, 1.03, 0.92], vignette: 0.42, fringe: 0.005 });
/** A drive's sky, far and mid backdrops (`hf_<name>_sky`, `_far`, `_mid`), drawn once whichever drive asks first. */
function rideTex(scene: Phaser.Scene, name: string) {
  if (scene.textures.exists(`hf_${name}_sky`)) return;
  const K = RIDES[name], P = K.cool, SUN = K.sun;
  texAt(scene, `hf_${name}_sky`, SKY, 110, 2, (c) => {
    const [sx, sy] = SUN;
    if (K.overcast) { c.fillStyle = lg(c, 0, 0, 0, 110, [0, K.sky[0]], [0.5, K.sky[1]], [1, K.sky[2]]); c.fillRect(0, 0, SKY, 110); halo(c, sx, sy, 50, '255,244,226', 0.22); el(c, sx, sy, 4, 4, 'rgba(255,250,236,.6)'); soft(c, 4); const r = rng(4); for (let i = 0; i < 18; i++) el(c, r() * SKY, 10 + r() * 60, 30 + r() * 50, 5 + r() * 6, `rgba(${200 + r() * 30},${210 + r() * 26},${226},${0.25 + r() * 0.3})`); soft(c, 0); } // a pale sun through a high, thin overcast
    else { c.fillStyle = lg(c, 0, 0, 0, 110, [0, K.sky[0]], [0.5, K.sky[1]], [1, K.sky[2]]); c.fillRect(0, 0, SKY, 110); halo(c, sx, sy, 60, '255,246,220', P ? 0.16 : 0.22); halo(c, sx, sy, 16, '255,252,240', P ? 0.5 : 0.7); el(c, sx, sy, 5, 5, '#fffef8'); } // a clear sky: hard sun over the desert, a cold bright one in the mountains
  });
  texAt(scene, `hf_${name}_far`, FAR, 180, 3, (c) => {
    c.drawImage(sheet(FAR, 180, 3, (t) => { K.far(t, 6); t.globalCompositeOperation = 'source-atop'; t.fillStyle = lg(t, 0, 60, 0, 104, [0, P ? 'rgba(150,170,196,.12)' : 'rgba(236,220,200,.22)'], [1, P ? 'rgba(170,186,206,.25)' : 'rgba(244,230,206,.34)']); t.fillRect(0, 0, FAR, 180); }), 0, 0, FAR, 180); // air between: far things pale
    c.drawImage(sheet(FAR, 180, 3, (t) => { K.far(t, 1); t.globalCompositeOperation = 'destination-in'; t.fillRect(0, 98, FAR, 82); }), 0, 0, FAR, 180); // the floor of the plain in front of them
    if (K.heat) { soft(c, 2); c.fillStyle = lg(c, 0, 96, 0, 106, [0, 'rgba(255,240,210,0)'], [0.5, 'rgba(255,240,210,.5)'], [1, 'rgba(255,240,210,0)']); c.fillRect(0, 96, FAR, 10); soft(c, 0); } // the heat on the desert floor
  });
  texAt(scene, `hf_${name}_mid`, MID, 180, 4, (c) => {
    c.drawImage(sheet(MID, 180, 4, (t) => {
      K.mid(t); t.globalCompositeOperation = 'source-atop';
      t.fillStyle = lg(t, 0, 100, 0, 180, [0, P ? 'rgba(255,250,240,.06)' : 'rgba(255,236,190,.16)'], [1, P ? 'rgba(50,70,100,.24)' : 'rgba(90,50,30,.2)']); t.fillRect(0, 0, MID, 180);
      soft(t, 4); const r = rng(5); for (let i = 0; i < 8; i++) el(t, r() * MID, 130 + r() * 40, 30 + r() * 40, 6, P ? 'rgba(70,90,120,.12)' : 'rgba(80,50,30,.14)'); soft(t, 0); // cloud shadows on the land
      t.fillStyle = P ? 'rgba(120,140,170,.08)' : 'rgba(250,236,210,.08)'; t.fillRect(0, 0, MID, 180); // a little air in front of it
    }), 0, 0, MID, 180);
  });
}
/** What blows across the road: chaff off the bare fields (a mild winter: no snow falling), or dust. */
function wind(hf: HiFi, cool: boolean, now: boolean) {
  const s = hf.scene, cam = s.cameras.main, x = { onEmit: () => cam.worldView.x + W + 10 } as any, pre = now ? 3000 : 0;
  return cool ? s.add.particles(0, 0, 'puff', { x, y: { min: 104, max: 150 }, lifespan: 4000, speedX: { min: -120, max: -70 }, speedY: { min: -4, max: 4 }, scale: { min: S * 0.05, max: S * 0.1 }, alpha: { start: 0.6, end: 0.2 }, tint: 0xc8b890, frequency: 220, advance: pre, emitting: now }).setDepth(6)
    : s.add.particles(0, 0, 'puff', { x, y: { min: 112, max: 150 }, lifespan: 3600, speedX: { min: -90, max: -50 }, speedY: { min: -3, max: 2 }, scale: { min: S * 0.4, max: S * 1.2 }, alpha: { start: 0.18, end: 0 }, tint: 0xe6c89a, frequency: 160, advance: pre, emitting: now }).setDepth(6);
}
/**
 * The road under the car, in chunks drawn from the ride's own heights. A drive through two kinds of country (`names`, the
 * second from `seam`) changes its verge over BLEND units either side of the seam: each chunk there is both roads, one fading
 * out as the other fades in, added together.
 */
function roads(hf: HiFi, names: string[], seam: number) {
  const s = hf.scene, LW = hf.world.LW, h = hf.world.height!, TOP = 96, TALL = 84, RES = 3, BLEND = 120, sig = Math.round(h(400) * 7 + h(900) * 3 + h(1500)), id = names.join('-');
  const [RA, RB] = names.map((n) => ROADS[n]);
  for (let i = 0; i * 256 < LW; i++) {
    const key = `hf_${id}_g${LW}_${sig}_${i}`, x0 = i * 256;
    if (!s.textures.exists(key)) texAt(s, key, 256, TALL, RES, (c) => {
      if (!RB || x0 + 256 <= seam - BLEND) return road(c, x0, hf, RA, TOP, TALL);
      if (x0 >= seam + BLEND) return road(c, x0, hf, RB, TOP, TALL);
      c.globalCompositeOperation = 'lighter';
      for (const [R, a, b] of [[RA, 1, 0], [RB, 0, 1]] as [Road, number, number][]) c.drawImage(sheet(256, TALL, RES, (t) => { road(t, x0, hf, R, TOP, TALL); t.globalCompositeOperation = 'destination-in'; t.fillStyle = lg(t, seam - BLEND - x0, 0, seam + BLEND - x0, 0, [0, `rgba(0,0,0,${a})`], [1, `rgba(0,0,0,${b})`]); t.fillRect(0, 0, 256, TALL); }), 0, 0, 256, TALL);
    });
    s.add.image(x0, TOP, key).setOrigin(0).setScale(1 / RES).setDepth(0);
  }
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/**
 * A drive's look. One kind of country (`names` of one) is the plain parallax stack. Two (a long leg, joined into one drive
 * by RoadTrip.ts) change along the way: the mid layer is both countries' laid end to end, twice as wide, so it scrolls past
 * twice as far and its seam comes by in the middle of the drive; the road's verge changes at the seam itself; and as the
 * camera passes the middle the sky, the far hills, the grade, the wind and the headlights' strength cross over from the
 * first country's to the second's (MIX of the drive).
 */
function rideLook(...names: string[]): Look {
  const [a, b] = names, KA = RIDES[a], KB = b ? RIDES[b] : KA, BAND = 120, MW = 2 * MID - BAND, MIX = [0.42, 0.58];
  const gA = rideGrade(KA), gB = rideGrade(KB), g: Grade = { ...gA, shadows: [...gA.shadows], highs: [...gA.highs] }; // the grade the post pass reads: a journey moves it along
  let o: { shadow: Img; lamp: Img; spray: Em; wind: Em[]; sky?: Img; far?: Img[]; k: number; seam: number } | undefined;
  return {
    build(scene) {
      for (const n of names) rideTex(scene, n);
      lampTex(scene);
      if (b) { texAt(scene, `hf_${a}_mid_r`, MID, 180, 4, fadeDraw(scene, `hf_${a}_mid`, MID, 180, 'r', BAND)); texAt(scene, `hf_${b}_mid_l`, MID, 180, 4, fadeDraw(scene, `hf_${b}_mid`, MID, 180, 'l', BAND)); }
    },
    layers: b ? [] : [{ key: `hf_${a}_sky`, w: SKY }, { key: `hf_${a}_far`, w: FAR }, { key: `hf_${a}_mid`, w: MID }],
    mirror: 0,
    grade: g,
    live(hf) {
      const s = hf.scene, seam = b ? hf.world.seam ?? hf.world.LW / 2 : Infinity;
      Object.assign(g, gA, { shadows: [...gA.shadows], highs: [...gA.highs] });
      roads(hf, names, seam);
      const shadow = hf.below(s.add.image(0, 0, 'hf_shadow').setScale(1.1, 0.7).setDepth(3.9), 'bike');
      const lamp = hf.above(s.add.image(0, 0, 'hf_rt_lamp').setOrigin(LAMP_O, 0.5).setScale(LAMP_S).setBlendMode('SCREEN').setDepth(4.1).setAlpha(KA.overcast ? 0.7 : 0.3), 'bike');
      const spray = s.add.particles(0, 0, 'puff', { speedX: { min: -80, max: -20 }, speedY: { min: -30, max: -6 }, gravityY: 120, lifespan: { min: 300, max: 600 }, scale: { start: S * 0.25, end: S * 0.7 }, alpha: { start: 0.5, end: 0 }, tint: KA.cool ? 0xf2f6fa : 0xd8bf94, frequency: 30, emitting: false }).setDepth(3.5);
      o = { shadow, lamp, spray, wind: [wind(hf, KA.cool, true)], k: 0, seam };
      if (b) {
        const on = (w: number, x: number, key: string, d: number) => hf.on(w, x, 0, key).setOrigin(0).setDepth(d);
        on(SKY, 0, `hf_${a}_sky`, -10); o.sky = on(SKY, 0, `hf_${b}_sky`, -9.9).setAlpha(0);
        o.far = [on(FAR, 0, `hf_${a}_far`, -9.6), on(FAR, 0, `hf_${b}_far`, -9.5).setAlpha(0)];
        on(MW, 0, `hf_${a}_mid_r`, -9.1); on(MW, MID - BAND, `hf_${b}_mid_l`, -9); // the seam, in the middle of the layer, passes the middle of the screen halfway through the drive
        o.wind.push(wind(hf, KB.cool, false));
      }
    },
    step(hf) {
      if (!o) return;
      const st = hf.state, h = hf.world.height!, gy = h(st.x), gap = Math.max(0, gy - st.y), rot = st.rot || 0;
      if (b) { // the country changes: crossing over as the camera passes the middle of the drive
        const v = hf.scene.cameras.main.worldView, f = Phaser.Math.Clamp(((v.centerX - W / 2) / (hf.world.LW - W) - MIX[0]) / (MIX[1] - MIX[0]), 0, 1), k = f * f * (3 - 2 * f);
        if (k !== o.k) {
          o.k = k; o.sky!.setAlpha(k); o.far![0].setAlpha(1 - k); o.far![1].setAlpha(k);
          for (const key of ['threshold', 'bloom', 'exposure', 'contrast', 'saturation', 'vignette', 'grain', 'fringe'] as const) g[key] = mix(gA[key], gB[key], k);
          for (let i = 0; i < 3; i++) { g.shadows[i] = mix(gA.shadows[i], gB.shadows[i], k); g.highs[i] = mix(gA.highs[i], gB.highs[i], k); }
          o.lamp.setAlpha(mix(KA.overcast ? 0.7 : 0.3, KB.overcast ? 0.7 : 0.3, k)); o.wind[0].emitting = k < 0.5; o.wind[1].emitting = k >= 0.5;
        }
        o.spray.setParticleTint((st.x < o.seam ? KA : KB).cool ? 0xf2f6fa : 0xd8bf94);
      }
      o.shadow.setPosition(st.x, gy + 0.6).setRotation(Math.atan2(h(st.x + 2) - h(st.x - 2), 4)).setAlpha(0.8 / (1 + gap / 16));
      o.lamp.setPosition(st.x + 19 * Math.cos(rot) - 3.6 * Math.sin(rot), st.y - 3.6 * Math.cos(rot) + 19 * Math.sin(rot) - 2).setRotation(rot);
      o.spray.setPosition(st.x - 12, st.y - 1); o.spray.emitting = !st.air && Math.abs(st.v) > 50;
      if ((o.k < 0.5 ? KA : KB).heat) hf.heat(st.x + 120, 112, 30, 0.35); // the road ahead swimming in the heat. No light shafts on a drive: the car, low against a bright sky, cut a hard-edged dark wedge out of them that rode along with it
    },
    stop() { o = undefined; },
  };
}
const JOURNEYS = new Map<string, Look>();
/** The look for a drive through these kinds of country, in order (one or two): one look per journey, made the first time it is driven. */
export function driveLook(names: string[]): Look {
  if (names.length === 1) return roadTripLooks[names[0]];
  const id = names.join('>'); let l = JOURNEYS.get(id); if (!l) JOURNEYS.set(id, (l = rideLook(...names)));
  return l;
}

// ------------------------------------------------------------------ the map: the trip on a paper road map
const mapLook: Look = {
  build(scene) {
    texAt(scene, 'hf_rt_usmap', 320, 180, D, (c) => {
      usMap(c, 3);
      c.globalCompositeOperation = 'multiply'; c.fillStyle = lg(c, 0, 0, 320, 180, [0, 'rgba(255,246,230,1)'], [1, 'rgba(214,206,196,1)']); c.fillRect(0, 0, 320, 180); c.globalCompositeOperation = 'source-over'; // light across the paper from the top left
      const r = rng(9); for (let i = 0; i < 1600; i++) el(c, r() * 320, r() * 180, 0.15, 0.15, `rgba(${r() < 0.5 ? '255,255,255' : '60,50,40'},${0.04 + r() * 0.06})`); // the paper's grain
      for (const x of [107, 213]) { c.fillStyle = lg(c, x - 3, 0, x + 3, 0, [0, 'rgba(0,0,0,0)'], [0.5, 'rgba(40,30,20,.12)'], [0.55, 'rgba(255,255,255,.2)'], [1, 'rgba(0,0,0,0)']); c.fillRect(x - 3, 0, 6, 180); } // the folds
      c.fillStyle = lg(c, 0, 87, 0, 93, [0, 'rgba(0,0,0,0)'], [0.5, 'rgba(40,30,20,.1)'], [0.55, 'rgba(255,255,255,.18)'], [1, 'rgba(0,0,0,0)']); c.fillRect(0, 87, 320, 6);
      usMap(c, 4);
    });
  },
  layers: [],
  swap: { rt_usmap: 'hf_rt_usmap' },
  grade: grade({ threshold: 0.9, bloom: 0.25, contrast: 1.05, saturation: 1.02, vignette: 0.5, grain: 0.02 }),
};

// ------------------------------------------------------------------ the gate: hard sun on the desert, and the air swimming over it
let gate: { pS: Img; gS: Img; glint: Img } | undefined;
const gateLook: Look = {
  build(scene) {
    texAt(scene, 'hf_rt_gate_b', 320, 180, D, (c) => {
      gateYard(c, 3);
      c.globalCompositeOperation = 'source-atop'; c.fillStyle = lg(c, 0, 0, 320, 0, [0, 'rgba(255,236,200,.0)'], [1, 'rgba(255,236,200,.22)']); c.fillRect(0, 0, 320, 180); c.globalCompositeOperation = 'source-over';
      halo(c, 300, 18, 60, '255,244,214', 0.2); halo(c, 300, 18, 14, '255,252,240', 0.7);
      soft(c, 2); c.fillStyle = lg(c, 0, 84, 0, 96, [0, 'rgba(255,240,214,0)'], [0.5, 'rgba(255,240,214,.25)'], [1, 'rgba(255,240,214,0)']); c.fillRect(0, 84, 320, 12); soft(c, 0); // heat haze along the foot of the ranges
    });
    texAt(scene, 'hf_rt_gate_f', 320, 180, D, (c) => {
      soft(c, 1.2); c.fillStyle = 'rgba(70,46,24,.22)'; for (let x = 22; x < 320; x += 20) { c.beginPath(); c.moveTo(x, 128); c.lineTo(x - 0.6, 128); c.lineTo(x - 14, 136); c.lineTo(x - 12.6, 136); c.closePath(); c.fill(); } soft(c, 0); // the fence posts' shadows, thrown toward the road
      gateYard(c, 12);
      c.globalCompositeOperation = 'source-atop'; c.fillStyle = lg(c, 0, 0, 320, 0, [0, 'rgba(255,236,200,0)'], [1, 'rgba(255,236,200,.16)']); c.fillRect(0, 0, 320, 180); c.globalCompositeOperation = 'source-over';
    });
  },
  layers: [],
  swap: { rt_gate_b: 'hf_rt_gate_b', rt_gate_f: 'hf_rt_gate_f' },
  grade: grade({ threshold: 0.9, bloom: 0.3, exposure: 1.0, contrast: 1.16, saturation: 1.1, shadows: [0.9, 0.93, 1.06], highs: [1.08, 1.03, 0.92], vignette: 0.45 }),
  live(hf) {
    const s = hf.scene;
    s.add.particles(0, 0, 'puff', { x: 330, y: { min: 120, max: 176 }, lifespan: 5000, speedX: { min: -70, max: -40 }, speedY: { min: -3, max: 2 }, scale: { min: S * 0.5, max: S * 1.4 }, alpha: { start: 0.16, end: 0 }, tint: 0xe6c89a, frequency: 260, advance: 4000 }).setDepth(5); // dust along the road
    const pS = hf.below(s.add.image(0, 0, 'hf_shadow').setScale(0.6, 0.5), 'peter'), gS = hf.below(s.add.image(0, 0, 'hf_shadow').setScale(0.6, 0.5), 'guard');
    const glint = s.add.image(0, 0, 'puff').setScale(S * 0.6).setTint(0xfff6d8).setBlendMode('SCREEN').setAlpha(0); // the sun off the dish as it turns
    gate = { pS, gS, glint };
  },
  step(hf) {
    if (!gate) return;
    const p = hf.tags.peter as Img, g = hf.tags.guard as Img;
    gate.pS.setPosition(p.x - 3, p.y); gate.gS.setPosition(g.x - 3, g.y);
    gate.glint.setPosition(112, 92).setAlpha(Math.max(0, Math.sin(hf.t * 0.9)) ** 8 * 0.9);
    hf.rays(300, 18, 0.1, 0xfff2d6, 16); hf.heat(160, 92, 40, 0.3);
  },
  stop() { gate = undefined; },
};

// ------------------------------------------------------------------ the street: dusk, snow, and the lights of the house
let street: { beam: Img; door: Img; snow: Em } | undefined;
const streetLook: Look = {
  build(scene) {
    texAt(scene, 'hf_rt_street', 320, 180, D, (c) => {
      const src = sheet(320, 180, D, (t) => kyStreet(t));
      relight(c, src, 320, 180, lg(c, 0, 0, 0, 180, [0, 'rgba(6,10,30,.25)'], [0.6, 'rgba(8,12,34,.45)'], [1, 'rgba(6,8,22,.55)']), (m) => {
        for (const [x, y, rx, ry] of [[134, 120, 30, 18], [157, 120, 26, 18], [188, 118, 14, 16], [288, 150, 34, 30], [STREET.stop, 150, 40, 14]]) { m.save(); m.translate(x, y); m.scale(rx, ry); m.fillStyle = rg(m, 0, 0, 0, 1, [0, 'rgba(0,0,0,1)'], [0.6, 'rgba(0,0,0,.5)'], [1, 'rgba(0,0,0,0)']); m.fillRect(-1, -1, 2, 2); m.restore(); }
      });
      for (const [x, y] of [[136, 119], [157, 119]]) halo(c, x, y, 14, '255,200,130', 0.5);
      halo(c, 188, 117, 10, '255,220,160', 0.7); halo(c, 288, 111, 26, '255,214,150', 0.6); // the porch light, the street lamp
      add(c, () => { c.fillStyle = lg(c, 0, 112, 0, 150, [0, 'rgba(255,214,150,.22)'], [1, 'rgba(255,214,150,0)']); c.beginPath(); c.moveTo(286, 112); c.lineTo(290, 112); c.lineTo(306, 150); c.lineTo(270, 150); c.closePath(); c.fill(); });
    });
  },
  layers: [],
  swap: { rt_street: 'hf_rt_street' },
  grade: grade({ threshold: 0.7, bloom: 0.7, exposure: 1.04, contrast: 1.12, saturation: 1.06, shadows: [0.86, 0.94, 1.22], highs: [1.12, 1.02, 0.86], vignette: 0.5, streak: 0.12 }),
  live(hf) {
    const s = hf.scene;
    const snow = s.add.particles(0, 0, 'puff', { x: { min: -20, max: 340 }, y: { min: 130, max: 176 }, lifespan: 5000, speedX: { min: -6, max: -2 }, speedY: { min: -1, max: 0 }, scale: { min: S * 0.6, max: S * 1.4 }, alpha: { values: [0, 0.12, 0] } as any, tint: 0xc8d4ff, frequency: 400, advance: 5000 }).setDepth(8); // a low mist over the old snow (no snow falling: the winter was a mild one)
    lampTex(s); const beam = hf.above(s.add.image(0, 0, 'hf_rt_lamp').setOrigin(LAMP_O, 0.5).setScale(LAMP_S).setBlendMode('SCREEN').setAlpha(0.8), 'car');
    const door = hf.above(s.add.image(180.5, 124, 'puff').setScale(S * 3.2).setTint(0xffd8a0).setBlendMode('SCREEN').setAlpha(0), 'door');
    street = { beam, door, snow };
  },
  step(hf) {
    if (!street) return;
    const car = hf.tags.car as Img, d = hf.tags.door as Img;
    street.beam.setPosition(car.x + 19, car.y - 5).setVisible(car.x < 330);
    street.door.setAlpha(d.alpha * 0.7);
    hf.streak(0.12);
  },
  stop() { street = undefined; },
};

// ------------------------------------------------------------------ the cabin: night over the ocean, a reading light on the napkin
let cab: { nav: Img; ink: Img } | undefined;
const cabinLook: Look = {
  build(scene) {
    texAt(scene, 'hf_rt_cabin', 320, 180, D, (c) => {
      const src = sheet(320, 180, D, (t) => cabin(t));
      const { x, y, w, h } = NAPKIN;
      relight(c, src, 320, 180, 'rgba(4,6,18,.5)', (m) => { m.fillStyle = rg(m, x + w / 2, y + h / 2, 10, w * 0.75, [0, 'rgba(0,0,0,.9)'], [0.7, 'rgba(0,0,0,.6)'], [1, 'rgba(0,0,0,0)']); m.fillRect(0, 0, 320, 180); m.fillStyle = 'rgba(0,0,0,.7)'; m.fillRect(6, 20, 80, 110); }); // the reading light's pool, and the window left as it is
      add(c, () => { c.fillStyle = lg(c, 0, 0, 0, y + h, [0, 'rgba(255,236,196,.1)'], [1, 'rgba(255,236,196,0)']); c.beginPath(); c.moveTo(x + w / 2 - 6, 0); c.lineTo(x + w / 2 + 6, 0); c.lineTo(x + w + 10, y + h); c.lineTo(x - 10, y + h); c.closePath(); c.fill(); });
      halo(c, x + w / 2, 2, 20, '255,240,210', 0.6);
    });
  },
  layers: [],
  swap: { rt_cabin: 'hf_rt_cabin' },
  grade: grade({ threshold: 0.93, bloom: 0.3, exposure: 0.96, contrast: 1.12, saturation: 1.04, shadows: [0.84, 0.92, 1.24], highs: [1.06, 1.03, 0.94], vignette: 0.55, grain: 0.03 }),
  live(hf) {
    const s = hf.scene;
    const nav = s.add.image(70, 76, 'puff').setScale(S * 0.5).setTint(0xff4040).setBlendMode('SCREEN').setAlpha(0); // the wingtip light, out of the window
    const ink = hf.below(s.add.image(0, 0, 'puff').setScale(S * 0.7).setTint(0xfff4dc).setBlendMode('SCREEN').setAlpha(0.25), 'g');
    cab = { nav, ink };
  },
  step(hf) {
    if (!cab) return;
    const t = hf.t % 1.4; cab.nav.setAlpha(t < 0.12 ? 1 : 0);
    cab.ink.setPosition(hf.state.x || 0, hf.state.y || 0);
    if (hf.state.belt) hf.flash(0.02);
  },
  stop() { cab = undefined; },
};

export const roadTripLooks: Record<string, Look> = { prairie: rideLook('prairie'), mojave: rideLook('mojave'), range: rideLook('range'), canyon: rideLook('canyon'), lakes: rideLook('lakes'), rtmap: mapLook, rtgate: gateLook, rtstreet: streetLook, rtcabin: cabinLook };

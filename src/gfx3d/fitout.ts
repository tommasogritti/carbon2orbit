// Return On Investment's yard and barge, for the 3D engine (engine.ts): the XG telling of the `fit-out` level's two acts
// (scenes/FitOut.ts, scenes/fitout3d.ts). A program of its own, not built on SCENE: a yard, a slip of water and one barge.
//
// One world for both acts, in the scene's act-one units (about 0.7 m): x east from the quay's edge, y up from the water,
// z south (towards act one's camera). Act one is seen side-on from the south, level, in perspective, so that the plane
// z = 0 (the barge's centre line, the gantry over it, the loads on the quay) lands exactly where the scene draws; act two
// is the same water from straight above, the deck's level landing where the scene draws.
//
// The barge is drawn after Rocket Lab's video of 7 December 2026 (docs/research/return-on-investment-references.md):
// black sides over orange-red, a pale grey deck with its landing target and outline (painted by the scene into the
// atlas, as the plain deck plan draws them), a charcoal deckhouse across the stern with a sloped face and a red line,
// two small houses on the bow's corners. The houses keep the plain level's sizes, which are smaller than the real ones,
// because the play's collisions are theirs. The gantry, the shed and its sign, and the cypress are the game's.
//
// The ground (quay, field, water, the two walls between them) is met analytically; everything standing on it is
// signed-distance geometry, marched, each group behind a box. Depth for the temporal filter rides in alpha, km.
// No isnan()/isinf(): guard with comparisons (they triple the frame time on some drivers).

/** Where things are in the atlas the scene draws (1024 x 1024 texels): the deck's paint, the two names, the shed's sign. */
export const FO_ATLAS = { size: 1024, deck: [0, 0, 1024, 270], was: [0, 288, 1024, 72], name: [0, 376, 1024, 72], sign: [0, 464, 510, 120] } as const;
/** The barge and the world, in the units above. */
export const FO = { HL: 88, HB: 23.2, DEPTH: 13, bank: -54, quayY: 9, fieldY: 4, nameAt: [-66, -1.5, 50, 3.5] as const, sign: [-82, 62, 17, 4] as const, shedZ: -30 };

export const FITOUT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV; out vec4 o;
uniform vec2 uRes, uJit; uniform float uTime, uFrame;
uniform vec3 uCam; uniform mat3 uCamM; uniform float uTan;
uniform sampler2D uN2, uSignT;
uniform vec3 uSun;
uniform vec4 uFitK;    // 0 act one (the lift), 1 act two (the trial); quality 0..1; the hull's trim (rad, bow down); the gantry's east leg (x)
uniform vec4 uBarge;   // the barge: its middle (x), its deck (y), its middle (z), its heading (rad, clockwise seen from above)
uniform vec4 uName;    // how strongly the old name and the new one show on the hull's side; 0; 0

#define PI 3.14159265
const float HL = 88.0, HB = 23.2, DP = 13.0, BANK = -54.0, QY = 9.0, FY = 4.0;
const vec3 SUNC = vec3(3.3, 2.95, 2.4);
float sq(float x){ return x * x; }
float hash11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float n2(vec2 p){ return textureLod(uN2, p, 0.0).r; }
float sdBox(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
float sdBox2(vec2 p, vec2 b){ vec2 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float sdCap(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float sdSeg2(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
vec2 U(vec2 a, vec2 b){ return a.x < b.x ? a : b; }
bool lift(){ return uFitK.x < 0.5; }

/** A vector of the world in the barge's own frame: x along it (the bow positive), y up from the deck, z across (south positive at rest). */
vec3 toBarge(vec3 d){
  float ch = cos(uBarge.w), sh = sin(uBarge.w), ct = cos(uFitK.z), st = sin(uFitK.z);
  vec3 a = vec3(d.x * ch + d.z * sh, d.y, -d.x * sh + d.z * ch);
  return vec3(a.x * ct - a.y * st, a.x * st + a.y * ct, a.z);
}

// ================================================================ the barge
vec2 bargeMap(vec3 q){
  float rake = (abs(q.x) - HL - q.y * 0.615) * 0.85;                                   // both ends raked under
  vec2 r = vec2(max(sdBox(q - vec3(0.0, -0.5 * DP, 0.0), vec3(HL, 0.5 * DP, HB)), rake), 1.0);
  r = U(r, vec2(sdBox(q - vec3(0.0, -1.0, 0.0), vec3(HL - 0.4, 0.4, HB + 0.35)), 12.0));   // the rubbing strake
  // a rail down each side between the houses: a low one to the south, so the deck is seen over it in act one
  { float sl = abs(abs(q.z) - (HB - 0.35)), ln = abs(q.x) - 69.0;
    float fence = q.z < 0.0 ? min(length(vec2(sl, q.y - 1.5)) - 0.11, max(length(vec2(sl, abs(mod(q.x, 2.4) - 1.2))) - 0.09, abs(q.y - 0.75) - 0.75)) : max(sl - 0.22, abs(q.y - 0.12) - 0.12);
    r = U(r, vec2(max(fence, ln), 12.0)); }
  if (q.x < -62.0) {   // the deckhouse across the stern, 18 long: a lower storey (9) whose face toward the deck is sloped, an upper one (to 15), two masts and a yard
    float hs = max(sdBox(q - vec3(-78.0, 4.5, 0.0), vec3(9.0, 4.5, HB - 1.2)), ((q.x + 74.0) * 5.5 + (q.y - 9.0) * 5.0) / 7.43);
    r = U(r, vec2(hs, 2.0));
    r = U(r, vec2(sdBox(q - vec3(-80.5, 12.0, 0.0), vec3(5.5, 3.0, HB * 0.84)), 2.0));
    r = U(r, vec2(sdBox(q - vec3(-80.5, 15.25, 0.0), vec3(5.9, 0.25, HB * 0.84 + 0.4)), 12.0));                      // its roof's edge
    r = U(r, vec2(sdCap(vec3(q.x, q.y, abs(q.z)), vec3(-82.0, 15.0, 5.0), vec3(-82.0, 20.0, 5.0), 0.16), 12.0));
    r = U(r, vec2(sdBox(q - vec3(-82.0, 18.6, 0.0), vec3(0.1, 0.1, 5.0)), 12.0));
  }
  if (q.x > 62.0) {    // the two houses on the bow's corners, 19 long and 14 wide, the outboard part a step taller
    r = U(r, vec2(sdBox(vec3(q.x - 78.5, q.y - 2.3, abs(q.z) - 15.9), vec3(9.5, 2.3, 6.9)), 2.0));
    r = U(r, vec2(sdBox(vec3(q.x - 80.5, q.y - 5.55, abs(q.z) - 19.4), vec3(7.5, 0.95, 3.4)), 2.0));
  }
  return r;
}

// ================================================================ the yard
vec2 yardMap(vec3 p){
  vec2 r = vec2(1e4, 0.0);
  float xe = uFitK.w;
  // the pier the gantry's east leg stands on
  r = U(r, vec2(sdBox(p - vec3(xe - 4.0, 5.0, 0.0), vec3(8.0, 5.0, 9.0)), 6.0));
  if (lift()) {
    // the gantry: two trusses, each two chords with diagonals between, on legs spread north and south
    if (p.y > 100.0) {
      float span = max(-118.0 - p.x, p.x - xe - 4.0), gz = abs(p.z) - 3.0;
      float ch = min(sdBox2(vec2(p.y - 117.4, gz), vec2(0.7, 0.55)), sdBox2(vec2(p.y - 110.6, gz), vec2(0.7, 0.55)));
      float cx = abs(mod(p.x + 118.0, 7.0) - 3.5);
      float dg = length(vec2(sdSeg2(vec2(cx, p.y), vec2(0.0, 117.4), vec2(3.5, 110.6)), gz)) - 0.32;
      float tie = max(max(abs(mod(p.x + 118.0, 14.0) - 7.0) - 0.3, abs(p.y - 117.4) - 0.3), abs(p.z) - 3.0);
      r = U(r, vec2(max(min(min(ch, dg), tie), span), 3.0));
    } else r = U(r, vec2(100.0 - p.y + 4.0, 0.0));
    { float xl = p.x < 40.0 ? -114.0 : xe, base = p.x < 40.0 ? QY : 10.0; vec3 l = vec3(p.x - xl, p.y, abs(p.z));
      float lg = sdCap(l, vec3(0.0, base, 16.0), vec3(0.0, 110.0, 3.0), 1.25);
      lg = min(lg, sdBox(vec3(p.x - xl, p.y - 109.6, p.z), vec3(1.5, 1.0, 4.6)));
      lg = min(lg, sdBox(vec3(p.x - xl, p.y - 62.0, p.z), vec3(0.6, 0.6, 9.4)));
      lg = min(lg, sdBox(vec3(p.x - xl, p.y - base - 0.7, abs(p.z) - 16.0), vec3(2.6, 0.7, 2.6)));
      r = U(r, vec2(lg, 3.0)); }
  } else {
    // act two, from above: only the gantry's feet (the scene draws the girder over the picture)
    r = U(r, vec2(sdBox(p - vec3(-53.0, QY + 1.0, 0.0), vec3(5.5, 1.0, 6.4)), 3.0));
    r = U(r, vec2(sdBox(p - vec3(xe, 11.0, 0.0), vec3(4.8, 1.0, 6.4)), 3.0));
  }
  // the fabrication shed, its gable to the south
  { vec3 a = p - vec3(-83.0, 0.0, -85.0); float bb = sdBox(a - vec3(0.0, 48.0, 0.0), vec3(40.0, 40.0, 56.0));
    if (bb < 2.0) {
      float body = sdBox(a - vec3(0.0, 41.5, 0.0), vec3(39.0, 32.5, 55.0));
      float roof = max(max((abs(a.x) * 12.0 + (a.y - 86.0) * 39.0) / 40.8, abs(a.z) - 56.5), 73.0 - a.y);
      r = U(r, vec2(body, 4.0)); r = U(r, vec2(roof, 5.0));
    } else r = U(r, vec2(bb, 0.0)); }
  // what stands about on the quay: lamp posts, red stacks, pickups
  if (p.x < 2.0 && p.y < 48.0) {
    { float xl = p.x < -28.0 ? -36.0 : -20.0; r = U(r, vec2(sdCap(p, vec3(xl, QY, -14.0), vec3(xl, 44.0, -14.0), 0.32), 7.0)); r = U(r, vec2(sdBox(p - vec3(xl, 44.5, -13.0), vec3(2.4, 0.45, 1.3)), 13.0)); }
    r = U(r, vec2(sdBox(vec3(abs(p.x + 33.5) - 4.6, p.y - QY - 3.8, p.z + 24.0), vec3(4.0, 3.8, 5.2)) - 0.1, 8.0));
    { float zc = clamp(floor((p.z - 144.0) / 11.0 + 0.5), -1.0, 1.0) * 11.0 + 144.0; r = U(r, vec2(sdBox(p - vec3(-30.0, QY + 2.6, zc), vec3(6.4, 2.6, 4.0)) - 0.1, 8.0)); }
    { vec3 a = p - vec3(-55.0, QY, -19.0); r = U(r, vec2(min(sdBox(a - vec3(0.0, 1.9, 0.0), vec3(5.2, 1.1, 2.3)) - 0.25, sdBox(a - vec3(-1.3, 3.7, 0.0), vec3(2.0, 0.9, 2.0)) - 0.3), 9.0)); }
    { vec3 a = vec3(p.x + 52.0, p.y - QY, p.z - 164.0); a.x = abs(a.x) - 5.2; r = U(r, vec2(min(sdBox(a - vec3(0.0, 1.9, 0.0), vec3(2.3, 1.1, 5.2)) - 0.25, sdBox(a - vec3(0.0, 3.7, 1.3), vec3(2.0, 0.9, 2.0)) - 0.3), 9.0)); }
  } else r = U(r, vec2(max(p.x + 8.0, p.y - 46.0), 0.0));
  // bald cypress at the water's edge across the slip
  { float bb = sdBox(p - vec3(225.0, 28.0, -80.0), vec3(250.0, 26.0, 24.0));
    if (bb < 1.0) {
      float cell = 46.0, id = floor(p.x / cell), h1 = hash11(id + 3.0), ht = 26.0 + 13.0 * fract(h1 * 3.7);
      vec3 a = p - vec3((id + 0.32 + 0.36 * h1) * cell, FY, -72.0 - 12.0 * fract(h1 * 7.3));
      float tr = sdCap(a, vec3(0.0), vec3(0.0, ht * 0.72, 0.0), 0.7 + 1.3 * smoothstep(6.0, 0.0, a.y)), cr = 1e4;
      for (int k = 0; k < 3; k++) { float fk = float(k); vec3 e = a - vec3(sin(fk * 2.1 + h1 * 6.0) * 3.4, ht * (0.66 + 0.17 * fk), cos(fk * 1.7 + h1 * 9.0) * 3.4), rad = vec3(9.4 - 2.4 * fk, 3.3, 9.4 - 2.4 * fk); cr = min(cr, (length(e / rad) - 1.0) * 3.3); }
      cr += (n2(p.xz * 0.045 + p.y * 0.03) - 0.5) * 2.4 + (n2(p.xy * 0.17 + p.z * 0.11) - 0.5) * 0.9;
      float edge = min(fract(p.x / cell), 1.0 - fract(p.x / cell)) * cell + 1.2;
      r = U(r, vec2(tr, 10.0)); r = U(r, vec2(cr * 0.6, 11.0)); r = U(r, vec2(edge, 0.0));
    } else r = U(r, vec2(bb, 0.0)); }
  return r;
}

vec2 map(vec3 p){
  vec3 q = toBarge(p - uBarge.xyz);
  float bb = sdBox(q - vec3(0.0, 0.0, 0.0), vec3(HL + 2.0, 21.0, HB + 2.0));
  vec2 r = bb > 2.0 ? vec2(bb - 1.0, 0.0) : bargeMap(q);   // (a group's box is given as material 0: not a surface)
  return U(r, yardMap(p));
}
vec3 normalAt(vec3 p, float e){ vec2 k = vec2(1.0, -1.0); return normalize(k.xyy * map(p + k.xyy * e).x + k.yyx * map(p + k.yyx * e).x + k.yxy * map(p + k.yxy * e).x + k.xxx * map(p + k.xxx * e).x); }
float shadow(vec3 p, vec3 L, float tmax, int n){
  // the plain estimate, nearest miss over distance: the groups' boxes make the field jump, which the two-step estimate cannot take
  float s = 1.0, t = 0.25;
  for (int i = 0; i < 40; i++) { if (i >= n || t > tmax) break; vec2 h = map(p + L * t); if (h.y > 0.5) s = min(s, 22.0 * h.x / t); if (s < 0.02) break; t += clamp(h.x * 0.85, 0.25, 12.0); }
  return smoothstep(0.0, 1.0, clamp(s, 0.0, 1.0));
}
float ao(vec3 p, vec3 n){ float a = 0.0, w = 1.0; for (int i = 1; i <= 3; i++) { float h = 0.7 * float(i); a += w * max(h - map(p + n * h).x, 0.0); w *= 0.6; } return clamp(1.0 - 0.5 * a, 0.0, 1.0); }

/** The ground a ray meets first: how far, and which (20 the quay, 21 the field, 22 water, 23 the quay's wall, 24 the field's bank). */
vec2 ground(vec3 ro, vec3 rd){
  float tb = 1e9, id = 0.0;
  if (rd.y < -1e-5) {
    float t = (QY - ro.y) / rd.y; vec3 p = ro + rd * t; if (t > 0.0 && p.x < 0.0) { tb = t; id = 20.0; }
    t = (FY - ro.y) / rd.y; p = ro + rd * t; if (t > 0.0 && t < tb && p.x >= 0.0 && p.z < BANK) { tb = t; id = 21.0; }
    t = -ro.y / rd.y; p = ro + rd * t; if (t > 0.0 && t < tb && p.x >= 0.0 && p.z >= BANK) { tb = t; id = 22.0; }
  }
  if (rd.x < -1e-5) { float t = -ro.x / rd.x; vec3 p = ro + rd * t; if (t > 0.0 && t < tb && p.y < QY && p.y > (p.z < BANK ? FY : 0.0)) { tb = t; id = 23.0; } }
  if (rd.z < -1e-5) { float t = (BANK - ro.z) / rd.z; vec3 p = ro + rd * t; if (t > 0.0 && t < tb && p.x >= 0.0 && p.y < FY && p.y > 0.0) { tb = t; id = 24.0; } }
  return vec2(tb, id);
}

// ================================================================ the sky, and what stands far off
const vec3 HORIZON = vec3(0.80, 0.82, 0.80);
vec3 sky(vec3 rd){
  float y = max(rd.y, 0.0), sd = max(dot(rd, uSun), 0.0);
  vec3 c = mix(HORIZON, vec3(0.13, 0.33, 0.74), pow(y, 0.36));
  c += vec3(1.0, 0.82, 0.55) * (0.22 * pow(sd, 6.0) + 3.0 * pow(sd, 300.0));
  if (rd.y > 0.004) {   // cumulus building inland, cirrus over them
    vec2 uv = rd.xz / (rd.y + 0.2) * 0.085 + uTime * 0.0004;
    float f = n2(uv) * 0.55 + n2(uv * 2.3 + 0.3) * 0.3 + n2(uv * 5.3) * 0.15, cl = smoothstep(0.53, 0.68, f) * smoothstep(0.004, 0.07, rd.y);
    c = mix(c, mix(vec3(0.62, 0.66, 0.74), vec3(1.05, 1.0, 0.94), smoothstep(0.5, 0.85, f + 0.25 * sd)), cl * 0.9);
    c += vec3(0.5) * smoothstep(0.55, 0.9, n2(vec2(uv.x * 0.25, uv.y * 1.6) + 7.0)) * 0.12 * smoothstep(0.1, 0.4, rd.y);
  }
  return c * 1.25;
}
/** The rest of the yard and the woods, far to the north, as flat cut-outs: colour, and how far (1e9: nothing there). */
vec4 farOff(vec3 ro, vec3 rd){
  vec4 r = vec4(0.0, 0.0, 0.0, 1e9);
  if (rd.z > -1e-4) return r;
  { float t = (-2500.0 - ro.z) / rd.z; vec3 p = ro + rd * t;   // woods along the horizon
    float h = FY + 24.0 + 26.0 * n2(vec2(p.x * 0.0004, 0.3)) + 20.0 * n2(vec2(p.x * 0.0021, 0.7)) + 26.0 * n2(vec2(p.x * 0.008, 0.1)) + 20.0 * n2(vec2(p.x * 0.031, 0.5)) + 10.0 * n2(vec2(p.x * 0.11, 0.9));
    if (p.y < h && p.y > FY - 2.0 && p.x > -900.0) { float k = n2(p.xy * vec2(0.004, 0.012)); r = vec4(mix(mix(vec3(0.035, 0.065, 0.03), vec3(0.12, 0.115, 0.05), k) * (0.8 + 0.6 * smoothstep(FY, h, p.y)), HORIZON, 0.26), t); } }
  { float t = (-420.0 - ro.z) / rd.z; vec3 p = ro + rd * t; vec2 q = vec2(p.x, p.y - FY); vec3 c = vec3(-1.0);
    // two sheds (one roofed in red), red stacks, a red crawler crane with its boom up, a water tower
    if (sdBox2(q - vec2(8.0, 8.5), vec2(36.0, 8.5)) < 0.0) c = abs(q.x - 6.0) < 9.0 && q.y < 12.0 ? vec3(0.1, 0.12, 0.14) : vec3(0.42, 0.45, 0.47);
    if (q.y > 17.0 && q.y < 23.5 - abs(q.x - 8.0) * 0.17 && abs(q.x - 8.0) < 38.0) c = vec3(0.36, 0.09, 0.06);
    if (sdBox2(q - vec2(70.0, 6.5), vec2(22.0, 6.5)) < 0.0) c = q.y > 11.0 ? vec3(0.3, 0.33, 0.35) : vec3(0.48, 0.5, 0.51);
    if (sdBox2(vec2(abs(q.x - 206.0) - 10.0 * step(0.0, abs(q.x - 206.0) - 5.0), q.y - 3.4), vec2(4.2, 3.4)) < 0.0) c = vec3(0.42, 0.08, 0.05);
    if (sdBox2(q - vec2(128.0, 3.6), vec2(8.5, 3.6)) < 0.0 || (sdSeg2(q, vec2(132.0, 6.0), vec2(166.0, 55.0)) < 1.1 && fract((q.x + q.y) / 2.2) > 0.35)) c = vec3(0.5, 0.08, 0.05);
    if (sdSeg2(q, vec2(166.0, 55.0), vec2(166.0, 24.0)) < 0.3 || sdSeg2(q, vec2(124.0, 7.0), vec2(166.0, 55.0)) < 0.3) c = vec3(0.1);
    if (length((q - vec2(264.0, 34.0)) / vec2(7.0, 5.0)) < 1.0 || sdBox2(q - vec2(264.0, 33.0), vec2(7.0, 1.6)) < 0.0) c = vec3(0.74, 0.76, 0.74);
    if (q.y < 31.0 && q.y > 0.0 && (abs(q.x - 264.0) < 0.5 || abs(abs(q.x - 264.0) - 3.2 - (31.0 - q.y) * 0.05) < 0.45)) c = vec3(0.6, 0.62, 0.6);
    if (c.x >= 0.0 && q.y > 0.0 && t < r.w) { float lit = 0.75 + 0.5 * smoothstep(0.0, 30.0, q.y); r = vec4(mix(c * lit, HORIZON, 0.07), t); } }
  return r;
}

// ================================================================ what things are made of
struct Mat { vec3 alb; float spec; float gloss; float F0; vec3 E; vec3 n; };
/** The atlas's paint at a place in one of its boxes: its colour (linear, not premultiplied) and how much of it there is. */
vec4 atlas(vec2 uv, vec4 R){ vec4 t = textureLod(uSignT, (R.xy + clamp(uv, 0.0, 1.0) * R.zw) / 1024.0, lift() ? 1.0 : 0.3); vec3 c = t.a > 0.004 ? t.rgb / t.a : vec3(0.0); return vec4(c * c, t.a); }
Mat matOf(float m, vec3 p, vec3 n){
  Mat M = Mat(vec3(0.5), 0.04, 16.0, 0.04, vec3(0.0), n);
  float grain = n2(p.xz * 0.011 + p.y * 0.007), fine = n2(p.xz * 0.09 + p.y * 0.05);
  if (m < 2.5 || m > 11.5 && m < 12.5) {
    vec3 q = toBarge(p - uBarge.xyz), nl = toBarge(n);
    if (m < 1.5) {
      if (nl.y > 0.6 && q.y > -0.4) {   // the deck: pale grey, its paint from the atlas, plate seams, the wear of a yard
        vec3 base = vec3(0.33, 0.345, 0.37) * (0.88 + 0.2 * grain);
        float seam = min(abs(fract(q.x / 11.0) - 0.5) * 11.0, abs(fract(q.z / 7.7 + 0.5) - 0.5) * 7.7); base *= 1.0 - 0.1 * smoothstep(0.16, 0.0, seam);
        base *= 1.0 - 0.14 * smoothstep(0.62, 0.8, n2(q.xz * 0.023 + 3.0));
        vec4 tx = atlas(vec2(q.x / (2.0 * HL) + 0.5, q.z / (2.0 * HB) + 0.5), vec4(0.0, 0.0, 1024.0, 270.0));
        M.alb = mix(base, tx.rgb * (0.9 + 0.1 * fine), tx.a); M.spec = 0.22; M.gloss = 24.0; M.F0 = 0.05;
      } else {                           // the sides: gloss black over orange-red anti-fouling, the name in white toward the stern
        bool boot = q.y < -7.4;
        M.alb = boot ? vec3(0.62, 0.105, 0.035) * (0.9 + 0.2 * grain) * (0.86 + 0.28 * n2(vec2(q.x * 0.05, q.y * 0.004 + 0.3))) : vec3(0.01, 0.0105, 0.012);
        M.spec = boot ? 0.25 : 0.4; M.gloss = boot ? 18.0 : 60.0; M.F0 = boot ? 0.04 : 0.06;
        M.alb *= 1.0 - 0.25 * smoothstep(0.1, 0.0, abs(fract(q.x / 22.0) - 0.5) * 22.0) * step(q.y, -1.6);   // plate butts
        if (!boot) M.n = normalize(n + 0.03 * vec3(sin(q.x * 0.57), 0.0, 0.0) * step(0.5, abs(nl.z)));         // the plating dishes a little between its frames
        if (nl.z > 0.7) { vec2 uv = vec2((q.x + 66.0) / 50.0, (-1.5 - q.y) / 3.5);
          if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) { float a = max(uName.x * atlas(uv, vec4(0.0, 288.0, 1024.0, 72.0)).a, uName.y * atlas(uv, vec4(0.0, 376.0, 1024.0, 72.0)).a); M.alb = mix(M.alb, vec3(0.82, 0.82, 0.8), clamp(a, 0.0, 1.0)); M.spec *= 1.0 - 0.6 * clamp(a, 0.0, 1.0); } }
        if (abs(q.x) > 74.0 && abs(q.x) < 76.4 && abs(nl.z) > 0.7 && q.y > -8.2 && q.y < -2.4 && fract(q.y / 1.1) < 0.3) M.alb = vec3(0.7);   // draught marks
      }
    } else if (m < 2.5) {               // the houses: charcoal, a red line round the top, dark glass
      M.alb = vec3(0.07, 0.075, 0.085) * (0.9 + 0.2 * fine); M.spec = 0.35; M.gloss = 30.0; M.F0 = 0.05;
      bool stern = q.x < 0.0, upper = stern && q.y > 9.02;
      float top = stern ? (upper ? 15.0 : 9.0) : (q.y > 4.62 ? 6.5 : 4.6);
      if (nl.y < 0.5 && q.y > top - 1.0 && q.y < top - 0.35) M.alb = vec3(0.72, 0.03, 0.035);
      if (stern && !upper && nl.x > 0.3 && nl.y > 0.3 && q.y > 8.2) M.alb = vec3(0.72, 0.03, 0.035);
      bool glass = false;
      if (upper && nl.y < 0.5 && q.y > 11.2 && q.y < 13.2 && (abs(nl.x) > 0.7 ? fract(q.z / 2.6) > 0.12 : fract(q.x / 1.8) > 0.15)) glass = true;
      if (stern && !upper && abs(nl.z) > 0.7 && q.y > 4.6 && q.y < 6.6 && q.x < -75.0 && fract((q.x + 87.0) / 2.1) > 0.3) glass = true;
      if (!stern && nl.x < -0.7 && q.y > 2.0 && q.y < 3.4 && fract(q.z / 2.2) > 0.25) glass = true;
      if (glass) { M.alb = vec3(0.012, 0.016, 0.022); M.spec = 1.0; M.gloss = 120.0; M.F0 = 0.1; }
      if (stern && !upper && nl.x > 0.3 && nl.y > 0.3 && q.y < 6.2) M.alb *= 0.6 + 0.4 * step(0.5, fract(q.z / 1.5));   // the sloped face: its lower panels
    } else { M.alb = vec3(0.03, 0.032, 0.036); M.spec = 0.5; M.gloss = 40.0; }
  }
  else if (m < 3.5) { M.alb = vec3(0.82, 0.56, 0.035) * (0.9 + 0.14 * fine); M.spec = 0.4; M.gloss = 30.0; M.F0 = 0.05; }                           // the gantry, yellow
  else if (m < 4.5) {   // the shed: ribbed grey cladding, a dark roller door, its sign
    float rib = abs(n.z) > 0.7 ? p.x : p.z; M.alb = vec3(0.5, 0.54, 0.57) * (0.9 + 0.1 * grain); M.n = normalize(n + (abs(n.z) > 0.7 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0)) * 0.22 * sin(rib * 2.6)); M.spec = 0.3; M.gloss = 20.0;
    M.alb *= 1.0 - 0.25 * smoothstep(20.0, 9.0, p.y) * n2(vec2(rib * 0.02, 0.4));
    if (n.z > 0.7) { vec2 d = vec2(p.x + 82.0, p.y - 30.5);
      if (abs(d.x) < 20.0 && p.y < 52.0) { M.alb = vec3(0.03, 0.04, 0.055) * (0.8 + 0.4 * step(0.5, fract(p.y / 2.2))); M.n = n; M.spec = 0.3; }
      vec2 uv = vec2((p.x + 99.0) / 34.0, (66.0 - p.y) / 8.0);
      if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) { vec4 tx = atlas(uv, vec4(0.0, 464.0, 510.0, 120.0)); M.alb = mix(M.alb, tx.rgb, tx.a); M.n = n; } }
  }
  else if (m < 5.5) { M.alb = vec3(0.4, 0.075, 0.05) * (0.9 + 0.2 * grain); M.n = normalize(n + vec3(0.0, 0.0, 0.25 * sin(p.z * 2.2))); M.spec = 0.3; M.gloss = 24.0; }   // its roof, red
  else if (m < 6.5) { M.alb = vec3(0.42, 0.41, 0.38) * (0.8 + 0.3 * grain) * (1.0 - 0.35 * smoothstep(3.0, 0.0, p.y)); }                                // concrete, wet at the foot
  else if (m < 7.5) { M.alb = vec3(0.3, 0.32, 0.35); M.spec = 0.4; }
  else if (m < 8.5) { M.alb = vec3(0.5, 0.075, 0.05) * (0.85 + 0.25 * fine) * (0.8 + 0.2 * step(0.3, fract((abs(n.x) > 0.5 ? p.z : p.x) / 1.4))); M.spec = 0.2; }   // red stacks, ribbed
  else if (m < 9.5) { M.alb = vec3(0.72, 0.73, 0.72); M.spec = 0.6; M.gloss = 60.0; M.F0 = 0.05; if (p.y - QY < 1.0) M.alb = vec3(0.03); if (p.y - QY > 3.1 && n.y < 0.5) { M.alb = vec3(0.02, 0.03, 0.04); M.spec = 1.0; M.F0 = 0.1; } }   // a white pickup
  else if (m < 10.5) { M.alb = vec3(0.2, 0.15, 0.1) * (0.8 + 0.4 * fine); }                                                                             // bark
  else if (m < 11.5) { float k = n2(p.xz * 0.05 + p.y * 0.07); M.alb = mix(vec3(0.07, 0.12, 0.04), vec3(0.2, 0.22, 0.07), k) * (0.75 + 0.5 * fine); M.spec = 0.05; }   // cypress, late in the year
  else if (m < 13.5) { M.alb = vec3(0.75); M.spec = 0.3; }
  return M;
}
/** The ground's own look: 20 the quay's sand, 21 the dry field, 23 steel piling, 24 the field's bank. */
Mat groundMat(float id, vec3 p, vec3 n){
  Mat M = Mat(vec3(0.5), 0.03, 12.0, 0.04, vec3(0.0), n);
  float a = n2(p.xz * 0.004), b = n2(p.xz * 0.027 + 5.0), c = n2(p.xz * 0.19);
  if (id < 20.5) {
    M.alb = mix(vec3(0.47, 0.39, 0.26), vec3(0.62, 0.54, 0.38), a) * (0.82 + 0.3 * b) * (0.9 + 0.2 * c);
    float trk = min(abs(p.x + 14.0 + 5.0 * sin(p.z * 0.02)), abs(p.x + 20.5 + 5.0 * sin(p.z * 0.02)));        // wheel tracks, down the quay
    M.alb *= 1.0 - 0.3 * smoothstep(1.4, 0.3, trk) * (0.5 + 0.5 * b);
    float wet = smoothstep(0.7, 0.82, n2(p.xz * 0.008 + 2.0)); M.alb *= 1.0 - 0.45 * wet; M.spec = 0.03 + 0.6 * wet; M.gloss = 60.0; M.F0 = 0.04 + 0.1 * wet;   // standing water in the ruts
    M.alb *= 1.0 - 0.3 * smoothstep(2.5, 0.0, -p.x);                                                             // darker at the piling's cap
    M.n = normalize(n + 0.25 * vec3(b - 0.5, 0.0, c - 0.5) * (1.0 - wet));
  } else if (id < 21.5) {
    M.alb = mix(vec3(0.2, 0.17, 0.08), vec3(0.33, 0.28, 0.14), a) * (0.75 + 0.5 * b) * (0.85 + 0.3 * c);
    M.alb *= 0.7 + 0.6 * n2(p.xz * vec2(0.0015, 0.012) + 1.7);   // mown in strips
    M.alb = mix(M.alb, vec3(0.2, 0.25, 0.09), 0.6 * smoothstep(0.55, 0.8, n2(p.xz * 0.006 + 9.0)));              // greener where it is low
    M.alb = mix(M.alb, vec3(0.12, 0.16, 0.06) * (0.7 + 0.6 * c), smoothstep(10.0, 0.0, BANK - p.z));             // reeds along the water
  } else if (id < 23.5) { M.alb = vec3(0.2, 0.12, 0.085) * (0.7 + 0.5 * a) * (1.0 - 0.5 * smoothstep(2.4, 0.0, p.y)); M.n = normalize(n + vec3(0.0, 0.0, 0.5 * sin(p.z * 1.3))); M.spec = 0.15; }
  else { M.alb = vec3(0.17, 0.14, 0.08) * (0.6 + 0.6 * b) * (1.0 - 0.5 * smoothstep(1.6, 0.0, p.y)); }
  return M;
}

/** Sun, sky and what the ground gives back, on a surface; \`sh\` its share of the sun, \`occ\` of the sky. */
vec3 light(Mat M, vec3 p, vec3 rd, float sh, float occ){
  vec3 n = M.n, V = -rd, H = normalize(uSun + V);
  float dl = max(dot(n, uSun), 0.0), fr = M.F0 + (1.0 - M.F0) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  vec3 amb = mix(vec3(0.3, 0.27, 0.19), vec3(0.42, 0.56, 0.84), 0.5 + 0.5 * n.y) * 0.95;
  vec3 col = M.alb * (SUNC * dl * sh + amb * occ) + M.E;
  col += SUNC * M.spec * fr * pow(max(dot(n, H), 0.0), M.gloss) * (M.gloss + 8.0) * 0.04 * dl * sh;
  vec3 rf = reflect(rd, n); vec3 env = rf.y > 0.0 ? sky(rf) : mix(vec3(0.2, 0.2, 0.13), HORIZON, exp(8.0 * rf.y));   // a glossy thing shows the sky, or the water and the ground
  col += env * M.spec * fr * occ * 0.9;
  return col;
}

void main(){
  vec2 pc = (gl_FragCoord.xy + uJit - 0.5 * uRes) / (0.5 * uRes.y);
  vec3 ro = uCam, rd = normalize(uCamM * vec3(pc * uTan, 1.0));
  bool act1 = lift(); int Q = int(uFitK.y * 2.0 + 0.5);
  vec2 g = ground(ro, rd);
  float tmax = min(g.x, 1600.0), t = act1 ? 60.0 : 700.0; vec2 h = vec2(1.0, 0.0); int N = 70 + 20 * Q; bool hit = false;
  for (int i = 0; i < 120; i++) { if (i >= N || t > tmax) break; h = map(ro + rd * t); if (h.x < 0.01 + 0.0006 * t && h.y > 0.5) { hit = true; break; } t += max(h.x, 0.02) * 0.92; }
  vec3 col; float depth;
  if (hit) {
    vec3 p = ro + rd * t, n = normalAt(p, 0.02 + 0.0005 * t);
    Mat M = matOf(h.y, p, n);
    float sh = shadow(p + n * 0.15, uSun, 260.0, 16 + 6 * Q), occ = ao(p, n);
    col = light(M, p, rd, sh, occ); depth = t;
  } else if (g.y > 0.5 && g.x < 1e8) {
    vec3 p = ro + rd * g.x; depth = g.x;
    if (g.y > 21.5 && g.y < 22.5) {
      // the water: murky olive, giving back the sky and whatever stands over it, the sun broken on it
      float far = 1.0 / (1.0 + g.x * (act1 ? 0.004 : 0.0)), tm = uTime; vec2 w = p.xz;
      vec2 e = vec2(0.6, 0.0);
      #define WH(q) (n2((q) * 0.011 + vec2(tm * 0.004, tm * 0.0017)) + 0.5 * n2((q) * 0.031 - vec2(tm * 0.006, -tm * 0.003)) + 0.22 * n2((q) * 0.083 + vec2(-tm * 0.011, tm * 0.008)))
      float h0 = WH(w); vec3 n = normalize(vec3(-(WH(w + e.xy) - h0) * 1.7 * far, 1.0, -(WH(w + e.yx) - h0) * 1.7 * far));
      float sh = shadow(p + vec3(0.0, 0.05, 0.0), uSun, 300.0, 12 + 4 * Q);
      vec3 body = vec3(0.115, 0.125, 0.05) * (SUNC * (0.2 + 0.25 * max(dot(n, uSun), 0.0)) * (0.35 + 0.65 * sh) + vec3(0.3, 0.38, 0.45));
      body *= 0.72 + 0.56 * n2(w * 0.003 + 4.0); body = mix(body, body * vec3(1.25, 1.12, 0.8), smoothstep(0.45, 0.75, n2(w * 0.0011 + 8.0)));                                                                  // silt, carried slowly
      vec3 rf = reflect(rd, n); rf.y = abs(rf.y) + 0.002; rf = normalize(rf);
      vec3 rc; { vec2 g2 = ground(p, rf); float tr = 0.5, tm2 = min(g2.x, 360.0); vec2 hr = vec2(1.0, 0.0); bool rh = false; int RN = act1 ? 18 + 8 * Q : 8;
        for (int i = 0; i < 46; i++) { if (i >= RN || tr > tm2) break; hr = map(p + rf * tr); if (hr.x < 0.05 + 0.002 * tr && hr.y > 0.5) { rh = true; break; } tr += max(hr.x, 0.05); }
        if (rh) { vec3 pr = p + rf * tr, nr = normalAt(pr, 0.06); Mat Mr = matOf(hr.y, pr, nr); rc = Mr.alb * (SUNC * max(dot(Mr.n, uSun), 0.0) * 0.8 + vec3(0.4, 0.5, 0.7)); rc = mix(rc, sky(rf) * 0.6, smoothstep(12.0, 70.0, tr)); }
        else if (g2.y > 0.5 && g2.x < 1e8) { vec3 pr = p + rf * g2.x; Mat Mr = groundMat(g2.y, pr, g2.y < 23.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0)); rc = Mr.alb * (SUNC * 0.5 + vec3(0.4, 0.5, 0.7)); }
        else { rc = sky(rf); vec4 fo = farOff(p, rf); if (fo.w < 1e8) rc = fo.rgb; } }
      float fr = 0.02 + 0.98 * pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
      col = mix(body, rc, fr);
      col += SUNC * 60.0 * pow(max(dot(rf, uSun), 0.0), 900.0) * sh;                                              // glitter
      col += SUNC * 0.05 * pow(max(dot(rf, uSun), 0.0), 24.0) * sh;
      // the steel's wet line, and a little foam where the water meets the hull, the wall and the pier
      float dq = map(p).x; col = mix(col, vec3(0.5, 0.52, 0.44), 0.35 * smoothstep(1.6, 0.2, dq) * (0.5 + 0.5 * n2(w * 0.12 + tm * 0.02)));
      col *= 1.0 - 0.25 * smoothstep(8.0, 0.0, min(p.x, p.z - BANK));
    } else {
      vec3 n = g.y < 21.5 ? vec3(0.0, 1.0, 0.0) : g.y < 23.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
      Mat M = groundMat(g.y, p, n);
      float sh = g.x > 1100.0 ? 1.0 : shadow(p + n * 0.1, uSun, 300.0, 14 + 6 * Q), occ = g.y < 21.5 ? clamp(0.45 + 0.2 * map(p + vec3(0.0, 1.5, 0.0)).x, 0.0, 1.0) : 0.8;
      col = light(M, p, rd, sh, occ);
    }
  } else { col = sky(rd); depth = 9000.0; }
  if (act1) {
    vec4 fo = farOff(ro, rd); if (fo.w < depth - 1.0) { col = fo.rgb; depth = fo.w; }
    float fog = depth > 8000.0 ? 0.0 : 1.0 - exp(-max(min(depth, 1500.0) - 420.0, 0.0) * 0.0005); col = mix(col, HORIZON * 0.95, fog * 0.7);   // wet Gulf air
    float sd = max(dot(rd, uSun), 0.0); col += vec3(1.0, 0.85, 0.6) * 0.1 * pow(sd, 4.0) * fog;
  }
  o = vec4(min(col, vec3(500.0)), min(depth, 1600.0) * 0.001);
}`;

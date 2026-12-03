// The indoor platform sets in XG graphics, for the 3D engine (engine.ts): the same arrangement as platform.ts (the place
// drawn in depth under Phaser's clear canvas, the play's plane z = 0 seen exactly as Phaser shows it), for the levels that
// happen inside a building. Each set is a program of its own (`platIndoor(set)`), so a shader carries only its own room.
//
// The shared indoor kit: the level's ground spans become the room's floor, running from the back wall to under the camera,
// with trenches where the play has gaps; the back wall with its windows and doors open onto the outside, where the planet's
// sky, cloud and air are the shared library's; a ceiling with trusses and lamps that light the room (each set's
// `plSetLamps`); boards, posters and screens from the atlas (a screen glows: `uSignB[i].w`). Sun and moon light reach in only
// through the openings (the room's shell casts the shadow). Each set adds its own things (`plSetSD`) and materials.
//
// Sets: 2 the Fisher & Paykel workshop at night (The Rocket Bike), 3 the Auckland production complex (Rosie the Robot),
// 4 the Long Beach headquarters at dawn (RKLB rings the bell), 5 Mount Wellington before dawn, the street to mission control
// (No Time Toulouse); 6 the factory bay of the Iridium video, seen by a still camera (the whiteboard: scenes/whiteboard3d.ts).
// Units: metres; x along the level, y up (the floor's top is 0.64; 0 in set 6), z towards the camera.
import { SCENE } from './shaders';

const COMMON = /* glsl */ `
uniform vec4 uGround[8];    // the ground: x0, x1, its top (x0 > x1: none); in order along x
uniform vec4 uPlats[12];    // platforms: x0, x1, top, thickness
uniform vec4 uFire[2];      // unused indoors
uniform vec4 uSignA[32];    // boards, panels, screens and lettering: where the face's middle is, how far off it lettering may land
uniform vec4 uSignB[32];    // half width, half height; 0 lettering, 1 a board on posts, 2 a panel, 3 a screen; how brightly it glows
uniform vec4 uSignUV[32];   // where each face is in the atlas: u0, v0, u1, v1 (v0 the top)
uniform sampler2D uSignT;
uniform vec4 uSignBox[2];   // the box the boards and panels stand in
uniform vec4 uPlatK;        // the level's length; the set; the atlas's width and height in texels
uniform vec4 uPipe;         // the droppers' x (1e6: none), the height their arms hang from
uniform vec4 uHero;
uniform vec4 uMoon;         // the Moon: where it is, and how bright its light is (0: none)
uniform sampler2D uPrevT; uniform mat3 uPrevCM; uniform vec3 uPrevEye; uniform float uPrevTan, uPrevOk;
uniform float uDbg;
bool dbg(float b){ return mod(floor(uDbg / b), 2.0) > 0.5; }
#define LW uPlatK.x
#define ZF 13.0             // how far towards the camera the floor runs: under the bottom of the picture
#define TF 3.6              // a trench's near lip: in front of it the floor is whole again

float plH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float plN(vec2 p){ return textureLod(uN2, p, 0.0).r; }
float plL(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float plLampK(){ return uPlatK.y < 2.5 ? 0.25 : uPlatK.y < 3.5 ? 0.6 : uPlatK.y < 4.5 ? 0.3 : 1.0; }   // how bright a fitting looks, for the set's exposure
/** How far x is from the nearest edge of a gap in the ground, and whether it is in one. */
vec2 plGap(float x){ float d = 1e9, in_ = 0.0; for (int i = 0; i < 7; i++) { vec4 g = uGround[i], nx = uGround[i + 1]; if (g.x > g.y || nx.x > nx.y) break; if (nx.x > g.y + 0.01) { d = min(d, min(abs(x - g.y), abs(x - nx.x))); if (x > g.y && x < nx.x) in_ = 1.0; } } return vec2(d, in_); }
vec3 plSunC(){ return sunT(0.02, uSun.y) * SUN; }
mat2 plRot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float plBrace(vec2 uv, float cell, float r){ vec2 l = mod(uv, cell) - 0.5 * cell; return min(abs(l.x - l.y), abs(l.x + l.y)) * 0.7071 - r; }
vec3 plSky(vec3 N){
  float k = N.y * 0.5 + 0.5, day = smoothstep(0.03, 0.45, uSun.y);
  vec3 up = mix(vec3(0.27, 0.27, 0.36), vec3(0.2, 0.31, 0.52), day), low = mix(vec3(0.11, 0.11, 0.08), vec3(0.11, 0.14, 0.08), day);
  return (mix(low, up, k) + vec3(0.10, 0.09, 0.12) * max(N.z, 0.0)) * SUN * 0.12 * gDay * mix(0.55, 1.0, day);
}
vec3 plSkyR(vec3 d){ vec3 up = vec3(0.0, 1.0, 0.0), L, T; d = normalize(d + up * max(0.03 - d.y, 0.0)); scatter(up * (RG + 0.002) + Cc, d, 1e9, 0.5, 3, L, T); return L; }

// each set provides these
void plSetGroups();
vec2 plSetSD(vec3 p, float best);
float plSetIndoors(vec3 p);
vec3 plSetLamps(vec3 p, vec3 N);
void plSetFloor(vec3 p, vec3 N, float n, inout vec3 alb, inout float rough, inout float spec, inout float gloss, inout vec3 emit);
void plSetMat(float m, vec3 p, vec3 N, float n, float n2, inout vec3 alb, inout float rough, inout float spec, inout float gloss, inout vec3 emit);
vec3 plSetOutside(vec3 p, vec3 rd, float t);
float plSetFar(vec3 ro, vec3 rd);   // where a ray meets the set's far skyline (hills, houses: flat cut-outs), 1e9 where it does not
vec3 plSetSky(vec3 rd);
vec3 plSetVol(vec3 ro, vec3 rd, float tHit);
float plSetTrench();                // how far back the trenches run (behind it the floor is whole); the back wall's z: all the way
vec3 plSetEnv(vec3 p, vec3 R);      // what a glossy surface indoors sees where the last frame has nothing: the set's fittings, windows, screens
vec4 plSetHaze();                   // the room's air: its colour, and how fast it thickens behind the play (0: none)
vec3 plSetGlassT(vec3 ro, vec3 rd, float tHit);   // how much of what lies beyond the set's glass comes through it (1: no glass)

const int NG = 12;
vec3 gC[NG], gH[NG]; int gMask = 0xfff; bool gCheap = false;
void plGroups(){
  gC[0] = vec3(0.5 * LW, 4.1, -1.05); gH[0] = vec3(0.5 * LW + 1.0, 7.5, 3.65); gC[1] = uSignBox[0].xyz; gH[1] = uSignBox[1].xyz;
  for (int k = 2; k < NG; k++) { gC[k] = vec3(0.0, -1e5, 0.0); gH[k] = vec3(0.0); }
  plSetGroups();
}
int plMask(vec3 ro, vec3 rd, float tMax, out float t0, out float t1){
  int m = 0; t0 = 1e9; t1 = -1.0; vec3 iv = 1.0 / rd;
  for (int k = 0; k < NG; k++) { vec3 ta = (gC[k] - gH[k] - ro) * iv, tb = (gC[k] + gH[k] - ro) * iv, tn = min(ta, tb), tf = max(ta, tb);
    float a = max(max(tn.x, tn.y), max(tn.z, 0.0)), b = min(min(min(tf.x, tf.y), tf.z), tMax);
    if (b > a) { m |= 1 << k; t0 = min(t0, a); t1 = max(t1, b); } }
  return m;
}
#define UN(dd, mm) { float d_ = (dd); if (d_ < r.x) r = vec2(d_, mm); }
#define UN2(v) { vec2 v_ = (v); if (v_.x < r.x) r = v_; }
#define NEAR(bb) float b_ = (bb); if (b_ > 0.6) { if (b_ < r.x) r = vec2(b_, -2.0); } else
/** The play: the floor (each ground span runs from the back of the room to under the camera, a trench between), the platforms; the boards; the set. */
vec2 plSD(vec3 p, float zw){
  vec2 r = vec2(1e9, 0.0);
  for (int i = 0; i < 8; i++) { vec4 g = uGround[i]; if (g.x > g.y) break;
    vec4 nx = uGround[min(i + 1, 7)]; float x0 = i == 0 ? -60.0 : g.x, x1 = (i == 7 || nx.x > nx.y) ? LW + 60.0 : g.y;
    UN(sdBox(p - vec3(0.5 * (x0 + x1), 0.5 * (g.z - 3.2), 0.5 * (ZF + zw)), vec3(0.5 * (x1 - x0), 0.5 * (g.z + 3.2), 0.5 * (ZF - zw))), 1.0)
    if (i < 7 && nx.x <= nx.y && nx.x > g.y + 0.01) { float gc = 0.5 * (g.y + nx.x), gw = 0.5 * (nx.x - g.y), gt = min(g.z, nx.z), tb = plSetTrench();
      UN(sdBox(p - vec3(gc, 0.5 * (gt - 3.2), 0.5 * (TF + ZF)), vec3(gw, 0.5 * (gt + 3.2), 0.5 * (ZF - TF))), 1.0)
      if (tb > zw + 0.01) UN(sdBox(p - vec3(gc, 0.5 * (gt - 3.2), 0.5 * (zw + tb)), vec3(gw, 0.5 * (gt + 3.2), 0.5 * (tb - zw))), 1.0) } }
  UN(sdBox(p - vec3(0.5 * LW, -2.6, 0.5 * (ZF + zw)), vec3(0.5 * LW + 60.0, 0.8, 0.5 * (ZF - zw))), 2.0)   // the trenches' bottom
  if ((gMask & 1) != 0) { NEAR(sdBox(p - gC[0], gH[0])) {
    for (int i = 0; i < 12; i++) { vec4 q = uPlats[i]; if (q.x > q.y) break;
      float cx = 0.5 * (q.x + q.y), hw = 0.5 * (q.y - q.x);
      UN(sdBox(p - vec3(cx, q.z - 0.5 * q.w, 0.0), vec3(hw, 0.5 * q.w, 1.1) - 0.02) - 0.02, 3.0)
      UN(sdBox(p - vec3(cx, q.z - 0.06, 1.12), vec3(hw, 0.06, 0.05)), 4.0)
      vec3 pp = vec3(abs(p.x - cx) - (hw - 0.18), p.y - 0.5 * (q.z - q.w + 0.64), p.z + 0.95);
      if (!gCheap) UN(sdBox(pp, vec3(0.06, 0.5 * (q.z - q.w - 0.64), 0.06)), 5.0) }
  } }
  if ((gMask & 2) != 0) { NEAR(sdBox(p - gC[1], gH[1])) for (int i = 0; i < 32; i++) { vec4 B = uSignB[i]; if (B.x <= 0.0 || B.z < 0.5) break;
    vec3 q = p - uSignA[i].xyz;
    { NEAR(sdBox(q - vec3(0.0, B.z < 1.5 ? -0.5 * uSignA[i].y : 0.0, 0.0), vec3(B.x + 0.3, (B.z < 1.5 ? 0.5 * uSignA[i].y : 0.0) + B.y + 0.3, 0.4))) {
      UN(sdBox(q, vec3(B.x + 0.05, B.y + 0.05, 0.03)) - 0.01, 9.0)
      if (B.z < 1.5) { float lo = 0.65 - uSignA[i].y, hi = -B.y; UN(sdBox(vec3(abs(q.x) - (B.x - 0.4), q.y - 0.5 * (lo + hi), q.z + 0.08), vec3(0.04, 0.5 * (hi - lo), 0.04)), 5.0) } } }
  } }
  vec2 s = plSetSD(p, r.x); if (s.x < r.x) r = s;
  return r;
}
float gZW = -14.0;
vec2 plMap(vec3 p){ return plSD(p, gZW); }
vec3 plNorm(vec3 p, float t){
  vec2 e = vec2(0.0015 + 0.0004 * t, -0.0015 - 0.0004 * t);
  return normalize(e.xyy * plMap(p + e.xyy).x + e.yyx * plMap(p + e.yyx).x + e.yxy * plMap(p + e.yxy).x + e.xxx * plMap(p + e.xxx).x);
}
float plAO(vec3 p, vec3 N){ gCheap = true; float o = 0.0, s = 1.0; for (int i = 1; i <= 4; i++) { float h = 0.12 * float(i * i); o += (h - plMap(p + N * h).x) * s; s *= 0.6; } gCheap = false; return clamp(1.0 - 0.9 * o, 0.2, 1.0); }
/** Light from a direction (the sun, the Moon) reaching a point: the room's shell and what stands cast soft shadows; openings let it in. */
float plVis(vec3 p, vec3 dir, float far){
  if (dbg(8.0)) return 1.0;
  float s = 1.0, t = 0.06, a0, a1; int keep = gMask; gMask = plMask(p, dir, far, a0, a1); gCheap = true;
  for (int i = 0; i < 28; i++) { vec3 q = p + dir * t; if (q.y > 40.0) break; float d = plMap(q).x; s = min(s, 6.0 * d / t); if (s < 0.02) break; t += clamp(d, 0.06, 6.0); if (t > far) break; }
  gMask = keep; gCheap = false; return clamp(s, 0.0, 1.0);
}
/** A board's face, a poster, a screen or lettering painted on what is there; a = how much of it shows; gGlow how brightly it glows. */
float gGlow = 0.0;
vec4 plLetters(vec3 p, vec3 N, float t){
  gGlow = 0.0; if (N.z < 0.35) return vec4(0.0);
  for (int i = 0; i < 32; i++) { vec4 B = uSignB[i]; if (B.x <= 0.0) break; vec4 A = uSignA[i];
    if (abs(p.z - A.z) > A.w) continue;
    vec2 d = (p.xy - A.xy) / B.xy; if (abs(d.x) > 1.0 || abs(d.y) > 1.0) continue;
    vec4 R = uSignUV[i]; vec2 uv = mix(R.xy, R.zw, vec2(d.x * 0.5 + 0.5, 0.5 - d.y * 0.5));
    float tpm = (R.z - R.x) * uPlatK.z / (2.0 * B.x), lod = log2(max(t * 2.0 * uTan / uRes.y * tpm / max(N.z, 0.3), 1.0));
    vec4 c = textureLod(uSignT, uv, lod); gGlow = B.w; return vec4(pow(c.rgb / max(c.a, 1e-3), vec3(2.2)), c.a); }
  return vec4(0.0);
}
vec4 plSSR(vec3 p, vec3 R, float jit){
  if (uPrevOk < 0.5) return vec4(0.0);
  float t = 0.3 + 0.5 * jit, asp = uRes.x / uRes.y;
  for (int i = 0; i < 18; i++) {
    vec3 x = p + R * t, v = x - uPrevEye, l = v * uPrevCM; if (l.z < 0.3) return vec4(0.0);
    vec2 uv = l.xy / (l.z * uPrevTan * vec2(asp, 1.0)) * 0.5 + 0.5; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
    vec4 sp = textureLod(uPrevT, uv, 0.0); float sd = sp.a < 0.0 ? -sp.a : sp.a >= 2950.0 ? 1e9 : sp.a * 1000.0, vd = length(v);
    if (vd > sd + 0.05 && vd < sd + max(1.0, t * 0.12)) {           // a hit: home in on it between the last two steps
      float ta = t - (0.3 + (t - 0.3) * 0.18 / 1.18), tb = t;
      for (int k = 0; k < 3; k++) { float tm = 0.5 * (ta + tb); vec3 xm = p + R * tm, vm = xm - uPrevEye, lm = vm * uPrevCM; vec2 um = lm.xy / (max(lm.z, 0.3) * uPrevTan * vec2(asp, 1.0)) * 0.5 + 0.5;
        vec4 sm = textureLod(uPrevT, um, 0.0); float dm = sm.a < 0.0 ? -sm.a : sm.a >= 2950.0 ? 1e9 : sm.a * 1000.0; if (length(vm) > dm + 0.05) { tb = tm; uv = um; sp = sm; } else ta = tm; }
      return vec4(sp.rgb, smoothstep(0.0, 0.08, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y))) * clamp(1.0 - tb / 40.0, 0.0, 1.0)); }
    t += 0.3 + t * 0.18; if (t > 90.0) break;
  }
  return vec4(0.0);
}
/** A lamp's light on a surface: a point light, pointing down (dir) or every way, falling off with distance. */
vec3 plLamp(vec3 p, vec3 N, vec3 at, vec3 col, float fall, float down){
  vec3 l = at - p; float d2 = dot(l, l); vec3 ln = l * inversesqrt(d2);
  float sp = mix(1.0, 0.25 + 0.75 * max(-ln.y, 0.0), down);
  return col * sp * (max(dot(N, ln), 0.0) * 0.85 + 0.15) / (1.0 + d2 * fall);
}
/** A soft glow in the air round a lamp, for the cones under fittings: a few points down from it. */
float plCone(vec3 ro, vec3 rd, float tHit, vec3 a, vec3 dir, float len){
  float L = 0.0; vec3 mc = a + dir * len * 0.5, om = ro + rd * dot(mc - ro, rd) - mc; if (dot(om, om) > (0.6 * len + 1.0) * (0.6 * len + 1.0)) return 0.0;
  for (int k = 0; k < 5; k++) { float f = (float(k) + 0.5) / 5.0; vec3 x = a + dir * len * f; float tc = dot(x - ro, rd); if (tc < 0.0 || tc > tHit) continue; vec3 o = ro + rd * tc - x; float w = 0.15 + 0.8 * f; L += exp(-dot(o, o) / (w * w)) * w * (1.0 - f); }
  return L;
}

bool gClean = false;   // a set's material may say its surface is kept clean (the whiteboard's face): no dirt in the corners, no streaks
vec3 plShade(vec3 p, vec3 rd, float m, float t){
  gClean = false; vec3 N = plNorm(p, t), V = -rd; float n = textureLod(uN3, p * 0.31, 0.0).r, n2 = textureLod(uN3, p * 1.7 + 0.4, 0.0).g;
  float ao = 1.0, aoW = 1.0;
  vec3 alb = vec3(0.5), emit = vec3(0.0); float rough = 0.6, spec = 0.3, gloss = 0.0;
  if (m < 1.5) { alb = vec3(0.3); rough = 0.5; spec = 0.4; plSetFloor(p, N, n, alb, rough, spec, gloss, emit);
    vec2 gp = plGap(p.x); float tb = plSetTrench();
    if (N.y > 0.5) {
      gloss *= 0.5 + 0.7 * textureLod(uN2, p.xz / 4.0, 0.0).r; rough += 0.15 * textureLod(uN2, p.xz / 4.0 + 0.5, 0.0).g;   // the floor's shine, uneven
      float lip = gp.x < 0.4 && p.z < TF && p.z > tb ? gp.x : gp.y > 0.5 && p.z > TF ? p.z - TF : 1e9;   // a trench's edges: a steel angle, a hazard band behind it
      if (lip < 0.12) { alb = vec3(0.4, 0.42, 0.44) * (0.8 + 0.3 * n); rough = 0.3; spec = 0.8; gloss = 0.3; emit = vec3(0.0); }
      else if (lip < 0.37) alb = mix(alb, step(0.5, fract((p.x + p.z) / 0.5)) > 0.5 ? vec3(0.6, 0.47, 0.04) : vec3(0.02), 0.9);
      gCheap = true; float o = 0.0; for (int i = 0; i < 3; i++) { float h = i == 0 ? 0.8 : i == 1 ? 1.6 : 3.0; o += max(h - plMap(p + N * h).x, 0.0) / h; } gCheap = false; aoW = clamp(1.0 - 0.35 * o, 0.35, 1.0);   // what stands near shades the floor
    } else if (p.y < 0.6) alb *= mix(0.5, 1.0, smoothstep(-1.8, 0.6, p.y)) * (1.0 - 0.25 * step(0.92, fract(p.y / 0.6)));   // a trench's walls: formwork lines, damp lower down
  }
  else if (m < 2.5) { alb = vec3(0.07, 0.07, 0.075) * (0.7 + 0.6 * n); rough = 0.15; spec = 0.5; gloss = 0.45; }   // a trench's floor, wet
  else if (m < 3.5) { alb = vec3(0.17, 0.18, 0.2) * (0.8 + 0.4 * n); if (N.y > 0.5) alb *= 0.45 + 0.55 * step(0.32, fract(p.x / 0.16)); rough = 0.45; spec = 0.6; }   // grating
  else if (m < 4.5) { alb = vec3(0.7, 0.5, 0.04); if (n2 > 0.7) alb = vec3(0.25, 0.25, 0.27); rough = 0.5; spec = 0.4; }   // safety yellow, chipped
  else if (m < 5.5) { alb = vec3(0.3, 0.32, 0.35) * (0.8 + 0.4 * n); rough = 0.4; spec = 0.6; }                  // steel
  else if (m < 6.5) { alb = vec3(0.7, 0.7, 0.68) * (0.92 + 0.1 * n); rough = 0.45; spec = 0.4; }                 // white paint
  else if (m < 7.5) { alb = vec3(0.03, 0.032, 0.036) * (0.8 + 0.4 * n); rough = 0.4; spec = 0.5; }              // black paint
  else if (m < 8.5) { alb = vec3(0.55, 0.53, 0.5) * (0.85 + 0.25 * n); alb *= 0.8 + 0.2 * step(0.5, fract(p.y * 9.0)); rough = 0.25; spec = 1.0; gloss = 0.6; }   // engine steel
  else if (m < 9.5) { alb = vec3(0.6); rough = 0.6; spec = 0.25; }
  else if (m < 10.5) { alb = vec3(0.5, 0.04, 0.03); rough = 0.4; spec = 0.5; }                                  // red paint
  else if (m < 11.5) { alb = vec3(0.05, 0.12, 0.3) * (0.85 + 0.3 * n); if (n2 > 0.72) alb = vec3(0.2, 0.2, 0.21); alb *= 0.75 + 0.25 * smoothstep(0.64, 2.0, p.y); rough = 0.45; spec = 0.4; }   // blue paint, chipped, oily low down
  else if (m < 12.5) { alb = vec3(0.12, 0.26, 0.16) * (0.85 + 0.3 * n); if (n2 > 0.72) alb = vec3(0.2, 0.2, 0.21); alb *= 0.75 + 0.25 * smoothstep(0.64, 2.0, p.y); rough = 0.45; spec = 0.4; }   // machine green
  else if (m < 13.5) { alb = vec3(0.66, 0.5, 0.04); rough = 0.45; spec = 0.4; }                                 // machine yellow
  else if (m < 14.5) { float la = step(0.5, fract((p.x * 0.7 + p.y + p.z * 0.7) * 1.5)); alb = vec3(0.025, 0.026, 0.03) * (0.85 + 0.3 * n2); rough = mix(0.2, 0.35, la); spec = 0.9; gloss = 0.7; }   // carbon
  else if (m < 15.5) { alb = vec3(0.02, 0.025, 0.03); rough = 0.05; spec = 1.0; gloss = 0.9; }                  // glass, dark
  else if (m < 16.5) { alb = vec3(0.3, 0.19, 0.1) * (0.75 + 0.5 * plN(vec2(p.x * 2.0 + p.z, p.y * 0.3))); rough = 0.7; spec = 0.15; }   // wood
  else if (m < 19.5) { alb = vec3(0.025, 0.026, 0.03) * (0.8 + 0.4 * n); rough = 0.6; spec = 0.3; }             // dark cladding, the ceiling
  else if (m < 20.5) return vec3(1.0, 0.06, 0.03) * SUN * 1.2;                                                   // red light
  else if (m < 21.5) return vec3(0.9, 1.0, 0.92) * SUN * 1.6 * plLampK();                                       // a fluorescent tube
  else if (m < 22.5) return vec3(1.0, 0.98, 0.94) * SUN * 1.4 * plLampK();                                       // an LED panel
  else if (m < 23.5) return vec3(1.0, 0.82, 0.6) * SUN * 1.4 * plLampK();                                        // a warm lamp
  else if (m < 24.5) return vec3(0.3, 1.0, 0.45) * SUN * 0.4;                                                    // a green screen
  else if (m < 25.5) { alb = vec3(0.02); rough = 0.8; spec = 0.2; }                                             // rubber
  else if (m < 26.5) { alb = vec3(0.42, 0.44, 0.46) * (0.8 + 0.3 * n); rough = 0.35; spec = 0.7; gloss = 0.3; }   // galvanised
  else if (m < 27.5) { alb = vec3(0.42, 0.3, 0.17) * (0.8 + 0.3 * n); rough = 0.8; spec = 0.1; }                // a crate
  else if (m < 28.5) { alb = vec3(0.82, 0.82, 0.8); rough = 0.3; spec = 0.4; }                                  // seamless white
  else if (m < 29.5) return vec3(1.0, 0.45, 0.12) * SUN * 1.2;                                                   // an oven's glow
  else if (m < 30.5) return vec3(1.0, 0.7, 0.35) * SUN * 1.6;                                                    // a sodium street lamp
  else plSetMat(m, p, N, n, n2, alb, rough, spec, gloss, emit);
  if (!gClean) ao = plAO(p, N);   // a surface kept clean is also flat and open: no occlusion to work out
  // wear: dirt in the corners, streaks down what stands, a stained skirt at the floor
  if (!gClean) { alb *= mix(vec3(0.55, 0.5, 0.45), vec3(1.0), ao);
  if (abs(N.y) < 0.5 && m > 2.5) alb *= 0.88 + 0.12 * plN(vec2(dot(p.xz, vec2(1.3, 0.9)) * 0.35, p.y * 0.08)); }
  rough *= 0.75 + 0.5 * n;
  vec4 lt = plLetters(p, N, t); alb = mix(alb, lt.rgb, lt.a); if (lt.a > 0.5) { rough = 0.6; spec = 0.2; gloss = gGlow > 0.0 ? 0.3 : 0.0; }
  emit += lt.rgb * lt.a * gGlow * SUN;
  float ins = plSetIndoors(p);
  float sh = uSun.y > -0.05 ? plVis(p + N * 0.04, uSun, 60.0) : 0.0;
  float shm = uMoon.w > 0.0 ? plVis(p + N * 0.04, uMoon.xyz, 60.0) : 0.0;
  vec3 sc = plSunC(); float nl = max(dot(N, uSun), 0.0), nv = max(dot(N, V), 0.03); vec3 H = normalize(uSun + V);
  vec3 E = sc * nl * sh + plSky(N) * ao * mix(4.4, 0.7, ins) + vec3(0.55, 0.65, 1.0) * uMoon.w * SUN * max(dot(N, uMoon.xyz), 0.0) * shm + plSetLamps(p, N) * ao * aoW;
  vec3 col = alb / PI * E;
  col += spec * (0.04 + 0.96 * pow(1.0 - max(dot(H, V), 0.0), 5.0)) * min(ggx(max(dot(N, H), 0.0), max(rough, 0.06)), 30.0) * 0.25 / max(nv, 0.3) * nl * sh * sc;
  if (lt.a > 0.5) col = max(col, alb / PI * SUN * 0.06);                     // a board stays legible
  if (m > 3.5 && m < 4.5) col = max(col, alb / PI * SUN * 0.035); else if (m > 2.5 && m < 3.5 && N.y > 0.5) col = max(col, alb / PI * SUN * 0.0175);   // and so do the platforms
  if (gloss > 0.0) {                                                          // what a glossy surface sees: the last frame, else the sky (dim indoors)
    vec3 R = reflect(rd, N); float F = (0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0)) * gloss;
    vec3 env = ins > 0.5 ? plSetEnv(p, R) : plSkyR(R);
    vec4 rs = plSSR(p, R, ign(gl_FragCoord.xy + 5.0, uFrame)); env = mix(env, rs.rgb, rs.a);
    col += env * F * ao;
  }
  return col + emit;
}
`;

const MAIN = /* glsl */ `
void main(){
  Rc = RG + uAlt; Cc = vec3(0.0, -Rc, 0.0); gDay = smoothstep(-0.14, 0.04, uSun.y) * 0.985 + 0.015;
  vec2 pc = (gl_FragCoord.xy + uJit - 0.5 * uRes) / (0.5 * uRes.y);
  vec3 rd = normalize(uCamM * vec3(pc * uTan, 1.0)), ro = uCam;
  float jit = ign(gl_FragCoord.xy, uFrame), jit2 = ign(gl_FragCoord.yx + 17.0, uFrame);
  gZW = ZW;
  // ---- outside: the ground beyond the building, met as a plane; then the room and what stands, marched where a ray can meet it
  float tG = rd.y < -1e-4 ? ro.y / -rd.y : 1e9;
  if (ro.z + rd.z * tG > ZW - 0.9) tG = 1e9;     // the outside ground is outside: in the room the floor and its trenches are the set's
  tG = min(tG, plSetFar(ro, rd));
  float tO = 1e9, mO = 0.0;
  plGroups();
  { float t0, t1; gMask = plMask(ro, rd, min(tG, 900.0), t0, t1); float t = max((ro.z - ZF) / max(-rd.z, 1e-4), 0.0);
    if (!dbg(4.0)) for (int i = 0; i < 160; i++) { vec2 d = plMap(ro + rd * t); if (d.x < 0.0009 * t + 0.0008) { tO = t; mO = d.y; break; } t += d.x * 0.92; if (t > min(tG, 900.0)) break; } }
  float tHit = min(tG, tO);
  vec3 col; float depth;
#ifdef SHADE_ALL
  gMask = 0xfff;   // what a point's shading looks round at (its occlusion) is everything near it, not only what the camera's ray passed: else, where the camera moves along the hall, the floor round a group shows a hard edge where the group's box stops
#endif
  if (tHit > 1e8) { col = plSetSky(rd); float sd = dot(rd, uSun); col += vec3(1.0, 0.96, 0.9) * SUN * 220.0 * smoothstep(0.99994, 0.99998, sd); depth = 3000.0; }
  else { vec3 p = ro + rd * tHit; col = tO < tG ? plShade(p, rd, mO, tHit) : plSetOutside(p, rd, tHit); depth = -min(tHit, 2900.0); }
  // ---- clouds and the air: outside, as the library has them; inside, a little haze
  float tKm = min(tHit, 3e6) * 0.001, ins = tHit < 1e8 ? plSetIndoors(ro + rd * tHit) : 0.0;
  float tC = tKm; vec4 cl = vec4(0.0, 0.0, 0.0, 1.0); if (!dbg(1.0) && ins < 0.5) cl = clouds(rd, tHit > 1e8 ? 1e9 : tKm, jit, tC);
  col = col * cl.a + cl.rgb;
  float tEnd = tHit > 1e8 ? (cl.a > 0.97 ? 1e9 : tC) : tKm;
  if (!(tEnd > 1e-5 && tEnd < 1e10)) tEnd = 1e-3;
  if (tHit > 1e8 && cl.a < 0.5) depth = min(tC, 2900.0);
  vec3 L = vec3(0.0), Tr = vec3(1.0); if (!dbg(32.0) && ins < 0.5) scatter(vec3(0.0), rd, tEnd, jit2, uAtmN, L, Tr);
  if (!(L.r + L.g + L.b < 1e6 && Tr.r + Tr.g + Tr.b < 4.0)) { L = vec3(0.0); Tr = vec3(1.0); }
  col = col * Tr + L;
  { float mu = dot(rd, uSun), yk = max(rd.y, 0.0004), HZ = 7.0, HS = 0.8;
    float tH = min(tEnd, 60.0), hs = yk * tH / HS, od = tH / HZ * (hs > 1e-4 ? (1.0 - exp(-hs)) / hs : 1.0), hz = (1.0 - exp(-od)) * (1.0 - ins);
    vec3 hc = skyAt(vec3(0.0, 1.0, 0.0), normalize(vec3(rd.x, max(rd.y, 0.0) * 0.15 + 0.012, rd.z))) * 1.04 + plSunC() * 0.03 * hg(mu, 0.75);
    col = mix(col, hc, hz); }
  col *= plSetGlassT(ro, rd, tHit);                                            // what is beyond the glass, through it
  col += plSetVol(ro, rd, tHit);
  { vec4 hz = plSetHaze(); if (hz.w > 0.0 && tHit < 1e8) col = mix(col, hz.rgb, (1.0 - exp(-max(tHit - 29.0, 0.0) * hz.w)) * ins); }   // the room's air, between the play and the back
  o = vec4(min(col, vec3(30000.0)), depth);
}`;

// ---------------------------------------------------------------- 2: the Fisher & Paykel workshop, Dunedin, twenty to midnight, 1999
const WORKSHOP = /* glsl */ `
#define ZW -14.0
#define HC 11.6
void plSetGroups(){
  gC[2] = vec3(20.5, 4.6, -5.0); gH[2] = vec3(3.4, 4.2, 2.0);      // the press
  gC[3] = vec3(29.0, 1.9, -6.6); gH[3] = vec3(4.6, 1.6, 2.6);      // the lathe and the die blocks
  gC[4] = vec3(44.0, 4.4, -4.6); gH[4] = vec3(9.5, 4.0, 1.6);      // the DishDrawer line, its hoist and its controller
  gC[5] = vec3(57.5, 2.2, -8.0); gH[5] = vec3(6.0, 2.2, 5.2);      // the design corner: drafting table, CAD screen, telescope
  gC[6] = vec3(70.0, 1.6, -7.0); gH[6] = vec3(6.5, 1.6, 4.5);      // the propellant corner and the bike
  gC[7] = vec3(45.0, 6.0, -42.0); gH[7] = vec3(50.0, 7.0, 26.0);   // Princes St, out through the door and the windows
  gC[9] = vec3(44.0, 0.9, -11.5); gH[9] = vec3(8.6, 0.9, 0.45);    // a row of appliance carcasses waiting for the line
  gC[10] = vec3(39.0, 0.75, 8.0); gH[10] = vec3(28.0, 0.75, 1.0);  // near the camera: drums, a pallet, a trolley jack
  gC[8] = vec3(3.5, 1.6, -12.6); gH[8] = vec3(4.0, 1.6, 1.2);      // lockers and a bench by the time clock
}
float plSetIndoors(vec3 p){ return p.z > ZW - 0.2 ? 1.0 : 0.0; }
vec2 plSetSD(vec3 p, float best){
  vec2 r = vec2(best, -1.0);
  // the back wall, painted brick, with three windows and the door to Princes St; their frames
  { float wall = sdBox(p - vec3(0.5 * LW, 6.0, ZW - 0.4), vec3(0.5 * LW + 60.0, 6.6, 0.4));
    wall = max(wall, -sdBox(p - vec3(6.0, 5.6, ZW - 0.4), vec3(2.6, 1.7, 0.6))); wall = max(wall, -sdBox(p - vec3(43.0, 5.8, ZW - 0.4), vec3(2.8, 1.6, 0.6)));
    wall = max(wall, -sdBox(p - vec3(61.0, 5.6, ZW - 0.4), vec3(2.2, 1.8, 0.6))); wall = max(wall, -sdBox(p - vec3(79.0, 2.8, ZW - 0.4), vec3(1.5, 2.2, 0.6)));
    UN(wall, 40.0)
    if (abs(p.z - ZW) < 0.5 && !gCheap) for (int k = 0; k < 4; k++) { vec4 W = k == 0 ? vec4(6.0, 5.6, 2.6, 1.7) : k == 1 ? vec4(43.0, 5.8, 2.8, 1.6) : k == 2 ? vec4(61.0, 5.6, 2.2, 1.8) : vec4(79.0, 2.8, 1.5, 2.2);
      vec3 q = p - vec3(W.x, W.y, ZW - 0.08); float fr = max(sdBox(q, vec3(W.z + 0.12, W.w + 0.12, 0.06)), -sdBox(q, vec3(W.z, W.w, 0.2)));
      if (k < 3) fr = min(fr, max(min(abs(mod(q.x, 0.65) - 0.325), abs(mod(q.y, 0.55) - 0.275)) - 0.02, sdBox(q, vec3(W.z, W.w, 0.04)))); UN(fr, 5.0) } }
  // the ceiling, trusses every six metres, a duct, a cable tray, the rail the welding arms hang from, fluorescent fittings
  UN(sdBox(p - vec3(0.5 * LW, HC + 0.3, 0.0), vec3(0.5 * LW + 60.0, 0.3, 15.0)), 19.0)
  if (p.y > HC - 2.5) { float tx = mod(p.x, 6.0) - 3.0, yb = HC - 1.3;
    UN(sdBox(vec3(tx, p.y - yb, p.z + 0.5), vec3(0.07, 0.07, 14.0)), 5.0)
    if (!gCheap) UN(max(plBrace(vec2(p.z, p.y - yb), 1.3, 0.04), max(abs(tx) - 0.04, max(abs(p.y - yb - 0.65) - 0.65, abs(p.z + 0.5) - 14.0))), 5.0)
    UN(max(length(p.yz - vec2(HC - 1.9, -10.8)) - 0.45, abs(p.x - 0.5 * LW) - 0.5 * LW - 60.0), 26.0)
    if (!gCheap) UN(sdBox(p - vec3(0.5 * LW, HC - 2.2, -12.6), vec3(0.5 * LW + 60.0, 0.04, 0.25)), 5.0) }
  UN(sdBox(p - vec3(0.5 * LW, 10.86, -0.6), vec3(0.5 * LW + 60.0, 0.12, 0.1)), 5.0)
  { NEAR(abs(p.y - 9.8) - 0.55) { float lx = (floor(p.x / 6.0) + 0.5) * 6.0;
    for (int k = 0; k < 2; k++) { vec3 q = p - vec3(lx, 9.3, k == 0 ? -3.0 : -9.0); UN(sdBox(vec3(q.x, q.y, abs(q.z) - 0.06), vec3(0.75, 0.03, 0.03)), 21.0) UN(sdBox(q - vec3(0.0, 0.08, 0.0), vec3(0.82, 0.03, 0.2)), 6.0)
      if (!gCheap) UN(sdSeg(vec3(abs(q.x) - 0.6, q.y, q.z), vec3(0.0, 0.1, 0.0), vec3(0.0, 1.0, 0.0)) - 0.01, 5.0) } } }
  // ---- the tool-and-die bay: a press, blue, ram and die between its columns; a lathe; the die blocks
  if ((gMask & 4) != 0) { NEAR(sdBox(p - gC[2], gH[2])) {
    vec3 q = p - vec3(20.5, 0.64, -5.0);
    UN(sdBox(q - vec3(0.0, 0.6, 0.0), vec3(2.6, 0.6, 1.4)), 11.0)
    UN(sdBox(vec3(abs(q.x) - 1.9, q.y - 4.0, q.z), vec3(0.45, 2.8, 0.9)), 11.0)
    UN(sdBox(q - vec3(0.0, 7.2, 0.0), vec3(2.6, 0.7, 1.2)), 11.0)
    UN(sdBox(q - vec3(0.0, 4.7, 0.0), vec3(1.3, 0.55, 0.75)), 5.0) UN(sdBox(q - vec3(0.0, 1.55, 0.0), vec3(1.5, 0.35, 0.95)), 5.0)
    UN(sdBox(q - vec3(0.0, 3.6, 0.0), vec3(0.9, 0.5, 0.6)), 26.0) UN(sdBox(q - vec3(0.0, 2.25, 0.0), vec3(0.9, 0.35, 0.6)), 26.0)
    UN(sdBox(q - vec3(2.65, 3.2, 0.95), vec3(0.25, 0.4, 0.08)), 7.0)
    UN(sdCyl(vec3(q.x + 2.6, q.z - 1.1, q.y - 6.4), 0.9, 0.08), 7.0) UN(sdCyl(vec3(q.x + 2.6, q.z - 1.1, q.y - 6.4), 0.16, 0.16), 26.0)
    UN(sdCyl(vec3(abs(q.x) - 1.3, q.y - 4.2, q.z - 0.85), 0.07, 3.0), 26.0)
  } }
  if ((gMask & 8) != 0) { NEAR(sdBox(p - gC[3], gH[3])) {
    vec3 q = p - vec3(30.0, 0.64, -5.6);
    UN(sdBox(q - vec3(0.0, 1.45, 0.0), vec3(3.0, 0.22, 0.42)), 12.0)
    UN(sdBox(vec3(abs(q.x) - 2.55, q.y - 0.7, q.z), vec3(0.5, 0.7, 0.45)), 12.0)
    UN(sdBox(q - vec3(-2.4, 2.15, 0.0), vec3(0.6, 0.5, 0.45)), 12.0) UN(sdBox(q - vec3(2.3, 1.95, 0.0), vec3(0.35, 0.3, 0.3)), 12.0)
    UN(max(length(q.yz - vec2(2.15, 0.0)) - 0.32, abs(q.x + 1.65) - 0.15), 5.0) UN(max(length(q.yz - vec2(2.15, 0.0)) - 0.06, abs(q.x - 0.2) - 1.8), 26.0)
    if (!gCheap) for (int k = 0; k < 3; k++) { vec2 hc = k == 0 ? vec2(-2.4, 1.9) : k == 1 ? vec2(-0.8, 1.25) : vec2(0.6, 1.25); UN(length(vec2(length(q.xy - hc) - 0.14, q.z - 0.5)) - 0.018, 26.0) }
    UN(sdBox(q - vec3(0.0, 0.9, 0.0), vec3(2.9, 0.05, 0.5)), 26.0)
    vec3 d = p - vec3(26.0, 0.64, -9.5); UN(sdBox(d - vec3(0.0, 0.08, 0.0), vec3(1.0, 0.08, 0.8)), 16.0)
    UN(sdBox(vec3(abs(d.x) - 0.45, d.y - 0.45, d.z), vec3(0.35, 0.3, 0.32)), 5.0) UN(sdBox(d - vec3(0.0, 0.95, 0.0), vec3(0.3, 0.2, 0.3)), 5.0)
  } }
  // ---- the DishDrawer line: a roller conveyor, drawers and an oven on it, a hoist overhead with a drawer on its hook, the line's controller
  if ((gMask & 16) != 0) { NEAR(sdBox(p - gC[4], gH[4])) {
    vec3 q = p - vec3(44.0, 0.64, -4.6);
    UN(sdBox(vec3(q.x, q.y - 1.0, abs(q.z) - 0.62), vec3(8.0, 0.08, 0.05)), 5.0)
    if (!gCheap) UN(max(length(vec2(mod(q.x, 0.3) - 0.15, q.y - 1.0)) - 0.05, max(abs(q.z) - 0.6, abs(q.x) - 8.0)), 26.0)
    UN(sdBox(vec3(mod(q.x + 1.0, 2.0) - 1.0, q.y - 0.5, abs(q.z) - 0.55), vec3(0.05, 0.5, 0.05)) + step(8.0, abs(q.x)) * 9.0, 5.0)
    for (int k = 0; k < 3; k++) { float x = -6.0 + 3.6 * float(k); UN(sdBox(q - vec3(x, 1.43, 0.0), vec3(0.6, 0.33, 0.52)) - 0.02, 6.0) UN(sdBox(q - vec3(x, 1.5, 0.55), vec3(0.4, 0.03, 0.03)), 26.0) }
    UN(sdBox(q - vec3(5.0, 1.8, 0.0), vec3(0.7, 0.7, 0.58)) - 0.02, 6.0) UN(sdBox(q - vec3(5.0, 1.75, 0.58), vec3(0.5, 0.45, 0.02)), 29.0)
    UN(sdBox(q - vec3(0.0, 7.2, 0.0), vec3(8.5, 0.12, 0.18)), 13.0) UN(sdBox(q - vec3(-1.0, 6.9, 0.0), vec3(0.35, 0.2, 0.3)), 13.0)
    UN(sdSeg(q, vec3(-1.0, 6.7, 0.0), vec3(-1.0, 5.2, 0.0)) - 0.02, 26.0) UN(sdBox(q - vec3(-1.0, 4.85, 0.0), vec3(0.6, 0.33, 0.52)) - 0.02, 6.0)
    UN(sdBox(q - vec3(8.6, 1.0, -0.4), vec3(0.45, 1.0, 0.3)), 6.0)
  } }
  // ---- the design corner: a drafting table with the bike on blueprint, the CAD screen, a telescope at the window
  if ((gMask & 32) != 0) { NEAR(sdBox(p - gC[5], gH[5])) {
    vec3 q = p - vec3(57.0, 0.64, -6.5); vec3 b = q - vec3(0.0, 1.55, 0.0); b.yz = plRot(0.45) * b.yz;
    UN(sdBox(b, vec3(1.1, 0.03, 0.75)), 16.0) UN(sdBox(vec3(abs(q.x) - 0.95, q.y - 0.75, q.z), vec3(0.05, 0.75, 0.05)), 5.0)
    vec3 c = p - vec3(54.2, 0.64, -6.8); UN(sdBox(c - vec3(0.0, 0.5, 0.0), vec3(0.8, 0.5, 0.5)), 16.0) UN(sdBox(c - vec3(0.0, 1.38, -0.05), vec3(0.4, 0.36, 0.38)) - 0.03, 6.0)
    vec3 tq = p - vec3(61.5, 0.64, -10.5); UN(sdSeg(tq, vec3(0.0, 2.0, 0.0), vec3(-0.5, 2.9, -2.4)) - 0.12, 7.0)
    for (int k = 0; k < 3; k++) { float a = float(k) * 2.094; UN(sdSeg(tq, vec3(0.0, 1.9, 0.0), vec3(cos(a) * 0.55, 0.0, sin(a) * 0.55)) - 0.025, 5.0) }
  } }
  // ---- the propellant corner: peroxide drums, glassware, a scorch on the wall; the rocket bike on its stand
  if ((gMask & 64) != 0) { NEAR(sdBox(p - gC[6], gH[6])) {
    for (int k = 0; k < 3; k++) UN(sdCyl(p - vec3(65.4 + 0.7 * float(k), 1.09, -10.2), 0.3, 0.45), 11.0)
    vec3 tb = p - vec3(68.8, 0.64, -10.6); UN(sdBox(tb - vec3(0.0, 0.9, 0.0), vec3(1.2, 0.04, 0.5)), 16.0) UN(sdBox(vec3(abs(tb.x) - 1.1, tb.y - 0.45, abs(tb.z) - 0.42), vec3(0.04, 0.45, 0.04)), 5.0)
    for (int k = 0; k < 3; k++) UN(length(tb - vec3(-0.6 + 0.6 * float(k), 1.12, 0.0)) - 0.16, 15.0)
    vec3 bq = p - vec3(73.0, 0.64, -4.0);                                       // the bike: two wheels, a yellow frame, the peroxide tank along it, a nozzle at the back
    for (int k = 0; k < 2; k++) { vec3 w = bq - vec3(k == 0 ? -0.55 : 0.55, 0.33, 0.0); UN(length(vec2(length(w.xy) - 0.3, w.z)) - 0.03, 25.0) }
    UN(min(min(sdSeg(bq, vec3(-0.55, 0.33, 0.0), vec3(0.0, 0.75, 0.0)), sdSeg(bq, vec3(0.0, 0.75, 0.0), vec3(0.55, 0.33, 0.0))), min(sdSeg(bq, vec3(0.0, 0.75, 0.0), vec3(0.45, 0.95, 0.0)), sdSeg(bq, vec3(-0.15, 0.85, 0.0), vec3(-0.25, 0.95, 0.0)))) - 0.025, 13.0)
    UN(sdSeg(bq, vec3(-0.45, 0.62, 0.0), vec3(0.4, 0.62, 0.0)) - 0.1, 26.0) UN(sdCone(vec3(bq.y - 0.62, bq.x + 0.62, bq.z), 0.12, 0.05, 0.1), 26.0)
  } }
  // ---- Princes St, out through the door: buildings opposite with lit windows, street lamps, a parked car
  if ((gMask & 128) != 0) { NEAR(sdBox(p - gC[7], gH[7])) {
    vec3 q = p - vec3(80.0, 0.0, -44.0); float bx = mod(q.x, 9.0) - 4.5, id = floor(q.x / 9.0), bh = 6.0 + 6.0 * plH(vec2(id, 2.0));
    UN(sdBox(vec3(bx, q.y - 0.5 * bh, q.z), vec3(4.3, 0.5 * bh, 5.0)), 41.0)
    vec3 l = p - vec3(72.0 + 12.0 * floor((p.x - 66.0) / 12.0 + 0.5) - 0.0, 0.0, -24.0); UN(max(length(l.xz) - 0.09, abs(l.y - 3.0) - 3.0), 5.0) UN(sdBox(l - vec3(0.4, 6.0, 0.0), vec3(0.45, 0.07, 0.15)), 30.0)
    vec3 c = p - vec3(84.0, 0.0, -27.5); UN(sdBox(c - vec3(0.0, 0.6, 0.0), vec3(2.0, 0.4, 0.85)) - 0.12, 10.0) UN(sdBox(c - vec3(-0.2, 1.15, 0.0), vec3(1.0, 0.3, 0.8)) - 0.1, 15.0)
  } }
  if ((gMask & 512) != 0) { NEAR(sdBox(p - gC[9], gH[9])) {
    float id = clamp(floor((p.x - 36.0) / 0.9 + 0.5), 0.0, 18.0), cx = p.x - 36.0 - 0.9 * id; vec3 q = vec3(cx, p.y, p.z + 11.5);
    UN(sdBox(q - vec3(0.0, 0.71, 0.0), vec3(0.38, 0.07, 0.38)), 27.0) if (mod(id, 5.0) < 3.5) UN(sdBox(q - vec3(0.0, 1.2, 0.0), vec3(0.3, 0.42, 0.3)) - 0.01, 6.0)
  } }
  if ((gMask & 1024) != 0) { NEAR(sdBox(p - gC[10], gH[10])) {
    for (int k = 0; k < 2; k++) UN(sdCyl(p - vec3(12.0 + 0.66 * float(k), 1.09, 8.0 - 0.3 * float(k)), 0.3, 0.45), 7.0)
    UN(sdBox(p - vec3(30.0, 0.71, 8.2), vec3(0.6, 0.07, 0.5)), 27.0) UN(sdBox(p - vec3(30.0, 1.15, 8.2), vec3(0.55, 0.38, 0.45)) - 0.02, 27.0)
    vec3 j = p - vec3(66.0, 0.64, 7.8); UN(sdBox(j - vec3(0.0, 0.16, 0.0), vec3(0.5, 0.09, 0.2)), 10.0) UN(sdSeg(j, vec3(0.45, 0.2, 0.0), vec3(1.3, 0.9, 0.0)) - 0.025, 7.0) UN(length(vec3(abs(j.x) - 0.38, j.y - 0.06, abs(j.z) - 0.15)) - 0.06, 25.0)
  } }
  // ---- clocking in: lockers and a bench
  if ((gMask & 256) != 0) { NEAR(sdBox(p - gC[8], gH[8])) {
    UN(sdBox(p - vec3(1.8, 1.65, -13.2), vec3(1.6, 1.0, 0.45)), 12.0) UN(sdBox(p - vec3(5.6, 1.1, -12.4), vec3(1.4, 0.06, 0.35)), 16.0)
  } }
  return r;
}
vec3 plSetLamps(vec3 p, vec3 N){
  vec3 E = vec3(0.0), tube = vec3(0.9, 1.0, 0.92) * SUN * 0.32; float j0 = floor(p.x / 6.0 - 0.5);
  if (p.z > ZW - 0.2) {
    for (int i = 0; i < 2; i++) for (int k = 0; k < 2; k++) E += plLamp(p, N, vec3((j0 + 0.5 + float(i)) * 6.0, 9.2, k == 0 ? -3.0 : -9.0), tube, 0.05, 1.0);
    E += plLamp(p, N, vec3(55.0, 3.0, -6.0), vec3(1.0, 0.8, 0.55) * SUN * 0.6, 0.25, 0.0);   // a desk lamp at the drafting table
    E += plLamp(p, N, vec3(49.0, 2.4, -3.9), vec3(1.0, 0.45, 0.12) * SUN * 0.45, 0.5, 0.0);  // the oven's glow
    for (int k = 0; k < 3; k++) E += plLamp(p, N, vec3(k == 0 ? 6.0 : k == 1 ? 43.0 : 61.0, 5.7, -13.0), vec3(1.0, 0.6, 0.25) * SUN * 0.06, 0.15, 0.0);   // Princes St's sodium light, in at the windows
  }
  E += plLamp(p, N, vec3(72.4 + 12.0 * floor((p.x - 66.0) / 12.0 + 0.5), 5.9, -24.0), vec3(1.0, 0.7, 0.35) * SUN * 0.5, 0.04, 1.0);   // the street lamps of Princes St
  return E;
}
void plSetFloor(vec3 p, vec3 N, float n, inout vec3 alb, inout float rough, inout float spec, inout float gloss, inout vec3 emit){
  alb = vec3(0.17, 0.18, 0.19) * (0.78 + 0.4 * n) * (0.85 + 0.15 * textureLod(uN2, p.xz / 7.0, 0.0).g);
  if (N.y > 0.5) { alb *= 1.0 - 0.45 * smoothstep(0.62, 0.8, textureLod(uN2, p.xz / 5.0 + 0.3, 0.0).r);   // oil stains
    float hz = smoothstep(1.85, 1.9, p.z) * smoothstep(2.25, 2.2, p.z); alb = mix(alb, step(0.5, fract((p.x + p.z) / 0.6)) > 0.5 ? vec3(0.6, 0.45, 0.04) : vec3(0.03), hz);   // the hazard stripe along the walkway
    alb = mix(alb, vec3(0.55, 0.42, 0.05), smoothstep(0.04, 0.0, abs(abs(p.z + 1.2) - 1.6)) * 0.8); }
  else alb *= 0.7;
  rough = 0.55; spec = 0.5; gloss = 0.3;
}
void plSetMat(float m, vec3 p, vec3 N, float n, float n2, inout vec3 alb, inout float rough, inout float spec, inout float gloss, inout vec3 emit){
  if (m < 40.5) {                                                             // painted brick, blue-grey, with a darker skirting and a hazard band at the floor
    vec2 b = vec2(p.x / 0.23, p.y / 0.076); b.x += 0.5 * mod(floor(b.y), 2.0); vec2 f = fract(b);
    float mort = smoothstep(0.0, 0.06, f.x) * smoothstep(1.0, 0.94, f.x) * smoothstep(0.0, 0.12, f.y) * smoothstep(1.0, 0.88, f.y);
    float br = (0.85 + 0.25 * plH(floor(b))) * mix(0.6, 1.0, mort) * (0.85 + 0.2 * n);
    alb = vec3(0.42, 0.40, 0.33) * br; rough = 0.85; spec = 0.1;
    if (p.y < 2.2) { alb = vec3(0.06, 0.12, 0.09) * br; rough = 0.4; spec = 0.4; gloss = 0.15; }
    if (abs(p.y - 2.2) < 0.02) alb = vec3(0.015);
  } else {                                                                    // the street's buildings: dark, with lit windows here and there
    vec2 w = vec2(p.x / 1.6, p.y / 1.8); float hw = plH(floor(w) + floor(p.x / 9.0) * 7.0), on = step(0.74, hw) * step(1.0, p.y);
    vec2 f = fract(w); float pane = smoothstep(0.3, 0.36, f.x) * smoothstep(0.92, 0.86, f.x) * smoothstep(0.3, 0.36, f.y) * smoothstep(0.92, 0.86, f.y) * (1.0 - 0.6 * smoothstep(0.03, 0.0, abs(f.x - 0.61)));
    alb = vec3(0.05, 0.05, 0.06) * (0.8 + 0.4 * n); emit = mix(vec3(1.0, 0.62, 0.32), vec3(0.75, 0.85, 1.0), step(0.93, hw)) * SUN * 0.012 * (0.4 + 0.6 * fract(hw * 7.3)) * on * pane * (0.7 + 0.3 * f.y); rough = 0.8; spec = 0.1;
  }
}
vec3 plSetOutside(vec3 p, vec3 rd, float t){
  vec3 alb = vec3(0.035, 0.035, 0.04) * (0.8 + 0.4 * plN(p.xz / 3.0)); alb = mix(alb, vec3(0.5), smoothstep(0.08, 0.0, abs(p.z + 34.0) - 0.08) * step(0.5, fract(p.x / 4.0)));
  vec3 N = vec3(0.0, 1.0, 0.0), E = plSetLamps(p, N) + vec3(0.55, 0.65, 1.0) * uMoon.w * SUN * max(uMoon.y, 0.0) + plSky(N) * 4.4;
  vec3 col = alb / PI * E; vec3 R = reflect(rd, N); col += plSkyR(R) * 0.05;
  return col;
}
float plSetFar(vec3 ro, vec3 rd){ return 1e9; }
vec3 plSetEnv(vec3 p, vec3 R){                                                 // the tubes overhead, the dim room
  vec3 c = vec3(0.012, 0.014, 0.02) * SUN * (0.6 + 0.4 * R.y);
  if (R.y > 0.05) { vec3 q = p + R * ((9.27 - p.y) / R.y); float lx = (floor(q.x / 6.0) + 0.5) * 6.0;
    c += vec3(0.9, 1.0, 0.92) * SUN * 1.6 * plLampK() * step(abs(q.x - lx), 0.75) * max(step(abs(q.z + 3.0), 0.09), step(abs(q.z + 9.0), 0.09)); }
  return c;
}
vec4 plSetHaze(){ return vec4(vec3(0.006, 0.007, 0.009) * SUN, 0.012); }
vec3 plSetGlassT(vec3 ro, vec3 rd, float tHit){ return vec3(1.0); }
float plSetTrench(){ return ZW; }
vec3 plSetSky(vec3 rd){
  vec3 col = stars(rd) * 1.4; float md = dot(rd, uMoon.xyz);
  col += vec3(1.0, 0.97, 0.9) * SUN * 0.08 * smoothstep(0.99994, 0.99997, md) + vec3(0.6, 0.7, 1.0) * SUN * 0.004 * exp((md - 1.0) * 300.0);
  return col;
}
vec3 plSetVol(vec3 ro, vec3 rd, float tHit){
  float L = 0.0; float j0 = floor((ro.x - 6.0) / 6.0);
  for (int i = 0; i < 5; i++) { float x = (j0 + 0.5 + float(i)) * 6.0; L += plCone(ro, rd, tHit, vec3(x, 9.2, -3.0), vec3(0.0, -1.0, 0.0), 7.0) * 0.6; }
  return vec3(0.9, 1.0, 0.92) * SUN * 0.006 * L;
}
`;

// ---------------------------------------------------------------- 3: the Auckland production complex, a November morning, 2019
const FACTORY = /* glsl */ `
#define ZW -18.0
#define HC 13.0
void plSetGroups(){
  gC[2] = vec3(29.1, 3.4, -14.05); gH[2] = vec3(7.4, 3.4, 2.35);  // the carbon fibre rack, the hand-work bench, a tool chest
  gC[3] = vec3(43.0, 6.5, -14.4); gH[3] = vec3(4.6, 6.5, 3.7);     // the cure oven and its stack
  gC[4] = vec3(57.2, 3.0, -10.6); gH[4] = vec3(10.4, 3.0, 4.9);    // the rocket line: Electrons on cradles and on the rack, the stanchions
  gC[5] = vec3(70.1, 2.4, -7.6); gH[5] = vec3(4.4, 2.4, 1.9);      // the crate from California, an engine, the fairing halves
  gC[6] = vec3(80.5, 3.4, -14.5); gH[6] = vec3(5.2, 3.4, 3.7);     // the clean room and Photon
  gC[7] = vec3(96.0, 6.6, -9.5); gH[7] = vec3(7.6, 6.6, 5.7);      // Rosie's cell: the fence, the extraction duct
  gC[8] = vec3(4.5, 0.9, -35.0); gH[8] = vec3(8.5, 0.9, 3.5);      // cars in the car park, out through the door
  gC[9] = vec3(30.0, 8.95, -9.1); gH[9] = vec3(0.9, 2.45, 8.0);    // the bridge crane and its hook
  gC[10] = vec3(54.5, 0.75, 8.0); gH[10] = vec3(30.5, 0.75, 1.0);  // near the camera: a tool chest, drums on a pallet, a parts trolley
  gC[11] = vec3(48.15, 10.6, -9.0); gH[11] = vec3(3.3, 1.0, 0.1);  // the flags' hangers
}
float plSetIndoors(vec3 p){ return p.z > ZW - 0.2 ? 1.0 : 0.0; }
float plSetTrench(){ return -2.2; }   // the cable trench is open only along the walkway
/** An Electron on its side, its engines at q.x = 0 and its nose towards +x, 18 m: carbon black, a ring at each joint, nine Rutherfords. */
vec2 plElectron(vec3 q){
  float b = min(sdCyl(vec3(q.y, q.x - 7.7, q.z), 0.6, 7.7), sdEll(q - vec3(15.4, 0.0, 0.0), vec3(2.5, 0.6, 0.6)));
  vec2 r = vec2(b, (abs(q.x - 12.1) < 0.06 || abs(q.x - 15.38) < 0.05 || q.x < 0.22) ? 26.0 : 14.0);
  if (!gCheap && q.x < 0.8) { vec3 e = vec3(-q.x, q.y, q.z); float s = 0.785398, a = mod(atan(e.z, e.y) + 0.5 * s, s) - 0.5 * s, rr_ = length(e.yz);
    float nz = min(sdCone(vec3(cos(a) * rr_ - 0.4, e.x - 0.25, sin(a) * rr_), 0.25, 0.07, 0.15), sdCone(vec3(e.y, e.x - 0.25, e.z), 0.25, 0.07, 0.15));
    if (nz < r.x) r = vec2(nz, 5.0); }
  return r;
}
vec2 plSetSD(vec3 p, float best){
  vec2 r = vec2(best, -1.0);
  // the back wall: white insulated panels; the roller door, open on the morning; a clerestory of windows along the top
  { float wall = sdBox(p - vec3(0.5 * LW, 6.5, ZW - 0.4), vec3(0.5 * LW + 60.0, 7.1, 0.4)), cx = mod(p.x - 2.0, 6.0) - 3.0;
    wall = max(wall, -sdBox(p - vec3(6.5, 4.5, ZW - 0.4), vec3(4.5, 3.86, 0.6)));
    if (p.x > 13.0) wall = max(wall, -sdBox(vec3(cx, p.y - 10.2, p.z - ZW + 0.4), vec3(1.9, 0.85, 0.6)));
    UN(wall, 42.0) }
  { NEAR(sdBox(p - vec3(0.5 * LW, 6.5, ZW + 0.3), vec3(0.5 * LW + 60.0, 6.6, 0.8))) {
    float cx = mod(p.x - 2.0, 6.0) - 3.0; vec3 q = vec3(cx, p.y - 10.2, p.z - ZW + 0.12);
    float fr = max(sdBox(q, vec3(1.98, 0.93, 0.06)), -sdBox(q, vec3(1.9, 0.85, 0.2)));
    fr = min(fr, max(min(abs(q.x) - 0.035, abs(q.y) - 0.03), sdBox(q, vec3(1.9, 0.85, 0.04))));
    if (p.x > 13.0) UN(fr, 43.0)
    float kx = mod(p.x, 8.0) - 4.0; if (p.x > 11.0) { UN(sdBox(vec3(kx, p.y - 6.5, p.z - ZW - 0.22), vec3(0.2, 6.5, 0.05)), 6.0) UN(sdBox(vec3(kx, p.y - 6.5, p.z - ZW - 0.22), vec3(0.04, 6.5, 0.22)), 6.0) }   // the columns, I-sections
    vec3 d = p - vec3(6.5, 0.0, ZW + 0.3);                                     // the roller door: rolled up on its drum, its bottom slats still showing, its guides
    UN(max(length(d.yz - vec2(8.95, 0.0)) - 0.48, abs(d.x) - 4.75), 26.0)
    UN(sdBox(d - vec3(0.0, 8.0, 0.0), vec3(4.5, 0.38, 0.04)), 44.0)
    UN(sdBox(vec3(abs(d.x) - 4.62, d.y - 4.6, d.z), vec3(0.1, 4.3, 0.1)), 26.0)
  } }
  // the roof; trusses every eight metres, purlins; the yellow rail the trimming heads ride on; LED fittings in three rows
  UN(sdBox(p - vec3(0.5 * LW, HC + 0.3, 0.5 * (ZW + ZF) - 0.4), vec3(0.5 * LW + 60.0, 0.3, 0.5 * (ZF - ZW) + 0.4)), 45.0)
  { NEAR(HC - 1.62 - p.y) { float tx = mod(p.x, 8.0) - 4.0, yb = HC - 1.5, zc = 0.5 * (ZW + ZF), zh = 0.5 * (ZF - ZW);
    UN(sdBox(vec3(tx, p.y - yb, p.z - zc), vec3(0.08, 0.08, zh)), 56.0) UN(sdBox(vec3(tx, p.y - yb - 1.3, p.z - zc), vec3(0.08, 0.08, zh)), 56.0)
    if (!gCheap) { UN(max(plBrace(vec2(p.z, p.y - yb), 1.3, 0.035), max(abs(tx) - 0.04, max(abs(p.y - yb - 0.65) - 0.65, abs(p.z - zc) - zh))), 56.0)
      UN(sdBox(vec3(p.x - 0.5 * LW, p.y - HC + 0.08, mod(p.z, 3.0) - 1.5), vec3(0.5 * LW + 60.0, 0.08, 0.05)), 56.0) }
    UN(sdBox(vec3(tx, p.y - 11.2, p.z + 0.6), vec3(0.025, 0.28, 0.025)), 5.0)
  } }
  UN(sdBox(p - vec3(0.5 * LW, 10.86, -0.6), vec3(0.5 * LW + 60.0, 0.12, 0.1)), 13.0)
  { NEAR(abs(p.y - 10.55) - 0.15) { float lx = floor(p.x / 8.0 + 0.5) * 8.0, k = clamp(floor((-4.0 - p.z) / 8.0 + 0.5), -1.0, 1.0);
    vec3 q = vec3(p.x - lx, p.y - 10.5, p.z + 4.0 + 8.0 * k); UN(sdBox(q, vec3(0.16, 0.04, 1.1)), 22.0) UN(sdBox(q - vec3(0.0, 0.08, 0.0), vec3(0.2, 0.05, 1.15)), 6.0) } }
  // the cable trench under the gaps: bundles along its floor
  { NEAR(p.y + 1.45) UN(max(length(vec2(p.y + 1.62, mod(p.z, 0.75) - 0.375)) - 0.15, abs(p.z - 2.0) - 4.0), 25.0) }
  // ---- the old way: carbon fibre on a rack, a bench of hand tools, a tool chest
  if ((gMask & 4) != 0) { NEAR(sdBox(p - gC[2], gH[2])) {
    vec3 q = p - vec3(24.5, 0.64, -15.6);
    UN(sdBox(vec3(abs(q.x) - 2.35, q.y - 2.95, q.z), vec3(0.07, 2.95, 0.6)), 11.0)
    float sy = q.y - 0.3 - 1.4 * clamp(floor((q.y - 0.3) / 1.4 + 0.5), 0.0, 3.0); UN(sdBox(vec3(q.x, sy, abs(q.z) - 0.55), vec3(2.3, 0.07, 0.04)), 46.0)
    float rx = q.x - 1.5 * clamp(floor(q.x / 1.5 + 0.5), -1.0, 1.0), ry = q.y - 0.87 - 1.4 * clamp(floor((q.y - 0.87) / 1.4 + 0.5), 0.0, 3.0);
    UN(sdCyl(vec3(rx, q.z, ry), 0.5, 0.52), 14.0) UN(sdCyl(vec3(rx, q.z, ry), 0.11, 0.56), 27.0)
    vec3 b = p - vec3(31.0, 0.64, -12.6);
    UN(sdBox(b - vec3(0.0, 0.95, 0.0), vec3(2.0, 0.05, 0.55)), 6.0) UN(sdBox(vec3(abs(b.x) - 1.85, b.y - 0.45, abs(b.z) - 0.45), vec3(0.05, 0.45, 0.05)), 47.0)
    float bx = b.x + 1.2 - 0.55 * clamp(floor((b.x + 1.2) / 0.55 + 0.5), 0.0, 2.0); UN(sdBox(vec3(bx, b.y - 1.06, b.z - 0.1), vec3(0.17, 0.06, 0.11)) - 0.01, 46.0)
    UN(sdBox(b - vec3(1.2, 1.1, 0.0), vec3(0.22, 0.1, 0.2)), 6.0) UN(sdSeg(b, vec3(1.2, 1.2, 0.0), vec3(1.2, 1.6, 0.0)) - 0.025, 5.0) UN(length(b - vec3(1.2, 1.65, 0.0)) - 0.09, 10.0)
    UN(sdBox(p - vec3(35.4, 1.24, -12.9), vec3(0.45, 0.6, 0.3)) - 0.01, 54.0)
  } }
  // ---- the cure oven: a white box, its door, the porthole glowing, the stack up to the roof
  if ((gMask & 8) != 0) { NEAR(sdBox(p - gC[3], gH[3])) {
    vec3 q = p - vec3(43.0, 0.64, -14.5);
    UN(sdBox(q - vec3(0.0, 3.8, 0.0), vec3(4.35, 3.8, 3.35)) - 0.05, 48.0)
    UN(sdBox(q - vec3(0.0, 3.4, 3.42), vec3(3.0, 3.2, 0.08)), 49.0)
    float pr = length(q.xy - vec2(0.0, 4.0)); UN(max(pr - 1.0, abs(q.z - 3.52) - 0.03), 50.0) UN(length(vec2(pr - 1.1, q.z - 3.52)) - 0.09, 5.0)
    if (!gCheap) { float s = 0.785398, a = mod(atan(q.y - 4.0, q.x) + 0.5 * s, s) - 0.5 * s; UN(length(vec3(cos(a) * pr - 1.35, sin(a) * pr, q.z - 3.52)) - 0.06, 7.0) }
    UN(sdBox(q - vec3(2.45, 3.6, 3.56), vec3(0.08, 0.55, 0.07)), 13.0)
    UN(sdCyl(q - vec3(2.8, 9.6, -1.2), 0.42, 2.4), 26.0)
  } }
  // ---- the rocket line: an Electron on blue cradles, another on the rack behind; stanchions along the walkway
  if ((gMask & 16) != 0) { NEAR(sdBox(p - gC[4], gH[4])) {
    for (int k = 0; k < 2; k++) { vec3 q = p - (k == 0 ? vec3(47.6, 1.92, -9.2) : vec3(49.4, 4.55, -14.6)); UN2(plElectron(q))
      float cx = q.x - 2.5 - 4.0 * clamp(floor((q.x - 2.5) / 4.0 + 0.5), 0.0, 3.0); UN(max(sdBox(vec3(cx, q.y + 0.85, q.z), vec3(0.28, 0.65, 0.62)), 0.72 - length(q.yz)), 10.0)
      UN(max(max(abs(cx) - 0.3, abs(length(q.yz) - 0.68) - 0.04), q.y + 0.15), 6.0)
      if (k == 0) UN(sdCyl(vec3(q.y, q.x + 0.45, q.z), 0.56, 0.04), 10.0) }
    vec3 rq = p - vec3(58.4, 0.64, -14.6);
    UN(sdBox(rq - vec3(0.0, 2.33, 0.0), vec3(9.4, 0.1, 0.7)), 43.0) UN(sdBox(vec3(rq.x - 8.0 * clamp(floor(rq.x / 8.0 + 0.5), -1.0, 1.0), rq.y - 1.13, abs(rq.z) - 0.6), vec3(0.08, 1.13, 0.08)), 43.0)
    vec3 st = p - vec3(57.0, 0.64, -6.6); float sx = st.x - 3.0 * clamp(floor(st.x / 3.0 + 0.5), -3.0, 3.0);
    UN(sdCyl(vec3(sx, st.y - 0.5, st.z), 0.03, 0.5), 7.0) UN(sdCyl(vec3(sx, st.y - 0.015, st.z), 0.17, 0.015), 7.0)
    { float u = fract(st.x / 3.0 + 0.5), sag = 0.12 * (1.0 - (2.0 * u - 1.0) * (2.0 * u - 1.0)); UN(max(length(vec2(st.y - 0.93 + sag, st.z)) - 0.015, abs(st.x) - 9.0), 10.0) }
  } }
  // ---- the crate the engines came in, an engine on its stand, the two fairing halves
  if ((gMask & 32) != 0) { NEAR(sdBox(p - gC[5], gH[5])) {
    vec3 c = p - vec3(66.8, 0.64, -7.2); UN(sdBox(c - vec3(0.0, 0.65, 0.0), vec3(0.8, 0.65, 0.6)) - 0.01, 27.0) UN(sdBox(vec3(abs(c.x) - 0.76, c.y - 0.65, c.z), vec3(0.06, 0.67, 0.62)), 27.0)
    vec3 e = p - vec3(68.9, 0.64, -6.8);
    UN(sdBox(e - vec3(0.0, 0.35, 0.0), vec3(0.3, 0.35, 0.3)), 43.0) UN(sdCone(e - vec3(0.0, 0.95, 0.0), 0.25, 0.16, 0.06), 5.0)
    UN(sdCyl(e - vec3(0.0, 1.32, 0.0), 0.1, 0.13), 8.0) UN(sdBox(e - vec3(0.15, 1.36, 0.0), vec3(0.06, 0.1, 0.06)), 26.0)
    for (int k = 0; k < 2; k++) { float sx = k == 0 ? -1.0 : 1.0; vec3 f = p - vec3(k == 0 ? 71.6 : 73.4, 0.0, -8.4);
      float body = min(sdCyl(f - vec3(0.0, 1.9, 0.0), 0.6, 0.9), sdEll(f - vec3(0.0, 2.8, 0.0), vec3(0.6, 1.6, 0.6)));
      UN(max(abs(body) - 0.035, -sx * f.x), 14.0) UN(sdBox(f - vec3(0.0, 0.82, 0.0), vec3(0.7, 0.18, 0.7)), 11.0) }
  } }
  // ---- the clean room: a white frame round glass, its ceiling of light; Photon on its stand inside
  if ((gMask & 64) != 0) { NEAR(sdBox(p - gC[6], gH[6])) {
    vec3 q = p - vec3(80.5, 0.64, -14.5);
    UN(sdBox(vec3(q.x - 2.5 * clamp(floor(q.x / 2.5 + 0.5), -2.0, 2.0), q.y - 2.9, q.z - 3.5), vec3(0.06, 2.9, 0.06)), 6.0)
    UN(sdBox(vec3(abs(q.x) - 5.0, q.y - 2.9, q.z - 3.5 * clamp(floor(q.z / 3.5 + 0.5), -1.0, 1.0)), vec3(0.06, 2.9, 0.06)), 6.0)
    UN(sdBox(q - vec3(0.0, 5.9, 0.0), vec3(5.06, 0.12, 3.56)), 6.0) UN(sdBox(q - vec3(0.0, 5.77, 0.0), vec3(4.6, 0.02, 3.2)), 55.0)
    UN(sdBox(vec3(q.x, q.y - 0.5, q.z - 3.5), vec3(5.0, 0.5, 0.03)), 6.0)
    vec3 ph = q - vec3(-1.0, 0.0, 0.0);
    UN(sdCyl(ph - vec3(0.0, 0.7, 0.0), 0.3, 0.7), 6.0) UN(sdBox(ph - vec3(0.0, 1.85, 0.0), vec3(0.5, 0.42, 0.5)) - 0.02, 52.0)
    UN(sdCyl(ph - vec3(0.0, 2.4, 0.0), 0.22, 0.15), 26.0) UN(sdBox(vec3(abs(ph.x) - 0.95, ph.y - 1.9, ph.z), vec3(0.42, 0.3, 0.02)), 53.0)
  } }
  // ---- Rosie's cell: a yellow fence, the extraction duct down from the roof
  if ((gMask & 128) != 0) { NEAR(sdBox(p - gC[7], gH[7])) {
    vec3 q = p - vec3(96.0, 0.64, -10.0); float fx = q.x - 1.7 * clamp(floor(q.x / 1.7 + 0.5), -4.0, 4.0), ry = q.y - 0.65 * clamp(floor(q.y / 0.65 + 0.5), 1.0, 3.0);
    UN(sdBox(vec3(fx, q.y - 1.0, q.z), vec3(0.04, 1.0, 0.04)), 13.0) UN(sdBox(vec3(q.x, ry, q.z), vec3(6.8, 0.025, 0.025)), 13.0)
    vec3 sq = vec3(abs(q.x) - 6.8, q.y, q.z - 2.5); float fz = sq.z - 2.5 * clamp(floor(sq.z / 2.5 + 0.5), -1.0, 1.0);
    UN(sdBox(vec3(sq.x, q.y - 1.0, fz), vec3(0.04, 1.0, 0.04)), 13.0) UN(sdBox(vec3(sq.x, ry, sq.z), vec3(0.025, 0.025, 2.5)), 13.0)
    UN(sdCyl(p - vec3(96.0, 10.7, -9.0), 0.5, 2.1), 26.0) UN(sdCone(p - vec3(96.0, 8.2, -9.0), 0.4, 1.3, 0.5), 26.0)
  } }
  // ---- out through the door: cars in the car park
  if ((gMask & 256) != 0) { NEAR(sdBox(p - gC[8], gH[8])) {
    for (int k = 0; k < 3; k++) { vec3 c = p - vec3(k == 0 ? -1.5 : k == 1 ? 4.5 : 10.0, 0.0, k == 1 ? -36.5 : -33.5);
      UN(sdBox(c - vec3(0.0, 0.6, 0.0), vec3(2.1, 0.32, 0.88)) - 0.12, k == 0 ? 6.0 : k == 1 ? 10.0 : 7.0) UN(sdBox(c - vec3(-0.2, 1.12, 0.0), vec3(1.05, 0.25, 0.8)) - 0.1, 15.0) }
  } }
  if ((gMask & 1024) != 0) { NEAR(sdBox(p - gC[10], gH[10])) {
    UN(sdBox(p - vec3(25.0, 1.24, 8.0), vec3(0.45, 0.6, 0.3)) - 0.01, 54.0)
    UN(sdBox(p - vec3(58.0, 0.71, 8.2), vec3(0.65, 0.07, 0.55)), 27.0) for (int k = 0; k < 2; k++) UN(sdCyl(p - vec3(57.7 + 0.62 * float(k), 1.23, 8.2), 0.29, 0.45), 11.0)
    vec3 t = p - vec3(84.0, 0.64, 7.9); UN(sdBox(t - vec3(0.0, 0.55, 0.0), vec3(0.7, 0.03, 0.4)), 43.0) UN(sdBox(t - vec3(0.0, 0.2, 0.0), vec3(0.7, 0.03, 0.4)), 43.0) UN(sdBox(vec3(abs(t.x) - 0.66, t.y - 0.38, abs(t.z) - 0.36), vec3(0.03, 0.2, 0.03)), 43.0) UN(length(vec3(abs(t.x) - 0.6, t.y - 0.07, abs(t.z) - 0.32)) - 0.07, 25.0)
    UN(sdBox(t - vec3(-0.2, 0.75, 0.0), vec3(0.3, 0.17, 0.25)), 14.0)
  } }
  if ((gMask & 2048) != 0) { NEAR(sdBox(p - gC[11], gH[11])) { for (int k = 0; k < 4; k++) { float x = k < 2 ? 46.4 + (k == 0 ? -1.2 : 1.2) : 49.9 + (k == 2 ? -1.2 : 1.2); UN(sdSeg(p, vec3(x, 10.3, -9.0), vec3(x, 11.42, -9.0)) - 0.008, 5.0) } } }
  // ---- the bridge crane, its hook hanging
  if ((gMask & 512) != 0) { NEAR(sdBox(p - gC[9], gH[9])) {
    vec3 q = p - vec3(30.0, 0.0, -9.1);
    UN(sdBox(vec3(abs(q.x) - 0.45, q.y - 11.0, q.z), vec3(0.14, 0.32, 7.6)), 13.0) UN(sdBox(vec3(q.x, q.y - 11.0, abs(q.z) - 7.6), vec3(0.8, 0.26, 0.3)), 13.0)
    UN(sdBox(q - vec3(0.0, 10.5, 2.0), vec3(0.7, 0.28, 0.55)), 13.0) UN(sdSeg(vec3(abs(q.x) - 0.08, q.y, q.z), vec3(0.0, 7.8, 2.0), vec3(0.0, 10.25, 2.0)) - 0.015, 5.0)
    UN(sdBox(q - vec3(0.0, 7.5, 2.0), vec3(0.22, 0.3, 0.12)), 13.0) UN(max(length(vec2(length(q.xy - vec2(0.0, 6.88)) - 0.17, q.z - 2.0)) - 0.045, q.y - 6.95), 5.0)
  } }
  return r;
}
vec3 plSetLamps(vec3 p, vec3 N){
  vec3 E = vec3(0.0); if (p.z < ZW - 0.2) return E;
  vec3 led = vec3(1.0, 0.98, 0.95) * SUN * 0.11; float j0 = floor(p.x / 8.0);
  for (int i = 0; i < 2; i++) for (int k = 0; k < 2; k++) E += plLamp(p, N, vec3((j0 + float(i)) * 8.0, 10.4, k == 0 ? -4.0 : -12.0), led, 0.03, 1.0);
  E += plLamp(p, N, vec3(floor(p.x / 8.0 + 0.5) * 8.0, 10.4, 4.0), led, 0.03, 1.0);
  E += plLamp(p, N, vec3(43.0, 4.64, -10.4), vec3(1.0, 0.5, 0.15) * SUN * 0.3, 0.25, 0.0);                                           // the oven's porthole
  if (abs(p.x - 80.5) < 6.0 && p.z < -10.0) E += plLamp(p, N, vec3(80.5, 6.2, -14.5), vec3(0.9, 0.95, 1.0) * SUN * 0.25, 0.12, 1.0);   // the clean room's ceiling
  return E + vec3(0.95, 0.97, 1.0) * SUN * 0.045 * (0.6 + 0.4 * N.y);                                                                  // light off the white walls and floor
}
void plSetFloor(vec3 p, vec3 N, float n, inout vec3 alb, inout float rough, inout float spec, inout float gloss, inout vec3 emit){
  alb = vec3(0.55, 0.57, 0.6) * (0.92 + 0.1 * n) * (0.93 + 0.07 * textureLod(uN2, p.xz / 9.0, 0.0).g);
  if (N.y > 0.5) {
    float bx = min(min(abs(p.x - 36.8), abs(p.x - 47.0)), min(min(abs(p.x - 66.0), abs(p.x - 75.0)), abs(p.x - 87.0)));
    float lane = smoothstep(0.51, 0.49, abs(p.z + 6.5)), edge = smoothstep(0.035, 0.015, abs(abs(p.z + 6.5) - 0.55));
    float red = max(max(lane, smoothstep(0.07, 0.04, abs(p.z - 2.4))), smoothstep(0.07, 0.04, bx) * step(p.z, -7.0));
    alb = mix(alb, vec3(0.5, 0.05, 0.05), red); alb = mix(alb, vec3(0.75), edge);
    alb *= 1.0 - 0.25 * max(smoothstep(0.012, 0.0, abs(mod(p.x, 6.0) - 3.0)), smoothstep(0.012, 0.0, abs(mod(p.z, 6.0) - 3.0)));
    if (p.x > 88.5 && p.x < 103.5 && p.z > -10.0 && p.z < -3.0) { alb = mix(alb, vec3(0.68, 0.53, 0.05), 0.85 * step(0.5, fract((p.x + p.z) / 0.9))); alb *= 1.0 - 0.6 * step(0.993, plH(floor(p.xz * 11.0))); }
    alb *= 1.0 - 0.12 * smoothstep(0.6, 0.85, textureLod(uN2, p.xz / 3.0 + 0.7, 0.0).r);
  } else alb *= 0.72;
  rough = 0.2; spec = 0.6; gloss = 0.5; if (N.y > 0.5 && abs(p.z + 6.5) < 0.55) gloss = 0.35;
}
void plSetMat(float m, vec3 p, vec3 N, float n, float n2, inout vec3 alb, inout float rough, inout float spec, inout float gloss, inout vec3 emit){
  if (m < 42.5) {                                                             // the walls: white insulated panels, a grey dado with a blue line
    float sx = fract(p.x / 1.2), seam = smoothstep(0.0, 0.012, sx) * smoothstep(1.0, 0.988, sx) * smoothstep(0.0, 0.025, abs(p.y - 5.2));
    alb = vec3(0.74, 0.76, 0.79) * (0.94 + 0.07 * n) * mix(0.62, 1.0, seam);
    if (p.y < 1.8) alb = vec3(0.4, 0.43, 0.48) * (0.85 + 0.2 * n); if (abs(p.y - 1.82) < 0.035) alb = vec3(0.2, 0.45, 0.8);
    rough = 0.55; spec = 0.25;
  }
  else if (m < 43.5) { alb = vec3(0.16, 0.17, 0.19) * (0.85 + 0.3 * n); rough = 0.4; spec = 0.6; }                       // window frames, the rack: dark grey
  else if (m < 44.5) { alb = vec3(0.5, 0.52, 0.54) * (0.8 + 0.2 * step(0.5, fract(p.y / 0.1))); rough = 0.4; spec = 0.6; }   // the roller door's slats
  else if (m < 45.5) { alb = vec3(0.34, 0.36, 0.39) * (0.85 + 0.15 * step(0.5, fract(p.x / 0.25))); rough = 0.7; spec = 0.2; }   // the roof's ribbed panels
  else if (m < 46.5) { alb = vec3(0.75, 0.3, 0.04) * (0.85 + 0.3 * n); rough = 0.45; spec = 0.4; }                      // orange
  else if (m < 47.5) { alb = step(0.5, fract((p.y + p.x) * 2.5)) > 0.5 ? vec3(0.7, 0.55, 0.05) : vec3(0.03); rough = 0.5; spec = 0.3; }   // hazard stripes
  else if (m < 48.5) { vec2 g = fract(vec2(p.x / 1.45, p.y / 1.9)); alb = vec3(0.68, 0.7, 0.74) * (0.94 + 0.07 * n) * mix(0.7, 1.0, smoothstep(0.0, 0.01, min(min(g.x, 1.0 - g.x), min(g.y, 1.0 - g.y)) * 1.45)); rough = 0.45; spec = 0.35; }   // the oven's panels
  else if (m < 49.5) { alb = vec3(0.12, 0.13, 0.17) * (0.85 + 0.3 * n); rough = 0.4; spec = 0.5; }                      // the oven's door, slate
  else if (m < 50.5) { float k = clamp(length(p.xy - vec2(43.0, 4.64)), 0.0, 1.0); alb = vec3(0.0); emit = mix(vec3(1.0, 0.72, 0.32), vec3(1.0, 0.3, 0.05), k * k) * SUN * mix(0.32, 0.16, k); }   // the porthole
  else if (m < 52.5) { alb = vec3(0.78, 0.58, 0.2) * (0.5 + 1.2 * pow(textureLod(uN3, p * 9.0, 0.0).g, 3.0)); rough = 0.2; spec = 1.0; gloss = 0.8; }   // gold foil, crinkled
  else if (m < 53.5) { alb = vec3(0.04, 0.07, 0.2) * (0.8 + 0.4 * step(0.08, fract(p.x / 0.14)) * step(0.08, fract(p.y / 0.14))); rough = 0.15; spec = 0.9; gloss = 0.5; }   // solar cells
  else if (m < 54.5) { alb = vec3(0.55, 0.04, 0.03) * (0.55 + 0.45 * step(0.08, fract((p.y - 0.64) / 0.2))); rough = 0.35; spec = 0.5; }   // a red tool chest's drawers
  else if (m < 55.5) { alb = vec3(0.0); emit = vec3(0.92, 0.96, 1.0) * SUN * 0.3; }                                       // the clean room's ceiling of light
  else { alb = vec3(0.42, 0.44, 0.47) * (0.9 + 0.15 * n); rough = 0.45; spec = 0.4; }                                       // the trusses, mid grey
}
/** The skyline out through the door: houses and trees across the road, a few hundred metres off; Maungarei beyond them. */
float plRoof(float x, out float h, out float w){ float id = floor(x / 13.0); w = 0.3 + 0.12 * plH(vec2(id, 5.0)); h = 3.6 + 3.0 * step(0.62, plH(vec2(id, 3.0))); float f = abs(fract(x / 13.0) - 0.5); return f < w ? h + 2.0 * (1.0 - f / w) : 0.0; }
float plTrees(float x){ return 3.0 + 18.0 * max(plN(vec2(x * 0.011, 0.2)) - 0.38, 0.0) * (0.75 + 0.25 * plN(vec2(x * 0.09, 0.7))); }
float plMount(float x){ float u = (x + 300.0) / 820.0; return max(135.0 * clamp(1.0 - pow(abs(u), 1.6), 0.0, 1.0) - 14.0 * exp(-u * u * 50.0), 22.0 * plN(vec2(x / 900.0, 0.6))) + 3.0 * plN(vec2(x / 60.0, 0.1)); }
float plSetFar(vec3 ro, vec3 rd){
  if (rd.z > -0.02 || rd.y < -0.2) return 1e9;
  float t1 = (-240.0 - ro.z) / rd.z, h, w; vec3 a = ro + rd * t1; if (a.y > 0.0 && a.y < max(plRoof(a.x, h, w), plTrees(a.x))) return t1;
  float t2 = (-2600.0 - ro.z) / rd.z; vec3 b = ro + rd * t2; if (b.y > 0.0 && b.y < plMount(b.x)) return t2;
  return 1e9;
}
vec3 plSetOutside(vec3 p, vec3 rd, float t){
  vec3 N = vec3(0.0, 1.0, 0.0), alb;
  if (p.y > 0.01 && p.z < -1000.0) { alb = vec3(0.1, 0.15, 0.07) * (0.7 + 0.6 * plN(p.xy / 140.0)); N = normalize(vec3(0.0, 0.7, 1.0)); }   // Maungarei: grass, trees on its flanks
  else if (p.y > 0.01) { float h, w, rf = plRoof(p.x, h, w), id = floor(p.x / 13.0);
    if (p.y < rf && p.y > h) { float k = plH(vec2(id, 7.0)); alb = k < 0.25 ? vec3(0.3, 0.12, 0.1) : k < 0.6 ? vec3(0.2, 0.22, 0.2) : vec3(0.17, 0.2, 0.17); alb *= 0.85 + 0.15 * step(0.5, fract(p.x / 0.25)); N = normalize(vec3(0.0, 1.0, 0.5)); }   // a corrugated roof
    else if (p.y < rf) { alb = mix(vec3(0.42, 0.41, 0.38), vec3(0.36, 0.4, 0.42), plH(vec2(id, 8.0))) * (0.9 + 0.1 * step(0.5, fract(p.y / 0.18))); if (p.y > h - 0.4) alb *= 0.5; vec2 g = fract(vec2(p.x / 2.2, p.y / 1.4)); if (g.x > 0.3 && g.x < 0.7 && g.y > 0.35 && g.y < 0.8 && p.y > 1.0) alb = vec3(0.05, 0.06, 0.07); N = vec3(0.0, 0.25, 1.0); }   // a house
    else { alb = vec3(0.05, 0.09, 0.04) * (0.7 + 0.6 * plN(p.xy / 6.0)); N = normalize(vec3(0.0, 0.6, 1.0)); } }   // trees
  else if (p.z > -120.0) { alb = vec3(0.09, 0.09, 0.1) * (0.8 + 0.4 * plN(p.xz / 4.0)); if (p.z < -30.0 && p.z > -40.0 && fract(p.x / 2.7) < 0.05) alb = vec3(0.5); if (abs(p.z + 41.0) < 0.06) alb = vec3(0.5); }   // the car park
  else alb = vec3(0.09, 0.14, 0.05) * (0.7 + 0.5 * plN(p.xz / 30.0));   // grass beyond
  N = normalize(N); vec3 E = plSunC() * max(dot(N, uSun), 0.0) + plSky(N) * 4.4;
  return alb / PI * E;
}
vec3 plSetSky(vec3 rd){ return vec3(0.0); }
vec3 plSetEnv(vec3 p, vec3 R){                                                 // the white hall, its LED fittings, the clerestory and the door full of sky
  vec3 c = vec3(0.045, 0.047, 0.05) * SUN * (0.6 + 0.4 * R.y);
  if (R.y > 0.05) { vec3 q = p + R * ((10.46 - p.y) / R.y); float lx = floor(q.x / 8.0 + 0.5) * 8.0, k = clamp(floor((-4.0 - q.z) / 8.0 + 0.5), -1.0, 1.0);
    c += vec3(1.0, 0.98, 0.94) * SUN * 1.4 * plLampK() * step(abs(q.x - lx), 0.16) * step(abs(q.z + 4.0 + 8.0 * k), 1.1); }
  if (R.z < -0.05) { vec3 q = p + R * ((ZW - p.z) / R.z); float cx = mod(q.x - 2.0, 6.0) - 3.0;
    if ((q.x > 13.0 && abs(cx) < 1.9 && abs(q.y - 10.2) < 0.85) || (abs(q.x - 6.5) < 4.5 && q.y < 7.44 && q.y > 0.64)) c = plSkyR(R); }
  return c;
}
vec4 plSetHaze(){ return vec4(0.0); }
vec3 plSetGlassT(vec3 ro, vec3 rd, float tHit){ return vec3(1.0); }
vec3 plSetVol(vec3 ro, vec3 rd, float tHit){
  if (dbg(64.0) || rd.z > -0.01) return vec3(0.0);
  // the sun through the clerestory and the door: shafts of light in the hall's air
  float ta = max((2.0 - ro.z) / rd.z, 0.0), tb = min((ZW - ro.z) / rd.z, tHit), L = 0.0; vec3 col = vec3(0.0);
  if (tb > ta) { float jit = ign(gl_FragCoord.xy + 3.0, uFrame), dt = (tb - ta) / 10.0;
    for (int i = 0; i < 10; i++) { vec3 x = ro + rd * (ta + (float(i) + jit) * dt), q = x + uSun * ((ZW - x.z) / uSun.z); float cx = mod(q.x - 2.0, 6.0) - 3.0;
      L += (step(13.0, q.x) * step(abs(cx), 1.3) * step(abs(q.y - 10.2), 0.85) + step(abs(q.x - 6.5), 4.5) * step(0.64, q.y) * step(q.y, 7.6)) * (0.7 + 0.6 * plN(x.xy * 0.15)) * dt; }
    col = plSunC() * L * 0.0004 * (0.15 + hg(dot(rd, uSun), 0.65)); }
  // the clean room's glass: a faint sheen of the hall on it
  float tg = (-11.0 - ro.z) / rd.z; if (tg < tHit) { vec3 g = ro + rd * tg; if (abs(g.x - 80.5) < 5.0 && g.y > 1.14 && g.y < 6.4) col += vec3(0.8, 0.9, 1.0) * SUN * 0.002; }
  return col;
}
`;

// ---------------------------------------------------------------- 4: the Long Beach headquarters, 6:30 in the morning, 25 August 2021
const LISTING = /* glsl */ `
#define ZW -16.0
#define HC 12.0
#define GX 52.0                 // the curtain wall runs to here; beyond it the wall is solid, the Times Square screen on it
void plSetGroups(){
  gC[2] = vec3(7.6, 2.6, -8.7); gH[2] = vec3(7.2, 2.6, 1.7);      // Rutherford production: the engine rack, engines on carts, a tool chest
  gC[3] = vec3(24.0, 2.7, -12.4); gH[3] = vec3(5.6, 2.7, 3.7);     // mission control behind glass
  gC[4] = vec3(48.4, 1.6, -5.8); gH[4] = vec3(5.0, 1.6, 0.9);      // the desk run as a video roadshow, the S-4
  gC[5] = vec3(77.5, 5.8, -15.7); gH[5] = vec3(13.6, 5.2, 0.45);   // the screen's frame
  gC[6] = vec3(76.0, 0.6, 8.0); gH[6] = vec3(14.5, 0.6, 1.0);      // near the camera: flight cases, a camera on its tripod, cable ramps
  gC[7] = vec3(0.5 * (GX + LW), 4.5, ZW + 0.25); gH[7] = vec3(0.5 * (LW - GX) + 1.0, 4.5, 0.3);   // the solid wall's columns
}
float plSetIndoors(vec3 p){ return p.z > ZW - 0.2 ? 1.0 : 0.0; }
float plSetTrench(){ return -2.2; }
/** A Rutherford, standing: its bell, the chamber, the two electric pumps either side, the plate it hangs from. */
vec2 plRutherford(vec3 q){
  vec2 r = vec2(sdCone(q - vec3(0.0, 0.36, 0.0), 0.36, 0.3, 0.09), 8.0);
  float c = sdCyl(q - vec3(0.0, 0.86, 0.0), 0.13, 0.16); if (c < r.x) r = vec2(c, 63.0);
  float pu = sdCyl(vec3(abs(q.x) - 0.24, q.y - 0.92, q.z), 0.1, 0.14); if (pu < r.x) r = vec2(pu, abs(q.y - 0.92) < 0.035 ? 13.0 : 7.0);
  float pl = sdBox(q - vec3(0.0, 1.1, 0.0), vec3(0.36, 0.03, 0.2)); if (pl < r.x) r = vec2(pl, 26.0);
  return r;
}
vec2 plSetSD(vec3 p, float best){
  vec2 r = vec2(best, -1.0);
  // the back wall: glass from the floor to the roof as far as GX, mullions and transoms; solid beyond, dark blue panels
  UN(sdBox(p - vec3(0.5 * (GX + LW + 60.0), 6.0, ZW - 0.3), vec3(0.5 * (LW + 60.0 - GX), 6.6, 0.3)), 42.0)
  { NEAR(sdBox(p - vec3(0.5 * (GX - 60.0), 6.0, ZW - 0.1), vec3(0.5 * (GX + 60.0), 6.3, 0.25))) {
    float mx = mod(p.x, 1.8) - 0.9, ty = min(min(abs(p.y - 3.4), abs(p.y - 7.6)), abs(p.y - 0.7));
    UN(max(min(sdBox(vec3(mx, p.y - 6.0, p.z - ZW + 0.1), vec3(0.045, 6.0, 0.12)), sdBox(vec3(0.0, ty, p.z - ZW + 0.1), vec3(1e3, 0.05, 0.1))), p.x - GX), 43.0)
  } }
  // the roof, dark; trusses every 7.4 m; the rail the tickers hang from; LED strips in two rows
  UN(sdBox(p - vec3(0.5 * LW, HC + 0.3, 0.5 * (ZW + ZF) - 0.3), vec3(0.5 * LW + 60.0, 0.3, 0.5 * (ZF - ZW) + 0.3)), 45.0)
  { NEAR(HC - 1.52 - p.y) { float tx = mod(p.x, 7.4) - 3.7, yb = HC - 1.4, zc = 0.5 * (ZW + ZF), zh = 0.5 * (ZF - ZW);
    UN(sdBox(vec3(tx, p.y - yb, p.z - zc), vec3(0.07, 0.07, zh)), 43.0) UN(sdBox(vec3(tx, p.y - yb - 1.2, p.z - zc), vec3(0.07, 0.07, zh)), 43.0)
    if (!gCheap) UN(max(plBrace(vec2(p.z, p.y - yb), 1.2, 0.03), max(abs(tx) - 0.035, max(abs(p.y - yb - 0.6) - 0.6, abs(p.z - zc) - zh))), 43.0)
    UN(sdBox(vec3(tx, p.y - 11.1, p.z + 0.6), vec3(0.025, 0.25, 0.025)), 43.0)
  } }
  UN(sdBox(p - vec3(0.5 * LW, 10.86, -0.6), vec3(0.5 * LW + 60.0, 0.1, 0.08)), 43.0)
  { NEAR(abs(p.y - 10.45) - 0.12) { float lx = floor(p.x / 7.4) * 7.4 + 3.7, k = p.z > -7.5 ? -4.0 : -11.0;
    vec3 q = vec3(p.x - lx, p.y - 10.4, p.z - k); UN(sdBox(q, vec3(1.9, 0.03, 0.09)), 22.0) UN(sdBox(q - vec3(0.0, 0.06, 0.0), vec3(1.95, 0.04, 0.12)), 43.0) } }
  { NEAR(p.y + 1.45) UN(max(length(vec2(p.y + 1.62, mod(p.z, 0.75) - 0.375)) - 0.15, abs(p.z - 2.0) - 4.0), 25.0) }
  // ---- Rutherford production: six engines on the yellow rack, their serial numbers above; four more on carts; a red tool chest
  if ((gMask & 4) != 0) { NEAR(sdBox(p - gC[2], gH[2])) {
    vec3 q = p - vec3(7.0, 0.64, -9.5);
    UN(sdBox(vec3(abs(q.x) - 5.3, q.y - 2.3, q.z), vec3(0.07, 2.3, 0.5)), 13.0) UN(sdBox(vec3(q.x, q.y - 2.85, abs(q.z) - 0.45), vec3(5.3, 0.06, 0.05)), 13.0)
    float ex = q.x - 1.6 * clamp(floor((q.x + 4.0) / 1.6 + 0.5), 0.0, 5.0) + 4.0; UN2(plRutherford(vec3(ex, q.y - 2.95 + 1.13, q.z)))
    vec3 cq = p - vec3(3.6, 0.64, -8.1); float cx = cq.x - 2.2 * clamp(floor(cq.x / 2.2 + 0.5), 0.0, 3.0);
    UN2(plRutherford(vec3(cx, cq.y - 0.28, cq.z))) UN(sdBox(vec3(cx, cq.y - 0.2, cq.z), vec3(0.5, 0.04, 0.35)), 43.0) UN(length(vec3(abs(cx) - 0.4, cq.y - 0.08, abs(cq.z) - 0.25)) - 0.08, 25.0)
    UN(sdBox(p - vec3(13.6, 1.84, -7.9), vec3(0.42, 1.2, 0.3)) - 0.01, 54.0)
  } }
  // ---- mission control behind glass: its own back wall with the world map, two rows of consoles
  if ((gMask & 8) != 0) { NEAR(sdBox(p - gC[3], gH[3])) {
    vec3 q = p - vec3(24.0, 0.64, -12.3);
    UN(sdBox(q - vec3(0.0, 2.2, -3.4), vec3(5.2, 2.2, 0.1)), 42.0) UN(sdBox(q - vec3(0.0, 4.5, 0.0), vec3(5.3, 0.12, 3.5)), 43.0)
    UN(sdBox(vec3(q.x - 2.6 * clamp(floor(q.x / 2.6 + 0.5), -2.0, 2.0), q.y - 2.2, q.z - 3.4), vec3(0.05, 2.2, 0.05)), 43.0) UN(sdBox(vec3(abs(q.x) - 5.2, q.y - 2.2, q.z), vec3(0.05, 2.2, 3.5)), 43.0)
    for (int k = 0; k < 2; k++) { vec3 d = q - vec3(0.0, 0.0, k == 0 ? -1.6 : 0.6); float dx = d.x - 1.7 * clamp(floor(d.x / 1.7 + 0.5), -2.0, 2.0);
      UN(sdBox(vec3(d.x, d.y - 0.72, d.z), vec3(4.4, 0.04, 0.4)), 43.0) UN(sdBox(vec3(d.x, d.y - 0.36, d.z - 0.3), vec3(4.4, 0.36, 0.04)), 43.0)
      UN(sdBox(vec3(dx, d.y - 1.0, d.z + 0.1), vec3(0.3, 0.2, 0.03)), mod(floor(d.x / 1.7 + 0.5) + float(k), 2.0) < 0.5 ? 60.0 : 61.0) }
  } }
  // ---- the desk: two monitors, a lamp; the S-4 in binders on the floor
  if ((gMask & 16) != 0) { NEAR(sdBox(p - gC[4], gH[4])) {
    vec3 q = p - vec3(47.4, 0.64, -6.0);
    UN(sdBox(q - vec3(0.0, 0.76, 0.0), vec3(3.3, 0.04, 0.55)), 6.0) UN(sdBox(vec3(abs(q.x) - 3.1, q.y - 0.38, abs(q.z) - 0.45), vec3(0.04, 0.38, 0.04)), 43.0)
    for (int k = 0; k < 2; k++) { vec3 m = q - vec3(k == 0 ? -1.4 : 1.4, 1.42, 0.0); UN(sdBox(m, vec3(0.62, 0.38, 0.04)), 7.0) UN(sdBox(m - vec3(0.0, -0.5, -0.06), vec3(0.04, 0.14, 0.03)), 7.0) UN(sdBox(m - vec3(0.0, -0.62, 0.0), vec3(0.2, 0.02, 0.14)), 7.0) }
    vec3 b = p - vec3(52.6, 0.64, -5.6); float by = b.y - 0.11 - 0.22 * clamp(floor((b.y - 0.11) / 0.22 + 0.5), 0.0, 3.0);
    UN(sdBox(vec3(b.x, by, b.z), vec3(0.42, 0.1, 0.32)) - 0.01, 62.0)
  } }
  // ---- the Times Square screen's frame
  if ((gMask & 32) != 0) { NEAR(sdBox(p - gC[5], gH[5])) {
    vec3 q = p - vec3(77.5, 5.8, ZW + 0.12); UN(max(sdBox(q, vec3(13.5, 5.1, 0.12)), -sdBox(q - vec3(0.0, 0.0, 0.1), vec3(13.2, 4.8, 0.12))), 7.0)
  } }
  if ((gMask & 64) != 0) { NEAR(sdBox(p - gC[6], gH[6])) {
    for (int k = 0; k < 3; k++) UN(sdBox(p - vec3(63.5 + 0.9 * float(k), 0.9 - 0.13 * float(k), 8.0 + 0.2 * float(k)), vec3(0.42, 0.26 - 0.13 * float(k) * 0.5, 0.3)) - 0.02, 7.0)
    vec3 t = p - vec3(72.0, 0.64, 8.2); for (int k = 0; k < 3; k++) { float a = float(k) * 2.094; UN(sdSeg(t, vec3(0.0, 1.35, 0.0), vec3(cos(a) * 0.45, 0.0, sin(a) * 0.45)) - 0.018, 7.0) } UN(sdBox(t - vec3(0.0, 1.55, 0.0), vec3(0.22, 0.15, 0.12)), 7.0)
    UN(sdBox(p - vec3(80.0, 0.68, 7.8), vec3(0.35, 0.04, 1.0)) - 0.01, 13.0)
  } }
  if ((gMask & 128) != 0) { NEAR(sdBox(p - gC[7], gH[7])) { float cx = mod(p.x, 7.4) - 3.7; if (p.x > GX + 1.0) { UN(sdBox(vec3(cx, p.y - 4.5, p.z - ZW - 0.22), vec3(0.18, 4.5, 0.04)), 43.0) UN(sdBox(vec3(cx, p.y - 4.5, p.z - ZW - 0.12), vec3(0.035, 4.5, 0.12)), 43.0) } } }
  return r;
}
vec3 plSetLamps(vec3 p, vec3 N){
  vec3 E = vec3(0.0); if (p.z < ZW - 0.2) return E;
  vec3 led = vec3(0.86, 0.92, 1.0) * SUN * 0.07; float j0 = floor(p.x / 7.4 - 0.5);
  for (int i = 0; i < 2; i++) for (int k = 0; k < 2; k++) E += plLamp(p, N, vec3((j0 + float(i)) * 7.4 + 3.7, 10.35, k == 0 ? -4.0 : -11.0), led, 0.04, 1.0);
  E += plLamp(p, N, vec3(77.5, 6.3, ZW + 2.0), vec3(0.45, 0.65, 1.0) * SUN * 0.1, 0.012, 0.0);   // the Times Square screen
  E += plLamp(p, N, vec3(24.0, 3.0, -15.0), vec3(0.3, 0.55, 1.0) * SUN * 0.05, 0.12, 0.0);         // the world map in mission control
  E += plLamp(p, N, vec3(58.6, 6.8, ZW + 1.0), vec3(1.0, 0.92, 0.6) * SUN * 0.04, 0.08, 0.0);      // the RKLB board
  if (p.x > GX - 2.0) for (int k = 0; k < 3; k++) E += plLamp(p, N, vec3(54.0 + 3.0 * float(k), 0.9, ZW + 0.5), vec3(1.0, 0.75, 0.5) * SUN * 0.03, 0.3, 0.0);   // uplights at the wall's foot
  return E + vec3(0.5, 0.55, 0.75) * SUN * 0.006;
}
void plSetFloor(vec3 p, vec3 N, float n, inout vec3 alb, inout float rough, inout float spec, inout float gloss, inout vec3 emit){
  alb = vec3(0.2, 0.21, 0.24) * (0.85 + 0.25 * n) * (0.9 + 0.1 * textureLod(uN2, p.xz / 8.0, 0.0).g);
  if (N.y > 0.5) {
    float bx = min(min(abs(p.x - 16.0), abs(p.x - 30.6)), min(abs(p.x - 42.0), abs(p.x - 54.0)));
    float red = max(smoothstep(0.07, 0.04, abs(p.z + 8.4)), smoothstep(0.07, 0.04, bx) * step(p.z, -8.4));
    alb = mix(alb, vec3(0.5, 0.03, 0.04), red);
    float hz = smoothstep(1.45, 1.5, p.z) * smoothstep(1.75, 1.7, p.z); alb = mix(alb, step(0.5, fract((p.x + p.z) / 0.5)) > 0.5 ? vec3(0.6, 0.47, 0.04) : vec3(0.02), hz);
  } else alb *= 0.7;
  rough = 0.22; spec = 0.6; gloss = 0.55;
}
void plSetMat(float m, vec3 p, vec3 N, float n, float n2, inout vec3 alb, inout float rough, inout float spec, inout float gloss, inout vec3 emit){
  if (m < 42.5) { float sx = fract(p.x / 1.5); alb = vec3(0.1, 0.12, 0.19) * (0.9 + 0.15 * n) * mix(0.6, 1.0, smoothstep(0.0, 0.01, sx) * smoothstep(1.0, 0.99, sx)); if (min(abs(p.y - 4.2), abs(p.y - 8.4)) < 0.03) alb *= 0.35; rough = 0.5; spec = 0.3; }   // dark blue wall panels, reveals across them
  else if (m < 43.5) { alb = vec3(0.13, 0.14, 0.17) * (0.85 + 0.3 * n); rough = 0.35; spec = 0.6; }                        // mullions, trusses, frames: dark grey
  else if (m < 45.5) { alb = vec3(0.07, 0.08, 0.11) * (0.85 + 0.15 * step(0.5, fract(p.x / 0.3))); rough = 0.7; spec = 0.2; }   // the roof
  else if (m < 54.5) { alb = vec3(0.55, 0.04, 0.03) * (0.55 + 0.45 * step(0.08, fract((p.y - 0.64) / 0.3))); rough = 0.35; spec = 0.5; }   // a red tool chest
  else if (m < 60.5) { alb = vec3(0.0); emit = vec3(0.5, 0.82, 1.0) * SUN * 0.025 * (0.5 + 0.5 * step(0.3, plH(floor(p.xy * vec2(9.0, 22.0))))); }   // a console's screen, blue
  else if (m < 61.5) { alb = vec3(0.0); emit = vec3(0.62, 0.9, 0.66) * SUN * 0.025 * (0.5 + 0.5 * step(0.3, plH(floor(p.xy * vec2(9.0, 22.0))))); }  // and green
  else if (m < 62.5) { float k = floor((p.y - 0.64) / 0.22); alb = k < 0.5 ? vec3(0.06, 0.1, 0.25) : k < 1.5 ? vec3(0.45, 0.03, 0.06) : k < 2.5 ? vec3(0.06, 0.1, 0.25) : vec3(0.06, 0.22, 0.11); rough = 0.4; spec = 0.3; }   // the binders
  else { alb = vec3(0.6, 0.32, 0.18) * (0.85 + 0.3 * n); rough = 0.25; spec = 1.0; gloss = 0.5; }   // copper
}
/** Out through the glass: palms along the street, low buildings beyond, the port's container cranes on the skyline. */
float plPalm(vec2 q, float h){
  float t = clamp(q.y / h, 0.0, 1.0), lean = 0.04 * h * t * t;
  float trunk = max(abs(q.x - lean) - mix(0.16, 0.09, t), max(-q.y, q.y - h));
  vec2 c = q - vec2(0.04 * h, h); float a = atan(c.y, c.x), lob = pow(abs(cos(a * 6.5 + h)), 1.5);
  return min(min(trunk, length(c) - 1.9 * (0.45 + 0.55 * lob)), max(abs(c.x) - 0.5, abs(c.y + 1.2) - 1.2));
}
float plPalms(vec2 q, float pitch){ float d = 1e9; for (int k = -1; k <= 1; k++) { float id = floor(q.x / pitch) + float(k), h = 15.0 + 8.0 * plH(vec2(id, 4.0 + pitch)); if (plH(vec2(id, 9.0)) < 0.25) continue; d = min(d, plPalm(q - vec2(id * pitch + 0.5 * pitch + 3.0 * (plH(vec2(id, 6.0)) - 0.5), 0.0), h)); } return d; }
float plBlocks(float x){ float id = floor(x / 16.0), h = plH(vec2(id, 2.0)) < 0.2 ? 0.0 : 5.0 + 13.0 * plH(vec2(id, 3.0)) * plH(vec2(id, 5.0)); return h > 0.0 && plH(vec2(id, 8.0)) > 0.5 && abs(fract(x / 16.0) - 0.4) < 0.12 ? h + 1.6 : h; }   // rooftop plant on half of them
float plCrane(vec2 q){
  float d = sdBox(vec3(abs(q.x) - 12.0, q.y - 22.0, 0.0), vec3(1.0, 22.0, 1.0));
  d = min(d, sdBox(vec3(q.x, q.y - 42.0, 0.0), vec3(13.0, 2.0, 1.0))); d = min(d, sdBox(vec3(q.x + 18.0, q.y - 49.5, 0.0), vec3(44.0, 1.6, 1.0)));
  d = min(d, min(sdSeg2(q, vec2(-8.0, 51.0), vec2(0.0, 74.0)), sdSeg2(q, vec2(8.0, 51.0), vec2(0.0, 74.0))) - 0.9);
  d = min(d, min(sdSeg2(q, vec2(0.0, 74.0), vec2(-60.0, 51.0)), sdSeg2(q, vec2(0.0, 74.0), vec2(25.0, 51.0))) - 0.6);
  return d;
}
float plCranes(float x, float y){ float id = clamp(floor((x + 500.0) / 150.0 + 0.5), 0.0, 7.0); if (id == 3.0) return 1e9; return plCrane(vec2(x + 500.0 - id * 150.0, y)); }
float plSetFar(vec3 ro, vec3 rd){
  if (rd.z > -0.02 || rd.y < -0.25) return 1e9;
  float t1 = (-38.0 - ro.z) / rd.z; vec3 a = ro + rd * t1; if (a.y > 0.0 && plPalms(a.xy, 9.0) < 0.0) return t1;
  float t4 = (-75.0 - ro.z) / rd.z; vec3 a4 = ro + rd * t4; if (a4.y > 0.0 && plPalms(a4.xy, 13.0) < 0.0) return t4;
  float t2 = (-230.0 - ro.z) / rd.z; vec3 b = ro + rd * t2; if (b.y > 0.0 && b.y < plBlocks(b.x)) return t2;
  float t3 = (-1500.0 - ro.z) / rd.z; vec3 c = ro + rd * t3; if (c.y > 0.0 && c.y < 80.0 && plCranes(c.x, c.y) < 0.0) return t3;
  return 1e9;
}
vec3 plSetOutside(vec3 p, vec3 rd, float t){
  vec3 N = vec3(0.0, 1.0, 0.0), alb, emit = vec3(0.0);
  if (p.y > 0.01 && p.z < -1000.0) { alb = vec3(0.05, 0.045, 0.05); N = vec3(0.0, 0.0, 1.0); }                                  // the cranes, against the dawn
  else if (p.y > 0.01 && p.z < -100.0) { alb = vec3(0.08, 0.07, 0.08) * (0.8 + 0.4 * plH(vec2(floor(p.x / 16.0), 1.0))) * (0.8 + 0.5 * smoothstep(0.0, 18.0, p.y)); N = vec3(0.0, 0.0, 1.0);   // the buildings, a few windows lit
    vec2 w = fract(vec2(p.x / 1.2, p.y / 3.2)); if (w.x > 0.25 && w.x < 0.75 && w.y > 0.3 && w.y < 0.75 && plH(floor(vec2(p.x / 1.2, p.y / 3.2))) > 0.9) emit = vec3(1.0, 0.75, 0.45) * SUN * 0.003; }
  else if (p.y > 0.01) { alb = vec3(0.02, 0.025, 0.02); N = normalize(vec3(0.0, 0.3, 1.0)); }                                   // a palm
  else { alb = vec3(0.09, 0.09, 0.1) * (0.8 + 0.4 * plN(p.xz / 5.0)); if (abs(p.z + 30.0) < 0.07 && fract(p.x / 6.0) < 0.5) alb = vec3(0.45, 0.4, 0.2); }   // the street
  vec3 E = plSunC() * max(dot(N, uSun), 0.0) + plSky(N) * 4.4;
  return alb / PI * E + emit;
}
vec3 plSetSky(vec3 rd){ return vec3(0.0); }
vec3 plSetEnv(vec3 p, vec3 R){                                                 // the strips overhead, the dawn through the glass, the screen on the far wall
  vec3 c = vec3(0.01, 0.012, 0.02) * SUN * (0.6 + 0.4 * R.y);
  if (R.y > 0.05) { vec3 q = p + R * ((10.37 - p.y) / R.y); float lx = floor(q.x / 7.4) * 7.4 + 3.7;
    c += vec3(1.0, 0.98, 0.94) * SUN * 1.4 * plLampK() * step(abs(q.x - lx), 1.9) * max(step(abs(q.z + 4.0), 0.09), step(abs(q.z + 11.0), 0.09)); }
  if (R.z < -0.05) { vec3 q = p + R * ((ZW - p.z) / R.z);
    if (q.x < GX && q.y > 0.64 && q.y < HC && abs(mod(q.x, 1.8) - 0.9) > 0.05) c = plSkyR(R) * vec3(0.5, 0.58, 0.62);
    else if (abs(q.x - 77.5) < 13.2 && abs(q.y - 5.8) < 4.8) c = vec3(0.3, 0.45, 0.9) * SUN * 0.05; }
  return c;
}
vec4 plSetHaze(){ return vec4(vec3(0.012, 0.009, 0.007) * SUN, 0.006); }
vec3 plSetGlassT(vec3 ro, vec3 rd, float tHit){
  if (rd.z > -0.01) return vec3(1.0); float tg = (ZW - 0.1 - ro.z) / rd.z; vec3 g = ro + rd * tg;
  return tHit > tg + 0.05 && g.x < GX && g.y > 0.64 && g.y < HC ? vec3(0.5, 0.58, 0.62) : vec3(1.0);
}
vec3 plSetVol(vec3 ro, vec3 rd, float tHit){
  if (dbg(64.0) || rd.z > -0.01) return vec3(0.0);
  // the low sun through the glass: the air of the hall lit gold, striped by the mullions
  float ta = max((ZF - ro.z) / rd.z, 0.0), tb = min((ZW - ro.z) / rd.z, tHit), L = 0.0; vec3 col = vec3(0.0);
  if (tb > ta && uSun.z < -0.05) { float jit = ign(gl_FragCoord.xy + 3.0, uFrame), dt = (tb - ta) / 6.0;
    for (int i = 0; i < 6; i++) { vec3 x = ro + rd * (ta + (float(i) + jit) * dt), q = x + uSun * ((ZW - x.z) / uSun.z);
      L += step(q.x, GX) * step(0.75, q.y) * step(q.y, HC - 0.1) * step(0.16, abs(mod(q.x, 1.8) - 0.9)) * step(0.14, min(abs(q.y - 3.4), abs(q.y - 7.6))) * dt; }
    col = plSunC() * L * 0.00018 * (0.3 + hg(dot(rd, uSun), 0.6)); }
  // the glass: a faint sheen
  float tg = (ZW - ro.z) / rd.z; if (tg < tHit + 0.5) { vec3 g = ro + rd * tg; if (g.x < GX && g.y > 0.64 && g.y < HC) col += vec3(0.5, 0.6, 0.8) * SUN * 0.001; }
  return col;
}
`;

// ---------------------------------------------------------------- 5: Mount Wellington before dawn, 21 June 2024: the street, the portal, the gallery, mission control
const CONTROL = /* glsl */ `
#define ZW -14.0
#define HC 9.0
#define BX 30.4                 // where the building starts: the street is to the left of it
#define GL 72.4                 // the glass between the gallery and mission control
float zBack(float x){ return -6.0 + (x - 31.6) * 0.16; }   // the portal's back wall, coming forward as it goes in
float yCeil(float x){ return 8.6 - (x - 31.6) * 0.17; }    // its ceiling, coming down
void plSetGroups(){
  gC[2] = vec3(14.5, 3.3, -8.9); gH[2] = vec3(15.6, 3.3, 4.8);     // the street: lamps, two parked cars, the gate post
  gC[3] = vec3(36.3, 5.0, -0.5); gH[3] = vec3(4.75, 5.0, 13.6);    // the entry portal
  gC[4] = vec3(46.1, 6.6, -8.5); gH[4] = vec3(5.2, 6.6, 5.6);      // reception: the model Electron, the desk, red seats, the Oculus and its nozzle
  gC[5] = vec3(61.45, 3.1, -11.0); gH[5] = vec3(10.3, 3.8, 3.1);   // the gallery: its tiers, the screens' bezels, two dark forms
  gC[6] = vec3(GL, 4.9, -8.3); gH[6] = vec3(0.5, 4.3, 5.8);        // the glass's frame
  gC[7] = vec3(90.0, 4.0, -10.0); gH[7] = vec3(16.5, 4.0, 4.2);    // mission control: the big wall, the consoles, the people at them
  gC[8] = vec3(46.0, 0.8, 7.6); gH[8] = vec3(60.0, 0.8, 1.2);      // near the camera: flax by the kerb, a row of consoles with their backs to us
}
float plSetIndoors(vec3 p){ return p.x > BX && p.z > ZW - 0.2 ? 1.0 : 0.0; }
float plSetTrench(){ return -2.2; }   // the drain is open only at the kerb
vec2 plSetSD(vec3 p, float best){
  vec2 r = vec2(best, -1.0);
  // ---- the shell: the roof from the corner on, the back wall inside, the corner's dark cladding and its red line; a low wall to the car park
  UN(max(sdBox(p - vec3(0.5 * (BX + LW + 60.0), HC + 0.3, 0.5 * (ZW - 0.8 + ZF)), vec3(0.5 * (LW + 60.0 - BX), 0.3, 0.5 * (ZF - ZW + 0.8))), 2.0 - length(p.xz - vec2(48.8, -8.0))), 78.0)   // the Oculus through it
  UN(sdBox(p - vec3(0.5 * (BX + LW + 60.0), 0.5 * HC, ZW - 0.4), vec3(0.5 * (LW + 60.0 - BX), 0.5 * HC + 0.3, 0.4)), 79.0)
  UN(sdBox(p - vec3(BX + 0.6, 0.5 * (HC + 0.6), 0.5 * (ZW - 2.6)), vec3(0.6, 0.5 * (HC + 0.6), 0.5 * (-2.6 - ZW))), 70.0)
  UN(sdBox(p - vec3(BX + 1.0, 0.5 * (HC + 0.6), -2.585), vec3(0.025, 0.5 * (HC + 0.6), 0.02)), 82.0)
  UN(sdBox(p - vec3(0.5 * (BX - 60.0), 1.1, -13.6), vec3(0.5 * (BX + 60.0), 0.5, 0.2)), 70.0)
  // ---- the street: three lamps, two cars parked (one with its lights on), a plain gate post
  if ((gMask & 4) != 0) { NEAR(sdBox(p - gC[2], gH[2])) {
    float lx = clamp(floor((p.x - 4.0) / 11.0 + 0.5), 0.0, 2.0) * 11.0 + 4.0; vec3 l = p - vec3(lx, 0.64, -4.6);
    UN(sdCyl(l - vec3(0.0, 2.8, 0.0), 0.07, 2.8), 5.0) UN(sdBox(l - vec3(0.55, 5.6, 0.0), vec3(0.55, 0.04, 0.04)), 5.0) UN(sdBox(l - vec3(1.0, 5.55, 0.0), vec3(0.32, 0.06, 0.13)), 43.0) UN(sdBox(l - vec3(1.0, 5.48, 0.0), vec3(0.26, 0.01, 0.09)), 21.0)
    for (int k = 0; k < 2; k++) { vec3 c = p - vec3(k == 0 ? 11.0 : 22.5, 0.64, -9.6); c.x *= k == 0 ? 1.0 : -1.0;
      UN(max(sdBox(c - vec3(0.0, 0.62, 0.0), vec3(2.1, 0.3, 0.86)) - 0.14, 0.44 - length(vec2(abs(c.x) - 1.35, c.y - 0.34))), k == 0 ? 80.0 : 81.0) UN(sdBox(vec3(c.x + 0.25 + 0.25 * (c.y - 1.0) * sign(c.x + 0.25), c.y - 1.15, c.z), vec3(0.95, 0.26, 0.78)) - 0.12, 15.0)
      UN(sdBox(vec3(c.x + 2.22, c.y - 0.75, abs(c.z) - 0.62), vec3(0.03, 0.07, 0.16)), 84.0)
      UN(length(vec3(abs(c.x) - 1.35, c.y - 0.34, abs(c.z) - 0.8)) - 0.32, 25.0)
      if (k == 0) UN(sdBox(vec3(c.x - 2.22, c.y - 0.72, abs(c.z) - 0.6), vec3(0.03, 0.08, 0.15)), 23.0) }
    UN(sdBox(p - vec3(28.8, 1.44, -12.4), vec3(0.6, 0.8, 0.25)), 70.0) UN(sdBox(p - vec3(28.8, 1.6, -12.13), vec3(0.45, 0.02, 0.02)), 10.0)
  } }
  // ---- the entry portal: one seamless white surface, its ceiling rising and its wall coming forward as it goes in; rings of light across it; the motto in its wall
  if ((gMask & 8) != 0) { NEAR(sdBox(p - gC[3], gH[3])) {
    float m = max(abs(p.x - 36.3) - 4.7, min((p.z - zBack(p.x)) * 0.98, yCeil(p.x) - p.y));
    UN(max(max(m, p.y - HC - 0.6), p.z - ZF), 71.0)
    float rx = abs(mod(p.x - 32.0, 1.15) - 0.575) + step(40.6, p.x) * 9.0;   // the rings of light, every 1.15 m
    UN(max(max(abs(p.x - 37.0) - 2.75, abs(p.y - 3.3) - 0.85), abs((p.z - zBack(p.x)) * 0.98 - 0.04) - 0.04), 73.0)   // the motto's dark panel
    UN(max(sdBox(vec3(rx, 0.0, 0.0), vec3(0.03, 1.0, 1.0)), abs(min((p.z - zBack(p.x)) * 0.98, yCeil(p.x) - p.y)) - 0.02), 83.0)
    UN(length(vec2((p.z - zBack(p.x)) * 0.98, p.y - yCeil(p.x))) - 0.06 + step(4.7, abs(p.x - 36.3)) * 9.0, 83.0)
  } }
  // ---- reception: the scale-model Electron up through the ceiling, the desk, red seats; the Oculus overhead with a nozzle hung in it
  if ((gMask & 16) != 0) { NEAR(sdBox(p - gC[4], gH[4])) {
    vec3 e = p - vec3(44.0, 0.0, -9.5); UN(sdCyl(e - vec3(0.0, 0.85, 0.0), 0.7, 0.21), 6.0) UN(sdCyl(e - vec3(0.0, 5.3, 0.0), 0.35, 4.25), 14.0)
    UN(sdBox(p - vec3(46.8, 1.15, -6.8), vec3(1.4, 0.5, 0.45)) - 0.05, 6.0) UN(sdBox(p - vec3(46.8, 1.72, -6.75), vec3(1.5, 0.04, 0.55)), 6.0)
    vec3 s = p - vec3(42.6, 0.64, -11.6); UN(sdBox(s - vec3(0.0, 0.25, 0.0), vec3(1.4, 0.25, 0.7)) - 0.05, 75.0) UN(sdBox(s - vec3(0.0, 0.7, -0.55), vec3(1.4, 0.45, 0.15)) - 0.05, 75.0)
    for (int k = 0; k < 2; k++) { vec3 cq = s - vec3(k == 0 ? -0.75 : 0.75, 3.0, -0.3); cq.xy = plRot(k == 0 ? 0.5 : -0.5) * cq.xy; UN(sdBox(cq, vec3(0.9, 0.08, 1.0)), 75.0) }
    UN(length(vec2(length(e.xz) - 0.75, e.y - 1.08)) - 0.025, 85.0)
    vec3 o = p - vec3(48.8, 0.0, -8.0); float orr = length(o.xz);
    { float ry = o.y - 9.5 - 0.6 * clamp(floor((o.y - 9.5) / 0.6 + 0.5), 0.0, 4.0), k = clamp(floor((o.y - 9.5) / 0.6 + 0.5), 0.0, 4.0); UN(max(max(abs(ry) - 0.18, 2.0 + 0.22 * k - orr), orr - 2.9 - 0.22 * k), 72.0) }
    UN(sdCyl(o - vec3(0.0, 12.5, 0.0), 2.4, 0.08), 23.0)
    UN(sdCone(o - vec3(0.0, 6.45, 0.0), 0.45, 0.75, 0.2), 8.0) UN(sdCyl(o - vec3(0.0, 7.05, 0.0), 0.22, 0.15), 8.0)
    UN(min(sdSeg(o, vec3(-0.15, 7.2, 0.0), vec3(-0.6, 11.5, 0.0)), sdSeg(o, vec3(0.15, 7.2, 0.0), vec3(0.6, 11.5, 0.0))) - 0.012, 7.0)
  } }
  // ---- the gallery: tiers up the back with red light along their edges, the screens' bezels, two dark forms
  if ((gMask & 32) != 0) { NEAR(sdBox(p - gC[5], gH[5])) {
    for (int k = 0; k < 3; k++) { float z1 = -12.4 + 1.6 * float(k), top = 0.64 - 0.43 * float(k);
      UN(sdBox(p - vec3(61.5, 0.5 * (top - 0.64), 0.5 * (ZW + z1)), vec3(9.4, 0.5 * (top + 0.64), 0.5 * (z1 - ZW))), 73.0)
      UN(sdBox(p - vec3(61.5, top - 0.03, z1 + 0.01), vec3(9.4, 0.025, 0.02)), 82.0) }
    for (int k = 0; k < 2; k++) UN(sdBox(p - vec3(k == 0 ? 56.4 : 66.2, 4.4, ZW + 0.05), vec3(3.35, 2.45, 0.05)), 7.0)
    for (int k = 0; k < 2; k++) UN(sdBox(p - vec3(k == 0 ? 51.6 : 71.3, 4.0, ZW + 0.03), vec3(0.025, 4.6, 0.02)), 82.0)
    for (int k = 0; k < 2; k++) { vec3 f = p - vec3(k == 0 ? 53.0 : 70.2, -0.64, -8.4); f.xz = plRot(0.785) * f.xz; UN(max(sdBox(f - vec3(0.0, 1.6, 0.0), vec3(0.7, 1.6, 0.7)) , (abs(f.x) + abs(f.z)) * 0.5 + (f.y - 3.2) * 0.25), 7.0) }
  } }
  // ---- the glass into mission control: its frame, a red line at its edge
  if ((gMask & 64) != 0) { NEAR(sdBox(p - gC[6], gH[6])) {
    float mz = p.z + 2.8 + 2.25 * clamp(floor((-2.8 - p.z) / 2.25 + 0.5), 0.0, 5.0);
    UN(sdBox(vec3(p.x - GL, p.y - 0.5 * (HC + 0.64), mz), vec3(0.05, 0.5 * (HC - 0.64), 0.05)), 43.0) UN(sdBox(p - vec3(GL, HC - 0.12, -8.4), vec3(0.06, 0.12, 5.6)), 43.0)
    UN(sdBox(p - vec3(GL - 0.12, 0.5 * (HC + 0.64), -2.78), vec3(0.02, 0.5 * (HC - 0.64), 0.02)), 82.0)
  } }
  // ---- mission control: the big wall's bezel, two rows of consoles, people in black at some of them
  if ((gMask & 128) != 0) { NEAR(sdBox(p - gC[7], gH[7])) {
    UN(sdBox(p - vec3(92.0, 5.2, ZW + 0.06), vec3(11.6, 2.4, 0.06)), 7.0) UN(sdBox(p - vec3(90.0, 8.7, ZW + 0.04), vec3(16.0, 0.02, 0.03)), 86.0)
    for (int k = 0; k < 2; k++) { vec3 d = p - vec3(90.0, 0.64 + (k == 0 ? 0.3 : 0.0), k == 0 ? -10.4 : -7.2); float dx = d.x - 3.2 * clamp(floor(d.x / 3.2 + 0.5), -4.0, 4.0), id = clamp(floor(d.x / 3.2 + 0.5), -4.0, 4.0);
      if (k == 0) UN(sdBox(p - vec3(90.0, 0.79, -10.6), vec3(14.6, 0.15, 1.3)), 43.0)
      UN(sdBox(vec3(d.x, d.y - 0.74, d.z), vec3(14.2, 0.04, 0.45)), 43.0) UN(sdBox(vec3(d.x, d.y - 0.37, d.z - 0.32), vec3(14.2, 0.37, 0.04)), 43.0)
      UN(sdBox(vec3(abs(dx) - 0.5, d.y - 1.08, d.z + 0.15), vec3(0.4, 0.25, 0.03)), mod(id + float(k), 2.0) < 0.5 ? 60.0 : 61.0)
      if (plH(vec2(id, float(k) + 3.0)) > 0.4 && !gCheap) { UN(sdSeg(d, vec3(d.x - dx, 0.55, 0.85), vec3(d.x - dx, 1.0, 0.9)) - 0.2, 7.0) UN(length(d - vec3(d.x - dx, 1.35, 0.92)) - 0.13, 7.0) UN(sdBox(d - vec3(d.x - dx, 0.95, 1.18), vec3(0.25, 0.35, 0.04)), 43.0) } }
  } }
  if ((gMask & 256) != 0) { NEAR(sdBox(p - gC[8], gH[8])) {
    if (p.x < BX) { float fx = clamp(floor((p.x - 3.0) / 7.0 + 0.5), 0.0, 3.0) * 7.0 + 3.0; vec3 f = p - vec3(fx, 0.64, 7.6);   // flax, by the kerb
      float a = atan(f.z, f.x), lb = abs(fract(a * 1.27 + fx) - 0.5); UN(max(length(f.xz) - 0.55 * (1.0 - f.y / 1.5) - 0.06, -f.y) + lb * 0.08 * f.y, 12.0) }
    else if (p.x > GL + 2.0) { vec3 d = p - vec3(90.0, 0.64, 7.4); UN(sdBox(d - vec3(0.0, 0.53, 0.0), vec3(13.0, 0.53, 0.4)), 43.0) }   // low enough to pass under the play   // a row of consoles with their backs to us
  } }
  return r;
}
vec3 plSetLamps(vec3 p, vec3 N){
  vec3 E = vec3(0.0), wh = vec3(0.92, 0.96, 1.0);
  if (p.x < BX + 6.0) { float lx = clamp(floor((p.x - 4.0) / 11.0 + 0.5), 0.0, 2.0) * 11.0 + 4.0;   // the street lamps: the nearest two
    E += plLamp(p, N, vec3(lx + 1.0, 6.0, -4.6), wh * SUN * 0.5, 0.05, 1.0) + plLamp(p, N, vec3(clamp(lx + (p.x > lx ? 11.0 : -11.0), 4.0, 26.0) + 1.0, 6.0, -4.6), wh * SUN * 0.5, 0.05, 1.0);
    E += plLamp(p, N, vec3(13.3, 1.3, -9.6), vec3(1.0, 0.92, 0.75) * SUN * 0.04, 0.2, 0.0); }   // a car's headlights
  if (p.x > BX - 8.0 && p.x < 42.0) E += plLamp(p, N, vec3(36.3, 3.8, -2.4), wh * SUN * 0.11, 0.04, 0.0) + plLamp(p, N, vec3(39.0, 3.0, -1.5), wh * SUN * 0.05, 0.06, 0.0);   // the portal's own glow, out onto the street
  if (p.x > 40.0 && p.x < 52.0) { E += plLamp(p, N, vec3(48.8, 10.5, -8.0), vec3(1.0, 0.9, 0.75) * SUN * 0.3, 0.025, 1.0) + plLamp(p, N, vec3(45.5, 8.6, -5.0), wh * SUN * 0.05, 0.05, 1.0) + plLamp(p, N, vec3(42.6, 2.2, -12.6), vec3(1.0, 0.08, 0.06) * SUN * 0.05, 0.2, 0.0); }   // the Oculus, reception, red on the wall behind the seats
  if (p.x > 50.0 && p.x < 73.0) { E += plLamp(p, N, vec3(61.5, 0.5, -9.0), vec3(1.0, 0.1, 0.08) * SUN * 0.012, 0.04, 0.0);                     // the gallery: the red tiers, the screens
    E += plLamp(p, N, vec3(56.4, 4.4, -12.6), vec3(0.4, 0.7, 1.0) * SUN * 0.05, 0.06, 0.0) + plLamp(p, N, vec3(66.2, 4.4, -12.6), vec3(0.6, 0.7, 1.0) * SUN * 0.04, 0.06, 0.0); }
  if (p.x > GL - 1.0) { E += plLamp(p, N, vec3(92.0, 5.2, -12.4), vec3(0.6, 0.75, 1.0) * SUN * 0.2, 0.015, 0.0) + plLamp(p, N, vec3(floor(p.x / 4.0 + 0.5) * 4.0, HC - 0.1, -6.0), wh * SUN * 0.05, 0.12, 1.0); }   // the big wall, downlights
  return E;
}
void plSetFloor(vec3 p, vec3 N, float n, inout vec3 alb, inout float rough, inout float spec, inout float gloss, inout vec3 emit){
  rough = 0.3; spec = 0.5; gloss = 0.3;
  if (p.x < BX) {                                                             // the footpath, the kerb, the road, wet with dew
    vec2 j = fract(p.xz / 0.6); alb = vec3(0.24, 0.24, 0.25) * (0.8 + 0.3 * n) * mix(0.7, 1.0, smoothstep(0.0, 0.04, min(min(j.x, 1.0 - j.x), min(j.y, 1.0 - j.y))));
    if (p.z < -6.0) alb = vec3(0.4, 0.4, 0.41) * (0.85 + 0.2 * n); if (p.z < -6.25) { alb = vec3(0.06, 0.06, 0.065) * (0.8 + 0.4 * n); if (abs(p.z + 9.9) < 0.07 && fract(p.x / 4.0) < 0.5) alb = vec3(0.6); }
    rough = 0.25; gloss = 0.45;
  } else if (p.x < 31.6) { alb = vec3(0.03); }
  else if (p.x < 41.0) { alb = vec3(0.8, 0.82, 0.85) * (0.95 + 0.05 * n); rough = 0.15; spec = 0.5; gloss = 0.5;   // the portal's floor, white; its rings of light run across it
    float rx = abs(mod(p.x - 32.0, 1.15) - 0.575) + step(40.6, p.x) * 9.0; if (N.y > 0.5 && rx < 0.03 && p.z < 0.0) emit = vec3(0.9, 0.95, 1.0) * SUN * 0.25; }
  else if (p.x < 51.2) { alb = vec3(0.07, 0.07, 0.08) * (0.8 + 0.4 * n); rough = 0.12; spec = 0.8; gloss = 0.7;   // reception: black and glossy, red light let into it
    if (N.y > 0.5 && (abs(p.z + 3.2) < 0.03 || abs(p.z + 3.2 + (p.x - 41.0) * 0.6) < 0.03 && p.z < -3.2)) emit = vec3(1.0, 0.06, 0.04) * SUN * 0.3; }
  else if (p.x < 71.68) { alb = vec3(0.02, 0.02, 0.025) * (0.8 + 0.4 * n); rough = 0.2; spec = 0.6; gloss = 0.5;   // the gallery: near darkness, a red ribbon along its edge
    if (N.y > 0.5 && abs(p.z - 2.0) < 0.03) emit = vec3(1.0, 0.06, 0.04) * SUN * 0.3; if (N.y < 0.5 && p.y > 0.58) emit = vec3(1.0, 0.06, 0.04) * SUN * 0.22; }
  else { vec2 t = floor(p.xz / 0.6); alb = vec3(0.085, 0.09, 0.11) * (0.85 + 0.25 * mod(t.x + t.y, 2.0)) * (0.8 + 0.4 * n); rough = 0.9; spec = 0.1; gloss = 0.0; }   // mission control: carpet tiles
  if (N.y < 0.5 && p.x > BX) alb *= 0.8;
}
void plSetMat(float m, vec3 p, vec3 N, float n, float n2, inout vec3 alb, inout float rough, inout float spec, inout float gloss, inout vec3 emit){
  if (m < 43.5) { alb = vec3(0.08, 0.085, 0.1) * (0.85 + 0.3 * n); rough = 0.35; spec = 0.6; }                             // frames, desks: dark grey
  else if (m < 61.5) { alb = vec3(0.0); emit = (m < 60.5 ? vec3(0.5, 0.82, 1.0) : vec3(0.62, 0.95, 0.66)) * SUN * 0.02 * (0.35 + 0.65 * step(0.35, plH(floor(p.xy * vec2(10.0, 24.0))))); }   // console screens, something on them
  else if (m < 70.5) { alb = vec3(0.03, 0.032, 0.04) * (0.85 + 0.3 * n) * (0.8 + 0.2 * step(0.04, fract(p.z / 1.2))); rough = 0.5; spec = 0.3; }   // dark cladding
  else if (m < 71.5) { alb = vec3(0.82, 0.84, 0.88) * (0.96 + 0.05 * n); rough = 0.18; spec = 0.5; gloss = 0.35; }          // the portal: seamless white
  else if (m < 72.5) { alb = vec3(0.62, 0.64, 0.68) * (0.92 + 0.1 * n); rough = 0.5; spec = 0.3; }                          // light grey
  else if (m < 73.5) { alb = vec3(0.04) * (0.8 + 0.4 * n); rough = 0.3; spec = 0.5; gloss = 0.3; }                          // near black, glossy
  else if (m < 75.5) { alb = vec3(0.5, 0.02, 0.03) * (0.9 + 0.2 * n); rough = 0.3; spec = 0.5; gloss = 0.3; }               // red seats
  else if (m < 78.5) { alb = N.y > -0.5 ? vec3(0.03, 0.032, 0.04) * (0.85 + 0.3 * n) : p.x < 41.0 ? vec3(0.8, 0.82, 0.85) : p.x < 51.2 ? vec3(0.75, 0.77, 0.8) : vec3(0.02, 0.02, 0.025); rough = 0.6; spec = 0.2; }   // the ceilings; the roof's outside, dark
  else if (m < 79.5) { alb = p.x < 41.0 ? vec3(0.8, 0.82, 0.85) : p.x < 51.2 ? vec3(0.62, 0.64, 0.68) : p.x < GL ? vec3(0.018, 0.018, 0.022) : vec3(0.03, 0.04, 0.07); alb *= 0.92 + 0.1 * n; rough = 0.5; spec = 0.3; }   // the back walls
  else if (m < 80.5) { alb = vec3(0.12, 0.14, 0.2) * (0.9 + 0.1 * n); rough = 0.2; spec = 0.9; gloss = 0.5; }               // a car, blue-grey
  else if (m < 81.5) { alb = vec3(0.22, 0.05, 0.05) * (0.9 + 0.1 * n); rough = 0.2; spec = 0.9; gloss = 0.5; }              // a car, dark red
  else if (m < 82.5) { alb = vec3(0.0); emit = vec3(1.0, 0.06, 0.04) * SUN * 0.3; }                                         // red LED strip
  else if (m < 83.5) { alb = vec3(0.0); emit = vec3(0.9, 0.95, 1.0) * SUN * 0.14; }                                        // the portal's rings of light
  else if (m < 84.5) { alb = vec3(0.0); emit = vec3(1.0, 0.05, 0.03) * SUN * 0.05; }                                         // a car's rear light
  else if (m < 85.5) { alb = vec3(0.0); emit = vec3(0.9, 0.95, 1.0) * SUN * 0.07; }                                         // the light round the model's base
  else { alb = vec3(0.0); emit = vec3(1.0, 0.06, 0.04) * SUN * 0.12; }                                                      // a red cove light
}
/** The skyline over the street: the houses of Mount Wellington, a few kitchens lit; Maungarei behind them. */
float plRoof(float x, out float h, out float w){ float id = floor(x / 12.0); w = 0.3 + 0.12 * plH(vec2(id, 5.0)); h = 3.4 + 2.6 * step(0.7, plH(vec2(id, 3.0))); float f = abs(fract(x / 12.0) - 0.5); return f < w ? h + 1.8 * (1.0 - f / w) : 0.0; }
float plTrees(float x){ return 1.5 + 11.0 * max(plN(vec2(x * 0.012, 0.4)) - 0.4, 0.0) * (0.75 + 0.25 * plN(vec2(x * 0.09, 0.2))); }
float plMount(float x){ float u = (x - 20.0) / 700.0; return max(135.0 * clamp(1.0 - pow(abs(u), 1.5), 0.0, 1.0) - 12.0 * exp(-u * u * 60.0), 0.0) + 3.0 * plN(vec2(x / 60.0, 0.1)); }
float plSetFar(vec3 ro, vec3 rd){
  if (rd.z > -0.02 || rd.y < -0.2) return 1e9;
  float t1 = (-220.0 - ro.z) / rd.z, h, w; vec3 a = ro + rd * t1; if (a.y > 0.0 && a.y < max(plRoof(a.x, h, w), plTrees(a.x))) return t1;
  float t2 = (-1800.0 - ro.z) / rd.z; vec3 b = ro + rd * t2; if (b.y > 0.0 && b.y < plMount(b.x)) return t2;
  return 1e9;
}
vec3 plSetOutside(vec3 p, vec3 rd, float t){
  vec3 N = vec3(0.0, 1.0, 0.0), alb = vec3(0.04, 0.045, 0.05) * (0.8 + 0.4 * plN(p.xz / 3.0)), emit = vec3(0.0);
  if (p.y > 0.01 && p.z < -1000.0) { alb = vec3(0.04, 0.05, 0.04) * (0.8 + 0.4 * plN(p.xy / 120.0)); N = normalize(vec3(-0.4 * sign(p.x - 20.0), 0.6, 1.0)); }   // Maungarei, in moonlight
  else if (p.y > 0.01) { float h, w, rf = plRoof(p.x, h, w), id = floor(p.x / 12.0); N = vec3(0.0, 0.3, 1.0);
    if (p.y < rf) { alb = vec3(0.05, 0.05, 0.055); vec2 g = fract(vec2(p.x / 2.0, p.y / 1.3)); if (p.y < h && p.y > 1.0 && g.x > 0.2 && g.x < 0.8 && g.y > 0.2 && g.y < 0.8 && plH(vec2(floor(p.x / 2.0), id)) > 0.86) emit = mix(vec3(1.0, 0.8, 0.5), vec3(0.75, 0.88, 1.0), step(0.95, plH(vec2(id, 1.0)))) * SUN * 0.006; }
    else alb = vec3(0.02, 0.03, 0.02); }
  N = normalize(N); vec3 E = plSetLamps(p, N) + vec3(0.55, 0.65, 1.0) * uMoon.w * SUN * max(dot(N, uMoon.xyz), 0.0) + plSky(N) * 4.4;
  return alb / PI * E + emit;
}
vec3 plSetSky(vec3 rd){
  vec3 col = stars(rd) * 1.4 + vec3(0.85, 0.55, 0.32) * SUN * 0.0007 * exp(-max(rd.y, 0.0) * 9.0) + vec3(0.25, 0.3, 0.45) * SUN * 0.00015; float md = dot(rd, uMoon.xyz);
  col += vec3(1.0, 0.98, 0.93) * SUN * 0.08 * smoothstep(0.99994, 0.99997, md) + vec3(0.6, 0.7, 1.0) * SUN * 0.004 * exp((md - 1.0) * 300.0);
  return col;
}
vec3 plSetEnv(vec3 p, vec3 R){                                                 // the street lamps' heads, the portal's white, the red and the screens inside
  vec3 c = vec3(0.002, 0.0025, 0.004) * SUN;
  if (p.x < BX) { if (R.y > 0.02) { vec3 q = p + R * ((6.1 - p.y) / R.y); float lx = clamp(floor((q.x - 5.0) / 11.0 + 0.5), 0.0, 2.0) * 11.0 + 5.0; vec2 d = q.xz - vec2(lx, -4.6); c += vec3(0.92, 0.96, 1.0) * SUN * 1.5 * exp(-dot(d, d) * 4.0); }
    if (R.x > 0.05) { vec3 q = p + R * ((31.6 - p.x) / R.x); if (q.y > 0.64 && q.y < 7.0 && q.z < 0.0 && q.z > -6.0) c += vec3(0.9, 0.95, 1.0) * SUN * 0.03; } }
  else if (p.x < 41.0) c = vec3(0.8, 0.82, 0.85) * SUN * 0.015 * (0.7 + 0.3 * R.y);
  else if (p.x > GL && R.z < -0.05) { vec3 q = p + R * ((ZW - p.z) / R.z); if (abs(q.x - 92.0) < 11.4 && abs(q.y - 5.2) < 2.2) c = vec3(0.3, 0.5, 0.9) * SUN * 0.02; }
  else if (p.x > 51.2 && p.x < GL) c = vec3(0.02, 0.002, 0.002) * SUN;
  return c;
}
vec4 plSetHaze(){ return vec4(vec3(0.002, 0.0025, 0.004) * SUN, 0.012); }
vec3 plSetGlassT(vec3 ro, vec3 rd, float tHit){
  if (rd.x < 0.01) return vec3(1.0); float tg = (GL - ro.x) / rd.x; vec3 g = ro + rd * tg;
  return tHit > tg + 0.05 && g.z < -2.8 && g.z > ZW && g.y > 0.64 && g.y < HC ? vec3(0.75, 0.8, 0.85) : vec3(1.0);
}
vec3 plSetVol(vec3 ro, vec3 rd, float tHit){
  if (dbg(64.0)) return vec3(0.0);
  float L = 0.0; for (int k = 0; k < 3; k++) L += plCone(ro, rd, tHit, vec3(5.0 + 11.0 * float(k), 5.45, -4.6), vec3(0.0, -1.0, 0.0), 5.0);
  vec3 col = vec3(0.92, 0.96, 1.0) * SUN * 0.007 * L;
  col += vec3(1.0, 0.9, 0.75) * SUN * 0.006 * plCone(ro, rd, tHit, vec3(48.8, 12.3, -8.0), vec3(0.0, -1.0, 0.0), 8.0);   // the light down through the Oculus
  if (abs(rd.x) > 1e-3) { float tg = (GL - ro.x) / rd.x; if (tg > 0.0 && tg < tHit) { vec3 g = ro + rd * tg; if (g.z < -2.8 && g.z > ZW && g.y > 0.64 && g.y < HC) col += vec3(0.5, 0.6, 0.8) * SUN * 0.0005; } }
  return col;
}
`;

// ---------------------------------------------------------------- 6: the factory bay of the Iridium video, 29 June 2026 (the whiteboard)
/**
 * The whiteboard, in metres: its writing surface's half width and half height (the scene's BX0..BX1 by BY0..BY1, 212 by 152
 * units, at 1.8 m wide), the height of its middle, and how far in front of it the still camera stands. The face is the plane
 * z = 0 about x = 0; scenes/whiteboard3d.ts places the camera from these so the surface is seen exactly where the scene inks.
 */
export const WB = { hw: 0.9, hh: (0.9 * 152) / 212, y: 1.55, dist: 3.0 };
const f = (v: number) => v.toFixed(6);
const BAY = /* glsl */ `
#define ZW -34.0
#define HC 10.0
#define ZN 16.0                       // the near end of the hall, behind the camera: only the gloss of the board and the floor sees it
#define WBW ${f(WB.hw)}
#define WBH ${f(WB.hh)}
#define WBY ${f(WB.y)}
const float CTH = 1.45;               // the cylinders' axes, from the hall's length: their faces look across the aisle, seen at a slant, each white body behind its face (0:02)
vec3 cylC(int i){ float k = float(i); return vec3(-4.4 - 0.2 * k, 1.27, -5.0 - 3.8 * k); }
void plSetGroups(){
  gC[0] = vec3(0.0, -1e5, 0.0); gH[0] = vec3(0.0);                   // no platforms
  gC[2] = vec3(uHero.w, 1.13, 0.0); gH[2] = vec3(1.0, 1.15, 0.42);    // the whiteboard on its stand, rolled uHero.w along the hall (0 at the lesson)
  gC[3] = vec3(-4.8, 1.22, -12.6); gH[3] = vec3(2.7, 1.24, 9.5);       // the cylinders on their cradles, the hose on the nearest
  gC[4] = vec3(8.2, 3.0, -17.0); gH[4] = vec3(0.95, 3.0, 11.3);       // dark racking down the right
  gC[5] = vec3(-1.0, 4.0, ZW + 0.2); gH[5] = vec3(15.0, 0.62, 0.22);  // the white fascia over the offices
}
float plSetIndoors(vec3 p){ return p.z > ZW - 0.2 ? 1.0 : 0.0; }
float plSetTrench(){ return ZW; }
/** A mobile whiteboard: the glossy face (its front the plane z = 0), an aluminium frame, the pen tray with two spare markers, two legs on castors. */
vec2 plBoard(vec3 p){
  vec2 r = vec2(1e9, 0.0); vec3 q = p - vec3(0.0, WBY, 0.0);
  UN(sdBox(q - vec3(0.0, 0.0, -0.012), vec3(WBW, WBH, 0.012)), 47.0)
  { vec2 d = abs(q.xy) - vec2(WBW + 0.017 - 0.03, WBH + 0.017 - 0.03); vec2 e = vec2(length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.03, abs(q.z + 0.0165) - 0.0095);
    UN(max(min(max(e.x, e.y), 0.0) + length(max(e, 0.0)) - 0.008, -sdBox(q, vec3(WBW, WBH, 0.2))), 44.0) }   // round-cornered, bevelled; its front 1 mm proud of the face, so its inner edge hides next to none of it
  vec3 t = q - vec3(0.0, -WBH - 0.05, 0.035);
  UN(sdBox(t, vec3(WBW - 0.06, 0.005, 0.04)) - 0.002, 44.0)
  UN(sdBox(t - vec3(0.0, 0.006, 0.04), vec3(WBW - 0.06, 0.008, 0.003)) - 0.002, 44.0)
  UN(sdBox(vec3(abs(t.x) - WBW + 0.06, t.y - 0.006, t.z), vec3(0.004, 0.012, 0.04)) - 0.002, 44.0)
  UN(sdBox(t - vec3(0.0, 0.02, -0.035), vec3(WBW - 0.06, 0.03, 0.004)), 44.0)
  for (int k = 0; k < 2; k++) { vec3 m = t - vec3(k == 0 ? 0.416 : 0.552, 0.0155, 0.004); float mm = k == 0 ? 10.0 : 7.0;
    UN(sdSeg(m, vec3(-0.055, 0.0, 0.0), vec3(0.035, 0.0, 0.0)) - 0.0085, mm) UN(sdSeg(m, vec3(0.035, 0.0, 0.0), vec3(0.062, 0.0, 0.0)) - 0.0098, mm) }
  vec3 l = vec3(abs(q.x) - WBW + 0.05, q.y, q.z + 0.03);
  UN(sdBox(l - vec3(0.0, 0.5 * (0.06 - WBY - WBH), 0.0), vec3(0.018, 0.5 * (WBY - 0.06 - WBH), 0.018)), 44.0)
  UN(sdBox(l - vec3(0.0, 0.08 - WBY, 0.0), vec3(0.022, 0.022, 0.32)), 44.0)
  UN(length(vec3(l.x, l.y + WBY - 0.04, abs(l.z) - 0.29)) - 0.04, 25.0)
  return r;
}
/** One of the white cylinders, lying on two low dark cradles: a navy end face, slightly domed, with a rim and a ring of bolts, a hub, two spring-loaded rods (no emblem). */
vec2 plCyl(vec3 p, int i){
  vec2 r = vec2(1e9, 0.0); vec3 q = p - cylC(i); vec2 ax = vec2(sin(CTH), cos(CTH));
  float a = dot(q.xz, ax), b = dot(q.xz, vec2(ax.y, -ax.x)), rad = length(vec2(b, q.y));
  UN(sdCyl(vec3(b, a, q.y), 0.95, 1.3), 42.0)
  UN(sdEll(vec3(b, a - 1.26, q.y), vec3(0.86, 0.13, 0.86)), 41.0)
  UN(length(vec2(rad - 0.9, a - 1.3)) - 0.03, 42.0)   // a pale rim round each face (0:02)
  if (!gCheap) { float s = 6.2831853 / 28.0, an = atan(q.y, b), da = mod(an + 0.5 * s, s) - 0.5 * s; UN(length(vec3(rad * cos(da) - 0.84, a - 1.37, rad * sin(da))) - 0.018, 26.0) }
  UN(sdCyl(vec3(b, a - 1.42, q.y), 0.17, 0.06), 43.0)
  for (int k = 0; k < 2; k++) { vec2 o = k == 0 ? vec2(0.24, -0.1) : vec2(-0.12, -0.3);
    UN(sdCyl(vec3(b - o.x, a - 1.62, q.y - o.y), 0.026, 0.22), 26.0) if (!gCheap) UN(sdCyl(vec3(b - o.x, a - 1.56, q.y - o.y), 0.05, 0.11), 49.0) }
  for (int k = 0; k < 2; k++) { float s = k == 0 ? -0.75 : 0.75; UN(max(sdBox(vec3(b, q.y + 1.06, a - s), vec3(0.68, 0.21, 0.09)), 0.97 - rad), 43.0) }
  return r;
}
vec2 plSetSD(vec3 p, float best){
  vec2 r = vec2(best, -1.0);
  // the hall's shell: the back wall, the side walls, the roof
  UN(sdBox(p - vec3(-2.0, 0.5 * HC, ZW - 0.3), vec3(18.0, 0.5 * HC, 0.3)), 40.0)
  UN(sdBox(vec3(abs(p.x + 2.0) - 14.3, p.y - 0.5 * HC, p.z - 0.5 * (ZW + ZF)), vec3(0.3, 0.5 * HC, 0.5 * (ZF - ZW) + 0.6)), 48.0)
  UN(sdBox(p - vec3(-2.0, HC + 0.3, 0.5 * (ZW + ZF)), vec3(18.0, 0.3, 0.5 * (ZF - ZW) + 0.6)), 19.0)
  // rows of strip lights under the roof
  { NEAR(abs(p.y - HC + 0.6) - 0.15) { vec3 q = vec3(p.x - floor(p.x / 4.0 + 0.5) * 4.0, p.y - HC + 0.6, p.z - 1.0 - floor((p.z - 1.0) / 5.0 + 0.5) * 5.0);
    UN(sdBox(q + vec3(0.0, 0.035, 0.0), vec3(1.2, 0.012, 0.07)), 46.0) UN(sdBox(q, vec3(1.24, 0.03, 0.1)), 43.0)
    if (!gCheap) UN(sdSeg(vec3(abs(q.x) - 0.9, q.y, q.z), vec3(0.0), vec3(0.0, 0.6, 0.0)) - 0.006, 43.0) } }
  // red cables hanging from the roof in long diagonals
  if (!gCheap) { UN(sdSeg(p, vec3(-1.5, HC, -16.0), vec3(-5.0, 2.2, -16.4)) - 0.016, 50.0) UN(sdSeg(p, vec3(-7.5, HC, -4.0), vec3(-4.6, 2.2, -8.8)) - 0.016, 50.0) UN(sdSeg(p, vec3(-4.0, HC, -24.0), vec3(-4.8, 2.2, -12.6)) - 0.016, 50.0) }   // each down to a cylinder's top; seen from the board they fan out and do not cross behind the caption
  if ((gMask & 4) != 0) { NEAR(sdBox(p - gC[2], gH[2])) UN2(plBoard(p - vec3(uHero.w, 0.0, 0.0))) }
  if ((gMask & 8) != 0) { NEAR(sdBox(p - gC[3], gH[3])) {
    for (int i = 0; i < 5; i++) { vec3 c = cylC(i); if (length(p - c) - 2.1 < r.x) UN2(plCyl(p, i)) }
    // the red hose coiled on the nearest, its end hanging down its side towards the camera
    vec3 h = p - cylC(0) - vec3(-0.39, 0.975, -0.11);
    for (int k = 0; k < 3; k++) UN(length(vec2(length(h.xz) - 0.3 + 0.035 * float(k), h.y - 0.045 * float(k))) - 0.027, 10.0)
    if (!gCheap) UN(sdSeg(h, vec3(-0.08, 0.0, 0.25), vec3(-0.27, -0.55, 0.84)) - 0.026, 10.0)
  } }
  if ((gMask & 16) != 0) { NEAR(sdBox(p - gC[4], gH[4])) {
    vec3 q = p - vec3(8.2, 0.0, -17.0); float rz = q.z - 2.8 * clamp(floor(q.z / 2.8 + 0.5), -4.0, 4.0);
    float lv = clamp(floor(q.y / 1.45 + 0.5), 1.0, 4.0), by = q.y - 1.45 * lv;
    UN(sdBox(vec3(abs(q.x) - 0.8, q.y - 3.0, rz), vec3(0.05, 3.0, 0.05)), 43.0)
    UN(sdBox(vec3(abs(q.x) - 0.8, by, q.z), vec3(0.04, 0.06, 11.2)), 51.0)
    UN(sdBox(vec3(q.x, by - 0.07, q.z), vec3(0.8, 0.012, 11.2)), 43.0)
    if (!gCheap) { float sh = floor(q.y / 1.45), cz = floor(q.z / 1.4), hh = 0.18 + 0.3 * plH(vec2(cz, sh + 3.1));
      if (plH(vec2(cz, sh)) > 0.35 && sh < 3.5) UN(sdBox(vec3(q.x, q.y - 1.45 * sh + 0.058 - hh, mod(q.z, 1.4) - 0.7), vec3(0.5, hh, 0.5)) - 0.01, 48.0)
      }
  } }
  if ((gMask & 32) != 0) UN(sdBox(p - gC[5], gH[5] - 0.02) - 0.02, 45.0)
  return r;
}
/** The strips: each row along x read as one line of light, so the light on the board has no seams. Then the offices' warm spill near the back, and the hall's own fill, brightest from the lit near end behind the camera. */
vec3 plSetLamps(vec3 p, vec3 N){
  vec3 E = vec3(0.0);
  for (int k = 0; k < 9; k++) { float z = -29.0 + 5.0 * float(k); vec2 v = vec2(HC - 0.65 - p.y, z - p.z); float d = length(v); vec2 vn = v / d;
    vec3 col = mix(vec3(0.86, 0.92, 1.0), vec3(1.0, 0.94, 0.84), smoothstep(-4.0, -26.0, z));
    E += col * (max(dot(N.yz, vn), 0.0) * 0.85 + 0.15) * (0.25 + 0.75 * max(vn.x, 0.0)) / (1.0 + 0.3 * d); }
  E *= SUN * 0.07;
  E += vec3(1.0, 0.93, 0.82) * SUN * 0.035 * (max(-N.z, 0.0) * 0.8 + 0.2) * exp((ZW - p.z) * 0.12);
  E += plLamp(p, N, vec3(-1.6, 2.8, 5.0), vec3(1.0, 0.96, 0.9) * SUN * 0.14, 0.05, 0.0);   // the presenter's soft key, in front and to camera left, far enough back to light the board evenly
  return E + vec3(0.85, 0.9, 1.0) * SUN * (0.01 + 0.006 * N.y + 0.03 * max(N.z, 0.0));
}
void plSetFloor(vec3 p, vec3 N, float n, inout vec3 alb, inout float rough, inout float spec, inout float gloss, inout vec3 emit){
  alb = vec3(0.21, 0.235, 0.27) * (0.9 + 0.12 * n) * (0.92 + 0.08 * textureLod(uN2, p.xz / 9.0, 0.0).g);
  rough = 0.12; spec = 0.6; gloss = 0.6;
  if (N.y > 0.5) {
    alb *= 1.0 - 0.3 * max(smoothstep(0.015, 0.0, abs(mod(p.x, 3.0) - 1.5)), smoothstep(0.015, 0.0, abs(mod(p.z, 3.0) - 1.5)));   // the joints
    if (min(abs(p.x - 1.3), abs(p.x + 2.3)) < 0.05 && p.z < 1.0) alb = vec3(0.5, 0.5, 0.48) * (0.9 + 0.12 * n);                    // two pale painted aisle lines along the hall (1:44)
    float fg = mix(0.5, 1.0, smoothstep(-4.0, -16.0, p.z)); alb *= fg; gloss *= mix(0.7, 1.0, fg);                                  // darker towards the camera
    if (uHero.z > 0.5) { vec2 d = (p.xz - uHero.xy) / vec2(0.42, 0.2); float ps = exp(-dot(d, d)); alb *= 1.0 - 0.6 * ps; gloss *= 1.0 - 0.8 * ps; }   // Peter's soft contact shadow
  }
}
void plSetMat(float m, vec3 p, vec3 N, float n, float n2, inout vec3 alb, inout float rough, inout float spec, inout float gloss, inout vec3 emit){
  if (m < 40.5) {                                                             // the back wall: a grey dado, the offices' long windows lit inside, dark panels above, a dark banner high up (its logo left out)
    alb = vec3(0.2, 0.21, 0.23) * (0.85 + 0.2 * n); rough = 0.6; spec = 0.2;
    if (p.y < 1.0) alb = vec3(0.12, 0.13, 0.15);
    else if (p.y < 3.3) { float mx = fract((p.x + 0.3) / 1.6), pane = smoothstep(0.0, 0.025, mx) * smoothstep(1.0, 0.975, mx) * smoothstep(1.05, 1.1, p.y) * smoothstep(3.25, 3.2, p.y);
      vec3 room = vec3(1.0, 0.95, 0.86) * (0.7 + 0.3 * plN(vec2(p.x * 0.05, 0.3))) * mix(0.45, 1.0, smoothstep(1.5, 1.8, p.y + 0.3 * plN(vec2(p.x * 0.6, 0.8))));
      alb = vec3(0.04); emit = room * SUN * 0.05 * pane; rough = 0.1; spec = 0.6; }
    else if (p.y > 6.2 && p.y < 7.9) alb = vec3(0.05, 0.055, 0.07);
  }
  else if (m < 41.5) { alb = vec3(0.03, 0.045, 0.09) * (0.85 + 0.3 * n); rough = 0.22; spec = 0.5; gloss = 0.5; }        // the end faces: dark navy
  else if (m < 42.5) { alb = vec3(0.7, 0.72, 0.75) * (0.94 + 0.08 * n); rough = 0.4; spec = 0.4; gloss = 0.1; }         // the cylinders: white
  else if (m < 43.5) { alb = vec3(0.05, 0.055, 0.065) * (0.8 + 0.4 * n); rough = 0.45; spec = 0.5; }                      // dark steel: cradles, hubs, rims, fittings
  else if (m < 44.5) { alb = vec3(0.74, 0.75, 0.77) * (0.95 + 0.05 * n); rough = 0.28; spec = 0.9; gloss = 1.0; }        // aluminium
  else if (m < 45.5) { alb = vec3(0.8, 0.81, 0.82); rough = 0.5; spec = 0.25; }                                         // the fascia, white
  else if (m < 46.5) { alb = vec3(0.0); emit = mix(vec3(0.9, 0.95, 1.0), vec3(1.0, 0.95, 0.86), smoothstep(-4.0, -26.0, p.z)) * SUN * 0.6; }   // a strip light
  else if (m < 47.5) { alb = vec3(0.84, 0.855, 0.87); rough = 0.1; spec = 0.4; gloss = 1.0; gClean = true;               // the whiteboard's face: glossy white,
    alb *= 1.0 - 0.06 * smoothstep(0.013, 0.0, min(WBW - abs(p.x - uHero.w), WBH - abs(p.y - WBY))); }                               // a little darker in the frame's lip
  else if (m < 48.5) { alb = vec3(0.12, 0.125, 0.14) * (0.85 + 0.3 * n); rough = 0.7; spec = 0.2; }                     // dark grey: the side walls, boxes on the racking
  else if (m < 49.5) { float a = dot(p.xz, vec2(sin(CTH), cos(CTH))); alb = vec3(0.45) * (0.4 + 0.6 * step(0.5, fract(a * 70.0))); rough = 0.3; spec = 0.8; }   // a spring, coiled
  else if (m < 50.5) { alb = vec3(0.3, 0.03, 0.03); rough = 0.5; spec = 0.3; }                                          // a red cable
  else { alb = vec3(0.035, 0.06, 0.14) * (0.85 + 0.3 * n); rough = 0.45; spec = 0.4; }                                  // the racking's beams, dark blue
}
float plSetFar(vec3 ro, vec3 rd){ return 1e9; }
vec3 plSetOutside(vec3 p, vec3 rd, float t){ return vec3(0.0); }
vec3 plSetSky(vec3 rd){ return vec3(0.0); }
/** What the board's gloss and the floor see where the last frame has nothing: the hall itself, worked out plane by plane. Behind the camera (only the gloss sees it) the hall's near end: offices with lit windows under a lit mezzanine, the brightest thing there, so the board shows a broad soft light across its upper part. */
vec3 plSetEnv(vec3 p, vec3 R){
  vec3 c = vec3(0.02, 0.022, 0.028) * SUN * (0.8 + 0.4 * max(R.y, 0.0));
  float tw = abs(R.z) > 0.02 ? ((R.z > 0.0 ? ZN : ZW) - p.z) / R.z : 1e9, tc = R.y > 0.02 ? (HC - 0.65 - p.y) / R.y : 1e9;
  if (tw < tc) { vec3 q = p + R * tw; float w = 0.2 + 0.035 * tw;   // softer with distance: a gloss, not a mirror
    if (q.y > 0.0 && q.y < HC) {
      float off = smoothstep(1.05 - w, 1.05 + w, q.y) * smoothstep(3.2 + w, 3.2 - w, q.y);
      if (R.z > 0.0) c += vec3(1.0, 0.97, 0.92) * SUN * (0.34 * smoothstep(4.8 - w, 4.8 + w, q.y) * smoothstep(9.0 + w, 9.0 - w, q.y) * (0.7 + 0.3 * smoothstep(0.1, 0.3, abs(fract(q.x / 3.2) - 0.5))) * (0.85 + 0.15 * plN(vec2(q.x * 0.04, 0.6))) + 0.04 * off);   // the mezzanine's glazing, in panes
      else c += vec3(1.0, 0.95, 0.86) * SUN * (0.04 * off + 0.025 * smoothstep(3.4 - w, 3.4 + w, q.y) * smoothstep(4.6 + w, 4.6 - w, q.y)); } }
  else if (tc < 1e8) { vec3 q = p + R * tc; float w = 0.03 + 0.02 * tc, dx = abs(q.x - floor(q.x / 4.0 + 0.5) * 4.0), dz = abs(q.z - 1.0 - floor((q.z - 1.0) / 5.0 + 0.5) * 5.0);
    c += vec3(0.95, 0.96, 1.0) * SUN * 0.3 * (0.14 / (0.14 + 2.0 * w)) * smoothstep(1.2 + w, 1.2 - w, dx) * smoothstep(0.07 + 2.0 * w, 0.07, dz); }
  return c;
}
vec4 plSetHaze(){ return vec4(vec3(1.0, 0.967, 0.9) * SUN * 0.015, 0.02); }
vec3 plSetGlassT(vec3 ro, vec3 rd, float tHit){ return vec3(1.0); }
vec3 plSetVol(vec3 ro, vec3 rd, float tHit){ return vec3(0.957, 1.0, 1.087) * SUN * 0.0115 * (1.0 - exp(-max(min(tHit, 60.0) - 4.0, 0.0) * 0.006)); }   // a little haze in front of the lights
`;

// ---------------------------------------------------------------- 7: the factory hall and the dinner set of the Neutron video, 1 March 2021 (eat the hat)
/**
 * The two rooms of the hat trick side by side along x, in metres, so one camera can go from the walk to the table without a
 * cut (scenes/hatset3d.ts). The walk's units are `kx` metres each along the hall (x = 0 is its left end, the walk's line is
 * z = 0); `drape` is where the black drape stands between the hall and the hangar, from the back wall to z = −0.9; `flat` a
 * black flat hung across the walk between the line and the camera, which wipes the picture as the camera passes it (x0, x1,
 * z); `table` the dinner table (x, z, radius, height); `shell` the half fairing shell (its axis's x and z, radius, where its
 * nose begins, its tip). The things on the table are where the scene puts its sprites: x and z from the table's middle.
 */
export const HT = {
  kx: 1.8 / 48, tan: 0.3, drape: 12.5, flat: [12.3, 16.3, 2.7], table: [22.0, 0.85, 0.6, 0.75], shell: [22.0, -3.4, 2.4, 4.6, 9.2],
  plate: [0.0, -0.12], glass: [-0.33, -0.08], jar: [0.31, -0.06], cloche: [-0.48, -0.02],
};
const HAT = /* glsl */ `
#define ZW -12.0
#define HC 7.0                        // the hall's roof
#define HH 11.5                       // the hangar's, higher
#define DX ${f(HT.drape)}
const vec3 FL = vec3(${HT.flat.map(f).join(', ')});
const vec4 TB = vec4(${HT.table.map(f).join(', ')});
const vec4 SH = vec4(${HT.shell.slice(0, 4).map(f).join(', ')});
const float TIP = ${f(HT.shell[4])};
const vec2 PL = vec2(${HT.plate.map(f).join(', ')}), GL = vec2(${HT.glass.map(f).join(', ')}), CL = vec2(${HT.cloche.map(f).join(', ')});
void plSetGroups(){
  gC[0] = vec3(0.0, -1e5, 0.0); gH[0] = vec3(0.0);                                              // no platforms
  gC[2] = vec3(4.3, 1.25, -5.9); gH[2] = vec3(7.9, 1.3, 2.3);                                    // the two first stages on their dollies, the chain
  gC[3] = vec3(5.5, 1.0, -1.85); gH[3] = vec3(5.8, 1.05, 0.95);                                  // the fairing half, the Rutherford on its cone, the base ring on its stand
  gC[4] = vec3(8.9, 1.25, -11.0); gH[4] = vec3(2.6, 1.3, 0.85);                                  // the machine cells along the back wall
  gC[5] = vec3(1.25, 5.3, -6.0); gH[5] = vec3(11.4, 1.75, 4.2);                                  // the roof's trusses, the pendants, the ducts
  gC[6] = vec3(DX, 0.5 * HC, 0.5 * (ZW - 0.9)); gH[6] = vec3(0.2, 0.5 * HC, 0.5 * (-0.9 - ZW)); // the drape
  gC[7] = vec3(0.5 * (FL.x + FL.y), 0.5 * HC, FL.z); gH[7] = vec3(0.5 * (FL.y - FL.x) + 0.05, 0.5 * HC, 0.12);   // the flat
  gC[8] = vec3(SH.x, 0.5 * TIP + 0.05, SH.y - 0.5 * SH.z); gH[8] = vec3(SH.z + 0.15, 0.5 * TIP + 0.1, 0.5 * SH.z + 0.2);   // the shell
  gC[9] = vec3(TB.x, 0.5 * TB.w + 0.12, TB.y); gH[9] = vec3(TB.z + 0.12, 0.5 * TB.w + 0.16, TB.z + 0.12);                 // the table and what is on it
  gC[10] = vec3(SH.x, 1.05, SH.y + 0.5); gH[10] = vec3(5.9, 1.1, 2.5);                          // the film lights on their tripods, the tubes at the shell's foot
  gC[11] = vec3(23.5, HH - 0.75, 0.5 * (ZW + ZF)); gH[11] = vec3(11.0, 0.8, 0.5 * (ZF - ZW));   // the hangar's roof trusses
}
float plSetIndoors(vec3 p){ return p.z > ZW - 0.2 ? 1.0 : 0.0; }
float plSetTrench(){ return ZW; }
/** An Electron first stage lying on its side along x, engines to +x, from its open end: black carbon, the interstage's bright ring, an orange-red cover over the engines. */
vec2 plStage(vec3 q){
  vec2 r = vec2(sdCyl(vec3(q.y, q.x - 5.9, q.z), 0.6, 5.9), q.x < 0.02 ? 7.0 : 14.0);
  UN(sdCyl(vec3(q.y, q.x - 8.4, q.z), 0.612, 0.09), 44.0)
  UN(sdCyl(vec3(q.y, q.x - 11.96, q.z), 0.56, 0.15) - 0.03, 54.0)
  return r;
}
/** A grey dolly on castors under a stage (its foot's middle on the floor): a base, two uprights, a cradle cut to the stage's curve. */
vec2 plDolly(vec3 q){
  vec2 r = vec2(1e9, 0.0);
  UN(sdBox(q - vec3(0.0, 0.17, 0.0), vec3(0.28, 0.05, 0.62)) - 0.01, 48.0)
  UN(sdBox(vec3(q.x, q.y - 0.46, abs(q.z) - 0.4), vec3(0.06, 0.25, 0.05)), 48.0)
  UN(max(sdBox(q - vec3(0.0, 0.74, 0.0), vec3(0.16, 0.08, 0.5)), 0.62 - length(vec2(q.y - 1.35, q.z))), 48.0)
  if (!gCheap) UN(length(vec3(abs(q.x) - 0.22, q.y - 0.065, abs(q.z) - 0.52)) - 0.065, 25.0)
  return r;
}
/** The half fairing shell: a revolved profile (upright to SH.w, then an ellipsoidal nose to the tip), cut down its middle and open towards the camera; a dark ring round its foot. */
vec2 plShell(vec3 p){
  vec2 r = vec2(1e9, 0.0); vec3 q = p - vec3(SH.x, 0.0, SH.y); float rho = length(q.xz);
  float dc = max(abs(rho - SH.z) - 0.05, max(q.y - SH.w, -q.y));
  float de = max(abs(sdEll(q - vec3(0.0, SH.w, 0.0), vec3(SH.z, TIP - SH.w, SH.z))) - 0.05, SH.w - q.y);
  UN(max(min(dc, de), q.z), 46.0)
  UN(max(max(abs(rho - SH.z) - 0.14, abs(q.y - 0.05) - 0.05), q.z - 0.1), 43.0)
  return r;
}
/** The table: a white cloth to the floor, flaring in soft folds; on it the charger plate, the cloche lifted off (dome up, a brass knob), two knives, four forks, the glass's folded napkin. */
vec2 plTable(vec3 p){
  vec2 r = vec2(1e9, 0.0); vec3 q = p - vec3(TB.x, 0.0, TB.y); float rho = length(q.xz), h = clamp(1.0 - q.y / TB.w, 0.0, 1.0);
  float rr = TB.z + 0.02 + 0.07 * h * h + 0.012 * h * sin(atan(q.z, q.x) * 18.0);
  UN(max(rho - rr, max(q.y - TB.w + 0.02, -q.y)) * 0.85, 47.0)
  UN(sdCyl(q - vec3(0.0, TB.w - 0.012, 0.0), TB.z + 0.015, 0.01) - 0.01, 47.0)
  vec3 t = q - vec3(0.0, TB.w + 0.008, 0.0);
  UN(sdCyl(t - vec3(PL.x, 0.005, PL.y), 0.16, 0.003) - 0.003, 44.0)
  { vec3 c = t - vec3(CL.x, 0.0, CL.y); UN(max(length(c) - 0.13, -c.y), 44.0) UN(length(c - vec3(0.0, 0.14, 0.0)) - 0.016, 53.0) }
  for (int k = 0; k < 2; k++) UN(sdBox(t - vec3(-0.24 + 0.03 * float(k), 0.002, 0.02), vec3(0.007, 0.002, 0.1)), 44.0)
  for (int k = 0; k < 4; k++) UN(sdBox(t - vec3(0.19 + 0.024 * float(k), 0.002, 0.06), vec3(0.006, 0.002, 0.09)), 44.0)
  UN(sdBox(t - vec3(GL.x, 0.004, GL.y), vec3(0.08, 0.003, 0.055)) - 0.002, 47.0)
  return r;
}
vec2 plSetSD(vec3 p, float best){
  vec2 r = vec2(best, -1.0);
  // the shell of the building: the back wall along both rooms, the hall's far end, the hangar's; the hall's dark roof, the hangar's higher one, the wall between them over the drape
  UN(sdBox(p - vec3(12.0, 0.5 * HH, ZW - 0.3), vec3(22.5, 0.5 * HH, 0.3)), 40.0)
  UN(sdBox(p - vec3(-10.3, 0.5 * HC, 0.5 * (ZW + ZF)), vec3(0.3, 0.5 * HC, 0.5 * (ZF - ZW) + 0.6)), 40.0)
  UN(sdBox(p - vec3(34.3, 0.5 * HH, 0.5 * (ZW + ZF)), vec3(0.3, 0.5 * HH, 0.5 * (ZF - ZW) + 0.6)), 40.0)
  UN(sdBox(p - vec3(0.5 * (DX - 10.0), HC + 0.3, 0.5 * (ZW + ZF)), vec3(0.5 * (DX + 10.0), 0.3, 0.5 * (ZF - ZW) + 0.6)), 19.0)
  UN(sdBox(p - vec3(0.5 * (DX + 34.0), HH + 0.3, 0.5 * (ZW + ZF)), vec3(0.5 * (34.0 - DX), 0.3, 0.5 * (ZF - ZW) + 0.6)), 57.0)
  UN(sdBox(p - vec3(DX, 0.5 * (HC + HH), 0.5 * (ZW + ZF)), vec3(0.15, 0.5 * (HH - HC), 0.5 * (ZF - ZW) + 0.6)), 19.0)
  // the hall: two first stages on their sides on dollies, hazard chain between the dollies
  if ((gMask & 4) != 0) { NEAR(sdBox(p - gC[2], gH[2])) {
    for (int i = 0; i < 2; i++) { vec3 q = p - (i == 0 ? vec3(-1.0, 0.0, -4.4) : vec3(-3.5, 0.0, -7.4));
      if (abs(q.z) > 1.2) UN(abs(q.z) - 0.7, -2.0) else { UN2(plStage(q - vec3(0.0, 1.35, 0.0))) UN2(plDolly(q - vec3(1.6, 0.0, 0.0))) UN2(plDolly(q - vec3(10.2, 0.0, 0.0)))
        if (!gCheap) { float m = clamp(q.x, 1.95, 9.85), u = (m - 5.9) / 3.95; UN(length(vec3(q.x - m, q.y - 0.62 + 0.25 * (1.0 - u * u), q.z - 0.66)) - 0.018, 56.0) } } }
  } }
  // the fairing half lying on its stands, white straps round it; the Rutherford, nozzle down on its grey cone; the fairing's base ring on a red stand
  if ((gMask & 8) != 0) { NEAR(sdBox(p - gC[3], gH[3])) {
    { vec3 q = p - vec3(0.6, 0.55, -1.9);
      UN(max(min(sdCyl(vec3(q.y, q.x - 1.65, q.z), 0.6, 1.05), max(sdEll(q - vec3(0.6, 0.0, 0.0), vec3(0.85, 0.6, 0.6)), q.x - 0.6)), -q.y), abs(q.x - 1.25) < 0.05 || abs(q.x - 2.25) < 0.05 ? 6.0 : 14.0)
      UN(sdBox(vec3(abs(q.x - 1.75) - 0.6, q.y + 0.28, q.z), vec3(0.05, 0.27, 0.4)), 48.0) }
    { vec3 q = p - vec3(4.6, 0.0, -1.5);
      UN(sdCone(q - vec3(0.0, 0.42, 0.0), 0.42, 0.42, 0.15), 48.0)
      UN(sdCone(q - vec3(0.0, 1.08, 0.0), 0.24, 0.21, 0.075), 8.0)
      UN(sdCyl(q - vec3(0.0, 1.42, 0.0), 0.1, 0.1), 43.0)
      UN(sdCyl(q - vec3(0.15, 1.4, 0.05), 0.06, 0.09), 44.0) }
    { vec3 q = p - vec3(10.6, 0.0, -1.9);
      UN(sdBox(q - vec3(0.0, 0.24, 0.0), vec3(0.52, 0.24, 0.34)) - 0.01, 10.0)
      UN(max(abs(length(q.xz) - 0.6) - 0.04, abs(q.y - 0.62) - 0.14), 6.0) }
  } }
  // white machine cells along the back wall
  if ((gMask & 16) != 0) UN(sdBox(vec3(p.x - (p.x < 8.9 ? 7.6 : 10.2), p.y - 1.2, p.z + 11.0), vec3(1.15, 1.2, 0.8)) - 0.02, 59.0)
  // the roof: trusses across the hall, round high-bay pendants hanging under them; two silver spiral ducts down from it
  if ((gMask & 32) != 0) { NEAR(sdBox(p - gC[5], gH[5])) {
    float tz = p.z + 2.0 + 4.0 * clamp(floor((-2.0 - p.z) / 4.0 + 0.5), 0.0, 2.0), xm = 0.5 * (DX - 10.0), xh = 0.5 * (DX + 10.0) - 0.2;
    UN(sdBox(vec3(p.x - xm, p.y - 6.7, tz), vec3(xh, 0.06, 0.06)), 43.0) UN(sdBox(vec3(p.x - xm, p.y - 5.95, tz), vec3(xh, 0.05, 0.05)), 43.0)
    if (!gCheap) UN(max(plBrace(vec2(p.x, p.y - 5.95), 0.75, 0.022), max(abs(tz) - 0.03, max(abs(p.y - 6.32) - 0.37, abs(p.x - xm) - xh))), 43.0)
    float lx = p.x - clamp(floor(p.x / 3.0) * 3.0 + 1.5, -7.5, 10.5);
    UN(sdSeg(vec3(lx, p.y, tz), vec3(0.0, 5.9, 0.0), vec3(0.0, 5.05, 0.0)) - 0.012, 43.0)
    UN(sdCone(vec3(lx, p.y - 4.93, tz), 0.12, 0.31, 0.11), 43.0)
    UN(sdCyl(vec3(lx, p.y - 4.8, tz), 0.28, 0.008), 50.0)
    for (int k = 0; k < 2; k++) UN(sdCyl(vec3(p.x - (k == 0 ? 3.7 : 8.6), p.y - 0.5 * (3.6 + HC), p.z + 7.0), 0.3, 0.5 * (HC - 3.6)), 58.0)
  } }
  // the black drape between the hall and the set, in folds; the black flat hung across the walk
  if ((gMask & 64) != 0) UN(sdBox(vec3(p.x - DX - 0.05 * sin(p.z * 6.0), p.y - 0.5 * HC, p.z - 0.5 * (ZW - 0.9)), vec3(0.06, 0.5 * HC, 0.5 * (-0.9 - ZW))) * 0.75, 45.0)
  if ((gMask & 128) != 0) UN(sdBox(vec3(p.x - 0.5 * (FL.x + FL.y), p.y - 0.5 * HC, p.z - FL.z - 0.04 * sin(p.x * 6.0)), vec3(0.5 * (FL.y - FL.x), 0.5 * HC, 0.05)) * 0.8, 45.0)
  // the set: the shell, the table, the film lights on their tripods aimed at the shell, the tubes at its foot
  if ((gMask & 256) != 0) { NEAR(sdBox(p - gC[8], gH[8])) UN2(plShell(p)) }
  if ((gMask & 512) != 0) { NEAR(sdBox(p - gC[9], gH[9])) UN2(plTable(p)) }
  if ((gMask & 1024) != 0) { NEAR(sdBox(p - gC[10], gH[10])) {
    for (int i = 0; i < 2; i++) { float s = i == 0 ? -1.0 : 1.0; vec3 q = p - vec3(SH.x + s * 5.2, 0.0, SH.y + 1.6);
      if (dot(q.xz, q.xz) > 1.5) UN(length(q.xz) - 0.8, -2.0) else {
        for (int k = 0; k < 3; k++) { float a = float(k) * 2.094 + 0.5; UN(sdSeg(q, vec3(0.0, 1.45, 0.0), vec3(0.55 * cos(a), 0.0, 0.55 * sin(a))) - 0.012, 43.0) }
        UN(sdSeg(q, vec3(0.0, 1.45, 0.0), vec3(0.0, 1.75, 0.0)) - 0.02, 43.0)
        vec3 h = q - vec3(0.0, 1.92, 0.0); UN(sdBox(h, vec3(0.16, 0.18, 0.18)) - 0.02, 43.0) UN(sdBox(h + vec3(s * 0.17, 0.0, 0.0), vec3(0.012, 0.14, 0.14)), 51.0) } }
    for (int i = 0; i < 4; i++) { float k = i == 0 ? -0.86 : i == 1 ? -0.6 : i == 2 ? 0.6 : 0.86; vec3 c = p - vec3(SH.x + k * (SH.z - 0.35), 0.0, SH.y - sqrt(1.0 - k * k) * (SH.z - 0.35));
      UN(sdCyl(c - vec3(0.0, 0.62, 0.0), 0.035, 0.5), 52.0) UN(sdCyl(c - vec3(0.0, 0.06, 0.0), 0.09, 0.06), 43.0) }
  } }
  if ((gMask & 2048) != 0) { NEAR(sdBox(p - gC[11], gH[11])) {
    float tx = p.x - (14.5 + 4.0 * clamp(floor((p.x - 14.5) / 4.0 + 0.5), 0.0, 4.0)), zc = 0.5 * (ZW + ZF), zh = 0.5 * (ZF - ZW);
    UN(sdBox(vec3(tx, p.y - HH + 1.4, p.z - zc), vec3(0.07, 0.07, zh)), 43.0) UN(sdBox(vec3(tx, p.y - HH + 0.35, p.z - zc), vec3(0.07, 0.07, zh)), 43.0)
    if (!gCheap) UN(max(plBrace(vec2(p.z, p.y - HH + 1.4), 1.05, 0.03), max(abs(tx) - 0.04, abs(p.y - HH + 0.88) - 0.53)), 43.0)
  } }
  return r;
}
/** The hall: three rows of round pendants, each row read as one line of light along x, and the even fill its white walls and floor throw about. The set, beyond the drape: the soft white key on the man at the table, what the shell's strips throw back, the two film lights, a dim cool fill. */
vec3 plSetLamps(vec3 p, vec3 N){
  float hall = smoothstep(DX + 0.4, DX - 0.4, p.x); vec3 E = vec3(0.0);
  if (hall > 0.0) { vec3 Eh = vec3(0.0);
    for (int k = 0; k < 3; k++) { float z = -2.0 - 4.0 * float(k); vec2 v = vec2(4.8 - p.y, z - p.z); float d = length(v); vec2 vn = v / d;
      Eh += (max(dot(N.yz, vn), 0.0) * 0.85 + 0.15) * (0.3 + 0.7 * max(vn.x, 0.0)) / (1.0 + 0.25 * d); }
    E += hall * (vec3(0.93, 0.96, 1.0) * SUN * 0.09 * Eh + vec3(0.92, 0.95, 1.0) * SUN * (0.03 + 0.012 * N.y + 0.02 * max(N.z, 0.0))); }
  if (hall < 1.0) {
    vec3 Es = plLamp(p, N, vec3(TB.x - 0.6, 2.7, TB.y + 2.6), vec3(1.0, 0.98, 0.95) * SUN * 0.1, 0.06, 0.0);
    Es += plLamp(p, N, vec3(SH.x, 2.4, SH.y - 0.8), vec3(0.86, 0.92, 1.0) * SUN * 0.05, 0.08, 0.0);
    for (int i = 0; i < 2; i++) Es += plLamp(p, N, vec3(SH.x + (i == 0 ? -5.0 : 5.0), 1.9, SH.y + 1.6), vec3(0.3, 0.5, 1.0) * SUN * 0.08, 0.05, 0.0);
    E += (1.0 - hall) * (Es + vec3(0.55, 0.65, 1.0) * SUN * (0.004 + 0.003 * N.y)); }
  return E;
}
void plSetFloor(vec3 p, vec3 N, float n, inout vec3 alb, inout float rough, inout float spec, inout float gloss, inout vec3 emit){
  if (p.x < DX) {   // the hall: glossy white epoxy, bay lines, the broad orange-red walkway band the walk is on, red markers
    alb = vec3(0.72, 0.73, 0.75) * (0.94 + 0.08 * n); rough = 0.1; spec = 0.6; gloss = 0.45;
    if (N.y > 0.5) {
      if (p.z > -0.6 && p.z < 0.55) { alb = vec3(0.62, 0.14, 0.07) * (0.92 + 0.1 * n); gloss = 0.4; }
      alb *= 1.0 - 0.18 * smoothstep(0.02, 0.0, min(abs(p.z + 2.6), abs(p.z - 3.4)));
      alb *= 1.0 - 0.15 * smoothstep(0.02, 0.0, abs(mod(p.x, 6.0) - 3.0));
      if (abs(p.z - 1.4) < 0.05 && abs(mod(p.x, 4.2) - 2.1) < 0.12) alb = vec3(0.5, 0.03, 0.04);
    }
  } else {          // the hangar: dark polished concrete
    alb = vec3(0.09, 0.1, 0.12) * (0.85 + 0.25 * n) * (0.9 + 0.15 * textureLod(uN2, p.xz / 7.0, 0.0).g); rough = 0.08; spec = 0.7; gloss = 0.6;
  }
  if (uHero.z > 0.5 && N.y > 0.5) { vec2 d = (p.xz - uHero.xy) / vec2(0.4, 0.2); float ps = exp(-dot(d, d)); alb *= 1.0 - 0.55 * ps; gloss *= 1.0 - 0.7 * ps; }   // Peter's soft contact shadow
}
void plSetMat(float m, vec3 p, vec3 N, float n, float n2, inout vec3 alb, inout float rough, inout float spec, inout float gloss, inout vec3 emit){
  if (m < 40.5) {
    if (p.x < DX) {   // the hall's walls: white panels, a black band along the top (bare: the video's has the company's name on it), a glazed office up on the left
      alb = vec3(0.76, 0.77, 0.79) * (0.95 + 0.06 * n); rough = 0.6; spec = 0.2;
      alb *= 1.0 - 0.06 * smoothstep(0.015, 0.0, abs(mod(p.x, 1.2) - 0.6)) * step(0.5, N.z);
      if (p.y > 5.6 && p.y < 6.5) alb = vec3(0.025, 0.026, 0.03);
      if (N.z > 0.5 && p.x > -7.5 && p.x < -1.5 && p.y > 2.9 && p.y < 4.3) {
        float mx = fract((p.x + 7.5) / 0.85), pane = smoothstep(0.0, 0.04, mx) * smoothstep(1.0, 0.96, mx) * smoothstep(2.95, 3.0, p.y) * smoothstep(4.25, 4.2, p.y);
        alb = mix(vec3(0.35, 0.37, 0.4), vec3(0.06, 0.08, 0.11), pane); emit = vec3(0.75, 0.82, 0.95) * SUN * 0.012 * pane; rough = 0.1; spec = 0.6; }
      if (N.z > 0.5 && p.x > -7.7 && p.x < -1.3 && abs(p.y - 2.85) < 0.06) alb = vec3(0.55, 0.57, 0.6);
    } else {          // the hangar's walls: grey panels, washed in blue by the film lights
      alb = vec3(0.2, 0.21, 0.23) * (0.85 + 0.2 * n); rough = 0.7; spec = 0.15;
      alb *= 1.0 - 0.2 * smoothstep(0.02, 0.0, abs(mod(p.x, 2.0) - 1.0)) * step(0.5, N.z);
      for (int i = 0; i < 2; i++) { vec2 d = vec2(p.x - SH.x - (i == 0 ? -6.8 : 6.8), p.y - 2.4) / vec2(3.2, 2.6); emit += vec3(0.2, 0.42, 1.0) * SUN * 0.012 * exp(-dot(d, d)); }
    }
  }
  else if (m < 43.5) { alb = vec3(0.06, 0.065, 0.075) * (0.8 + 0.4 * n); rough = 0.45; spec = 0.5; }                          // dark steel
  else if (m < 44.5) { alb = vec3(0.75, 0.76, 0.78); rough = 0.15; spec = 1.0; gloss = 0.8; }                                   // silver, polished
  else if (m < 45.5) { alb = vec3(0.012, 0.012, 0.015) * (0.8 + 0.4 * n2); rough = 0.95; spec = 0.05; }                       // black velvet
  else if (m < 46.5) {   // the shell: dark grey panels, glossy; inside, white LED strips up every meridian to the tip and round five hoops, a small lit fitting high on the centre line
    vec3 q = p - vec3(SH.x, 0.0, SH.y); float rho = length(q.xz), e = (q.y - SH.w) / (TIP - SH.w), Rp = q.y < SH.w ? SH.z : SH.z * sqrt(max(1.0 - e * e, 0.0));
    alb = vec3(0.05, 0.055, 0.065) * (0.85 + 0.3 * n); rough = 0.25; spec = 0.6; gloss = 0.35;
    if (rho < Rp - 0.02 && q.z < -0.03) {
      float ph = atan(q.x, -q.z), st = 0.22439948, dm = abs(fract(ph / st + 0.5) - 0.5) * st * max(rho, 0.3), dh = 1e9;
      for (int k = 0; k < 5; k++) dh = min(dh, abs(q.y - TIP * (k == 0 ? 0.1 : k == 1 ? 0.27 : k == 2 ? 0.44 : k == 3 ? 0.61 : 0.78)));
      float strip = max(smoothstep(0.03, 0.018, dm), smoothstep(0.03, 0.018, dh)) * step(0.05, q.y) * step(q.y, TIP * 0.97);
      alb *= (1.0 - strip) * (1.0 - 0.3 * smoothstep(0.012, 0.0, min(abs(fract(ph / st) - 0.5) * st * rho, abs(fract(q.y / 1.1) - 0.5) * 1.1)));
      emit = vec3(0.92, 0.95, 1.0) * SUN * 0.2 * strip;
      if (abs(ph * rho) < 0.16 && abs(q.y - TIP * 0.66) < 0.09) emit = vec3(0.95, 0.97, 1.0) * SUN * 0.25;
    }
  }
  else if (m < 47.5) { alb = vec3(0.86, 0.87, 0.88) * (0.95 + 0.05 * n); rough = 0.85; spec = 0.15; }                         // white cloth
  else if (m < 48.5) { alb = vec3(0.42, 0.45, 0.5) * (0.9 + 0.2 * n); rough = 0.45; spec = 0.4; }                             // light grey paint
  else if (m < 50.5) { alb = vec3(0.0); emit = vec3(1.0, 0.99, 0.97) * SUN * 1.2; }                                           // a pendant's lens
  else if (m < 51.5) { alb = vec3(0.0); emit = vec3(0.75, 0.85, 1.0) * SUN * 0.8; }                                           // a film light's lens
  else if (m < 52.5) { alb = vec3(0.0); emit = vec3(0.95, 0.97, 1.0) * SUN * 0.5; }                                           // a tube
  else if (m < 53.5) { alb = vec3(0.6, 0.45, 0.16); rough = 0.3; spec = 0.9; gloss = 0.4; }                                   // brass
  else if (m < 54.5) { alb = vec3(0.75, 0.2, 0.08) * (0.9 + 0.2 * n); rough = 0.4; spec = 0.5; }                             // orange-red: the cover over the engines
  else if (m < 56.5) { alb = step(0.5, fract(p.x * 6.0)) > 0.5 ? vec3(0.75, 0.55, 0.05) : vec3(0.02); rough = 0.4; spec = 0.4; }   // hazard chain
  else if (m < 57.5) { vec2 c = abs(fract(p.xz / vec2(4.0, 3.0)) - 0.5); float sk = step(c.x, 0.32) * step(c.y, 0.3);         // the hangar's roof, dim skylights in it
    alb = mix(vec3(0.05, 0.055, 0.065), vec3(0.1), sk); rough = 0.7; spec = 0.2; emit = vec3(0.55, 0.65, 0.85) * SUN * 0.02 * sk; }
  else if (m < 58.5) { float dx = p.x < 6.15 ? 3.7 : 8.6, sp = fract(p.y * 2.2 + atan(p.z + 7.0, p.x - dx) / 6.2831853);        // a spiral duct
    alb = vec3(0.6, 0.62, 0.66) * (1.0 - 0.45 * smoothstep(0.05, 0.0, abs(sp - 0.5))); rough = 0.3; spec = 0.8; gloss = 0.3; }
  else {   // a machine cell: white, a dark window in its front, a lamp beside it
    float lx = p.x - (p.x < 8.9 ? 7.6 : 10.2); alb = vec3(0.8, 0.81, 0.83) * (0.95 + 0.06 * n); rough = 0.5; spec = 0.3;
    if (N.z > 0.5 && abs(lx) < 0.75 && p.y > 1.15 && p.y < 2.0) { alb = vec3(0.03, 0.04, 0.06); rough = 0.08; spec = 0.6; gloss = 0.5; emit = vec3(0.6, 0.75, 1.0) * SUN * 0.006; }
    if (N.z > 0.5 && length(vec2(lx + 0.55, p.y - 0.9)) < 0.05) emit = (p.x < 8.9 ? vec3(1.0, 0.8, 0.2) : vec3(0.4, 1.0, 0.4)) * SUN * 0.4;
  }
}
float plSetFar(vec3 ro, vec3 rd){ return 1e9; }
vec3 plSetOutside(vec3 p, vec3 rd, float t){ return vec3(0.0); }
vec3 plSetSky(vec3 rd){ return vec3(0.0); }
/** What a glossy surface sees where the last frame has nothing: in the hall white walls under a dark roof; in the set, the dark. */
vec3 plSetEnv(vec3 p, vec3 R){
  float hall = smoothstep(DX + 0.4, DX - 0.4, p.x);
  return mix(vec3(0.6, 0.7, 1.0) * SUN * 0.004, SUN * (vec3(0.8, 0.82, 0.86) * 0.03 * (1.0 - smoothstep(0.2, 0.6, R.y)) + 0.008), hall);
}
vec4 plSetHaze(){ return vec4(0.0); }
vec3 plSetGlassT(vec3 ro, vec3 rd, float tHit){ return vec3(1.0); }
vec3 plSetVol(vec3 ro, vec3 rd, float tHit){ vec3 x = ro + rd * min(tHit, 30.0); float hall = smoothstep(DX + 2.0, DX - 2.0, 0.5 * (ro.x + x.x));
  return mix(vec3(0.45, 0.6, 1.0) * 0.3, vec3(0.957, 1.0, 1.087), hall) * SUN * 0.01 * (1.0 - exp(-max(min(tHit, 40.0) - 3.0, 0.0) * 0.012)); }   // a little haze: white in the hall, blue in the set
`;

/** The fragment shader for one indoor set: the SCENE program's library, the shared indoor kit, the set, and the kit's main(). */
export function platIndoor(set: number) {
  const code = ({ 2: WORKSHOP, 3: FACTORY, 4: LISTING, 5: CONTROL, 6: BAY, 7: HAT } as Record<number, string>)[set];
  if (!code) throw new Error(`gfx3d/platformIndoor.ts: no set ${set}`);
  return SCENE.replace(/void main\(\)\{[\s\S]*$/, (set >= 6 ? '#define SHADE_ALL\n' : '') + COMMON + code + MAIN); // the other sets' programs are exactly as they were
}

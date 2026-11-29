// A platform level's set in XG graphics, for the 3D engine (engine.ts): the place drawn in depth behind the play, while
// Phaser keeps everything that moves (scenes/platform3d.ts lays this canvas under Phaser's, which is left clear). It is
// the SCENE program with its own main(): the planet, the air, the clouds and the sea come from there unchanged.
//
// Units: metres. x runs along the level from its left end, y up from the water, z towards the camera; the play is the
// plane z = 0, where the camera's picture of it matches Phaser's exactly (platform3d.ts puts the camera so), so every
// sprite stands on the ground drawn here. What the scene's own map gives (uGround, uPlats, uFire) is drawn by the
// common part; the rest is one set per theme (uPlatK.y: 1 Stennis to Wallops, for Archimedes and the tank).
import { SCENE } from './shaders';

const PLAT_CODE = /* glsl */ `
uniform vec4 uGround[8];    // the ground: x0, x1, its top (x0 > x1: none); in order along x
uniform vec4 uPlats[12];    // platforms: x0, x1, top, thickness
uniform vec4 uFire[2];      // test positions: x, the ground's top, how hard the engine burns 0..1, seconds since it lit (x > 1e5: none)
uniform vec4 uSignA[16];    // boards and lettering: where the face's middle is, and how far in front of or behind it lettering may land
uniform vec4 uSignB[16];    // their half width and half height; 1 a board on two posts, 0 lettering on whatever stands there (x <= 0: none)
uniform vec4 uSignUV[16];   // and where each face is in the atlas: u0, v0, u1, v1 (v0 the top)
uniform sampler2D uSignT;
uniform vec4 uPlatK;        // the level's length; the set; the atlas's width and height in texels
uniform vec4 uPipe;         // the overhead cryogenic line the ice falls from: the x of each (1e6: none), its height
uniform sampler2D uPrevT; uniform mat3 uPrevCM; uniform vec3 uPrevEye; uniform float uPrevTan, uPrevOk;   // the last frame, its depth in alpha, and its camera: for reflections
uniform vec4 uSignBox[2];   // the box the boards stand in: its middle, its half size
uniform float uDbg;         // dev: leave parts out to time them (1 clouds, 2 ground, 4 things, 8 shadows, 16 flames, 32 air)
bool dbg(float b){ return mod(floor(uDbg / b), 2.0) > 0.5; }

float plH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float plN(vec2 p){ return textureLod(uN2, p, 0.0).r; }
float plL(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 plSunC(){ return sunT(0.02, uSun.y) * SUN; }
mat2 plRot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
/** The sky's light on a surface: blue from above, green from the ground below. */
vec3 plSky(vec3 N){
  float k = N.y * 0.5 + 0.5, day = smoothstep(0.03, 0.45, uSun.y);
  vec3 up = mix(vec3(0.27, 0.27, 0.36), vec3(0.2, 0.31, 0.52), day), low = mix(vec3(0.11, 0.11, 0.08), vec3(0.11, 0.14, 0.08), day);
  return (mix(low, up, k) + sunT(0.5, uSun.y) * vec3(0.13, 0.12, 0.1) * max(dot(N, uSun), 0.0) * 0.5) * SUN * 0.12 * gDay * mix(0.55, 1.0, day);
}
/** The X of bracing across a face: uv in the face, panels \`cell\` square, bars \`r\` thick. */
float plBrace(vec2 uv, float cell, float r){ vec2 l = mod(uv, cell) - 0.5 * cell; return min(abs(l.x - l.y), abs(l.x + l.y)) * 0.7071 - r; }

// ---------------------------------------------------------------- the ground and the water
/** Stennis to Wallops: where the near shore runs (land is nearer than it), and the far one (land again beyond it). */
float plShoreZ(float x){ return mix(-86.0 + 8.0 * sin(x * 0.034 + 1.1) + 4.0 * sin(x * 0.091 + 0.4), -52.0 + 3.0 * sin(x * 0.07), smoothstep(78.0, 92.0, x)); }
float plFarZ(float x){ return mix(-205.0 + 7.0 * sin(x * 0.05), -265.0 + 6.0 * sin(x * 0.04), smoothstep(52.0, 70.0, x)) - 2.0 * max(x - 108.0, 0.0) * max(x - 108.0, 0.0); }
/** How far a point is from the water of the channels cut back from the gaps in the ground (negative: in it). */
float plChan(vec2 xz){
  float d = 1e9;
  for (int i = 0; i < 7; i++) {
    vec4 a = uGround[i], b = uGround[i + 1]; if (b.x > b.y) break;
    float hw = 0.5 * (b.x - a.y); if (hw <= 0.0) continue;
    d = min(d, abs(xz.x - 0.5 * (a.y + b.x)) - (hw + clamp((-xz.y - 4.5) * 0.16, 0.0, 4.5)));   // as wide as the gap at the apron, wider as it runs back to the water
  }
  return d;
}
/** The far shore's pines: a canopy of crowns standing on bare trunks, read as heights. */
float plPines(vec2 xz, float inl){
  vec2 c = floor(xz / 7.0 - 0.5); float h = 0.0;
  for (int j = 0; j < 4; j++) {
    vec2 id = c + vec2(float(j % 2), float(j / 2)), r3 = vec2(plH(id), plH(id + 17.3));
    if (r3.x < 0.15) continue;
    vec2 at = (id + 0.5 + (r3 - 0.5) * 0.3) * 7.0; float R = 2.3 + 1.3 * r3.y, H = (15.0 + 9.0 * r3.x) * smoothstep(4.0, 16.0, inl), r = length(xz - at);
    if (r < R) h = max(h, H * (0.6 + 0.3 * sqrt(1.0 - r * r / (R * R)) + 0.1 * textureLod(uN2, xz / 3.3 + r3, 0.0).r));
  }
  return h;
}
/** The ground's height at a point (the water stands at 0, so below it is under water), and what covers it: 0 water, 1 grass, 2 sand, 3 the far shore's pines, 4 its marsh. */
float plGround(vec2 xz, out float kind){
  float x = xz.x, z = xz.y; kind = 0.0;
  if (z > 2.0) return -1.0;                                                    // in front of the quay: water
  float far = plFarZ(x);
  if (z < far) {
    float inl = far - z, h = 0.6 * smoothstep(0.0, 7.0, inl) - 0.3;
    if (x < 66.0 && inl > 3.0) { float pn = plPines(xz, inl) * smoothstep(66.0, 50.0, x); if (pn > 0.0) { kind = 3.0; return max(h, pn); } }
    kind = h > 0.0 ? 4.0 : 0.0; return h;
  }
  float s = z - plShoreZ(x), bank = min(s, plChan(xz)), sand = smoothstep(78.0, 90.0, x);
  float dune = sand * (1.1 + 0.9 * plN(xz / 23.0 + 0.2)) * smoothstep(-7.0, -15.0, z) * smoothstep(1.0, 12.0, s) * (0.6 + 0.4 * sin(x * 0.21 + z * 0.13));
  float h = 0.5 + 0.06 * (plN(xz / 41.0) - 0.5) + dune;
  h = mix(-0.45, h, smoothstep(-0.4, 1.6 + sand * 9.0, bank));                // the banks, and at Wallops a beach
  kind = h > 0.0 ? (sand > 0.5 || (sand > 0.1 && plN(xz / 9.0) < sand) ? 2.0 : 1.0) : 0.0;
  return h;
}
float plGroundH(vec2 xz){ float k; return max(plGround(xz, k), 0.0); }
/** Where a ray first meets the ground or the water: a march over the heights, finer near the camera. */
float plMarchG(vec3 ro, vec3 rd, float tMax, float jit){
  if (rd.y > 0.11) return 1e9;
  float t = max((ro.z - 2.0) / max(-rd.z, 1e-4), 0.0);
  if (rd.y < 0.0) { float tw = ro.y / -rd.y; if (tw < t) return tw; }        // the water in front of the quay
  float tp = t, dp = 1.0; t += 0.05 * jit;
  for (int i = 0; i < 150; i++) {
    vec3 p = ro + rd * t; if (p.y > 28.0 && rd.y > 0.0) return 1e9;
    float d = p.y - plGroundH(p.xz);
    if (d < 0.0) { float lo = tp, hi = t; for (int k = 0; k < 5; k++) { float m = 0.5 * (lo + hi); vec3 q = ro + rd * m; if (q.y - plGroundH(q.xz) < 0.0) hi = m; else lo = m; } return hi; }
    tp = t; dp = d;
    t += max(d * (p.z < plFarZ(p.x) + 2.0 ? 0.16 : 0.75), 0.04 + 0.006 * t);
    if (t > tMax) break;
  }
  if (rd.y < 0.0) return ro.y / -rd.y;                                         // far out, the water
  return 1e9;
}

// ---------------------------------------------------------------- what stands: the play, the boards, the set
// The groups of things, each in a box: 0 the play, 1 the boards, then the set's (Stennis to Wallops: 2 the LOX and methane row,
// 3 the barge, 4 the A-3 stand, 5 the pines, 6 the hall, 7 the test yard, 8 the assembly building, 9 Launch Complex 3, 10 the skipjack).
// A ray is tested against every box once; only the groups it passes through are worked out as it goes (gMask).
const int NG = 11;
vec3 gC[NG], gH[NG]; int gMask = 0x7ff;
void plGroups(){
  gC[0] = vec3(0.5 * uPlatK.x, 3.8, -1.15); gH[0] = vec3(0.5 * uPlatK.x + 1.0, 7.2, 3.55); gC[1] = uSignBox[0].xyz; gH[1] = uSignBox[1].xyz;
  for (int k = 2; k < NG; k++) { gC[k] = vec3(0.0, -1e5, 0.0); gH[k] = vec3(0.0); }
  if (uPlatK.y > 0.5 && uPlatK.y < 1.5) {
    gC[2] = vec3(25.0, 9.0, -64.0); gH[2] = vec3(23.0, 9.5, 16.0);
    gC[3] = vec3(13.5, 1.8, -115.0); gH[3] = vec3(12.5, 3.4, 2.8);
    gC[4] = vec3(-6.0, 33.0, -235.0); gH[4] = vec3(11.0, 34.0, 11.0);
    gC[5] = vec3(10.0, 12.0, -40.0); gH[5] = vec3(42.0, 12.5, 16.0);
    gC[6] = vec3(62.0, 8.0, -52.0); gH[6] = vec3(11.5, 8.5, 11.0);
    gC[7] = vec3(76.0, 4.5, -26.0); gH[7] = vec3(10.5, 5.0, 4.5);
    gC[8] = vec3(96.0, 7.0, -42.0); gH[8] = vec3(8.0, 7.5, 7.0);
    gC[9] = vec3(115.0, 19.0, -70.0); gH[9] = vec3(13.0, 20.0, 20.0);
    gC[10] = vec3(90.0, 6.5, -165.0); gH[10] = vec3(12.0, 7.0, 16.0);
  }
}
/** Which groups the segment from ro along rd, out to tMax, passes through; and the stretch of it they cover. */
int plMask(vec3 ro, vec3 rd, float tMax, out float t0, out float t1){
  int m = 0; t0 = 1e9; t1 = -1.0; vec3 iv = 1.0 / rd;
  for (int k = 0; k < NG; k++) { vec3 ta = (gC[k] - gH[k] - ro) * iv, tb = (gC[k] + gH[k] - ro) * iv, tn = min(ta, tb), tf = max(ta, tb);
    float a = max(max(tn.x, tn.y), max(tn.z, 0.0)), b = min(min(min(tf.x, tf.y), tf.z), tMax);
    if (b > a) { m |= 1 << k; t0 = min(t0, a); t1 = max(t1, b); } }
  return m;
}
#define UN(dd, mm) { float d_ = (dd); if (d_ < r.x) r = vec2(d_, mm); }
/** A group of things in its box: far from the box, the box's distance stands in for them (it can never be a hit); near it, they are worked out. */
#define NEAR(bb) float b_ = (bb); if (b_ > 0.6) { if (b_ < r.x) r = vec2(b_, -2.0); } else
/** Stennis to Wallops (2024–2026): the test complex at Stennis, the hall at Middle River, the test yard, Wallops Island and Launch Complex 3. */
vec2 plStennis(vec3 p, float best){
  vec2 r = vec2(best, -1.0);
  // ---- Stennis: LOX and methane, a pipe rack, the flare stack
  if ((gMask & 4) != 0) { NEAR(sdBox(p - gC[2], gH[2])) {
    UN(length(p - vec3(12.0, 6.6, -60.0)) - 3.4, 6.0)
    { vec3 q = p - vec3(12.0, 0.0, -60.0); q.xz = abs(q.xz) - 2.3; UN(sdBox(q - vec3(0.0, 3.3, 0.0), vec3(0.16, 3.3, 0.16)), 5.0) }
    UN(sdSeg(p, vec3(29.5, 4.0, -62.0), vec3(36.5, 4.0, -62.0)) - 2.3, 6.0)
    { vec3 q = p - vec3(33.0, 0.0, -62.0); q.x = abs(q.x) - 2.6; UN(sdBox(q - vec3(0.0, 1.0, 0.0), vec3(0.3, 1.0, 1.6)), 22.0) }
    { vec3 q = p - vec3(41.0, 0.0, -78.0); UN(max(length(q.xz) - 0.32, abs(q.y - 8.0) - 8.0), 5.0) UN(sdCyl(q - vec3(0.0, 16.2, 0.0), 0.5, 0.25), 5.0)
      float fl = 0.85 + 0.15 * sin(uTime * 23.0) * sin(uTime * 7.1); UN(sdEll(q - vec3(0.0, 17.1 + 0.2 * fl, 0.0), vec3(0.42, 0.95, 0.42) * fl) * 0.8, 19.0) }
    UN(max(length(p.yz - vec2(1.7, -50.0)) - 0.22, abs(p.x - 25.0) - 21.0), 6.0)
    UN(max(length(p.yz - vec2(2.25, -50.0)) - 0.15, abs(p.x - 25.0) - 21.0), 5.0)
    { float sx = mod(p.x - 4.0, 5.0) - 2.5; UN(max(sdBox(vec3(sx, p.y - 1.25, p.z + 50.0), vec3(0.08, 1.25, 0.5)), abs(p.x - 25.0) - 21.0), 5.0) }
  } }
  // ---- a LOX barge and its tug, on the water
  if ((gMask & 8) != 0) { NEAR(sdBox(p - gC[3], gH[3])) {
    UN(sdBox(p - vec3(11.0, 0.4, -115.0), vec3(8.0, 0.9, 2.3)) - 0.1, 11.0)
    UN(sdSeg(p, vec3(5.0, 2.9, -115.0), vec3(17.0, 2.9, -115.0)) - 1.55, 6.0)
    UN(sdBox(p - vec3(22.6, 0.5, -115.0), vec3(2.4, 0.9, 1.7)) - 0.15, 10.0)
    UN(sdBox(p - vec3(22.2, 2.2, -115.0), vec3(1.1, 0.8, 1.1)), 6.0)
  } }
  // ---- the A-3 test stand, across the water among the pines
  if ((gMask & 16) != 0) { NEAR(sdBox(p - gC[4], gH[4])) {
    vec3 q = p - vec3(-6.0, 0.0, -235.0);
    UN(sdBox(q - vec3(0.0, 2.5, 0.0), vec3(10.0, 2.5, 10.0)), 22.0)
    UN(max(lattice(q - vec3(0.0, 31.0, 0.0), vec2(7.0), 7.0, 0.35), abs(q.y - 31.0) - 26.0), 16.0)
    UN(sdBox(q - vec3(0.0, 57.6, 0.0), vec3(9.0, 0.6, 9.0)), 16.0)
    UN(sdBox(q - vec3(0.0, 61.0, 0.0), vec3(4.0, 2.8, 4.0)), 6.0)
  } }
  // ---- longleaf pines between the stand and the road
  if ((gMask & 32) != 0) { NEAR(sdBox(p - gC[5], gH[5])) {
    float id = floor((p.x + 32.0) / 9.0), h = plH(vec2(id, 3.7)), h2 = plH(vec2(id, 9.1)), h3 = plH(vec2(id, 1.3));
    float cx = -32.0 + (id + 0.5) * 9.0 + (h - 0.5) * 3.0, edge = min(p.x + 32.0 - id * 9.0, (id + 1.0) * 9.0 - p.x - 32.0) + 0.2;
    if ((cx < 7.0 || (cx > 42.0 && cx < 49.0)) && h3 > 0.25) {
      float H = 13.0 + 9.0 * h2; vec3 q = p - vec3(cx, 0.4, -30.0 - h * 20.0);
      UN(max(length(q.xz) - 0.2 - 0.06 * (1.0 - q.y / H), abs(q.y - H * 0.42) - H * 0.42), 17.0)
      vec3 cq = q - vec3(0.0, H * 0.82, 0.0);
      if (sdEll(cq, vec3(3.6, H * 0.22 + 1.2, 3.6)) < 0.8) {
        float cr = 1e9, br = 1e9;
        for (int k = 0; k < 5; k++) { float a = float(k) * 2.4 + h * 6.3, rr2 = 0.9 + 1.4 * fract(h3 * 7.1 + float(k) * 0.37); vec3 o = vec3(cos(a) * rr2, (float(k) - 2.0) * H * 0.045 + 0.4 * sin(a * 3.0), sin(a) * rr2);
          cr = min(cr, sdEll(cq - o, vec3(1.25, 0.75, 1.25))); br = min(br, sdSeg(cq, vec3(0.0, o.y - 1.1, 0.0), o) - 0.07); }
        cr += (textureLod(uN3, q * 0.3 + id * 0.37, 0.0).r - 0.5) * 0.9; UN(cr * 0.7, 18.0) UN(br, 17.0)
      } else UN(sdEll(cq, vec3(3.6, H * 0.22 + 1.2, 3.6)) * 0.9, 18.0)
    }
    r.x = min(r.x, edge);
  } }
  // ---- Middle River: the Space Structures Complex, its door open on the fibre-placement machine and a tank section on the mandrel
  if ((gMask & 64) != 0) { NEAR(sdBox(p - gC[6], gH[6])) {
    vec3 q = p - vec3(62.0, 0.0, -52.0);
    float outer = max(sdBox(q - vec3(0.0, 7.8, 0.0), vec3(10.5, 7.8, 10.0)), (q.y - 15.6 + abs(q.z) * 0.21) * 0.98);
    float inner = max(sdBox(q - vec3(0.0, 7.4, 0.0), vec3(10.15, 7.4, 9.65)), q.y - 15.25 + abs(q.z) * 0.21);
    UN(max(max(outer, -inner), -sdBox(q - vec3(0.0, 5.35, 10.0), vec3(8.0, 5.35, 0.8))), 6.0)
    vec3 c = q - vec3(0.0, 0.0, 3.0), cl = vec3(abs(c.x) - 6.6, c.y, c.z);
    UN(sdBox(cl - vec3(0.0, 4.8, 0.0), vec3(0.35, 4.8, 0.35)), 13.0)
    UN(sdBox(c - vec3(0.0, 9.9, 0.0), vec3(7.0, 0.4, 0.45)), 13.0)
    UN(sdBox(c - vec3(0.0, 8.6, 0.0), vec3(1.1, 0.9, 0.7)), 6.0)
    UN(max(length(c.yz - vec2(3.4, 0.0)) - 2.45, abs(c.x) - 6.0), 14.0)
    UN(max(length(c.yz - vec2(3.4, 0.0)) - 0.35, abs(c.x) - 7.8), 5.0)
    UN(sdBox(vec3(abs(c.x) - 7.8, c.y - 1.7, c.z), vec3(0.4, 1.7, 0.6)), 13.0)
  } }
  // ---- the test yard: January's tank, and the replacement dome under inspection
  if ((gMask & 128) != 0) { NEAR(sdBox(p - gC[7], gH[7])) {
    vec3 q = p - vec3(69.5, 0.0, -26.0);
    UN(sdSeg(q, vec3(0.0, 3.0, 0.0), vec3(0.0, 4.9, 0.0)) - 2.6, 14.0)
    UN(sdCyl(q - vec3(0.0, 0.7, 0.0), 2.9, 0.3), 5.0)
    q = p - vec3(79.5, 0.0, -26.0);
    UN(max(length(q - vec3(0.0, 1.5, 0.0)) - 3.5, 1.5 - q.y), 14.0)
    UN(max(abs(length(q.xz) - 3.4) - 0.2, abs(q.y - 1.0) - 0.5), 5.0)
    UN(sdBox(p - vec3(84.6, 3.9, -26.0), vec3(0.16, 3.5, 0.16)), 13.0)
    UN(sdSeg(p, vec3(84.6, 7.2, -26.0), vec3(80.6, 6.5, -26.0)) - 0.12, 13.0)
    UN(sdBox(p - vec3(80.4, 6.2, -26.0), vec3(0.4, 0.3, 0.35)), 6.0)
  } }
  // ---- Wallops Island: the assembly building, with the Hungry Hippo fairing standing in its door
  if ((gMask & 256) != 0) { NEAR(sdBox(p - gC[8], gH[8])) {
    vec3 q = p - vec3(96.0, 0.0, -42.0);
    float sh = max(sdBox(q - vec3(0.0, 6.6, 0.0), vec3(7.0, 6.6, 6.0)), -sdBox(q - vec3(0.0, 6.3, 0.0), vec3(6.7, 6.3, 5.7)));
    UN(max(sh, -sdBox(q - vec3(0.0, 4.8, 6.0), vec3(4.2, 4.8, 0.6))), 6.0)
    for (int s = 0; s < 2; s++) { float sg = s == 0 ? -1.0 : 1.0; vec3 f = q - vec3(sg * 0.9, 0.5, 3.4); f.xy = plRot(-sg * 0.16) * f.xy;
      UN(max(sdEll(f - vec3(0.0, 3.7, 0.0), vec3(1.4, 3.7, 1.4)), -sg * f.x) * 0.8, 14.0) }
  } }
  // ---- Launch Complex 3: the water tower and the lightning masts
  if ((gMask & 512) != 0) { NEAR(sdBox(p - gC[9], gH[9])) {
    vec3 q = p - vec3(116.0, 0.0, -78.0);
    UN(max(lattice(q - vec3(0.0, 14.0, 0.0), vec2(3.0), 4.5, 0.14), abs(q.y - 14.0) - 14.0), 5.0)
    UN(max(length(q.xz) - 0.7, abs(q.y - 14.0) - 14.0), 6.0)
    UN(sdEll(q - vec3(0.0, 31.5, 0.0), vec3(5.5, 4.0, 5.5)), 6.0)
    for (int k = 0; k < 3; k++) { vec3 m = p - (k == 0 ? vec3(105.0, 0.0, -58.0) : k == 1 ? vec3(125.0, 0.0, -60.0) : vec3(110.0, 0.0, -88.0));
      UN(max(lattice(m - vec3(0.0, 16.0, 0.0), vec2(0.55), 2.2, 0.07), abs(m.y - 16.0) - 16.0), 16.0)
      UN(length(m - vec3(0.0, 32.4, 0.0)) - 0.35, 20.0) }
  } }
  // ---- out on Chesapeake water: a skipjack under sail, a channel marker
  if ((gMask & 1024) != 0) { NEAR(sdBox(p - gC[10], gH[10])) {
    vec3 q = p - vec3(84.0, 0.0, -175.0);
    UN(sdBox(q - vec3(0.0, 0.4, 0.0), vec3(4.5, 0.5, 1.2)) - 0.1, 6.0)
    UN(sdSeg(q, vec3(0.0, 0.8, 0.0), vec3(0.0, 13.0, 0.0)) - 0.12, 17.0)
    UN(max(abs(q.z) - 0.04, max(max(0.2 - q.x, 1.5 - q.y), q.y - 12.5 + (q.x - 0.2) * 1.9) * 0.5), 21.0)
    UN(max(abs(q.z) - 0.04, max(max(q.x + 0.2, 1.2 - q.y), q.y - 11.0 + (-q.x - 0.2) * 2.4) * 0.38), 21.0)
    UN(max(length(p.xz - vec2(99.0, -150.0)) - 0.15, abs(p.y - 2.0) - 2.0), 23.0)
  } }
  return r;
}
/** The play: the apron, the platforms on their posts, the test positions; then the boards; then the set. */
vec2 plSD(vec3 p){
  vec2 r = vec2(1e9, 0.0);
  if ((gMask & 1) != 0) { NEAR(sdBox(p - gC[0], gH[0])) {
    for (int i = 0; i < 8; i++) { vec4 g = uGround[i]; if (g.x > g.y) break;
      UN(sdBox(p - vec3(0.5 * (g.x + g.y), 0.5 * (g.z - 3.2), -1.15), vec3(0.5 * (g.y - g.x), 0.5 * (g.z + 3.2), 3.35) - 0.03) - 0.03, 1.0) }
    for (int i = 0; i < 12; i++) { vec4 q = uPlats[i]; if (q.x > q.y) break;
      float cx = 0.5 * (q.x + q.y), hw = 0.5 * (q.y - q.x);
      UN(sdBox(p - vec3(cx, q.z - 0.5 * q.w, 0.0), vec3(hw, 0.5 * q.w, 1.1) - 0.02) - 0.02, 3.0)
      UN(sdBox(p - vec3(cx, q.z - 0.06, 1.12), vec3(hw, 0.06, 0.05)), 4.0)                                     // the yellow nosing
      vec3 pp = vec3(abs(p.x - cx) - (hw - 0.18), p.y - 0.5 * (q.z - q.w - 0.3), p.z + 0.95);
      UN(sdBox(pp, vec3(0.06, 0.5 * (q.z - q.w + 0.3), 0.06)), 5.0) }
    for (int i = 0; i < 2; i++) { float px = i == 0 ? uPipe.x : uPipe.y; if (px > 1e5) continue;   // the cryogenic line overhead, on two lattice towers
      vec3 q = p - vec3(px, uPipe.z, -0.55);
      { NEAR(sdBox(q - vec3(0.0, -0.5 * uPipe.z, 0.0), vec3(7.6, 0.5 * uPipe.z + 0.6, 0.7))) {
        UN(max(length(q.yz) - 0.2, abs(q.x) - 7.2), 6.0)
        UN(max(length(q.yz - vec2(0.42, 0.0)) - 0.09, abs(q.x) - 7.2), 5.0)
        vec3 tq = vec3(abs(q.x) - 7.0, q.y + 0.5 * uPipe.z, q.z); UN(max(lattice(tq, vec2(0.32), 0.9, 0.035), abs(tq.y) - 0.5 * uPipe.z - 0.3), 5.0)
        UN(sdBox(vec3(abs(q.x) - 7.0, q.y - 0.3, q.z), vec3(0.45, 0.06, 0.45)), 4.0)
      } }
    }
    for (int i = 0; i < 2; i++) { vec4 F = uFire[i]; if (F.x > 1e5) continue;
      vec3 q = p - vec3(F.x, F.y, -0.35);
      { NEAR(sdBox(q - vec3(0.0, 3.9, 0.0), vec3(1.6, 4.0, 1.4))) {
        UN(sdBox(vec3(abs(q.x) - 1.12, q.y - 3.84, abs(q.z) - 0.95), vec3(0.13, 3.84, 0.13)), 5.0)                // four legs
        UN(sdBox(q - vec3(0.0, 7.3, 0.0), vec3(1.35, 0.2, 1.15)), 4.0)                                         // the deck, in safety yellow
        UN(max(plBrace(q.xy - vec2(1.12, 0.8), 2.24, 0.05), max(abs(q.z + 0.95) - 0.05, max(abs(q.x) - 1.12, abs(q.y - 3.9) - 3.1))), 5.0)   // bracing at the back
        UN(max(plBrace(q.zy - vec2(0.95, 0.8), 1.9, 0.05), max(abs(abs(q.x) - 1.12) - 0.05, max(abs(q.z) - 0.95, abs(q.y - 3.9) - 3.1))), 5.0)
        UN(max(sdCone(q - vec3(0.0, 5.12, 0.0), 0.8, 0.8, 0.26), -sdCone(q - vec3(0.0, 5.08, 0.0), 0.82, 0.76, 0.22)), 8.0)   // Archimedes, nozzle down
        UN(sdCyl(q - vec3(0.0, 6.15, 0.0), 0.34, 0.28), 8.0)
        UN(sdBox(q - vec3(0.0, 6.75, 0.0), vec3(0.55, 0.33, 0.42)) - 0.05, 5.0)
        UN(sdSeg(vec3(abs(q.x), q.y, q.z), vec3(0.32, 6.2, 0.0), vec3(1.0, 7.1, 0.0)) - 0.05, 5.0)
        UN(sdBox(q - vec3(-0.75, 3.9, 1.0), vec3(0.28, 0.14, 0.06)), 5.0)                                      // the lamp's box
        UN(sdBox(q - vec3(0.0, 0.05, 0.0), vec3(1.5, 0.08, 1.2)), 5.0)                                         // the blast plate
      } }
    }
  } }
  if ((gMask & 2) != 0) { NEAR(sdBox(p - gC[1], gH[1])) for (int i = 0; i < 16; i++) { vec4 B = uSignB[i]; if (B.x <= 0.0 || B.z < 0.5) break;
    vec3 q = p - uSignA[i].xyz;
    { NEAR(sdBox(q - vec3(0.0, -0.5 * uSignA[i].y, 0.0), vec3(B.x + 0.3, 0.5 * uSignA[i].y + B.y + 0.3, 0.4))) {
      UN(sdBox(q, vec3(B.x + 0.06, B.y + 0.06, 0.04)) - 0.01, 9.0)
      float lo = 0.45 - uSignA[i].y, hi = -B.y;
      UN(sdBox(vec3(abs(q.x) - (B.x - 0.4), q.y - 0.5 * (lo + hi), q.z + 0.09), vec3(0.05, 0.5 * (hi - lo), 0.05)), 5.0) } }
  } }
  if (uPlatK.y > 0.5 && uPlatK.y < 1.5) { vec2 s = plStennis(p, r.x); if (s.x < r.x) r = s; }
  return r;
}
vec3 plNorm(vec3 p, float t){
  vec2 e = vec2(0.0015 + 0.0004 * t, -0.0015 - 0.0004 * t);
  return normalize(e.xyy * plSD(p + e.xyy).x + e.yyx * plSD(p + e.yyx).x + e.yxy * plSD(p + e.yxy).x + e.xxx * plSD(p + e.xxx).x);
}
float plAO(vec3 p, vec3 N){ float o = 0.0, s = 1.0; for (int i = 1; i <= 4; i++) { float h = 0.12 * float(i * i); o += (h - plSD(p + N * h).x) * s; s *= 0.6; } return clamp(1.0 - 0.9 * o, 0.2, 1.0); }
/** Sunlight reaching a point past what stands: a soft shadow. */
float plSunVis(vec3 p, float far){
  float s = 1.0, t = 0.06; if (dbg(8.0)) return 1.0;
  float a0, a1; int keep = gMask; gMask = plMask(p, uSun, far, a0, a1); if (gMask == 0) { gMask = keep; return 1.0; } t = max(t, a0 - 0.5);
  for (int i = 0; i < 24; i++) { vec3 q = p + uSun * t; if (q.y > 66.0) break; float d = plSD(q).x; s = min(s, 9.0 * d / t); if (s < 0.02) break; t += clamp(d, 0.08, 8.0); if (t > min(far, a1)) break; if (i == 23) s = 0.0; }
  gMask = keep; return clamp(s, 0.0, 1.0);
}

// ---------------------------------------------------------------- light and lettering
/** The engines' light, while they burn: blue methane flame low over the apron. */
vec3 plFireE(vec3 p, vec3 N){
  vec3 E = vec3(0.0);
  for (int i = 0; i < 2; i++) { vec4 F = uFire[i]; if (F.x > 1e5 || F.z < 0.01) continue;
    vec3 l = vec3(F.x, F.y + 1.6, -0.35) - p; float d2 = dot(l, l), fl = 0.88 + 0.12 * sin(uTime * 61.0 + float(i)) * sin(uTime * 37.0);
    E += vec3(0.32, 0.55, 1.0) * F.z * fl * SUN * 0.9 * (max(dot(N, l * inversesqrt(d2)), 0.0) * 0.8 + 0.2) / (1.0 + d2 * 0.12); }
  return E;
}
/** A board's face or lettering painted on what is there; a = how much of it shows. */
vec4 plLetters(vec3 p, vec3 N, float t){
  if (N.z < 0.35) return vec4(0.0);
  for (int i = 0; i < 16; i++) { vec4 B = uSignB[i]; if (B.x <= 0.0) break; vec4 A = uSignA[i];
    if (abs(p.z - A.z) > A.w) continue;
    vec2 d = (p.xy - A.xy) / B.xy; if (abs(d.x) > 1.0 || abs(d.y) > 1.0) continue;
    vec4 R = uSignUV[i]; vec2 uv = mix(R.xy, R.zw, vec2(d.x * 0.5 + 0.5, 0.5 - d.y * 0.5));
    float tpm = (R.z - R.x) * uPlatK.z / (2.0 * B.x), lod = log2(max(t * 2.0 * uTan / uRes.y * tpm / max(N.z, 0.3), 1.0));
    vec4 c = textureLod(uSignT, uv, lod); return vec4(pow(c.rgb / max(c.a, 1e-3), vec3(2.2)), c.a); }
  return vec4(0.0);
}
/** Light a surface: sun, sky, a little bounce, and a sheen. */
vec3 plLit(vec3 alb, vec3 N, vec3 V, float rough, float spec, float sh, float ao){
  vec3 sc = plSunC(); float nl = max(dot(N, uSun), 0.0), nv = max(dot(N, V), 0.03);
  vec3 H = normalize(uSun + V); float nh = max(dot(N, H), 0.0);
  vec3 bounce = vec3(0.1, 0.11, 0.07) * sc * max(uSun.y, 0.0) * 0.32 * (0.55 - 0.45 * N.y);
  vec3 col = alb / PI * (sc * nl * sh + plSky(N) * ao * 4.4 + bounce * ao);
  col += spec * (0.04 + 0.96 * pow(1.0 - max(dot(H, V), 0.0), 5.0)) * min(ggx(nh, max(rough, 0.12)), 14.0) * 0.25 / max(nv, 0.3) * nl * sh * sc;
  return col;
}
/** Inside the hall at Middle River: out of the sky, under its own lamps. */
float plIndoors(vec3 p){ vec3 q = p - vec3(62.0, 0.0, -52.0); return uPlatK.y > 0.5 && uPlatK.y < 1.5 && sdBox(q - vec3(0.0, 7.4, -0.5), vec3(10.15, 7.4, 9.2)) < 0.0 ? 1.0 : 0.0; }

vec3 plShadeObj(vec3 p, vec3 rd, float m, float t){
  vec3 N = plNorm(p, t), V = -rd; float n = textureLod(uN3, p * 0.31, 0.0).r, n2 = textureLod(uN3, p * 1.7 + 0.4, 0.0).g;
  vec3 alb = vec3(0.5); float rough = 0.6, spec = 0.3; vec3 emit = vec3(0.0);
  if (m < 1.5) {                                                              // the apron: concrete in the sun, with joints, stains, and weed at the waterline
    alb = vec3(0.3, 0.295, 0.28) * (0.8 + 0.34 * n) * (0.88 + 0.12 * textureLod(uN2, p.xz / 9.0, 0.0).g);
    if (N.y > 0.5) { float jx = abs(fract(p.x / 3.2) - 0.5) * 3.2, jz = abs(fract(p.z / 2.4) - 0.5) * 2.4; alb *= 0.72 + 0.28 * smoothstep(0.0, 0.035, min(jx, jz)); alb = mix(alb, vec3(0.45, 0.44, 0.41), smoothstep(1.9, 2.15, p.z) * 0.6); }
    else { alb *= mix(0.55, 1.0, smoothstep(-1.2, 0.5, p.y)); alb = mix(alb, vec3(0.05, 0.08, 0.04), smoothstep(0.5, -0.2, p.y) * 0.8); alb *= 0.85 + 0.3 * smoothstep(0.4, 0.6, fract(p.y * 1.2 + n * 0.3)) * 0.4; }
    rough = 0.85; spec = 0.15;
  } else if (m < 3.5) { alb = vec3(0.17, 0.18, 0.2) * (0.8 + 0.4 * n); if (N.y > 0.5) alb *= 0.45 + 0.55 * step(0.32, fract(p.x / 0.16)); rough = 0.45; spec = 0.6; }
  else if (m < 4.5) { alb = vec3(0.7, 0.5, 0.04); rough = 0.5; spec = 0.4; }
  else if (m < 5.5) { alb = vec3(0.3, 0.32, 0.35) * (0.8 + 0.4 * n); rough = 0.4; spec = 0.6; }
  else if (m < 6.5) {                                                         // white paint; on the hall, ribbed cladding
    alb = vec3(0.72, 0.73, 0.72) * (0.9 + 0.12 * n);
    vec3 q = p - vec3(62.0, 0.0, -52.0);
    if (abs(q.x) < 10.6 && abs(q.z) < 10.1 && q.y < 15.7) { alb *= 0.9 + 0.1 * smoothstep(0.2, 0.5, abs(fract((abs(N.x) > 0.5 ? p.z : p.x) / 0.45) - 0.5)); alb *= mix(0.8, 1.0, smoothstep(0.0, 2.0, q.y)); }
    vec3 w = p - vec3(96.0, 0.0, -42.0); if (abs(w.x) < 7.1 && abs(w.z) < 6.1 && w.y > 11.9) alb = vec3(0.04, 0.09, 0.26);          // Wallops' blue band
    if (abs(w.x) < 7.1 && abs(w.z) < 6.1 && w.y < 0.9) alb *= 0.7;
    rough = 0.5; spec = 0.4;
  } else if (m < 8.5) { alb = vec3(0.07, 0.07, 0.08) * (0.7 + 0.6 * n); rough = 0.3; spec = 0.8;   // the engine: dark metal, hot at the throat while it burns
    for (int i = 0; i < 2; i++) { vec4 F = uFire[i]; if (F.x > 1e5) continue; float h = p.y - F.y; if (abs(p.x - F.x) < 1.0) emit += vec3(1.0, 0.45, 0.15) * F.z * SUN * 0.25 * smoothstep(4.8, 5.9, h) * (1.0 - smoothstep(5.9, 6.0, h)); } }
  else if (m < 9.5) { alb = vec3(0.6); rough = 0.6; spec = 0.25; }
  else if (m < 10.5) { alb = vec3(0.5, 0.04, 0.03); rough = 0.45; spec = 0.5; }
  else if (m < 11.5) { alb = vec3(0.07, 0.09, 0.13); rough = 0.5; spec = 0.4; }
  else if (m < 13.5) { alb = vec3(0.66, 0.5, 0.04); rough = 0.45; spec = 0.4; }
  else if (m < 14.5) {                                                        // carbon composite: near black, a satin sheen with the tape's weave in it
    alb = vec3(0.025, 0.026, 0.03) * (0.8 + 0.4 * n2); rough = 0.28; spec = 0.9;
    vec3 jq = p - vec3(69.5, 0.0, -26.0);
    if (length(jq.xz) < 3.0 && jq.y < 8.0) {                                  // January's tank: the split in it, still weeping water
      float cr = abs(jq.x + 0.55 * sin(jq.y * 1.9) + 0.25 * sin(jq.y * 5.3)) ; emit += vec3(0.25, 0.65, 1.0) * SUN * 0.12 * smoothstep(0.09, 0.0, cr) * smoothstep(1.0, 2.0, jq.y) * smoothstep(7.2, 6.0, jq.y) * step(0.0, jq.z);
    }
    vec3 dq = p - vec3(79.5, 0.0, -26.0); if (length(dq.xz) < 3.7 && dq.y > 1.4) emit += vec3(0.3, 1.0, 0.45) * SUN * 0.05 * exp(-dot(dq.xz - vec2(0.2, 0.4), dq.xz - vec2(0.2, 0.4)) * 0.9);   // the inspection beam's spot
  }
  else if (m < 16.5) { alb = vec3(0.36, 0.38, 0.41); rough = 0.5; spec = 0.5; }
  else if (m < 17.5) { alb = vec3(0.13, 0.08, 0.05) * (0.7 + 0.6 * n2); rough = 0.9; spec = 0.05; }
  else if (m < 18.5) { alb = mix(vec3(0.02, 0.05, 0.02), vec3(0.08, 0.13, 0.04), n2) * (0.7 + 0.5 * n); rough = 0.8; spec = 0.08; }
  else if (m < 19.5) { return vec3(1.0, 0.52, 0.18) * SUN * 1.6 * (0.8 + 0.4 * n2); }
  else if (m < 20.5) { return vec3(1.0, 0.06, 0.03) * SUN * (0.6 + 0.5 * step(0.5, fract(uTime * 0.7))); }
  else if (m < 21.5) { alb = vec3(0.8, 0.78, 0.72); rough = 0.8; spec = 0.1; }
  else if (m < 22.5) { alb = vec3(0.33, 0.32, 0.3) * (0.85 + 0.3 * n); rough = 0.9; spec = 0.1; }
  else { alb = vec3(0.04, 0.2, 0.07); rough = 0.5; spec = 0.4; }
  vec4 lt = plLetters(p, N, t); alb = mix(alb, lt.rgb, lt.a); if (lt.a > 0.5) { rough = 0.7; spec = 0.2; }
  float ins = plIndoors(p), sh = t < 420.0 ? plSunVis(p + N * 0.04, 70.0) : 1.0; sh *= cloudShadow((p - uCam) * 0.001);
  float ao = plAO(p, N);
  vec3 col = plLit(alb, N, V, rough, spec, sh, ao * mix(1.0, 0.16, ins));
  col += alb / PI * (plFireE(p, N) + vec3(1.0, 0.88, 0.7) * SUN * 0.11 * ins * (0.5 + 0.5 * N.y) * ao);
  return col + emit;
}
/** A reflection from the last frame: march the reflected ray, look each step up where the last camera saw it, and stop where it
    passed behind what that camera saw. The fade at the picture's edges keeps the misses from showing. */
vec4 plSSR(vec3 p, vec3 R, float jit){
  if (uPrevOk < 0.5) return vec4(0.0);
  float t = 0.3 + 0.5 * jit, asp = uRes.x / uRes.y;
  for (int i = 0; i < 20; i++) {
    vec3 x = p + R * t, v = x - uPrevEye, l = v * uPrevCM; if (l.z < 0.3) return vec4(0.0);
    vec2 uv = l.xy / (l.z * uPrevTan * vec2(asp, 1.0)) * 0.5 + 0.5; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
    vec4 sp = textureLod(uPrevT, uv, 0.0); float sd = sp.a < 0.0 ? -sp.a : sp.a >= 2950.0 ? 1e9 : sp.a * 1000.0, vd = length(v);
    if (vd > sd + 0.05 && vd < sd + max(1.0, t * 0.12)) return vec4(sp.rgb, smoothstep(0.0, 0.08, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y))));
    t += 0.3 + t * 0.18; if (t > 120.0) break;
  }
  return vec4(0.0);
}
/** Sheltered water: a slow ripple, the sky in it, and the quay's face where the reflection meets it. */
vec3 plWaterNear(vec3 p, vec3 rd, float t, float vis){
  vec2 w = p.xz; float fp = t * 2.0 * uTan / uRes.y, k1 = 1.0 - smoothstep(0.004, 0.03, fp);   // ripples too fine for a pixel are left out, not aliased
  vec2 g = (vec2(textureLod(uN2, w / 0.9 + uTime * vec2(0.05, 0.03), 0.0).r, textureLod(uN2, w / 0.7 - uTime * vec2(0.03, 0.05), 0.0).g) - 0.5) * 0.02 * k1 + (textureLod(uN2, w / 6.0 + uTime * vec2(0.008, 0.004), 0.0).rg - 0.5) * 0.012;
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y)), V = -rd, R = reflect(rd, N);
  float nv = max(dot(N, V), 0.02), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  vec3 refl = skyAt(vec3(0.0, 1.0, 0.0), R) * mix(0.6, 1.0, vis);
  if (p.z > 2.2 && R.z < 0.0) {                                               // the quay's face, standing in the water
    vec3 q = p + R * ((p.z - 2.2) / -R.z);
    for (int i = 0; i < 8; i++) { vec4 s = uGround[i]; if (s.x > s.y) break; float in_ = smoothstep(s.x - 0.05, s.x + 0.05, q.x) * smoothstep(s.y + 0.05, s.y - 0.05, q.x) * smoothstep(s.z + 0.04, s.z - 0.04, q.y);
      if (in_ > 0.0) { vec3 a = vec3(0.3, 0.295, 0.28) * mix(0.55, 1.0, smoothstep(-1.2, 0.5, q.y)); a = mix(a, vec3(0.05, 0.08, 0.04), smoothstep(0.5, -0.2, q.y) * 0.8); refl = mix(refl, a / PI * (plSunC() * max(uSun.z, 0.0) + plSky(vec3(0.0, 0.0, 1.0)) * 4.4) * 0.9, in_); break; } }
  }
  vec4 rs = plSSR(p, R, ign(gl_FragCoord.xy + 3.0, uFrame)); refl = mix(refl, rs.rgb, rs.a * 0.95);
  vec3 H = normalize(uSun + V); float spec = min(ggx(max(dot(N, H), 0.0), 0.08), 60.0) * 0.25 * F * vis;
  vec3 E = plSunC() * max(uSun.y, 0.0) * vis + plSky(N) * 4.4;
  return vec3(0.008, 0.02, 0.016) * E / PI * (1.0 - F) + refl * F + plSunC() * spec + plFireE(p, N) * 0.015;
}
vec3 plShadeG(vec3 p, vec3 rd, float t, float jit){
  float kind; float h = plGround(p.xz, kind);
  vec3 pk = (p - uCam) * 0.001; float tk = t * 0.001, sh = cloudShadow(pk), vis = t < 420.0 ? plSunVis(p + vec3(0.0, 0.05, 0.0), 70.0) : 1.0;
  if (kind < 0.5) {                                                           // water: the planet's sea out in the open, sheltered water in the channels and along the quay, and the shadows of what stands over it
    vec3 col;
    if (p.z > plShoreZ(p.x) + 1.0) col = plWaterNear(p, rd, t, vis);
    else col = ocean(pk, rd, tk) * mix(0.62, 1.0, vis);
    float ch = plChan(p.xz), bank = min(p.z - plShoreZ(p.x), ch); bank = max(bank, plFarZ(p.x) - p.z);   // how far it is to the nearest land (negative: out in the water)
    if (p.z > 1.6) bank = ch < 0.0 ? (p.z < 2.2 ? ch : -length(vec2(p.z - 2.2, ch))) : 2.2 - p.z;       // in front of the quay, its face; in a gap, the gap's sides
    float lace = textureLod(uN2, p.xz / 6.0 + uTime * vec2(0.01, 0.017), 0.0).r, run = 0.5 + 0.5 * sin(bank * 3.0 + uTime * 1.3 + lace * 5.0);
    vec3 E = plSunC() * max(uSun.y, 0.0) * vis + plSky(vec3(0.0, 1.0, 0.0)) * 4.0;
    col = mix(col, vec3(0.8) * E / PI, smoothstep(-2.5 - 4.0 * smoothstep(80.0, 90.0, p.x), 0.0, bank) * smoothstep(0.35, 0.7, lace * (0.6 + 0.6 * run)) * (p.z > 1.6 ? 0.3 : 0.7));   // lace along the banks, surf on the beach, a little where the water laps at the quay
    vec3 F = plFireE(p, vec3(0.0, 1.0, 0.0)); col += F * 0.02 + F * 0.05 * pow(max(dot(reflect(rd, vec3(0.0, 1.0, 0.0)), normalize(vec3(uFire[0].x, 2.5, -0.35) - p)), 0.0), 30.0);
    return col;
  }
  vec2 e = vec2(0.06 + 0.002 * t, 0.0);
  vec3 N = normalize(vec3(plGroundH(p.xz - e.xy) - plGroundH(p.xz + e.xy), 2.0 * e.x, plGroundH(p.xz - e.yx) - plGroundH(p.xz + e.yx)));
  float n = textureLod(uN2, p.xz / 3.1, 0.0).r, nb = textureLod(uN2, p.xz / 37.0 + 0.3, 0.0).g, rough = 0.9, spec = 0.08, ao = 1.0;
  vec3 alb;
  if (kind < 1.5) {                                                           // mown grass, a service road behind the apron, and gravel round what stands
    alb = mix(vec3(0.045, 0.1, 0.025), vec3(0.11, 0.16, 0.045), nb) * (0.8 + 0.4 * n);
    alb *= 0.9 + 0.1 * step(0.5, fract(p.x / 6.0 + p.z * 0.02));
    float road = smoothstep(0.3, 0.0, abs(p.z + 7.2) - 2.1); alb = mix(alb, vec3(0.07, 0.07, 0.075) * (0.85 + 0.3 * n), road);
    alb = mix(alb, vec3(0.36, 0.35, 0.32), smoothstep(0.1, 0.0, abs(abs(p.z + 7.2) - 2.0) - 0.06) * road * step(0.5, fract(p.x / 3.0)));
    alb = mix(alb, vec3(0.26, 0.24, 0.22) * (0.8 + 0.4 * n), smoothstep(-5.6, -4.8, p.z));   // gravel along the back of the apron
    vec3 jq = p - vec3(69.5, 0.0, -26.0); float wet = smoothstep(5.0, 2.5, length(jq.xz * vec2(1.0, 1.6) + vec2(0.0, -1.2)));   // water from January's tank across the yard
    if (wet > 0.0) { alb = mix(alb, vec3(0.03, 0.035, 0.04), wet); rough = mix(rough, 0.08, wet); spec = mix(spec, 1.0, wet); N = normalize(mix(N, vec3(0.0, 1.0, 0.0), wet)); }
  } else if (kind < 2.5) { alb = vec3(0.44, 0.39, 0.3) * (0.82 + 0.3 * n) * (0.9 + 0.1 * sin(p.x * 3.1 + p.z * 1.3 + n * 4.0)); alb = mix(alb, vec3(0.1, 0.13, 0.06), smoothstep(0.62, 0.8, textureLod(uN2, p.xz / 1.7, 0.0).g) * 0.8); }
  else if (kind < 3.5) { float k = clamp((p.y - 8.0) / 16.0, 0.0, 1.0); alb = mix(vec3(0.012, 0.02, 0.01), vec3(0.05, 0.085, 0.03) * (0.7 + 0.6 * n), k); ao = 0.35 + 0.65 * k; }
  else alb = mix(vec3(0.09, 0.11, 0.05), vec3(0.16, 0.15, 0.08), nb);
  if (plIndoors(p) > 0.5) { alb = vec3(0.26, 0.27, 0.28) * (0.9 + 0.2 * n); rough = 0.25; spec = 0.6; }
  float ins = plIndoors(p + vec3(0.0, 0.3, 0.0));
  vec3 col = plLit(alb, N, -rd, rough, spec, vis * sh, ao * mix(1.0, 0.16, ins));
  col += alb / PI * (plFireE(p, N) + vec3(1.0, 0.88, 0.7) * SUN * 0.11 * ins);
  if (spec > 0.5) col += skyAt(vec3(0.0, 1.0, 0.0), reflect(rd, N)) * 0.05 * spec;
  return col;
}

// ---------------------------------------------------------------- what burns: the jets of methane, the steam off the apron, the beam on the dome
vec4 plFlame(vec3 ro, vec3 rd, float tHit, float jit){
  vec3 L = vec3(0.0); float T = 1.0;
  for (int i = 0; i < 2; i++) {
    vec4 F = uFire[i]; if (F.x > 1e5) continue;
    float lv = F.z, age = F.w, steam = age < 0.0 ? 0.0 : smoothstep(0.0, 0.3, age) * exp(-max(age - 1.1, 0.0) * 1.3) * (1.0 - smoothstep(2.4, 3.3, age));
    if (lv < 0.01 && steam < 0.01) continue;
    vec3 c = vec3(F.x, F.y, -0.35), b0 = c + vec3(-6.5, 0.0, -3.0), b1 = c + vec3(6.5, 5.5, 2.2), iv = 1.0 / rd, ta = (b0 - ro) * iv, tb = (b1 - ro) * iv, tn = min(ta, tb), tf = max(ta, tb);
    float t0 = max(max(tn.x, tn.y), max(tn.z, 0.0)), t1 = min(min(min(tf.x, tf.y), tf.z), tHit);
    if (t1 <= t0) continue;
    const int N = 22; float dt = (t1 - t0) / float(N);
    vec3 sc = plSunC(), sky = plSky(vec3(0.0, 1.0, 0.0));
    for (int k = 0; k < N; k++) {
      vec3 q = ro + rd * (t0 + dt * (float(k) + jit)) - c;
      float s = 4.32 - q.y, rho = length(q.xz), w = 0.62 + 0.1 * max(s, 0.0);
      vec3 nc = vec3(q.x * 0.9, q.y * 0.5 + uTime * 6.0, q.z * 0.9);
      float tu = textureLod(uN3, nc * 0.5, 0.0).r, tf2 = textureLod(uN3, nc * 1.3 + 0.4, 0.0).g;
      if (lv > 0.01 && s > 0.0) {                                             // the jet, with shock diamonds standing in it under the nozzle, cut off by the plate
        float core = exp(-pow(rho / (w * 0.42), 2.0)), shell = exp(-pow((rho - w * 0.72) / (w * 0.3), 2.0)) * (0.3 + 1.4 * tu * tu);
        float dia = exp(-pow(rho / (w * 0.3), 2.0)) * pow(0.5 + 0.5 * cos(s * 4.4 - 0.6), 10.0) * exp(-s * 0.55);
        float splash = exp(-q.y / 0.32) * exp(-q.x * q.x / 5.5) * exp(-q.z * q.z / 0.9) * (0.4 + 1.2 * tf2);
        float e = lv * (core * (0.5 + 0.4 * tf2) * exp(-s * 0.35) + shell * 0.45 + dia * 4.5 + splash * 1.4) * smoothstep(0.0, 0.15, s);
        vec3 fc = mix(vec3(0.1, 0.25, 1.0), vec3(0.62, 0.78, 1.0), clamp(core * 0.8 + dia * 1.5, 0.0, 1.0)); fc = mix(fc, vec3(0.55, 0.5, 1.0), splash * 0.4);
        L += T * fc * e * dt * SUN * 0.3; T *= exp(-e * dt * 0.02);
      }
      if (steam > 0.01) {                                                     // steam rolling out either side and climbing behind
        float R = min(1.4 + age * 1.9, 6.0), H2 = 0.5 + age * 0.7;
        float m = smoothstep(R, R * 0.2, abs(q.x)) * exp(-max(q.y, 0.0) / H2) * smoothstep(5.2, 2.5, q.y) * smoothstep(2.1, 0.6, q.z + 0.3 * q.y) * smoothstep(-2.9, -1.4, q.z);
        float d = steam * m * smoothstep(0.35, 0.75, textureLod(uN3, vec3(q.x * 0.22, q.y * 0.28 - age * 0.12, q.z * 0.25) + float(i) * 0.3, 0.0).r + 0.25 * m) * 3.0;
        if (d > 0.002) { vec3 lc = sc * 0.13 * (0.6 + 0.4 * smoothstep(0.0, 3.0, q.y)) + sky * 0.55 + vec3(0.32, 0.55, 1.0) * lv * SUN * 0.5 / (1.0 + dot(q, q) * 0.15);
          float a = 1.0 - exp(-d * dt * 2.2); L += T * a * lc; T *= 1.0 - a; }
      }
      if (T < 0.02) break;
    }
  }
  return vec4(L, 1.0 - T);
}
/** The green beam inspecting the new dome: a thin line of light from the head to the dome. */
vec3 plBeam(vec3 ro, vec3 rd, float tHit){
  if (uPlatK.y < 0.5 || uPlatK.y > 1.5) return vec3(0.0);
  vec3 a = vec3(80.4, 5.9, -26.0), b = vec3(79.7, 5.0, -26.0), ba = b - a; vec3 L = vec3(0.0);
  for (int k = 0; k < 6; k++) { vec3 x = a + ba * (float(k) + 0.5) / 6.0; float tc = dot(x - ro, rd); if (tc < 0.0 || tc > tHit) continue; vec3 o = ro + rd * tc - x; float w = 0.06 + 0.08 * float(k) / 6.0; L += exp(-dot(o, o) / (w * w)) * w; }
  return vec3(0.3, 1.0, 0.45) * L * SUN * 0.5;
}
`;

const PLAT_MAIN = /* glsl */ `
void main(){
  Rc = RG + uAlt; Cc = vec3(0.0, -Rc, 0.0); gDay = smoothstep(-0.14, 0.04, uSun.y) * 0.985 + 0.015;
  vec2 pc = (gl_FragCoord.xy + uJit - 0.5 * uRes) / (0.5 * uRes.y);
  vec3 rd = normalize(uCamM * vec3(pc * uTan, 1.0)), ro = uCam;
  float jit = ign(gl_FragCoord.xy, uFrame), jit2 = ign(gl_FragCoord.yx + 17.0, uFrame);
  // ---- the ground and the water, then what stands on them (marched only where a ray can meet it)
  float tG = dbg(2.0) ? 1e9 : plMarchG(ro, rd, 7000.0, jit);
  float tO = 1e9, mO = 0.0;
  plGroups();
  { float t0, t1; gMask = plMask(ro, rd, min(tG, 800.0), t0, t1);
    if (gMask != 0 && !dbg(4.0)) { float t = t0; for (int i = 0; i < 140; i++) { vec2 d = plSD(ro + rd * t); if (d.x < 0.0009 * t + 0.0008) { tO = t; mO = d.y; break; } t += d.x * 0.92; if (t > t1) break; } } }
  float tHit = min(tG, tO);
  vec3 col; float depth;
  if (tHit > 1e8) { col = vec3(0.0); float sd = dot(rd, uSun); col += vec3(1.0, 0.96, 0.9) * SUN * 220.0 * smoothstep(0.99994, 0.99998, sd); depth = 3000.0; }
  else { vec3 p = ro + rd * tHit; col = tO < tG ? plShadeObj(p, rd, mO, tHit) : plShadeG(p, rd, tHit, jit); depth = -tHit; }
  if (!dbg(16.0)) { vec4 fl = plFlame(ro, rd, tHit > 1e8 ? 1e4 : tHit, jit2); col = col * (1.0 - fl.a) + fl.rgb; }
  col += plBeam(ro, rd, tHit);
  // ---- clouds and the air between
  float tKm = min(tHit, 3e6) * 0.001;
  float tC = tKm; vec4 cl = vec4(0.0, 0.0, 0.0, 1.0); if (!dbg(1.0)) cl = clouds(rd, tHit > 1e8 ? 1e9 : tKm, jit, tC);
  col = col * cl.a + cl.rgb;
  float tEnd = tHit > 1e8 ? (cl.a > 0.97 ? 1e9 : tC) : tKm;
  if (!(tEnd > 1e-5 && tEnd < 1e10)) tEnd = 1e-3;
  if (tHit > 1e8 && cl.a < 0.5) depth = min(tC, 2900.0);
  vec3 L = vec3(0.0), Tr = vec3(1.0); if (!dbg(32.0)) scatter(vec3(0.0), rd, tEnd, jit2, uAtmN, L, Tr);
  if (tHit > 1e8 && cl.a > 0.03 && cl.a <= 0.97) { vec3 L2, T2; scatter(vec3(0.0), rd, 1e9, jit2, uAtmN / 2 + 2, L2, T2); L += max(L2 - L, vec3(0.0)) * cl.a; Tr = mix(Tr, T2, cl.a); }
  if (!(L.r + L.g + L.b < 1e6 && Tr.r + Tr.g + Tr.b < 4.0)) { L = vec3(0.0); Tr = vec3(1.0); }
  col = col * Tr + L;
  // ---- the wet air of a Gulf afternoon, thinner with height, brightest towards the sun
  { float mu = dot(rd, uSun), yk = max(rd.y, 0.0004), HZ = 5.0, HS = 0.8;
    float tH = min(tEnd, 80.0), hs = yk * tH / HS, od = tH / HZ * (hs > 1e-4 ? (1.0 - exp(-hs)) / hs : 1.0), hz = 1.0 - exp(-od);
    if (tHit > 1e8 && cl.a > 0.03 && cl.a <= 0.97) { float h2 = yk * 80.0 / HS; hz = mix(hz, 1.0 - exp(-80.0 / HZ * (h2 > 1e-4 ? (1.0 - exp(-h2)) / h2 : 1.0)), cl.a); }
    vec3 hc = skyAt(vec3(0.0, 1.0, 0.0), normalize(vec3(rd.x, max(rd.y, 0.0) * 0.15 + 0.012, rd.z)));
    hc = mix(hc, vec3(plL(hc)), 0.22) * 1.04 + plSunC() * 0.02 * pow(max(mu, 0.0), 8.0);
    col = mix(col, hc, hz); }
  o = vec4(min(col, vec3(30000.0)), depth);
}`;

/** The platform sets' fragment shader: the SCENE program's library with this main(). */
export const PLAT = SCENE.replace(/void main\(\)\{[\s\S]*$/, PLAT_CODE + PLAT_MAIN);

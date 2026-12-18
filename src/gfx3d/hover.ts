// A first flight in a personal eVTOL, for the 3D engine (engine.ts): a California valley in late summer, for the XG telling
// of the `hover` level (scenes/Hover.ts, scenes/hover3d.ts). It is the SCENE program with its own main(): the sky, the air
// and the clouds come from there; this adds the land laid out by src/hover/land.ts (its heights, the road, the creek, the
// fire break, the fence and what covers the ground, handed over as textures), its oaks (one to a 25 m cell at most, found
// by walking the cells along each ray), the course's gates, the power line, the camp, the cattle, and the aircraft with
// its eight props.
//
// Units: metres, x east, z south, y up from sea level, the mat at the origin. Depth rides in alpha for the temporal filter:
// the aircraft's own pixels in km (it moves with the camera, and the engine takes its going off them), everything else
// nearer than 60 m as minus its distance in metres, the rest in km (sky: 3000).
import { SCENE } from './shaders';
import { WIRE_TOP, WIRE_SAG, WIRE_SPREAD } from '../hover/model';

const f = (x: number) => x.toFixed(3);

const HOVER_CODE = /* glsl */ `
uniform sampler2D uLandT, uCoverT, uAuxT, uOakT;
uniform vec4 uLandB;      // the land's square: x0, z0, 1 / size, size
uniform vec4 uLandK;      // the top of everything the ground march must clear (m); the oaks' grid: its corner (x0, z0), its cells a side
uniform vec4 uOakK;       // the lowest foot of an oak and the highest top (m); 0; 0
uniform vec4 uCraft;      // the aircraft: the middle under its skids (x, y, z); the props' angle (rad)
uniform mat3 uCraftM;     // its body to the world: x to its right, y up, z ahead
uniform vec4 uCraftK;     // the motors' speed 0..1; the downwash on the ground 0..1; the skids' height over the ground (m); quality 0..1
uniform vec4 uCraft2;     // the second aircraft, parked on its mat: x, y, z, heading (rad)
uniform vec4 uMats;       // the mats' middles: x, z; x, z
uniform vec4 uMatK;       // the mats' heights; the landing ring lit 0..1; the scene's seconds
uniform vec4 uGate[8];    // a gate: its middle (x, z), the way it is flown through (rad from north, clockwise), half its gap
uniform vec4 uGateH[8];   // its band over the ground (lo, hi); its kind (0 flags, 1 tape, 2 balloons); 0 ahead, 1 the next, 2 passed (9: none)
uniform vec4 uGateY[8];   // the ground under its left and right marks, and under its middle
uniform vec4 uPole[28];   // the power line's poles: x, ground y, z; w 1 (0 past the last)
uniform vec4 uCow[20];    // the cattle: x, ground y, z, heading (rad); w > 9: none
uniform vec4 uCowA[20];   // their stride's phase, their speed (m/s), head down 0..1, a seed
uniform vec4 uWake[16];   // the aircraft's wake in the grass: x, z, how flat it still is, radius
uniform vec4 uCamp[4];    // the camp: two trailers, a van, a pickup: x, ground y, z, heading
uniform vec4 uTank;       // the water tank on its knoll: x, ground y, z
uniform vec4 uSock;       // the windsock's pole by the camp: x, ground y, z, its height
uniform vec4 uBale[12];    // the round hay bales: x, ground y, z, the heading of the axis (rad; over 50: none)
uniform vec4 uEgg;        // the present under the oaks: x, ground y, z; 1 while it is there
uniform vec4 uPath[10];   // the road (points 0-5), the creek (6-13), the fire break (14-19), two points to a vec4
uniform float uDbg;       // dev: leave parts out to see them (1 the grass's blades, 8 the downwash, 32 the oaks)
uniform vec4 uFence[5];   // the fence's corners: x, z
uniform vec4 uWind;       // the wind: towards (x, z), its speed (m/s), the scene's seconds
uniform vec4 uDust;       // the downwash's dust: under the aircraft (x, ground y, z); how much 0..1
uniform vec4 uNav;        // where to fly next (x, z); 1 to show the arrows on the ground to it; the skids' height for the drop line (0: none)

#define TAU 6.2831853
const float CELL = 25.0, WTOP = ${f(WIRE_TOP)}, WSAG = ${f(WIRE_SAG)}, WSPR = ${f(WIRE_SPREAD)};
float sq(float x){ return x * x; }
float n2(vec2 p){ return textureLod(uN2, p, 0.0).r; }
// ---- the clouds: one thin layer 3 km up, drifting with the wind: cirrus streaks right across the sky, a few fair-weather
// cumulus, more of them to the north over the ridge. Their shadows cross the valley.
const float CLH = 3000.0;
vec2 cloudW(vec2 xz){ return xz + uWind.xy * uWind.w * 7.0; }
// fp: the metres of cloud under a pixel; the noise is read from the mip that fits it, so far off it blurs rather than speckles
float n2f(vec2 p, float texels){ return textureLod(uN2, p, max(0.0, log2(max(texels, 1e-3)))).r; }
// (n2 holds eight features to its period: a period of 16 km makes clouds of a kilometre or two)
float cumulus(vec2 w, float fp){ float n = n2f(w / 16000.0, fp / 16000.0 * 512.0) * 0.6 + n2f(w / 5000.0 + 0.3, fp / 5000.0 * 512.0) * 0.4; return smoothstep(0.6, 0.74, n + 0.1 * smoothstep(0.0, -3000.0, w.y)); }
float cirrus(vec2 w, float fp){ vec2 u = vec2(dot(w, vec2(0.94, 0.34)), dot(w, vec2(-0.34, 0.94))); return smoothstep(0.5, 0.8, n2f(u / vec2(60000.0, 5000.0), fp / 5000.0 * 512.0) * 0.7 + n2f(u / vec2(20000.0, 1800.0) + 0.4, fp / 1800.0 * 512.0) * 0.3); }
/** How much of the sun the clouds leave on the ground here. */
float cloudSh(vec2 xz){ return 1.0 - 0.55 * cumulus(cloudW(xz + uSun.xz / max(uSun.y, 0.1) * (CLH - 300.0)), 60.0); }
/** n2 read through a smoothed texel position: its gradient has no creases along the texels, for bumps. */
float n2s(vec2 p){ vec2 q = p * 512.0 - 0.5, i = floor(q), f = q - i; f = f * f * (3.0 - 2.0 * f); return textureLod(uN2, (i + f + 0.5) / 512.0, 0.0).r; }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float sdCap(vec3 p, vec3 a, vec3 b, float r){ return sdSeg(p, a, b) - r; }
float sdTaper(vec3 p, vec3 a, vec3 b, float r0, float r1){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - mix(r0, r1, h); }
/** A ray against an ellipsoid: where it goes in and comes out (both negative: it misses). */
vec2 ellHit(vec3 ro, vec3 rd, vec3 c, vec3 R){ vec3 o = (ro - c) / R, d = rd / R; float a = dot(d, d), b = dot(o, d), k = dot(o, o) - 1.0, h = b * b - a * k; if (h < 0.0) return vec2(-1.0); h = sqrt(h); return vec2((-b - h) / a, (-b + h) / a); }
/** A heading's frame: a point's offset into it (x to the right, y up, z ahead), and back. (It is its own inverse.) */
vec3 hdFrame(vec3 d, float hd){ float s = sin(hd), c = cos(hd); return vec3(d.x * c + d.z * s, d.y, d.x * s - d.z * c); }

// ---------------------------------------------------------------- the land
vec2 landUV(vec2 xz){ return (xz - uLandB.xy) * uLandB.z; }
/** 1 well inside the land's square, falling to 0 at its edge, where the far hills take over. */
float inLand(vec2 xz){ vec2 u = landUV(xz), e = min(u, 1.0 - u); return smoothstep(0.0, 0.06, min(e.x, e.y)); }
/** The far country round the square: golden hills, and the Coast Ranges' ridges further out, blue with distance. */
float farH(vec2 xz){
  float h = 395.0 + 110.0 * (n2(xz / 2600.0) - 0.5) + 55.0 * (n2(xz / 700.0 + 0.3) - 0.5) + 14.0 * (n2(xz / 190.0 + 0.7) - 0.5);
  return h + smoothstep(2500.0, 11000.0, length(xz)) * (220.0 + 560.0 * n2(xz / 9000.0 + 0.1));
}
vec2 pathP(int k){ vec4 v = uPath[k / 2]; return (k & 1) == 0 ? v.xy : v.zw; }
/** The exact distance to one of the paths (its first point, how many). */
float pathD(vec2 p, int a, int n){
  float d = 1e9; vec2 A = pathP(a);
  for (int k = 1; k < 8; k++) { if (k >= n) break; vec2 B = pathP(a + k), e = B - A; float t = clamp(dot(p - A, e) / dot(e, e), 0.0, 1.0); d = min(d, length(p - A - e * t)); A = B; }
  return d;
}
vec4 landAt(vec2 xz){ return textureLod(uLandT, landUV(xz), 0.0); }     // the ground's height; signed distances to the road, the creek, the fire break
vec4 coverAt(vec2 xz){ return textureLod(uCoverT, landUV(xz), 0.0); }   // chaparral, the mown field, green grass, bare earth
vec4 auxAt(vec2 xz){ return textureLod(uAuxT, landUV(xz), 0.0); }       // distances to the fence and the power line; the oaks' canopy over the ground; the sun past the hills
/** How much of the sun a point sees past the hills (baked once: the sun does not move); none of them cast shadows past the land's edge. */
float hillSh(vec2 xz){ float k = inLand(xz); return (k > 0.0 ? mix(1.0, auxAt(xz).w, k) : 1.0) * cloudSh(xz); }   // the hills' shadows and the clouds'
float groundH(vec2 xz){ float k = inLand(xz); if (k >= 1.0) return landAt(xz).r; float h = farH(xz); return k > 0.0 ? mix(h, landAt(xz).r, k) : h; }
/** The ground's height without the grid's bilinear creases: a cubic B-spline in four bilinear lookups, for normals. */
float landHs(vec2 xz){
  vec2 n = vec2(textureSize(uLandT, 0)), u = landUV(xz) * n - 0.5, i = floor(u), fr = u - i, f2 = fr * fr, f3 = f2 * fr;
  vec2 w0 = (1.0 - 3.0 * fr + 3.0 * f2 - f3) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w2 = (1.0 + 3.0 * fr + 3.0 * f2 - 3.0 * f3) / 6.0, w3 = f3 / 6.0;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (i - 0.5 + w1 / g0) / n, h1 = (i + 1.5 + w3 / g1) / n;
  return g0.y * (g0.x * textureLod(uLandT, h0, 0.0).r + g1.x * textureLod(uLandT, vec2(h1.x, h0.y), 0.0).r)
       + g1.y * (g0.x * textureLod(uLandT, vec2(h0.x, h1.y), 0.0).r + g1.x * textureLod(uLandT, h1, 0.0).r);
}
float groundHs(vec2 xz){ float k = inLand(xz); if (k >= 1.0) return landHs(xz); float h = farH(xz); return k > 0.0 ? mix(h, landHs(xz), k) : h; }
/** What grows on the ground other than the grass and the oaks, in metres over it: chamise and manzanita in clumps on the
 *  steep south faces, and brush along the creek's banks; none on the road or the fire break. */
float growth(vec2 xz, vec4 cv, vec4 L4){
  float dc = abs(L4.z);
  if (cv.r < 0.01 && dc > 11.0) return 0.0;   // the open field: nothing but grass (and no noise read for it)
  float n = n2(xz / 23.0), n1 = n2(xz / 6.5 + 0.5), n3 = n2(xz / 2.7 + 0.2);
  float ch = (0.7 + 1.2 * n1) * smoothstep(0.46, 0.66, n3 * 0.7 + n * 0.45) * smoothstep(0.05, 0.45, cv.r + (n1 - 0.5) * 0.5)
           * smoothstep(0.02, 0.12, cv.r);   // shrub by shrub, the gold showing between; only where the chaparral is
  float rp = smoothstep(11.0, 6.0, dc) * smoothstep(3.6, 4.8, dc) * (1.0 + 1.3 * n) * smoothstep(0.36, 0.6, n1 * 0.7 + n * 0.4 + n3 * 0.15);
  float reed = smoothstep(2.4, 2.9, dc) * smoothstep(4.4, 3.7, dc) * 1.1 * smoothstep(0.35, 0.5, n2(xz / 1.7 + 0.7));
  return max(max(ch, rp), reed) * (1.0 - cv.a) * smoothstep(2.5, 6.0, abs(L4.y)) * smoothstep(3.0, 7.0, abs(L4.w));
}
/** The share of the ground that growth() covers, as a pixel px metres across sees it: its noises read from the mip that fits the
 *  pixel and the shrub-by-shrub threshold softened. Far off, where each shrub is under a pixel, the hills' chaparral is then a
 *  steady olive mottle, not a speckle of olive and gold that changed with every jittered ray (it crawled, even while hovering). */
float coverF(vec2 xz, vec4 cv, vec4 L4, float px){
  float dc = abs(L4.z);
  if (cv.r < 0.01 && dc > 11.0) return 0.0;
  float tx = px * 512.0, n = n2f(xz / 23.0, tx / 23.0), n1 = n2f(xz / 6.5 + 0.5, tx / 6.5), n3 = n2f(xz / 2.7 + 0.2, tx / 2.7), sw = 0.18 * smoothstep(0.1, 0.6, px);
  float ch = min(1.0, (0.7 + 1.2 * n1) / 0.9) * smoothstep(0.46 - sw, 0.66 + sw, n3 * 0.7 + n * 0.45) * smoothstep(0.05, 0.45, cv.r + (n1 - 0.5) * 0.5) * smoothstep(0.02, 0.12, cv.r);
  float rp = min(1.0, smoothstep(11.0, 6.0, dc) * smoothstep(3.6, 4.8, dc) * (1.0 + 1.3 * n) / 0.9) * smoothstep(0.36 - sw, 0.6 + sw, n1 * 0.7 + n * 0.4 + n3 * 0.15);
  float reed = smoothstep(2.4, 2.9, dc) * smoothstep(4.4, 3.7, dc) * smoothstep(0.35 - sw, 0.5 + sw, n2f(xz / 1.7 + 0.7, tx / 1.7));
  return max(max(ch, rp), reed) * (1.0 - cv.a) * smoothstep(2.5, 6.0, abs(L4.y)) * smoothstep(3.0, 7.0, abs(L4.w));
}
float surfH(vec2 xz){ float k = inLand(xz); if (k <= 0.0) return farH(xz); vec4 L4 = landAt(xz); float g = k >= 1.0 ? L4.r : mix(farH(xz), L4.r, k); return g + growth(xz, coverAt(xz), L4) * k; }
float surfHs(vec2 xz){ float k = inLand(xz), g = groundHs(xz); if (k <= 0.0) return g; return g + growth(xz, coverAt(xz), landAt(xz)) * k; }
float marchLand(vec3 ro, vec3 rd, float tMax, float jit){
  float top = uLandK.x, t = 0.0;
  if (ro.y > top) { if (rd.y >= -1e-4) return 1e9; t = (ro.y - top) / -rd.y; }
  float lastT = t; bool first = true;
  for (int i = 0; i < 200; i++) {
    vec3 p = ro + rd * t; float d = p.y - groundH(p.xz) - 4.0; d = d > 0.0 ? d + 0.3 : p.y - surfH(p.xz);
    if (d < 0.0015 * t + 0.01) {
      float a = lastT, b = t;
      for (int k = 0; k < 6; k++) { float m = 0.5 * (a + b); vec3 q = ro + rd * m; if (q.y - surfH(q.xz) < 0.0) b = m; else a = m; }
      return b;
    }
    lastT = t; float st = max(d * (t > 2500.0 ? 0.7 : 0.5), 0.02 + 0.004 * t); t += first ? st * (0.4 + 0.6 * jit) : st; first = false;
    if (t > tMax || (p.y > top && rd.y > 0.0)) return 1e9;
  }
  return rd.y < 0.05 ? t : 1e9;
}

// ---------------------------------------------------------------- the oaks
// One to a cell at most, its crown inside the cell: x, z, crown radius, height in one texel; the height of the crown's
// bottom, its kind (0 blue oak, 1 valley oak, 2 coast live oak), a seed, and the ground under it in the next.
vec4 oakA(ivec2 c){ return texelFetch(uOakT, ivec2(c.x * 2, c.y), 0); }
vec4 oakB(ivec2 c){ return texelFetch(uOakT, ivec2(c.x * 2 + 1, c.y), 0); }
bool inGrid(ivec2 c){ int n = int(uLandK.w); return c.x >= 0 && c.y >= 0 && c.x < n && c.y < n; }
/** The crown's broad shape: an ellipsoid, its middle and radii (world). */
void crownE(vec4 A, vec4 B, out vec3 c, out vec3 R){ float ry = max((A.w - B.x) * 0.5, A.z * 0.42); c = vec3(A.x, B.w + A.w - ry, A.y) + vec3(sin(B.z * 23.0), 0.0, cos(B.z * 23.0)) * A.z * 0.14; R = vec3(A.z, ry, A.z); }
float gOakMat = 0.0;   // what oakSD() found nearest: 0 leaves, 1 bark
/** An oak's kind for its look: 0 a blue oak, 1 a valley oak (the giant is one too), 2 a live oak. */
float oakKind(float k){ return k > 2.5 ? 1.0 : k; }
/** An oak, in its own frame (y up from the ground at its foot): clumps of leaves (flattened pads, in a ring at the ends of
 *  its limbs and a smaller ring above), with holes through them where the sky shows, on a trunk that flares at its roots and
 *  forks into limbs. px is a pixel's width there (m): the finer detail goes far off. Valley oaks are broad, their rims
 *  drooping; blue oaks small, open and grey-green; live oaks dense dark domes; the giant has five great limbs. */
float oakSD(vec3 q, vec4 A, vec4 B, float px){
  float r = A.z, h = A.w, hb = B.x, s = B.z, giant = step(2.5, B.y), kind = oakKind(B.y), live = step(1.5, kind), blue = step(kind, 0.5);
  float ry = max((h - hb) * 0.5, r * 0.42), cy = h - ry;
  vec3 off = vec3(sin(s * 23.0), 0.0, cos(s * 23.0)) * r * 0.14;
  // the trunk, leaning a little and flaring into its roots, and the limbs up and out into the crown
  float tr = mix(0.06 + 0.035 * r, 0.9, giant);
  vec3 top = vec3(sin(s * 50.0) * 0.9, min(hb + 0.5, cy), cos(s * 50.0) * 0.9), bend = vec3(-cos(s * 37.0) * 0.2, top.y * 0.45, sin(s * 37.0) * 0.2) + top * vec3(0.35, 0.0, 0.35);
  float bR = r * 0.8 + 1.6 + tr * 2.0, bk = max(length(q.xz) - bR, q.y - cy - tr * 2.0);   // the trunk and limbs stay inside this column
  if (bk < 0.5) { bk = min(sdTaper(q, vec3(0.0, -0.3, 0.0), bend, tr * 1.1, tr * 0.95), sdTaper(q, bend, top, tr * 0.95, tr * 0.8)) - tr * 0.9 * exp(-max(q.y, 0.0) * 2.6);   // leaning, with a bend in it
  int nl = giant > 0.5 ? 5 : 3;
  for (int i = 0; i < 5; i++) { if (i >= nl) break; float a = s * 29.0 + float(i) * (6.2832 / float(nl)) + 0.3 * sin(s * 71.0 + float(i));
    vec3 m = vec3(cos(a) * r * 0.3, mix(top.y, cy - ry * 0.3, 0.55), sin(a) * r * 0.3) + off * 0.5, e = vec3(cos(a) * r * 0.62, cy - ry * 0.25, sin(a) * r * 0.62) + off;
    float lw = mix(1.0, 1.5, giant); bk = min(bk, min(sdTaper(q, top, m, tr * 0.62 * lw, tr * 0.42 * lw), sdTaper(q, m, e, tr * 0.42 * lw, tr * mix(0.08, 0.16, giant) * lw))); } }
  // the crown: far from all of it, its bound is near enough
  vec3 c = q - vec3(0.0, cy, 0.0) - off;
  c.xz *= 1.0 + 0.12 * vec2(sin(s * 61.0), cos(s * 47.0));                                  // not quite round
  if (kind > 0.5 && kind < 1.5) c.y += 0.3 * ry * sq(min(length(c.xz) / r, 1.2));          // the valley oak's rim droops
  float bnd = sdEll(c, vec3(r, ry, r) * 1.04);
  if (bnd > 1.0 + px) { gOakMat = bk < bnd ? 1.0 : 0.0; return min(bk, bnd - 0.4); }
  float d = 1e9, np = live > 0.5 ? 7.0 : giant > 0.5 ? 13.0 : blue > 0.5 ? 8.0 : 10.0, flt = live > 0.5 ? 0.82 : blue > 0.5 ? 0.6 : 0.8;
  for (int i = 0; i < 13; i++) { float fi = float(i); if (fi >= np) break;
    float low = step(fi, np * 0.56 - 0.5), a = s * 41.0 + fi * 2.39996, jy = fract(s * 7.3 + fi * 0.37) - 0.5;
    float pr = r * mix(0.3, 0.42, fract(s * 17.0 + fi * 0.618)) * mix(1.0, 0.78, giant) * mix(1.0, 0.85, blue);
    float ringR = low > 0.5 ? r - pr * 1.04 : r * 0.4;
    vec3 pc = vec3(cos(a) * ringR, low > 0.5 ? -ry * 0.2 + jy * ry * 0.35 : ry * 0.32 + jy * ry * 0.25, sin(a) * ringR);
    d = smin(d, sdEll(c - pc, vec3(pr, pr * flt, pr)), r * mix(0.07, 0.14, live)); }
  { float pt = r * mix(0.42, 0.34, giant); d = smin(d, sdEll(c - vec3(off.z * 0.3, ry * 0.52, -off.x * 0.3), vec3(pt, pt * flt * 0.85, pt)), r * 0.1); }   // the top of the dome
  // their leaves in clumps; holes right through (blue oaks the most open, live oaks hardly at all)
  vec3 w = q + vec3(A.x, 0.0, A.y);
  float lod = 1.0 - smoothstep(0.5, 1.6, px), fine = 1.0 - smoothstep(0.06, 0.3, px);
  float por = blue > 0.5 ? 1.2 : live > 0.5 ? 0.45 : 0.85, sc = clamp(r / 9.0, 0.3, 1.0);   // a small oak's clumps are small: erode it in proportion
  if (lod > 0.0) {
    float n = textureLod(uN3, w / (2.0 + 0.4 * r) + s * 3.1, 0.0).g;
    d += (0.62 - n) * 1.7 * por * lod * sc;
    d = max(d, (0.37 + 0.05 * por - 0.06 * (1.0 - sc) - n) * 5.0 * lod * sc);
    if (fine > 0.0) d += (0.55 - textureLod(uN3, w / 2.0 + 0.3, 0.0).b) * 0.5 * fine;
  }
  gOakMat = bk < d ? 1.0 : 0.0;
  return min(d, bk);
}
/** The ray against one oak, up to tMax: where it meets it (1e9: it does not). */
float oakHit(vec3 ro, vec3 rd, vec4 A, vec4 B, float tMax, float foot){
  vec3 f0 = vec3(A.x, B.w, A.y);
  vec2 e = ellHit(ro, rd, f0 + vec3(0.0, A.w * 0.5 + 0.2, 0.0), vec3(A.z * 1.3 + 0.9, A.w * 0.5 + 1.2, A.z * 1.3 + 0.9));
  if (e.y < 0.0 || e.x > tMax) return 1e9;
  float t = max(e.x, 0.0), t1 = min(e.y, tMax);
  if (t * foot > 1.4) { vec3 c, R; crownE(A, B, c, R); vec2 g = ellHit(ro, rd, c, R * 0.97); return g.y > 0.0 && g.x < tMax ? max(g.x, 0.0) : 1e9; }   // far off: its broad shape
  for (int i = 0; i < 72; i++) {
    float px = t * foot, d = oakSD(ro + rd * t - f0, A, B, px);
    if (d < 0.01 + px * 0.5) return t;
    t += max(d * (d > 0.6 ? 0.9 : 0.6), 0.02 + px * 0.35);   // long strides while well clear (the bounds there are true distances), careful ones near the leaves
    if (t > t1) break;
  }
  return 1e9;
}
/** Walk the oaks' cells along the ray, up to tMax: the nearest oak it meets (1e9: none) and its cell. */
float walkOaks(vec3 ro, vec3 rd, float tMax, float foot, out ivec2 hitC){
  hitC = ivec2(-1); float n = uLandK.w, G = n * CELL; vec2 g0 = uLandK.yz;
  float t0 = 0.0, t1 = tMax;
  if (abs(rd.y) > 1e-6) { float ta = (uOakK.x - ro.y) / rd.y, tb = (uOakK.y - ro.y) / rd.y; t0 = max(t0, min(ta, tb)); t1 = min(t1, max(ta, tb)); }
  else if (ro.y < uOakK.x || ro.y > uOakK.y) return 1e9;
  vec2 dxz = mix(rd.xz, vec2(1e-6), lessThan(abs(rd.xz), vec2(1e-6))), inv = 1.0 / dxz;
  vec2 ta = (g0 - ro.xz) * inv, tb = (g0 + G - ro.xz) * inv, tmn = min(ta, tb), tmx = max(ta, tb);
  t0 = max(t0, max(tmn.x, tmn.y)); t1 = min(t1, min(tmx.x, tmx.y));
  if (t1 <= t0) return 1e9;
  vec2 o = (ro.xz + rd.xz * (t0 + 1e-3) - g0) / CELL; ivec2 c = clamp(ivec2(floor(o)), ivec2(0), ivec2(int(n) - 1));
  vec2 st = sign(dxz), dt = abs(CELL * inv), tN = ((vec2(c) + max(st, vec2(0.0))) * CELL + g0 - ro.xz) * inv;
  float best = 1e9; vec2 last = vec2(1e9);
  for (int i = 0; i < 170; i++) {
    vec4 A = oakA(c);
    if (A.z > 0.0 && A.xy != last) { last = A.xy; float th = oakHit(ro, rd, A, oakB(c), min(best, t1), foot); if (th < best) { best = th; hitC = c; } }   // the giant fills several cells in a row: once is enough
    float tn = min(tN.x, tN.y); if (tn > t1 || tn > best + 4.5) break;
    if (tN.x < tN.y) { tN.x += dt.x; c.x += int(st.x); } else { tN.y += dt.y; c.y += int(st.y); }
    if (!inGrid(c)) break;
  }
  return best;
}
/** How much sun gets through the oaks to a point: the crowns towards the sun (not the one in cell skip), dappled, and their trunks. */
float oakShadow(vec3 p, vec2 skip){
  vec2 g0 = uLandK.yz, d = mix(uSun.xz, vec2(1e-5), lessThan(abs(uSun.xz), vec2(1e-5))), inv = 1.0 / d;
  float tMax = max(0.0, uOakK.y - p.y) / max(uSun.y, 0.05);
  vec2 o = (p.xz - g0) / CELL; ivec2 c = ivec2(floor(o));
  vec2 st = sign(d), dt = abs(CELL * inv), tN = ((vec2(c) + max(st, vec2(0.0))) * CELL + g0 - p.xz) * inv;
  float T = 1.0; vec2 last = vec2(1e9);
  for (int i = 0; i < 6; i++) {
    if (inGrid(c)) { vec4 A = oakA(c); if (A.z > 0.0 && A.xy != skip && A.xy != last) { last = A.xy; vec4 B = oakB(c); vec3 cc, R; crownE(A, B, cc, R);
      // the crown as three lobes, as its clumps are: the longest way through any of them
      float ch = 0.0, t0 = 0.0;
      vec2 wq = p.xz / (0.45 * R.x) + B.z * 7.0; vec3 pw = p + vec3(n2(wq) - 0.5, 0.0, n2(wq + 31.7) - 0.5) * R.x * 0.55 + vec3(n2(wq * 3.1) - 0.5, 0.0, n2(wq * 3.1 + 9.3) - 0.5) * R.x * 0.16;   // a ragged outline, clump by clump
      for (int k = 0; k < 3; k++) { float a = B.z * 31.0 + float(k) * 2.094; vec2 e = ellHit(pw, uSun, cc + vec3(cos(a) * R.x * 0.34, (float(k) - 1.0) * R.y * 0.12, sin(a) * R.x * 0.34), R * vec3(0.72, 0.86, 0.72));
        if (e.y > 0.0 && e.y - max(e.x, 0.0) > ch) { t0 = max(e.x, 0.0); ch = e.y - t0; } }
      if (ch > 0.0) { vec3 m = p + uSun * (t0 + 0.5 * ch); float kd = oakKind(B.y);
        float dens = kd < 0.5 ? 0.5 : kd < 1.5 ? 0.85 : kd < 2.5 ? 1.5 : 1.1, gap = smoothstep(0.42, 0.56, textureLod(uN3, m / 4.0 + B.z * 3.1, 0.0).g);   // 0 in a gap
        // sun through the small gaps: images of the sun, stretched along its way over the ground as the sun is low
        vec2 sd = normalize(uSun.xz), fq = vec2(dot(p.xz, sd) * max(uSun.y, 0.2), dot(p.xz, vec2(-sd.y, sd.x)));
        float fleck = smoothstep(0.62, 0.74, n2(fq / vec2(3.0, 2.5) + B.z * 17.0)) * (kd > 1.5 && kd < 2.5 ? 0.35 : 0.85);   // pools a metre or so long, 0.3 m across
        T *= mix(1.0, exp(-ch * dens), mix(0.1, 1.0, gap) * (1.0 - fleck) * smoothstep(0.0, 0.8 + t0 * 0.05, ch)); }
      // the trunk: where the sun's ray passes its axis
      vec2 a = A.xy - p.xz; float tt = dot(a, uSun.xz) / max(dot(uSun.xz, uSun.xz), 1e-6), y = p.y + uSun.y * tt;
      float tr = 0.09 + 0.035 * A.z;
      if (tt > 0.0 && y < B.w + B.x + 0.6) T *= smoothstep(tr * 0.7, tr * 1.3, length(p.xz + uSun.xz * tt - A.xy)); } }
    float tn = min(tN.x, tN.y); if (tn > tMax || T < 0.02) break;
    if (tN.x < tN.y) { tN.x += dt.x; c.x += int(st.x); } else { tN.y += dt.y; c.y += int(st.y); }
  }
  return T;
}

// ---------------------------------------------------------------- the aircraft
float gCm = 0.0;   // what craftSD() found nearest: 1 paint, 2 the frame's tubes, 3 the pilot's suit, 4 helmet, 6 seat, 7 lights, 8 skids, 9 motors
/** The aircraft in its own frame (x right, y up from the bottom of its skids, z ahead): a white tub open over the seat, two
 *  black roll hoops, four carbon arms out to the motor pods (each two motors, one over the other), skids, and the pilot. */
float craftSD(vec3 q, float pilot){
  vec3 a = vec3(abs(q.x), q.y, q.z);
  float tub = sdEll(q - vec3(0.0, 0.5, 0.1), vec3(0.37, 0.27, 0.98));
  tub = smin(tub, sdEll(q - vec3(0.0, 0.43, 0.72), vec3(0.3, 0.2, 0.46)), 0.14);
  tub = max(tub, -sdEll(q - vec3(0.0, 0.88, -0.04), vec3(0.3, 0.33, 0.62)));        // the cockpit
  float d = tub; gCm = 1.0;
  float seat = sdBox(q - vec3(0.0, 0.66, -0.54), vec3(0.16, 0.14, 0.045)) - 0.035;   // narrow and low: his shoulders show over it from behind
  if (seat < d) { d = seat; gCm = 6.0; }
  // the frame of black tubes round the pilot: two arches over the seat from behind to the nose, and the sides braced in an X
  float hoop = min(sdCap(a, vec3(0.36, 0.6, -0.66), vec3(0.16, 1.27, -0.3), 0.024), sdCap(a, vec3(0.16, 1.27, -0.3), vec3(0.33, 0.64, 0.66), 0.024));
  hoop = min(hoop, sdCap(a, vec3(0.16, 1.27, -0.3), vec3(0.0, 1.3, -0.28), 0.022));
  hoop = min(hoop, min(sdCap(a, vec3(0.37, 0.52, -0.55), vec3(0.3, 0.12, 0.42), 0.018), sdCap(a, vec3(0.37, 0.52, 0.45), vec3(0.3, 0.12, -0.5), 0.018)));
  hoop = min(hoop, sdCap(a, vec3(0.3, 0.12, -0.56), vec3(0.3, 0.12, 0.56), 0.02));
  if (hoop < d) { d = hoop; gCm = 2.0; }
  float arm = min(sdCap(a, vec3(0.3, 0.55, 0.3), vec3(1.0, 0.615, 0.55), 0.034), sdCap(a, vec3(0.3, 0.55, -0.32), vec3(1.0, 0.615, -0.6), 0.034));
  if (arm < d) { d = arm; gCm = 2.0; }
  float mot = min(sdCyl(a - vec3(1.0, 0.615, 0.55), 0.065, 0.16), sdCyl(a - vec3(1.0, 0.615, -0.6), 0.065, 0.16)) - 0.012;   // two motors to an arm, one over the other
  if (mot < d) { d = mot; gCm = 9.0; }
  float sk = sdCap(a, vec3(0.42, 0.025, -0.62), vec3(0.42, 0.025, 0.64), 0.022);
  sk = min(sk, min(sdCap(a, vec3(0.42, 0.025, 0.38), vec3(0.24, 0.33, 0.3), 0.02), sdCap(a, vec3(0.42, 0.025, -0.4), vec3(0.24, 0.33, -0.3), 0.02)));
  if (sk < d) { d = sk; gCm = 8.0; }
  float li = length(a - vec3(1.0, 0.56, 0.64)) - 0.018;
  if (li < d) { d = li; gCm = 7.0; }
  if (pilot > 0.5) {
    float body = sdCap(q, vec3(0.0, 0.52, -0.32), vec3(0.0, 0.9, -0.38), 0.17);
    body = smin(body, sdCap(a, vec3(0.1, 0.5, -0.18), vec3(0.12, 0.66, 0.3), 0.075), 0.06);   // thighs, knees up in the tub
    body = min(body, sdCap(a, vec3(0.2, 0.92, -0.35), vec3(0.24, 0.72, -0.1), 0.05));         // upper arms
    body = min(body, sdCap(a, vec3(0.24, 0.72, -0.1), vec3(0.15, 0.7, 0.17), 0.045));         // forearms, to the stick
    if (body < d) { d = body; gCm = 3.0; }
    float helm = length(q - vec3(0.0, 1.1, -0.36)) - 0.145;
    if (helm < d) { d = helm; gCm = 4.0; }
  }
  return d;
}
mat3 craft2M(){ float s = sin(uCraft2.w), c = cos(uCraft2.w); return mat3(vec3(c, 0.0, s), vec3(0.0, 1.0, 0.0), vec3(s, 0.0, -c)); }
/** The ray against an aircraft (its skids' middle P, its frame M), up to tMax. */
float marchCraft(vec3 ro, vec3 rd, vec3 P, mat3 M, float pilot, float tMax){
  vec3 o = transpose(M) * (ro - P), d = transpose(M) * rd;
  vec2 b = sphere(o, d, vec3(0.0, 0.6, 0.0), 1.7); if (b.y < 0.0 || b.x > tMax) return 1e9;
  float t = max(b.x, 0.0);
  for (int i = 0; i < 80; i++) { float h = craftSD(o + d * t, pilot); if (h < 0.0008 + t * 0.0004) return t; t += h; if (t > min(b.y, tMax)) break; }
  return 1e9;
}
/** The props: eight discs, two at each pod, one over the other (radius 0.42 m). Over the picture already made (col, at
 *  depth tHit), the nearest ones the ray crosses: their blades when slow, a blur with a glint when fast. */
float gPropT = 1e9;
vec4 props(vec3 ro, vec3 rd, vec3 P, mat3 M, float ang, float spin, float tHit, vec3 light){
  vec3 o = transpose(M) * (ro - P), d = transpose(M) * rd;
  vec4 acc = vec4(0.0);
  if (abs(d.y) < 1e-4) return acc;
  for (int i = 0; i < 8; i++) {
    float sx = (i & 1) == 0 ? 1.0 : -1.0, fz = (i & 2) == 0 ? 0.55 : -0.6, y = (i & 4) == 0 ? 0.775 : 0.455;
    float t = (y - o.y) / d.y; if (t <= 0.0 || t > tHit) continue;
    vec2 h = o.xz + d.xz * t - vec2(sx, fz); float r = length(h); if (r > 0.42 || r < 0.05) continue;
    float dir = ((i & 4) == 0 ? 1.0 : -1.0) * sx * (fz > 0.0 ? 1.0 : -1.0);              // the pair turn opposite ways
    float a = atan(h.y, h.x) * dir - ang - float(i) * 0.7, blur = clamp(spin * 9.0, 0.0, 1.0);
    float blade = smoothstep(0.16, 0.08, abs(sin(a))) * smoothstep(0.42, 0.38, r);   // two blades
    float tip = smoothstep(0.36, 0.41, r), cov = mix(blade, (0.26 + 0.14 * tip) * (0.85 + 0.3 * sin(r * 40.0)), blur);   // a blur, its tips plainest
    vec3 c = light * mix(vec3(0.06), vec3(0.14), r / 0.42) * (1.0 + 1.5 * tip * blur);   // pale grey blades, white-tipped
    vec2 hh = normalize((transpose(M) * normalize(uSun - rd)).xz + 1e-5);
    c += light * 0.2 * blur * smoothstep(0.985, 1.0, abs(dot(h / r, hh)));   // the glint along the disc, where the blades face the sun
    acc.rgb += (1.0 - acc.a) * cov * c; acc.a += (1.0 - acc.a) * cov;
    gPropT = min(gPropT, t);
  }
  return acc;
}
/** How much sun reaches a point past an aircraft: its shape, marched towards the sun where the ray passes it, and its props. */
float craftShadow(vec3 p, vec3 P, mat3 M, float pilot, float spin){
  vec3 o = transpose(M) * (p - P), d = transpose(M) * uSun;
  vec2 b = sphere(o, d, vec3(0.0, 0.6, 0.0), 1.7); if (b.y < 0.0 || b.x > 100.0) return 1.0;
  float t = max(b.x, 0.0), s = 1.0;
  for (int i = 0; i < 28; i++) { float h = craftSD(o + d * t, pilot); s = min(s, h / (0.03 + t * 0.016)); if (s < 0.01) break; t += clamp(h, 0.015, 0.2); if (t > b.y) break; }   // the penumbra widens with the distance, about as the sun's own disc would make it
  if (abs(d.y) > 1e-3) for (int i = 0; i < 8; i++) {
    float sx = (i & 1) == 0 ? 1.0 : -1.0, fz = (i & 2) == 0 ? 0.55 : -0.6, y = (i & 4) == 0 ? 0.775 : 0.455, tp = (y - o.y) / d.y;
    if (tp > 0.0 && length(o.xz + d.xz * tp - vec2(sx, fz)) < 0.42) s *= mix(0.4, 0.86, clamp(spin * 9.0, 0.0, 1.0));
  }
  return mix(clamp(s, 0.0, 1.0), 1.0, smoothstep(20.0, 100.0, b.x));   // from high up the shadow is far off and faint
}

// ---------------------------------------------------------------- the cattle, the camp, the tank, the present
/** A cow in its own frame (x right, y up from the ground, z ahead): black Angus or a white-faced Hereford, grazing or running. */
float cowSD(vec3 q, vec4 A){
  float g = A.z, run = clamp(A.y / 3.0, 0.0, 1.0);
  // a beef cow: a long deep barrel on thin legs, the neck reaching forward and down to the head (to the grass when grazing)
  float d = sdEll(q - vec3(0.0, 1.0, 0.05), vec3(0.3, 0.36, 0.86));
  d = smin(d, sdEll(q - vec3(0.0, 1.06, -0.55), vec3(0.29, 0.33, 0.36)), 0.15);   // the rump
  d = smin(d, sdEll(q - vec3(0.0, 1.12, 0.62), vec3(0.24, 0.3, 0.3)), 0.12);      // the shoulders
  vec3 hd = vec3(0.0, mix(1.12, 0.3, g), mix(1.18, 1.08, g));
  d = smin(d, sdTaper(q, vec3(0.0, 1.14, 0.72), hd, 0.17, 0.09), 0.1);            // the neck
  d = smin(d, sdEll(q - hd - vec3(0.0, -0.05, 0.14), vec3(0.09, 0.11, 0.24)), 0.05);
  for (int i = 0; i < 4; i++) { float sx = (i & 1) == 0 ? 1.0 : -1.0, sz = (i & 2) == 0 ? 1.0 : -1.0;
    float sw = sin(A.x + float(i) * 1.57) * 0.24 * run + sin(A.x * 0.3 + float(i)) * 0.05 * (1.0 - run);
    vec3 top = vec3(0.15 * sx, 0.8, (sz > 0.0 ? 0.58 : -0.6)), knee = top + vec3(0.0, -0.4, sw * 0.5 + (sz > 0.0 ? 0.0 : -0.06));
    d = min(d, min(sdTaper(q, top, knee, 0.075, 0.042), sdTaper(q, knee, vec3(top.x, 0.03, top.z + sw), 0.04, 0.034))); }
  d = min(d, sdCap(q, vec3(0.0, 1.22, -0.8), vec3(0.03 * sin(A.x * 0.7), 0.55, -0.88 - 0.15 * run), 0.03));
  return d;
}
float gKm = 0.0;   // what campSD() found nearest: 0 the body, 1 a wheel, 2 glass, 3 a dark band
float wheelSD(vec3 q, vec3 c, float r, float w){ vec3 p = q - c; return sdCyl(vec3(p.y, p.x, p.z), r, w); }
/** The camp's vehicles in their own frames (x right, y up from the ground, z ahead): k 0 and 1 trailers, 2 a van, 3 a pickup. */
float campSD(vec3 q, int k){
  vec3 a = vec3(abs(q.x), q.y, q.z); float d, w;
  if (k < 2) {
    d = sdBox(q - vec3(0.0, 2.0, 0.0), vec3(1.2, 1.4, 4.3)) - 0.08;
    d = min(d, sdBox(q - vec3(0.0, 0.62, 4.9), vec3(0.08, 0.06, 0.7)));                            // the tongue
    w = min(wheelSD(a, vec3(1.0, 0.38, -1.1), 0.38, 0.12), wheelSD(a, vec3(1.0, 0.38, -2.0), 0.38, 0.12));
  } else if (k == 2) {
    d = sdBox(q - vec3(0.0, 1.5, -0.4), vec3(1.0, 0.95, 2.3)) - 0.15;
    d = smin(d, sdBox(q - vec3(0.0, 0.95, 2.2), vec3(0.98, 0.45, 0.6)) - 0.12, 0.3);
    w = min(wheelSD(a, vec3(0.9, 0.36, 1.9), 0.36, 0.13), wheelSD(a, vec3(0.9, 0.36, -1.8), 0.36, 0.13));
  } else {
    d = sdBox(q - vec3(0.0, 1.0, 0.0), vec3(0.95, 0.38, 2.8)) - 0.1;
    d = min(d, sdBox(q - vec3(0.0, 1.62, 0.75), vec3(0.9, 0.36, 0.85)) - 0.1);
    d = max(d, -sdBox(q - vec3(0.0, 1.45, -1.5), vec3(0.85, 0.2, 1.15)));                            // the bed
    w = min(wheelSD(a, vec3(0.88, 0.4, 1.8), 0.4, 0.14), wheelSD(a, vec3(0.88, 0.4, -1.75), 0.4, 0.14));
  }
  gKm = w < d ? 1.0 : 0.0;
  return min(d, w);
}
/** A round bale (1.5 m across, 1.2 m long, settled a little), in its frame (its axis along z, y up from the ground): where a
 *  ray meets it (t, or 1e9) and the normal there. */
const float BALE_R = 0.76, BALE_L = 0.6, BALE_Y = 0.72;
float baleHit(vec3 o, vec3 d, out vec3 N){
  vec2 oc = o.xy - vec2(0.0, BALE_Y); float a = dot(d.xy, d.xy), b = dot(oc, d.xy), c = dot(oc, oc) - BALE_R * BALE_R, h = b * b - a * c; N = vec3(0.0);
  if (h < 0.0) return 1e9;
  h = sqrt(h); float t = (-b - h) / max(a, 1e-8);
  if (a > 1e-8 && abs(o.z + d.z * t) <= BALE_L && t > 0.0) { N = vec3((oc + d.xy * t) / BALE_R, 0.0); return t; }
  if (abs(d.z) < 1e-6) return 1e9;
  t = (sign(o.z) * BALE_L - o.z) / d.z; vec2 e = oc + d.xy * t;
  if (t > 0.0 && dot(e, e) <= BALE_R * BALE_R) { N = vec3(0.0, 0.0, sign(o.z)); return t; }
  return 1e9;
}
/** Which way the windsock streams: downwind, drooping more the lighter the wind, swinging in the gusts. */
vec3 sockDir(){ float T = uWind.w, sp = uWind.z * (1.0 + 0.25 * sin(T * 1.7) + 0.15 * sin(T * 4.3)), lift = clamp(sp / 5.5, 0.0, 1.0);
  vec2 w = uWind.xy + vec2(0.1 * sin(T * 2.3), 0.1 * cos(T * 1.9)); return normalize(vec3(w.x * lift, -(1.0 - lift) * 1.2 - 0.08, w.y * lift)); }
/** The sock, from the top of its pole (q from there): a cone 1.5 m long on its hoop, its tail sagging. */
float sockSD(vec3 q, vec3 dir){ vec3 a = dir * 0.1, b = dir * 1.6 - vec3(0.0, 0.12, 0.0); return sdTaper(q, a, b, 0.2, 0.08); }
float tankSD(vec3 q){
  float r = length(q.xz), c = sdCyl(q - vec3(0.0, 2.1, 0.0), 3.4, 2.1);
  float roof = max(max(r - 3.45, q.y - 4.2 - (3.45 - r) * 0.22), 4.15 - q.y);
  return min(c, roof);
}
float presentSD(vec3 q){ return sdBox(q - vec3(0.0, 0.24, 0.0), vec3(0.3, 0.22, 0.3)) - 0.015; }

// ---------------------------------------------------------------- what stands in the field: poles, flags, balloons
const float BALLOON_R = 1.6;   // as the rules have it (hover/model.ts)
/** A marker balloon's middle: bobbing on its tether, and for a second or two after its gate is flown (Y.w, seconds since)
 *  knocked apart by the downwash and swinging back. */
vec3 balloonC(vec4 G, vec4 Hh, vec4 Y, vec2 c, float gy, float sd, int i){
  float kick = Y.w < 8.0 ? 2.2 * sin(Y.w * 4.0) * exp(-Y.w * 1.8) : 0.0;
  return vec3(c.x, gy + 0.5 * (Hh.x + Hh.y) + 0.25 * sin(uWind.w * 1.3 + float(i) + sd), c.y) + vec3(cos(G.z), 0.0, sin(G.z)) * sd * kick;
}
/** A ray against an upright cylinder at c (radius r, from y0 to y1), drawn at least a pixel wide, as thin things far off
 *  are: where it meets it, its normal, and how much of the pixel it covers. */
float poleHit(vec3 ro, vec3 rd, vec2 c, float r, float y0, float y1, float foot, out vec3 N, out float cov){
  vec2 oc = ro.xz - c; float a = dot(rd.xz, rd.xz); cov = 0.0; if (a < 1e-8) return 1e9;
  float tc = max(-dot(oc, rd.xz) / a, 0.0), rr = max(r, 0.6 * tc * foot);
  float b = dot(oc, rd.xz), k = dot(oc, oc) - rr * rr, h = b * b - a * k; if (h < 0.0) return 1e9;
  h = sqrt(h); float t = (-b - h) / a; if (t < 0.0) return 1e9;
  float y = ro.y + rd.y * t; if (y < y0 || y > y1) return 1e9;
  N = normalize(vec3(oc.x + rd.x * t, 0.0, oc.y + rd.z * t)); cov = r / rr; return t;
}
/** How much sun reaches a point past the field's upright things: the poles, the gates' marks and balloons, the cattle, the
 *  camp, the tank. */
float thingShadow(vec3 p, float dPower){
  float v = 1.0; vec2 s = uSun.xz; float s2 = max(dot(s, s), 1e-6);
  for (int i = 0; i < 28; i++) { vec4 P = uPole[i]; if (P.w < 0.5 || dPower > 45.0) break;
    vec2 a = P.xz - p.xz; if (dot(a, a) > 900.0) continue;
    float tt = dot(a, s) / s2, y = p.y + uSun.y * tt; if (tt < 0.0 || y > P.y + WTOP + 0.35) continue;
    v *= smoothstep(0.1, 0.22, length(p.xz + s * tt - P.xz)); }
  for (int i = 0; i < 8; i++) { vec4 G = uGate[i], Hh = uGateH[i], Y = uGateY[i]; if (Hh.w > 8.0) break;
    vec2 ac = vec2(cos(G.z), sin(G.z)) * G.w;
    for (int j = 0; j < 2; j++) { vec2 c = G.xy + (j == 0 ? -ac : ac); vec2 a = c - p.xz; if (dot(a, a) > 1200.0) continue;
      float gy = j == 0 ? Y.x : Y.y, tt = dot(a, s) / s2, y = p.y + uSun.y * tt;
      if (Hh.z > 1.5) { vec3 bc = balloonC(G, Hh, Y, c, gy, j == 0 ? -1.0 : 1.0, i); vec2 e = sphere(p, uSun, bc, BALLOON_R); if (e.y > 0.0) v *= 0.15; }
      else if (tt > 0.0 && y < gy + (Hh.z > 0.5 ? Hh.y : Hh.y + 1.5)) v *= smoothstep(0.04, 0.1, length(p.xz + s * tt - c)); } }
  for (int i = 0; i < 20; i++) { vec4 C = uCow[i]; if (C.w > 9.0) break;
    vec2 a = C.xz - p.xz; if (dot(a, a) > 30.0) continue;
    vec3 o = hdFrame(p - vec3(C.x, C.y, C.z), C.w), d = hdFrame(uSun, C.w); vec2 e = ellHit(o, d, vec3(0.0, 0.98, -0.1), vec3(0.36, 0.42, 1.05));
    if (e.y > 0.0) v *= 0.12; }
  for (int i = 0; i < 4; i++) { vec4 K = uCamp[i]; vec2 a = K.xz - p.xz; if (dot(a, a) > 225.0) continue;
    vec3 o = hdFrame(p - K.xyz, K.w), d = hdFrame(uSun, K.w), hb = i < 2 ? vec3(1.25, 1.5, 4.35) : i == 2 ? vec3(1.05, 1.05, 2.8) : vec3(1.0, 0.9, 2.85), c = vec3(0.0, i < 2 ? 2.0 : i == 2 ? 1.4 : 1.15, 0.0);
    vec3 iv = 1.0 / (d + 1e-6), t0 = (c - hb - o) * iv, t1 = (c + hb - o) * iv, tl = min(t0, t1), th = max(t0, t1);
    if (max(max(tl.x, tl.y), tl.z) < min(min(th.x, th.y), th.z) && min(min(th.x, th.y), th.z) > 0.0) v *= 0.1; }
  for (int i = 0; i < 12; i++) { vec4 B = uBale[i]; if (B.w > 50.0) break; vec2 a = B.xz - p.xz; if (dot(a, a) > 64.0) continue;
    vec3 Nb; if (baleHit(hdFrame(p - B.xyz, B.w), hdFrame(uSun, B.w), Nb) < 1e8) v *= 0.1; }
  { vec2 a = uTank.xz - p.xz; if (dot(a, a) < 600.0) { vec3 o = p - uTank.xyz; vec2 oc = o.xz; float A = dot(uSun.xz, uSun.xz), B = dot(oc, uSun.xz), K = dot(oc, oc) - 3.4 * 3.4, h = B * B - A * K;
    if (h > 0.0) { float t = (-B + sqrt(h)) / A, y = o.y + uSun.y * ((-B - sqrt(h)) / A); if (t > 0.0 && y < 4.5) v *= 0.08; } } }
  return v;
}

// ---------------------------------------------------------------- light
vec3 sunCol(){ return sunT(0.3, uSun.y) * SUN; }
vec3 skyAmb(vec3 N){ vec3 up = vec3(0.20, 0.30, 0.52), low = vec3(0.17, 0.135, 0.08); return mix(low, up, N.y * 0.5 + 0.5) * SUN * 0.115 * gDay; }
vec3 lit(vec3 alb, vec3 N, vec3 V, float rough, float spec, float sh, float ao){
  vec3 sc = sunCol(); float nl = max(dot(N, uSun), 0.0), nv = max(dot(N, V), 0.03);
  vec3 H = normalize(uSun + V); float nh = max(dot(N, H), 0.0);
  vec3 bounce = vec3(0.3, 0.22, 0.1) * sc * max(uSun.y, 0.0) * 0.09 * (0.55 - 0.45 * N.y);   // light off the golden grass
  vec3 col = alb / PI * (sc * nl * sh + skyAmb(N) * ao * 3.2 + bounce * ao);
  col += spec * (0.04 + 0.96 * pow(1.0 - max(dot(H, V), 0.0), 5.0)) * min(ggx(nh, max(rough, 0.08)), 40.0) * 0.25 / max(nv, 0.3) * nl * sh * sc;
  return col;
}
/** What a glossy surface reflects: the sky above the horizon, the sunlit grass below it. */
vec3 envAt(vec3 R){
  if (R.y > 0.0) return skyAt(vec3(0.0, 1.0, 0.0), R);
  return vec3(0.40, 0.32, 0.18) / PI * (sunCol() * uSun.y + skyAmb(vec3(0.0, 1.0, 0.0)) * 3.2) * mix(1.0, 0.6, smoothstep(0.0, -0.5, R.y));
}
`;

const HOVER_MAIN = /* glsl */ `
/** A thin line's share of a pixel: |dy| from it, its radius rw, a pixel pw wide there. */
float lineCov(float dy, float rw, float pw){ float w = max(pw, 2.0 * rw); return clamp(1.0 - abs(dy) / w, 0.0, 1.0) * min(1.0, 2.0 * rw / w); }
void main(){
  Rc = RG + uAlt; Cc = vec3(0.0, -Rc, 0.0); gDay = smoothstep(-0.14, 0.04, uSun.y) * 0.985 + 0.015;
  vec2 pc = (gl_FragCoord.xy + uJit - 0.5 * uRes) / (0.5 * uRes.y);
  vec3 rd = normalize(uCamM * vec3(pc * uTan, 1.0)), ro = uCam;
  float jit = ign(gl_FragCoord.xy, uFrame), jit2 = ign(gl_FragCoord.yx + 17.0, uFrame), jw = hash12(gl_FragCoord.xy * 1.37 + mod(uFrame, 61.0) * 19.19);
  float foot = 2.0 * uTan / uRes.y;      // a pixel's width at a metre
  float T = uWind.w, spin = uCraftK.x;
  mat3 M2 = craft2M();
  // ---- what the ray meets: the land, the oaks, the aircraft, the cattle, the camp, the tank, the present, the balloons and flags
  float tG = marchLand(ro, rd, 40000.0, jit);
  ivec2 oc; float tO = mod(uDbg, 64.0) > 31.5 ? 1e9 : walkOaks(ro, rd, min(tG, 2600.0), foot, oc);
  float tHit = min(tG, tO); int what = tO < tG ? 2 : tG < 1e8 ? 1 : 0, idx = 0;
  float t1 = marchCraft(ro, rd, uCraft.xyz, uCraftM, 1.0, tHit); if (t1 < tHit) { tHit = t1; what = 3; }
  t1 = marchCraft(ro, rd, uCraft2.xyz, M2, 0.0, tHit); if (t1 < tHit) { tHit = t1; what = 4; }
  for (int i = 0; i < 20; i++) { vec4 C = uCow[i]; if (C.w > 9.0) break;
    vec2 b = sphere(ro, rd, vec3(C.x, C.y + 0.8, C.z), 1.45); if (b.y < 0.0 || b.x > tHit) continue;
    vec3 o = hdFrame(ro - C.xyz, C.w), d = hdFrame(rd, C.w); float t = max(b.x, 0.0);
    for (int k = 0; k < 40; k++) { float h = cowSD(o + d * t, uCowA[i]); if (h < 0.002 + t * 0.0008) { if (t < tHit) { tHit = t; what = 5; idx = i; } break; } t += h * 0.9; if (t > min(b.y, tHit)) break; } }
  for (int i = 0; i < 4; i++) { vec4 K = uCamp[i];
    vec2 b = sphere(ro, rd, K.xyz + vec3(0.0, 1.8, 0.0), i < 2 ? 5.2 : 3.6); if (b.y < 0.0 || b.x > tHit) continue;
    vec3 o = hdFrame(ro - K.xyz, K.w), d = hdFrame(rd, K.w); float t = max(b.x, 0.0);
    for (int k = 0; k < 48; k++) { float h = campSD(o + d * t, i); if (h < 0.003 + t * 0.0008) { if (t < tHit) { tHit = t; what = 6; idx = i; } break; } t += h; if (t > min(b.y, tHit)) break; } }
  { vec2 b = sphere(ro, rd, uTank.xyz + vec3(0.0, 2.4, 0.0), 5.2); if (b.y > 0.0 && b.x < tHit) { float t = max(b.x, 0.0);
    for (int k = 0; k < 40; k++) { float h = tankSD(ro + rd * t - uTank.xyz); if (h < 0.003 + t * 0.0008) { if (t < tHit) { tHit = t; what = 7; } break; } t += h; if (t > min(b.y, tHit)) break; } } }
  vec3 baleN = vec3(0.0); for (int i = 0; i < 12; i++) { vec4 B = uBale[i]; if (B.w > 50.0) break;
    vec2 b = sphere(ro, rd, B.xyz + vec3(0.0, BALE_Y, 0.0), 1.0); if (b.y < 0.0 || b.x > tHit) continue;
    vec3 Nb; float t = baleHit(hdFrame(ro - B.xyz, B.w), hdFrame(rd, B.w), Nb); if (t < tHit) { tHit = t; what = 10; idx = i; baleN = Nb; } }
  { vec3 top = uSock.xyz + vec3(0.0, uSock.w, 0.0); vec2 b = sphere(ro, rd, top, 1.9);
    if (b.y > 0.0 && b.x < tHit) { vec3 sd = sockDir(); float t = max(b.x, 0.0);
      for (int k = 0; k < 32; k++) { float h = sockSD(ro + rd * t - top, sd); if (h < 0.002 + t * 0.0008) { if (t < tHit) { tHit = t; what = 11; idx = 0; } break; } t += h; if (t > min(b.y, tHit)) break; } }
    vec3 Np; float cv, tp = poleHit(ro, rd, uSock.xz, 0.05, uSock.y, top.y + 0.05, foot, Np, cv); if (tp < tHit && cv > 0.35) { tHit = tp; what = 11; idx = 1; } }
  if (uEgg.w > 0.5) { vec2 b = sphere(ro, rd, uEgg.xyz + vec3(0.0, 0.25, 0.0), 0.6); if (b.y > 0.0 && b.x < tHit) { float t = max(b.x, 0.0);
    for (int k = 0; k < 24; k++) { float h = presentSD(ro + rd * t - uEgg.xyz); if (h < 0.001) { if (t < tHit) { tHit = t; what = 8; } break; } t += h; if (t > min(b.y, tHit)) break; } } }
  for (int i = 0; i < 8; i++) { vec4 G = uGate[i], Hh = uGateH[i], Y = uGateY[i]; if (Hh.w > 8.0) break;
    vec2 ac = vec2(cos(G.z), sin(G.z)), fw = vec2(sin(G.z), -cos(G.z));
    for (int j = 0; j < 2; j++) { float sd = j == 0 ? -1.0 : 1.0; vec2 c = G.xy + ac * G.w * sd; float gy = j == 0 ? Y.x : Y.y;
      if (Hh.z > 1.5) {   // a marker balloon, bobbing on its tether
        vec3 bc = balloonC(G, Hh, Y, c, gy, sd, i); vec2 b = sphere(ro, rd, bc, BALLOON_R);
        if (b.y > 0.0 && b.x > 0.0 && b.x < tHit) { tHit = b.x; what = 9; idx = i * 2 + j; } }
      else if (Hh.z < 0.5) {   // a flag at the top of the pole, pointing out from the gate, flapping
        float top = gy + Hh.y + 1.5; vec2 n = fw; float dn = dot(rd.xz, n); if (abs(dn) < 1e-4) continue;
        float t = dot(c - ro.xz, n) / dn; if (t <= 0.0 || t > tHit) continue;
        vec3 p = ro + rd * t; float u = dot(p.xz - c, ac * sd), v = top - p.y;
        if (u > 0.0 && u < 1.4 && v > 0.0 && v < 0.9 * (1.0 - u / 1.4)) { tHit = t; what = 10; idx = i * 2 + j; } } } }
  // ---- shading
  vec3 col; float depth = 3000.0; vec3 V = -rd;
  if (what == 0) {
    col = skyAt(vec3(0.0, 1.0, 0.0), rd);
    float mu = dot(rd, uSun); col += sunT(0.3, uSun.y) * SUN * 60.0 * smoothstep(0.99996, 0.99999, mu);
  } else if (what == 1) {
    // ---- the land: golden grass, the mown field round the mats, chaparral, the creek, the road, the fire break
    vec3 p = ro + rd * tHit; vec2 xz = p.xz; float k = inLand(xz), px = tHit * foot;
    float ef = max(0.3, px * 1.2);
    vec3 N = normalize(vec3(surfHs(xz - vec2(ef, 0.0)) - surfHs(xz + vec2(ef, 0.0)), 2.0 * ef, surfHs(xz - vec2(0.0, ef)) - surfHs(xz + vec2(0.0, ef))));
    vec4 L4 = k > 0.0 ? landAt(xz) : vec4(0.0, 1e3, 1e3, 1e3), C4 = k > 0.0 ? coverAt(xz) : vec4(0.0), X4 = k > 0.0 ? auxAt(xz) : vec4(1e3, 1e3, 0.0, 1.0);
    float dRoad = L4.y < 30.0 ? pathD(xz, 0, 6) : L4.y, dCreek = L4.z < 30.0 ? pathD(xz, 6, 8) : L4.z, dBreak = L4.w < 30.0 ? pathD(xz, 14, 6) : L4.w, canopy = X4.z;
    float g = groundH(xz), above = max(surfH(xz) - g, 0.0), slope = 1.0 - N.y;
    float pxa = px * inversesqrt(max(abs(dot(N, rd)), 0.15));   // the pixel's footprint on the ground, longer where it is seen edge-on
    // the finer noises read from the mip that fits the pixel: far off each is its mean, not a speckle that changes with every jittered ray
    float nA = n2(xz / 700.0), nB = n2(xz / 140.0 + 0.3), nC = n2f(xz / 31.0 + 0.6, pxa * 512.0 / 31.0), nD = n2f(xz / 9.0 + 0.1, pxa * 512.0 / 9.0), nE = n2f(xz / 2.3 + 0.8, pxa * 512.0 / 2.3);
    // summer-dry annual grasses: gold, paler where the wild oats stand, rusty in patches, grey where last year's is left; greener by the creek
    vec3 alb = mix(vec3(0.39, 0.34, 0.20), vec3(0.50, 0.45, 0.31), smoothstep(0.45, 0.78, nB * 0.7 + nD * 0.4));          // bleached straw, and pale wild oats
    alb = mix(alb, vec3(0.30, 0.19, 0.09), 0.3 * smoothstep(0.52, 0.8, nA * 0.6 + nC * 0.5));                                 // rusty patches
    alb = mix(alb, vec3(0.30, 0.28, 0.22), 0.4 * smoothstep(0.6, 0.85, nC));                                                  // last year's, gone grey
    { float nG = n2(xz / 640.0 + 0.13), nR = n2(xz / 420.0 + 0.71);   // patches of 40 to 120 m
      alb = mix(alb, vec3(0.29, 0.30, 0.21), 0.6 * smoothstep(0.56, 0.76, nG));                                               // grey-green where it stayed damp longer
      alb = mix(alb, vec3(0.36, 0.22, 0.11), 0.45 * smoothstep(0.6, 0.8, nR) * (1.0 - smoothstep(0.56, 0.76, nG))); }
    alb = mix(alb, vec3(0.25, 0.25, 0.15), 0.4 * smoothstep(34.0, 12.0, dCreek + (nA - 0.5) * 16.0) * k);                  // a greener swale where the field drains to the creek        // rust: sorrel gone to seed
    alb = mix(alb, vec3(0.17, 0.15, 0.09), 0.35 * smoothstep(0.62, 0.8, n2(xz / 13.0 + 0.27)) * smoothstep(0.4, 0.7, nB));   // thistle and dock, darker
    alb *= 0.82 + 0.26 * nD + 0.14 * nE;
    alb = mix(alb, vec3(0.10, 0.13, 0.045) * (0.8 + 0.4 * nD), clamp(C4.b, 0.0, 1.0) * 0.85);
    if (k < 1.0) alb = mix(vec3(0.36, 0.28, 0.15) * (0.8 + 0.35 * nB), alb, k);
    // the far hills' oaks: dark dots, thicker on the slopes facing north, each with its shadow away from the sun
    if (k < 1.0 && px > 0.3) { float north = smoothstep(0.0, -0.25, N.z) * smoothstep(0.04, 0.12, slope), clus = smoothstep(0.35, 0.7, n2(xz / 1400.0 + 0.2));
      float wood = smoothstep(0.5, 0.7, n2(xz / 2600.0 + 0.6) * 0.6 + north * 0.6) * (1.0 - k);   // woods: dark, mottled, on the north faces
      alb = mix(alb, vec3(0.05, 0.065, 0.035) * (0.6 + 0.8 * n2(xz / 23.0)), wood * 0.85);
      float cid = hash12(floor(xz / 26.0)), dens = (0.35 * smoothstep(0.35, 0.65, n2(xz / 1400.0)) + 0.4 * north) * clus * 1.4;
      // creases down the faces, the woods in their gullies: the shape the hills have beyond the march's own detail
      float c0 = n2(xz / 900.0 + 0.37), cxp = n2((xz + vec2(20.0, 0.0)) / 900.0 + 0.37), czp = n2((xz + vec2(0.0, 20.0)) / 900.0 + 0.37), cr = 1.0 - abs(2.0 * c0 - 1.0);
      vec2 cg = vec2(abs(2.0 * cxp - 1.0) - abs(2.0 * c0 - 1.0), abs(2.0 * czp - 1.0) - abs(2.0 * c0 - 1.0)) / 20.0;   // the gradient of -cr: the creases are low
      N = normalize(N - vec3(cg.x, 0.0, cg.y) * 25.0 * (1.0 - k) * smoothstep(0.04, 0.15, slope));
      alb = mix(alb, vec3(0.055, 0.07, 0.035) * (0.7 + 0.6 * n2(xz / 60.0)), smoothstep(0.78, 0.96, cr) * 0.75 * (1.0 - k) * smoothstep(0.03, 0.1, slope));
      float far2 = smoothstep(1.2, 2.4, px);   // too far for each tree: a soft mottle where they stand thick
      alb = mix(alb, alb * 0.55, dens * 0.6 * far2 * (1.0 - k) * (1.0 - wood) * (0.6 + 0.8 * n2(xz / 140.0)));
      float rr = 2.0 + 7.0 * sq(hash12(floor(xz / 26.0) + 1.9)), tree = step(cid, dens) * (1.0 - k) * (1.0 - wood) * (1.0 - far2);
      vec2 cc = (floor(xz / 26.0) + 0.5 + (vec2(hash12(floor(xz / 26.0) + 7.1), hash12(floor(xz / 26.0) + 3.3)) - 0.5) * (1.0 - rr / 12.0) * 0.9) * 26.0;   // the big ones kept inside their cell
      vec2 so = -uSun.xz / max(uSun.y, 0.2) * 5.0;
      alb = mix(alb, alb * 0.35, tree * smoothstep(rr + px, rr - px, length(xz - cc + so)));
      alb = mix(alb, vec3(0.05, 0.07, 0.035), tree * smoothstep(rr + px, rr - px, length(xz - cc))); }
    // the wind running over the grass in waves, the blades bending pale
    vec2 wd = uWind.xy; float wv = n2(xz / 52.0 - wd * T * 0.055) * 0.6 + n2(xz / 17.0 - wd * T * 0.14 + 0.4) * 0.4;
    float grass = (1.0 - C4.g * 0.7) * (1.0 - clamp(C4.b, 0.0, 1.0) * 0.5) * (1.0 - clamp(C4.a, 0.0, 1.0)) * k;
    alb *= 1.0 + 0.2 * grass * smoothstep(0.4, 0.85, wv) * (0.4 + 0.6 * clamp(uWind.z / 3.0, 0.0, 1.0));
    // the mown field round the mats: short and pale, in the mower's stripes
    vec2 mowD = vec2(0.9, 0.43); float sw = clamp(sin(dot(xz, mowD) * PI / 3.0 + 0.3 * nD) * 3.0, -1.0, 1.0);
    vec3 mw = vec3(0.34, 0.28, 0.16) * (1.0 + 0.07 * sw * dot(normalize(V.xz + 1e-4), vec2(-mowD.y, mowD.x))) * (0.9 + 0.2 * nE);
    { float st = 1.0 - smoothstep(0.01, 0.04, px); mw *= 1.0 - 0.35 * st * step(0.55, hash12(floor(xz / 0.05)));   // stubble, close up
      float wu = dot(xz, mowD) / 6.0 + (n2(xz / 90.0) - 0.5) * 0.08, wr = abs(fract(wu) - 0.5) * 6.0;   // the hay raked into windrows, every 6 m, not quite straight
      float row = smoothstep(0.45 + px, 0.1, wr) * smoothstep(0.3, 0.55, n2(xz / 23.0 + 0.61)) * smoothstep(0.4, 0.8, C4.g);   // in lengths, with gaps where it was baled
      mw = mix(mw, vec3(0.44, 0.38, 0.24) * (0.85 + 0.3 * nE), row * 0.45);
      N = normalize(N + vec3(mowD.x, 0.0, mowD.y) * (fract(wu) - 0.5) * 6.0 * row * 0.25); }
    alb = mix(alb, mw, C4.g);
    // the downwash: the grass flattened out from under the aircraft in rippling rings, showing its pale sides
    // The jet from the rotors spreads along the ground to some three times the aircraft's height and weakens fast as it climbs;
    // gusts run out from under it in streaks, not rings.
    vec2 dv = xz - uCraft.xz; float dc = length(dv), hA = max(uCraftK.z, 0.5), dwr = 2.5 + hA * 1.1;
    float ang = atan(dv.y, dv.x) / 6.2832, gust = n2(vec2(ang * 5.0, dc * 0.04 - T * 0.5)) * 0.7 + n2(vec2(ang * 10.0 + 0.3, dc * 0.09 - T * 0.9)) * 0.3;   // whole turns round, so no seam; long along the radius
    float push = mod(uDbg, 16.0) > 7.5 ? 0.0 : uCraftK.y * exp(-dc / dwr) * smoothstep(0.3, 1.6, dc) * smoothstep(14.0, 3.0, hA) * (0.35 + 0.65 * smoothstep(0.35, 0.75, gust)) * grass;
    // and behind it, where it flew low, the grass still lies flat, combed out from its path, and slowly stands up again
    vec2 lay = vec2(0.0); float layK = 0.0;
    if (grass > 0.05) for (int i = 0; i < 16; i++) { vec4 W = uWake[i]; if (W.z < 0.01) continue; vec2 d = xz - W.xy; float k = W.z * exp(-dot(d, d) / (W.w * W.w)); layK = max(layK, k); lay += d * k / max(length(d), 0.3); }
    layK *= grass;
    alb *= (1.0 + 0.4 * push) * (1.0 + 0.6 * layK);
    N = normalize(N + vec3(dv.x, 0.0, dv.y) / max(dc, 0.1) * 0.15 * push + vec3(lay.x, 0.0, lay.y) * 0.35 * grass);
    // its texture: tussocks and combed swathes, raked by the low sun out to a hundred metres or more
    { float fb = (1.0 - smoothstep(0.03, 0.09, px)) * grass, fc = (1.0 - smoothstep(0.15, 0.4, px)) * grass;   // each faded before its features fall under a pixel
      if (fb + fc > 0.01) { vec2 wn = normalize(uWind.xy + 1e-4), u = vec2(dot(xz, wn), dot(xz, vec2(-wn.y, wn.x))) + (n2(xz / 37.0) - 0.5) * 0.9;   // warped a little, so the pattern never repeats (more, and it swirls)
        float e = 0.15, b0 = n2s(u / vec2(2.2, 0.55)), bx = n2s((u + vec2(e, 0.0)) / vec2(2.2, 0.55)), by = n2s((u + vec2(0.0, e)) / vec2(2.2, 0.55));
        float E2 = 1.2, c0 = n2s(u / 3.6 + 0.37), cx = n2s((u + vec2(E2, 0.0)) / 3.6 + 0.37), cy2 = n2s((u + vec2(0.0, E2)) / 3.6 + 0.37);
        vec2 gr = (vec2(bx - b0, by - b0) / e) * 0.5 * fb + (vec2(cx - c0, cy2 - c0) / E2) * 0.9 * fc;
        N = normalize(N - vec3(gr.x * wn.x - gr.y * wn.y, 0.0, gr.x * wn.y + gr.y * wn.x) * 0.5);
        alb *= 0.92 + 0.16 * (b0 * fb + c0 * fc * 0.7); } }
    // stock paths along the slopes, and outcrops of sandstone up on the hills
    alb *= mix(1.0, 0.9 + 0.1 * sin(g * 2.6 + nC * 3.0), smoothstep(0.15, 0.3, slope) * smoothstep(1.3, 0.6, px) * k);
    { vec2 rc = floor(xz / 7.0), ro2 = (rc + 0.5 + (vec2(hash12(rc + 1.3), hash12(rc + 8.7)) - 0.5) * 0.6) * 7.0; float rid = hash12(rc + 4.1), rr = 0.6 + 1.6 * hash12(rc + 2.2);
      float rk = step(rid, 0.5 * smoothstep(0.14, 0.32, slope) * smoothstep(0.55, 0.75, n2(xz / 260.0 + 0.4))) * k * smoothstep(18.0, 30.0, g - uOakK.x) * step(12.0, dCreek), rd2 = length(xz - ro2);
      if (rk > 0.0 && rd2 < rr + pxa) { float rh = sqrt(max(0.0, 1.0 - sq(rd2 / rr))); alb = mix(alb, vec3(0.40, 0.37, 0.32) * (0.75 + 0.4 * n2f(xz / 0.9, pxa * 512.0 / 0.9)), smoothstep(rr + pxa * 0.5, min(rr * 0.85, rr - pxa * 0.5), rd2) * min(1.0, rr / pxa));
        N = normalize(N + vec3(xz.x - ro2.x, 0.0, xz.y - ro2.y) / rr * 0.9 * rh * smoothstep(rr, rr * 0.7, rd2)); } }
    // chaparral and creekside brush: dark olive clumps, brighter green by the water
    float fk = smoothstep(0.12, 0.45, pxa);   // shrubs under a pixel: their expected cover, not whichever the ray happened to hit
    float cs = max(abs(dot(N, rd)), 0.05), cov = 1.0 - pow(1.0 - coverF(xz, C4, L4, pxa) * k, 1.0 + 0.4 * sqrt(1.0 - cs * cs) / cs);   // seen aslant, the shrubs in front hide the gaps
    float bush = mix(clamp(above / 0.9, 0.0, 1.0), cov, fk);
    float sk = n2(xz / 3.3 + 0.9);
    vec3 bushC = sk < 0.35 ? vec3(0.05, 0.06, 0.03) : sk < 0.5 ? vec3(0.075, 0.085, 0.05) : sk < 0.65 ? vec3(0.09, 0.075, 0.05) : vec3(0.06, 0.075, 0.055);   // chamise, scrub oak, manzanita, sage
    bushC = mix(bushC, vec3(0.072, 0.075, 0.047), smoothstep(0.15, 0.5, pxa));   // far off, the four together
    bushC *= (0.75 + 0.45 * nE) * mix(0.55, 1.0, mix(smoothstep(0.1, 0.8, above), 0.85, fk));
    bushC = mix(bushC, mix(vec3(0.05, 0.10, 0.03), vec3(0.09, 0.12, 0.04), nD) * (0.8 + 0.5 * nE), smoothstep(13.0, 8.0, dCreek));   // willows by the creek
    bushC = mix(bushC, vec3(0.16, 0.17, 0.07) * (0.8 + 0.4 * nE), smoothstep(4.6, 3.8, dCreek));                                    // the reeds
    alb = mix(alb, bushC, bush);
    float rough = 0.9, spec = 0.06;
    // bare earth, the fire break, the road, the creek's cobbles and its pools (each as wide as it is, never under a pixel and a half)
    float pxb = px * 1.5;
    #define BAND(d, w) (smoothstep(max(w, pxb) + pxb, max(w, pxb) - pxb * 0.5, d) * min(1.0, (w) / pxb))
    alb = mix(alb, vec3(0.36, 0.26, 0.17) * (0.85 + 0.3 * nE), clamp(C4.a, 0.0, 1.0) * (1.0 - bush));
    alb = mix(alb, vec3(0.39, 0.29, 0.19) * (0.82 + 0.3 * nE) * (0.94 + 0.06 * sin(dBreak * 6.0)), BAND(dBreak, 5.0));   // the fire break, disked in furrows
    float road = BAND(dRoad, 2.3);
    vec3 roadC = vec3(0.47, 0.385, 0.27) * (0.86 + 0.26 * nE);
    roadC = mix(roadC, alb, smoothstep(0.5, 0.2, dRoad) * 0.75);                                          // grass down its middle
    roadC *= 1.0 - 0.2 * smoothstep(0.35, 0.08, abs(dRoad - 0.9)) * smoothstep(0.3, 0.05, px);          // the wheel tracks
    alb = mix(alb, roadC, road);
    vec3 cob = mix(vec3(0.26, 0.24, 0.21), vec3(0.42, 0.37, 0.28), smoothstep(0.55, 0.7, n2(xz / 24.0 + 0.6))) * (0.72 + 0.55 * nE);   // cobbles, and bars of sand
    cob = mix(cob, cob * 0.6, smoothstep(2.6, 1.6, dCreek));                                                                          // damp by the water
    alb = mix(alb, cob, BAND(dCreek, 3.3) * (1.0 - bush));
    float pool = BAND(dCreek, 1.9) * smoothstep(0.36, 0.48, n2(xz / 70.0 + 0.2));
    // the mats: rubber tiles, a ring to land in (lit when it is the way home), a wider one round it
    vec3 E = vec3(0.0);
    for (int i = 0; i < 2; i++) { vec2 q = xz - (i == 0 ? uMats.xy : uMats.zw); if (max(abs(q.x), abs(q.y)) > 2.6) continue;
      vec2 tl = abs(fract(q / 0.65 + 0.5) - 0.5) * 0.65; float seam = smoothstep(0.012 + px, 0.012, min(tl.x, tl.y));
      alb = vec3(0.028, 0.029, 0.032) * (1.0 + 0.5 * seam) * (0.9 + 0.2 * nE); rough = 0.7; spec = 0.15; road = 1.0; bush = 0.0;
      float lit1 = i == 0 ? uMatK.z : 0.0, fk = smoothstep(0.02, 0.1, px);   // fk: seen from far off, where the lit ring has to show from 100 m
      float r = length(q), rw = 0.08 + lit1 * fk * px * 0.8, ring = smoothstep(rw + px, rw, abs(r - 1.2)), ring2 = smoothstep(0.05 + px, 0.05, abs(r - 2.4));
      alb = mix(alb, mix(vec3(0.75), vec3(0.95, 0.42, 0.06), lit1), ring); alb = mix(alb, vec3(0.6), ring2 * 0.7);
      E += vec3(1.0, 0.42, 0.06) * SUN * lit1 * ((0.05 + 0.35 * fk) * ring + 0.012 * (0.4 + fk) * smoothstep(2.0, 0.3, r)) * (0.6 + 0.4 * sin(uMatK.w * 5.0)); }   // and a soft glow over it
    // the way to the next gate: chalk arrows on the grass, running ahead of the aircraft towards it, and a ring under it
    if (uNav.z > 0.5) { vec2 e = uNav.xy - uCraft.xz; float L = length(e); e /= max(L, 1e-3); vec2 q = xz - uCraft.xz; float s = dot(q, e), l = dot(q, vec2(-e.y, e.x));
      float u = s - T * 7.0, f = u - 5.0 * floor(u / 5.0), cv = smoothstep(0.5 + px, 0.5, abs(f - 2.5 - abs(l) * 0.75)) * smoothstep(1.6 + px, 1.6, abs(l));
      float fade = smoothstep(5.0, 9.0, s) * smoothstep(min(L - 4.0, 70.0), min(L - 4.0, 70.0) - 12.0, s);
      alb = mix(alb, vec3(0.95, 0.5, 0.12), cv * fade * 0.85 * (1.0 - road * 0.5)); }
    if (uNav.w > 0.0) { float r = length(xz - uCraft.xz); alb = mix(alb, vec3(0.9), smoothstep(0.08 + px, 0.08, abs(r - 0.55)) * 0.6 * smoothstep(30.0, 15.0, uNav.w)); }
    // the light: the oaks' shadows, the things standing about, the clouds'
    float sh = (k > 0.0 ? oakShadow(p, vec2(1e9)) : 1.0) * thingShadow(p, X4.y) * mix(1.0, X4.w, k);
    sh *= craftShadow(p, uCraft.xyz, uCraftM, 1.0, spin) * craftShadow(p, uCraft2.xyz, M2, 0.0, 0.0);
    sh *= cloudSh(xz);
    alb = mix(alb, vec3(0.2, 0.155, 0.1) * (0.75 + 0.5 * nE), smoothstep(0.25, 0.9, canopy) * 0.4 * (1.0 - 0.6 * smoothstep(0.5, 0.9, sh)));   // under the crowns: leaf litter and bare earth, the straw showing where the sun gets through
    float ao = clamp(1.0 - 0.6 * canopy, 0.3, 1.0) * mix(0.75, 1.0, bush) * mix(1.0, 0.75, smoothstep(0.5, 1.5, above) * (1.0 - bush) * (1.0 - fk));
    // close up: the grass standing over the ground, blade by blade. The ray is walked down through its top half metre and the
    // first blade it meets is what it sees: dark at their feet, pale at the seed heads, combed by the wind and the downwash.
    // Close up, thin blades in a closed sward (a hash over 1.6 cm cells, stretched up the blade); further out, to some 120 m,
    // the same walk in four steps through coarser tufts, so the field keeps its texture against the light.
    float far = smoothstep(0.02, 0.06, px), fur = (mod(uDbg, 2.0) > 0.5 ? 0.0 : 1.0) * smoothstep(0.15, 0.1, px) * step(0.15, grass) * step(rd.y, -0.03) * (1.0 - road) * (1.0 - bush);
    if (fur > 0.0) {
      float gh = mix(0.48, 0.1, C4.g) * (0.7 + 0.6 * nD) * grass * (1.0 - 0.55 * layK), tTop = tHit - gh / -rd.y, bh = -1.0;
      vec2 lean = wd * (0.18 + 0.12 * sin(T * 2.1 + dot(xz, vec2(0.21, 0.13)) + wv * 6.0)) + dv / max(dc, 0.1) * push * 0.5 + lay * 0.6;
      int nst = px < 0.032 ? 8 : 4; float nearK = 1.0 - smoothstep(0.003, 0.012, px);   // nearK: close enough for single blades to resolve
      // Fixed scales only (a scale that changes with distance bends the pattern into rings round the camera), read through the
      // noise's mipmaps so detail too fine for the pixel fades to its mean; the blades close up, the tufts further out.
      float tpm = px * 1.5 * 512.0, hk = 1.0 - smoothstep(0.006, 0.012, px);
      for (int s = 0; s < 8; s++) { if (s >= nst) break;
        float ts = mix(tTop, tHit, (float(s) + jw) / float(nst)); vec3 q = ro + rd * ts; float hf = (q.y - g) / max(gh, 0.01);
        vec2 bq = q.xz - lean * hf * hf * gh;
        float b = 0.0;
        if (far < 1.0) b += (n2f(bq / 0.07, tpm / 0.07) * 0.45 + n2f(bq / 0.19 + 0.3, tpm / 0.19) * 0.25 + mix(0.15, hash12(floor(bq / 0.016)) * 0.3, hk)) * (1.0 - far);
        if (far > 0.0) b += (n2f(bq / 0.42, tpm / 0.42) * 0.45 + n2f(bq / 1.14 + 0.3, tpm / 1.14) * 0.25) * far;
        if (b > 0.24 + 0.6 * hf + 0.1 * far) { bh = hf; p = q; break; }
      }
      float k2 = fur;
      if (bh >= 0.0) {
        vec3 bc = alb * mix(0.45, 1.12, bh) * (0.85 + 0.3 * mix(n2f(p.xz / 0.11, tpm / 0.11), n2f(p.xz / 0.66, tpm / 0.66), far));
        bc = mix(bc, vec3(0.5, 0.43, 0.28), smoothstep(0.8, 1.0, bh) * 0.55);   // the seed heads, at the tops
        alb = mix(alb, bc, k2); N = normalize(mix(N, normalize(vec3(-rd.x + lean.x, 0.4, -rd.z + lean.y)), k2 * 0.8 * (0.25 + 0.75 * nearK)));   // a blade faces you; past a few metres only a little, or hit and miss band into rings
        spec = mix(spec, 0.22, k2); rough = mix(rough, 0.45, k2); tHit = mix(tHit, length(p - ro), k2);
      } else { alb *= mix(1.0, mix(mix(0.74, 0.5, nearK), 0.86, far), k2); }   // down at the thatch between the blades
    }
    if (pool > 0.01) { vec3 R = reflect(rd, vec3(0.0, 1.0, 0.0)), wc = vec3(0.02, 0.03, 0.025) * skyAmb(vec3(0.0, 1.0, 0.0)) * 3.0 + envAt(R) * (0.02 + 0.98 * pow(1.0 - max(V.y, 0.0), 5.0)) * 0.85 * (1.0 - 0.75 * canopy);
      col = mix(lit(alb, N, V, rough, spec, sh, ao), wc, pool); }
    else col = lit(alb, N, V, rough, spec, sh, ao);
    // the seed heads glowing with the sun behind them, and pale at a grazing look
    float back = pow(max(dot(rd, uSun), 0.0), 3.0), graze = pow(1.0 - max(dot(N, V), 0.0), 4.0);
    col += alb * sunCol() * sh * (0.22 * back + 0.08 * graze) * grass * (1.0 - road) * (1.0 - bush);
    col += E;
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else if (what == 2) {
    // ---- an oak: its leaves in clumps, lit through where the sun is behind them; its bark
    vec4 A = oakA(oc), B = oakB(oc); vec3 f0 = vec3(A.x, B.w, A.y), p = ro + rd * tHit, q = p - f0; float px = tHit * foot;
    vec3 c, R; crownE(A, B, c, R); vec3 Nm = normalize((p - c) / (R * R));
    vec3 N = Nm;
    if (px <= 1.4) { float e = max(0.02, px * 0.8); vec2 h = vec2(1.0, -1.0) * 0.5773;
      N = normalize(h.xyy * oakSD(q + h.xyy * e, A, B, px) + h.yyx * oakSD(q + h.yyx * e, A, B, px) + h.yxy * oakSD(q + h.yxy * e, A, B, px) + h.xxx * oakSD(q + h.xxx * e, A, B, px)); }   // leaf or bark: as the last of the four found it, a step away (a fifth call only for that cost 0.4 ms)
    else gOakMat = 0.0;
    float sh = oakShadow(p, A.xy) * thingShadow(p, 0.0) * craftShadow(p, uCraft.xyz, uCraftM, 1.0, spin) * hillSh(p.xz);
    float kd = oakKind(B.y);
    if (gOakMat > 0.5) {
      // bark: grey and furrowed on blue oaks, dark and checked on the others
      vec3 alb = (kd < 0.5 ? vec3(0.24, 0.23, 0.21) : kd > 1.5 && kd < 2.5 ? vec3(0.11, 0.095, 0.08) : vec3(0.2, 0.18, 0.155)) * (0.7 + 0.5 * n2(vec2(atan(q.z, q.x) * 3.0, q.y * 2.0)));
      N = normalize(N + vec3(sin(atan(q.z, q.x) * 40.0 + q.y * 3.0), 0.0, cos(atan(q.z, q.x) * 40.0)) * (kd > 2.5 ? 0.35 : 0.15));   // furrowed, deepest on the old giant
      if (kd > 2.5) { float fr = 0.5 + 0.5 * sin(atan(q.z, q.x) * 40.0 + q.y * 3.0 + 2.0 * n2(vec2(atan(q.z, q.x) * 1.5, q.y * 0.4)));   // the old giant: dark and checked, deep furrows between grey ridges
        alb *= vec3(0.68, 0.66, 0.62) * mix(0.45, 1.15, smoothstep(0.25, 0.75, fr)) * (0.8 + 0.4 * n2(vec2(atan(q.z, q.x) * 6.0, q.y * 2.5) + 0.3)); }
      float ao = clamp(0.3 + 0.7 * smoothstep(-0.4, 0.4, sdEll(p - c, R * 0.8) / R.x + 0.3), 0.2, 1.0) * mix(0.6, 1.0, smoothstep(0.0, 1.5, q.y));
      col = lit(alb, N, V, 0.9, 0.05, sh * 0.8, ao);
    } else {
      float nn = textureLod(uN3, p / 2.6 + 0.3, 0.0).b, core = sdEll(p - c, R * 0.72) / min(R.x, R.y), hue = n2(p.xz / 6.0 + B.z * 9.0);
      // dusty olive in late summer; blue oaks grey-green, live oaks dark; each clump a little different
      vec3 alb = kd < 0.5 ? vec3(0.095, 0.10, 0.075) : kd < 1.5 ? vec3(0.068, 0.076, 0.04) : kd < 2.5 ? vec3(0.042, 0.06, 0.03) : vec3(0.072, 0.08, 0.042);   // late summer: dusty olive; blue oaks grey-green, live oaks dark
      alb *= (0.66 + 0.68 * nn) * (0.85 + 0.3 * fract(B.z * 7.3)) * mix(vec3(1.12, 1.0, 0.82), vec3(0.88, 1.0, 1.12), hue);
      alb = mix(alb, vec3(0.17, 0.13, 0.065), smoothstep(0.86, 0.97, B.z) * step(kd, 0.5) * 0.75);   // a blue oak gone brown in the drought
      alb = mix(alb, vec3(0.16, 0.15, 0.13), smoothstep(0.62, 0.8, nn) * 0.25 * (1.0 - smoothstep(0.1, 0.4, px)));   // grey twigs at the tips
      if (px > 1.4) { N = normalize(Nm + (vec3(n2(p.xz / 5.0), 0.5, n2(p.zx / 5.0 + 0.4)) - 0.5) * 0.9); alb *= mix(0.55, 1.0, smoothstep(-0.7, 0.1, (p.y - c.y) / R.y)); }   // far off: some form to it, darker underneath
      float ao = clamp(0.2 + 0.8 * smoothstep(-0.6, 0.25, core), 0.2, 1.0) * (0.8 + 0.2 * nn) * mix(0.7, 1.0, smoothstep(-0.8, 0.2, (p.y - c.y) / R.y));
      vec3 Nl = normalize(mix(N, Nm, 0.5));
      float self = smoothstep(-0.45, 0.55, dot(Nm, uSun)), wrap = max(dot(Nl, uSun) * 0.6 + 0.4, 0.0) * self;
      float thin = smoothstep(-0.15, 0.3, core);   // how little crown the sun crosses to get here: far off, the rim
      if (px <= 0.2) { float o1 = oakSD(q + uSun * 0.7, A, B, px), o2 = oakSD(q + uSun * 2.0, A, B, px), kS = smoothstep(0.2, 0.12, px);   // clumps shade the clumps behind them
        wrap *= mix(1.0, clamp(0.35 + o1 * 0.9, 0.0, 1.0) * clamp(0.45 + o2 * 0.4, 0.0, 1.0), kS); thin = mix(thin, smoothstep(0.0, 0.8, o1), kS); }
      float glow = 0.3 + 0.35 * thin;   // thin edges glow against the low sun; the cores stay dark
      vec3 sc = sunCol();
      col = alb / PI * (sc * wrap * sh + skyAmb(Nl) * ao * 3.8 + vec3(0.3, 0.22, 0.1) * sc * 0.14 * max(ao, 0.35) * (0.6 - 0.4 * Nl.y));   // underneath, the light off the golden grass
      col += vec3(0.08, 0.095, 0.032) * (0.7 + 0.6 * nn) * sc * pow(max(dot(rd, uSun), 0.0), 2.0) * hillSh(p.xz) * (1.0 - self) * (0.35 + 0.65 * (1.0 - abs(dot(Nm, rd)))) * glow;   // the low sun through the leaves: yellow-green, brightest at the rim, where the light has least crown to cross
      col += vec3(0.075, 0.1, 0.02) * (0.7 + 0.6 * nn) * sc * hillSh(p.xz) * (0.4 + 0.6 * sh) * (1.0 - self) * ao * (0.6 + 0.4 * max(dot(rd, uSun), 0.0)) * 0.06;   // the sun scattered on through the crown from its lit side: the shaded side is not black
      col += sc * sh * self * 0.012 * pow(max(dot(reflect(rd, N), uSun), 0.0), 24.0) * (kd > 1.5 && kd < 2.5 ? 2.0 : 1.0);          // the live oak's waxy leaves glint
    }
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else if (what == 3 || what == 4) {
    // ---- an aircraft: glossy white paint, carbon, the pilot in a helmet
    mat3 M = what == 3 ? uCraftM : M2; vec3 P = what == 3 ? uCraft.xyz : uCraft2.xyz; float pil = what == 3 ? 1.0 : 0.0;
    vec3 p = ro + rd * tHit, q = transpose(M) * (p - P); vec2 h = vec2(1.0, -1.0) * 0.5773; float e = 0.002;
    vec3 Nq = normalize(h.xyy * craftSD(q + h.xyy * e, pil) + h.yyx * craftSD(q + h.yyx * e, pil) + h.yxy * craftSD(q + h.yxy * e, pil) + h.xxx * craftSD(q + h.xxx * e, pil));
    craftSD(q, pil); float mt = gCm; vec3 N = M * Nq;
    // self-shadow: the pilot and the hoops over the tub
    vec3 ls = transpose(M) * uSun; float ss = 1.0, ts = 0.02;
    for (int i = 0; i < 20; i++) { float hh = craftSD(q + Nq * 0.004 + ls * ts, pil); ss = min(ss, 16.0 * hh / ts); if (ss < 0.02) break; ts += clamp(hh, 0.01, 0.12); if (ts > 2.5) break; }
    float sh = clamp(ss, 0.0, 1.0) * oakShadow(p, vec2(1e9)) * hillSh(p.xz) * craftShadow(p, what == 3 ? uCraft2.xyz : uCraft.xyz, what == 3 ? M2 : uCraftM, 1.0 - pil, what == 3 ? 0.0 : spin);
    float ao = clamp(0.5 + 0.5 * craftSD(q + Nq * 0.06, pil) / 0.06, 0.35, 1.0);
    vec3 alb = vec3(0.72), E = vec3(0.0); float rough = 0.2, spec = 1.0, refl = 0.14;
    if (mt < 1.5 && q.y < 0.4 + 0.06 * q.z) { alb = vec3(0.075, 0.078, 0.085); rough = 0.4; refl = 0.08; }   // the belly under the white panels
    if (mt > 1.5 && mt < 2.5) { alb = vec3(0.025, 0.026, 0.03); rough = 0.22; spec = 0.9; refl = 0.14; }   // the frame: glossy black, the sky along it
    else if (mt > 2.5 && mt < 3.5) { alb = vec3(0.16, 0.155, 0.14); rough = 0.75; spec = 0.15; refl = 0.0; }   // a flight jacket in a mid tone (the game's choice), so he reads against the black
    else if (mt > 3.5 && mt < 4.5) { bool vis = Nq.z > 0.25 && q.y < 1.16 && q.y > 1.0; alb = vis ? vec3(0.008) : vec3(0.03); rough = vis ? 0.05 : 0.18; refl = vis ? 0.5 : 0.22; }   // a black helmet
    else if (mt > 5.5 && mt < 6.5) { alb = vec3(0.035); rough = 0.85; spec = 0.1; refl = 0.0; }
    else if (mt > 6.5 && mt < 7.5) { alb = vec3(0.1); E = (q.x > 0.0 ? vec3(0.1, 1.0, 0.25) : vec3(1.0, 0.08, 0.05)) * SUN * 0.12; }
    else if (mt > 8.5) { alb = vec3(0.04); rough = 0.5; spec = 0.5; refl = 0.03; alb *= 1.0 + 0.5 * step(0.5, fract(atan(q.z, q.x) * 6.0)); }   // the motors, finned
    else if (mt > 7.5) { alb = vec3(0.35); rough = 0.35; spec = 0.8; refl = 0.2; }
    col = lit(alb, N, V, rough, spec, sh, ao);
    vec3 Rr = reflect(rd, N); float fr = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    col += envAt(Rr) * refl * mix(0.5, 1.0, fr) * ao + E;
    depth = what == 3 ? tHit * 0.001 : (tHit < 60.0 ? -tHit : tHit * 0.001);
  } else if (what == 5) {
    // ---- a cow
    vec4 C = uCow[idx], A = uCowA[idx]; vec3 p = ro + rd * tHit, q = hdFrame(p - C.xyz, C.w); vec2 h = vec2(1.0, -1.0) * 0.5773; float e = 0.01;
    vec3 Nq = normalize(h.xyy * cowSD(q + h.xyy * e, A) + h.yyx * cowSD(q + h.yyx * e, A) + h.yxy * cowSD(q + h.yxy * e, A) + h.xxx * cowSD(q + h.xxx * e, A)), N = hdFrame(Nq, C.w);
    bool here = A.w > 0.6; vec3 hp = vec3(0.0, mix(1.1, 0.32, A.z), mix(1.05, 1.0, A.z));
    vec3 alb = here ? vec3(0.2, 0.075, 0.035) : vec3(0.018);
    if (here && (length(q - hp - vec3(0.0, -0.06, 0.13)) < 0.3 || (q.y < 0.85 && q.y > 0.6 && abs(q.z) < 0.5))) alb = vec3(0.6, 0.58, 0.52);   // the Hereford's white face and belly
    float sh = oakShadow(p, vec2(1e9)) * hillSh(p.xz) * craftShadow(p, uCraft.xyz, uCraftM, 1.0, spin);
    col = lit(alb, N, V, 0.55, 0.3, sh, clamp(0.4 + q.y * 0.5, 0.4, 1.0));
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else if (what == 6) {
    // ---- the camp: two white trailers, a white van, a grey pickup
    vec4 K = uCamp[idx]; vec3 p = ro + rd * tHit, q = hdFrame(p - K.xyz, K.w); vec2 h = vec2(1.0, -1.0) * 0.5773; float e = 0.01;
    vec3 Nq = normalize(h.xyy * campSD(q + h.xyy * e, idx) + h.yyx * campSD(q + h.yyx * e, idx) + h.yxy * campSD(q + h.yxy * e, idx) + h.xxx * campSD(q + h.xxx * e, idx)), N = hdFrame(Nq, K.w);
    campSD(q, idx);
    vec3 alb = idx == 3 ? vec3(0.18, 0.19, 0.2) : vec3(0.7, 0.7, 0.68); float rough = 0.35, refl = 0.08;
    if (idx < 2 && q.y > 1.0 && q.y < 1.12) alb = vec3(0.08, 0.09, 0.1);                                     // a stripe along the side
    if (idx < 2 && abs(q.x) > 1.1 && abs(q.z - 2.4) < 0.45 && q.y > 0.7 && q.y < 2.9) alb *= 0.8;            // the door
    bool glass = (idx == 2 && q.y > 1.55 && q.y < 2.15 && (q.z > 0.9 || abs(q.x) > 0.95)) || (idx == 3 && q.y > 1.6 && q.y < 1.95 && q.z > 0.1);
    if (glass) { alb = vec3(0.02); rough = 0.05; refl = 0.6; }
    if (gKm > 0.5) { alb = vec3(0.02); rough = 0.9; refl = 0.0; }
    float sh = oakShadow(p, vec2(1e9)) * hillSh(p.xz) * thingShadow(p + N * 0.05, 0.0);
    col = lit(alb, N, V, rough, 0.6, sh, clamp(0.45 + q.y * 0.3, 0.45, 1.0));
    col += envAt(reflect(rd, N)) * refl * (0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0));
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else if (what == 7) {
    // ---- the tank: corrugated galvanised steel
    vec3 p = ro + rd * tHit, q = p - uTank.xyz; vec2 h = vec2(1.0, -1.0) * 0.5773; float e = 0.01;
    vec3 N = normalize(h.xyy * tankSD(q + h.xyy * e) + h.yyx * tankSD(q + h.yyx * e) + h.yxy * tankSD(q + h.yxy * e) + h.xxx * tankSD(q + h.xxx * e));
    if (q.y < 4.15) { float a = atan(q.z, q.x); N = normalize(N + vec3(-sin(a), 0.0, cos(a)) * sin(q.y * 18.0) * 0.25); }
    vec3 alb = vec3(0.42, 0.43, 0.42) * (0.8 + 0.4 * n2(q.xz / 3.0 + q.y * 0.2)) * mix(1.0, 0.7, smoothstep(0.8, 0.0, q.y));
    col = lit(alb, N, V, 0.4, 0.9, oakShadow(p, vec2(1e9)) * hillSh(p.xz), 0.9) + envAt(reflect(rd, N)) * 0.12;
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else if (what == 10) {
    // ---- a hay bale: straw rolled tight, its ends a spiral, the round face held in a pale net
    vec4 B = uBale[idx]; vec3 p = ro + rd * tHit, q = hdFrame(p - B.xyz, B.w), N = hdFrame(baleN, B.w);   // (the frame is its own inverse)
    float fib = n2(vec2(q.z * 3.0, atan(q.y - BALE_Y, q.x) * 9.0)); vec3 alb;
    if (abs(baleN.z) > 0.5) { vec2 e = q.xy - vec2(0.0, BALE_Y); float r = length(e), sp = fract(r * 13.0 + atan(e.y, e.x) / 6.2832);
      alb = vec3(0.5, 0.42, 0.24) * (0.7 + 0.35 * smoothstep(0.2, 0.6, sp) + 0.2 * n2(e * 4.0)) * mix(0.6, 1.0, smoothstep(0.05, 0.3, r)); }
    else { alb = vec3(0.52, 0.44, 0.26) * (0.78 + 0.4 * fib); float net = smoothstep(0.9, 1.0, abs(sin(q.z * 26.0))) * 0.5 + smoothstep(0.92, 1.0, abs(sin(atan(q.y - BALE_Y, q.x) * 40.0 + q.z * 6.0))) * 0.3;
      alb = mix(alb, vec3(0.62, 0.62, 0.58), net); alb *= mix(0.55, 1.0, smoothstep(0.0, 0.35, q.y)); }
    col = lit(alb, N, V, 0.85, 0.15, oakShadow(p, vec2(1e9)) * hillSh(p.xz) * craftShadow(p, uCraft.xyz, uCraftM, 1.0, spin), 0.9);
    col += alb * sunCol() * 0.12 * pow(max(dot(rd, uSun), 0.0), 3.0) * (1.0 - abs(dot(N, V)));   // stray straws lit through at the edge
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else if (what == 11) {
    // ---- the windsock: a galvanised pole, the sock in orange and white bands, glowing with the sun behind it
    vec3 p = ro + rd * tHit, top = uSock.xyz + vec3(0.0, uSock.w, 0.0), N, alb; float rough = 0.35, spec = 0.8;
    if (idx == 1) { N = normalize(vec3(p.x - uSock.x, 0.0, p.z - uSock.z)); alb = vec3(0.45); }
    else { vec3 sd = sockDir(), q = p - top; vec2 h = vec2(1.0, -1.0) * 0.5773; float e = 0.01;
      N = normalize(h.xyy * sockSD(q + h.xyy * e, sd) + h.yyx * sockSD(q + h.yyx * e, sd) + h.yxy * sockSD(q + h.yxy * e, sd) + h.xxx * sockSD(q + h.xxx * e, sd));
      alb = step(0.5, fract(dot(q, sd) / 0.3)) > 0.5 ? vec3(0.85, 0.28, 0.03) : vec3(0.78); rough = 0.8; spec = 0.2; }
    float sh = oakShadow(p, vec2(1e9)) * hillSh(p.xz);
    col = lit(alb, N, V, rough, spec, sh, 0.9);
    if (idx == 0) col += alb * sunCol() * sh * 0.2 * pow(max(dot(rd, uSun), 0.0), 2.0);
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else if (what == 8) {
    // ---- the present: red, a gold ribbon round it both ways
    vec3 p = ro + rd * tHit, q = p - uEgg.xyz; vec2 h = vec2(1.0, -1.0) * 0.5773; float e = 0.004;
    vec3 N = normalize(h.xyy * presentSD(q + h.xyy * e) + h.yyx * presentSD(q + h.yyx * e) + h.yxy * presentSD(q + h.yxy * e) + h.xxx * presentSD(q + h.xxx * e));
    bool rib = abs(q.x) < 0.05 || abs(q.z) < 0.05;
    col = lit(rib ? vec3(0.8, 0.55, 0.15) : vec3(0.55, 0.02, 0.025), N, V, rib ? 0.25 : 0.5, rib ? 1.0 : 0.3, oakShadow(p, vec2(1e9)), 0.85);
    col += vec3(1.0, 0.75, 0.3) * SUN * 0.02 * (0.5 + 0.5 * sin(uMatK.w * 4.0)) * float(rib);
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else if (what == 9) {
    // ---- a marker balloon: glossy orange, green once its gate is passed
    vec4 G = uGate[idx / 2], Hh = uGateH[idx / 2], Y = uGateY[idx / 2]; float sd = idx % 2 == 0 ? -1.0 : 1.0;
    vec2 c = G.xy + vec2(cos(G.z), sin(G.z)) * G.w * sd; vec3 bc = balloonC(G, Hh, Y, c, sd < 0.0 ? Y.x : Y.y, sd, idx / 2);
    vec3 p = ro + rd * tHit, N = normalize(p - bc);
    vec3 alb = Hh.w > 1.5 ? vec3(0.12, 0.5, 0.15) : vec3(0.9, 0.3, 0.03);
    col = lit(alb, N, V, 0.15, 1.0, 1.0, 1.0) + envAt(reflect(rd, N)) * 0.08;
    col += alb * sunCol() * 0.15 * pow(max(dot(rd, uSun), 0.0), 3.0);   // the sun through the latex
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else {
    // ---- a flag: orange on the next gate, green once passed, white ahead
    vec4 G = uGate[idx / 2], Hh = uGateH[idx / 2]; vec2 fw = vec2(sin(G.z), -cos(G.z));
    vec3 p = ro + rd * tHit; float u = length(p.xz - (G.xy + vec2(cos(G.z), sin(G.z)) * G.w * (idx % 2 == 0 ? -1.0 : 1.0)));
    float wave = sin(u * 4.5 - T * 9.0 + float(idx)) * u * 0.35;
    vec3 N = normalize(vec3(fw.x, 0.0, fw.y) + vec3(cos(G.z), 0.0, sin(G.z)) * wave); if (dot(N, rd) > 0.0) N = -N;
    vec3 alb = Hh.w > 1.5 ? vec3(0.12, 0.45, 0.14) : Hh.w > 0.5 ? vec3(0.95, 0.35, 0.03) : vec3(0.75);
    col = lit(alb, N, V, 0.6, 0.2, 1.0, 1.0) + alb * sunCol() * 0.1 * max(dot(rd, uSun), 0.0);   // the cloth lets a little sun through
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  }
  // ---- thin things over the picture: the fence, the power line, the gates' poles, tape and tethers, the next gate's frame
  vec3 L0 = sunCol(); vec3 amb = skyAmb(vec3(0.0, 1.0, 0.0));
  // the fence: steel posts every 3 m (a wooden one every 30), four strands of wire
  for (int j = 0; j < 4; j++) { vec2 a = uFence[j].xy, b = uFence[j + 1].xy, e = b - a; float len = length(e); e /= len; vec2 nv = vec2(-e.y, e.x);
    float dn = dot(rd.xz, nv); if (abs(dn) < 1e-4) continue;
    float tw = dot(a - ro.xz, nv) / dn; if (tw <= 0.0 || tw > tHit) continue;
    vec3 pw = ro + rd * tw; float u = dot(pw.xz - a, e); if (u < 0.0 || u > len) continue;
    float gy = groundH(pw.xz), y = pw.y - gy, pxw = tw * foot;
    if (y < -0.1 || y > 1.6) continue;
    float pi = floor(u / 3.0 + 0.5), du = abs(u - pi * 3.0), wood = step(abs(mod(pi, 10.0)), 0.5), pr = mix(0.035, 0.07, wood), ph = mix(1.25, 1.45, wood);
    float cp = clamp((pr + 0.5 * pxw - du) / pxw, 0.0, 1.0) * min(1.0, 2.0 * pr / pxw) * step(y, ph);
    float cw = 0.0; for (int s = 0; s < 4; s++) cw = max(cw, lineCov(y - 0.32 - 0.29 * float(s), 0.004, pxw));
    vec3 pc2 = lit(mix(vec3(0.05, 0.07, 0.05), vec3(0.3, 0.26, 0.2), wood), normalize(vec3(-rd.x, 0.0, -rd.z)), V, 0.6, 0.3, 1.0, 1.0);
    col = mix(col, pc2, cp); col = mix(col, L0 * 0.02 + amb * 0.08, cw * (1.0 - cp) * 0.9);
    if (cp > 0.5 && tw < 60.0) depth = -tw; }
  // the power line: wooden poles with a crossarm, three wires sagging between them that catch the sun
  { float best = tHit; vec3 pcol = vec3(0.0); float pcov = 0.0;
    for (int i = 0; i < 28; i++) { vec4 P = uPole[i]; if (P.w < 0.5) break;
      { vec2 oc = P.xz - ro.xz; float a2 = dot(rd.xz, rd.xz), tp = a2 > 1e-6 ? max(dot(oc, rd.xz) / a2, 0.0) : 0.0;   // the ray passes this pole and its crossarm by more than 1.4 m in plan
        if (length(oc - rd.xz * tp) > 1.4 + tp * foot * 2.0) continue; }
      vec3 Np; float cv; float t = poleHit(ro, rd, P.xz, 0.14, P.y - 0.5, P.y + WTOP + 0.35, foot, Np, cv);
      if (t < best) { best = t; pcov = cv; vec3 alb = vec3(0.2, 0.15, 0.11) * (0.8 + 0.4 * n2(vec2(atan(Np.z, Np.x) * 2.0, (ro.y + rd.y * t) * 0.5))); pcol = lit(alb, Np, V, 0.85, 0.05, 1.0, 1.0); }
      // the crossarm, square to the line
      vec4 Q = i > 0 ? uPole[i - 1] : uPole[i + 1]; vec2 ln = normalize(i > 0 ? P.xz - Q.xz : Q.xz - P.xz), ax = vec2(-ln.y, ln.x);
      vec3 o = ro - vec3(P.x, P.y + WTOP - 0.25, P.z); vec3 ol = vec3(dot(o.xz, ax), o.y, dot(o.xz, ln)), dl = vec3(dot(rd.xz, ax), rd.y, dot(rd.xz, ln));
      vec3 hb = vec3(1.25, 0.06, 0.06), iv = 1.0 / (dl + 1e-6), t0 = (-hb - ol) * iv, t1b = (hb - ol) * iv, tl = min(t0, t1b), th = max(t0, t1b);
      float ta = max(max(tl.x, tl.y), tl.z), tb = min(min(th.x, th.y), th.z);
      if (ta < tb && ta > 0.0 && ta < best) { best = ta; pcov = 1.0; vec3 nb = -sign(dl) * step(tl.yzx, tl.xyz) * step(tl.zxy, tl.xyz); vec3 Nw = vec3(nb.x * ax.x + nb.z * ln.x, nb.y, nb.x * ax.y + nb.z * ln.y); pcol = lit(vec3(0.18, 0.14, 0.1), Nw, V, 0.85, 0.05, 1.0, 1.0); } }
    if (best < tHit) { col = mix(col, pcol, pcov); if (pcov > 0.5) depth = best < 60.0 ? -best : best * 0.001; }
    // the wires
    for (int i = 0; i < 27; i++) { vec4 A = uPole[i], B = uPole[i + 1]; if (B.w < 0.5) break;
      vec2 e = B.xz - A.xz; float l2 = dot(e, e); vec2 nv = vec2(-e.y, e.x) * inversesqrt(l2);
      float dn = dot(rd.xz, nv); if (abs(dn) < 1e-4) continue;
      { float tc = dot((A.xz + B.xz) * 0.5 - ro.xz, nv) / dn; if (tc <= 0.0 || tc > tHit + 80.0) continue; vec2 pc = ro.xz + rd.xz * tc - (A.xz + B.xz) * 0.5; float mg = 0.5 * sqrt(l2) + WSPR * abs(dot(rd.xz, e)) * inversesqrt(l2) / abs(dn) + 2.0; if (dot(pc, pc) > mg * mg) continue; }   // the ray crosses this span's line away from the span
      // where the course crosses: orange marker balls, 0.6 m across, three to the span on the middle wire
      if (A.w > 1.5) for (int mk = 1; mk < 4; mk++) { float u = float(mk) * 0.25; vec2 mxz = mix(A.xz, B.xz, u); vec3 c = vec3(mxz.x, mix(A.y, B.y, u) + WTOP - WSAG * 4.0 * u * (1.0 - u), mxz.y) - ro;
        float tc = dot(c, rd); if (tc <= 0.0 || tc > tHit) continue; float dd = length(c - rd * tc), pw = tc * foot, rr = max(0.3, pw * 1.25 * smoothstep(320.0, 250.0, tc) + pw * 0.4), cv = smoothstep(rr + pw * 0.5, rr - pw * 0.5, dd);   // never under 2.5 px across out to 250 m
        if (cv <= 0.0) continue; vec3 Nb = normalize(rd * (tc - sqrt(max(rr * rr - dd * dd, 0.0))) - c);
        col = mix(col, lit(vec3(0.85, 0.3, 0.04), Nb, V, 0.35, 0.35, 1.0, 1.0), cv); if (cv > 0.5) { tHit = tc; depth = tc < 60.0 ? -tc : tc * 0.001; } }
      for (int s = 0; s < 3; s++) { float off = (float(s) - 1.0) * WSPR; vec2 a = A.xz + nv * off;
        float tw = dot(a - ro.xz, nv) / dn; if (tw <= 0.0 || tw > tHit) continue;
        vec3 pw = ro + rd * tw; float u = dot(pw.xz - a, e) / l2; if (u < 0.0 || u > 1.0) continue;
        float y = mix(A.y, B.y, u) + WTOP - WSAG * 4.0 * u * (1.0 - u), cv = lineCov(pw.y - y, 0.03, tw * foot);
        cv = max(cv, clamp(1.0 - abs(pw.y - y) / max(tw * foot * 1.6, 0.06), 0.0, 1.0) * 0.7 * smoothstep(220.0, 140.0, tw));   // never fainter than this out to 200 m: they are the danger
        if (cv <= 0.0) continue;
        vec3 ax3 = normalize(vec3(e.x, (B.y - A.y) - WSAG * 4.0 * (1.0 - 2.0 * u), e.y)), Hw = normalize(uSun - rd);
        vec3 wc = L0 * 0.03 + amb * 0.12 + L0 * 0.06 * exp(-sq(dot(ax3, Hw)) * 4000.0);   // dark, with a short spark that slides along it where it faces the sun
        col = mix(col, wc, cv); } } }
  // the gates: white poles with their band marked, the tape to fly under, the balloons' tethers; the next one's frame
  for (int i = 0; i < 8; i++) { vec4 G = uGate[i], Hh = uGateH[i], Y = uGateY[i]; if (Hh.w > 8.0) break;
    vec2 ac = vec2(cos(G.z), sin(G.z)), fw = vec2(sin(G.z), -cos(G.z));
    for (int j = 0; j < 2; j++) { float sd = j == 0 ? -1.0 : 1.0; vec2 c = G.xy + ac * G.w * sd; float gy = j == 0 ? Y.x : Y.y;
      float top = Hh.z > 1.5 ? 0.5 * (Hh.x + Hh.y) - 1.2 : Hh.z > 0.5 ? Hh.y : Hh.y + 1.5;
      vec3 Np; float cv; float t = poleHit(ro, rd, c, Hh.z > 1.5 ? 0.006 : 0.06, gy - 0.2, gy + top, foot, Np, cv);
      if (t < tHit) { float y = ro.y + rd.y * t - gy; vec3 alb = vec3(0.8);
        if (Hh.z < 1.5 && Hh.w > 0.5 && Hh.w < 1.5 && y > Hh.x && y < Hh.y) alb = vec3(0.15, 0.85, 0.3);          // the band, on the next gate
        else if (Hh.z < 1.5 && step(0.5, fract(y / 0.5)) > 0.5) alb = vec3(0.75, 0.05, 0.04);                     // red and white in half metres
        if (Hh.z > 1.5) alb = vec3(0.5);
        col = mix(col, lit(alb, Np, V, 0.4, 0.4, 1.0, 1.0), cv); if (cv > 0.5) depth = t < 60.0 ? -t : t * 0.001; } }
    if (Hh.z > 0.5 && Hh.z < 1.5) {   // the tape across at the top of the band, red and white, sagging and fluttering
      float dn = dot(rd.xz, fw); if (abs(dn) > 1e-4) { float tw = dot(G.xy - ro.xz, fw) / dn; if (tw > 0.0 && tw < tHit) {
        vec3 pw = ro + rd * tw; float u = dot(pw.xz - G.xy, ac) / G.w; if (abs(u) < 1.0) {
          float whip = Y.w < 8.0 ? 0.22 * exp(-Y.w * 2.5) * sin(Y.w * 12.0 - abs(u) * 4.5) : 0.0;   // whipped by the downwash as it goes under
          float y = mix(Y.x, Y.y, u * 0.5 + 0.5) + Hh.y - 0.25 * (1.0 - u * u) + (0.05 * sin(T * 6.0 + u * 9.0) + whip) * (1.0 - u * u), cv = lineCov(pw.y - y, 0.05, tw * foot);
          vec3 alb = step(0.5, fract(u * G.w / 0.6)) > 0.5 ? vec3(0.8) : vec3(0.75, 0.04, 0.03);
          col = mix(col, lit(alb, vec3(fw.x, 0.3, fw.y) * sign(-dn), V, 0.4, 0.5, 1.0, 1.0), cv); } } } }
    if (Hh.w > 0.5 && Hh.w < 1.5) {   // the next gate's frame: the gap and its band, a faint orange outline, a fainter fill
      float dn = dot(rd.xz, fw); if (abs(dn) > 1e-4) { float tw = dot(G.xy - ro.xz, fw) / dn; if (tw > 0.0 && tw < tHit) {
        vec3 pw = ro + rd * tw; float u = dot(pw.xz - G.xy, ac), y = pw.y - Y.z, pxw = tw * foot * 1.5;
        float inside = step(abs(u), G.w) * step(Hh.x, y) * step(y, Hh.y);
        float edge = min(min(abs(abs(u) - G.w), abs(y - Hh.x)), abs(y - Hh.y)), rim = smoothstep(pxw + 0.08, 0.08, edge) * step(abs(u), G.w + 0.1) * step(Hh.x - 0.1, y) * step(y, Hh.y + 0.1);
        float scan = 0.5 + 0.5 * sin(y * 6.0 - T * 4.0);
        col += vec3(1.0, 0.45, 0.06) * SUN * (0.18 * rim * min(1.0 + tw / 80.0, 2.5) + 0.006 * inside * (0.5 + scan)) * smoothstep(3.0, 12.0, tw); } } } }   // the rim brighter far off, so the next gate shows from across the field
  // ---- the drop line: from the skids to the ground under them, ticked every metre, so the height over the grass reads at a glance
  if (uNav.w > 0.0) { vec3 Np; float cv, gy = uCraft.y - uNav.w; float t = poleHit(ro, rd, uCraft.xz, 0.012, gy, uCraft.y - 0.05, foot, Np, cv);
    if (t < tHit) { float y = ro.y + rd.y * t - gy, tick = smoothstep(0.07, 0.03, abs(fract(y + 0.5) - 0.5)) * step(0.5, y);
      col = mix(col, mix(vec3(0.9) * SUN * 0.03, vec3(1.0, 0.5, 0.12) * SUN * 0.06, tick), cv * (0.55 + 0.45 * tick) * smoothstep(30.0, 15.0, uNav.w)); } }
  // ---- the downwash's dust: lifted from under the aircraft and blown out along the ground, rolling
  if (uDust.w > 0.01) { vec3 c = uDust.xyz; float R = 20.0;
    vec2 b = sphere(ro, rd, c, R); float tA = max(b.x, 0.0), tB = min(b.y, tHit);
    if (b.y > 0.0 && tB > tA) { float dt = (tB - tA) / 10.0, Tr = 1.0; vec3 S = vec3(0.0);
      vec3 Ld = L0 * 0.25 * (0.4 + 0.6 * hg(dot(rd, uSun), 0.72)) + amb * 0.5;   // lit through from behind by the low sun
      for (int i = 0; i < 10; i++) { vec3 p = ro + rd * (tA + (float(i) + jw) * dt), q = p - c; float d = length(q.xz), y = q.y - (groundH(p.xz) - c.y);
        vec2 out2 = q.xz / max(d, 0.3);
        float rho = uDust.w * exp(-y / (0.6 + 0.12 * d)) * smoothstep(0.5, 2.5, d) * exp(-d / 6.5) * smoothstep(0.35, 0.7, textureLod(uN3, vec3(p.x - out2.x * T * 5.0, y * 1.5 - T * 0.8, p.z - out2.y * T * 5.0) / 6.0, 0.0).r);
        float a = 1.0 - exp(-rho * 0.6 * dt); S += Tr * a * vec3(0.62, 0.52, 0.38) * Ld; Tr *= 1.0 - a; }
      col = col * Tr + S; } }
  // ---- the present's glint: a flash of sun off its ribbon every few seconds, seen from up high if nothing is in the way
  if (uEgg.w > 0.5 && ro.y - uEgg.y > 12.0) { vec3 e = uEgg.xyz + vec3(0.0, 0.5, 0.0) - ro; float de = length(e), ca = dot(rd, e / de);
    if (tHit > de - 1.0 && ca > 0.99) { vec3 dd = rd - e / de; float dx = abs(dot(dd, uCamM[0])) / foot, dy = abs(dot(dd, uCamM[1])) / foot, ph = fract(T / 3.0), fl = smoothstep(0.0, 0.04, ph) * smoothstep(0.22, 0.06, ph);
      float star = exp(-(dx * dx + dy * dy) / 6.0) + 0.5 * (exp(-dy * 0.9 - dx / 16.0) + exp(-dx * 0.9 - dy / 16.0));   // a point, and four rays
      col += vec3(1.0, 0.85, 0.55) * SUN * 0.09 * fl * star * smoothstep(12.0, 20.0, ro.y - uEgg.y); } }
  // ---- the props: spinning discs over everything behind them
  { gPropT = 1e9; vec3 Lp = L0 * 0.4 + amb * 1.2;
    vec4 pp = props(ro, rd, uCraft.xyz, uCraftM, uCraft.w, spin, tHit, Lp); col = col * (1.0 - pp.a) + pp.rgb; if (pp.a > 0.4) depth = gPropT * 0.001;
    pp = props(ro, rd, uCraft2.xyz, M2, 0.3, 0.0, tHit, Lp); col = col * (1.0 - pp.a) + pp.rgb; }
  // ---- the air between: the sky's light and the far haze
  float tKm = min(tHit, 3e6) * 0.001;
  float mu = max(dot(rd, uSun), 0.0);
  if (tHit > 1e8) { vec3 L, Tr; scatter(vec3(0.0), rd, 60.0, jit2, uAtmN, L, Tr);
    if (!(L.r + L.g + L.b < 1e6 && Tr.r + Tr.g + Tr.b < 4.0)) { L = vec3(0.0); Tr = vec3(1.0); }
    col = col * Tr + L * 0.6;
    col += sunCol() * (pow(mu, 8.0) * 0.01 + pow(mu, 90.0) * 0.08) * vec3(1.0, 0.86, 0.66);   // the glare round the low sun
    // the cloud layer: lit gold and pink on the side towards the sun, grey-blue underneath away from it
    if (rd.y > 0.0) { float tc = (CLH - ro.y) / rd.y; vec2 w = cloudW(ro.xz + rd.xz * tc);
      float fpc = tc * foot / max(rd.y, 0.05), cu = cumulus(w, fpc), ci = cirrus(w, fpc) * (1.0 - cu), a = (cu * 0.85 + ci * 0.45) * smoothstep(0.0, 0.08, rd.y) * exp(-tc / 60000.0);
      vec3 cc = sunCol() * vec3(1.0, 0.8, 0.68) * (0.035 + 0.2 * pow(mu, 4.0)) * (1.0 - 0.45 * cu * smoothstep(0.5, 1.0, n2f(w / 3000.0, fpc / 3000.0 * 512.0))) + skyAmb(vec3(0.0, -1.0, 0.0)) * 0.9 + skyAmb(vec3(0.0, 1.0, 0.0)) * 0.25;
      col = mix(col, cc, a); } }
  else {
    // a haze that lies in the valley (thickest on its floor, thinning 60 m up), warm in the low sun; and a long one over the
    // far ranges, peach towards the sun and blue-grey away from it, that sets the ridges one behind another
    float H = 60.0, y0 = uOakK.x + 6.0, ry = abs(rd.y) < 1e-3 ? 1e-3 : rd.y, t = min(tHit, 40000.0), low = ro.y - groundH(ro.xz) < 5.0 ? 0.5 : 1.0;
    float odV = 3.2e-4 * low * H * exp(-(ro.y - y0) / H) * (1.0 - exp(-ry * t / H)) / ry, odF = t / 26000.0 + max(t - 1000.0, 0.0) / 9000.0;
    vec3 hc = skyAt(vec3(0.0, 1.0, 0.0), normalize(vec3(rd.x, max(rd.y, 0.0) * 0.15 + 0.012, rd.z))) * vec3(1.06, 0.98, 0.86);
    float tw = dot(normalize(rd.xz + 1e-5), normalize(uSun.xz)) * 0.5 + 0.5;
    vec3 hF = hc * mix(vec3(0.86, 0.94, 1.08), vec3(1.2, 0.96, 0.76), tw * tw) + sunCol() * 0.1 * pow(mu, 6.0);
    vec3 hV = hc * vec3(1.25, 0.98, 0.7) + sunCol() * 0.06 * pow(mu, 4.0);
    col = mix(hF, col, exp(-odF)); col = mix(hV, col, max(exp(-odV), 0.5));
    // into the sun, low down: shafts of light in the haze through the gaps in the oaks (the canopy over the ground, read
    // where the sun's ray through each point crosses the crowns' height)
    if (mu > 0.3 && ro.y - groundH(ro.xz) < 40.0) { float tm = min(t, 60.0), lit = 0.0;
      for (int i = 0; i < 6; i++) { vec3 x = ro + rd * ((float(i) + jit) / 6.0 * tm); float agl = x.y - groundH(x.xz);
        vec2 xs = x.xz + uSun.xz * max(7.0 - agl, 0.0) / uSun.y; lit += (1.0 - smoothstep(0.15, 0.7, auxAt(xs).z)) * hillSh(xs); }
      float g = 0.6, ph = (1.0 - g * g) / (12.566 * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
      col += sunCol() * vec3(1.0, 0.86, 0.62) * 9e-4 * ph * lit / 6.0 * tm * smoothstep(0.3, 0.6, mu); } }
  o = vec4(min(col, vec3(30000.0)), depth);
}`;

/** The level's fragment shader: the SCENE program's library with this main(). */
export const HOVER = SCENE.replace(/void main\(\)\{[\s\S]*$/, HOVER_CODE + HOVER_MAIN);

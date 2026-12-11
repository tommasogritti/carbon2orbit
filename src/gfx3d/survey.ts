// "Go Find the Launch Site" in XG (scenes/Survey.ts): the real southern tip of the Māhia Peninsula, ridden over on a trail bike.
// The ground is the LINZ 8 m elevation model (src/survey/land.ts lays it out as textures); this program marches it and dresses
// it as the photographs show the place: summer-dry sheep pasture terraced by stock, mānuka in the gullies, pale papa (mudstone)
// cliffs in tilted beds, a dark wave-cut platform with surf over turquoise shallows, and the Pacific on three sides.
// The sky, the cloud and the open sea are the shared library's (shaders.ts); so are the pad and the rocket of the last shot.
// World: metres, x east, y up, z south, the origin at sea level under where the pad was later built.
import { SCENE } from './shaders';
import { RIDER } from './surveyRider';
import { PROPS } from './surveyProps';

const SURVEY_CODE = /* glsl */ `
uniform sampler2D uLandT, uFarT;
uniform sampler2D uSunT;  // how high the land stands toward the sun from each place (SURVEY_SUN, worked out once for the sun's bearing)
uniform sampler2D uSeaT;  // how open the water is to the swell at each place of the land's table, and the shore beside it (survey/land.ts: swell)
uniform float uShade;     // 1 while the sun is on the bearing uSunT was worked out for
uniform vec4 uLandB;      // the land's square: x0, z0, 1 / size, size
uniform vec4 uFarB;       // the far country's square: the same
uniform vec4 uLandK;      // the highest ground in the square (m), the highest anywhere, the picture's quality 0..1, the wind 0..1
uniform vec4 uBike;       // the bike: the middle of its wheelbase on the ground (x, y, z), its heading (rad from north, clockwise)
uniform vec4 uBikeK;      // lean (rad, + to the right), pitch (rad, + nose up), how far the wheels have turned (rad), steering (rad)
uniform vec4 uRide;       // the rider: 1 on the bike, 2 thrown from it (uFall), 0 not shown; standing on the pegs 0..1; dust behind the wheel 0..1; the bike's speed (m/s)
uniform vec4 uFall;       // the rider thrown in a spill: his middle (x, y, z), and the way he faces (rad from north, clockwise). On the bike: how far its springs are down (m), how far he crouches 0..1, how far he is stretched out behind it 0..1, 0
uniform vec4 uFallK;      // and how far he has turned head over heels and rolled about his length (rad), how far his arms and legs have waved (rad), how far he has come to rest 0..1
uniform float uClodN;     // how many of the two lists below are in the air
uniform vec4 uClod[64];   // what the back tyre throws up (survey/thrown.ts): each one's place (x, y, z) and size (m)
uniform vec4 uClodV[64];  // and from there to its other end (x, y, z), and what it is: 0.. turf, 1.. earth, 2.. stone, 3.. sand, 4.. a blade of grass, 5.. a puff of dust, 6.. a clump of spray (the fraction is its own shade, or what is left of a puff)
uniform vec4 uClodB;      // a ball that holds them all: its middle and its size (0: there are none)
uniform vec4 uTyre;       // where the tyres meet the ground: the back one (x, z), the front one (x, z); x > 1e5: that one is off the ground
uniform sampler2D uTrackT;   // the marks the tyres have left (survey/track.ts): how hard the ground was pressed; the cosine and sine of how far along its track the tyre was; how far the turf was torn
uniform vec4 uTrackB;     // the square of ground the marks are kept for, which wraps: 1 / its side (per m), its middle (x, z), half its side (m)
uniform vec4 uMarks[7];   // survey marks: x, y (the ground), z, and 0 waiting, 1 found, 2 the stake, 3 the tripod at the site (x > 1e5: none)
uniform sampler2D uStockT;  // the stock, sheep and cattle, and how each holds herself (survey/stockPose.ts): a column to each, a group together. Its rows: 0 the ball that holds her (its middle x, y, z and its size, m); 1 her size (m to a unit of the shapes below),
//                             her kind (0 a sheep, 1 an Angus, 2 a black baldy, 3 a Hereford), a number of her own, how far she is down (1 lying); 2 the ground under her (m), how it rises ahead of her, how her body rides and tips as she goes;
//                             3 where she stands (x, z) and the way she faces (cos, sin); 4 to 7 her legs, the left fore and hind and then the right; 8 to 10 her neck and head. (A texture: as uniforms they would be more than some phones allow.)
uniform vec4 uCrabG;        // the crabs on the shore, in the rows after the stock's (survey/crabs.ts): a ring that holds them (its middle x, z and its size, m; 0: none), and how many
uniform sampler2D uPrintT;   // the prints the crabs have left in the sand (survey/prints.ts): its height (0.5 level, 12.75 mm from nought to one), and how trodden it is
uniform vec4 uPrintB;       // the square of ground they are kept for, which wraps: 1 / its side (per m), its middle (x, z), half its side (m); all nought: no print
uniform vec4 uStockG[4];    // their groups, the nearest first: a ring on the ground that holds one (its middle x, z and its size, m; 0: no more of them), and its columns in the texture: from + to / 100
uniform vec4 uBird[5];    // the birds (src/survey/birds.ts): x, y, z, heading
uniform vec4 uBirdK[5];   // and how each flies: 1 a gull, 2 a harrier (0 none), the beat of its wings, its bank, how much it glides
uniform vec4 uPadW;       // the flash-forward's pad: its deck (x, y, z) and heading; x > 1e5 until it stands
uniform vec4 uVeh;        // the rocket: its origin (the middle of stage one) in the world; w 1 when shown
uniform vec4 uSky;        // cirrus 0..1, sun shafts 0..1, stars 0..1, how far the night sky has turned (rad)
uniform vec4 uStar;       // the Humanity Star on the shore (an easter egg): its middle (x, y, z), how much of it is in sight from the eye 0..1 (for its spark); x > 1e5: none
uniform vec4 uWake[24];   // rings on the water where the tyres went through it: where (x, z), when (on uTime's clock), how hard (0: none)
uniform vec4 uWakeB;      // a circle that holds them all (x, z, radius; 0: none)
uniform vec4 uBox;        // the old shipping container: the middle of its floor (x, y, z) and its heading; x > 1e5: none

#ifndef TAU
#define TAU 6.2831853
#endif
float n2(vec2 p){ return textureLod(uN2, p, 0.0).r; }
float n2g(vec2 p){ return textureLod(uN2, p, 0.0).g; }
float sq(float x){ return x * x; }
float lumi(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float sdCap(vec3 p, vec3 a, vec3 b, float r){ return sdSeg(p, a, b) - r; }
float sdTorX(vec3 p, float R, float r){ return length(vec2(length(p.yz) - R, p.x)) - r; }

// ---------------------------------------------------------------- the land
/** How sandy the shore is at a place hh over the sea, 0 the bare platform .. 1 sand: drifts between the beds, and wider towards the back of the beach. The crabs read the same (survey/shore.ts: sandK). */
float sandK(vec2 xz, float hh){ return smoothstep(0.5, 0.545, 0.62 * n2(xz / 330.0 + 0.2) + 0.38 * n2g(xz / 90.0 + 0.6) + 0.07 * smoothstep(0.25, 1.4, hh)); }
vec2 landUV(vec2 xz){ return (xz - uLandB.xy) * uLandB.z; }
/** 1 well inside the land's square, falling to 0 at its edge, where the far country takes over. */
float inLand(vec2 xz){ vec2 u = landUV(xz), e = min(u, 1.0 - u); return smoothstep(0.0, 0.04, min(e.x, e.y)); }
vec4 landAt(vec2 xz){ return textureLod(uLandT, landUV(xz), 0.0); }   // height (the sea bed below zero), distance to the coast (+ inland), what grows (m; below zero, how deep a cliff was cut), how wet the ground lies 0..1 (below zero, how bare a hump's crest is worn)
float farH(vec2 xz){ return textureLod(uFarT, (xz - uFarB.xy) * uFarB.z, 0.0).r; }
/** How open the water is to the swell at a place, 0..1, and the sand beside it (survey/land.ts: swell); beyond the land's square, the open sea. */
float openAt(vec2 xz){ float k = inLand(xz); return k > 0.0 ? mix(1.0, textureLod(uSeaT, landUV(xz), 0.0).r, k) : 1.0; }
/** How far the planet's curve has dropped the ground at a place, seen from the camera. */
float drop(vec2 xz){ vec2 d = xz - uCam.xz; return dot(d, d) * 7.86e-8; }
/** The flash-forward's earthworks: the ground levelled round the pad. */
float level(vec2 xz, float h){ if (uPadW.x > 1e5) return h; vec2 q = rot(uPadW.w) * (xz - uPadW.xz) + vec2(30.0, 6.0); return mix(uPadW.y, h, smoothstep(0.75, 1.25, length(q / vec2(78.0, 50.0)))); }
/** The scrub stands back from the eye and from its line of sight to the bike, so that a rider beside the bush is not lost behind
 *  it when the eye swings in over it. It does not stand back from the bike itself, or from anything ahead of it: the rules stop a
 *  bike at the scrub (survey/model.ts), and the wall it is stopped by must be standing there. How far a place is from that line
 *  (m), counted from 3.5 m back from the bike. */
float gapD(vec2 xz){
  if (uBike.x > 1e5) return 1e9;
  vec2 a = uBike.xz, ab = uCam.xz - a; float l = max(length(ab), 1e-3), al = dot(xz - a, ab) / l; if (al < 0.0) return 1e9;
  return length(xz - a - ab / l * min(al, min(l, 13.0))) + 6.0 * (1.0 - smoothstep(0.5, 3.5, al));
}
float gapK(vec2 xz){ float d = gapD(xz); return d > 7.0 ? 1.0 : smoothstep(1.7, 5.2, d + 2.2 * (textureLod(uN2, xz / 9.0, 2.0).r - 0.5)); }   // 0 in the gap, 1 where the bush stands whole; its edge is ragged
/** The figure the scrub's edge is drawn by: the map's own for what grows, moved by under a metre so that the edge is not the
 *  land table's smooth line. Never more than 0.15 over the map's. */
float bushE(float g, vec2 xz){ return g + 0.3 * (n2g(xz / 37.0) - 0.5); }
/** How high scrub and bush stand (m) where the map's figure for what grows is g: nothing to speak of below the figure at which
 *  the rules stop a bike (WALL in survey/land.ts, 1.1: what is seen to be a wall is one). From there in it is a thicket, waist to
 *  head high, and the trees stand in it: at the edge one here and one there, each crown its own height and every stand of them
 *  taller or shorter than the next, and a few metres in they close over. So the edge is ragged and no clipped hedge: its foot is
 *  the thicket's, bays of thicket run in between its outermost trees, and its top goes up and down crown by crown. */
float crownH(float g, vec2 xz){
  float e = bushE(g, xz); if (e < 0.95) return 0.12 * g;
  vec4 c = textureLod(uN2, xz / 61.0, 0.0), f = textureLod(uN2, xz / 14.0 + 0.37, 0.0); float st = n2(xz / 190.0 + 0.7);
  float d = 1.0 - c.b, dome = 1.0 - d * d, sp = 1.0 - f.b, din = smoothstep(1.15, 3.0, e);
  float thick = smoothstep(0.95, 1.2, e) * (0.7 + 1.1 * f.g);
  float tr = smoothstep(0.0, 0.45, dome - 0.62 + 1.1 * din + 0.5 * (st - 0.5)) * smoothstep(1.1, 1.3, e);
  float tree = tr * ((2.2 + 3.4 * st) * (0.55 + 0.45 * dome * (0.75 + 0.5 * f.g)) + 0.25 * (1.0 - sp * sp) + 0.12 * (f.r - 0.5));
  return 0.12 * g + max(thick, tree);
}
/** The highest crownH can stand for a figure g, without asking the noise. */
float crownTop(float g){ return 0.12 * g + (g > 0.8 ? 6.6 : 0.0); }
/** The canopy's height (m). */
float canopy(float g, vec2 xz){ return g > 0.05 ? crownH(g, xz) * gapK(xz) : 0.0; }
/** The papa's beds, and the ledges a cut face stands in (survey/land.ts has the same figures, for the rules): where a place is
 *  in the pile of beds (b: its height, with the beds' tilt taken off), how far its face stands out from the plain line (m). */
float ledgeF(float b){ float u = b / 2.6 + 0.3 * sin(b * 0.23) + 0.15 * sin(b * 0.71 + 1.3), f = fract(u); return 2.6 * (smoothstep(0.3, 0.6, f) - f + 0.05); }
/** How far the ledges are cut at a place, 0..1: full where the cut is deep and the face steep. l: the land's table there. */
float ledgeK(vec2 xz, vec4 l){
  if (l.b > -3.0) return 0.0;
  vec2 u = landUV(xz); float px = 1.0 / float(textureSize(uLandT, 0).x), st = uLandB.w * px;
  float sl = length(vec2(textureLod(uLandT, u + vec2(px, 0.0), 0.0).r, textureLod(uLandT, u + vec2(0.0, px), 0.0).r) - l.r) / st;
  return smoothstep(3.0, 8.0, -l.b) * smoothstep(0.7, 1.1, sl);
}
/** The ground's height where the land's table says l. */
float ledgeH(vec2 xz, vec4 l){ float k = ledgeK(xz, l); return k > 0.0 ? l.r + k * ledgeF(l.r + 0.21 * xz.x + 0.1 * xz.y) : l.r; }
/** The ground's height and what grows on it. */
vec2 gG(vec2 xz){
  float k = inLand(xz); if (k <= 0.0) return vec2(farH(xz), 0.0);
  vec4 l = landAt(xz); if (k >= 1.0) return vec2(level(xz, ledgeH(xz, l)), l.b);
  return vec2(mix(farH(xz), l.r, k), l.b * k);
}
float gH(vec2 xz){ return gG(xz).x; }
/** How high the canopy stands at a place, were it whole (no gap kept open for the eye). */
float bushTop(vec2 xz){ float g = gG(xz).y; return g > 0.05 ? crownH(g, xz) : 0.0; }
float surfH(vec2 xz){ vec2 g = gG(xz); return g.x + canopy(g.y, xz); }
/** The noise as it shows at a slant: a pixel's patch of ground is far longer in depth than across, so it is read three times
 *  along the line of sight at the detail the width allows (what anisotropic filtering does). Close to, where a texel is wider
 *  than a pixel, it is read between texels along a smooth curve, so that slopes taken from it have no creases. */
vec3 nAni(vec2 uv, vec2 ax, float lod){
  if (lod < 0.01) {   // a cubic B-spline in four lookups
    vec2 u = uv * 512.0 - 0.5, i = floor(u), f = u - i, f2 = f * f, f3 = f2 * f;
    vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0, w3 = f3 / 6.0;
    vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (i - 0.5 + w1 / g0) / 512.0, h1 = (i + 1.5 + w3 / g1) / 512.0;
    return g0.y * (g0.x * textureLod(uN2, h0, 0.0).rgb + g1.x * textureLod(uN2, vec2(h1.x, h0.y), 0.0).rgb) + g1.y * (g0.x * textureLod(uN2, vec2(h0.x, h1.y), 0.0).rgb + g1.x * textureLod(uN2, h1, 0.0).rgb);
  }
  return (textureLod(uN2, uv - ax * 0.667, lod).rgb + textureLod(uN2, uv, lod).rgb + textureLod(uN2, uv + ax * 0.667, lod).rgb) / 3.0;
}
/** The turf's relief (m): lumps a foot or two across on tussocky ground that swells every few metres. vd is the line of sight
 *  over the ground, foot a pixel's width there and footD its depth. */
float turfH(vec2 xz, vec2 vd, float foot, float footD){
  float w = max(foot, footD / 3.0) * 512.0;
  vec3 a = nAni(xz / 7.0, vd * footD / 14.0, log2(max(w / 7.0, 1.0))), b = nAni(xz / 41.0 + 0.37, vd * footD / 82.0, log2(max(w / 41.0, 1.0)));
  return a.r * 0.07 + b.g * 0.2;
}
const mat2 SWR = mat2(0.8253, 0.5646, -0.5646, 0.8253);
/** The top of the grass at a place, 0..1 of its tallest: blades a finger wide, standing in tufts a hand to a stride across. */
float swH(vec2 xz, float lod){ vec4 c = textureLod(uN2, SWR * xz / 6.1, lod); return (0.55 + 0.45 * smoothstep(0.2, 0.75, c.r)) * (0.5 + 0.5 * c.a); }   // (grazed: an even top)
/** The grass close to. The ray is walked down through the sward (hs metres deep over the point p it would reach on the bare
 *  ground) to the blade it meets first, so that tufts hide what is behind them; from there it is walked towards the sun, since at
 *  evening only the tips stand clear of their neighbours' shade. Returns how high up the sward it stopped (0..1) and the sun there. */
vec2 sward(vec3 p, vec3 rd, vec3 N, float hs, float foot, float jit, vec2 sway){
  float s0 = hs / max(-dot(rd, N), 0.045), ds = s0 / 12.0, s = s0 - ds * jit, y = 1.0, hl = length(rd.xz);
  float lod = log2(max(max(foot, ds * hl * 0.6) / 0.0119, 1.0)); bool hit = false;
  for (int i = 0; i < 12; i++) { y = s / s0; if (swH(p.xz - rd.xz * s + sway * y * y, lod) >= y) { hit = true; break; } s -= ds; }
  if (hit) { float a = s + ds, b = s; for (int i = 0; i < 3; i++) { float m = 0.5 * (a + b); if (swH(p.xz - rd.xz * m + sway * sq(m / s0), lod) >= m / s0) b = m; else a = m; } s = b; y = clamp(s / s0, 0.0, 1.0); }
  else { s = 0.0; y = 0.0; }
  vec2 q = p.xz - rd.xz * s + sway * y * y; float ce = max(length(uSun.xz), 1e-3), te = uSun.y / ce / hs, lit = 1.0, d = 0.022; vec2 sd = uSun.xz / ce;
  for (int i = 0; i < 4; i++) { float need = y + d * te; if (need >= 1.0) break;
    lit = min(lit, smoothstep(-0.04, 0.1, need - swH(q + sd * d, log2(max(max(foot, d * 0.5) / 0.0119, 1.0))))); d *= 2.4; }
  return vec2(y, lit);
}
// ---------------------------------------------------------------- the tyres' marks (survey/track.ts)
/** What the tyres have left at a place: how hard the ground was pressed 0..1; the tread's phase as a vector, shorter where there is less of a mark; how far the turf was torn 0..1. */
vec4 trackAt(vec2 xz){
  vec2 d = abs(xz - uTrackB.yz); float e = uTrackB.w - max(d.x, d.y); if (e <= 0.0) return vec4(0.0);
  vec4 t = textureLod(uTrackT, xz * uTrackB.x, 0.0); return vec4(t.r, t.gb * 2.0 - 1.004, t.a) * smoothstep(0.0, 3.0, e);
}
/** Whether a tyre has been within a stride or two of a place: the same texture six sizes down, a texel 1.6 m across. */
/** How hard the ground was pressed thereabouts: the same, a hand's width blurred. The grass beside a tyre goes down with what it drags over. */
float trackWide(vec2 xz){ vec2 d = abs(xz - uTrackB.yz); return max(d.x, d.y) < uTrackB.w ? textureLod(uTrackT, xz * uTrackB.x, 2.0).r : 0.0; }
bool trackNear(vec2 xz){ vec2 d = abs(xz - uTrackB.yz); return max(d.x, d.y) < uTrackB.w + 1.6 && textureLod(uTrackT, xz * uTrackB.x, 6.0).r > 0.0; }
// ---------------------------------------------------------------- the grass, blade by blade
// Out to a dozen metres and more the pasture is drawn as its blades: ribbons that stand on a lattice (BN to a cell, GC across),
// each bent over in a parabola by its own weight and by the wind, turned its own way, and tapering to a point. A ray is walked
// through the cells its path through the sward crosses and met with each blade there as a parabolic sheet (one quadratic). So
// that a blade stays over its own cell however far the wind lays the grass over, the lattice leans with the grass: the walk is
// made in the sward's own sheared space, and the meeting in the world's. Where a tyre has rolled (trackAt) the blades of a cell
// are pressed down to a fifth of their height and splay, and where it tore the turf there are none: the grass parts along the
// track, and what stands beside it still hides it from a low eye.
const float GC = 0.045; const int BN = 3;
struct Bl { float back, s, sig, v, r; vec3 N; };   // a blade met: how far short of the ground point (m along the ray); how far up the blade 0..1; how high in the sward 0..1; where across it -1..1; its own number 0..1; its face
/** p: where the ray would reach the bare ground, whose normal is N; hs: the sward's height there (m); lean: how far the wind
 *  carries a full-height tip (m, over the ground); wpx: a pixel's width there (m); sEnd: how far short of the ground point the ray
 *  stops (something stands in it: a wheel, a hoof), 0 for the ground itself. */
bool blades(vec3 p, vec3 rd, vec3 N, float hs, vec2 lean, float wpx, float jit, float sEnd, out Bl b){
  vec2 G = -N.xz / max(N.y, 0.25); float a = max(-(rd.y - dot(rd.xz, G)), 0.035), s1 = hs / a;
  if (sEnd >= s1) return false;
  vec3 pe = p - rd * s1; float tauMax = s1 - sEnd;
  float chord = length(p.xz - pe.xz + lean) * tauMax / s1, fn = clamp(ceil(chord / (0.72 * GC)), 3.0, 22.0), dtau = tauMax / fn;
  float w0 = 0.0064, wb = max(w0, 0.62 * wpx), keep = w0 / wb * 1.15;        // far off the blades are fewer and wider: a pixel still finds as much grass
  vec2 last = vec2(1e9); int n = int(fn); bool trk = trackNear(p.xz) || trackNear(pe.xz);
  for (int i = 0; i < 22; i++) { if (i >= n) break;
    float tau = (float(i) + jit) * dtau, sg = 1.0 - tau / s1; vec2 c = floor((pe.xz + rd.xz * tau - lean * sg * sg) / GC);
    if (c == last) continue; last = c;
    float best = 1e9; vec3 tuft = hash33(vec3(floor(c / 3.0) + 517.0, 3.0));       // tufts: a hand's width of taller blades beside shorter
    vec2 cw = c * GC; float patchK = 0.3 + 0.7 * smoothstep(0.25, 0.8, 0.5 + 0.27 * sin(cw.x * 5.3 + 1.9 * sin(cw.y * 2.3)) + 0.27 * sin(cw.y * 4.1 + 1.7 * sin(cw.x * 1.7 + 1.0)));   // and patches a stride across: grazed to a lawn here, left rank there
    bool seeded = tuft.y < 0.25 && patchK > 0.55; float cellTop = hs * (seeded ? 1.0 : 0.72 * patchK * (0.62 + 0.38 * tuft.x)), up = 1.0, kp = keep;
    if (trk) { vec2 tu = cw + 0.5 * GC; vec4 tc = trackAt(tu); float pr = max(tc.x, 0.62 * smoothstep(0.03, 0.3, trackWide(tu)));   // (under the tyre, and half as far down for a hand's width each side of it)
      if (pr > 0.01) { vec3 hp = hash33(vec3(c + 71.0, 5.0)); if (tc.w > 0.25 + 0.6 * hp.y) continue; up = 1.0 - pr * (0.7 + 0.29 * hp.x); cellTop *= up; kp *= 1.0 - (0.4 + 0.5 * tuft.z) * smoothstep(0.3, 0.75, tc.x); } }   // (some spring back further than others; most of what the tyre itself met stays down, a mat the ground's own colour draws)
    if (hs * (sg - dtau / s1) > cellTop) continue;                                    // the ray is still over everything that stands here
    for (int j = 0; j < BN; j++) {
      vec3 h2 = hash33(vec3(c.yx + 977.0, float(j) + 19.0)); if (h2.z > kp) continue;
      vec3 h1 = hash33(vec3(c + 211.0, float(j) + 2.0));
      bool stalk = seeded && j == 0 && h2.x < 0.2;                                   // a seed stalk: thin, the tallest thing in the sward, a head at its top (they come up together, a few to a tuft)
      vec2 bx = (c + 0.1 + 0.8 * h1.xy) * GC; float hb = up * (stalk ? hs * (0.8 + 0.2 * h1.z) : hs * (0.38 + 0.62 * h1.z) * (0.62 + 0.38 * tuft.x) * patchK * 0.72);
      vec2 li = (h2.xy - 0.5) * 0.8 * GC, K = lean * (0.5 + fract(h2.y * 31.7)) / (hs * hs) + li / (hb * hb); float Kb = max(length(K), 1e-4); vec2 e1 = K / Kb;   // (a tip that strays over the next cell is lost there: no one sees it go)
      float tw = (fract(h1.z * 57.31) - 0.5) * 1.7, ct = cos(tw); vec2 e3 = vec2(-e1.y, e1.x) * ct + e1 * sin(tw);   // the way its face is turned
      vec3 D = pe - vec3(bx.x, p.y + dot(bx - p.xz, G), bx.y);
      float x0 = (D.x * e3.y - D.z * e3.x) / ct, dx = (rd.x * e3.y - rd.z * e3.x) / ct, v0 = (e1.x * D.z - e1.y * D.x) / ct, dv = (e1.x * rd.z - e1.y * rd.x) / ct;
      float A = Kb * rd.y * rd.y, B = 2.0 * Kb * D.y * rd.y - dx, C = Kb * D.y * D.y - x0, t1, t2;
      if (abs(A) < 1e-6) { if (abs(B) < 1e-7) continue; t1 = t2 = -C / B; }
      else { float disc = B * B - 4.0 * A * C; if (disc < 0.0) continue; float q = -0.5 * (B + (B < 0.0 ? -1.0 : 1.0) * sqrt(disc)); if (abs(q) < 1e-9) continue; t1 = q / A; t2 = C / q; if (t1 > t2) { float sw = t1; t1 = t2; t2 = sw; } }
      for (int k = 0; k < 2; k++) { float t = k == 0 ? t1 : t2; if (t < -0.004 || t > tauMax || t >= best) continue;
        float Y = D.y + t * rd.y; if (Y < 0.0 || Y > hb) continue;
        float s = Y / hb, w = wb * (stalk ? (s > 0.7 ? 1.15 * sin((s - 0.7) * 10.47) * (1.0 - smoothstep(0.005, 0.009, wpx)) + 0.3 : 0.3) : min(1.0, 2.6 * (1.0 - s)) * (0.75 + 0.5 * h2.x)), v = v0 + t * dv; if (abs(v) > w) continue;
        best = t; vec3 E3 = vec3(e3.x, 0.0, e3.y), Tg = normalize(vec3(e1.x * 2.0 * Kb * Y, 1.0, e1.y * 2.0 * Kb * Y));
        b.back = s1 - t; b.s = s; b.sig = clamp(1.0 - up + Y / hs, 0.0, 1.0); b.v = v / w; b.r = stalk ? 2.0 + h2.y : h2.y; b.N = normalize(cross(E3, Tg) + E3 * (v / w) * 0.4); break; }
    }
    if (best < 1e8) return true;
  }
  return false;
}
/** A texture read as a cubic B-spline in four bilinear lookups: the height without the grid's creases, for normals. */
float bsp(sampler2D tx, vec2 uv){
  vec2 n = vec2(textureSize(tx, 0)), u = uv * n - 0.5, i = floor(u), f = u - i, f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0, w3 = f3 / 6.0;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (i - 0.5 + w1 / g0) / n, h1 = (i + 1.5 + w3 / g1) / n;
  return g0.y * (g0.x * textureLod(tx, h0, 0.0).r + g1.x * textureLod(tx, vec2(h1.x, h0.y), 0.0).r)
       + g1.y * (g0.x * textureLod(tx, vec2(h0.x, h1.y), 0.0).r + g1.x * textureLod(tx, h1, 0.0).r);
}
float gHs(vec2 xz){
  float k = inLand(xz); if (k >= 1.0) return level(xz, bsp(uLandT, landUV(xz)));
  float f = bsp(uFarT, (xz - uFarB.xy) * uFarB.z); return k <= 0.0 ? f : mix(f, bsp(uLandT, landUV(xz)), k);
}
vec3 landN(vec2 xz, float e){ float h = gHs(xz); return normalize(vec3(h - gHs(xz + vec2(e, 0.0)), e, h - gHs(xz + vec2(0.0, e)))); }
float above(vec3 p){ return p.y + drop(p.xz) - surfH(p.xz); }
/** For the march: the top of what stands at a place, and how far the coast is from it (m, negative out at sea). A ray whose
 *  height over the sea is sea is told, while it is well clear of the bush, the highest the canopy could stand there: one lookup
 *  in place of four, and it can only make the ray step shorter. */
vec2 gM(vec2 xz, float sea){
  float k = inLand(xz); if (k <= 0.0) { float f = farH(xz); return vec2(f, f > 0.0 ? 400.0 : -70.0); }
  vec4 l = landAt(xz); float h = k >= 1.0 ? level(xz, ledgeH(xz, l)) : mix(farH(xz), l.r, k), g = l.b * k, c = 0.0;
  if (g > 0.05) { float top = crownTop(g); c = sea - h > top + 1.0 ? top : crownH(g, xz) * gapK(xz); }   // (as canopy())
  return vec2(h + c, k >= 1.0 ? l.g : max(l.g, -70.0));
}
float gNmA = -1.0, gNmB = 0.0, gNmD = 1e9;   // the nearest the last ray marched came to a top it then cleared: between gNmA and gNmB, by gNmD (m; gNmA below zero: no near miss)
/** A ray the march sent on as clear of a top it came close over may have stepped over a thin one: a crown on the canopy's crest
 *  stands up steeper than the step allows for. The ray's lowest clearance there is searched for, and if it is under the top the
 *  ray met it: the distance it did (tHit: what the march found, kept if it is nearer). Without this the jittered first step
 *  decided, pixel by pixel and frame by frame, which crowns a grazing ray found, and the bush's skyline was a flickering mesh
 *  of dots. Searched once, when the march is done, for the nearest miss only: in the march's loop it cost a tenth of the frame.
 *  (A few per cent of the frame where the view is full of bush.) */
float nearHit(vec3 ro, vec3 rd, float tHit){
  if (gNmA < 0.0 || gNmA > tHit) return tHit;
  float a = gNmA, b = gNmB, c = mix(a, b, 0.382), d = mix(a, b, 0.618), fc = above(ro + rd * c), fd = above(ro + rd * d);
  for (int k = 0; k < 3; k++) {
    if (min(fc, fd) < 0.0) break;
    if (fc < fd) { b = d; d = c; fd = fc; c = mix(a, b, 0.382); fc = above(ro + rd * c); }
    else { a = c; c = d; fc = fd; d = mix(a, b, 0.618); fd = above(ro + rd * d); }
  }
  if (min(fc, fd) >= 0.0) return tHit;
  float lo = gNmA, hi = fc < 0.0 ? c : d;
  for (int k = 0; k < 5; k++) { float m = 0.5 * (lo + hi); if (above(ro + rd * m) < 0.0) hi = m; else lo = m; }
  return hi;
}
float gSkim = -1.0, gSkimD = 0.0;   // where the last ray marched came within a metre of a crest it then cleared (below zero: nowhere near), and how near: tussock may stand in its way there
float gEndT = 0.0;   // where the land's march last gave up (main: the sea met under dry ground)
float marchLand(vec3 ro, vec3 rd, float tMax, float jit){
  float top = uLandK.y + 14.0, t = 0.0; gSkim = -1.0; gNmA = -1.0; gNmD = 1e9; gEndT = 0.0;
  if (ro.y > top) { if (rd.y >= -1e-4) return 1e9; t = (ro.y - top) / -rd.y; }
  float lastT = t, lastD = 1e9, prevT = t; bool first = true; vec2 g = vec2(0.0, 1.0);
  for (int i = 0; i < 230; i++) {
    vec3 p = ro + rd * t; float sea = p.y + drop(p.xz); g = gM(p.xz, sea); float d = sea - g.x;
    if (rd.y < 0.0 && sea < -0.6 && d > 0.0) return nearHit(ro, rd, 1e9);   // under the sea's surface, over its bed: the sea has it
    if (d < 0.0012 * t + 0.008) {
      float a = lastT, b = t;
      for (int k = 0; k < 7; k++) { float m = 0.5 * (a + b); if (above(ro + rd * m) < 0.0) b = m; else a = m; }
      return nearHit(ro, rd, b);
    }
    if (d > lastD && lastD < 0.25 + 0.003 * t && lastD < gNmD && t < 300.0) { gNmA = prevT; gNmB = t; gNmD = lastD; }
    if (gSkim < 0.0 && d > lastD && lastD < 0.9 && t < 110.0) { gSkim = lastT; gSkimD = lastD; }
    prevT = lastT; lastT = t; lastD = d; float crawl = smoothstep(110.0, 230.0, float(i)), st = max(d * ((t > 2500.0 ? 0.62 : 0.42) + 0.5 * crawl), (0.02 + 0.004 * t) * (1.0 + 4.0 * crawl));
    // over open water the nearest land is as far off as the coast: stride to it, but not down through the last metres over the sea, where a reef may stand
    if (g.y < 0.0 && sea > 3.0) st = max(st, min(-g.y * 0.85, rd.y < -1e-4 ? (sea - 2.0) / -rd.y : 1e9));
    t += first ? st * (0.4 + 0.6 * jit) : st; first = false;
    if (t > tMax || (p.y > top && rd.y > 0.0)) return nearHit(ro, rd, 1e9);
  }
  if (rd.y < 0.04 && g.y > 0.0 && lastD < 0.5 + 0.004 * t) return nearHit(ro, rd, t);   // out of steps on a grazing ray: over land it was creeping along the ground, so call it ground
  // out of steps on a ray that crept a long way over a crest and is clear of the ground again: the land past the crest is still
  // to be met. Called a miss, the sea's surface at nought had it, and the far side of a hill showed a flat, pale sheet of the
  // sky's reflection, in a band over the crest and along the far skyline. It goes on in long strides, none shorter than three
  // hundredths of the way it has come (64 of them reach twenty times as far; at 40 strides of a hundredth, one view in twelve
  // still showed the sheet); over water the sea has it, and a ray that passed into the land under the sea's level met the land
  for (int i = 0; i < 64; i++) {
    vec3 p = ro + rd * t; float sea = p.y + drop(p.xz); g = gM(p.xz, sea); float d = sea - g.x;
    if (rd.y < 0.0 && sea < -0.6 && d > 0.0) return nearHit(ro, rd, 1e9);
    if (d < 0.0012 * t + 0.008) {
      float a = lastT, b = t;
      for (int k = 0; k < 7; k++) { float m = 0.5 * (a + b); if (above(ro + rd * m) < 0.0) b = m; else a = m; }
      return nearHit(ro, rd, b);
    }
    float st = max(d * 0.5, 0.3 + 0.03 * t); if (g.y < 0.0 && sea > 3.0) st = max(st, min(-g.y * 0.85, rd.y < -1e-4 ? (sea - 2.0) / -rd.y : 1e9));
    lastT = t; lastD = d; t += st;
    if (t > tMax || (p.y > top && rd.y > 0.0)) return nearHit(ro, rd, 1e9);
  }
  // still out of steps: over land, on a ray going down or along the ground, the land is there, and is drawn where the ray is
  gEndT = lastT; return nearHit(ro, rd, g.y > 0.0 && (rd.y < 0.0 || lastD < 0.05 * t) ? t : 1e9);
}
/** Where a ray meets the sea, which falls away with the planet's curve. */
float seaT(vec3 ro, vec3 rd){
  float a = dot(rd.xz, rd.xz) * 7.86e-8, disc = rd.y * rd.y - 4.0 * a * ro.y;
  if (rd.y >= 0.0 || disc < 0.0) return 1e9;
  return 2.0 * ro.y / (-rd.y + sqrt(disc));
}
/** The surf. The swell runs in over the shelf towards the shore (square to the coast), grows as the water shoals, and breaks
 *  once it stands about as high as the water is deep; then it is a bore of white water, as high as the water lets it be, with
 *  a steep front, and at the edge a sheet that runs up the sand and drains back. How high the sea stands at a place over its
 *  still level (m), within SURF_FAR of the eye (fading out before it: further off a wall this low is less than a pixel). The
 *  foam's lines in seaCol are the same lines. The rules know only the still level. */
const float SURF_A = 0.7, SURF_FAR = 340.0, SWASH_R = 0.42;
float surfPh(vec2 xz, float cd){ return fract(cd / 30.0 - uTime * 0.11 + n2(xz / 150.0) * 1.7); }   // (3.3 m/s: a bore in a metre of water)
/** The swash: what is left of a bore when it reaches the sand runs up it as a sheet, as far as SWASH_R over the still level
 *  where the shore is open to the swell (op), one wave further than the next, and drains back over some four seconds; the
 *  sand then lies bare until the next. At a place (its coast distance cd): how high the sheet's edge stands now over the still
 *  level (m), how high this wave runs, and how far through its swash it is (0 as it arrives, 1 as the next comes). */
vec3 swash(vec2 xz, float cd, float op){
  float X = 0.92 - (cd / 30.0 - uTime * 0.11 + n2(xz / 150.0) * 1.7), s = fract(X), wave = floor(X);
  float R = SWASH_R * op * (0.45 + 0.55 * n2g(xz / 53.0 + vec2(wave * 0.37, wave * 0.61)));
  return vec3(R * (s < 0.12 ? sqrt(s / 0.12) : max(0.0, 1.0 - (s - 0.12) / 0.43)), R, s);
}
float surfAt(vec2 xz){
  float k = inLand(xz) * (1.0 - smoothstep(SURF_FAR * 0.6, SURF_FAR, length(xz - uCam.xz))); if (k <= 0.0) return 0.0;
  vec4 L = landAt(xz); float depth = -L.r; if (depth > 5.0 || depth < -SWASH_R) return 0.0;
  float op = textureLod(uSeaT, landUV(xz), 0.0).r; if (op < 0.02) return 0.0;   // (a pool the swell cannot reach lies still)
  if (depth < 0.0) { vec3 sw = swash(xz, L.g, op); float over = sw.x + depth;   // (over: how far the sheet's edge has run past this place, in height)
    return over > 0.0 ? (-depth + min(0.012 + 0.04 * (1.0 - smoothstep(0.0, 0.12, sw.z)), 0.004 + over * 0.3)) * k : 0.0; }   // (a film a centimetre or two thick, a little more as the bore's lip arrives, thinning to its edge)
  float a = min(SURF_A * smoothstep(5.0, 1.6, depth), 0.55 * depth + 0.07), w = surfPh(xz, L.g);
  return a * k * smoothstep(0.05, 0.4, op) * smoothstep(0.3, 0.92, w) * (1.0 - smoothstep(0.92, 1.0, w));
}
/** Where a ray meets the sea with its surf: from the highest the surf can stand down to the still level in eight steps (each
 *  pixel's a little off its neighbour's, and off its own the frame before, so that what a step misses is not missed in rows),
 *  and between the last step above the water and the first under it, where the line between them crosses, looked for twice:
 *  a bore's front is steep, and a low ray's steps are longer than it is wide. */
float seaHit(vec3 ro, vec3 rd, float jit){
  float t = seaT(ro, rd); if (t > 1e8) return t;
  float t0 = max((ro.y - SURF_A) / -rd.y, 0.0); if (t0 > SURF_FAR) return t;
  float dt = (t - t0) / 8.0, ta = t0; vec3 q = ro + rd * t0; float fa = q.y - surfAt(q.xz);
  for (int i = 1; i <= 8; i++) { float tb = t0 + dt * (float(i) - 0.9 * jit); q = ro + rd * tb; float fb = q.y - surfAt(q.xz);
    if (fb < 0.0) {
      for (int j = 0; j < 2; j++) { float tm = ta + (tb - ta) * clamp(fa / max(fa - fb, 1e-5), 0.1, 0.9); q = ro + rd * tm; float fm = q.y - surfAt(q.xz); if (fm < 0.0) { tb = tm; fb = fm; } else { ta = tm; fa = fm; } }
      return ta + (tb - ta) * fa / max(fa - fb, 1e-5); }
    ta = tb; fa = fb; }
  return t;
}
/** The sun's light reaching a point over the land: the hills' long evening shadows, marched towards the sun. */
float sunVis(vec3 p, float t0){
  float s = 1.0, t = t0;
  for (int i = 0; i < 17; i++) {
    vec3 q = p + uSun * t; if (q.y > uLandK.y + 12.0) break;
    float y = q.y - (i < 6 ? surfH(q.xz) : gH(q.xz)); s = min(s, 2.6 * y / (t * max(uSun.y, 0.03))); if (s < 0.02) break;
    t += max(1.2, t * 0.5);
  }
  return clamp(s, 0.0, 1.0);
}
/** The same from the table worked out for the sun's bearing (SURVEY_SUN): two lookups in place of a march of seventeen, and the
 *  shadow of a hill kilometres off is as sure as that of the bank beside the bike. A point stands so far over its ground: what
 *  shades the ground may not reach it, and how far that is depends on how far off the thing that shades it stands. The edge is
 *  as wide as the sun. Beyond the land's square the far country is only turned from the sun, never shaded. */
float sunAt(vec3 p, float t0){
  if (uShade < 0.5) return sunVis(p, t0);
  float k = inLand(p.xz); if (k <= 0.0) return 1.0;
  vec2 u = landUV(p.xz); vec4 s = textureLod(uSunT, u, 0.0);
  float y = max(p.y + drop(p.xz) - max(level(p.xz, textureLod(uLandT, u, 0.0).r), 0.0) - 0.08, 0.0), tn = uSun.y / max(length(uSun.xz), 1e-3);
  return mix(1.0, smoothstep(-0.006, 0.013, tn + min(y / s.g - s.r, y / s.a - s.b)), k);
}
/** The wind (from the west) and its gusts, bands that run over the hills. */
const vec2 WIND = vec2(0.94, 0.34);
float gustAt(vec2 xz){
  vec2 q = vec2(dot(xz, WIND), dot(xz, vec2(-WIND.y, WIND.x)));
  float g = n2(vec2(q.x - uTime * 9.0, q.y * 0.3) / 310.0) * 0.7 + n2(vec2(q.x - uTime * 11.0, q.y * 0.45) / 110.0 + 0.3) * 0.3;
  return smoothstep(0.42, 0.68, g) * uLandK.w;
}

/** How far the wind carries the tip of a blade, as a share of its height: the steady breeze, the gusts' bands, each patch's own way of lying. */
vec2 grassLean(vec2 xz){
  vec2 n = textureLod(uN2, xz / 9.0 + 0.4, 0.0).rg - 0.5, m = textureLod(uN2, xz / 2.3 + 0.7, 0.0).gr - 0.5;
  return WIND * (0.1 + 0.62 * gustAt(xz) + 0.07 * sin(uTime * 2.6 + dot(xz, vec2(0.9, 0.5)) + 7.0 * n.x)) * uLandK.w + n * 0.5 + m * 0.45;
}
// ---------------------------------------------------------------- light
vec3 gSunC = vec3(0.0), gSunA = vec3(0.0);   // the sun's light as it reaches the land, and as the sky hands it on: the same for every pixel, so main() works them out once
vec3 sunCol(){ return gSunC; }
float cloudShade(vec3 pk){   // (one look, where the cloud is thickest: with the sun this low it only dapples the light)
  return exp(-cloudD(pk + uSun * (max(1.5 - altOf(pk), 0.05) / max(uSun.y, 0.03)), false) * 20.0);
}
/** The cloud's shadow on the ground. With the sun low its light comes in under the cloud from far off, so the cloud only dapples it. */
float cloudLit(vec3 pk){ return mix(1.0, cloudShade(pk), 0.3 + 0.7 * smoothstep(0.04, 0.3, uSun.y)); }
/** The sky's light on a surface: blue from above, the land's own from below; dimmer and warmer as the sun goes down. And with the
 *  sun low, what a wall sees is mostly the horizon round about it: the glow where the sun is going down, and dusk, violet, opposite. */
float gRingG = 0.0;   // how far the horizon's glow and dusk are greyed on what is being lit (pale bark: violet on it reads as paint)
float gDusk = 0.0;    // how far the sun is down: 1 at sunset, 0 by mid-morning (main)
float gShadeK = 0.0;  // how far the pasture being lit is in a shadow cast on it (a hill's, a tree's, a clump's): there the dusk greys it (main)
vec3 skyAmb(vec3 N){
  float k = N.y * 0.5 + 0.5, day = smoothstep(0.03, 0.45, uSun.y), hl = length(N.xz);
  vec3 up = mix(vec3(0.25, 0.27, 0.37), vec3(0.2, 0.31, 0.52), day), low = mix(vec3(0.12, 0.11, 0.08), vec3(0.11, 0.14, 0.08), day);
  float w = hl > 1e-4 ? 0.5 + 0.5 * dot(N.xz / hl, normalize(uSun.xz + 1e-5)) : 0.5;
  vec3 hue = sqrt(gSunA / max(max(gSunA.r, gSunA.g), 1e-5)), ring = mix(vec3(0.13, 0.13, 0.24), hue * vec3(0.5, 0.42, 0.3), w * w);   // (the glow is the sun's own colour, less deep: it has come a shorter way through the air)
  ring = mix(ring, vec3(lumi(ring)), gRingG);
  return (mix(mix(low, up, k), ring, hl * 0.6 * (1.0 - day)) + gSunA * vec3(0.13, 0.12, 0.1) * max(dot(N, uSun), 0.0) * 0.5) * SUN * 0.12 * gDay * mix(1.05, 1.0, day);
}
/** How much of a low sun behind a thing shows round its edge, where its surface turns away from the eye and the light coming past
 *  catches the fuzz and the dust on it: nothing unless the eye looks towards the sun. */
float rimK(vec3 N, vec3 V, vec3 rd){ float e = 1.0 - max(dot(N, V), 0.0); return e * e * e * sq(sq(max(dot(rd, uSun), 0.0))); }
vec3 gFlame = vec3(0.0);   // the rocket's flame on what is being lit (set round the lighting of a point)
float gRimSh = 0.0;        // the sun on the bike and its rider before their own shade (a rim catches it past the edge)
float gTF = 1.0;           // how much further out than from the saddle the clumps and the turf's relief are drawn (main)
float gGu = 0.0;           // how hard a gust is laying the grass over where the ray met the ground (landMat)
vec3 gLampP = vec3(0.0), gLampF = vec3(0.0, 0.0, 1.0); float gLampK = 0.0;   // the bike's headlamp: where it is, which way it points, how much it shows against the day (main)
/** The headlamp's light on a surface at p facing N: a beam some fifteen degrees wide, that reaches thirty-odd metres. */
vec3 lampE(vec3 p, vec3 N){
  if (gLampK <= 0.0) return vec3(0.0);
  vec3 d = gLampP - p; float r2 = dot(d, d); if (r2 > 1300.0) return vec3(0.0);
  d *= inversesqrt(r2); float c = max(-dot(d, gLampF), 0.0);
  return vec3(1.0, 0.86, 0.62) * gLampK * 2.2 * pow(c, 24.0) * max(dot(N, d), 0.0) / (r2 + 0.3) * (1.0 - smoothstep(700.0, 1300.0, r2));
}
vec3 lit(vec3 alb, vec3 N, vec3 V, float rough, float spec, float sh, float ao){
  vec3 sc = sunCol(); float nl = max(dot(N, uSun), 0.0), nv = max(dot(N, V), 0.03);
  vec3 H = normalize(uSun + V); float nh = max(dot(N, H), 0.0);
  vec3 albA = mix(alb, vec3(lumi(alb)) * vec3(0.98, 1.04, 0.86), 0.32 * gDusk * gShadeK);   // at dusk pasture in a cast shadow reads sage and blue-grey, not mint: the sky's light on it, without the green the sun brings out
  vec3 col = alb / PI * (sc * nl * sh + gFlame) + albA / PI * skyAmb(N) * ao * 4.4;
  col += spec * (0.04 + 0.96 * pow(1.0 - max(dot(H, V), 0.0), 5.0)) * min(ggx(nh, max(rough, 0.15)), 12.0) * 0.25 / max(nv, 0.3) * nl * sh * sc;
  return col;
}

const float BLADE0 = 11.0, BLADE1 = 19.0;   // how far the blades are drawn: all of them, and none
struct Gnd { vec3 alb; float rough, spec, grass, ao, cliff, turf, tuft, sw; };
/** How tall the grass stands where the ground is g (m). */
float swardH(Gnd g){ return (0.052 + 2.0 * g.sw) * (0.3 + 0.7 * g.turf); }
/** A blade of grass in the light: its lit face, the sun through it when that is behind, a sheen along it; dark at its foot. */
vec3 bladeLit(Bl b, Gnd g, vec3 rd, float hs, float sh, float wpx){
  vec3 V = -rd, Nb = dot(b.N, rd) > 0.0 ? -b.N : b.N; float ndl = dot(Nb, uSun);
  float deep = exp(-3.2 * (1.0 - b.sig) * hs / max(uSun.y, 0.07));                 // its neighbours' shade: at evening only the tips stand in the sun
  deep = mix(deep, 1.0, sq(max(dot(V, uSun), 0.0)));                                 // (looking down the light, what is seen is what the sun sees)
  bool stalk = b.r > 1.5; if (stalk) b.r -= 2.0;
  vec3 alb = g.alb * mix(vec3(0.56, 0.72, 0.44), vec3(1.2, 1.15, 0.96), b.s) * (0.72 + 0.56 * b.r) * mix(vec3(0.88, 1.08, 0.86), vec3(1.12, 0.96, 0.84), fract(b.r * 3.7));   // each its own green, or its own straw
  float dead = step(fract(b.r * 7.13), 0.09) * mix(0.5, 1.0, sh * deep), fk = smoothstep(0.006, 0.02, wpx);   // one in eleven is last year's, dead and straw-pale (in the shade it stands out less;
  alb = mix(alb, vec3(0.27, 0.225, 0.12) * (0.75 + 0.5 * b.r), 0.75 * mix(dead, 0.07, fk));                     // and once a blade is narrower than a pixel only their share of the colour is left, not a speckle)
  if (stalk) alb = mix(vec3(0.2, 0.18, 0.1), vec3(0.24, 0.19, 0.09), smoothstep(0.6, 0.8, b.s)) * (0.8 + 0.4 * b.r);
  alb = mix(vec3(lumi(alb)), alb, 0.9);
  alb *= 1.0 - 0.14 * smoothstep(0.35, 0.0, abs(b.v));                                 // the midrib
  vec3 col = lit(alb, Nb, V, 0.34, 0.8, sh * deep * step(0.0, ndl), g.ao * mix(0.4, 1.0, b.sig));
  // and the sun through the blade: it comes through its neighbours too, greener each time
  return col + alb * vec3(1.2, 1.08, 0.36) / PI * sunCol() * sh * mix(sqrt(deep), 1.0, 0.3) * max(-ndl, 0.0) * (0.75 + 0.9 * sq(max(dot(rd, uSun), 0.0)));
}
// ---------------------------------------------------------------- what stands on the land (surveyProps.ts)
` + PROPS + /* glsl */ `
// ---------------------------------------------------------------- the bike and its rider (surveyRider.ts)
` + RIDER + /* glsl */ `
bool gFleece = false;   // the sheep asked of is close to the eye: her fleece is drawn to its crimp
vec3 gWk = vec3(0.0); float gWkL = 0.0, gWkS = 0.0, gCaus = 1.0, gSheen = 0.0;   // (the wake where the ray met the sea, how it curves the surface, and the sand it stirred up; the light the ripples gather onto the bed; how much wet sand mirrors)
const float CAUS_K = 6.0;   // (how strongly the surface's curve gathers the light on the bed: more than the water's bend alone, for ripples this coarse stand for the finer ones on them)
/** The head of stock being drawn, set by stockSet from her column of uStockT: where she stands, her size, her kind and a number of her
 *  own; the ground's rise ahead; how far she is down; how her body rides and tips; her neck, from where to where, and her head on it.
 *  Her legs: how high the knee and how far ahead, and the same for the foot (a list would be slow: a GPU keeps one out in memory). */
vec3 gSO, gNkB, gPoll; vec4 gLF, gLH, gRF, gRH; float gSz, gKd, gNo, gLie, gBob, gPit, gRise; mat2 gYw, gNkY, gNkR, gHdR;
const vec2 SHEEP_LEG = vec2(0.135, 0.5), COW_LEG = vec2(0.175, 0.86), SHEEP_LZ = vec2(0.37, -0.44), COW_LZ = vec2(0.5, -0.62);   // (a leg's place out from her middle and the height it leaves her body; and how far ahead, fore and hind)
/** Does a line over the ground from p along d go through a group's ring? */
bool stockNear(vec4 g, vec2 p, vec2 d){ vec2 o = p - g.xy; return length(o + d * max(-dot(o, d) / max(dot(d, d), 1e-6), 0.0)) < g.z; }
int stockTo(vec4 g){ return int(fract(g.w) * 100.0 + 0.5); }
vec4 stockRow(int j, int r){ return texelFetch(uStockT, ivec2(j, r), 0); }
mat2 turn(vec2 cs){ return mat2(cs.x, -cs.y, cs.y, cs.x); }   // (as rot(), from the cosine and the sine)
void stockSet(int j){
  vec4 k = stockRow(j, 1), y = stockRow(j, 2), o = stockRow(j, 3), n = stockRow(j, 8), a = stockRow(j, 9);
  gSz = k.x; gKd = k.y; gNo = k.z; gLie = k.w; gRise = y.y; gBob = y.z; gPit = y.w; gSO = vec3(o.x, y.x, o.y); gYw = turn(o.zw);
  gLF = stockRow(j, 4); gLH = stockRow(j, 5); gRF = stockRow(j, 6); gRH = stockRow(j, 7); gNkB = vec3(0.0, n.xy); gPoll = vec3(0.0, n.zw); gNkR = turn(a.xy); gHdR = turn(a.zw); gNkY = turn(stockRow(j, 10).xy);
}
/** A place (or, with o 0, a way) in the world, in her own frame: ahead +z, her right +x, her feet at y 0, the slope taken out of it; and a normal back. */
vec3 stockP(vec3 p, float o){ vec3 q = p - gSO * o; q.xz = gYw * q.xz; q.z = -q.z; q /= gSz; q.y -= gRise * q.z; return q; }
vec3 stockN(vec3 n){ n.z = -(n.z - gRise * n.y); n.xz = n.xz * gYw; return normalize(n); }
vec3 gHq = vec3(0.0), gNq = vec3(0.0);   // (the place last asked of, in the frame of her head and of her neck: the colours go by them)
/** A Romney ewe: a deep fleece in staples and curls over fine legs, a wedge of a pale face with a wool topknot, a dark nose and
 *  eyes, small ears held out and down, a docked tail. Materials 40 fleece, 41 face, 44 nose and eyes, 45 legs, 46 hooves. */
vec2 sheepSD(vec3 q){
  float sx = q.x; vec4 lf = sx < 0.0 ? gLF : gRF, lh = sx < 0.0 ? gLH : gRH; q.x = abs(sx); vec3 b = q - vec3(0.0, gBob + gPit * q.z, 0.0);
  float wool = sdEll(b - vec3(0.0, 0.63, -0.05), vec3(0.3, 0.29, 0.5));                                   // the barrel
  wool = smin(wool, sdEll(b - vec3(0.0, 0.65, -0.4), vec3(0.265, 0.27, 0.22)), 0.1);                     // the rump
  wool = smin(wool, sdEll(b - vec3(0.0, 0.65, 0.31), vec3(0.23, 0.27, 0.23)), 0.1);                      // the shoulders and the brisket
  wool = smin(wool, sdCap(b, vec3(0.0, 0.64, -0.58), vec3(0.0, 0.5, -0.64), 0.045), 0.05);               // the tail's stump
  vec3 nk = vec3(sx, b.yz) - gNkB; nk.xz = gNkY * nk.xz; nk.x = abs(nk.x); nk.yz = gNkR * nk.yz; vec3 hq = nk - gPoll; hq.yz = gHdR * hq.yz; gHq = hq; gNq = nk;
  wool = smin(wool, sdRC(nk, vec3(0.0, 0.0, -0.02), gPoll * 0.94, 0.17, 0.105), 0.09);                    // the neck, in wool to the poll
  wool = smin(wool, sdEll(hq - vec3(0.0, 0.07, 0.015), vec3(0.085, 0.07, 0.085)), 0.04);                  // and the topknot
  // her legs: in wool to the knee and the hock, bare shanks from there down; lying, they are folded under her
  if (gLie < 0.9) { wool = smin(wool, sdRC(q, vec3(SHEEP_LEG.x, SHEEP_LEG.y + gBob, SHEEP_LZ.x), vec3(SHEEP_LEG.x, lf.x + 0.015, lf.y), 0.09, 0.045), 0.07);
    wool = smin(wool, sdRC(q, vec3(SHEEP_LEG.x, SHEEP_LEG.y + gBob, SHEEP_LZ.y), vec3(SHEEP_LEG.x, lh.x + 0.015, lh.y), 0.115, 0.045), 0.07); }
  else wool = smin(wool, sdEll(q - vec3(0.2, 0.13, -0.34), vec3(0.11, 0.12, 0.2)), 0.07);
  if (wool > 0.09) wool -= 0.02;                                                              // (too far off yet for her wool to matter)
  else { float curl = textureLod(uN3, q * 0.55 + gNo * 0.1, 0.0).b, fine = textureLod(uN3, q * 1.7 + gNo * 0.13, 0.0).b;
    wool -= (curl - 0.5) * 0.034 + (fine - 0.5) * 0.022 - 0.012 * exp(-sq(q.x / 0.025)) * step(0.5, b.y);   // staples, the crimp in them, and the parting down her back
    if (gFleece) wool -= (textureLod(uN3, q * 5.0 + gNo * 0.1, 0.0).g - 0.5) * 0.012; }
  vec2 r = vec2(wool, 40.0);
  if (gLie < 0.9) { U(sdRC(q, vec3(SHEEP_LEG.x, lf.xy), vec3(SHEEP_LEG.x, lf.zw), 0.031, 0.022), 45.0) U(sdRC(q, vec3(SHEEP_LEG.x, lh.xy), vec3(SHEEP_LEG.x, lh.zw), 0.031, 0.022), 45.0)
    vec2 f = q.z > 0.5 * (lf.w + lh.w) ? lf.zw : lh.zw; U(sdRC(q, vec3(SHEEP_LEG.x, f), vec3(SHEEP_LEG.x, f + vec2(-0.03, 0.022)), 0.026, 0.031), 46.0) }
  else U(sdCap(q, vec3(0.12, 0.05, 0.2), vec3(0.1, 0.04, 0.42), 0.035), 45.0)
  float hb = length(hq - vec3(0.02, 0.0, 0.18)) - 0.25; if (hb > 0.06) { U(hb, 41.0) return r; }           // (her head, only for a ray that comes near it)
  float head = sdEll(hq - vec3(0.0, 0.0, 0.1), vec3(0.088, 0.105, 0.15)); head = smin(head, sdEll(hq - vec3(0.0, -0.03, 0.255), vec3(0.052, 0.06, 0.12)), 0.06);
  head = smin(head, length(hq - vec3(0.072, 0.052, 0.135)) - 0.016, 0.03);                                  // the brow
  U(head, 41.0)
  U(sdEll(vec3(hq.x - 0.14, hq.y - 0.035 + 0.42 * (hq.x - 0.09), hq.z - 0.01), vec3(0.068, 0.016, 0.034)), 41.0)   // an ear
  U(sdEll(hq - vec3(0.0, -0.02, 0.362), vec3(0.027, 0.018, 0.016)), 44.0)
  U(sdEll(hq - vec3(0.077, 0.033, 0.155), vec3(0.009, 0.011, 0.015)), 44.0)
  return r;
}
/** A beef cow: polled, deep in the body on short legs, flesh on her shoulder and thigh, her tail swinging. Materials 47 hide, 48
 *  her face, 49 eyes, 50 hooves, 51 the switch of her tail, 52 muzzle, 53 the tag in her ear (the shading gives each the colour of her breed). */
vec2 cowSD(vec3 q){
  float sx = q.x; vec4 lf = sx < 0.0 ? gLF : gRF, lh = sx < 0.0 ? gLH : gRH; q.x = abs(sx); vec3 b = q - vec3(0.0, gBob + gPit * q.z, 0.0), hf = vec3(COW_LEG.x, COW_LEG.y + gBob, COW_LZ.x), hh = vec3(COW_LEG.x, COW_LEG.y + gBob, COW_LZ.y);
  float body = sdEll(b - vec3(0.0, 0.97, -0.04), vec3(0.335, 0.35, 0.76));                                 // the barrel
  body = smin(body, sdEll(b - vec3(0.0, 0.8, 0.0), vec3(0.27, 0.235, 0.64)), 0.1);                         // the belly
  body = smin(body, sdEll(b - vec3(0.0, 1.03, -0.6), vec3(0.28, 0.3, 0.34)), 0.12);                        // the hindquarters
  body = smin(body, sdEll(b - vec3(0.0, 1.02, 0.46), vec3(0.26, 0.36, 0.33)), 0.12);                       // the chest
  body = smin(body, sdEll(b - vec3(0.2, 0.98, 0.43), vec3(0.1, 0.27, 0.17)), 0.07);                        // the shoulder blade
  body = smin(body, sdEll(b - vec3(0.0, 0.72, 0.62), vec3(0.13, 0.22, 0.15)), 0.1);                        // the brisket
  body = smin(body, sdCap(b, vec3(0.0, 1.21, -0.62), vec3(0.0, 1.22, 0.46), 0.085), 0.12);                 // the topline, flat
  body = smin(body, length(b - vec3(0.21, 1.19, -0.48)) - 0.05, 0.08);                                     // the hip bones
  body = smin(body, length(b - vec3(0.1, 1.14, -0.88)) - 0.04, 0.08);                                      // and the pins, either side of the tail
  body = -smin(-body, length(b - vec3(0.42, 1.06, -0.34)) - 0.08, 0.09);                                   // the hollow of the flank
  vec3 nk = vec3(sx, b.yz) - gNkB; nk.xz = gNkY * nk.xz; nk.x = abs(nk.x); nk.yz = gNkR * nk.yz; vec3 hq = nk - gPoll; hq.yz = gHdR * hq.yz; gHq = hq; gNq = nk;
  body = smin(body, sdRC(nk, vec3(0.0, 0.0, 0.0), gPoll * 0.95, 0.25, 0.15), 0.1);                          // the neck
  body = smin(body, sdEll(nk - vec3(0.0, -0.17, 0.22), vec3(0.05, 0.13, 0.2)), 0.07);                      // the dewlap under it
  // her legs: flesh to the knee and the hock, a shank, a fetlock and the hoof; lying, they are folded under her
  if (gLie < 0.9) { body = smin(body, sdRC(q, hf, vec3(COW_LEG.x, lf.xy), 0.12, 0.058), 0.07); body = smin(body, sdRC(q, hh, vec3(COW_LEG.x, lh.xy), 0.13, 0.058), 0.07);
    body = smin(body, sdEll(q - mix(hh, vec3(COW_LEG.x, lh.xy), 0.25) - vec3(0.0, 0.02, 0.02), vec3(0.12, 0.3, 0.21)), 0.09); }   // (and the round of her thigh)
  else body = smin(body, sdEll(q - vec3(0.27, 0.22, -0.52), vec3(0.14, 0.2, 0.33)), 0.1);
  float fh = 0.5; if (body > 0.07) body -= 0.01;
  else { fh = textureLod(uN3, q * vec3(11.0, 5.0, 11.0), 0.0).b; body -= (textureLod(uN3, q * 2.6 + gNo * 0.1, 0.0).g - 0.5) * 0.02 + (fh - 0.5) * 0.007; }   // the coat, and the muscle under it
  vec2 r = vec2(body, 47.0);
  if (gLie < 0.9) { U(sdRC(q, vec3(COW_LEG.x, lf.xy), vec3(COW_LEG.x, lf.zw), 0.05, 0.036), 47.0) U(sdRC(q, vec3(COW_LEG.x, lh.xy), vec3(COW_LEG.x, lh.zw), 0.05, 0.036), 47.0)
    vec2 f = q.z > 0.5 * (lf.w + lh.w) ? lf.zw : lh.zw; U(sdRC(q, vec3(COW_LEG.x, f), vec3(COW_LEG.x, f + vec2(-0.08, 0.035)), 0.042, 0.056), 50.0) }
  else U(sdCap(q, vec3(0.16, 0.09, 0.42), vec3(0.14, 0.07, 0.8), 0.06), 47.0)
  float sw = sin(uTime * 1.3 + gNo) * 0.07, tl = gLie * 0.1;
  U(sdRC(b, vec3(0.0, 1.16, -0.9), vec3(0.0, 0.64, -1.0 + sw - tl), 0.038, 0.018), 47.0)                    // the tail
  U(sdEll(b - vec3(0.0, 0.54 + 0.1 * gLie, -1.0 + sw - tl), vec3(0.042, 0.15, 0.042)), 51.0)                // and its switch
  float hb = length(hq - vec3(0.04, 0.0, 0.2)) - 0.36; if (hb > 0.08) { U(hb, 48.0) return r; }              // (her head, only for a ray that comes near it)
  float head = sdEll(hq - vec3(0.0, -0.01, 0.13), vec3(0.108, 0.128, 0.19)); head = smin(head, sdRC(hq, vec3(0.0, -0.025, 0.2), vec3(0.0, -0.04, 0.42), 0.085, 0.066), 0.07);
  head = smin(head, sdCap(hq, vec3(0.03, 0.1, 0.0), vec3(0.08, 0.085, 0.04), 0.045), 0.05);                // the poll, wide between the ears
  head = smin(head, length(hq - vec3(0.096, 0.05, 0.14)) - 0.022, 0.035);                                  // the brow over her eye
  head = smin(head, sdEll(hq - vec3(0.05, -0.1, 0.13), vec3(0.045, 0.07, 0.11)), 0.05);                    // her cheek
  head = smin(head, sdEll(hq - vec3(0.0, -0.05, 0.445), vec3(0.082, 0.062, 0.05)), 0.03);                  // and the square of her muzzle
  U(head - (fh - 0.5) * 0.004, 48.0)
  U(sdEll(hq - vec3(0.0, -0.035, 0.472), vec3(0.066, 0.042, 0.034)), 52.0)                                 // her nose
  vec3 er = vec3(hq.x - 0.185, hq.y - 0.045 + 0.4 * (hq.x - 0.12), hq.z - 0.02); U(sdEll(er, vec3(0.1, 0.026, 0.055)), 47.0)   // an ear, drooping
  U(sdEll(hq - vec3(0.104, 0.028, 0.162), vec3(0.011, 0.014, 0.019)), 49.0)                                                       // an eye
  if (sx > 0.0) U(sdEll(er - vec3(0.02, -0.035, 0.035), vec3(0.028, 0.034, 0.008)), 53.0)                   // the tag
  return r;
}
/** The one stockSet was asked for, in her own frame. */
vec2 stockSD(vec3 q){ return gKd > 0.5 ? cowSD(q) : sheepSD(q); }
/** And what her shadow is cast by: her body, her neck and head and her legs, as plainly as that. */
float stockShadeSD(vec3 q){
  bool cow = gKd > 0.5; vec4 lf = q.x < 0.0 ? gLF : gRF, lh = q.x < 0.0 ? gLH : gRH; vec2 lg = cow ? COW_LEG : SHEEP_LEG, lz = cow ? COW_LZ : SHEEP_LZ; float w = cow ? 0.055 : 0.04;
  float d = cow ? sdEll(q - vec3(0.0, 0.95 + gBob, -0.02), vec3(0.34, 0.39, 0.92)) : sdEll(q - vec3(0.0, 0.64 + gBob, -0.07), vec3(0.3, 0.3, 0.58));
  vec3 nk = q - gNkB - vec3(0.0, gBob, 0.0); nk.yz = gNkR * nk.yz; vec3 hq = nk - gPoll; hq.yz = gHdR * hq.yz;
  d = min(d, min(sdCap(nk, vec3(0.0), gPoll, cow ? 0.19 : 0.13), sdCap(hq, vec3(0.0), vec3(0.0, -0.02, cow ? 0.42 : 0.3), cow ? 0.095 : 0.075))); if (gLie > 0.9) return d;
  q.x = abs(q.x) - lg.x; vec3 h = vec3(0.0, lg.y + gBob, 0.0), k1 = vec3(0.0, lf.xy), k2 = vec3(0.0, lh.xy);
  return min(d, min(min(sdCap(q, vec3(h.xy, lz.x), k1, w * 1.6), sdCap(q, vec3(h.xy, lz.y), k2, w * 1.8)), min(sdCap(q, k1, vec3(0.0, lf.zw), w), sdCap(q, k2, vec3(0.0, lh.zw), w))));
}
/** The crab being drawn, set by crabSet from its column: where it stands, its size, the way it faces, its steps, how high its claws are,
 *  the ground's rise ahead and to its right, how far down its crevice it is, a number of its own, how much it is stepping, which claw is at its
 *  mouth, how far its feet swing to each side and how much of that is a run, how high it holds its shell, and how far it leans back. */
vec3 gCO; float gCs, gCst, gCcl, gCsi, gCno, gCgo, gCmo, gCsw, gCrn, gChi, gCtl; vec2 gCri; mat2 gCy; float gCl = 0.0;   // (gCl: how far along its claw the place last asked of is, for the colours)
void crabSet(int j){ vec4 a = stockRow(j, 11), b = stockRow(j, 12), c = stockRow(j, 13), d = stockRow(j, 14); gCO = a.xyz; gCs = a.w; gCy = turn(b.xy); gCst = b.z; gCcl = b.w; gCri = c.xy; gCsi = c.z; gCno = c.w; gCgo = d.x; gCmo = d.y; gCsw = d.z; gCrn = d.w; vec4 e = stockRow(j, 15); gChi = e.x; gCtl = e.y; }
/** A place (or, with o 0, a way) in the world, in the crab's frame: ahead +z, its right +x, the rock it stands on at y 0; and a normal back. */
vec3 crabP(vec3 p, float o){ vec3 q = p - gCO * o; q.xz = gCy * q.xz; q.z = -q.z; q /= gCs; q.y += o * 0.11 * gCsi - dot(gCri, q.zx); return q; }
vec3 crabN(vec3 n){ n.x -= gCri.y * n.y; n.z = -(n.z - gCri.x * n.y); n.xz = n.xz * gCy; return normalize(n); }
/** A purple rock crab (Leptograpsus variegatus), the crab of these rocks: a flat, squarish shell, four pairs of long legs bent at
 *  the knee, two stout claws held in front, eyes on short stalks at the shell's corners. Materials 70 shell, 71 claws, 72 legs, 73 eyes. */
vec2 crabSD(vec3 q){
  vec2 r = vec2(1e9, 0.0); float sg = q.x < 0.0 ? -1.0 : 1.0; vec3 g = vec3(abs(q.x), q.yz), a = g, b; float by = gChi - 0.053; a.y -= gChi; a.yz = rot(-gCtl) * a.yz; b = a; a.y += 0.053;   // (g: over the rock; a: in its shell's own frame, which it raises, lowers and leans back)
  float sh = sdEll(b - vec3(0.0, -0.004, 0.0), vec3(0.078, 0.026, 0.062)); U(max(sh, sdBox(b, vec3(0.046 + 0.12 * b.z, 0.03, 0.026)) - 0.014) * 0.9, 70.0)   // (broadest at the front)
  U(sdCap(a, vec3(0.03, 0.066, 0.036), vec3(0.034, 0.083, 0.043), 0.0038), 70.0) U(length(a - vec3(0.0345, 0.0865, 0.044)) - 0.0068, 73.0)
  float up = clamp(gCcl + 0.35 * max(sg * gCmo, 0.0), 0.0, 1.0), mo = max(sg * gCmo, 0.0);   // the claws: folded in front, or held up and open; feeding, one and then the other goes to its mouth
  vec3 e = vec3(0.083 + 0.012 * gCcl, 0.05 + 0.022 * gCcl, 0.06), w = vec3(0.066 + 0.02 * gCcl - 0.022 * mo, 0.046 + 0.07 * up, 0.096 - 0.018 * mo);
  U(sdCap(a, vec3(0.044, 0.047, 0.032), e, 0.0105), 71.0) U(sdCap(a, e, w, 0.0125), 71.0)
  { vec3 c = a - w; c.yz = rot(-0.9 * up) * c.yz; c.xz = rot(0.45) * c.xz; gCl = c.z; float o = 0.004 + 0.012 * gCcl;                                  // the pincers: a deep palm, a fixed finger under and one that opens over it, both hooked to a point
    U(sdEll(c - vec3(0.0, 0.0, 0.016), vec3(0.0135, 0.0185, 0.025)) * 0.85, 71.0)
    U(sdRC(c, vec3(0.0, -0.007, 0.03), vec3(-0.004, -0.003, 0.063), 0.0085, 0.0022), 71.0) U(sdRC(c, vec3(0.0, 0.009, 0.029), vec3(-0.004, 0.003 + o, 0.06), 0.0075, 0.0022), 71.0) }
  // the legs: as it goes sideways one side's reach out and pull and the other's push, each pair after the last and each side against the other; a foot that is down stays where it
  // came down, which is where its print is (survey/crabs.ts: tread, which steps them the same way). Running, it carries the last pair clear of the ground
  float be = mix(0.65, 0.38, gCrn), hi = mix(0.015, 0.035, gCrn) * gCgo;
  for (int i = 0; i < 4; i++) { float f = float(i), u = fract(gCst + 0.5 * mod(f, 2.0) + 0.1 * floor(f * 0.5) + (sg > 0.0 ? 0.0 : 0.5)), s = clamp((u - be) / (1.0 - be), 0.0, 1.0), z1 = 0.052 - 0.04 * f, len = 1.0 - 0.11 * abs(f - 1.2);
    float sw = sg * gCsw * (u < be ? 1.0 - 2.0 * u / be : 2.0 * s * s * (3.0 - 2.0 * s) - 1.0), lf = hi * sin(PI * s) + (i == 3 ? 0.03 * gCrn : 0.0);
    vec3 h = vec3(0.048, 0.05 + by, 0.028 - 0.02 * f), k = vec3(0.112 * len + 0.4 * sw, 0.074 + 0.7 * by + 0.6 * lf, z1 * 1.05), ft = vec3(0.17 * len + sw, lf, z1 * 1.75); const vec3 fl = vec3(1.0, 1.0, 0.6);   // (fl: its upper legs are flat, broad fore and aft)
    U(sdCap(g * fl, h * fl, k * fl, 0.0072), 72.0) U(sdRC(g, k, ft, 0.0066, 0.002), 72.0) }
  return r;
}
/** A survey mark: a red and white ranging pole with a flag of marking tape at its top; the stake is a short peg with the same tape;
 *  the site has a surveyor's tripod standing on it, its instrument on top. Materials 20 pole, 21 flag, 22 the peg, 23 the legs, 24 the instrument, 25 its glass. */
vec2 markSD(vec3 q, float kind, float seed){
  vec2 r = vec2(1e9, 0.0);
  if (kind > 2.5) {
    for (int i = 0; i < 3; i++) { float a = 0.5 + float(i) * 2.0944; U(sdCap(q, vec3(0.0, 1.42, 0.0), vec3(sin(a) * 0.62, 0.0, cos(a) * 0.62), 0.022), 23.0) }
    U(sdBox(q - vec3(0.0, 1.45, 0.0), vec3(0.09, 0.025, 0.09)), 22.0)
    U(sdBox(q - vec3(0.0, 1.61, 0.0), vec3(0.075, 0.11, 0.06)) - 0.015, 24.0)
    U(sdCap(q, vec3(-0.02, 1.64, -0.1), vec3(-0.02, 1.64, 0.13), 0.032), 25.0)
    return r;
  }
  if (kind > 1.5) {
    U(sdBox(q - vec3(0.0, 0.3, 0.0), vec3(0.022, 0.32, 0.022)), 22.0)
    vec3 f = q - vec3(0.0, 0.55, 0.0); f.xz = rot(0.347) * f.xz; float wv = sin(f.x * 9.0 - uTime * 9.0 + seed) * 0.05 * smoothstep(0.0, 0.4, f.x);
    U(sdBox(f - vec3(0.25, -0.05 * f.x, wv), vec3(0.25, 0.022, 0.004)), 21.0)
    return r;
  }
  U(max(length(q.xz) - 0.022, abs(q.y - 1.3) - 1.3), 20.0)
  vec3 f = q - vec3(0.0, 2.36, 0.0); f.xz = rot(0.347) * f.xz;   // (the wind's own bearing)
  float wv = (sin(f.x * 7.0 - uTime * 8.0 + seed) * 0.07 + sin(f.x * 15.0 - uTime * 13.0 + f.y * 6.0) * 0.02) * smoothstep(0.0, 0.5, f.x);
  U(sdBox(f - vec3(0.31, 0.0, wv), vec3(0.31, max(0.125 - 0.17 * f.x, 0.015), 0.005)) * 0.6, 21.0)
  return r;
}
/** A bird in the air: its place (a point less uBird.xyz) into its own frame, ahead +z, its right wing +x; and a direction back out of it. */
vec3 birdP(vec3 v, int j){ v.xz = rot(uBird[j].w) * v.xz; v.z = -v.z; v.xy = rot(uBirdK[j].z) * v.xy; return v; }
vec3 birdW(vec3 v, int j){ v.xy = rot(-uBirdK[j].z) * v.xy; v.z = -v.z; v.xz = rot(-uBird[j].w) * v.xz; return v; }
/** A black-backed gull (its wings bent at the wrist, flat as it glides) or a harrier (its wings held up in a shallow V, its tail
 *  long). Materials 60 a gull's white, 61 a gull's wing, 62 its bill, 63 a harrier's brown (its rump pale), 64 its wing. */
float gWing = 0.0;   // (how far ahead of the wing's middle line the place last asked of is: its trailing edge is white on a gull)
vec2 birdSD(vec3 q, vec4 k){
  bool gull = k.x < 1.5; float f = sin(k.y), f2 = sin(k.y - 0.7), amp = 1.0 - k.w; vec2 r = vec2(1e9, 0.0);
  if (gull) {
    U(smin(smin(sdEll(q, vec3(0.062, 0.06, 0.19)), sdEll(q - vec3(0.0, 0.018, 0.165), vec3(0.044, 0.044, 0.062)), 0.03), max(sdEll(q - vec3(0.0, 0.0, -0.2), vec3(0.03 + 0.25 * max(-0.13 - q.z, 0.0), 0.011, 0.13)), -0.27 - q.z), 0.05), 60.0)
    U(sdCap(q, vec3(0.0, 0.01, 0.21), vec3(0.0, -0.004, 0.265), 0.01), 62.0)
  } else {
    U(smin(smin(sdEll(q, vec3(0.062, 0.062, 0.18)), sdEll(q - vec3(0.0, 0.025, 0.155), vec3(0.045, 0.045, 0.06)), 0.03), max(sdEll(q - vec3(0.0, 0.0, -0.27), vec3(0.034 + 0.16 * max(-0.2 - q.z, 0.0), 0.011, 0.19)), -0.39 - q.z), 0.04), 63.0)
  }
  float a1 = gull ? 0.26 * k.w + amp * (0.12 + 0.5 * f) : 0.22 * k.w + amp * (0.2 + 0.38 * f), a2 = gull ? -0.3 * k.w + amp * (-0.1 + 0.6 * f2) : 0.05 * k.w + amp * (0.05 + 0.4 * f2);
  float L1 = gull ? 0.27 : 0.3, L2 = gull ? 0.4 : 0.35;
  vec3 w = vec3(abs(q.x) - 0.045, q.y - 0.03, q.z - 0.04); w.xy = rot(a1) * w.xy;                              // the shoulder, and the arm
  float arm = sdEll(w - vec3(L1 * 0.48, 0.0, 0.0), vec3(L1 * 0.66, 0.015, gull ? 0.085 : 0.11));
  w.x -= L1; w.xy = rot(a2) * w.xy; w.z += (gull ? 0.35 : 0.15) * max(w.x, 0.0);                                // the wrist, the hand swept back from it
  float hand = sdEll(w - vec3(L2 * 0.4, 0.0, 0.0), vec3(L2 * 0.62, 0.011, gull ? 0.064 : 0.098)); if (!gull) hand = max(hand, 0.008 - abs(fract(w.z / 0.044) - 0.5) * 0.044 - 0.5 * max(L2 * 0.72 - w.x, 0.0));   // (a harrier's fingers)
  gWing = w.z; U(smin(arm, hand, 0.03), gull ? 61.0 : 64.0)
  return r;
}
vec3 padP(vec3 p){ vec3 q = p - uPadW.xyz; q.xz = rot(uPadW.w) * q.xz; return q; }
/** A 20-foot shipping container, long out of use: 6.06 m by 2.44 by 2.59, its sides pressed into ribs, a frame round each end. */
/** The Humanity Star (an easter egg): a metre across, sixty-four flat mirrors on a frame of carbon fibre, sunk a little into the
 *  sand. From pole to pole seven rings of mirrors, 3, 9, 13, 14, 13, 9 and 3 to a ring. starL and starW turn a direction into
 *  the star's own frame (it lies tipped over) and back; starFacet gives the facing of the mirror a direction falls on, in that
 *  frame, and how near the frame it is (0.5: on it). */
const float STAR_R = 0.5, STAR_TURN = 0.9;
vec3 starL(vec3 v){ v.xz = rot(STAR_TURN) * v.xz; v.yz = rot(0.35) * v.yz; return v; }
vec3 starW(vec3 v){ v.yz = rot(-0.35) * v.yz; v.xz = rot(-STAR_TURN) * v.xz; return v; }
vec3 starFacet(vec3 n, out float edge){
  float lat = asin(clamp(n.y, -1.0, 1.0)), b = (lat + 1.5707963) / 0.448799, band = min(floor(b), 6.0), lc = (band + 0.5) * 0.448799 - 1.5707963;
  float cnt = max(3.0, floor(14.0 * cos(lc) + 0.5)), lon = atan(n.z, n.x) / 6.2831853 * cnt, oc = (floor(lon) + 0.5) / cnt * 6.2831853;
  edge = max(abs(fract(b) - 0.5), abs(fract(lon) - 0.5) * cos(lat) / max(cos(lc), 0.2));
  return vec3(cos(lc) * cos(oc), sin(lc), cos(lc) * sin(oc));
}
/** Its colour where a ray meets it at t: in each mirror the sky, or below the horizon the sand, and the sun itself where a mirror
 *  faces it to the eye; the frame between them dark. */
vec3 starCol(vec3 ro, vec3 rd, float t){
  vec3 p = ro + rd * t, n = normalize(p - uStar.xyz); float edge, sh = sunAt(p, 0.6); vec3 N = starW(starFacet(starL(n), edge));
  if (edge > 0.455) return vec3(0.03) / PI * (sunCol() * max(dot(n, uSun), 0.0) * sh + skyAmb(n) * 3.0) + sunCol() * sh * pow(max(dot(reflect(rd, n), uSun), 0.0), 30.0) * 0.04;
  vec3 R = reflect(rd, N), env = R.y > 0.0 ? skyAt(vec3(0.0, 1.0, 0.0), R) : vec3(0.32, 0.25, 0.2) / PI * (sunCol() * max(uSun.y, 0.0) + skyAmb(vec3(0.0, 1.0, 0.0)) * 2.0);
  return env * 0.85 + sunCol() * sh * smoothstep(0.999, 0.99995, dot(R, uSun)) * 60.0;
}
vec3 boxP(vec3 p){ vec3 q = p - uBox.xyz; q.xz = rot(uBox.w) * q.xz; return q; }
float boxSD(vec3 q){
  vec3 b = q - vec3(0.0, 1.3, 0.0), a = abs(b);
  float rib = a.z > a.x - 1.8 ? smoothstep(-0.55, 0.55, sin(q.x * 22.4)) : smoothstep(-0.55, 0.55, sin(q.z * 22.4));
  float frame = max(step(2.9, a.x), step(1.17, a.y));                       // the corner posts and the rails stand proud of the ribs
  return sdBox(b, vec3(3.0, 1.265, 1.19) - 0.034 * (1.0 - rib) * (1.0 - frame)) - 0.03;
}

// ---------------------------------------------------------------- what the ground is made of
Gnd landMat(vec3 p, vec3 rd, inout vec3 N, float t, float foot, vec4 L, float k){
  gSheen = 0.0; Gnd g; float hh = p.y + drop(p.xz), wet = mix(0.5, max(L.a, 0.0), k), worn = max(-L.a, 0.0) * k, grow = max(L.b, 0.0) * k, cutD = max(-L.b, 0.0) * k, cd = k > 0.0 ? L.g : (hh > 0.0 ? 400.0 : -400.0);
  float slope = 1.0 - N.y, v1 = n2(p.xz / 1900.0), v2 = n2g(p.xz / 430.0 + 0.3), v3 = n2(p.xz / 97.0 + 0.7), v4 = n2g(p.xz / 13.0);
  float nr = 1.0 - smoothstep(0.02, 0.25, foot), md = 1.0 - smoothstep(0.3, 2.0, foot);
  // pasture, dried off by the summer on the faces the sun gets at and on the crests, green in the gullies and on the shady side
  float dry = clamp(0.42 - 1.7 * N.z - 1.5 * (wet - 0.45) + (v1 - 0.5) * 1.1 + (v2 - 0.5) * 0.9 + (v3 - 0.5) * 0.5, 0.0, 1.0);
  vec3 past = mix(vec3(0.062, 0.12, 0.034), vec3(0.255, 0.212, 0.115), smoothstep(0.2, 0.8, dry));   // (dried off it is straw and gold, never white)
  float rank = smoothstep(0.62, 0.9, wet + (v3 - 0.5) * 0.2) * (1.0 - smoothstep(0.3, 0.7, dry));    // in the damp hollows it is never grazed down: rank, and a deeper green
  past = mix(past, vec3(0.04, 0.098, 0.028), 0.6 * rank);
  past = mix(past, vec3(0.15, 0.185, 0.07), 0.4 * smoothstep(0.35, 0.65, v3));                  // paddocks grazed harder or left longer
  past *= (0.82 + 0.36 * v3) * (0.88 + 0.24 * mix(0.5, v4, md)) * (0.84 + 0.32 * n2(p.xz / 31.0 + 0.9));
  past = mix(past, vec3(0.07, 0.125, 0.04) * (0.8 + 0.4 * v4), 0.38 * smoothstep(0.5, 0.72, n2(p.xz / 3.1 + 0.4) * 0.7 + 0.3 * v4) * md);   // clover and new growth among the dry, in patches a stride or two across
  float gu = gustAt(p.xz); past *= 1.0 + 0.22 * gu * (0.6 + 0.4 * dry); gGu = gu;               // the wind laying the grass over shows paler
  // terracettes: the stock's tracks, stepping every steep face along its contours
  float tk = smoothstep(0.06, 0.16, slope) * (1.0 - smoothstep(0.3, 0.42, slope)) * (1.0 - smoothstep(0.05, 0.22, foot)) * smoothstep(0.3, 0.6, v2 + 0.3 * v3);
  if (tk > 0.01) { float tr = sin((hh + n2(p.xz / 61.0) * 1.1) * TAU / 0.6);
    past = mix(past, vec3(0.27, 0.22, 0.14) * (0.8 + 0.4 * v4), tk * smoothstep(0.35, 0.9, tr) * 0.4);
    vec2 dh = normalize(N.xz + 1e-5); N = normalize(N + vec3(dh.x, 0.0, dh.y) * tk * tr * 0.2); }
  // further off than the stock's tracks show one by one they run together into streaks along the contour, the grain every grazed
  // hillside has from across a valley; they keep to their height, and each runs out after a few tens of metres
  { float sk = smoothstep(0.035, 0.1, slope) * (1.0 - smoothstep(0.3, 0.42, slope)) * smoothstep(0.06, 0.2, foot) * (1.0 - smoothstep(1.4, 3.5, foot));
    if (sk > 0.01) { float al = (p.x * 0.6 + p.z * 0.8) / 240.0, st = n2(vec2(hh / 9.6, al)) * 0.6 + n2g(vec2(hh / 23.0, al * 0.4 + 0.3)) * 0.4;
      past *= 1.0 + sk * (st - 0.5) * 0.62; past = mix(past, vec3(0.25, 0.205, 0.13), sk * 0.22 * smoothstep(0.62, 0.8, st)); } }
  // slips: where a steep face has let go, a scar of bare clay, paler than the papa and already greening over at its foot
  float slip = 0.0;
  { float sl = smoothstep(0.1, 0.15, slope) * (1.0 - smoothstep(0.23, 0.29, slope)) * (1.0 - smoothstep(2.0, 5.0, foot));
    if (sl > 0.01) { float sc = n2(p.xz / 330.0 + 0.6) * 0.72 + 0.2 * v4 + 0.14 * v3; slip = smoothstep(0.66, 0.7, sc) * sl * smoothstep(0.45, 0.6, v2 + 0.3 * v1);
      past = mix(past, mix(vec3(0.3, 0.255, 0.175), vec3(0.4, 0.35, 0.26), n2g(p.xz / 5.0)) * (0.8 + 0.4 * v4), slip * 0.85 * (0.6 + 0.4 * smoothstep(0.66, 0.78, sc))); } }
  // the turf's own relief, which a low sun picks out: it is lit by its slope towards the sun, the crowns bleached and the hollows
  // greener; and rushes and tussock, dark clumps a stride across, thick where the ground lies damp
  g.tuft = 1.0; g.turf = 1.0; g.sw = 0.1;
  { float footD = foot / max(-dot(rd, N), 0.02), fade = 1.0 - smoothstep(6.0 * gTF, 40.0 * gTF, footD);
    if (fade > 0.0) { vec2 sd = normalize(uSun.xz + 1e-5), vd = normalize(rd.xz + 1e-5); float e = max(0.14, foot * 2.0), nl0 = max(dot(N, uSun), 0.0);
      float h0 = turfH(p.xz, vd, foot, footD), h1 = turfH(p.xz + sd * e, vd, foot, footD);
      vec3 N2 = normalize(N - vec3(sd.x, 0.0, sd.y) * (h1 - h0) / e * 0.6);
      g.tuft = mix(1.0, clamp(max(dot(N2, uSun), 0.0) / max(nl0, 0.04), 0.0, 2.6), fade); N = normalize(mix(N, N2, fade * 0.35));
      past *= mix(vec3(1.0), mix(vec3(0.8, 0.97, 0.72), vec3(1.2, 1.15, 1.04), smoothstep(0.03, 0.26, h0)), fade);
      float w = max(foot, footD / 3.0) * 512.0; vec3 c = nAni(p.xz / 26.0 + 0.71, vd * footD / 52.0, log2(max(w / 26.0, 1.0)));
      float rush = smoothstep(0.56, 0.66, c.g * 0.65 + c.r * 0.35) * smoothstep(0.5, 0.68, n2(p.xz / 73.0 + 0.2) * 0.4 + 0.75 * (wet - 0.25)) * fade;   // (only where the ground lies damp)
      past = mix(past, vec3(0.055, 0.09, 0.036) * (0.7 + 0.6 * c.r), rush * 0.7); g.tuft *= 1.0 - 0.3 * rush;
      g.sw = 0.03 + 0.045 * smoothstep(0.07, 0.2, h0) + 0.2 * rush; } }
  // the trails the sheep keep to across the flats: a foot wide, worn to the earth
  float trail = 0.0;
  { vec2 w = p.xz + 150.0 * (textureLod(uN2, p.xz / 1300.0 + 0.2, 0.0).rg - 0.5) + 22.0 * (textureLod(uN2, p.xz / 190.0 + 0.6, 0.0).gr - 0.5);   // they wander: no two run alike
    float q = dot(w, vec2(0.83, 0.56)), tw = abs(fract(q / 71.0) - 0.5) * 71.0;
    trail = (1.0 - smoothstep(0.16 + foot, 0.4 + foot * 1.5, tw)) * smoothstep(0.5, 0.62, n2g(p.xz / 260.0 + 0.7)) * (1.0 - smoothstep(0.5, 3.0, foot)) * (1.0 - smoothstep(0.02, 0.06, slope));   // (on a hillside the stock's tracks are the terracettes)
    trail *= 0.35 + 0.65 * smoothstep(0.35, 0.6, n2(p.xz / 2.3 + 0.2));                                    // worn to the earth in stretches, and the grass back over it between
    past = mix(past, mix(vec3(0.15, 0.125, 0.085), vec3(0.25, 0.21, 0.14), n2g(p.xz / 0.6)) * (0.8 + 0.4 * v4), trail * 0.75); }
  // the humps and banks (survey/land.ts): their crests worn to the earth, as a knoll's top is where stock camp on it, the turf
  // giving out in bites and the grass round it grazed to nothing
  float bald = 0.0;
  if (worn > 0.02) { float w2 = n2(p.xz / 2.7 + 0.3); bald = smoothstep(0.38, 0.62, worn * 1.15 + (v4 - 0.5) * 0.95 + (w2 - 0.5) * 0.5 * md + (n2(p.xz / 19.0) - 0.5) * 0.5 * smoothstep(0.3, 1.0, foot));   // (in patches a few strides across, with islands of turf left in it)
    past = mix(past, mix(vec3(0.17, 0.125, 0.075), mix(vec3(0.32, 0.245, 0.15), vec3(0.26, 0.2, 0.12), smoothstep(0.3, 1.5, foot)), n2g(p.xz / 5.0) * 0.6 + 0.4 * w2) * (0.8 + 0.4 * v4), bald * 0.88); }
  g.alb = past; g.rough = 0.85; g.spec = 0.06; g.ao = 0.55 + 0.45 * smoothstep(0.75, 0.2, wet); g.cliff = 0.0; g.turf = (1.0 - 0.8 * trail) * (1.0 - 0.9 * slip) * (1.0 - 0.9 * bald); g.sw += 0.05 * rank;
  g.grass = (0.09 + 0.3 * smoothstep(0.42, 0.7, n2(p.xz / 37.0 + 0.5)) + 0.22 * dry * smoothstep(0.4, 0.6, v3)) * (1.0 - smoothstep(0.3, 0.45, slope)) * (1.0 - trail) * (1.0 - slip) * (1.0 - bald);
  // tussock and rushes: clumps that stand above the grazed turf
  float tus = smoothstep(0.62, 0.72, n2(p.xz / 4.3 + 0.2) * 0.7 + 0.5 * wet * n2g(p.xz / 61.0)) * (1.0 - bald); g.grass += 0.4 * tus * nr; g.sw += 0.14 * tus * nr; g.alb = mix(g.alb, g.alb * vec3(1.25, 1.1, 0.7) + 0.02, 0.5 * tus * md);
  // the ground itself, close to: clumps and hoof marks
  // mānuka and kānuka in the gullies: a dark canopy of small crowns
  if (grow > 0.05) { float b = smoothstep(0.85, 1.1, bushE(grow, p.xz)), cr = textureLod(uN2, p.xz / 61.0, 0.0).b, c2 = n2g(p.xz / 23.0);
    float low = b * (1.0 - smoothstep(1.3, 2.3, hh - gH(p.xz)));                                                // the thicket at the trees' feet: bracken and young mānuka
    float gd = gapD(p.xz); if (gd < 7.0) gd += 2.2 * (textureLod(uN2, p.xz / 9.0, 2.0).r - 0.5); float gap = 1.0 - smoothstep(1.7, 5.2, gd), open = 1.0 - smoothstep(4.0, 11.0, gd);     // in the gap kept open for the eye, and near enough to it for the sky to get in
    vec2 pl = p.xz + hh * vec2(0.8, 0.6);                                                                  // (a wall of scrub has leaves all the way up it: the pattern must change with height too)
    vec4 sp = textureLod(uN2, mix(p.xz, pl, 0.35) / 14.0 + 0.37, 0.0), lf = textureLod(uN2, pl / 2.9 + 0.11, 0.0); float lk = 1.0 - smoothstep(0.03, 0.4, foot);   // the sprays, and close to the leaves themselves
    if (foot < 0.03) { vec4 l2 = textureLod(uN2, pl / 0.62 + 0.3, 0.0); float k2 = 1.0 - smoothstep(0.008, 0.03, foot); lf = mix(lf, vec4(mix(lf.r, l2.r, 0.5), lf.g, lf.b * (0.55 + 0.9 * l2.b), lf.a), k2); }   // and closer still, the leaves of each spray
    vec3 bc = mix(vec3(0.022, 0.044, 0.018), vec3(0.08, 0.118, 0.044), cr * (0.45 + 0.7 * c2)) * (0.72 + 0.5 * v3) * (0.62 + 0.76 * sp.b);
    bc = mix(bc, vec3(0.085, 0.08, 0.05), 0.25 * smoothstep(0.6, 0.9, n2(p.xz / 9.0)));                  // dead wood and flower, greyer
    bc = mix(bc, mix(vec3(0.06, 0.085, 0.026), vec3(0.15, 0.1, 0.04), smoothstep(0.45, 0.8, c2 * 0.6 + sp.r * 0.5)) * (0.7 + 0.6 * sp.b), 0.75 * low);   // (bracken: a yellower green, and its dead fronds rust)
    bc = mix(bc, bc * vec3(1.5, 1.42, 1.0), 0.5 * smoothstep(0.5, 0.8, sp.r) * smoothstep(0.55, 0.85, sp.b));   // new growth at the tips of the sprays, yellower
    bc *= mix(1.0, (0.45 + 1.0 * lf.b) * (0.8 + 0.4 * lf.r), lk); bc *= 1.0 - 0.7 * lk * smoothstep(0.42, 0.25, lf.b) * smoothstep(0.6, 0.35, sp.b);   // (and between them, the dark under the canopy)
    float ec = clamp(foot * 3.0, 0.3, 1.1); vec2 e = vec2(ec, 0.0); vec2 dc = vec2(bushTop(p.xz + e.xy) - bushTop(p.xz - e.xy), bushTop(p.xz + e.yx) - bushTop(p.xz - e.yx)) / (2.0 * ec); dc *= min(1.0, 1.8 / max(length(dc), 1e-4));   // the canopy's own slope: its crowns, and the face it turns to the open ground
    vec2 dl = (vec2(textureLod(uN2, (pl + vec2(0.12, 0.0)) / 2.9 + 0.11, 0.0).b, textureLod(uN2, (pl + vec2(0.0, 0.12)) / 2.9 + 0.11, 0.0).b) - textureLod(uN2, pl / 2.9 + 0.11, 0.0).b) * lk;
    N = normalize(N - vec3(dc.x, 0.0, dc.y) * 0.8 * b * md - vec3(dl.x, 0.0, dl.y) * 2.2 * b);
    if (gap > 0.0) bc = mix(bc, mix(vec3(0.1, 0.078, 0.052), vec3(0.19, 0.155, 0.1), lf.r) * (0.7 + 0.6 * v4), gap * (0.5 + 0.45 * smoothstep(0.35, 0.6, lf.b)));   // its floor: litter and bare earth, a few low sprays left standing
    g.alb = mix(g.alb, bc, b); g.rough = 0.9; g.grass *= 1.0 - b; g.turf *= 1.0 - b; g.ao *= mix(1.0, mix((0.35 + 0.75 * cr) * (0.55 + 0.6 * sp.b), 1.15, 0.75 * open), b); }
  // papa: pale mudstone and sandstone in tilted beds, slipping away in rills, with scree at its foot
  // Where a face was cut (land.ts), the turf ends at a ragged lip: the rock is bare from there down, whatever the slope's own figure says.
  float lip = smoothstep(0.9, 1.5, cutD + (v4 - 0.5) * 1.1 + (n2(p.xz / 2.7) - 0.5) * 0.8 * md);
  float rag = (v4 - 0.5) * 1.1 + (n2(p.xz / 2.7) - 0.5) * 0.9 * md + (n2g(p.xz / 0.71) - 0.5) * 0.55 * nr;       // the turf breaks off in bites, a stride or a hand across
  float brk = smoothstep(0.0, 0.07 + foot * 1.2, min(cutD - 1.1, (slope - 0.185) * 16.0) + rag * 0.6);
  float cl = max(smoothstep(0.26, 0.42, slope + (v3 - 0.5) * 0.1 + 0.07 * smoothstep(300.0, 20.0, cd)), brk) * (1.0 - smoothstep(0.5, 2.5, grow));
  { float scree = smoothstep(7.0, 18.0, cutD + (v3 - 0.5) * 8.0) * (1.0 - cl) * smoothstep(0.015, 0.07, slope) * (1.0 - smoothstep(0.5, 2.5, grow));   // what has come off the face lies on the bench under it
    if (scree > 0.01) { float lump = n2(p.xz / 1.9) * 0.6 + n2g(p.xz / 0.63) * 0.4 * nr; scree *= smoothstep(0.3, 0.55, v4 * 0.5 + n2(p.xz / 6.1) * 0.6);
      g.alb = mix(g.alb, vec3(0.34, 0.315, 0.265) * (0.6 + 0.7 * lump), scree * 0.85); g.grass *= 1.0 - scree; g.turf *= 1.0 - 0.9 * scree; } }
  float lk = cl > 0.01 && k >= 1.0 ? ledgeK(p.xz, L) * (1.0 - smoothstep(0.5, 1.6, foot)) : 0.0, tread = 0.0;
  if (lk > 0.0) {   // the ledges: the light takes them by their own slope, flat on each bed's top and sheer on its edge; dust and a little green lie on the flats
    float b0 = L.r + 0.21 * p.x + 0.1 * p.z, dl = lk * (ledgeF(b0 + 0.07) - ledgeF(b0 - 0.07)) / 0.14; vec2 gr = -N.xz / max(N.y, 0.08);
    gr = gr * (1.0 + dl) + dl * vec2(0.21, 0.1); N = normalize(vec3(-gr.x, 1.0, -gr.y)); tread = lk * smoothstep(-0.3, -0.85, dl / lk); }
  if (cl > 0.01) { float bd = hh + 0.21 * p.x + 0.1 * p.z + (n2(p.xz / 140.0) - 0.5) * 3.5;
    float b1 = n2(vec2(bd / 47.0, 0.37)), b2 = n2g(vec2(bd / 14.0, 0.71)), seam = smoothstep(0.62, 0.7, n2(vec2(bd / 4.6, 0.13)));
    vec3 papa = mix(vec3(0.31, 0.29, 0.25), vec3(0.5, 0.47, 0.405), smoothstep(0.25, 0.75, b1 * 0.6 + b2 * 0.4)) * (1.0 - 0.13 * seam * md);
    vec2 cdir = normalize(vec2(N.z, -N.x) + 1e-5); float along = dot(p.xz, cdir);
    float rill = n2(vec2(along / 17.0, hh / 210.0)) * 0.6 + n2g(vec2(along / 4.3, hh / 70.0)) * 0.4 * md;
    float stain = smoothstep(0.5, 0.75, n2g(vec2(along / 6.5, hh / 160.0) + 0.4)) * md;                                     // where water comes down the face
    papa *= (0.6 + 0.75 * rill) * (1.0 - 0.3 * stain) * (1.0 - 0.42 * lip * (1.0 - smoothstep(1.5, 7.0, cutD)));               // (and the top of it stands in the shade of its own lip)
    papa = mix(papa, vec3(0.2, 0.19, 0.14), 0.4 * smoothstep(0.55, 0.3, slope) * smoothstep(0.4, 0.7, v4));   // grass getting a hold where it eases
    papa = mix(papa * (1.0 - 0.22 * (lk - tread)), mix(vec3(0.43, 0.4, 0.34), vec3(0.17, 0.19, 0.1), smoothstep(0.5, 0.75, v4 * 0.6 + rill * 0.4)), 0.55 * tread);
    float nf = 1.0 - smoothstep(0.08, 0.5, foot), flute = n2g(vec2(along / 1.3, hh / 11.0)), thin = n2(vec2(bd / 1.15, along / 23.0));   // close to: flutes down the face, and the thin beds
    papa *= 1.0 + ((flute - 0.5) * 0.55 + (thin - 0.5) * 0.4) * nf;
    N = normalize(N + vec3(cdir.x, 0.0, cdir.y) * ((rill - 0.5) * 1.5 + (flute - 0.5) * 0.9 * nf) * cl + vec3(0.0, 1.0, 0.0) * ((b2 - 0.5) * 0.3 * md + (thin - 0.5) * 0.35 * nf) * cl);
    g.alb = mix(g.alb, papa, cl); g.rough = mix(g.rough, 0.92, cl); g.grass *= 1.0 - cl; g.turf *= 1.0 - cl; g.cliff = cl; g.ao = mix(g.ao, 0.55 + 0.5 * rill, cl); }
  // the shore: sand in the bays, and the wave-cut platform, its beds standing in lines, wet where the sea has just been
  float sh = (1.0 - smoothstep(1.2, 4.0, hh + (v4 - 0.5) * 1.5)) * (1.0 - smoothstep(30.0, 140.0, cd));
  if (sh > 0.01) { float st = sin(dot(p.xz, vec2(0.31, 0.95)) * TAU / 5.3 + n2(p.xz / 47.0) * 7.0), pool = smoothstep(0.55, 0.7, n2(p.xz / 19.0 + 0.4));
    vec3 reef = vec3(0.185, 0.17, 0.145) * (0.7 + 0.4 * mix(0.55, smoothstep(-0.3, 0.6, st), 1.0 - smoothstep(0.7, 2.2, foot / max(-dot(rd, N), 0.02))) * md + 0.3 * v3 + 0.25 * (n2(p.xz / 41.0) - 0.5)); reef = mix(reef, vec3(0.06, 0.075, 0.04), 0.55 * pool);   // weed in the pools
    float sandy = sandK(p.xz, hh), rp = dot(p.xz, vec2(0.93, -0.36)) * TAU / 0.115 + n2(p.xz / 5.0) * 15.0, rk = smoothstep(0.42, 0.62, n2g(p.xz / 37.0 + 0.1)) * (1.0 - smoothstep(0.012, 0.045, foot / max(-dot(rd, N), 0.12)));   // (rk: where the water has left it in ripples, a hand's width from one to the next)
    vec3 sand = vec3(0.29, 0.25, 0.19) * (0.8 + 0.3 * v4 + 0.2 * n2(p.xz / 2.3) - 0.08 * rk * sin(rp));
    // wet where the sea has just been: on a shore open to the swell up to the highest the swash runs, a line along the beach,
    // and where it has just drained, a film of water (gSheen, which main lays on); elsewhere the rock lies damp a little over the water
    float op = k > 0.0 ? textureLod(uSeaT, landUV(p.xz), 0.0).r * k : 0.0, mark = SWASH_R * op * (0.9 + 0.2 * (v4 - 0.5)), film = 0.0;
    float damp = smoothstep(0.02, 0.08, op) * (1.0 - smoothstep(-0.03, 0.03, hh - mark + (n2(p.xz / 3.1) - 0.5) * 0.06));
    if (op > 0.02 && hh > 0.0 && hh < SWASH_R) { vec3 sw = swash(p.xz, cd, op); if (sw.y > hh) { float su = 0.12 + 0.43 * (1.0 - hh / sw.y); film = sw.z > su ? exp(-(sw.z - su) / 0.09) : 0.0; } }   // (su: when the draining sheet left this place)
    float wetk = max(max(mix(0.35 * smoothstep(1.3, 0.15, hh), 0.4 * smoothstep(0.6, 0.05, hh), sandy), damp), smoothstep(0.04, -0.02, hh));   // (and all of it under water)
    gSheen = sh * max(film, 0.45 * damp);
    g.alb = mix(g.alb, mix(reef * mix(1.08, 0.6, wetk), sand * mix(1.0, 0.58, wetk), sandy), sh); g.rough = mix(g.rough, mix(0.7, 0.22, wetk), sh); g.spec = mix(g.spec, 0.1 + 0.6 * wetk, sh); g.grass *= 1.0 - sh; g.turf *= 1.0 - sh; g.cliff *= 1.0 - sh;
    N = normalize(N + vec3(0.31, 0.0, 0.95) * st * 0.2 * sh * md * (1.0 - sandy) + vec3(0.93, 0.0, -0.36) * cos(rp) * 0.11 * rk * sandy * sh); }
  // the flash-forward: the earthworks (cut and fill, graded and sown), the pad's gravel and its concrete apron
  if (uPadW.x < 1e5 && k >= 1.0) { float ew = smoothstep(0.25, 1.2, abs(level(p.xz, L.r) - L.r));
    if (ew > 0.0) { vec3 earth = mix(vec3(0.19, 0.16, 0.11), vec3(0.1, 0.135, 0.05), smoothstep(0.35, 0.65, v4 * 0.6 + v3 * 0.5));
      g.alb = mix(g.alb, earth, ew * 0.9); g.cliff *= 1.0 - ew; g.turf = mix(g.turf, 0.45, ew); g.rough = mix(g.rough, 0.9, ew); } }
  if (uPadW.x < 1e5) { vec3 q = padP(p); float ap = max(abs(q.x + 30.0) - 62.0, abs(q.z + 6.0) - 40.0);
    if (ap < 12.0) { float gr = 1.0 - smoothstep(0.0, 12.0, ap + (v4 - 0.5) * 8.0), con = 1.0 - smoothstep(-0.3, 0.3, max(abs(q.x) - 11.0, abs(q.z) - 11.0));
      vec3 cc = vec3(0.37, 0.35, 0.32) * (0.85 + 0.2 * n2(p.xz / 5.0));
      if (con > 0.0) { vec2 jq = abs(fract(q.xz / 4.0) - 0.5) * 4.0; float jt = 1.0 - smoothstep(0.012, 0.03 + foot, min(jq.x, jq.y));   // the slab: cut in bays four metres square,
        float st = smoothstep(0.52, 0.8, n2(q.xz / 2.3 + 0.7) * 0.6 + n2g(q.xz / 0.9) * 0.4), bay = hash12(floor(q.xz / 4.0) + 0.3);    // each poured a little lighter or darker, weathered in stains where the rain stands and the plant has stood
        cc *= (0.92 + 0.16 * bay) * (1.0 - 0.35 * jt) * mix(vec3(1.0), vec3(0.8, 0.76, 0.7), st); }
      g.alb = mix(g.alb, mix(vec3(0.25, 0.215, 0.17) * (0.8 + 0.4 * v4), cc, con), gr); g.grass *= 1.0 - gr; g.turf *= 1.0 - gr; g.rough = mix(g.rough, 0.8, gr); } }
  return g;
}
// ---------------------------------------------------------------- where the tyres have been
/** The ground a tyre has rolled over, at p: a rut with sloping sides (N is tilted by them), the knobs' imprint in it where the
 *  earth is bare, the turf torn to the soil where the wheel slid or spun, and the grass pressed flat (the blades themselves are
 *  pressed in blades()). Returns how flat the grass lies 0..1. */
float tyreMark(vec3 p, float foot, inout vec3 N, inout Gnd g){
  vec4 t = trackAt(p.xz); float vis = 1.0 - smoothstep(0.05, 0.11, foot), pr = t.x * vis, torn = t.w * vis;
  vec2 dw = abs(p.xz - uTrackB.yz); float shw = max(dw.x, dw.y) < uTrackB.w && pr < 0.4 ? vis * smoothstep(0.03, 0.25, textureLod(uTrackT, p.xz * uTrackB.x, 3.0).r) : 0.0;   // (a hand's width or two each side, the grass the tyre dragged over)
  if (pr < 0.004 && torn < 0.004 && shw < 0.02) return 0.0;
  const float e = 0.028; vec4 tx = trackAt(p.xz + vec2(e, 0.0)), tz = trackAt(p.xz + vec2(0.0, e));
  vec2 turn = vec2(t.y * tx.z - t.z * tx.y, t.y * tz.z - t.z * tz.y), dir = turn / max(length(turn), 1e-5);    // how the phase turns from here to a hand's width east, and south
  float n = n2(p.xz / 0.37), nb = n2g(p.xz / 1.7 + 0.3); torn = smoothstep(0.3, 0.62, torn * (0.5 + 1.1 * nb) + 0.25 * (n - 0.5));   // the turf comes away in pieces
  float bare = max(1.0 - g.turf, torn), lay = pr * smoothstep(0.15, 0.6, t.x + 0.7 * (n2g(p.xz / 0.13 + 0.4) - 0.5)) * (0.65 + 0.5 * nb) * g.turf * (1.0 - torn);   // (a ragged edge, and stretches that stayed down harder than others)
  lay = max(lay, 0.6 * shw * g.turf * (1.0 - torn) * smoothstep(0.4, 0.7, n2g(p.xz / 0.9 + 0.2) * 0.7 + 0.3 * nb));   // and the shoulder, laid in stretches: the track widens and narrows
  N = normalize(N + vec3(tx.x - t.x, 0.0, tz.x - t.x) / e * mix(0.011, 0.026, bare) * vis);                    // the rut: a thumb deep in bare earth, less in turf
  float fine = (1.0 - smoothstep(0.007, 0.018, foot)) * smoothstep(0.3, 0.7, length(t.yz)) * pr * (0.2 + 0.8 * bare);
  if (fine > 0.01) { float ph = atan(t.z, t.y) * 2.0 + step(0.6, t.x) * PI;                                    // the knobs: rows 6 cm apart, the middle ones out of step with the shoulders'
    N = normalize(N - vec3(dir.x, 0.0, dir.y) * sin(ph) * 0.3 * fine); g.alb *= 1.0 - 0.3 * fine * smoothstep(-0.2, 0.6, cos(ph)); }
  g.alb = mix(g.alb, g.alb * 0.7, pr * (1.0 - g.turf));                                                        // earth pressed hard: darker, and smooth enough to shine a little
  if (torn > 0.01) {                                                                                           // torn: the soil under the turf, scraped along the wheel's way and left in crumbs
    vec2 q = p.xz - 6.0 * floor(p.xz / 6.0 + 0.5); float ac = dot(q, vec2(-dir.y, dir.x)), al = dot(q, dir), k = torn * vis;
    float scrape = n2(vec2(ac / 0.1, al / 2.6)), crumb = n2g(p.xz / 0.21 + 0.6), c2 = n2g((p.xz + vec2(0.012, 0.0)) / 0.21 + 0.6), c3 = n2g((p.xz + vec2(0.0, 0.012)) / 0.21 + 0.6);
    vec3 soil = mix(vec3(0.07, 0.05, 0.034), vec3(0.165, 0.125, 0.085), smoothstep(0.3, 0.8, crumb * 0.6 + scrape * 0.5)) * (0.75 + 0.5 * n);   // dark where it is fresh and damp, paler on the crumbs' tops
    soil = mix(soil, g.alb * 0.8, 0.3 * smoothstep(0.62, 0.8, n));                                             // a few roots and blades still in it
    N = normalize(N - (vec3(c2 - crumb, 0.0, c3 - crumb) / 0.012 * 0.02 + vec3(-dir.y, 0.0, dir.x) * (scrape - 0.5) * 0.5) * k * (1.0 - smoothstep(0.012, 0.04, foot)));
    g.alb = mix(g.alb, soil, k * 0.94); g.ao *= 1.0 - 0.3 * k * (1.0 - crumb); }
  if (lay > 0.01) {                                                                                            // grass laid along the wheel's way: each blade a pale streak with its face to the sky
    vec2 q = p.xz - 6.0 * floor(p.xz / 6.0 + 0.5); float stk = n2(vec2(dot(q, vec2(-dir.y, dir.x)) / 0.08, dot(q, dir) / 1.4));
    vec3 lf = mix(g.alb, vec3(lumi(g.alb)) * vec3(1.12, 1.0, 0.76), 0.8) * 1.15;                                 // (laid flat a blade shows its pale back: less green than it stood, and the track a lighter way through the grass, not a green one)
    g.alb = mix(g.alb, mix(lf, vec3(0.3, 0.27, 0.17), 0.2 + 0.4 * stk * stk) * (0.6 + 0.75 * stk) * (0.85 + 0.3 * n), min(lay, 1.0) * 0.9);   // (and the straw of its stems, which the standing grass hides)
    N = normalize(N + vec3(-dir.y, 0.0, dir.x) * (stk - 0.5) * 0.35 * lay * (1.0 - smoothstep(0.012, 0.04, foot))); }
  g.rough = mix(g.rough, 0.6, 0.5 * pr * bare); g.spec = mix(g.spec, 0.2, 0.5 * pr * bare);
  g.turf *= 1.0 - 0.9 * torn; g.grass *= 1.0 - torn; g.sw *= 1.0 - 0.85 * pr; g.ao *= 1.0 - 0.25 * pr; g.tuft *= 1.0 - 0.55 * lay;
  return lay;
}
/** The crabs' prints in the sand: pricks and scratches a few millimetres deep, which show by the low sun's light on their sides,
 *  and from further off a trail a hand or two wide, where the sand is turned up darker. */
void crabMark(vec3 p, float foot, inout vec3 N, inout Gnd g){
  vec2 d = abs(p.xz - uPrintB.yz); if (max(d.x, d.y) > uPrintB.w - 0.05) return;
  vec2 c = textureLod(uPrintT, p.xz * uPrintB.x, 0.0).rg; if (c.g < 0.004) return;
  const float e = 0.008; float near = 1.0 - smoothstep(0.006, 0.02, foot), hx = textureLod(uPrintT, (p.xz + vec2(e, 0.0)) * uPrintB.x, 0.0).r - textureLod(uPrintT, (p.xz - vec2(e, 0.0)) * uPrintB.x, 0.0).r, hz = textureLod(uPrintT, (p.xz + vec2(0.0, e)) * uPrintB.x, 0.0).r - textureLod(uPrintT, (p.xz - vec2(0.0, e)) * uPrintB.x, 0.0).r;
  float pit = clamp((0.502 - c.r) * 12.75 / 4.0, 0.0, 1.2);                                                    // how deep, in parts of 4 mm
  N = normalize(N - vec3(hx, 0.0, hz) * 0.01275 / (2.0 * e) * 1.5 * near);
  g.alb *= 1.0 - 0.42 * pit * near - 0.22 * c.g * mix(0.35, 1.0, smoothstep(0.004, 0.02, foot)); g.ao *= 1.0 - 0.4 * pit * near; }
/** The pad's two floodlights, on their masts either side of the mount: their light on a surface. */
vec3 padLamp(int i){ vec2 l = rot(-uPadW.w) * vec2(-17.2, i == 0 ? 16.0 : -16.0); return uPadW.xyz + vec3(l.x, 20.6, l.y); }
vec3 floods(vec3 p, vec3 N){
  float k = uVeh.w - 1.0; vec3 E = vec3(0.0); if (k < 0.01 || uPadW.x > 1e5) return E;
  for (int i = 0; i < 2; i++) { vec3 d = padLamp(i) - p; float r2 = dot(d, d); if (r2 < 6.0e5) E += vec3(1.0, 0.86, 0.66) * k * 1000.0 * max(dot(N, d) * inversesqrt(r2), 0.0) / (r2 + 4.0); }
  return E;
}
/** The cloud the engines raise: steam and dust thrown out along the ground from the mount, heaping into billows as it rolls, and
 *  carried off downwind. Lit like a cumulus by the sun and the sky, and from inside by the flame. */
vec4 padCloud(vec3 ro, vec3 rd, float tHit, float jit){
  float age = uSite.w; if (age < 0.0 || age > 70.0) return vec4(0.0);
  float Rs = 9.0 + 23.0 * sqrt(age), Hs = 3.0 + 4.4 * sqrt(age), thin = 1.0 - exp(-age / 24.0);
  vec3 c0 = uPadW.xyz + vec3(WIND.x, 0.0, WIND.y) * age * 1.3;
  vec2 b = sphere(ro, rd, c0, Rs * 1.15); if (b.y < 0.0) return vec4(0.0);
  float t0 = max(b.x, 0.0), t1 = min(b.y, tHit); if (t1 <= t0) return vec4(0.0);
  const int N = 36; float dt = (t1 - t0) / float(N), T = 1.0; vec3 L = vec3(0.0);
  vec3 sunC = sunCol(); float mu = dot(rd, uSun);
  vec3 eS = vec3(Rs * 0.85, Hs * 1.7, Rs * 0.85), sS = uSun / eS; float aS = dot(sS, sS);            // (the heap as a dome, for the light's way through it)
  for (int i = 0; i < N; i++) {
    if (T < 0.02) break;
    vec3 pm = ro + rd * (t0 + dt * (float(i) + jit)), x = pm - c0; if (x.y < -0.5) continue;
    float r = length(x.xz); vec3 out3 = vec3(x.x, 0.0, x.z) / max(r, 0.1);
    vec3 q = x - out3 * age * 1.6 + vec3(0.0, -age * 0.8, 0.0);                                  // the lumps roll outward and up
    float big = textureLod(uN3, q * 0.021, 0.0).r, mid = textureLod(uN3, q * 0.07 + 0.3, 0.0).g, fine = textureLod(uN3, q * 0.24 + 0.6, 0.0).b;
    float heap = textureLod(uN3, vec3(q.x, 0.37, q.z) * 0.055 + 0.11, 0.0).r;                      // each billow a dome of its own height
    float u = r / Rs, top = Hs * (0.22 + 1.7 * smoothstep(0.28, 0.72, heap) + 0.4 * big) * mix(0.45, 1.0, smoothstep(0.1, 0.6, u)) * sqrt(max(1.0 - u * u * u * u, 0.0));
    float shape = (1.0 - smoothstep(0.6, 1.0, u + (big - 0.5) * 0.45)) * (1.0 - smoothstep(top * 0.25, top, x.y)) * smoothstep(2.0, 8.0, r);
    float hy = clamp(x.y / max(top, 0.1), 0.0, 1.0);                                                 // (how far up its own billow: the tops are torn into wisps by the air they climb into)
    float d = smoothstep(0.34 + 0.4 * thin, 0.5 + 0.4 * thin, shape * (0.34 + 1.0 * mid) - (1.0 - fine) * (0.24 + 0.3 * smoothstep(0.35, 1.0, hy)) - 0.12 * smoothstep(0.5, 1.0, hy) * (1.0 - mid)) * smoothstep(0.0, 1.0, age) * 0.42 * smoothstep(0.0, 1.5, x.y + 1.5 * big);   // (its foot feathers into the ground)
    if (d < 1e-3) continue;
    float sh = textureLod(uN3, (q + uSun * 5.0) * 0.07 + 0.3, 0.0).g, lit = clamp(0.15 + (mid - sh) * 5.0 + 0.6 * clamp(x.y / max(top, 0.1), 0.0, 1.0), 0.04, 1.4);
    vec3 xs = x / eS; float bq = dot(xs, sS), ex = max((-bq + sqrt(max(bq * bq - aS * (dot(xs, xs) - 1.0), 0.0))) / aS, 0.0);   // how far the sun's light has come through the cloud to here:
    lit *= mix(0.2, 1.1, exp(-ex * 0.06));                                                       // seen against the sun its heart is dark and its rims and fringes shine
    vec3 lum = sunC * (0.11 + 0.06 * hg(mu, 0.4)) * lit * smoothstep(-0.03, 0.05, uSun.y) + vec3(0.25, 0.29, 0.38) * SUN * 0.08 * gDay
             + lampsE(pm - uVeh.xyz, normalize(vec3(0.0, 3.0, 0.0) - x)) * mix(0.35, 0.06, smoothstep(8.0, 20.0, r)) * vec3(1.0, 0.85, 0.62) * (1.0 + 3.0 * exp(-x.y / 3.5) * (1.0 - smoothstep(4.0, 14.0, r)))   // (the flame's light deep in its foot,
               * exp(-max(length(pm - uVeh.xyz) - 6.0, 0.0) / 14.0)                                  //  put out by the cloud it comes through)
             + lampsE(pm - uVeh.xyz, vec3(0.0, 1.0, 0.0)) * 0.02 + floods(pm, vec3(0.0, 1.0, 0.0)) * 0.05;
    float Ts = exp(-d * dt); L += T * lum * (1.0 - Ts); T *= Ts;
  }
  return vec4(L, 1.0 - T);
}
/** Turf, earth and stones in the air behind the back wheel: each a small lump, drawn out along its path by the time the shutter is open. */
vec4 clodsAt(vec3 ro, vec3 rd, float tHit, float footK){
  if (uClodB.w <= 0.0) return vec4(0.0);
  vec2 bb = sphere(ro, rd, uClodB.xyz, uClodB.w); if (bb.y < 0.0 || bb.x > tHit) return vec4(0.0);
  float best = tHit, cov = 0.0, kind = 0.0, mist = 0.0; vec3 N = vec3(0.0, 1.0, 0.0);
  int nC = int(uClodN + 0.5);
  for (int i = 0; i < 64; i++) { if (i >= nC) break; vec4 c = uClod[i];
    vec3 s = uClodV[i].xyz, w0 = ro - c.xyz; float aa = dot(s, s), sb = dot(s, rd), dd = dot(s, w0), ee = dot(rd, w0);
    float k = clamp((dd - ee * sb) / max(aa - sb * sb, 1e-6), 0.0, 1.0), t = sb * k - ee; if (t < 0.05 || t > best) continue;
    vec3 off = ro + rd * t - c.xyz - s * k; float d = length(off);
    // a clump of spray is drops, thick and white as it leaves the tyre and thinning to a mist as it spreads; one clump shows through another, so they are all added up
    if (uClodV[i].w >= 6.0) { float u = d / c.w; if (u < 1.0) { float a = sq(1.0 - u * u) * clamp(0.05 / c.w, 0.1, 0.85) * (0.3 + 0.7 * smoothstep(0.42, 0.7, textureLod(uN3, off * 6.0 + float(i) * 0.291, 0.0).g)); mist += a * (1.0 - mist); } continue; }
    float a = uClodV[i].w >= 5.0 ? sq(clamp(1.0 - d / c.w, 0.0, 1.0)) * fract(uClodV[i].w) * 0.55 * smoothstep(0.25, 0.65, textureLod(uN3, off / c.w * 0.45 + float(i) * 0.137, 0.0).r) :clamp((c.w - d) / (footK * t) + 0.5, 0.0, 1.0); if (a <= 0.0) continue;   // (a puff of dust where one came down has no edge)
    best = t; cov = a; kind = uClodV[i].w; N = normalize(off - rd * sqrt(max(c.w * c.w - d * d, 1e-8))); }
  vec4 sp = vec4(0.0);
  if (mist > 0.0) sp = vec4(vec3(0.8, 0.86, 0.9) / PI * (sunCol() * sunAt(uClodB.xyz, 1.2) * (0.3 + 0.45 * min(hg(dot(rd, uSun), 0.65), 10.0)) + skyAmb(vec3(0.0, 1.0, 0.0)) * 3.0), 1.0) * mist;   // the spray: white, and bright with the low sun through it
  if (cov <= 0.0) return sp;
  if (kind >= 5.0) { vec3 col = vec3(0.5, 0.44, 0.33) / PI * (sunCol() * sunAt(ro + rd * best, 1.2) * (0.3 + 0.3 * min(hg(dot(rd, uSun), 0.7), 10.0)) + skyAmb(vec3(0.0, 1.0, 0.0)) * 2.5); return sp + vec4(col * cov, cov) * (1.0 - sp.a); }   // the puff, lit as the trail is
  float f = fract(kind), thru = 0.0;
  vec3 alb = vec3(0.33, 0.29, 0.21) * (0.8 + 0.4 * f);
  if (kind < 1.0) { float g = smoothstep(-0.7, 0.6, dot(N, normalize(vec3(sin(f * 50.0), 0.4 + cos(f * 31.0), sin(f * 17.0)))) + sin(dot(N, vec3(7.0, 5.0, 9.0)) + f * 40.0) * 0.5); alb = mix(vec3(0.07, 0.05, 0.03), vec3(0.11, 0.15, 0.04), g); thru = 0.3 * g; }   // a sod: earth one side, grass the other
  else if (kind < 2.0) alb = vec3(0.1, 0.074, 0.045) * (0.7 + 0.6 * f);
  else if (kind < 3.0) alb = vec3(0.15, 0.14, 0.125) * (0.7 + 0.6 * f);
  else if (kind >= 4.0) { alb = mix(vec3(0.1, 0.16, 0.04), vec3(0.25, 0.22, 0.1), f * f); thru = 0.6; }                                                                                                      // a blade of grass, green or dry
  float sh = sunAt(ro + rd * best, 1.2);
  vec3 col = alb / PI * (sunCol() * (max(dot(N, uSun), 0.0) + thru * max(-dot(N, uSun), 0.0)) * sh + skyAmb(N) * 4.4);   // (the sun comes a little way through grass)
  return sp + vec4(col * cov, cov) * (1.0 - sp.a);
}
/** Dust thrown up behind the back wheel on dry ground: a trail that hangs in the low sun and drifts downwind. */
vec4 dustVol(vec3 ro, vec3 rd, float tHit, float jit){
  float amt = uRide.z + uWakeB.w; if (amt < 0.01 || uBike.x > 1e5) return vec4(0.0);
  float mi = uWakeB.w / amt;   // (in water the back tyre leaves a mist of fine drops behind it, not dust: lower, shorter, white, and lit gold against the sun, for drops throw the light on forwards more than dust does)
  vec2 fw = vec2(sin(uBike.w), -cos(uBike.w)); vec3 c = uBike.xyz + vec3(-fw.x, 0.0, -fw.y) * 9.0 + vec3(0.0, 1.3, 0.0);
  vec2 b = sphere(ro, rd, c, 11.0); if (b.y < 0.0 || b.x > tHit) return vec4(0.0);
  int ns = 6 + int(uLandK.z * 4.0 + 0.5); float t0 = max(b.x, 0.0), t1 = min(b.y, tHit), dt = (t1 - t0) / float(ns); float T = 1.0; vec3 L = vec3(0.0);
  // the trail stands up in the low sun, so it takes its light full on where the flat ground takes a glancing share of it; and fine
  // grains throw most of it on forwards, so with the sun behind it the dust is lit gold (one look at the sun, from the trail's middle)
  float mu = dot(rd, uSun), ph = 0.35 + 0.3 * hg(mu, 0.25) + 0.35 * min(hg(mu, 0.78), 14.0);
  vec3 sc = sunCol() * sunAt(c, 1.2) * smoothstep(-0.02, 0.03, uSun.y), amb = skyAmb(vec3(0.0, 1.0, 0.0));
  vec3 col = mix(vec3(0.6, 0.52, 0.4) * (sc * ph * 0.3 + amb * 2.5), vec3(0.88, 0.9, 0.93) * (sc * (0.3 + 0.25 * hg(mu, 0.3) + 0.6 * min(hg(mu, 0.85), 30.0)) * 0.3 + amb * 2.2), mi) / PI;
  for (int i = 0; i < 10; i++) { if (i >= ns) break;
    float tt = t0 + dt * (float(i) + jit); vec3 p = ro + rd * tt, q = p - uBike.xyz; float along = -dot(q.xz, fw) - 0.6, side = dot(q.xz, vec2(-fw.y, fw.x)); if (along < 0.0) continue;
    float w = 0.3 + along * mix(0.2, 0.16, mi), hgt = mix(0.22 + along * 0.13, 0.2 + along * 0.07, mi), y = p.y - max(gH(p.xz), 0.0); if (y < 0.0) continue;   // (over water, from its surface)
    side -= dot(WIND, vec2(-fw.y, fw.x)) * uLandK.w * 0.3 * along;                                               // it rises as it trails and the wind takes it aside: the ground it came from shows again under it
    float shape = exp(-sq(side / w)) * exp(-sq((y - min(mix(0.3, 0.12, mi) * along, 2.0) - 0.15 * mi) / hgt)) * smoothstep(0.1, mix(1.7, 0.5, mi), along) * exp(-along / mix(9.0, 3.2, mi)) * smoothstep(0.6, 5.0, tt);
    if (shape * amt < 0.004) continue;                                                                       // (outside the trail, which is most of the ball: the noise is not read)
    float n = textureLod(uN3, p * 0.2 + vec3(0.0, uTime * 0.05, uTime * 0.12), 0.0).r * 0.7 + textureLod(uN3, p * 0.6 - uTime * 0.07, 0.0).g * 0.3;
    float dens = shape * smoothstep(0.3, 0.75, n) * amt * mix(0.7, 0.85, mi);
    if (dens < 0.002) continue;
    float a = min(1.0 - exp(-dens * dt), 0.55);                                                                  // (no one look may hide all behind it: fewer looks would make it a wall)
    L += T * col * a; T *= 1.0 - a; if (T < 0.05) break;
  }
  return vec4(L, 1.0 - T);
}
/** Thistledown and midges in the evening air close to the eye: too small to see unless the low sun is behind them and sets them
 *  alight. They ride the air: the lattice they sit in drifts with the wind, and each bobs about in its cell. */
vec3 motes(vec3 ro, vec3 rd, float tHit, float footK){
  float mu = dot(rd, uSun); if (mu < 0.6 || uLandK.z < 0.35 || uSun.y < 0.0 || gTF > 1.2) return vec3(0.0);   // (near the ground only: none up on the crane)
  const float C = 1.5; vec3 L = vec3(0.0), last = vec3(1e9), drift = vec3(WIND.x, 0.05, WIND.y) * uLandK.w * uTime * 0.7;
  float ph = min(hg(mu, 0.8), 25.0);
  for (int i = 0; i < 8; i++) { float t = 2.0 + float(i) * 1.3; if (t > tHit) break;
    vec3 c = floor((ro + rd * t - drift) / C); if (c == last) continue; last = c;
    vec3 h = hash33(c + vec3(19.0, 7.0, 3.0)); if (h.x > 0.2) continue;
    vec3 x = (c + 0.2 + 0.6 * fract(h * 7.31)) * C + drift + 0.18 * vec3(sin(uTime * (0.6 + h.y) + h.z * 20.0), sin(uTime * (0.4 + h.z) + h.x * 30.0), cos(uTime * (0.5 + h.x) + h.y * 10.0));
    vec3 w = x - ro; float tt = dot(w, rd); if (tt < 0.4 || tt > tHit) continue;
    float sz = h.y < 0.5 ? 0.004 : 0.0015, r = max(sz, 1.6 * tt * footK), d = length(w - rd * tt);   // (down, or a midge; never drawn finer than a pixel and a half, and then the dimmer for it)
    float a = (1.0 - smoothstep(0.45 * r, r, d)) * sq(sz / r) * mix(0.12, 1.0, smoothstep(1.0, 3.0, r / sz));   // (one close enough to see whole is a pale wisp, not a second sun)
    if (a > 0.0) L += a * sunCol() * ph * (h.y < 0.5 ? 7.2 : 4.8) * sunAt(x, 0.5); }   // (down scatters the light it is in far more than its size: it is all fine hairs)
  return L;
}
/** The wind's ripples on water too thin to carry a swell: a pool on the platform, the shallows inside the reef. Short waves
 *  only, every way, in the patches the gusts make. The slope they give the surface, as the library's waveSlope gives it, and
 *  how it curves (lap: the slope's divergence, 1/m). */
vec2 rippleSlope(vec2 x, float foot, out float unres, out float lap){
  vec2 g = vec2(0.0); unres = 0.0; lap = 0.0; float lam = 2.6;
  vec4 nz = textureLod(uN2, x / 23.0 + uTime * vec2(0.004, 0.007), 0.0); vec2 xw = x + (nz.rg - 0.5) * 2.2; float gust = 0.25 + 1.5 * nz.r * nz.g * 2.0;
  for (int i = 0; i < 6; i++) {
    vec3 h = hash33(vec3(float(i) + 31.0, 5.0, 11.0));
    float ang = 0.35 + (h.x - 0.5) * 3.4, k = 6.2831853 / lam, ph = dot(vec2(cos(ang), sin(ang)), xw) * k + sqrt(9.81 * k) * 0.7 * uTime + h.z * 40.0;
    float sl = (0.014 + 0.004 * float(i)) * gust, keep = smoothstep(1.5, 3.5, lam / foot);
    g += vec2(cos(ang), sin(ang)) * sl * cos(ph) * (1.0 + 0.6 * sin(ph)) * keep; unres += sl * sl * 0.5 * (1.0 - keep);
    lap -= sl * k * sin(ph) * keep;   // (how the surface curves: a crest gathers the light under it, a trough spreads it)
    lam *= 0.62 + 0.14 * h.y;
  }
  return g;
}
/** The sea where the ray meets it: the library's open water, with the shore's own on top: turquoise over the shallows, and surf
 *  that runs in over the platform and leaves its lace behind. */
/** The wake on the water where the tyres went through it: the slope it gives the surface (x, z), and the white water churned
 *  up along the wheels' line, which breaks up and settles in a second or two (the third). The places the front tyre went
 *  through, one after another, are a line: the water it pushed aside runs out from that line at the speed of a ripple in
 *  shallow water, so behind a bike going faster than that the wake is a narrow V, a few low ripples on each arm, the leading
 *  one the highest. A place stirred on its own (the bike standing, a spill) spreads rings. All of it dies away in three seconds.
 *  Also how the wake curves the surface (lap, as rippleSlope's), and how thick the sand it stirred up hangs in the water 0..1. */
vec3 wakeAt(vec2 xz, float foot, out float lap, out float silt){
  vec3 r = vec3(0.0); lap = 0.0; silt = 0.0;
  if (uWakeB.z <= 0.0 || length(xz - uWakeB.xy) > uWakeB.z) return r;
  float keep = 1.0 - smoothstep(0.06, 0.25, foot), wob = (n2g(xz * 0.7) - 0.5) * 0.3;
  for (int i = 0; i < 24; i++) { vec4 a = uWake[i]; if (a.w <= 0.0) continue;
    vec4 b = uWake[i == 23 ? 0 : i + 1]; float gap = b.z - a.z; vec2 pa = xz - a.xy, ab = b.xy - a.xy; float h = 0.0;
    if (b.w > 0.0 && gap > 0.0 && gap < 0.4) { h = dot(pa, ab) / max(dot(ab, ab), 1e-4); if (h < 0.0 || h > 1.0) continue; }   // (the next place on the same run: this stretch of the line, and only abreast of it)
    float age = uTime - mix(a.z, b.z, h); if (age < 0.0 || age > 3.2) continue;
    vec2 d = pa - ab * h; float l = length(d), x = l - 0.3 - 1.25 * age + wob, k = mix(a.w, b.w, h);
    float env = exp(-x * x / (0.1 + 0.3 * age)) * min(k, 1.6) * exp(-age * 0.75) / (1.0 + 0.35 * l) * smoothstep(0.0, 0.15, age);
    r.xy += d / max(l, 0.05) * env * cos(x * 10.0 + 1.2) * 0.5 * keep; lap -= env * sin(x * 10.0 + 1.2) * 5.0 * keep;
    silt = max(silt, min(k, 1.0) * exp(-l * l / (0.2 + 0.8 * age)) * sq(max(0.0, 1.0 - age / 3.0)) * smoothstep(0.0, 0.3, age));   // the sand the tyre stirred off the bed: a cloud in the water along its line, spreading and settling
    r.z += min(k, 1.6) / 1.6 * exp(-l * l / (0.03 + 0.07 * age)) * exp(-age * 3.5) + min(k, 1.0) * 0.3 * exp(-x * x * 50.0) * max(0.0, 1.0 - age / 0.45); }   // (the white water: a strip half a metre wide behind the wheel, more the faster it goes, broken up by half a second and gone by under one; and a curl of white on each arm's leading ripple, beside the bike only)
  silt *= smoothstep(0.15, 0.6, n2g(xz * 0.45 + uTime * vec2(0.02, 0.03)) * 0.6 + 0.5 * silt);   // (in billows, not a smooth band)
  return r;
}
vec3 seaCol(vec3 ro, vec3 rd, float t, float jit, vec3 bedCol, float clear){
  vec3 p = ro + rd * t, V = -rd; float k = inLand(p.xz); vec4 L = landAt(p.xz);
  float bed = gH(p.xz), depth = max(p.y - bed, 0.0), cd = k > 0.0 ? mix(-400.0, L.g, k) : -400.0;
  vec3 pk = rd * t * 0.001; float cs = cloudLit(pk), foot = t * (2.0 * uTan / uRes.y) / max(-rd.y, 0.04);
  // the waves are the library's swell and chop
  // (inside the reef the swell and the chop have broken, and the shallows lie calmer; water a wheel can stand in carries no swell at all, only the wind's ripples)
  float unres = 0.0, deep = smoothstep(0.35, 0.8, depth); vec2 gs = vec2(0.0), pj = p.xz + (vec2(jit, fract(jit * 7.31 + 0.37)) - 0.5) * foot;   // (looked up somewhere else in the pixel each frame: far off, where the swell's lines are finer than a pixel, they would band)
  if (deep > 0.0) gs = waveSlope(pj, foot, unres) * (0.3 + 0.7 * smoothstep(0.0, 1.5, depth));
  if (deep < 1.0) { float ur, rl; vec2 gr = rippleSlope(pj, foot, ur, rl); gs = mix(gr, gs, deep); unres = mix(ur, unres, deep); }
  vec3 wk = gWk; gs += wk.xy;   // (main has looked it up)
  if (t < SURF_FAR) { float e = max(0.2, foot), s0 = surfAt(p.xz); vec2 ss = vec2(surfAt(p.xz + vec2(e, 0.0)) - s0, surfAt(p.xz + vec2(0.0, e)) - s0) / e; gs += ss / max(1.0, length(ss) / 0.8); }   // the surf's own slope (no steeper than a bore's face: at the swash's edge the next place may be bare sand)
  vec3 N = normalize(vec3(-gs.x, 1.0, -gs.y)); float rough = sqrt(1.3 * sqrt(unres) + 0.012 + 0.03 * min(gWkS + wk.z, 1.0)), foam = 0.0;   // (the stirred lane breaks the sky's image: a duller streak, as a wake reads from afar)
  if (foot < 60.0 && deep > 0.0) { float kk = (1.0 - smoothstep(1.5, 60.0, foot)) * deep;
    vec2 mi = (textureLod(uN2, p.xz / 7.0 + uTime * vec2(0.03, 0.02), 0.0).rg - 0.5) * 0.09 * kk; N = normalize(N + vec3(mi.x, 0.0, mi.y));
    float lc = log2(max(foot * 512.0 / 31.0, 1.0)), caps = textureLod(uN2, p.xz / 97.0 + uTime * 0.01, lc - 1.6).r * textureLod(uN2, p.xz / 31.0 - uTime * 0.013, lc).g;   // (no finer than a pixel shows: far off they fade out, and do not speckle)
    foam = smoothstep(0.40, 0.5, caps) * smoothstep(0.3, 0.7, textureLod(uN2, p.xz / 9.0, lc + 1.8).r) * 0.5 * kk; }                               // whitecaps: the evening's breeze
  // a sea the wind has roughened never mirrors the horizon: seen low, its facets lean towards the eye and show the sky higher up,
  // and the water's own blue comes through
  // (far off, though, it is near enough a mirror of the sky low down: the sunset's own colours, which is what carries it over the sea)
  float nv = max(dot(N, V), 0.02), F = min(0.02 + 0.98 * pow(1.0 - nv, 5.0) * (1.0 - rough * 0.85), mix(0.6, 0.85, smoothstep(2.0, 12.0, foot)));
  vec3 R = reflect(rd, N); R.y = abs(R.y) + 0.01 + 0.12 * rough; R = normalize(R);
  vec3 sky = skyAt(vec3(0.0, 1.0, 0.0), R) * mix(0.6, 1.0, cs), sc = sunCol(); float mus = max(uSun.y, 0.0);
  // the bike's own image in the water round it: dark against the evening sky, soft, and broken by the ripples (its wheels,
  // its engine and tank, and the rider's body and head, each as a ball: the ripples leave no more of its shape than that)
  if (t < 40.0 && uBike.x < 1e5 && uRide.x < 1.5) { vec4 bb = bikeBall();
    if (sphere(p, R, bb.xyz, bb.w).y > 0.0) { float lit = 1.0;
      for (int i = 0; i < 5; i++) { vec4 s = i == 0 ? vec4(0.0, 0.31, -0.68, 0.3) : i == 1 ? vec4(0.0, 0.33, 0.72, 0.31) : i == 2 ? vec4(0.0, 0.74, 0.02, 0.4) : i == 3 ? vec4(0.0, 1.22, -0.2, 0.29) : vec4(0.0, 1.6, -0.06, 0.15);
        vec3 c = uBike.xyz + (s.xyz - gBO) * gBM - p; float al = dot(c, R); if (al > 0.0) lit *= smoothstep(s.w * (0.8 - rough), s.w * (1.05 + rough), length(c - R * al)); }
      sky *= 0.15 + 0.85 * lit; } }
  vec3 H = normalize(uSun + V); float nh = max(dot(N, H), 0.0), a2 = rough * rough, a3 = 0.015; a2 *= a2;
  float D = a2 / (PI * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0)), D3 = a3 / (PI * pow(nh * nh * (a3 - 1.0) + 1.0, 2.0));
  D3 *= mix(0.9, 0.4 + 5.0 * step(0.9, hash12(floor(p.xz / max(foot, 0.3)) + floor(uTime * 6.0))), smoothstep(0.03, 0.12, foot));   // (glitter: a facet here and there flashes, and holds a few frames so the filter keeps it; close to, where a facet would be a square bigger than a pixel, the ripples drawn make the sparkle)   // and round the sun's own image a broad lobe (roughness 0.35): its path, every facet too small to see that tips towards it
  vec3 spec = sc * (min(D, 400.0) * sqrt(mus) * 0.55 + D3 * 0.05 * smoothstep(-0.01, 0.03, uSun.y)) * 0.25 / max(nv, 0.12) * (0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0)) * cs;
  vec3 E = sc * mus * cs + vec3(0.16, 0.27, 0.5) * SUN * 0.12 * gDay + gFlame;
  vec3 wc = mix(vec3(0.008, 0.034, 0.078), vec3(0.012, 0.052, 0.086), n2g(p.xz / 9100.0));
  // over the shelf the bed shows: pale sand and rock through green water, and the bed itself at the very edge
  float shal = (1.0 - smoothstep(0.3, 10.0, depth)) * step(-390.0, cd);
  wc = mix(wc, vec3(0.04, 0.215, 0.185), shal * 0.9);
  // (thin water lets the bed show, as it is lit: the red goes out of it first, and a couple of metres down the water's own colour
  // has taken over. Close to it is the bed itself, main's; further off, sand and rock in the same light)
  vec3 amb = skyAmb(vec3(0.0, 1.0, 0.0)), lowSun = sc * (mus + 0.25 * sqrt(max(1.0 - uSun.y * uSun.y, 0.0)) * smoothstep(-0.02, 0.05, uSun.y)) * cs;
  vec3 col = mix(wc * E / PI * 1.6, mix(vec3(0.27, 0.2, 0.17) / PI * (lowSun + amb * 4.0), bedCol, clear), exp(-depth * vec3(2.2, 1.1, 1.2)));
  col = mix(col, vec3(0.4, 0.32, 0.24) / PI * (lowSun * 0.8 + amb * 4.0), min(gWkS, 1.0) * (1.0 - exp(-depth * 14.0)) * 0.65);   // (the sand the wake stirred up: a cloud in the water the colour of the wet sand, a little milkier, lit through, hiding the bed: the trace that lasts)
  col = col * (1.0 - F) + sky * F + spec;
  // the surf: lines of white water that run in over the platform and leave their lace behind; white round every reef
  if (cd > -260.0 || depth < 2.5) {
    float fk = 1.0 - smoothstep(4.0, 30.0, foot), near = 0.0;
    // how open this water is to the swell (survey/land.ts: swell): in a pool or a channel on the platform nothing breaks, and it lies clean
    float op = openAt(p.xz), ex = smoothstep(0.05, 0.45, op);
    if (ex > 0.0) {
    // where the swell breaks: along the shore, and over the edge of a reef; the pools inside a reef lie still, with only a lace of foam round them
    float open = smoothstep(0.35, 0.6, n2(p.xz / 57.0 + 0.3) + 0.25 * sin(uTime * 0.11 + p.x * 0.02));
    float thin = smoothstep(0.01, 0.1, depth), zone = max(max(smoothstep(-150.0, -30.0, cd + (n2g(p.xz / 80.0) - 0.5) * 60.0), (1.0 - smoothstep(0.4, 2.2, depth)) * 0.45 * open), smoothstep(2.4, 1.2, depth) * 0.9) * ex * thin, awash = (1.0 - smoothstep(0.05, 0.7, depth)) * 0.35 * open * ex * thin;   // (thin: the swash's film over the sand carries none of the surf's foam)
    // the swash over the sand is glassy: white along its edge as it runs up (a thin lace as it drains back), half a metre wide whatever the slope, and white in patches as the bore arrives
    float swF = 0.0; if (bed > -0.1 && op > 0.02) { vec3 sw = swash(p.xz, cd, op); float sl = max(length(vec2(landAt(p.xz + vec2(1.0, 0.0)).r, landAt(p.xz + vec2(0.0, 1.0)).r) - L.r), 0.004);
      swF = ex * max((1.0 - smoothstep(0.0, min(0.025, sl * 0.5), sw.x - bed)) * (sw.z < 0.12 ? 0.8 : 0.3), 0.45 * (1.0 - smoothstep(0.0, 0.1, sw.z))); }
    if (fk > 0.0) {
      // foam is a web: bubbles in rafts with holes between them, which open as it dies until only threads are left. How much
      // of it there is at a place says how far the web has closed over
      float lf = log2(max(foot * sqrt(max(-rd.y, 0.04)) * 512.0 / 5.3, 1.0)); vec4 la = textureLod(uN2, p.xz / 19.0 + uTime * vec2(0.006, 0.01), max(lf - 1.8, 0.0));
      float web = clamp(1.5 * (1.0 - textureLod(uN2, (p.xz + (la.rg - 0.5) * 3.0) / 5.3 - uTime * vec2(0.01, 0.006), lf).b) * (0.55 + 0.9 * (1.0 - la.b)) - 0.1, 0.0, 1.0);
      float w = surfPh(p.xz, cd) + (la.r - 0.5) * 0.05, f = smoothstep(0.1, 0.9, w);
      // each line of white water: its front, the tumbling face of the bore, is all white down to its toe; behind it the foam it leaves thins away until the next comes
      float amt = zone * (max(f * f * f, 0.22) + 0.4 * smoothstep(0.9, 0.95, w));
      amt = max(amt, max(smoothstep(-7.0, -0.5, cd) * ex, awash) * (0.42 + 0.2 * sin(uTime * 0.7 + cd * 0.6)));                // and the lace along the water's edge
      amt = max(amt, swF);
      near = mix(smoothstep(1.0 - amt, 1.2 - amt, web) * (0.62 + 0.38 * web), amt * 0.8, smoothstep(2.0, 5.0, lf));   // (further off than its holes show, as much white as there is foam)
    }
    // from a cliff top or the air the lines run together: a pale band that follows the shore and rings every reef, which is how this coast shows from any distance
    float band = clamp(zone * (0.16 + 0.3 * n2(p.xz / 130.0 + uTime * 0.004)) + smoothstep(-30.0, -3.0, cd) * (0.3 + 0.35 * n2g(p.xz / 47.0 + uTime * 0.01)) * ex + awash * 0.45 + swF * 0.6, 0.0, 0.8);
    foam = max(foam, mix(band, near, fk)); }
  }
  if (wk.z > 0.01) { float wn = 0.25 + 0.55 * n2g(p.xz * 1.1 + uTime * 0.05) + 0.45 * n2g(p.xz * 0.21 - uTime * 0.02);
    foam = max(foam, smoothstep(1.15 - wk.z, 1.5 - wk.z, wn) * 0.5); }   // (the churned water: bubbles over dark water, the water showing through, in rafts and holes as it settles)
  // (foam is lit as the sand beside it is: by the sun, low as it is, and by the whole evening sky)
  return mix(col, vec3(0.8) / PI * (lowSun + amb * 2.8 + gFlame), clamp(foam, 0.0, 0.92));
}
`;

const SURVEY_MAIN = /* glsl */ `
// the bike and its rider at a point of their skin, m what it is there (main: where a ray met them, and along their outline)
vec3 bodyShade(vec3 p, vec3 rd, float m, vec3 pk){
  vec3 q = gMan ? manLocal(p) : bikeLocal(p); vec2 e = vec2(0.0012, -0.0012);
  vec3 Nl = normalize(e.xyy * bodySD(q + e.xyy).x + e.yyx * bodySD(q + e.yyx).x + e.yxy * bodySD(q + e.yxy).x + e.xxx * bodySD(q + e.xxx).x);
  vec3 N = gMan ? Nl * gRM : Nl * gBM;
  float ao = clamp(0.3 + 9.0 * bodySD(q + Nl * 0.07).x, 0.25, 1.0) * (gMan ? 0.9 : 0.6 + 0.4 * smoothstep(0.0, 0.9, q.y));
  float sh = sunAt(p + N * 0.05, 3.0) * cloudLit(pk) * propShade(p, vec2(1e9)); gRimSh = sh;
  { float t = 0.03, s = 1.0; gLite = true; vec3 lo = q + Nl * 0.008, ls = (gMan ? gRM : gBM) * uSun; for (int i = 0; i < 14; i++) { float d = bodySD(lo + ls * t).x; s = min(s, 14.0 * d / t); t += clamp(d, 0.02, 0.3); if (s < 0.03 || t > 2.6) break; } gLite = false; sh *= clamp(s, 0.0, 1.0); }
  return shadeBike(q, Nl, N, rd, m, sh, ao);
}
void main(){
  Rc = RG + uAlt; Cc = vec3(0.0, -Rc, 0.0); gDay = smoothstep(-0.14, 0.04, uSun.y) * 0.985 + 0.015;
  gSunC = sunT(0.05, uSun.y) * SUN; gSunA = sunT(0.5, uSun.y); gDusk = 1.0 - smoothstep(0.03, 0.45, uSun.y);
  vec2 pc = (gl_FragCoord.xy + uJit - 0.5 * uRes) / (0.5 * uRes.y);
  vec3 rd = normalize(uCamM * vec3(pc * uTan, 1.0)), ro = uCam;
  float jit = ign(gl_FragCoord.xy, uFrame), jit2 = ign(gl_FragCoord.yx + 17.0, uFrame);
  gTF = mix(1.0, 2.2, smoothstep(12.0, 40.0, ro.y + drop(ro.xz) - max(gH(ro.xz), 0.0)));   // from the air (the last shot's crane) there is time to draw the clumps further out than from the saddle
  float footK = 2.0 * uTan / uRes.y;      // a pixel's width at a metre
  // ---- what the ray meets: the land (and the sea bed), the sea, the bike, the sheep, the marks, the pad and the rocket
  float tG = marchLand(ro, rd, 42000.0, jit), tS = seaHit(ro, rd, jit), skim = gSkim, skimD = gSkimD;
  float tHit = min(tG, tS); int what = tHit > 1e8 ? 0 : (tS < tG ? 2 : 1);
  // the sea met under dry ground (its surface runs on under the land): the land's march gave up short of the land, and the ray
  // went into it between there and here. Bisected, that is where it met it. (Without this a long ray over a crest or across a bay
  // could end on the sea, and the land beyond showed a flat, pale sheet of the sky's reflection)
  // (close to, the march never falls short)
  if (what == 2 && tS > max(gEndT, 30.0) && gH((ro + rd * tS).xz) > 1.0) { float a = gEndT, b = tS; for (int k = 0; k < 12; k++) { float m = 0.5 * (a + b); if (above(ro + rd * m) < 0.0) b = m; else a = m; } tG = tHit = b; what = 1; }
  // the swash's sheet over the sand is too thin for the sea's steps to be sure of: where the ray meets low ground on a shore open
  // to the swell, the swash is asked whether it lies over the place now, and if it does the sea is drawn there, at the sheet's face
  vec3 qg = ro + rd * tG;   // (the place's height is asked first: most ground stands well over the reach of any swash)
  if (what == 1 && tG < SURF_FAR && qg.y < SWASH_R + 0.3) { vec4 Lq = landAt(qg.xz);
    if (Lq.r > -0.05 && Lq.r < SWASH_R && inLand(qg.xz) >= 1.0) { float op = textureLod(uSeaT, landUV(qg.xz), 0.0).r; if (op > 0.02 && swash(qg.xz, Lq.g, op).x > Lq.r) { tHit = tG - min(0.015 / max(-rd.y, 0.03), 0.5); what = 2; } } }
  float tB = 1e9, mB = 0.0, tO = 1e9, mO = 0.0, rO = 1e9;   // (tO, mO, rO: where the ray went closest by the bike without meeting it, and how close, in pixels)
  if (uBike.x < 1e5) { riderPose(); vec4 bb = bikeBall(); vec2 b = sphere(ro, rd, bb.xyz, bb.w);
    gLampK = uRide.x < 1.5 ? smoothstep(0.052, 0.009, uSun.y) : 0.0;                                   // (it is on all the time, and shows once the sun is under three degrees; not with the bike on its side)
    if (gLampK > 0.0) { gLampP = uBike.xyz + (vec3(0.0, 0.905, 0.6) - gBO) * gBM; gLampF = normalize(vec3(sin(uBikeK.w) * 0.6, -0.1, 1.0) * gBM); }
    if (b.y > 0.0 && b.x < tHit) { vec3 lo = bikeLocal(ro), ld = gBM * rd; float t = max(b.x, 0.0); for (int i = 0; i < 110; i++) { vec2 d = bikeSD(lo + ld * t); if (d.x < 0.0005 * t + 0.0006) { tB = t; mB = d.y; break; } float r = d.x / (footK * t); if (r < rO) { rO = r; tO = t; mO = d.y; } t += d.x * 0.92; if (t > b.y) break; } }
    // (and the rider, where a spill has thrown him)
    if (uRide.x > 1.5) { b = sphere(ro, rd, uFall.xyz, 1.5);
      if (b.y > 0.0 && b.x < min(tHit, tB)) { vec3 lo = manLocal(ro), ld = gRM * rd; float t = max(b.x, 0.0); for (int i = 0; i < 90; i++) { vec2 d = manSD(lo + ld * t); if (d.x < 0.0005 * t + 0.0006) { if (t < tB) { tB = t; mB = d.y; gMan = true; } break; } t += d.x * 0.92; if (t > b.y) break; } } } }
  if (tB < tHit) { tHit = tB; what = 3; }
  float tE = 1e9, mE = 0.0; int iE = 0;
  // (wool has no hard outline: a ray stops a little short of it, by its own chance)
  for (int g = 0; g < 4; g++) { vec4 G = uStockG[g]; if (G.z <= 0.0) break; if (!stockNear(G, ro.xz, rd.xz)) continue; for (int j = int(G.w); j < stockTo(G); j++) { vec4 s = stockRow(j, 0); vec2 b = sphere(ro, rd, s.xyz, s.w);
    if (b.y > 0.0 && b.x < min(tHit, tE)) { stockSet(j); vec3 lo = stockP(ro, 1.0), ld = stockP(rd, 0.0); float t = max(b.x, 0.0); gFleece = t < 16.0;
      for (int i = 0; i < 64; i++) { vec2 d = stockSD(lo + ld * t); d.x *= gSz; if (d.x < 0.0008 * t + 0.0012 + (d.y < 40.5 ? 0.009 * jit2 : 0.0)) { if (t < tE) { tE = t; mE = d.y; iE = j; } break; } t += d.x * 0.8; if (t > b.y) break; } } } }
  if (tE < tHit) { tHit = tE; what = 4; }
  float tCb = 1e9, mCb = 0.0; int iCb = 0;
  if (uCrabG.z > 0.0 && stockNear(uCrabG, ro.xz, rd.xz)) for (int j = 0; j < int(uCrabG.w); j++) { vec4 s = stockRow(j, 11); vec2 b = sphere(ro, rd, s.xyz + vec3(0.0, 0.06 * s.w, 0.0), 0.275 * s.w);
    if (b.y > 0.0 && b.x < min(tHit, tCb)) { crabSet(j); vec3 lo = crabP(ro, 1.0), ld = crabP(rd, 0.0); float t = max(b.x, 0.0);
      for (int i = 0; i < 48; i++) { vec2 d = crabSD(lo + ld * t) * vec2(gCs, 1.0); if (d.x < 0.0007 * t + 0.0004) { if (t < tCb) { tCb = t; mCb = d.y; iCb = j; } break; } t += d.x * 0.85; if (t > b.y) break; } } }
  if (tCb < tHit) { tHit = tCb; what = 12; }
  float tM = 1e9, mM = 0.0; int iM = 0;
  for (int j = 0; j < 7; j++) { vec4 s = uMarks[j]; if (s.x > 1e5) continue; vec2 b = sphere(ro, rd, s.xyz + vec3(0.0, 1.4, 0.0), 1.7);
    if (b.y > 0.0 && b.x < min(tHit, tM)) { float t = max(b.x, 0.0); for (int i = 0; i < 40; i++) { vec2 d = markSD(ro + rd * t - s.xyz, s.w, float(j) * 1.7); if (d.x < 0.0006 * t + 0.001) { if (t < tM) { tM = t; mM = d.y; iM = j; } break; } t += d.x; if (t > b.y) break; } } }
  if (tM < tHit) { tHit = tM; what = 5; }
  float tR = 1e9, mR = 0.0; int iR = 0;
  for (int j = 0; j < 5; j++) { if (uBirdK[j].x < 0.5) continue; vec2 b = sphere(ro, rd, uBird[j].xyz, 0.82);
    if (b.y > 0.0 && b.x < min(tHit, tR)) { vec3 lo = birdP(ro - uBird[j].xyz, j), ld = birdP(rd, j); float t = max(b.x, 0.0);
      for (int i = 0; i < 40; i++) { vec2 d = birdSD(lo + ld * t, uBirdK[j]); if (d.x < 0.0009 * t + 0.0008) { if (t < tR) { tR = t; mR = d.y; iR = j; } break; } t += d.x * 0.75; if (t > b.y) break; } } }
  if (tR < tHit) { tHit = tR; what = 11; }
  float tP = 1e9, mP = 0.0;
  if (uPadW.x < 1e5) { vec2 b = sphere(ro, rd, uPadW.xyz + vec3(0.0, 10.0, 0.0), 100.0);
    if (b.y > 0.0 && b.x < tHit) { float t = max(b.x, 0.0); for (int i = 0; i < 90; i++) { vec2 d = mapPad(padP(ro + rd * t)); if (d.x < 0.0012 * t) { tP = t; mP = d.y; break; } t += d.x; if (t > b.y) break; } } }
  if (tP < tHit) { tHit = tP; what = 6; }
  float tV = 1e9, mV = 0.0;
  if (uVeh.w > 0.5) { vec2 b = sphere(ro, rd, uVeh.xyz + vec3(0.0, 2.4, 0.0), 10.5);
    if (b.y > 0.0 && b.x < tHit) { float t = max(b.x, 0.0); for (int i = 0; i < 80; i++) { vec2 d = mapStack(ro + rd * t - uVeh.xyz); if (d.x < 0.0008 * t) { tV = t; mV = d.y; break; } t += d.x; if (t > b.y) break; } } }
  if (tV < tHit) { tHit = tV; what = 7; }
  float tX = 1e9;
  if (uBox.x < 1e5) { vec2 b = sphere(ro, rd, uBox.xyz + vec3(0.0, 1.3, 0.0), 3.7);
    if (b.y > 0.0 && b.x < tHit) { float t = max(b.x, 0.0); for (int i = 0; i < 56; i++) { float d = boxSD(boxP(ro + rd * t)); if (d < 0.0008 * t + 0.001) { tX = t; break; } t += d * 0.9; if (t > b.y) break; } } }
  if (tX < tHit) { tHit = tX; what = 8; }
  if (uStar.x < 1e5) { vec2 b = sphere(ro, rd, uStar.xyz, STAR_R); if (b.x > 0.0 && b.x < tHit) { tHit = b.x; what = 10; } }
  if (skim > 0.0 && skim < tHit - 1.5 && skim < mix(TUFT0, TUFT1, jit2) * gTF) { float tQ = tuftsOn(ro, rd, skim - 6.0, min(skim + 6.0, tHit), 0.0, 0.0, skimD, footK, jit); if (tQ > 0.0) { tHit = tQ; what = 9; } }   // tussock on a crest the ray has just cleared
  { float tQ = props(ro, rd, tHit, jit, jit2, footK); if (tQ < tHit) { tHit = tQ; what = 9; } }
  { float lim = mix(BUSH0, BUSH1, jit2), tQ = -1.0;                 // the bush close to: its skin is sprays of leaves, where a ray meets the canopy and where it clears a crest of it by little
    if (skim > 0.0 && skim < min(tHit, lim)) tQ = bushI(ro, rd, skim, tHit, footK, jit);
    if (tQ < 0.0 && what == 1 && tHit < lim) tQ = bushI(ro, rd, tHit, tHit + 2.5, footK, jit);
    if (tQ > 0.0) { tHit = tQ; what = 9; } }

  // thin water is clear: where the sea lies shallow over its bed, close to, the bed is drawn as the land is (at the place the
  // light comes up from, which the water bends towards the eye), and the water is laid over it (seaCol)
  bool sea = what == 2; float clear = 0.0; vec3 pBed = vec3(0.0);
  if (sea) gWk = wakeAt((ro + rd * tHit).xz, tHit * (2.0 * uTan / uRes.y) / max(-rd.y, 0.04), gWkL, gWkS);
  if (sea && tHit < 60.0) { vec3 q = ro + rd * tHit; float d = max(q.y - gH(q.xz), 0.0);
    if (d < 2.0) {
      // the ripples and the wake tilt the surface, so the bed under it wavers; and they gather the sun's light into a net of bright
      // lines on it, the brighter the deeper it lies, to a point (each crest is a lens). The light came in from the sun's side,
      // bent steeper by the water: the net is that of the surface a little sunward of the place
      float ur, rl, rk = 1.0 - smoothstep(0.35, 0.8, d), fq = tHit * footK; vec2 sl = rippleSlope(q.xz, fq, ur, rl) * rk * 2.5 + gWk.xy;   // (the ripples steeper than drawn: they stand for the finer ones on them)
      vec3 Tr = refract(rd, normalize(vec3(-sl.x, 1.0, -sl.y)), 0.75); q += Tr * d / max(-Tr.y, 0.2); pBed = vec3(q.x, gH(q.xz), q.z);
      clear = (1.0 - smoothstep(1.2, 2.0, d)) * (1.0 - smoothstep(30.0, 60.0, tHit)); what = 1;
      float ss = length(uSun.xz) / 1.33; rippleSlope(pBed.xz + normalize(uSun.xz + 1e-5) * d * ss / sqrt(1.0 - ss * ss), fq, ur, rl);
      gCaus = mix(1.0, clamp(1.0 / max(abs(1.0 + CAUS_K * d * (rl * rk + gWkL)), 0.25), 0.3, 3.6), (1.0 - smoothstep(0.008, 0.03, fq)) * smoothstep(0.0, 0.03, d)); } }   // (brightest along the lines where the light comes to a focus; further off than those lines are fine, the bed's light only)
  vec3 p = ro + rd * tHit, V = -rd, col; float depth = 3000.0, foot = tHit * footK;
  if (clear > 0.0) p = pBed;
  vec3 pk = rd * tHit * 0.001;
  if (uVeh.w > 0.5 && what != 0) gFlame = (lampsE(p - uVeh.xyz, vec3(0.0, 1.0, 0.0)) + floods(p, vec3(0.0, 1.0, 0.0))) * (what == 7 ? 0.0 : 1.0);
  if (gLampK > 0.0 && what != 0 && what != 2 && what != 3) { vec3 d = normalize(gLampP - p); gFlame += lampE(p, d) * (0.35 + 0.4 * max(d.y, 0.0)); }   // the headlamp ahead (grass, sheep, scrub: what it lights stands up into the beam)
  if (what == 0) {
    // ---- the sky: the sun's disc, the stars once it is down
    col = vec3(0.0); float sd = dot(rd, uSun);
    if (sd > 0.9999) { vec3 sx = normalize(cross(uSun, vec3(0.0, 1.0, 0.0)) + 1e-6), sy = cross(sx, uSun); float fl = mix(0.86, 0.97, smoothstep(0.0, 0.06, uSun.y));   // the sun's disc: darker to its edge, and this low squashed by the air's bending of the light
      vec2 o = vec2(dot(rd, sx), dot(rd, sy) / fl) / 0.0089; float r2 = dot(o, o);
      col += vec3(1.0, 0.86, 0.66) * SUN * 60.0 * (1.0 - smoothstep(0.78, 1.0, r2)) * (1.0 - 0.55 * (1.0 - sqrt(max(1.0 - r2, 0.0)))); }
    if (uSky.z > 0.0) { vec3 sr = rd; sr.xy = rot(uSky.w) * sr.xy; col += stars(normalize(vec3(sr.x, sr.y, sr.z))) * 1.6 * uSky.z; }
  } else if (what == 2) {
    col = vec3(0.0);
  } else if (what == 1) {
    // ---- the land
    float k = inLand(p.xz); vec4 L = landAt(p.xz);
    vec3 N = landN(p.xz, clamp(foot * 1.5, 0.7, 40.0)), Ng = N;
    float tT = -1.0; if (clear <= 0.0 && tHit < mix(TUFT0, TUFT1, jit2) * gTF) { gTuftB = max(L.b, 0.0) * k; tT = tufts(ro, rd, Ng, tHit, 1e9, footK, jit); }
    if (tT > 0.0) { col = propCol(ro + rd * tT, rd, pk); depth = tT < 60.0 ? -tT : tT * 0.001; } else {
    Gnd g = landMat(p, rd, N, tHit, foot, L, k);
    float hs = swardH(g), lay = tHit < 70.0 && clear <= 0.0 ? tyreMark(p, foot, N, g) : 0.0; if (uPrintB.x > 0.0 && tHit < 30.0 && clear <= 0.0) crabMark(p, foot, N, g);   // (clear: this is the bed under shallow water, which keeps no track and has no grass, and nothing that stands throws a shadow down to it but the bike)
    vec2 wob = clear > 0.0 ? (textureLod(uN2, p.xz / 11.0 + 0.17, 0.0).rg - 0.5) * 4.0 : vec2(0.0);   // (under water the shadows of the rocks beside it lie across the bed for metres, and their edge would show the land's table straight: it is broken as the rock's own would be)
    float sh = sunAt(p + vec3(wob.x, 0.06, wob.y), 1.2); if (sh > 0.01) sh *= cloudLit(pk);
    if (clear > 0.0) sh *= gCaus;   // (the bed under thin water: the light the ripples gather)
    { vec2 da = p.xz - uTyre.xy, db = p.xz - uTyre.zw; float d2 = min(dot(da, da), dot(db, db)); g.ao *= 1.0 - 0.6 * exp(-d2 * 60.0); sh *= 1.0 - 0.85 * exp(-d2 * 260.0); }   // under each tyre, where it stands: no light gets in
    if (tHit > TUFT0 * 0.6 * gTF && tHit < 900.0 * gTF && g.turf > 0.3 && k >= 1.0) {   // the clumps in the pasture, further off than their leaves are drawn
      vec3 tf = tuftFar(p.xz, L, foot); float on = smoothstep(TUFT0 * 0.6 * gTF, TUFT1 * gTF, tHit) * (1.0 - smoothstep(500.0 * gTF, 900.0 * gTF, tHit)) * g.turf;
      g.alb = mix(g.alb, tf.z > 8.5 ? vec3(0.2, 0.14, 0.08) : tf.z > 7.5 ? vec3(0.045, 0.08, 0.035) : vec3(0.23, 0.205, 0.105), tf.x * on * 0.9); if (uLandK.z <= 0.5 || tHit >= 400.0) sh *= 1.0 - 0.6 * tf.y * (1.0 - tf.x) * on; }
    if (uLandK.z > 0.5 && tHit < 400.0 && k >= 1.0 && g.turf > 0.3 && sh > 0.02) sh *= mix(tuftShade(p.xz, L), 1.0, smoothstep(260.0, 400.0, tHit));   // each clump's long shadow
    if (tHit < 40.0) sh *= bikeShadow(p + N * 0.03);
    if (tHit < 420.0 && sh > 0.02 && clear <= 0.0) sh *= mix(propShade(p + vec3(0.0, 0.04, 0.0), vec2(1e9)), 1.0, smoothstep(280.0, 420.0, tHit));
    if (uBox.x < 1e5) { vec2 c = sphere(p, uSun, uBox.xyz + vec3(0.0, 1.3, 0.0), 3.7); if (c.y > 0.0) { float t = max(c.x, 0.1), s = 1.0; for (int i = 0; i < 14; i++) { float d = boxSD(boxP(p + uSun * t)); s = min(s, 10.0 * d / max(t - max(c.x, 0.0) + 0.5, 0.5)); t += clamp(d, 0.08, 1.2); if (s < 0.02 || t > c.y) break; } sh *= clamp(s, 0.0, 1.0); } }
    if (tHit < 400.0 && clear <= 0.0 && sh > 0.01) for (int g = 0; g < 4; g++) { vec4 G = uStockG[g]; if (G.z <= 0.0) break; if (length(p.xz - G.xy) > G.z + 23.0 || !stockNear(G, p.xz, uSun.xz)) continue; for (int j = int(G.w); j < stockTo(G); j++) { vec4 s = stockRow(j, 0);        // each head of stock's shadow: her own near to, legs and all; further off a soft blob laid along the sun's line
      vec3 c = s.xyz - p; float k = step(1.0, s.w), al = dot(c, uSun); if (al < -s.w) continue; float d = length(c - uSun * al); if (d > s.w) continue;
      float far = 1.0 - smoothstep(mix(6.0, 11.0, k), mix(13.0, 22.0, k), al), a = 0.0;
      if (far <= 0.0) continue;
      if (tHit < 32.0) { stockSet(j); vec3 lo = stockP(p + N * 0.02, 1.0), ld = stockP(uSun, 0.0); float t = max(al - s.w, 0.03), m = 1.0;
        for (int i = 0; i < 16; i++) { float e = stockShadeSD(lo + ld * t) * gSz; m = min(m, 0.5 + 14.0 * e / max(t, 0.6)); t += clamp(e, 0.03, 0.4); if (m < 0.02 || t > al + s.w) break; } a = 1.0 - clamp(m, 0.0, 1.0); }
      if (tHit > 24.0) a = mix(a, 0.85 * (1.0 - smoothstep(mix(0.24, 0.45, k), mix(0.55, 1.05, k), d)) * step(0.0, al), smoothstep(24.0, 32.0, tHit));
      sh *= 1.0 - 0.92 * a * far; } }
    if (uCrabG.z > 0.0 && tHit < 24.0 && length(p.xz - uCrabG.xy) < uCrabG.z + 1.2) for (int j = 0; j < int(uCrabG.w); j++) { vec4 s = stockRow(j, 11); vec3 c = s.xyz + vec3(0.0, 0.05 * s.w, 0.0) - p; if (dot(c, c) > 1.6) continue;   // a crab's shadow, laid along the sun's line, and the dark under it
      float al = dot(c, uSun), d = length(c - uSun * al), on = 1.0 - stockRow(j, 13).z; sh *= 1.0 - 0.85 * on * smoothstep(-0.09, 0.04, al) * (1.0 - smoothstep(0.35, 0.95, al)) * (1.0 - smoothstep(0.02 * s.w, 0.1 * s.w, d)); g.ao *= 1.0 - 0.55 * on * (1.0 - smoothstep(0.02, 0.13 * s.w, length(c.xz))); }
    if (uVeh.w > 0.5 && uSite.w >= 0.0 && uSite.w < 70.0) { float age = uSite.w, Rs = 9.0 + 23.0 * sqrt(age), Hs = 3.0 + 4.4 * sqrt(age); vec3 c0 = uPadW.xyz + vec3(WIND.x, 0.0, WIND.y) * age * 1.3;   // the launch cloud's shadow
      vec2 o = p.xz - c0.xz + uSun.xz / max(uSun.y, 0.1) * Hs * 0.45; sh *= 1.0 - 0.7 * smoothstep(0.0, 1.0, age) * (1.0 - smoothstep(0.5, 1.0, length(o) / Rs)) * smoothstep(0.02, 0.08, uSun.y); }
    if (uPadW.x < 1e5) { vec2 c = sphere(p, uSun, uPadW.xyz + vec3(-30.0, 8.0, -10.0), 85.0); if (c.y > 0.0) { float t = max(c.x, 0.2), s = 1.0; for (int i = 0; i < 18; i++) { float d = mapPad(padP(p + uSun * t)).x; s = min(s, 8.0 * d / t); t += clamp(d, 0.12, 4.0); if (s < 0.02 || t > c.y) break; } sh *= clamp(s, 0.0, 1.0); } }
    float rel = g.turf * (1.0 - smoothstep(9.0, 24.0, tHit)), bk = g.turf * (1.0 - smoothstep(BLADE0, BLADE1, tHit));
    if (bk > jit2 + 0.001) {   // the grass close to, blade by blade (further off one pixel in so many, and none past BLADE1: the sward below takes over)
      Bl b;
      if (blades(p, rd, Ng, hs, grassLean(p.xz) * hs, foot, jit, 0.0, b)) col = bladeLit(b, g, rd, hs, sh, foot);
      else col = lit(g.alb * mix(vec3(0.5, 0.56, 0.4), vec3(0.95, 0.97, 0.8), lay), N, V, mix(0.95, 0.5, lay), mix(0.02, 0.3, lay), sh * mix(exp(-3.2 * hs * (1.0 - 0.8 * lay) / max(uSun.y, 0.07)), 1.0, 0.6 * sq(max(dot(V, uSun), 0.0))), g.ao * mix(0.45, 0.75, lay));   // between the blades: thatch and earth, in their shade; in a tyre's track, the grass it laid flat
    } else {
      if (rel > 0.02) {   // a little further: tufts that hide one another, their tips in the sun and their feet in their own shade
        float gu = gustAt(p.xz); vec2 sway = WIND * (0.012 * sin(uTime * 2.6 + dot(p.xz, vec2(0.9, 0.5))) + 0.035 * gu) * uLandK.w;
        vec3 pw = p; pw.xz += (textureLod(uN2, p.xz / 113.0 + 0.3, 0.0).rg - 0.5) * 1.6;
        vec2 sv = sward(pw, rd, Ng, g.sw * rel, foot, jit, sway); float rb = smoothstep(0.02, 0.35, rel);
        g.alb *= mix(vec3(1.0), mix(vec3(0.6, 0.8, 0.5), vec3(1.17, 1.13, 1.04), sv.x), rb); g.ao *= mix(1.0, mix(0.55, 1.0, sv.x), rb); sh *= mix(1.0, mix(0.35, 1.0, sv.y), rb);
      }
      gShadeK = 1.0 - clamp(sh, 0.0, 1.0); col = lit(g.alb, N, V, g.rough, g.spec, sh * min(g.tuft, 1.3), g.ao); gShadeK = 0.0;
      if (g.turf > 0.01) {   // grass stands up: its blades take the low sun full on where flat ground takes little of it, and let it through when it is behind them
        vec3 sc = sunCol(); float graze = 1.0 - max(dot(N, V), 0.0), side = sqrt(max(1.0 - uSun.y * uSun.y, 0.0)), mu = max(dot(rd, uSun), 0.0), k = sh * g.turf * g.tuft * smoothstep(-0.02, 0.05, uSun.y);
        float hv = dot(normalize(V.xz + 1e-5), normalize(uSun.xz + 1e-5));                                           // the sun behind the eye (1), beside it (0), in front of it (-1)
        col += g.alb / PI * sc * k * side * (0.08 + 0.2 * graze * graze) * (1.0 + 1.3 * sq(max(hv, 0.0))) * (1.0 - 0.6 * max(-hv, 0.0));   // with the sun behind the eye the faces of the blades turned to it are the ones the sun is on, as the blades close to show; with it ahead, their backs
        col += g.alb * vec3(1.3, 1.1, 0.42) / PI * sc * k * 1.5 * mu * mu * graze * (1.0 + 0.7 * gGu);              // (more where a gust lays it over and turns more of each blade to the sun)
        col += sc * k * 0.035 * gGu * pow(mu, 6.0) * graze;                                                               // and the sheen on blades a gust has laid flat, which the sun skims: the wind's waves, out to the far paddocks
      }
    }
    col += g.alb / PI * sunCol() * sh * sqrt(max(1.0 - uSun.y * uSun.y, 0.0)) * 0.3 * (1.0 - g.turf) * (1.0 - g.cliff) * smoothstep(-0.02, 0.05, uSun.y);   // bare ground is rough: its grains take a low sun that its plane would not
    if (gSheen > 0.01 && clear <= 0.0) {   // wet sand: the film the swash has just left is a mirror, and damp sand has a sheen: the sky in it, and the sun's own glint
      vec3 Nw = normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.8 * gSheen)), Rw = reflect(rd, Nw), Hw = normalize(uSun + V); Rw.y = abs(Rw.y) + 0.005;
      float nv = max(dot(Nw, V), 0.02), F = min(0.02 + 0.98 * pow(1.0 - nv, 5.0), 0.6) * gSheen, a = mix(0.3, 0.05, gSheen);   // (no more of a mirror than the sea itself is: seaCol)
      col = mix(col, skyAt(vec3(0.0, 1.0, 0.0), normalize(Rw)) * cloudLit(pk), F * (1.0 - a)) + sunCol() * sh * F * min(ggx(max(dot(Nw, Hw), 0.0), a), 150.0) * 0.25 / max(nv, 0.1) * max(dot(Nw, uSun), 0.0); }
    // the far flocks: pale specks on the pasture, a few hundred to a paddock, each with the shadow it throws
    if (g.grass > 0.02 && g.cliff < 0.3 && tHit > 25.0 && tHit < 2600.0 && L.b < 0.2) {
      vec2 fl = p.xz / 5.5, ci = floor(fl); float mob = smoothstep(0.6, 0.72, n2(ci * 5.5 / 430.0 + 0.11) * 0.6 + n2g(ci * 5.5 / 97.0) * 0.5);
      if (mob > 0.0) { vec2 c = (ci + 0.3 + 0.4 * vec2(hash12(ci), hash12(ci + 9.1))) * 5.5; float on = step(1.0 - 0.4 * mob, hash12(ci + 3.3)) * smoothstep(150.0, 280.0, tHit);   // (close to, a speck would be a disc lying on the grass)
        float d = length((p.xz - c) * vec2(1.0, 1.0 + 0.4 * hash12(ci + 1.7))), r = max(0.36, foot * 0.62);
        vec2 sdw = p.xz - c - normalize(uSun.xz + 1e-5) * (-0.5 / max(uSun.y, 0.08) * 0.5); float ds = length(sdw);
        col *= 1.0 - on * 0.5 * (1.0 - smoothstep(r * 0.6, r * 1.8, ds)) * step(0.02, uSun.y);
        col = mix(col, vec3(0.5, 0.47, 0.4) / PI * (sunCol() * (0.35 + 0.65 * max(uSun.y + 0.3, 0.0)) * sh + skyAmb(vec3(0.0, 1.0, 0.0)) * 3.5), on * (1.0 - smoothstep(r * 0.55, r, d)) * min(1.0, sq(0.42 / r) * 2.5)); } }
    // what stands further off than it is drawn: a dark fleck where each thing is, so the far hills keep their scrub
    if (tHit > PROP0 * 0.6 && tHit < 9000.0 && k >= 1.0) { vec4 pr = texelFetch(uPropT, ivec2(floor((p.xz - uLandB.xy) / PC)), 0);
      if (pr.a > -1e3) { float kd = floor(pr.b), sz = kd > 4.5 && kd < 5.5 ? propTall(kd, fract(pr.b)) * 1.2 : kd > 5.5 || kd < 1.5 ? 1.7 : kd < 3.5 ? 1.2 : 0.9, r = max(sz, foot * 0.7);
        vec2 off = p.xz - pr.xy - normalize(uSun.xz + 1e-5) * (-sz * 0.6 / max(uSun.y, 0.1));
        col *= 1.0 - smoothstep(PROP0 * 0.6, PROP1, tHit) * (kd > 3.5 && kd < 4.5 ? 0.25 : 0.62) * min(1.0, sq(sz / r)) * (1.0 - smoothstep(r * 0.5, r * 1.15, min(length(p.xz - pr.xy), length(off)))); } }
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
    }
  } else if (what == 3) {
    // ---- the bike and its rider: drawn last of all, with the outline (below)
    depth = tHit * 0.001;   // (a body that goes on its own: nothing else nearer than 60 m is above zero, so TAA and the lens know it and take its going off, uVehD)
  } else if (what == 4) {
    stockSet(iE); vec3 q = stockP(p, 1.0); vec2 e = vec2(1.0, -1.0) * (0.003 + 0.0004 * tHit); gFleece = tHit < 16.0;
    vec3 N = stockN(e.xyy * stockSD(q + e.xyy).x + e.yyx * stockSD(q + e.yyx).x + e.yxy * stockSD(q + e.yxy).x + e.xxx * stockSD(q + e.xxx).x);
    stockSD(q); vec3 hq = gHq, nk = gNq; float ax = abs(q.x), by = q.y - gBob, own = fract(gNo * 0.618), low = smoothstep(0.02, 0.35, q.y);   // (low: deep in the grass she stands in, little of the sky gets to her)
    float sh = sunAt(p + N * 0.05, 3.0) * cloudLit(pk) * propShade(p, vec2(1e9));
    if (mE > 46.5) {   // a cow: an Angus, black; a black baldy (Angus by Hereford), black with a white face; a Hereford, red, and white on her face, her crest, her chest and belly, her feet and her switch
      bool red = gKd > 2.5, bald = gKd > 1.5; float n1 = textureLod(uN3, q * 2.6 + gNo * 0.1, 0.0).g, n2 = textureLod(uN3, q * vec3(14.0, 4.0, 14.0), 0.0).b, edge = (n1 - 0.5) * 0.12 + (n2 - 0.5) * 0.05;
      vec3 white = vec3(0.47, 0.435, 0.37), hide = red ? mix(vec3(0.115, 0.042, 0.021), vec3(0.165, 0.064, 0.031), own) : mix(vec3(0.026, 0.023, 0.021), vec3(0.05, 0.034, 0.024), (0.35 + 0.65 * own) * smoothstep(0.95, 1.25, by));   // (the sun browns a black back)
      float wh = 0.0; if (red) wh = max(max(smoothstep(0.02, -0.02, ax - 0.05 + edge) * smoothstep(0.1, 0.16, nk.y) * step(0.08, nk.z), smoothstep(0.03, -0.03, nk.y + 0.17 + edge) * step(0.0, nk.z)),
        max(smoothstep(0.03, -0.03, by - 0.6 + edge) * smoothstep(0.2, 0.14, ax) * step(q.z, 0.9), max(smoothstep(0.03, -0.03, q.y - 0.25 + edge) * (1.0 - gLie), smoothstep(0.03, -0.03, by - 0.74 + edge) * step(0.55, q.z) * step(nk.z, 0.3))));
      vec3 alb = mE < 47.5 ? mix(hide, white, wh) : mE < 48.5 ? (bald ? mix(white, hide, smoothstep(0.075, 0.045, length(hq - vec3(0.104, 0.028, 0.162)) + edge * 0.3) * (red ? 0.25 : 0.9)) : hide) : mE < 49.5 ? vec3(0.012) : mE < 50.5 ? vec3(0.05, 0.045, 0.04) : mE < 51.5 ? (red ? white : hide) : mE < 52.5 ? (bald ? vec3(0.2, 0.135, 0.115) : vec3(0.028)) : vec3(0.62, 0.42, 0.02);
      if (mE > 47.5 && mE < 53.0) alb *= 1.0 - 0.85 * smoothstep(0.016, 0.009, length(hq.xz - vec2(0.034, 0.5)) + 0.4 * abs(hq.y + 0.03)) - 0.6 * smoothstep(0.006, 0.0, abs(hq.y + 0.085 - 0.1 * hq.x)) * step(0.36, hq.z) * step(mE, 52.5);   // her nostrils, and her mouth
      alb *= (0.72 + 0.56 * n1) * (0.85 + 0.3 * n2);                                                         // the coat lies this way and that, and shades the muscle
      alb = mix(alb, vec3(0.1, 0.078, 0.05), 0.45 * smoothstep(0.4, 0.1, q.y) * step(mE, 50.5) * smoothstep(0.35, 0.65, n1));   // mud on her legs
      bool eye = mE > 48.5 && mE < 49.5; col = lit(alb, N, V, eye ? 0.15 : 0.47, eye ? 0.6 : red ? 0.16 : 0.24, sh, (0.3 + 0.6 * smoothstep(0.2, 1.1, q.y)) * (0.5 + 0.5 * low));   // short hair has a sheen; an eye, a glint
      col += mix(alb, vec3(0.3, 0.27, 0.24), 0.5) / PI * sunCol() * sh * rimK(N, V, rd) * 1.3;                 // the low sun along her back
    } else {
      float curl = textureLod(uN3, q * vec3(0.55) + gNo * 0.1, 0.0).b, fine = textureLod(uN3, q * 1.7 + gNo * 0.13, 0.0).b, crimp = textureLod(uN3, q * 5.0 + gNo * 0.1, 0.0).g;
      float tip = smoothstep(0.25, 0.65, curl * 0.45 + fine * 0.4 + crimp * 0.15), dirt = max(smoothstep(0.5, 0.3, by + (curl - 0.5) * 0.2), 0.75 * smoothstep(-0.5, -0.62, q.z + (fine - 0.5) * 0.1) * smoothstep(0.72, 0.5, by));
      vec3 alb = mE < 40.5 ? mix(mix(vec3(0.2, 0.172, 0.125), mix(vec3(0.44, 0.4, 0.315), vec3(0.4, 0.37, 0.31), own), tip), vec3(0.19, 0.155, 0.1), 0.7 * dirt) * (0.86 + 0.24 * own)   // the fleece: cream on the staples' tips, grey-brown down in the partings, dirty underneath and behind
        : mE < 43.0 ? mix(vec3(0.4, 0.365, 0.3), vec3(0.2, 0.165, 0.135), 0.8 * max(smoothstep(0.27, 0.37, hq.z), smoothstep(0.032, 0.014, length(hq - vec3(0.077, 0.033, 0.155))))) * (0.75 + 0.5 * fine) * (1.0 - 0.6 * smoothstep(0.005, 0.0, abs(hq.y + 0.06)) * step(0.28, hq.z)) : mE < 44.5 ? vec3(0.03) : mE < 45.5 ? vec3(0.25, 0.22, 0.17) : vec3(0.05, 0.042, 0.036);
      float wrap = mE < 40.5 ? 0.35 : 0.0;
      col = lit(alb, normalize(N + uSun * wrap), V, 0.95, 0.02, sh, (0.28 + 0.5 * smoothstep(0.15, 0.95, q.y)) * (0.45 + 0.55 * low) * (mE < 40.5 ? 0.6 + 0.6 * curl : 1.0));
      col += alb / PI * sunCol() * 0.6 * sh * pow(1.0 - max(dot(N, V), 0.0), 2.2) * step(mE, 40.5) * max(dot(rd, uSun) + 0.35, 0.0);                 // the low sun in the fleece's edge: a halo when it is behind her
    }
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else if (what == 12) {
    // ---- a crab: plum or olive, finely flecked paler, its legs faintly banded, its claws redder, pale under and at the tips; wet, so the sky shines on it
    crabSet(iCb); vec3 q = crabP(p, 1.0); vec2 e = vec2(1.0, -1.0) * (0.0012 + 0.0003 * tHit);
    vec3 N = crabN(e.xyy * crabSD(q + e.xyy).x + e.yyx * crabSD(q + e.yyx).x + e.yxy * crabSD(q + e.yxy).x + e.xxx * crabSD(q + e.xxx).x); crabSD(q);
    float n1 = textureLod(uN3, q * 4.0 + gCno, 0.0).g, n2 = textureLod(uN3, q * 13.0 + gCno, 0.0).b, ax = abs(q.x), under = smoothstep(0.045, 0.034, q.y);
    vec3 plum = mix(vec3(0.1, 0.035, 0.075), vec3(0.085, 0.09, 0.04), smoothstep(0.35, 0.75, gCno + (n1 - 0.5) * 0.6)), pale = vec3(0.36, 0.29, 0.2);
    vec3 alb = mCb < 70.5 ? mix(mix(plum, pale, 0.4 * smoothstep(0.55, 0.75, n2) + 0.25 * smoothstep(0.55, 0.75, n1)), pale, 0.7 * under) : mCb < 71.5 ? mix(mix(vec3(0.17, 0.045, 0.07), plum, 0.6 * n1), vec3(0.38, 0.31, 0.24), max(0.7 * smoothstep(0.034, 0.056, gCl), 0.6 * under))
      : mCb < 72.5 ? mix(plum * 1.1, vec3(0.13, 0.085, 0.06), 0.55 * smoothstep(0.3, 0.7, sin(ax * 190.0 + n1 * 5.0) * 0.5 + 0.5) + 0.3 * smoothstep(0.13, 0.17, ax)) : vec3(0.015);
    float sh = sunAt(p + N * 0.02, 3.0) * cloudLit(pk) * propShade(p, vec2(1e9)) * bikeShadow(p + N * 0.01);
    col = lit(alb, N, V, mCb > 72.5 ? 0.12 : 0.38, mCb > 72.5 ? 0.7 : 0.4, sh, 0.35 + 0.65 * smoothstep(0.0, 0.07, q.y));
    col += mix(alb, vec3(0.3), 0.35) / PI * sunCol() * sh * rimK(N, V, rd) * 0.6;
    depth = -tHit;
  } else if (what == 11) {
    // ---- a bird in the air: a gull white under and black over, a harrier brown with a pale rump; the low sun comes through its feathers
    vec3 q = birdP(p - uBird[iR].xyz, iR); vec2 e = vec2(0.003, 0.0); vec4 k = uBirdK[iR];
    vec3 Nl = normalize(vec3(birdSD(q + e.xyy, k).x - birdSD(q - e.xyy, k).x, birdSD(q + e.yxy, k).x - birdSD(q - e.yxy, k).x, birdSD(q + e.yyx, k).x - birdSD(q - e.yyx, k).x)), N = birdW(Nl, iR);
    birdSD(q, k); float tip = smoothstep(0.45, 0.6, abs(q.x)), trail = smoothstep(-0.034, -0.046, gWing) * step(abs(q.x), 0.58);
    vec3 alb = mR < 60.5 ? vec3(0.62) : mR < 61.5 ? (Nl.y > 0.0 ? mix(mix(vec3(0.03), vec3(0.02), tip), vec3(0.55), trail) : mix(vec3(0.55), vec3(0.05), tip)) : mR < 62.5 ? vec3(0.55, 0.36, 0.05)
      : mR < 63.5 ? mix(vec3(0.085, 0.055, 0.035), vec3(0.4, 0.36, 0.31), smoothstep(-0.235, -0.215, q.z) * smoothstep(-0.13, -0.15, q.z) * smoothstep(-0.2, 0.3, Nl.y)) : Nl.y > 0.0 ? vec3(0.075, 0.048, 0.03) : vec3(0.16, 0.12, 0.085);
    float sh = sunAt(p, 3.0) * cloudLit(pk);
    col = lit(alb, N, V, 0.8, 0.05, sh, 1.0);
    if (abs(mR - 61.0) < 0.5 || abs(mR - 64.0) < 0.5) col += alb / PI * sunCol() * sh * 0.5 * max(-dot(N, uSun), 0.0);
    col += mix(alb, vec3(0.3), 0.3) / PI * sunCol() * sh * rimK(N, V, rd) * 1.2;
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else if (what == 5) {
    vec3 alb = mM < 20.5 ? (fract((p.y - gH(p.xz)) / 1.0) < 0.5 ? vec3(0.62, 0.04, 0.03) : vec3(0.72)) : mM < 21.5 ? vec3(0.95, 0.2, 0.02) : mM < 22.5 ? vec3(0.42, 0.33, 0.2) : mM < 23.5 ? vec3(0.72, 0.5, 0.07) : mM < 24.5 ? vec3(0.6, 0.6, 0.56) : vec3(0.035);
    vec4 sm = uMarks[iM]; vec3 qm = p - sm.xyz; vec2 e = vec2(0.003, -0.003); float sd = float(iM) * 1.7;
    vec3 N = normalize(e.xyy * markSD(qm + e.xyy, sm.w, sd).x + e.yyx * markSD(qm + e.yyx, sm.w, sd).x + e.yxy * markSD(qm + e.yxy, sm.w, sd).x + e.xxx * markSD(qm + e.xxx, sm.w, sd).x);
    float sh = sunAt(p, 3.0) * cloudLit(pk) * propShade(p, vec2(1e9)); bool tape = mM > 20.5 && mM < 21.5;
    if (tape) { if (dot(N, rd) > 0.0) N = -N; alb *= 0.8 + 0.2 * textureLod(uN3, qm * 3.0, 0.0).r; }
    else if (mM < 20.5) alb *= 0.75 + 0.25 * textureLod(uN3, qm * vec3(9.0, 1.5, 9.0), 0.0).g;                 // a pole that has been in the back of a ute: scuffed
    col = lit(alb, N, V, tape ? 0.45 : mM > 24.5 ? 0.1 : 0.6, tape ? 0.3 : mM > 24.5 ? 0.9 : 0.15, sh, 1.0);
    if (tape) col += alb / PI * sunCol() * sh * (0.25 + 0.75 * max(-dot(N, uSun), 0.0));                                                                              // tape: the sun comes through it
    col += mix(alb, vec3(0.34, 0.31, 0.27), 0.4) / PI * sunCol() * sh * rimK(N, V, rd) * 1.4;                                                                    // its edge against a low sun
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else if (what == 6) {
    // ---- the launch pad of the flash-forward, as it stood in May 2017: the mount, the strongback, the hangar
    vec3 q = padP(p); vec2 e2 = vec2(0.012, 0.0);
    vec3 N = normalize(vec3(mapPad(q + e2.xyy).x - mapPad(q - e2.xyy).x, mapPad(q + e2.yxy).x - mapPad(q - e2.yxy).x, mapPad(q + e2.yyx).x - mapPad(q - e2.yyx).x));
    N.xz = rot(-uPadW.w) * N.xz;
    vec3 alb = vec3(0.3); float rough = 0.6, spec = 0.3; float n = textureLod(uN3, q * 0.3, 0.0).r;
    if (mP < 1.5) alb = vec3(0.3) * (0.8 + 0.3 * n); else if (mP < 2.5) { alb = vec3(0.035) * (0.8 + 0.5 * n); rough = 0.4; spec = 0.5; }
    else if (mP < 3.5) alb = vec3(0.16, 0.165, 0.17); else if (mP < 4.5) { vec3 bq = q - vec3(-74.0, 0.0, -34.0); float rib = 0.5 + 0.5 * cos((abs(N.x) > 0.6 ? bq.z : bq.x) * 20.9); alb = vec3(0.6, 0.64, 0.66) * (0.86 + 0.14 * rib); if (bq.y < 0.9) alb = vec3(0.17); }
    else if (mP < 5.5) alb = vec3(0.8); else if (mP < 7.5) { alb = vec3(0.3, 0.33, 0.36); spec = 0.5; } else { alb = vec3(0.62, 0.06, 0.04); spec = 0.5; rough = 0.45; }
    float sh = sunAt(p + N * 0.1, 6.0) * cloudLit(pk);
    { float t = 0.25, s = 1.0; for (int i = 0; i < 16; i++) { float d = mapPad(padP(p + N * 0.05 + uSun * t)).x; s = min(s, 8.0 * d / t); t += clamp(d, 0.12, 4.0); if (s < 0.02 || t > 60.0) break; } sh *= clamp(s, 0.0, 1.0); }
    gFlame = lampsE(p - uVeh.xyz, N) + floods(p, N);
    col = lit(alb, N, V, rough, spec, sh, clamp(0.35 + 1.6 * mapPad(q + vec3(0.0, 0.3, 0.0)).x, 0.3, 1.0));
    if (mP < 1.5) col += alb / PI * sunCol() * sh * 0.2 * smoothstep(0.7, 0.95, N.y) * smoothstep(-0.02, 0.05, uSun.y);
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else if (what == 9) {
    col = propCol(p, rd, pk); depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else if (what == 10) {
    col = starCol(ro, rd, tHit); depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else if (what == 8) {
    // ---- the container: paint gone chalky in the sun, rust coming through along the ribs and from the roof down
    vec3 q = boxP(p); vec2 e = vec2(0.004, 0.0);
    vec3 N = normalize(vec3(boxSD(q + e.xyy) - boxSD(q - e.xyy), boxSD(q + e.yxy) - boxSD(q - e.yxy), boxSD(q + e.yyx) - boxSD(q - e.yyx)));
    N.xz = rot(-uBox.w) * N.xz;
    float n1 = textureLod(uN3, q * 0.45, 0.0).r, n2b = textureLod(uN3, q * vec3(2.3, 0.5, 2.3) + 0.4, 0.0).g, top = smoothstep(0.4, 2.6, q.y);
    float rust = smoothstep(0.42, 0.7, n1 * 0.5 + n2b * 0.55 + 0.2 * top - 0.3 + 0.45 * smoothstep(0.3, 0.0, q.y) + 0.3 * smoothstep(2.45, 2.6, q.y));   // (most along the bottom rail and the roof's edge)
    vec3 alb = mix(vec3(0.1, 0.215, 0.27) * (0.8 + 0.4 * n1), vec3(0.2, 0.085, 0.04) * (0.6 + 0.7 * n2b), rust);
    if (q.x > 2.99) { vec2 d = vec2(abs(abs(q.z) - 0.58), q.y); alb *= 0.55 + 0.45 * smoothstep(0.0, 0.03, abs(q.z)) * smoothstep(0.025, 0.05, abs(d.x - 0.3)); }   // the doors: their meeting and the locking bars
    float sh = sunAt(p + N * 0.05, 3.0) * cloudLit(pk);
    col = lit(alb, N, V, mix(0.55, 0.9, rust), mix(0.25, 0.04, rust), sh, 0.5 + 0.5 * smoothstep(0.0, 1.0, q.y));
    depth = tHit < 60.0 ? -tHit : tHit * 0.001;
  } else {
    // ---- the rocket: the library's own stack and its own shading
    col = shadeVeh(p - uVeh.xyz, rd, mV); depth = tHit < 60.0 ? -tHit : tHit * 0.001;
    if (uVeh.w > 1.01) { vec3 q = p - uVeh.xyz; vec3 Nv = normalize(vec3(q.x, 0.0, q.z) + 1e-4); col += (vec3(0.05) + 0.3 * pow(1.0 - abs(dot(Nv, V)), 3.0)) / PI * floods(p, Nv); }   // carbon under the floodlights: black, with a sheen along its edges
  }
  if (sea) { col = seaCol(ro, rd, tHit, jit, col, clear); depth = tHit < 60.0 ? -tHit : tHit * 0.001; }
  // ---- the grass in front of whatever stands in it: a wheel, a hoof, a pole's foot
  if (what >= 3 && what != 7 && what != 6 && tG < 1e8 && tHit < BLADE1 && p.y + drop(p.xz) - gH(p.xz) < 0.45) {
    vec3 pg = ro + rd * tG; float kg = inLand(pg.xz), fg = tG * footK; vec3 Ng = landN(pg.xz, clamp(fg * 1.5, 0.7, 40.0)), Nm = Ng;
    Gnd g = landMat(pg, rd, Nm, tG, fg, landAt(pg.xz), kg);
    float tT = tufts(ro, rd, Ng, tG, tHit, footK, jit);
    if (tT > 0.0) { col = propCol(ro + rd * tT, rd, pk); depth = tT < 60.0 ? -tT : tT * 0.001; }
    else if (g.turf * (1.0 - smoothstep(BLADE0, BLADE1, tHit)) > jit2 + 0.001) { float hs = swardH(g); Bl b;
      if (blades(pg, rd, Ng, hs, grassLean(pg.xz) * hs, fg, jit, tG - tHit, b)) col = bladeLit(b, g, rd, hs, sunAt(pg + vec3(0.0, 0.06, 0.0), 1.2) * cloudLit(pk) * bikeShadow(pg + Ng * 0.03), fg); }
  }
  // ---- survey marks far off: the sun on the tape, a spark that can be seen from a ridge away
  vec3 glare = vec3(0.0);
  for (int j = 0; j < 7; j++) { vec4 s = uMarks[j]; if (s.x > 1e5 || (s.w > 0.5 && s.w < 2.5)) continue; vec3 rv = s.xyz + vec3(0.0, s.w > 2.5 ? 1.6 : 2.4, 0.0) - ro; float ot = dot(rv, rd);   // (and the instrument's glass at the site)
    if (ot > 30.0 && ot < tHit + 2.0) { vec3 dv = rv - rd * ot; float d2 = dot(dv, dv) / sq(max(ot * footK, 1e-4));
      if (d2 < 80.0) glare += (s.w > 2.5 ? vec3(0.8, 0.9, 1.0) : vec3(1.0, 0.5, 0.2)) * sunCol() * 0.6 * (0.6 + 0.4 * sin(uTime * 5.0 + float(j) * 2.1)) * exp(-d2 * 0.22) * smoothstep(30.0, 120.0, ot) * exp(-ot / 6000.0); } }   // (nine pixels out there is nothing left of it)
  if (uStar.x < 1e5 && uStar.w > 0.0) { vec3 rv = uStar.xyz - ro; float ot = dot(rv, rd);   // the Humanity Star far off: a spark where one of its mirrors sends the sun to the eye (it comes and goes as the eye moves), and a faint one between
    if (ot > 4.0) { vec3 dv = rv - rd * ot; float px = max(ot * footK, 1e-4), d2 = dot(dv, dv) / (px * px);
      if (d2 < 900.0) { vec3 H = normalize(normalize(-rv) + uSun); float e, a = dot(starW(starFacet(starL(H), e)), H), fl = smoothstep(0.9975, 0.9998, a);
        float u = dot(dv, uCamM[0] + uCamM[1]) * 0.7071 / px, v = dot(dv, uCamM[0] - uCamM[1]) * 0.7071 / px;   // (the sparkle's four points run on the screen's diagonals, as a lens draws them)
        float rays = exp(-abs(u) * (0.2 - 0.1 * fl) - v * v * 0.9) + exp(-abs(v) * (0.2 - 0.1 * fl) - u * u * 0.9);
        glare += vec3(1.0, 0.97, 0.92) * sunCol() * sunAt(uStar.xyz + vec3(0.0, 0.5, 0.0), 0.6) * ((1.4 + 0.5 * sin(uTime * 7.0)) + 6.0 * fl) * (exp(-d2 * 0.15) + 0.5 * rays) * smoothstep(4.0, 25.0, ot) * exp(-ot / 3000.0) * uStar.w; } } }
  if (uVeh.w > 1.01 && uPadW.x < 1e5) for (int i = 0; i < 2; i++) { vec3 rv = padLamp(i) - ro; float ot = dot(rv, rd);     // the floodlights themselves
    if (ot > 0.0 && ot < tHit + 1.5) { float d = length(rv - rd * ot) / max(ot * footK, 1e-4); glare += vec3(1.0, 0.88, 0.7) * (uVeh.w - 1.0) * SUN * (0.5 * exp(-d * d * 0.05) + 0.02 / (1.0 + d * d * 0.02)); } }
  // ---- clouds and the air between
  float tKm = min(tHit, 3e6) * 0.001;
  if (what == 0 && uSky.x > 0.0) { float tci = shellCam(rd, 8.5).y; if (tci > 0.0) {   // cirrus, high over the cumulus: streaks the sun lights long after it has left the land
    vec2 w = rd.xz * tci + uXZ;
    float big = textureLod(uN2, w / 160.0 + 0.53, 0.0).r, st = textureLod(uN2, rot(0.6) * w / vec2(52.0, 21.0) + 0.17, 0.0).r * 0.6 + textureLod(uN2, rot(0.6) * w / vec2(17.0, 7.0) + 0.61, 0.0).g * 0.4;
    float a = smoothstep(0.46, 0.8, st) * smoothstep(0.34, 0.62, big) * uSky.x * 0.55 * smoothstep(0.0, 0.08, rd.y);
    float cmu = dot(normalize(rd * tci - Cc), uSun);                                // (the sun's height where the streak is: hundreds of kilometres off, the ground's curve tips it a degree or more)
    vec3 cc = mix(sunTc(8.5, cmu + 0.04), sunTc(1.6, cmu), 0.8) * SUN * (0.2 + 0.12 * hg(dot(rd, uSun), 0.7)) + vec3(0.26, 0.38, 0.62) * SUN * 0.045 * gDay;
    col = col * (1.0 - a) + cc * a; } }
  float tC; vec4 cl = clouds(rd, what == 0 ? 1e9 : tKm, jit, tC);
  col = col * cl.a + cl.rgb;
  float tEnd = what == 0 ? (cl.a > 0.97 ? 1e9 : tC) : tKm;
  if (!(tEnd > 1e-5 && tEnd < 1e10)) tEnd = 1e-3;
  vec3 L, Tr; scatter(vec3(0.0), rd, tEnd, jit2, tEnd < 1.5 ? 4 : uAtmN, L, Tr);   // (a mile of air needs few steps)
  if (what == 0 && cl.a > 0.03 && cl.a <= 0.97) { vec3 L2, T2; scatter(vec3(0.0), rd, 1e9, jit2, uAtmN / 2 + 2, L2, T2); L += max(L2 - L, vec3(0.0)) * cl.a; Tr = mix(Tr, T2, cl.a); }
  if (!(L.r + L.g + L.b < 1e6 && Tr.r + Tr.g + Tr.b < 4.0)) { L = vec3(0.0); Tr = vec3(1.0); }
  // towards the sun, how much of the air near the eye is in the sun: trees and ridges cast shafts through the glare and the haze
  float shaftV = 1.0;
  { float mu = dot(rd, uSun); if (mu > 0.5 && uSun.y > 0.0 && uShade > 0.5) { float tm = min(tHit, 70.0), sv = 0.0;
      for (int i = 0; i < 4; i++) { vec3 q = ro + rd * (tm * (float(i) + jit2) / 4.0); float v = sunAt(q, 0.5); if (i < 2 && uLandK.z > 0.7 && mu > 0.8 && v > 0.01) v *= propShade(q, vec2(1e9)); sv += v; }
      shaftV = sv / 4.0; } }
  // the sea air near the ground: a warm haze, thinner with height; in it the cloud's shadows, which draw the sun's shafts
  { float mu = dot(rd, uSun), yk = max(rd.y, 0.0004), HZ = 38.0, HS = 0.9;
    float tH = min(tEnd, 80.0), hs = yk * tH / HS, od = tH / HZ * (hs > 1e-4 ? (1.0 - exp(-hs)) / hs : 1.0), hz = 1.0 - exp(-od);
    if (what == 0 && cl.a > 0.03 && cl.a <= 0.97) { float h2 = yk * 80.0 / HS; hz = mix(hz, 1.0 - exp(-80.0 / HZ * (h2 > 1e-4 ? (1.0 - exp(-h2)) / h2 : 1.0)), cl.a); }
    vec3 hc = vec3(0.0); bool hazy = hz > 0.003;                                   // (close to, there is too little of it between to be worth working out)
    if (hazy) { hc = skyAt(vec3(0.0, 1.0, 0.0), normalize(vec3(rd.x, max(rd.y, 0.0) * 0.15 + 0.012, rd.z)));
      hc = mix(hc, vec3(lumi(hc)), 0.15) * 1.04 + sunCol() * (0.03 * pow(max(mu, 0.0), 8.0) * (0.35 + 0.65 * shaftV) + 0.012 * pow(max(mu, 0.0), 2.0)); }
    float vis = 1.0;
    if (uSky.y > 0.0 && uLandK.z > 0.2 && hazy) {
      float tA = min(tEnd, 20.0), vs = 0.0, ws = 0.0; int ns = mu > 0.15 ? 6 : 4; float fs = float(ns);   // (the shafts show towards the sun: there they get their six looks)
      for (int i = 0; i < 6; i++) { if (i >= ns) break;
        float u0 = float(i) / fs, u1 = float(i + 1) / fs, t = tA * mix(u0 * u0, u1 * u1, jit2), dt = tA * (u1 * u1 - u0 * u0);
        vec3 q = rd * t; float a = altOf(q);
        float v = exp(-cloudD(q + uSun * (max(1.6 - a, 0.05) / max(uSun.y, 0.03)), false) * 8.0);
        float w = exp(-max(a, 0.0) / HS) * dt; vs += w * v; ws += w;
      }
      vis = vs / max(ws, 1e-6); float tN = min(tA, tH), hN = yk * tN / HS, odN = tN / HZ * (hN > 1e-4 ? (1.0 - exp(-hN)) / hN : 1.0);
      hc *= 1.0 - (0.3 + 0.55 * pow(max(mu, 0.0), 3.0)) * uSky.y * clamp(odN / max(od, 1e-5), 0.0, 1.0) * (1.0 - vis);
    }
    col = col * Tr + L * mix(1.0, vis, 0.85 * uSky.y);
    if (hazy) col = mix(col, hc, hz);
    // and under it the evening's mist off the sea: thick in the last twenty metres over the water and the flats (six kilometres
    // through it hides all), gone a little higher, so the far shore and the low ground fade into gold and the hills stand clear
    if (hazy) { float tm = min(tEnd * 1000.0, 16000.0), od2 = 0.0, hl = length(rd.xz);
      for (int i = 0; i < 4; i++) { float t = tm * (float(i) + jit2) / 4.0, h = ro.y + rd.y * t + sq(t * hl) * 7.86e-8; od2 += exp(-max(h, 0.0) / 20.0) * tm * 0.25; }   // (evenly: a ray going down to the sea meets most of it at its far end)
      float mist = (1.0 - exp(-od2 * 5e-4)) * 0.85;
      col = mix(col, hc * 0.85 + sunCol() * (0.01 + 0.08 * pow(max(mu, 0.0), 4.0)), mist); }
  }
  // the glare round the sun, in the air and the lens, over all that stands in front of it
  { float mu = max(dot(rd, uSun), 0.0); if (mu > 0.5) col += sunCol() * (0.02 * pow(mu, 32.0) * sunAt(ro, 0.5) + 0.004 * pow(mu, 4.0) * (0.45 + 0.55 * shaftV)); }   // (the near air draws the shafts; past it the air is in the sun)
  // ---- the bike and its rider, near enough that the air between does not show. Their outline: a ray that went by within a pixel
  // of the bike takes that share of it, so the outline is smooth in every frame, and the picture's memory has nothing to flicker
  // between where the jittered rays fall now on the rider and now past him (it keeps half of an outline's past at most, uVehD)
  float aO = what != 3 && tB > 1e8 && tO < tHit ? 1.0 - smoothstep(0.0, 1.0, rO) : 0.0;
  if (what == 3 || aO > 0.0) { float tb = what == 3 ? tHit : tO; vec3 cb = bodyShade(ro + rd * tb, rd, what == 3 ? mB : mO, rd * tb * 0.001); col = what == 3 ? cb : mix(col, cb, aO); if (what != 3 && aO > 0.5) depth = tO * 0.001; }
  // ---- what stands close in the air, over all of that (it is this side of the sky's haze, even where the sky is behind it): the
  // marks' sparks and the lamps, the dust behind the wheel, the rocket's flame and the cloud it raises
  col += glare;
  { vec4 cd = clodsAt(ro, rd, tHit, footK); col = col * (1.0 - cd.a) + cd.rgb; }
  { vec4 dv = dustVol(ro, rd, tHit, jit); col = col * (1.0 - dv.a) + dv.rgb; }
  col += motes(ro, rd, tHit, footK);
  if (uVeh.w > 0.5) {
    vec3 rv = ro - uVeh.xyz;
    vec4 sm = padCloud(ro, rd, tHit, jit); col = col * (1.0 - sm.a) + sm.rgb;
    vec4 pl = plume(rv, rd, tHit, jit); col = col * (1.0 - pl.a * 0.5) + pl.rgb;
  }
  o = vec4(min(col, vec3(30000.0)), depth);
}`;

/** The level's fragment shader: the SCENE program's library with this main(). */
/** How high the land stands toward the sun, for every place in the land's square: the tangent of the angle to the highest thing
 *  that way and how far off it is (m), first for bare ground and then with the bush standing on it at about its mean height.
 *  Worked out once for a bearing of the sun (uDir, in the ground's plane), over the whole square and out across the far country
 *  with the planet's curve; the sun then goes down that bearing and the table still holds, since it says how high the sun must
 *  be, not whether it is. */
export const SURVEY_SUN = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uLandT, uFarT;
uniform vec4 uLandB, uFarB;
uniform vec2 uDir;
out vec4 o;
vec2 topAt(vec2 xz){
  vec2 u = (xz - uLandB.xy) * uLandB.z, e = min(u, 1.0 - u); float k = smoothstep(0.0, 0.04, min(e.x, e.y));
  float f = k < 1.0 ? textureLod(uFarT, (xz - uFarB.xy) * uFarB.z, 0.0).r : 0.0;
  if (k <= 0.0) return vec2(max(f, 0.0));
  vec4 l = textureLod(uLandT, u, 0.0); float g = l.b * k, h = max(mix(f, l.r, k), 0.0);
  return vec2(h, h + (g > 0.05 ? (0.12 * g + 3.6 * smoothstep(0.95, 1.75, g)) * 0.85 : 0.0));
}
void main(){
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(uLandT, 0)), xz = uLandB.xy + uv * uLandB.w;
  float h0 = max(textureLod(uLandT, uv, 0.0).r, 0.0), d = 9.0; vec4 r = vec4(-1.0, 9.0, -1.0, 9.0);
  for (int i = 0; i < 440; i++) {
    vec2 q = xz + uDir * d, fu = (q - uFarB.xy) * uFarB.z; if (min(min(fu.x, fu.y), 1.0 - max(fu.x, fu.y)) < 0.0) break;
    vec2 t = (topAt(q) - d * d * 7.86e-8 - h0) / d;
    if (t.x > r.x && d > 12.0) { r.x = t.x; r.y = d; }
    if (t.y > r.z) { r.z = t.y; r.w = d; }
    d += max(6.25, d * 0.012);
  }
  o = r;
}`;
/** A change to the shared library's text for this level alone; it must be found there, or the library has moved on without it. */
const swap = (src: string, was: string, now: string) => { if (!src.includes(was)) throw new Error('gfx3d survey: the shared library no longer has: ' + was); return src.replace(was, now); };
/** The library with this level's own sunset: the sun's light goes on reddening and dimming down to two degrees over the horizon
 *  (elsewhere it stops at four), as a real one does through the last of the air. And its own sea: the library bends every wave
 *  train by the same few metres, which is a gentle curve in a swell 64 m long and a whorl in chop a metre long; here each
 *  train is bent in proportion to its length, so the swell still curves and the chop keeps its lines. */
let LIB = swap(SCENE.replace(/void main\(\)\{[\s\S]*$/, ''), 'float m = max(mu, 0.07);', 'float m = max(mu, 0.04);');
LIB = swap(LIB, 'vec2 xw = x + (texture(uN2, x / 530.0).rg - 0.5) * 26.0 + (texture(uN2, x / 131.0 + 0.3).rg - 0.5) * 5.0;', 'vec2 wp = (texture(uN2, x / 530.0).rg - 0.5) * 26.0 + (texture(uN2, x / 131.0 + 0.3).rg - 0.5) * 5.0, xw = x + wp;');
LIB = swap(LIB, 'ph = dot(d, xw) * k + w * uTime + h.z * 40.0;', 'ph = dot(d, x + wp * min(1.0, lam / 64.0)) * k + w * uTime + h.z * 40.0;');
// the clouds: each lit by the sun's height where it stands (far off towards the sun it is higher, away from it lower and redder),
// through air that goes on reddening to the horizon and a little past it
LIB = swap(LIB, 'float hg(float mu, float g){', 'vec3 sunTc(float a, float mu){ float m = sqrt(max(mu, 0.0) * max(mu, 0.0) + 7e-4); a = max(a, 0.0); vec3 od = BR * 8.0 * exp(-a / 8.0) + (BM + BMA) * 1.2 * exp(-a / 1.2) + BO * 15.0 * clamp(1.0 - (a - 10.0) / 30.0, 0.0, 1.0); return exp(-od / m) * smoothstep(-0.10, 0.03, mu); }\nfloat hg(float mu, float g){');
LIB = swap(LIB, 'vec3 sunC = sunT(a, uSun.y) * SUN;', 'vec3 sunC = sunTc(a, dot(normalize(p - Cc), uSun)) * SUN;');
// and the swell: its long trains come from a wider spread of bearings, so they cross and do not lie in even lines
LIB = swap(LIB, '3.4 * (0.2 + 0.8 * float(i) / 18.0)', '3.4 * (0.45 + 0.55 * float(i) / 18.0)');
export const SURVEY = LIB + SURVEY_CODE + SURVEY_MAIN;

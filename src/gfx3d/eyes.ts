// Eyes over the hill, for the 3D engine (engine.ts): NZ hill country with a scrub fire in it, for the XG telling of the
// `eyes` level (scenes/Eyes.ts, scenes/eyes3d.ts). It is the SCENE program with its own main(): the sky, the air and the
// clouds come from there unchanged; this adds the land, laid out by src/eyes/land.ts and handed over as textures, what grows
// on it, the fire burning across it, the smoke drifting off it, the crew's appliance, and on the hilltop the launch tube
// and the rocket's trail.
//
// Units: metres, x east, z south, y up from sea level, in the land's own frame (the camera is given in it, uAlt is its
// height in km). The rules (src/eyes/model.ts) hand over the fire's edge (uFireT: its radius round uFireC every 2°) and the
// smoke's sources and direction (uSmoke, uWind), and the plume here is the rules' own smokeAt(), so what hides the edge
// from a picture is the smoke on the screen. Depth for the temporal filter rides in alpha, km (sky: 3000).
import { SCENE } from './shaders';

const EYES_CODE = /* glsl */ `
uniform sampler2D uLandT, uCoverT, uRoadT, uFireT;
uniform vec4 uLandB;      // the land's square: x0, z0, 1 / size, size
uniform vec4 uLandK;      // the highest ground and growth in it (m), the highest anywhere, 0, 0
uniform vec4 uFireC;      // the fire's centre (x, z), the scene's seconds, the burnt area's age (s)
uniform vec4 uSmoke[8];   // where the smoke comes from: x, ground height, z, strength
uniform vec4 uWind;       // the smoke's direction (unit x, z), the wind's speed (m/s), how thick the smoke is drawn
uniform vec4 uTube;       // the tube's base (x, y, z); 1 while it is in Peter's hands
uniform vec4 uTubeD;      // its axis (unit); the muzzle flash 0..1
uniform vec4 uRocket;     // the rocket (x, y, z); its exhaust 0..1
uniform vec4 uSmokeTrail;      // the trail's start (x, y, z); seconds since launch (negative: none)
uniform vec4 uCrew;       // the appliance: x, z, heading (rad); 1 while the crew stand by it
uniform vec4 uEyesK;      // 0 on the hill, 1 under the parachute; the picture's quality 0..1; grass over the lens on landing 0..1; the camera's height over the ground (m)
uniform vec4 uPlumeA, uPlumeB;   // the box the drawn smoke can be in (min x, y, z; max x, y, z)
uniform vec4 uChute;      // the canopy (x, y, z); 1 under it (for its shadow)
uniform vec4 uSpent;      // the spent rocket falling away (x, y, z); 1 while it is in sight
uniform vec4 uFence;      // a fence on the hill: a point on it (x, z) and its direction (x, z)
uniform vec4 uFireB;      // the box round the burning ground: its half-width round uFireC (m), the lowest and highest y the wisps reach, 0

#define TAU 6.2831853
float lumi(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float sq(float x){ return x * x; }
float n2(vec2 p){ return textureLod(uN2, p, 0.0).r; }   // (eight features to a unit: n2(xz / 80.0) varies over about 10 m)
float n2g(vec2 p){ return textureLod(uN2, p, 0.0).g; }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// ---------------------------------------------------------------- the land
vec2 landUV(vec2 xz){ return (xz - uLandB.xy) * uLandB.z; }
/** 1 well inside the land's square, falling to 0 at its edge, where the far country takes over. */
float inLand(vec2 xz){ vec2 u = landUV(xz), e = min(u, 1.0 - u); return smoothstep(0.0, 0.05, min(e.x, e.y)); }
/** The far country round the square: rolling hills, and ranges further out. */
float farH(vec2 xz){
  float h = 55.0 + 120.0 * (n2(xz / 2600.0) - 0.5) + 40.0 * (n2(xz / 800.0 + 0.3) - 0.5) + 10.0 * (n2(xz / 210.0 + 0.7) - 0.5);   // as the land's own rolling hills
  return h + smoothstep(3500.0, 12000.0, length(xz)) * (260.0 + 520.0 * n2(xz / 9000.0 + 0.1));
}
vec4 landAt(vec2 xz){ return textureLod(uLandT, landUV(xz), 0.0); }     // ground height; distances to the track, the stream, the firebreak
vec4 coverAt(vec2 xz){ return textureLod(uCoverT, landUV(xz), 0.0); }   // scrub, bush, pine, the airstrip
float roadD(vec2 xz){ return textureLod(uRoadT, landUV(xz), 0.0).r; }
float groundH(vec2 xz){ float k = inLand(xz); if (k >= 1.0) return landAt(xz).r; float h = farH(xz); return k > 0.0 ? mix(h, landAt(xz).r, k) : h; }
/** The ground's height without the grid's bilinear creases: a cubic B-spline in four bilinear lookups, for normals. (A quintic
 *  step between texels flattened the slope at every texel's edge, which showed as a grid from 700 m.) */
float landHs(vec2 xz){
  vec2 n = vec2(textureSize(uLandT, 0)), u = landUV(xz) * n - 0.5, i = floor(u), f = u - i, f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0, w3 = f3 / 6.0;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (i - 0.5 + w1 / g0) / n, h1 = (i + 1.5 + w3 / g1) / n;
  return g0.y * (g0.x * textureLod(uLandT, h0, 0.0).r + g1.x * textureLod(uLandT, vec2(h1.x, h0.y), 0.0).r)
       + g1.y * (g0.x * textureLod(uLandT, vec2(h0.x, h1.y), 0.0).r + g1.x * textureLod(uLandT, h1, 0.0).r);
}
float groundHs(vec2 xz){ float k = inLand(xz); if (k >= 1.0) return landHs(xz); float h = farH(xz); return k > 0.0 ? mix(h, landHs(xz), k) : h; }
/** The fire's edge, as the rules have it: how far a point is outside it (negative inside). */
float fireR(float a){ return textureLod(uFireT, vec2(fract(a / TAU) + 0.5 / 180.0, 0.5), 0.0).r; }
float fireD(vec2 xz){ vec2 d = xz - uFireC.xy; return length(d) - fireR(atan(d.y, d.x)); }
/** How hard the edge burns at a place, as the rules have it: hardest at the head, downwind. */
float heatAt(vec2 xz){ vec2 d = normalize(xz - uFireC.xy + 1e-4); return 0.22 + 0.78 * sq(max(0.0, dot(d, uWind.xy))); }
/** What grows, in metres over the ground: scrub in clumps, bush in the gullies, pines in rows; stumps where it has burnt. */
float growth(vec2 xz, vec4 cv, float burnt){
  float n = n2(xz / 23.0), n1 = n2(xz / 6.5 + 0.5);
  float sc = cv.r * (1.4 + 1.6 * n1) * smoothstep(0.32, 0.6, n * 0.6 + n1 * 0.5);
  float bu = cv.g * (4.5 + 4.0 * n) * smoothstep(0.25, 0.5, n1 * 0.5 + n * 0.6);
  float pi = cv.b * (15.0 + 3.0 * n1) * (0.82 + 0.18 * cos((xz.x * 0.6 + xz.y * 0.1) * 1.3));
  return max(max(sc, bu), pi) * (1.0 - burnt * 0.75) * (1.0 - cv.a);   // burnt scrub stands as dark stumps
}
float farGrowth(vec2 xz){ float n = n2(xz / 40.0), n1 = n2(xz / 9.0 + 0.2); return 5.0 * smoothstep(0.55, 0.75, n * 0.7 + n1 * 0.4); }
/** The surface the rays meet: the ground and what grows on it. */
float growAt(vec2 xz){ float k = inLand(xz); if (k <= 0.0) return farGrowth(xz); float g = mix(farGrowth(xz), growth(xz, coverAt(xz), step(fireD(xz), 0.0)), k);
  return uEyesK.z > 0.0 ? g * smoothstep(1.5, 6.0, length(xz - uCam.xz)) : g; }   // landed: the camera lies in a clearing of its own, not inside a bush
float surfH(vec2 xz){ return groundH(xz) + growAt(xz); }
float surfHs(vec2 xz){ return groundHs(xz) + growAt(xz); }
float marchLand(vec3 ro, vec3 rd, float tMax, float jit){
  float top = uLandK.y + 25.0, t = 0.0;
  if (ro.y > top) { if (rd.y >= -1e-4) return 1e9; t = (ro.y - top) / -rd.y; }
  float lastT = t; bool first = true;
  for (int i = 0; i < 220; i++) {
    vec3 p = ro + rd * t; float d = p.y - groundH(p.xz) - 19.0; d = d > 0.0 ? d + 0.5 : p.y - surfH(p.xz);
    if (d < 0.0015 * t + 0.02) {
      float a = lastT, b = t;
      for (int k = 0; k < 6; k++) { float m = 0.5 * (a + b); vec3 q = ro + rd * m; if (q.y - surfH(q.xz) < 0.0) b = m; else a = m; }
      return b;
    }
    lastT = t; float st = max(d * (t > 2500.0 ? 0.7 : 0.5), 0.02 + 0.004 * t); t += first ? st * (0.4 + 0.6 * jit) : st; first = false;
    if (t > tMax || (p.y > top && rd.y > 0.0)) return 1e9;
  }
  return rd.y < 0.05 ? t : 1e9;   // out of steps on a grazing ray: it was creeping over the ground, so call it ground
}
/** The sun's light reaching a point over the land: the hills' and the trees' shadows, marched towards the sun. */
float sunVis(vec3 p){
  float s = 1.0, t = 2.0;
  for (int i = 0; i < 7; i++) {
    vec3 q = p + uSun * t; if (q.y > uLandK.y + 25.0) break;
    float y = q.y - (i < 5 ? surfH(q.xz) : groundH(q.xz) + 4.0); s = min(s, 6.0 * y / t); if (s < 0.02) break;   // (bilinear heights: enough for shadows, a quarter of the lookups)
    t += max(0.8, t * 0.6);
  }
  return clamp(s, 0.0, 1.0);
}
/** The same far off, where a pixel is metres wide: the hills' shadows only, in a few long steps. */
float sunVisFar(vec3 p){
  float s = 1.0, t = 20.0;
  for (int i = 0; i < 6; i++) { vec3 q = p + uSun * t; if (q.y > uLandK.y) break; s = min(s, 6.0 * (q.y - groundH(q.xz) - 2.0) / t); if (s < 0.02) break; t *= 2.2; }
  return clamp(s, 0.0, 1.0);
}

// ---------------------------------------------------------------- the smoke, as the rules lay it out (model.ts smokeAt)
/** The smoke's density at a point, the glow of the fire on it from below, and how fresh it is (0 old, 1 just off the fire).
 *  On the hill only, the heads' smoke also rises as a column (it is gone by the parachute's flash, so nothing the rules hide changes). */
vec3 smokeAt(vec3 p){
  float s = 0.0, gl = 0.0, fr = 0.0; bool hill = uEyesK.x < 0.5;
  for (int k = 0; k < 8; k++) {
    vec4 S = uSmoke[k]; vec3 q = p - S.xyz; float d = dot(q.xz, uWind.xy); if (d < -60.0) continue;
    float dd = max(d, 0.0), ee; vec2 e = q.xz - uWind.xy * d; ee = dot(e, e);
    float R = 40.0 + 0.28 * dd, yc = 12.0 + 150.0 * (1.0 - exp(-dd / 350.0)), Rv = 30.0 + 0.24 * dd;
    float g = S.w * exp(-ee / (R * R) - sq(q.y - yc) / (Rv * Rv)) * exp(-dd / 1100.0) * smoothstep(-60.0, 10.0, d);
    g *= mix(1.0, 0.5, smoothstep(250.0, 1300.0, dd)) * (hill ? 0.3 : 1.0);   // from the hill the low sheet is a thin veil...
    if (hill) g += 3.0 * S.w * S.w * exp(-ee / sq(35.0 + 0.18 * dd) - sq(q.y - (12.0 + 650.0 * (1.0 - exp(-dd / 350.0)))) / sq(30.0 + 0.25 * dd)) * smoothstep(-40.0, 10.0, d);   // ...and the heads' smoke a column, rising steeply, bent over downwind
    s += g; gl += g * S.w * S.w * exp(-max(q.y, 0.0) / 40.0 - dd / 60.0); fr += g * exp(-dd / 200.0);
  }
  return vec3(s, gl, fr / max(s, 1e-4));
}
/** The smoke's billows: the rules' mean density, broken up by noise that rises and drifts with the wind. */
vec3 billowQ(vec3 p){ return p - vec3(uWind.x, 0.0, uWind.y) * uWind.z * uFireC.z - vec3(0.0, 2.5 * uFireC.z, 0.0); }
/** The billows' broad shape only (one lookup), for their shadows on themselves. */
float billowLo(vec3 p){ return clamp((texture(uN3, billowQ(p) / 190.0).r - 0.42) * 5.0 + 0.6, 0.0, 3.0); }
/** The billows, with their margins eroded where the smoke is thin (thick stays thick, thin breaks into holes). On the hill the
 *  march is too coarse for the 18 m octave, so it is left out; low under the parachute it is 7 m instead. */
float billow(vec3 p, float rho0){
  vec3 q = billowQ(p);
  float a = texture(uN3, q / 190.0).r, b = texture(uN3, q / 52.0 + 0.37).g;
  if (uEyesK.x < 0.5) return clamp((a * 0.6 + b * 0.7 - mix(0.8, 0.3, smoothstep(0.05, 0.8, rho0))) * 10.0, 0.0, 4.0);   // the column's billows: thick inside, a hard eroded edge
  float c = texture(uN3, q / (uEyesK.w < 250.0 ? 7.0 : 18.0) + 0.71).b;
  return clamp((a * 0.7 + b * 0.45 + c * 0.12 - mix(0.62, 0.42, smoothstep(0.0, 0.6, rho0))) * 10.0, 0.0, 3.5);
}

// ---------------------------------------------------------------- what stands: the tube, the appliance and the crew
float gGlove = 0.0;   // the angle round the tube that faces Peter's eye (set in main)
/** The tube, in its own frame (y along it, from its base): a matte black tube with ribs, brushed aluminium caps (the rear one long
 *  and slotted), a red button, and Peter's gloved hand round it. */
vec2 tubeSD(vec3 q){
  float body = sdCyl(q - vec3(0.0, 0.15, 0.0), 0.0235 + 0.0008 * smoothstep(0.6, 0.9, sin(q.y * 260.0)) * step(0.07, q.y) * step(q.y, 0.16), 0.15);
  float sl = step(0.75, fract(atan(q.z, q.x) * 8.0 / TAU + 0.5)) * step(0.012, q.y) * step(q.y, 0.056);   // eight slots in the rear cap
  float cap0 = sdCyl(q - vec3(0.0, 0.033, 0.0), 0.0262 - 0.0018 * sl, 0.033), cap1 = sdCyl(q - vec3(0.0, 0.288, 0.0), 0.0262, 0.012);
  float btn = length(q - vec3(0.0, 0.075, 0.025)) - 0.0065;
  float d = min(body, min(cap0, cap1)); float m = 1.0;
  if (cap0 < body || cap1 < body) m = 2.0; if (btn < d) { d = btn; m = 3.0; }
  // the glove: four fingers curled round the near side, and a thumb along the tube
  float gl = 1e9;
  for (int i = 0; i < 4; i++) { float y = 0.105 + 0.022 * float(i), a0 = gGlove - 1.1, a1 = gGlove + 0.1, a2 = gGlove + 1.3;
    vec3 P0 = vec3(cos(a0) * 0.034, y, sin(a0) * 0.034), P1 = vec3(cos(a1) * 0.035, y, sin(a1) * 0.035), P2 = vec3(cos(a2) * 0.034, y - 0.004, sin(a2) * 0.034);
    gl = min(gl, min(sdSeg(q, P0, P1), sdSeg(q, P1, P2)) - 0.011); }
  { float a = gGlove - 1.4; gl = min(gl, sdSeg(q, vec3(cos(a) * 0.034, 0.1, sin(a) * 0.034), vec3(cos(a) * 0.033, 0.165, sin(a) * 0.033)) - 0.011); }
  if (gl < d) { d = gl; m = 5.0; }
  return vec2(d, m);
}
/** The fire crew's appliance and the crew beside it, in the appliance's frame (x along it, y up from the ground). */
vec2 crewSD(vec3 q, float people){
  float body = sdBox(q - vec3(-0.6, 1.55, 0.0), vec3(2.9, 1.2, 1.2)) - 0.08, cab = sdBox(q - vec3(3.1, 1.3, 0.0), vec3(0.95, 0.95, 1.15)) - 0.12;
  float wheels = min(sdCyl((q - vec3(2.6, 0.5, 0.0)).xzy, 0.5, 1.25), sdCyl((q - vec3(-2.0, 0.5, 0.0)).xzy, 0.5, 1.25));
  float bar = sdBox(q - vec3(3.0, 2.38, 0.0), vec3(0.18, 0.08, 0.8));
  float d = min(body, cab), m = 10.0; if (cab < body) m = 11.0; if (wheels < d) { d = wheels; m = 12.0; } if (bar < d) { d = bar; m = 13.0; }
  if (people > 0.5) for (int i = 0; i < 4; i++) { vec3 o = q - vec3(-3.0 + float(i) * 2.0, 0.0, 2.6 + 0.6 * sin(float(i) * 2.3));
    float s = sdSeg(o, vec3(0.0, 0.3, 0.0), vec3(0.0, 1.45, 0.0)) - 0.24; if (s < d) { d = s; m = 14.0; } }
  return vec2(d, m);
}
/** The nearest of a jittered grid's points: distance (in cells), the vector to it, its id, and the gap to the second nearest. */
/** The paddock a point is in: rows of mostly four-sided fields along the fences' bearing, the rows bending with the land
 *  (they follow its height a little); its id, and how far the point is from its fence, in metres. */
void paddock(vec2 xz, float g, out float id, out float gapM){
  vec2 q = mat2(0.94, -0.34, 0.34, 0.94) * xz + (vec2(n2(xz / 9000.0), n2(xz / 9000.0 + 0.5)) - 0.5) * 300.0 + vec2(0.0, g * 1.2);
  float row = floor(q.y / 190.0), h = hash12(vec2(row, 4.1)), w = 170.0 + 150.0 * h, x = q.x + h * 400.0, col = floor(x / w);
  float fy = q.y - row * 190.0, fx = x - col * w;
  id = hash12(vec2(row, col) + 0.37);
  gapM = min(min(fy, 190.0 - fy), min(fx, w - fx));
}
float cells(vec2 x, float jit, out vec2 r, out float id, out float gap){
  vec2 i = floor(x), f = x - i; float d1 = 9.0, d2 = 9.0;
  for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++) {
    vec2 g = vec2(float(xx), float(yy)), c = i + g, o = 0.5 + jit * (vec2(hash12(c), hash12(c + 17.31)) - 0.5), v = g + o - f; float d = dot(v, v);
    if (d < d1) { d2 = d1; d1 = d; r = v; id = hash12(c + 3.7); } else if (d < d2) d2 = d;
  }
  gap = sqrt(d2) - sqrt(d1); return sqrt(d1);
}
/** A farm fence on the hill: posts every 3 m (a gate post among them), in their frame (x along the fence from uFence.xy, y up from the ground there). */
float fenceSD(vec3 q){
  float i = floor(q.x / 3.0 + 0.5), x = q.x - i * 3.0, big = step(abs(i - 2.0), 0.5);
  return sdBox(vec3(x, q.y - 0.6 - 0.15 * big, q.z), vec3(0.05 + 0.04 * big, 0.6 + 0.15 * big, 0.05 + 0.04 * big));
}
mat3 tubeM(){ vec3 y = uTubeD.xyz, x = normalize(cross(y, vec3(0.0, 0.0, 1.0) + 1e-4)), z = cross(x, y); return mat3(x, y, z); }

// ---------------------------------------------------------------- light
vec3 sunCol(){ return sunT(0.25, uSun.y) * SUN; }
vec3 skyAmb(vec3 N){
  vec3 up = vec3(0.21, 0.30, 0.5), low = vec3(0.12, 0.12, 0.08);
  return mix(low, up, N.y * 0.5 + 0.5) * SUN * 0.12 * gDay;
}
vec3 gTint = vec3(1.0);   // the sun's colour through the smoke at the point being lit (set round the land's lighting)
vec3 lit(vec3 alb, vec3 N, vec3 V, float rough, float spec, float sh, float ao){
  vec3 sc = sunCol() * gTint; float nl = max(dot(N, uSun), 0.0), nv = max(dot(N, V), 0.03);
  vec3 H = normalize(uSun + V); float nh = max(dot(N, H), 0.0);
  vec3 bounce = vec3(0.1, 0.09, 0.05) * sc * max(uSun.y, 0.0) * 0.3 * (0.55 - 0.45 * N.y);
  vec3 col = alb / PI * (sc * nl * sh + skyAmb(N) * ao * 4.4 + bounce * ao);
  col += spec * (0.04 + 0.96 * pow(1.0 - max(dot(H, V), 0.0), 5.0)) * min(ggx(nh, max(rough, 0.15)), 12.0) * 0.25 / max(nv, 0.3) * nl * sh * sc;
  return col;
}
/** The smoke's shadow on a point: its optical depth a little way towards the sun, the nearest part shaped by the billows. */
float smokeTau(vec3 p){ vec3 p1 = p + uSun * 110.0; float t = smokeAt(p1).x * billowLo(p1) * 200.0 + smokeAt(p + uSun * 380.0).x * 230.0; return t * 0.013 * uWind.w * 0.8; }   // (two taps: it is worked out for every pixel of land)
/** Sunlight through that much smoke: dimmer, and redder (the blue goes first). */
vec3 smokeTint(float tau){ return exp(-tau * vec3(0.75, 1.0, 1.3)); }
`;

const EYES_MAIN = /* glsl */ `
/** The smoke the rules leave out (it hides nothing): wisps curling up off the burning edge, leaning downwind, and a few
 *  smouldering stumps behind it, each a thin column that bends over in the wind and meanders. Density in the plume's units
 *  (never thinner than rmin, the march's own resolution, with its total kept), and the edge's glow on it. */
vec2 wispAt(vec3 p, float rmin){
  float y = p.y - groundH(p.xz); if (y > 95.0 || y < -3.0) return vec2(0.0);
  vec2 wv = vec2(-uWind.y, uWind.x);
  vec2 b = p.xz - uWind.xy * (0.35 * y + 0.045 * y * y) - wv * (n2(p.xz / 440.0 + y * 0.003 + uFireC.z * 0.003) - 0.5) * 0.5 * y;   // where what is here rose from
  vec2 be = p.xz - uWind.xy * y * 2.2; float fd = fireD(b), fe = fireD(be), h = heatAt(be);   // the edge's own smoke lies low, blown flat
  if (min(fd, fe) > 25.0) return vec2(0.0);
  float w0 = 8.0 + 0.6 * y, w = max(w0, rmin);
  float e = exp(-sq((fe + 3.0) / w)) * (w0 / w) * (0.6 + h) * exp(-y / 22.0);
  e *= smoothstep(0.3, 0.6, n2(be / 40.0 + vec2(0.0, uFireC.z * 0.01)) * 0.6 + 0.5 * h);   // in tongues, thicker at the head
  float sm = 0.0;
  if (fd < -30.0) { vec2 r; float id, gap; float cd = cells(b / 70.0, 0.8, r, id, gap); float r0 = 3.0 + 0.32 * y, rr = max(r0, rmin);
    sm = step(id, 0.10) * (0.35 + 0.65 * id / 0.10) * exp(-sq(cd * 70.0 / rr)) * sq(r0 / rr) * exp(-y / 16.0); }
  return vec2(0.7 * e + 0.6 * sm, e * h * exp(-y / 12.0));
}
void main(){
  Rc = RG + uAlt; Cc = vec3(0.0, -Rc, 0.0); gDay = smoothstep(-0.14, 0.04, uSun.y) * 0.985 + 0.015;
  vec2 pc = (gl_FragCoord.xy + uJit - 0.5 * uRes) / (0.5 * uRes.y);
  vec3 rd = normalize(uCamM * vec3(pc * uTan, 1.0)), ro = uCam;
  float jit = ign(gl_FragCoord.xy, uFrame), jit2 = ign(gl_FragCoord.yx + 17.0, uFrame), jw = hash12(gl_FragCoord.xy * 1.37 + mod(uFrame, 61.0) * 19.19);   // jw: white noise for the smoke marches (IGN left a grid in thin smoke)
  float foot = 2.0 * uTan / uRes.y;      // a pixel's width at a metre
  bool hill = uEyesK.x < 0.5;
  if (uTube.w > 0.5) { vec3 qe = transpose(tubeM()) * (uCam - uTube.xyz); gGlove = atan(qe.z, qe.x); }
  // ---- what the ray meets: the land, the tube in Peter's hands, the appliance, the fence, the spent rocket
  float tG = marchLand(ro, rd, hill ? 30000.0 : 9000.0, jit);
  float tT = 1e9, mT = 0.0;
  if (uTube.w > 0.5) { vec2 b = sphere(ro, rd, uTube.xyz + uTubeD.xyz * 0.15, 0.2); if (b.y > 0.0) { mat3 M = tubeM(); float t = max(b.x, 0.0);
    for (int i = 0; i < 64; i++) { vec2 d = tubeSD(transpose(M) * (ro + rd * t - uTube.xyz)); if (d.x < 0.0002) { tT = t; mT = d.y; break; } t += d.x; if (t > b.y) break; } } }
  float tK = 1e9, mK = 0.0; vec3 cK = vec3(uCrew.x, groundH(uCrew.xy), uCrew.y);
  { vec2 b = sphere(ro, rd, cK + vec3(0.0, 1.5, 0.0), 7.5); mat2 R = rot(uCrew.z);
    if (b.y > 0.0 && b.x < tG) { float t = max(b.x, 0.0); for (int i = 0; i < 48; i++) { vec3 q = ro + rd * t - cK; q.xz = R * q.xz; vec2 d = crewSD(q, uCrew.w); if (d.x < 0.0008 * t + 0.002) { tK = t; mK = d.y; break; } t += d.x; if (t > b.y) break; } } }
  // the fence: posts along a line in front of Peter, each standing on the ground under it
  float tF = 1e9; vec3 fq = vec3(0.0); vec2 fa = uFence.xy, fu = uFence.zw, fv = vec2(-fu.y, fu.x);
  if (hill && uFence.z * uFence.z + uFence.w * uFence.w > 0.5) {
    vec2 c = fa; vec2 b = sphere(ro, rd, vec3(c.x, groundH(c) + 0.7, c.y), 40.0);
    if (b.y > 0.0 && b.x < tG) { float t = max(b.x, 0.0);
      for (int i = 0; i < 56; i++) { vec3 p = ro + rd * t; vec2 l = p.xz - fa; vec3 q = vec3(dot(l, fu), p.y - groundH(p.xz), dot(l, fv));
        if (abs(q.x) > 36.0) { t += 0.5; if (t > b.y) break; continue; }
        float d = fenceSD(q); if (d < 0.002) { tF = t; fq = q; break; } t += max(d, 0.01); if (t > min(b.y, tG)) break; } } }
  float tS = 1e9;
  if (uSpent.w > 0.5) { vec2 b = sphere(ro, rd, uSpent.xyz, 0.5); if (b.y > 0.0) { float t = max(b.x, 0.0);
    for (int i = 0; i < 32; i++) { float d = sdSeg(ro + rd * t - uSpent.xyz, vec3(0.0, -0.13, 0.0), vec3(0.12, 0.13, 0.04)) - 0.022; if (d < 0.0005) { tS = t; break; } t += d; if (t > b.y) break; } } }
  float tHit = min(min(tG, tF), min(min(tT, tK), tS));
  vec3 col; float depth = 3000.0;
  if (tHit > 1e8) {
    // ---- the sky, and the sun in it
    col = skyAt(vec3(0.0, 1.0, 0.0), rd);
    float mu = dot(rd, uSun); col += sunT(0.25, uSun.y) * SUN * 60.0 * smoothstep(0.99996, 0.99999, mu);
  } else if (tHit == tT) {
    // ---- the tube: matte black, a long slotted aluminium rear cap and a short front one, a red button, the glove
    vec3 p = ro + rd * tHit; mat3 M = tubeM(); vec3 q = transpose(M) * (p - uTube.xyz); vec2 e = vec2(0.0004, -0.0004);
    vec3 Nq = normalize(e.xyy * tubeSD(q + e.xyy).x + e.yyx * tubeSD(q + e.yyx).x + e.yxy * tubeSD(q + e.yxy).x + e.xxx * tubeSD(q + e.xxx).x), N = M * Nq, V = -rd;
    float a = atan(q.z, q.x);
    vec3 alb = vec3(0.02); float rough = 0.55, spec = 0.4, refl = 0.12;
    if (mT < 1.5) N = normalize(N + M * vec3(-sin(a), 0.0, cos(a)) * sin(q.y * 900.0) * sin(a * 60.0) * 0.15);   // the carbon weave
    if (mT > 1.5 && mT < 2.5) { alb = vec3(0.30) * (0.85 + 0.3 * n2(vec2(a * 40.0, q.y * 3.0))); rough = 0.35; spec = 0.9; refl = 0.5; }   // brushed aluminium
    else if (mT > 2.5 && mT < 3.5) { alb = vec3(0.7, 0.03, 0.02); rough = 0.3; }
    else if (mT > 4.5) { alb = vec3(0.03); rough = 0.8; spec = 0.1; refl = 0.0; }                                   // the glove
    col = lit(alb, N, V, rough, spec, 1.0, 0.9);
    col += skyAt(vec3(0.0, 1.0, 0.0), reflect(rd, N)) * spec * refl;
    depth = -tHit;
  } else if (tHit == tS) {
    vec3 p = ro + rd * tHit; vec3 N = normalize(p - uSpent.xyz - vec3(0.0, clamp(p.y - uSpent.y, -0.13, 0.13), 0.0));
    col = lit(vec3(0.03), N, -rd, 0.4, 0.5, 1.0, 1.0); depth = tHit * 0.001;
  } else if (tHit == tF) {
    // ---- a fence post: grey, weathered pine
    vec3 p = ro + rd * tHit; vec2 e = vec2(0.003, -0.003);
    vec3 Nq = normalize(e.xyy * fenceSD(fq + e.xyy) + e.yyx * fenceSD(fq + e.yyx) + e.yxy * fenceSD(fq + e.yxy) + e.xxx * fenceSD(fq + e.xxx));
    vec3 N = normalize(vec3(fu.x, 0.0, fu.y) * Nq.x + vec3(0.0, Nq.y, 0.0) + vec3(fv.x, 0.0, fv.y) * Nq.z);
    vec3 alb = vec3(0.46, 0.42, 0.36) * (0.75 + 0.5 * n2(vec2(fq.x * 9.0, fq.y * 0.8)));
    col = lit(alb, N, -rd, 0.8, 0.1, sunVis(p + N * 0.05), 0.9); depth = tHit * 0.001;
  } else if (tHit == tK) {
    vec3 p = ro + rd * tHit; mat2 R = rot(uCrew.z); vec2 e = vec2(0.01, -0.01);
    vec3 q = p - cK; q.xz = R * q.xz;
    vec3 Nq = normalize(e.xyy * crewSD(q + e.xyy, uCrew.w).x + e.yyx * crewSD(q + e.yyx, uCrew.w).x + e.yxy * crewSD(q + e.yxy, uCrew.w).x + e.xxx * crewSD(q + e.xxx, uCrew.w).x);
    vec3 N = Nq; N.xz = transpose(R) * Nq.xz;
    vec3 alb = mK < 10.5 ? vec3(0.62, 0.05, 0.03) : mK < 11.5 ? vec3(0.66, 0.06, 0.04) : mK < 12.5 ? vec3(0.03) : mK < 13.5 ? vec3(0.1, 0.2, 0.9) : vec3(0.85, 0.7, 0.05);
    if (mK < 10.5 && q.y > 1.3 && q.y < 1.42) alb = vec3(0.85, 0.8, 0.1);          // the stripe
    if (mK < 11.5 && Nq.y > 0.9) alb = vec3(0.75);                                  // the white roof
    gTint = smokeTint(smokeTau(p)); col = lit(alb, N, -rd, 0.4, 0.4, sunVis(p + N * 0.1), 1.0); gTint = vec3(1.0);
    if (mK > 12.5 && mK < 13.5) col += vec3(0.2, 0.3, 1.0) * SUN * 0.4 * step(0.5, fract(uFireC.z * 2.0));   // the light bar
    depth = tHit * 0.001;
  } else {
    // ---- the land
    vec3 p = ro + rd * tHit, V = -rd; vec2 xz = p.xz; float k = inLand(xz);
    float px = tHit * foot;                                         // a pixel, in metres, here
    float ef = max(0.35, px * 1.2);
    vec3 N = normalize(vec3(surfHs(xz - vec2(ef, 0.0)) - surfHs(xz + vec2(ef, 0.0)), 2.0 * ef, surfHs(xz - vec2(0.0, ef)) - surfHs(xz + vec2(0.0, ef))));
    vec4 L4 = k > 0.0 ? landAt(xz) : vec4(0.0, 1e3, 1e3, 1e3), C4 = k > 0.0 ? coverAt(xz) : vec4(0.0); float dr = k > 0.0 ? abs(roadD(xz)) : 1e3;
    L4.yzw = abs(L4.yzw);                                            // (the distances are signed, so they interpolate without a crease)
    float g = groundH(xz), above = max(surfH(xz) - g, 0.0), fd = k > 0.0 ? fireD(xz) : 1e3;
    float n = n2(xz / 9.0), nf = n2(xz / 4.1 + 0.31), nb = n2(xz / 31.0 + 0.6);
    // the edge as the eye sees it: ragged at two scales round the rules' line
    float fdv = fd + (n2(xz / 9.0 + 0.4) - 0.5) * 10.0 + (n2(xz / 2.3 + 0.8) - 0.5) * 3.0;
    // an island here and there that the fire went round
    float iv = n2(xz / 360.0) * 0.6 + n2(xz / 88.0 + 0.3) * 0.4, island = step(0.72, iv) * step(-140.0, fd), iRim = island * (1.0 - smoothstep(0.72, 0.745, iv));
    float burnt = step(fdv, 0.0) * (1.0 - island);
    // the pasture: summer-dry on the tops, greener in the gullies and by the water, a tint to each paddock and a fence round it
    float wet = clamp(1.0 - L4.z / 120.0, 0.0, 1.0) * 0.6 + clamp(0.6 - g / 220.0, 0.0, 1.0) * 0.5;
    float pid, pgap; paddock(xz, g, pid, pgap); pgap /= 110.0;
    vec3 alb = mix(vec3(0.17, 0.165, 0.075), vec3(0.075, 0.15, 0.04), clamp(wet + 0.35 + (pid - 0.5) * 0.45 + (nb - 0.5) * 0.5, 0.0, 1.0)) * (0.88 + 0.24 * pid) * (0.84 + 0.22 * nb + 0.1 * n);
    if (pid > 0.85) alb = mix(alb, vec3(0.30, 0.27, 0.13) * (0.9 + 0.2 * nb), 0.7);                                   // a paddock cut for hay
    float slope = 1.0 - N.y;
    alb *= mix(1.0, 0.9 + 0.1 * sin(g * 2.4), smoothstep(0.22, 0.35, slope) * smoothstep(1.3, 0.6, px));     // terracettes: the stock's paths along the slope
    if (uEyesK.w < 150.0) alb *= mix(1.0, 0.86 + 0.28 * n2(xz / 0.5 + 0.2), smoothstep(0.3, 0.12, px));        // tussock, close up
    float rough = 0.9, spec = 0.08;
    // what grows: crowns of scrub, bush and pine, each at its own size, with dark gaps between
    float gn = n2(xz / 23.0), gn1 = n2(xz / 6.5 + 0.5);
    float fc = max(max(min(1.0, C4.r * 1.4) * smoothstep(0.22, 0.42, gn * 0.6 + gn1 * 0.5), smoothstep(0.45, 0.55, C4.g + (n - 0.5) * 0.3) * smoothstep(0.15, 0.35, gn1 * 0.5 + gn * 0.6)), smoothstep(0.45, 0.55, C4.b + (n - 0.5) * 0.3));   // bush and pine with hard edges
    float gr = max(clamp(above / 3.0, 0.0, 1.0), fc * k);
    float isPine = step(max(C4.r, C4.g), C4.b - 0.01), isBush = (1.0 - isPine) * step(C4.r, C4.g);
    float cs = mix(mix(2.5, 9.0, isBush), 3.5, isPine);
    vec2 r; float id, gap; float d = cells(xz / cs, mix(0.9, 0.2, isPine), r, id, gap);
    float crad = 0.4 + 0.12 * id, crown = smoothstep(crad + 0.07, crad - 0.07, d), near = smoothstep(0.3 * cs, 0.12 * cs, px);   // only once a crown is a few pixels wide (no moiré)
    float isScrub = 1.0 - isPine - isBush;
    vec3 crownC = mix(mix(vec3(0.07, 0.085, 0.04), vec3(0.03, 0.06, 0.03), isBush), vec3(0.025, 0.045, 0.03), isPine) * (0.8 + 0.4 * id);
    crownC = mix(crownC, vec3(0.55, 0.42, 0.04), 0.5 * isScrub * smoothstep(0.6, 0.72, n2(xz / 136.0 + 0.9)));               // gorse in flower, in patches, at every distance
    crownC = mix(crownC, id < 0.12 ? vec3(0.55, 0.42, 0.05) : vec3(0.30, 0.26, 0.25), isScrub * near * (step(id, 0.12) + step(0.9, id)) * 0.8);   // close up: a gorse bush, a dead one
    crownC *= 1.0 - 0.4 * clamp(d / crad, 0.0, 1.0) * near;                                                             // each crown darker at its rim
    if (isScrub > 0.5 && near > 0.0) { vec2 fr; float fid, fgap; float fdd = cells(xz / 0.6, 0.8, fr, fid, fgap);
      crownC = mix(crownC, vec3(0.6, 0.57, 0.45), step(0.85, fid) * smoothstep(0.32, 0.22, fdd) * 0.4 * near); }      // mānuka in flower: round cream specks
    if (k < 1.0) crownC = mix(vec3(0.05, 0.075, 0.04), crownC, k);
    float cov = gr * k + (1.0 - k) * clamp(above / 3.0, 0.0, 1.0);
    vec3 covC = mix(crownC * 0.8, mix(vec3(0.05, 0.035, 0.02), crownC, crown), near);
    alb = mix(alb, covC, cov * (1.0 - burnt));
    N = normalize(N - vec3(r.x, 0.0, r.y) / crad * 0.6 * crown * near * cov * (1.0 - burnt));
    // lone trees in the paddocks, and the shadows they throw away from the sun
    if (k > 0.0) { vec2 tr; float tid, tgap; vec2 so = -uSun.xz / max(uSun.y, 0.2) * 7.0;
      float td = cells(xz / 38.0, 0.9, tr, tid, tgap) * 38.0, ts = length(tr * 38.0 + so);   // the nearest tree, and its shadow thrown off it
      float lone = step(tid, 0.1) * (1.0 - cov) * (1.0 - burnt) * (1.0 - C4.a), rr = 3.0 + 3.0 * tid / 0.1;
      if (lone > 0.0) { float cTree = smoothstep(rr + px, rr - px, td), cSh = smoothstep(rr * 1.1 + px, rr * 0.9 - px, ts);
        alb = mix(alb, alb * 0.25, cSh * (1.0 - cTree)); alb = mix(alb, vec3(0.03, 0.06, 0.025) * (0.8 + 0.4 * n2(xz / 1.3)), cTree); } }
    // shelterbelts along some paddock edges, and their shadows
    if (k > 0.0 && pgap * 110.0 < 16.0) { float belt = step(pgap * 110.0, 4.0) * step(0.6, n2(xz / 130.0 + 1.7));   // along stretches of the edges, not round whole paddocks
      vec2 so = -uSun.xz / max(uSun.y, 0.2) * 9.0; float sid, sgap; paddock(xz - so, g, sid, sgap); sgap /= 110.0;
      float bsh = step(sgap * 110.0, 4.0) * step(0.6, n2((xz - so) / 130.0 + 1.7)) * (1.0 - belt);
      alb = mix(alb, alb * 0.3, bsh * (1.0 - burnt)); alb = mix(alb, vec3(0.025, 0.05, 0.03) * (0.8 + 0.4 * nf), belt * (1.0 - burnt)); }
    // the fences between paddocks
    alb *= 1.0 - 0.4 * smoothstep(px + 0.2, 0.2, pgap * 220.0 * 0.5) * min(1.0, 0.4 / px) * (1.0 - cov) * k;
    alb = mix(alb, vec3(0.28, 0.27, 0.14) * (0.9 + 0.2 * nf), C4.a);                              // the airstrip, mown
    // bare earth, gravel, seal and water (each as wide as it is, never under a pixel and a half, fading as it thins)
    float pxb = px * 1.5;
    #define BAND(d, w) (smoothstep(max(w, pxb) + pxb, max(w, pxb) - pxb * 0.5, d) * min(1.0, (w) / pxb))
    alb = mix(alb, vec3(0.30, 0.22, 0.15) * (0.85 + 0.3 * nf), BAND(L4.w, 6.5));                   // the firebreak, bulldozed
    alb = mix(alb, vec3(0.42, 0.39, 0.32) * (0.9 + 0.2 * nf), BAND(L4.y, 2.4) * (1.0 - 0.6 * burnt));  // the farm track's gravel
    alb *= 1.0 - 0.45 * smoothstep(0.35, 0.1, abs(L4.y - 0.8)) * smoothstep(0.3, 0.08, px) * (1.0 - burnt);   // its wheel ruts, close up
    alb = mix(alb, vec3(0.06, 0.06, 0.065), BAND(dr, 3.5));                                         // the road's seal
    alb = mix(alb, vec3(0.42, 0.40, 0.36) * (0.8 + 0.4 * nf), BAND(L4.z, 5.5));                    // the stream's shingle
    float water = BAND(L4.z, 2.5);
    vec3 E = vec3(0.0);
    float h = heatAt(xz);
    if (burnt > 0.5) {
      // char: matte where pasture burnt, black where scrub did, white ash in blotches where it burnt hottest; a brown rim just
      // behind the edge; burnt scrub standing as dark stumps; embers just behind the edge
      alb = mix(vec3(0.03, 0.025, 0.02), vec3(0.012), fc);
      alb = mix(alb, vec3(0.09, 0.05, 0.03), smoothstep(-25.0, 0.0, fdv));
      alb = mix(alb, vec3(0.17, 0.165, 0.16), 0.6 * smoothstep(0.62, 0.8, n2(xz / 112.0)) * smoothstep(0.5, 0.65, n2(xz / 900.0 + 0.3)) * fc * smoothstep(-8.0, -30.0, fdv)) * (0.85 + 0.3 * nf);
      alb *= 1.0 - 0.6 * fc * step(0.55, n2(xz / 1.5 + 0.2)) * smoothstep(0.6, 0.2, px);   // (only where a stump is a pixel or more: no grain far off)
      float emb = exp(fdv / 10.0) * smoothstep(0.62, 0.86, n2(xz / 2.3 + vec2(uFireC.z * 0.03, 0.0)));
      E += vec3(1.0, 0.3, 0.05) * SUN * 0.15 * emb * h * (0.7 + 0.3 * sin(uFireC.z * 6.0 + nf * 20.0));
    } else alb = mix(alb, vec3(0.10, 0.07, 0.04), smoothstep(22.0, 4.0, fdv) * 0.85 * k * (1.0 - island));   // the scorched fringe outside it
    alb = mix(alb, vec3(0.16, 0.10, 0.05), iRim * step(fdv, 0.0));                                     // round an island: scorched
    // the burning edge: flames deeper at the head, leaning downwind, broken into smouldering dots along the back
    if (k > 0.0 && abs(fd) < 70.0) {
      vec2 xs = xz - uWind.xy * (2.0 + 10.0 * h) * n2(xz / 3.0 + uFireC.z * vec2(0.9, 0.3));
      float fs = fireD(xs) + (n2(xs / 9.0 + 0.4) - 0.5) * 10.0 + (n2(xs / 2.3 + 0.8) - 0.5) * 3.0;
      float head = smoothstep(0.5, 0.7, h);
      float w = max(mix(1.2, 9.0, h * h), mix(0.6, 1.3, head) * px), fl = 0.65 + 0.35 * sin(uFireC.z * 9.0 + nf * 30.0) * sin(uFireC.z * 5.3 + n * 17.0);
      float band = exp(-sq((fs + 0.5 * w) / (0.5 * w + 0.5 * px)));
      if (h < 0.6) band *= smoothstep(0.5, 0.75, n2(xz / 25.0 + 0.1));                                        // the flanks and back: dots that smoulder
      band *= 0.35 + 0.65 * smoothstep(0.3, 0.65, n2(xz / 14.0 + uFireC.z * vec2(0.02, 0.05)));            // hot runs and quieter stretches
      float halo = head * exp(-sq(fs / (w * 3.0 + 6.0))) * 0.015;
      vec3 body = mix(vec3(1.0, 0.12, 0.02) * 0.2, vec3(1.0, 0.26, 0.03) * (0.25 + 0.9 * h), head);
      E += body * SUN * (band * fl + halo) + vec3(1.0, 0.6, 0.2) * SUN * 2.5 * h * head * band * band * fl * fl;
      E *= mix(1.0, mix(1.0, 2.2, smoothstep(300.0, 1500.0, tHit)), head);                                // the head's line still reads from far off
    }
    float sh = px > 2.5 ? sunVisFar(p) : sunVis(p + N * 0.2); gTint = smokeTint(smokeTau(p));
    // the parachute's shadow, from 200 m down: a small scalloped disc (it falls 1.2 times the height away)
    if (uChute.w > 0.5) { float hc = uChute.y - p.y; if (hc < 200.0) { vec3 v = cross(uChute.xyz - p, uSun); float dd = length(v), pen = 0.0047 * hc + px;
      vec3 ax = normalize(cross(uSun, vec3(0.0, 1.0, 0.0))), ay = cross(ax, uSun); float an = atan(dot(v, ay), dot(v, ax)), rad = 0.9 * (1.0 + 0.08 * cos(8.0 * an));
      sh *= 1.0 - 0.8 * smoothstep(rad + pen, rad - pen, dd); } }
    float ao = clamp(0.55 + 0.45 * (above / max(growth(xz, C4, burnt) + 0.2, 0.2)), 0.35, 1.0);
    if (hill && tHit < 120.0) alb = mix(alb, vec3(0.42, 0.36, 0.18), smoothstep(0.25, 0.5, n2(xz / 25.0) * n2(xz / 5.6 + 0.2)) * 0.6 * (1.0 - burnt) * (1.0 - cov));   // seed heads
    if (hill && tHit < 60.0) {                                       // the grass at Peter's feet: blades that catch the sun
      vec2 gq = xz / 0.08; N = normalize(N + vec3(n2(gq) - 0.5, 0.0, n2(gq + 0.5) - 0.5) * 0.5 + vec3(n2(xz / 0.4) - 0.5, 0.0, n2(xz / 0.4 + 0.3) - 0.5) * 0.4);
      spec = 0.3 * smoothstep(0.55, 0.8, n2(xz / 0.05 + 0.1)); rough = 0.45; alb *= 0.85 + 0.3 * n2(xz / 0.15);
    }
    if (water > 0.01) { vec3 R = reflect(rd, vec3(0.0, 1.0, 0.0)); vec3 wc = vec3(0.02, 0.035, 0.03) * skyAmb(vec3(0.0, 1.0, 0.0)) * 3.0 + skyAt(vec3(0.0, 1.0, 0.0), R) * (0.02 + 0.98 * pow(1.0 - max(dot(V, vec3(0.0, 1.0, 0.0)), 0.0), 5.0)) * 0.8;
      col = mix(lit(alb, N, V, rough, spec, sh, ao), wc, water); }
    else col = lit(alb, N, V, rough, spec, sh, ao);
    gTint = vec3(1.0);
    col += E;
    // the flames seen side-on from the hill: tongues 5 to 15 m tall, looked for a little before the ground
    if (hill && abs(fd) < 120.0) for (int j = 0; j < 3; j++) {
      float back = j == 0 ? 6.0 : j == 1 ? 14.0 : 30.0; vec3 q = ro + rd * (tHit - back); float fq = fireD(q.xz), hq = heatAt(q.xz), wq = mix(1.2, 9.0, hq * hq) + 2.0;
      float up = q.y - groundH(q.xz), top = (2.0 + 10.0 * hq) * n2(q.xz / 4.0 + uFireC.z * vec2(0.3, 0.9));
      if (abs(fq + 0.5 * wq) < wq && up > 0.0 && up < top) { col += vec3(1.0, 0.35, 0.05) * SUN * 1.5 * (1.0 - up / top); break; }
    }
    depth = tHit * 0.001;
  }
  // ---- the fence's wires: found where the ray crosses the fence's plane, five strands a few millimetres thick
  if (hill && uFence.z * uFence.z + uFence.w * uFence.w > 0.5) { float dn = dot(rd.xz, fv);
    if (abs(dn) > 1e-4) { float tw = dot(fa - ro.xz, fv) / dn; vec3 pw = ro + rd * tw; float qx = dot(pw.xz - fa, fu);
      if (tw > 0.0 && tw < tHit && abs(qx) < 36.0) { float y = pw.y - groundH(pw.xz), pxw = tw * foot, cov = 0.0;
        for (int j = 0; j < 5; j++) cov = max(cov, clamp(1.0 - abs(y - 0.25 - 0.2 * float(j)) / pxw, 0.0, 1.0));
        col = mix(col, lit(vec3(0.45), vec3(0.0, 1.0, 0.0), -rd, 0.4, 0.6, 1.0, 1.0), cov * min(1.0, 0.004 / (tw * foot))); } } }
  // ---- the launch: a brief puff at the muzzle (no trail: the sources call it smokeless, or a puff), and the exhaust's point of light
  if (uSmokeTrail.w >= 0.0) {
    vec3 a = uSmokeTrail.xyz; float age = uSmokeTrail.w, T = 1.0; vec3 S = vec3(0.0), sc = sunCol();
    if (age < 2.5) for (int i = 0; i < 5; i++) {
      float fi = float(i), ag = max(age - fi * 0.03, 0.0);
      vec3 c = a + vec3(uTubeD.x, uTubeD.y, uTubeD.z) * (0.15 + fi * 0.35) * (1.0 - exp(-ag * 4.0)) + vec3(uWind.x, 0.25, uWind.y) * ag * 3.0;
      float rr = 0.06 + 0.35 * (1.0 - exp(-ag * 1.5)) + 0.04 * fi, oc = dot(c - ro, rd); if (oc < 0.0 || oc > tHit) continue;
      float d2 = dot(c - ro, c - ro) - oc * oc, rho = exp(-d2 / (rr * rr)) * exp(-ag * 2.5) * (1.0 - 0.15 * fi);
      float al = 1.0 - exp(-rho * 1.5); S += T * al * (sc * 0.05 + skyAmb(vec3(0.0, 1.0, 0.0)) * 0.9) * 0.8; T *= 1.0 - al;
    }
    col = col * T + S;
    vec3 rv = uRocket.xyz - ro; float ot = dot(rv, rd); if (ot > 0.0 && ot < tHit && uRocket.w > 0.0) { float d = length(rv - rd * ot) / max(ot * foot, 1e-4);
      col += vec3(1.0, 0.85, 0.6) * SUN * 8.0 * uRocket.w * exp(-d * d * 0.35) + vec3(1.0, 0.6, 0.3) * SUN * 1.5 * uRocket.w * exp(-d * 0.8); }
  }
  // ---- the muzzle flash
  if (uTubeD.w > 0.0 && uTube.w > 0.5) { vec3 mz = uTube.xyz + uTubeD.xyz * 0.32; float ot = max(dot(mz - ro, rd), 0.0), d = length(mz - ro - rd * ot);
    col += vec3(1.0, 0.8, 0.5) * SUN * 6.0 * uTubeD.w * exp(-d * d / 0.003); }
  // ---- the wisps off the edge and the smouldering stumps: a short march through the burning ground's box
  if (uFireB.x > 0.0 && uEyesK.z <= 0.0) {   // (not once landed: a glimpse of grass and sky before the cut)
    vec3 inv = 1.0 / (rd + vec3(1e-6)), a = vec3(uFireC.x - uFireB.x, uFireB.y, uFireC.y - uFireB.x), b = vec3(uFireC.x + uFireB.x, uFireB.z, uFireC.y + uFireB.x);
    vec3 t0 = (a - ro) * inv, t1 = (b - ro) * inv, tl = min(t0, t1), th = max(t0, t1);
    float tA = max(max(max(tl.x, tl.y), tl.z), 0.0), tB = min(min(min(th.x, th.y), th.z), tHit);
    if (tB > tA) {
      int N = hill ? 10 : int(clamp((tB - tA) / 12.0, 5.0, 8.0)); float dt = (tB - tA) / float(N), T = 1.0; vec3 S = vec3(0.0);
      vec3 Lw = sunCol() * 0.55 * smokeTint(smokeTau(ro + rd * (0.5 * (tA + tB)))) + skyAmb(vec3(0.0, 1.0, 0.0)) * 0.4;
      for (int i = 0; i < 14; i++) {
        if (i >= N) break;
        vec3 p = ro + rd * (tA + (float(i) + jw) * dt); vec2 w = wispAt(p, 0.35 * dt); if (w.x < 0.01) continue;
        float rho = w.x * (0.3 + 0.7 * smoothstep(0.3, 0.7, texture(uN3, billowQ(p) / 14.0).g)), a2 = 1.0 - exp(-rho * 0.013 * dt);   // thin wood smoke: blue-grey, in strands
        S += T * a2 * (vec3(0.55, 0.60, 0.68) * Lw + vec3(1.0, 0.32, 0.06) * SUN * 0.08 * w.y / max(w.x, 0.01)); T *= 1.0 - a2;
      }
      col = col * T + S;
    }
  }
  // ---- the smoke: marched through the plume's own box, lit by the sun through itself, opaque by the fire and thin far off
  {
    vec3 inv = 1.0 / (rd + vec3(1e-6)), t0 = (uPlumeA.xyz - ro) * inv, t1 = (uPlumeB.xyz - ro) * inv, tl = min(t0, t1), th = max(t0, t1);
    float tA = max(max(max(tl.x, tl.y), tl.z), 0.0), tB = min(min(min(th.x, th.y), th.z), min(tHit, hill ? 6000.0 : 5000.0));
    if (tB > tA && uEyesK.z <= 0.0) {
      if (hill) tB = min(tB, tA + 3500.0);
      int N = hill ? 20 : int(clamp((tB - tA) / 14.0, 10.0, 18.0)); float L = tB - tA, dt = L / float(N), T = 1.0; vec3 S = vec3(0.0), sc = sunCol(), amb = skyAmb(vec3(0.0, 1.0, 0.0));
      float ph = (0.6 * hg(dot(rd, uSun), 0.45) + 0.4 * hg(dot(rd, uSun), -0.15)) / (4.0 * PI);   // (hg() is not normalised)
      for (int i = 0; i < 36; i++) {
        if (i >= N || T < 0.02) break;
        float t = tA + (float(i) + jw) * dt;
        vec3 p = ro + rd * t; vec3 sg = smokeAt(p);
        if (sg.x < 0.004) continue;
        float rho = sg.x * billow(p, sg.x) * uWind.w; rho *= mix(0.4, 1.0, smoothstep(0.1, 0.9, rho)); float ext = rho * 0.013;   // the broad thin sheets far downwind drawn thinner: what is thick stays thick
        vec3 p1 = p + uSun * (hill ? 50.0 : 90.0);
        float tauS = smokeAt(p1).x * billowLo(p1) * (hill ? 160.0 : 290.0) * 0.013 * uWind.w, Ts = exp(-tauS);   // the sun through the smoke above it: one tap, shaped by the billows
        float powder = 1.0 - exp(-rho * dt * 0.05);                                                // dark edges on the sunlit side, as thick smoke has
        vec3 Ls = sc * smokeTint(tauS) * ph * 4.0 * (0.35 + 0.65 * powder) + amb * 0.22 * (0.45 + 0.55 * Ts) + vec3(1.0, 0.30, 0.05) * SUN * 0.10 * sg.y * uWind.w;
        vec3 sCol = mix(vec3(0.82, 0.78, 0.71), vec3(0.28, 0.21, 0.15), sg.z) * Ls;                // brown only fresh off the fire; the shadow does the rest
        float a = 1.0 - exp(-ext * dt); S += T * a * sCol; T *= 1.0 - a;
      }
      col = col * T + S;
    }
  }
  // ---- the air between: the sky's light and the far haze
  float tKm = min(tHit, 3e6) * 0.001;
  if (hill || uEyesK.z > 0.0) { float tC; vec4 cl = clouds(rd, tHit > 1e8 ? 1e9 : tKm, jit, tC); col = col * cl.a + cl.rgb; }
  { float tEnd = tHit > 1e8 ? 60.0 : tKm; vec3 L, Tr; scatter(vec3(0.0), rd, tEnd, jit2, uAtmN, L, Tr);
    if (!(L.r + L.g + L.b < 1e6 && Tr.r + Tr.g + Tr.b < 4.0)) { L = vec3(0.0); Tr = vec3(1.0); }
    vec3 hc = skyAt(vec3(0.0, 1.0, 0.0), normalize(vec3(rd.x, max(rd.y, 0.0) * 0.15 + 0.012, rd.z))) * vec3(1.05, 0.98, 0.88);
    float hz = 1.0 - exp(-min(tKm, 60.0) / (hill ? 28.0 : 90.0));
    if (!hill) L *= 0.5;
    col = mix(col * Tr + L, hc, hz * (tHit > 1e8 ? 0.0 : 1.0)); }
  // ---- landing: grass over the lens
  if (uEyesK.z > 0.0) for (int l = 0; l < 3; l++) {   // far, sharp, thin blades first; the near ones wide and out of focus
    float k = l == 0 ? 52.0 : l == 1 ? 30.0 : 17.0, bl = l == 0 ? 0.02 : l == 1 ? 0.045 : 0.08, x = pc.x * k + 0.37 * float(l), b = floor(x);
    float f = fract(x) - 0.5 + (hash12(vec2(b, 7.0 + float(l))) - 0.5) * 0.4, top = -0.45 + 0.5 * hash12(vec2(b, 3.0 + float(l))) - 0.08 * float(2 - l) - (1.0 - uEyesK.z) * 1.2;
    float blade = smoothstep(bl, -bl, abs(f + 0.3 * sq(pc.y - top)) - 0.28 * clamp((top - pc.y) * 2.0, 0.0, 1.0)) * smoothstep(top + bl, top - bl, pc.y);
    col = mix(col, mix(vec3(0.03, 0.05, 0.015), vec3(0.25, 0.32, 0.08), clamp((pc.y + 1.0) / max(top + 1.0, 0.1), 0.0, 1.0)) * SUN * 0.1, blade); }
  o = vec4(min(col, vec3(30000.0)), depth);
}`;

/** The level's fragment shader: the SCENE program's library with this main(). */
export const EYES = SCENE.replace(/void main\(\)\{[\s\S]*$/, EYES_CODE + EYES_MAIN);

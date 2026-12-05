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
uniform vec4 uEyesK;      // 0 on the hill, 1 under the parachute; the picture's quality 0..1; 0; 0

#define TAU 6.2831853
float lumi(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float sq(float x){ return x * x; }
float n2(vec2 p){ return textureLod(uN2, p, 0.0).r; }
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
  return max(max(sc, bu), pi) * (1.0 - burnt * 0.9) * (1.0 - cv.a);
}
float farGrowth(vec2 xz){ float n = n2(xz / 40.0), n1 = n2(xz / 9.0 + 0.2); return 5.0 * smoothstep(0.55, 0.75, n * 0.7 + n1 * 0.4); }
/** The surface the rays meet: the ground and what grows on it. */
float surfH(vec2 xz){
  float k = inLand(xz), g = groundH(xz);
  if (k <= 0.0) return g + farGrowth(xz);
  float burnt = step(fireD(xz), 0.0);
  return g + mix(farGrowth(xz), growth(xz, coverAt(xz), burnt), k);
}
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
  float s = 1.0, t = 0.6;
  for (int i = 0; i < 18; i++) {
    vec3 q = p + uSun * t; if (q.y > uLandK.y + 25.0) break;
    float y = q.y - (i < 7 ? surfH(q.xz) : groundH(q.xz) + 4.0); s = min(s, 6.0 * y / t); if (s < 0.02) break;
    t += max(0.6, t * 0.35);
  }
  return clamp(s, 0.0, 1.0);
}

// ---------------------------------------------------------------- the smoke, as the rules lay it out (model.ts smokeAt)
/** The smoke's density at a point, and the glow of the fire on it from below. */
vec2 smokeAt(vec3 p){
  float s = 0.0, gl = 0.0;
  for (int k = 0; k < 8; k++) {
    vec4 S = uSmoke[k]; vec3 q = p - S.xyz; float d = dot(q.xz, uWind.xy); if (d < -60.0) continue;
    float dd = max(d, 0.0); vec2 e = q.xz - uWind.xy * d;
    float R = 40.0 + 0.28 * dd, yc = 12.0 + 150.0 * (1.0 - exp(-dd / 350.0)), Rv = 30.0 + 0.24 * dd;
    float g = S.w * exp(-dot(e, e) / (R * R) - sq(q.y - yc) / (Rv * Rv)) * exp(-dd / 1100.0) * smoothstep(-60.0, 10.0, d);
    s += g; gl += g * S.w * exp(-max(q.y, 0.0) / 45.0 - dd / 120.0);
  }
  return vec2(s, gl);
}
/** The smoke's billows: the rules' mean density, broken up by noise that rises and drifts with the wind. */
vec3 billowQ(vec3 p){ return p - vec3(uWind.x, 0.0, uWind.y) * uWind.z * uFireC.z - vec3(0.0, 2.5 * uFireC.z, 0.0); }
/** The billows' broad shape only (one lookup), for their shadows on themselves. */
float billowLo(vec3 p){ return clamp((texture(uN3, billowQ(p) / 190.0).r - 0.42) * 5.0 + 0.6, 0.0, 3.0); }
float billow(vec3 p){
  vec3 q = billowQ(p);
  float a = texture(uN3, q / 190.0).r, b = texture(uN3, q / 52.0 + 0.37).g, c = texture(uN3, q / 18.0 + 0.71).b;
  return clamp((a * 0.65 + b * 0.4 + c * 0.15 - 0.42) * 5.0, 0.0, 3.0);   // about the rules' mean on the whole, in billows with gaps between
}

// ---------------------------------------------------------------- what stands: the tube, the appliance and the crew
/** The tube, in its own frame (y along it, from its base): a black aluminium tube with ribs, bright end caps, a red button, a label. */
vec2 tubeSD(vec3 q){
  float body = sdCyl(q - vec3(0.0, 0.15, 0.0), 0.0235 + 0.0008 * smoothstep(0.6, 0.9, sin(q.y * 260.0)) * step(0.07, q.y) * step(q.y, 0.16), 0.15);
  float cap0 = sdCyl(q - vec3(0.0, 0.012, 0.0), 0.0262, 0.012), cap1 = sdCyl(q - vec3(0.0, 0.29, 0.0), 0.0262, 0.01);
  float btn = length(q - vec3(0.0, 0.075, 0.025)) - 0.0065;
  float d = min(body, min(cap0, cap1)); float m = 1.0;
  if (cap0 < body || cap1 < body) m = 2.0; if (btn < d) { d = btn; m = 3.0; }
  if (m < 1.5 && q.y > 0.19 && q.y < 0.245) m = 4.0;   // the label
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
mat3 tubeM(){ vec3 y = uTubeD.xyz, x = normalize(cross(y, vec3(0.0, 0.0, 1.0) + 1e-4)), z = cross(x, y); return mat3(x, y, z); }

// ---------------------------------------------------------------- light
vec3 sunCol(){ return sunT(0.25, uSun.y) * SUN; }
vec3 skyAmb(vec3 N){
  vec3 up = vec3(0.21, 0.30, 0.5), low = vec3(0.12, 0.12, 0.08);
  return mix(low, up, N.y * 0.5 + 0.5) * SUN * 0.12 * gDay;
}
vec3 lit(vec3 alb, vec3 N, vec3 V, float rough, float spec, float sh, float ao){
  vec3 sc = sunCol(); float nl = max(dot(N, uSun), 0.0), nv = max(dot(N, V), 0.03);
  vec3 H = normalize(uSun + V); float nh = max(dot(N, H), 0.0);
  vec3 bounce = vec3(0.1, 0.09, 0.05) * sc * max(uSun.y, 0.0) * 0.3 * (0.55 - 0.45 * N.y);
  vec3 col = alb / PI * (sc * nl * sh + skyAmb(N) * ao * 4.4 + bounce * ao);
  col += spec * (0.04 + 0.96 * pow(1.0 - max(dot(H, V), 0.0), 5.0)) * min(ggx(nh, max(rough, 0.15)), 12.0) * 0.25 / max(nv, 0.3) * nl * sh * sc;
  return col;
}
/** The smoke's shadow on a point: its density a little way towards the sun. */
float smokeShade(vec3 p){ float t = smokeAt(p + uSun * 70.0).x * 70.0 + smokeAt(p + uSun * 220.0).x * 150.0 + smokeAt(p + uSun * 420.0).x * 200.0; return exp(-t * 0.013 * uWind.w * 0.8); }
`;

const EYES_MAIN = /* glsl */ `
void main(){
  Rc = RG + uAlt; Cc = vec3(0.0, -Rc, 0.0); gDay = smoothstep(-0.14, 0.04, uSun.y) * 0.985 + 0.015;
  vec2 pc = (gl_FragCoord.xy + uJit - 0.5 * uRes) / (0.5 * uRes.y);
  vec3 rd = normalize(uCamM * vec3(pc * uTan, 1.0)), ro = uCam;
  float jit = ign(gl_FragCoord.xy, uFrame), jit2 = ign(gl_FragCoord.yx + 17.0, uFrame);
  float foot = 2.0 * uTan / uRes.y;      // a pixel's width at a metre
  bool hill = uEyesK.x < 0.5;
  // ---- what the ray meets: the land, the tube in Peter's hands, the appliance
  float tG = marchLand(ro, rd, hill ? 30000.0 : 9000.0, jit);
  float tT = 1e9, mT = 0.0;
  if (uTube.w > 0.5) { vec2 b = sphere(ro, rd, uTube.xyz + uTubeD.xyz * 0.15, 0.2); if (b.y > 0.0) { mat3 M = tubeM(); float t = max(b.x, 0.0);
    for (int i = 0; i < 64; i++) { vec2 d = tubeSD(transpose(M) * (ro + rd * t - uTube.xyz)); if (d.x < 0.0002) { tT = t; mT = d.y; break; } t += d.x; if (t > b.y) break; } } }
  float tK = 1e9, mK = 0.0; vec3 cK = vec3(uCrew.x, groundH(uCrew.xy), uCrew.y);
  { vec2 b = sphere(ro, rd, cK + vec3(0.0, 1.5, 0.0), 7.5); mat2 R = rot(uCrew.z);
    if (b.y > 0.0 && b.x < tG) { float t = max(b.x, 0.0); for (int i = 0; i < 48; i++) { vec3 q = ro + rd * t - cK; q.xz = R * q.xz; vec2 d = crewSD(q, uCrew.w); if (d.x < 0.0008 * t + 0.002) { tK = t; mK = d.y; break; } t += d.x; if (t > b.y) break; } } }
  float tHit = min(tG, min(tT, tK));
  vec3 col; float depth = 3000.0;
  if (tHit > 1e8) {
    // ---- the sky, and the sun in it
    col = skyAt(vec3(0.0, 1.0, 0.0), rd);
    float mu = dot(rd, uSun); col += sunT(0.25, uSun.y) * SUN * 60.0 * smoothstep(0.99996, 0.99999, mu);
  } else if (tHit == tT) {
    // ---- the tube: anodised black, bead-blasted aluminium caps, a red button, a yellow and black label
    vec3 p = ro + rd * tHit; mat3 M = tubeM(); vec3 q = transpose(M) * (p - uTube.xyz); vec2 e = vec2(0.0004, -0.0004);
    vec3 Nq = normalize(e.xyy * tubeSD(q + e.xyy).x + e.yyx * tubeSD(q + e.yyx).x + e.yxy * tubeSD(q + e.yxy).x + e.xxx * tubeSD(q + e.xxx).x), N = M * Nq, V = -rd;
    vec3 alb = vec3(0.025); float rough = 0.42, spec = 0.55;
    if (mT > 1.5 && mT < 2.5) { alb = vec3(0.62, 0.63, 0.64); rough = 0.35; spec = 0.9; }
    else if (mT > 2.5 && mT < 3.5) { alb = vec3(0.7, 0.03, 0.02); rough = 0.3; }
    else if (mT > 3.5) { float a = atan(q.z, q.x); alb = fract(a * 3.0 + q.y * 40.0) < 0.5 ? vec3(0.75, 0.6, 0.02) : vec3(0.02); rough = 0.6; }
    col = lit(alb, N, V, rough, spec, 1.0, 0.9);
    col += skyAt(vec3(0.0, 1.0, 0.0), reflect(rd, N)) * spec * 0.12;          // the sky in the anodising and on the caps
    depth = -tHit;
  } else if (tHit == tK) {
    vec3 p = ro + rd * tHit; mat2 R = rot(uCrew.z); vec2 e = vec2(0.01, -0.01);
    vec3 q = p - cK; q.xz = R * q.xz;
    vec3 Nq = normalize(e.xyy * crewSD(q + e.xyy, uCrew.w).x + e.yyx * crewSD(q + e.yyx, uCrew.w).x + e.yxy * crewSD(q + e.yxy, uCrew.w).x + e.xxx * crewSD(q + e.xxx, uCrew.w).x);
    vec3 N = Nq; N.xz = transpose(R) * Nq.xz;
    vec3 alb = mK < 10.5 ? vec3(0.62, 0.05, 0.03) : mK < 11.5 ? vec3(0.66, 0.06, 0.04) : mK < 12.5 ? vec3(0.03) : mK < 13.5 ? vec3(0.1, 0.2, 0.9) : vec3(0.85, 0.7, 0.05);
    if (mK < 10.5 && q.y > 1.3 && q.y < 1.42) alb = vec3(0.85, 0.8, 0.1);          // the stripe
    if (mK < 11.5 && Nq.y > 0.9) alb = vec3(0.75);                                  // the white roof
    col = lit(alb, N, -rd, 0.4, 0.4, sunVis(p + N * 0.1) * smokeShade(p), 1.0);
    if (mK > 12.5 && mK < 13.5) col += vec3(0.2, 0.3, 1.0) * SUN * 0.4 * step(0.5, fract(uFireC.z * 2.0));   // the light bar
    depth = tHit * 0.001;
  } else {
    // ---- the land
    vec3 p = ro + rd * tHit, V = -rd; vec2 xz = p.xz; float k = inLand(xz);
    float ef = max(0.35, tHit * foot * 1.2);
    vec3 N = normalize(vec3(surfH(xz - vec2(ef, 0.0)) - surfH(xz + vec2(ef, 0.0)), 2.0 * ef, surfH(xz - vec2(0.0, ef)) - surfH(xz + vec2(0.0, ef))));
    vec4 L4 = k > 0.0 ? landAt(xz) : vec4(0.0, 1e3, 1e3, 1e3), C4 = k > 0.0 ? coverAt(xz) : vec4(0.0); float dr = k > 0.0 ? roadD(xz) : 1e3;
    float g = groundH(xz), above = max(surfH(xz) - g, 0.0), fd = k > 0.0 ? fireD(xz) : 1e3, burnt = step(fd, 0.0);
    float n = n2(xz / 9.0), nf = n2(xz / 1.7 + 0.31), nb = n2(xz / 31.0 + 0.6);
    // the pasture: summer gold on the tops, greener in the gullies and by the water
    float wet = clamp(1.0 - L4.z / 120.0, 0.0, 1.0) * 0.6 + clamp(0.6 - g / 220.0, 0.0, 1.0) * 0.5;
    float pd = n2(xz / 140.0 + 0.13);   // paddocks drier and greener in patches
    vec3 alb = mix(mix(vec3(0.34, 0.31, 0.16), vec3(0.25, 0.28, 0.13), smoothstep(0.35, 0.7, pd)), vec3(0.17, 0.24, 0.1), wet) * (0.82 + 0.26 * nb + 0.18 * nf);
    float rough = 0.9, spec = 0.08;
    // what grows: the higher it stands, the more of it shows
    // how much of the ground it hides: scrub and bush close over it in their clumps, as growth() raises them
    float gn = n2(xz / 23.0), gn1 = n2(xz / 6.5 + 0.5);
    float fc = max(max(min(1.0, C4.r * 1.4) * smoothstep(0.22, 0.42, gn * 0.6 + gn1 * 0.5), min(1.0, C4.g * 1.4) * smoothstep(0.15, 0.35, gn1 * 0.5 + gn * 0.6)), C4.b);
    float gr = max(clamp(above / 3.0, 0.0, 1.0), fc * k), tot = max(C4.r + C4.g + C4.b, 1e-3);
    vec3 grow = (C4.r * mix(vec3(0.085, 0.1, 0.05), vec3(0.15, 0.15, 0.08), nf) + C4.g * vec3(0.05, 0.085, 0.04) + C4.b * vec3(0.03, 0.055, 0.035)) / tot;
    if (k < 1.0) grow = mix(vec3(0.06, 0.09, 0.045), grow, k);
    alb = mix(alb, grow * (0.75 + 0.5 * nf), gr * (1.0 - burnt));
    alb = mix(alb, vec3(0.42, 0.42, 0.22) * (0.9 + 0.2 * nf), C4.a);                              // the airstrip, mown
    // bare earth, gravel, seal and water
    // (each as wide as it is, but never under a pixel and a half, and fading as it thins, so far off it is a line, not dashes)
    float px = tHit * foot * 1.5;
    #define BAND(d, w) (smoothstep(max(w, px) + px, max(w, px) - px * 0.5, d) * min(1.0, (w) / px))
    alb = mix(alb, vec3(0.36, 0.27, 0.18) * (0.85 + 0.3 * nf), BAND(L4.w, 6.5));                   // the firebreak, bulldozed
    alb = mix(alb, vec3(0.5, 0.46, 0.38) * (0.9 + 0.2 * nf), BAND(L4.y, 2.4) * (1.0 - 0.6 * burnt));  // the farm track's gravel
    alb = mix(alb, vec3(0.08, 0.08, 0.085), BAND(dr, 3.5));                                         // the road's seal
    alb = mix(alb, vec3(0.5, 0.48, 0.43) * (0.8 + 0.4 * nf), BAND(L4.z, 5.5));                      // the stream's shingle
    float water = BAND(L4.z, 2.5);
    vec3 E = vec3(0.0);
    if (burnt > 0.5) {
      // ash: black where it burnt hardest, grey-white where it burnt out, embers still glowing behind the edge
      float ash = smoothstep(0.35, 0.75, n2(xz / 14.0 + 0.2)) * smoothstep(-6.0, -40.0, fd), was = fc;
      alb = mix(vec3(0.03, 0.027, 0.024), vec3(0.24, 0.23, 0.22), ash * mix(0.7, 0.25, was)) * (0.85 + 0.3 * n);       // grey where grass burnt, black where scrub did
      float emb = exp(fd / 14.0) * smoothstep(0.62, 0.86, n2(xz / 2.3 + vec2(uFireC.z * 0.03, 0.0)));
      E += vec3(1.0, 0.32, 0.06) * SUN * 1.6 * emb * heatAt(xz) * (0.7 + 0.3 * sin(uFireC.z * 6.0 + nf * 20.0));
    }
    // the burning edge: a band of flame, never thinner than a few pixels so it reads from 700 m up
    if (k > 0.0 && abs(fd) < 60.0) {
      float seg = mix(0.2, 1.0, smoothstep(0.3, 0.62, n2(xz / 40.0 + vec2(uFireC.z * 0.004, 0.0))));   // flaring in runs, smouldering between
      float w = max(1.6, tHit * foot * 2.0) * (0.6 + 0.6 * seg), h = heatAt(xz) * seg, fl = 0.65 + 0.35 * sin(uFireC.z * 9.0 + nf * 30.0) * sin(uFireC.z * 5.3 + n * 17.0);
      float band = exp(-sq((fd + 0.5) / w)), halo = exp(-sq(fd / (w * 3.0))) * 0.06;
      E += vec3(1.0, 0.4, 0.08) * SUN * (1.2 + 4.5 * h) * (band * fl + halo) + vec3(1.0, 0.75, 0.4) * SUN * 2.5 * h * band * band * fl * fl;
      alb *= 1.0 - 0.7 * smoothstep(20.0, 0.0, fd) * (1.0 - burnt);                                // scorched just outside it
    }
    float sh = sunVis(p + N * 0.2) * smokeShade(p);
    float ao = clamp(0.55 + 0.45 * (above / max(growth(xz, C4, burnt) + 0.2, 0.2)), 0.35, 1.0);    // under the canopy it is darker
    if (water > 0.01) { vec3 R = reflect(rd, vec3(0.0, 1.0, 0.0)); vec3 wc = vec3(0.02, 0.035, 0.03) * skyAmb(vec3(0.0, 1.0, 0.0)) * 3.0 + skyAt(vec3(0.0, 1.0, 0.0), R) * (0.02 + 0.98 * pow(1.0 - max(dot(V, vec3(0.0, 1.0, 0.0)), 0.0), 5.0)) * 0.8;
      col = mix(lit(alb, N, V, rough, spec, sh, ao), wc, water); }
    else col = lit(alb, N, V, rough, spec, sh, ao);
    col += E;
    depth = tHit * 0.001;
  }
  // ---- the rocket's trail on the hill: puffs along its line, drifting off with the wind
  if (uSmokeTrail.w >= 0.0) {
    vec3 a = uSmokeTrail.xyz, b = uRocket.xyz; vec3 sc = sunCol(); float T = 1.0; vec3 S = vec3(0.0);
    for (int i = 0; i < 14; i++) {
      float u = (float(i) + 0.5) / 14.0, age = max(0.0, uSmokeTrail.w - u * u * 4.5 * 0.35);
      vec3 c = mix(a, b, u * u) + vec3(uWind.x, 0.15, uWind.y) * uWind.z * age;
      float r = 0.4 + 0.08 * length(c - a) * 0.12 + age * 1.6, oc = dot(c - ro, rd); if (oc < 0.0 || oc > tHit) continue;
      float d2 = dot(c - ro, c - ro) - oc * oc, rho = exp(-d2 / (r * r)) * exp(-age * 0.12);
      float al = (1.0 - exp(-rho * 1.2 * smoothstep(0.0, 0.2, uSmokeTrail.w - u * u * 0.35 * 4.5 + 0.2))) * smoothstep(3.0, 12.0, length(c - a));   // (none in Peter's face)
      S += T * al * (sc * (0.06 + 0.02 * hg(dot(rd, uSun), 0.4)) + skyAmb(vec3(0.0, 1.0, 0.0)) * 1.1) * 0.7; T *= 1.0 - al;
    }
    col = col * T + S;
    // the exhaust: a white-hot point that flares as the rocket goes
    vec3 rv = uRocket.xyz - ro; float ot = dot(rv, rd); if (ot > 0.0 && ot < tHit && uRocket.w > 0.0) { float d = length(rv - rd * ot) / max(ot * foot, 1e-4);
      col += vec3(1.0, 0.85, 0.6) * SUN * 30.0 * uRocket.w * exp(-d * d * 0.35) + vec3(1.0, 0.6, 0.3) * SUN * 1.5 * uRocket.w * exp(-d * 0.25); }
  }
  // ---- the muzzle flash
  if (uTubeD.w > 0.0 && uTube.w > 0.5) { vec3 mz = uTube.xyz + uTubeD.xyz * 0.32; float ot = max(dot(mz - ro, rd), 0.0), d = length(mz - ro - rd * ot);
    col += vec3(1.0, 0.8, 0.5) * SUN * 6.0 * uTubeD.w * exp(-d * d / 0.003); }
  // ---- the smoke: marched through the band of air it can be in, lit by the sun through itself, glowing over the fire
  {
    float y0 = -50.0, y1 = 760.0, tA = 0.0, tB = min(tHit, hill ? 6000.0 : 5000.0);
    if (rd.y < 0.0) { tA = max(0.0, (ro.y - y1) / -rd.y); tB = min(tB, (ro.y - y0) / -rd.y); } else if (rd.y > 0.0) tB = min(tB, (y1 - ro.y) / rd.y);
    if (tB > tA) {
      int N = hill ? 32 : int(clamp((tB - tA) / 14.0, 12.0, 24.0)); float dt = (tB - tA) / float(N), T = 1.0; vec3 S = vec3(0.0), sc = sunCol(), amb = skyAmb(vec3(0.0, 1.0, 0.0));
      float ph = (0.6 * hg(dot(rd, uSun), 0.45) + 0.4 * hg(dot(rd, uSun), -0.15)) / (4.0 * PI);   // (hg() is not normalised)
      for (int i = 0; i < 36; i++) {
        if (i >= N || T < 0.02) break;
        float t = tA + (float(i) + jit2) * dt; vec3 p = ro + rd * t; vec2 sg = smokeAt(p);
        float hz = 0.00004 * exp(-max(p.y - 120.0, 0.0) / 600.0);                                  // the air's own haze, smoky with it
        if (sg.x < 0.004) { float tr = 1.0; S += T * (sc * tr * 0.09 + amb * 0.5) * hz * dt * (1.0 - 0.6 * (1.0 - tr)); T *= exp(-hz * dt * 2.0); continue; }
        float rho = sg.x * billow(p) * uWind.w, ext = rho * 0.013 + hz;
        vec3 p1 = p + uSun * 35.0;   // the billow's own shadow close by, so its sunlit tops and shaded sides show; the plume's further on
        float Ts = exp(-(smokeAt(p1).x * billowLo(p1) * 35.0 + smokeAt(p + uSun * 200.0).x * 260.0) * 0.013 * uWind.w);
        vec3 Ls = sc * Ts * ph * 2.5 + amb * 0.6 * (0.45 + 0.55 * Ts) + vec3(1.0, 0.36, 0.08) * SUN * 0.12 * sg.y * uWind.w;
        vec3 sCol = vec3(0.46, 0.42, 0.37) * Ls;                                                    // wood smoke: grey, browner where it is thick
        float a = 1.0 - exp(-ext * dt); S += T * a * sCol; T *= 1.0 - a;
      }
      col = col * T + S;
    }
  }
  // ---- the air between: the sky's light and the far haze
  float tKm = min(tHit, 3e6) * 0.001;
  if (hill) { float tC; vec4 cl = clouds(rd, tHit > 1e8 ? 1e9 : tKm, jit, tC); col = col * cl.a + cl.rgb; }
  { float tEnd = tHit > 1e8 ? 60.0 : tKm; vec3 L, Tr; scatter(vec3(0.0), rd, tEnd, jit2, uAtmN, L, Tr);
    if (!(L.r + L.g + L.b < 1e6 && Tr.r + Tr.g + Tr.b < 4.0)) { L = vec3(0.0); Tr = vec3(1.0); }
    vec3 hc = skyAt(vec3(0.0, 1.0, 0.0), normalize(vec3(rd.x, max(rd.y, 0.0) * 0.15 + 0.012, rd.z))) * vec3(1.05, 0.98, 0.88);
    float hz = 1.0 - exp(-min(tKm, 40.0) / 14.0);
    col = mix(col * Tr + L, hc, hz * (tHit > 1e8 ? 0.0 : 1.0)); }
  o = vec4(min(col, vec3(30000.0)), depth);
}`;

/** The level's fragment shader: the SCENE program's library with this main(). */
export const EYES = SCENE.replace(/void main\(\)\{[\s\S]*$/, EYES_CODE + EYES_MAIN);

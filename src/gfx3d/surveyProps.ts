// What stands on the land of "Go Find the Launch Site" in XG (GLSL, spliced into gfx3d/survey.ts): cabbage trees, flax, toetoe,
// rocks, shrubs and wind-shaped trees, read from the table survey/props.ts lays out (one prop at most to a cell of 12.5 m, and nothing of it reaching out
// of its cell, so a ray that walks the cells it crosses meets the nearest first). Nothing here is a mesh or a march through a
// field, bar the rocks: a trunk is a capsule met by a ray in closed form, and every leaf is a ribbon that leaves its head along
// its own line and droops under its weight, P(s, v) = d s + g s^2 + w v, which a ray meets where one quadratic says. The leaves
// of a head sit on a lattice of directions, so a ray asks only the few whose cones it crosses.
// And in the pasture itself, with no table at all, tussock and rushes: a clump to a cell of 2.2 m wherever a number of the cell's
// own says so, each a small head of the same leaves.
// Materials: 50 bark, 51 cabbage tree leaves, 52 flax, 53 toetoe, 54 a toetoe plume, 55 a stalk, 56 flax pods, 57 rock,
// 58 a shrub's or a tree's foliage, 59 tussock, rushes and bracken.
export const PROPS = /* glsl */ `
uniform sampler2D uPropT, uPropC;   // a cell of 12.5 m: x, z, kind + its own number 0..1, the ground's height there (-1e4: nothing stands in it); and the highest top in each 100 m
const float PC = 12.5, PCC = 100.0, PROP0 = 430.0, PROP1 = 640.0;   // the cells; how far off props are drawn: all of them, and none
float propTall(float k, float s){ return k < 1.5 ? 3.6 + 4.2 * s : k < 2.5 ? 1.5 + 0.9 * s : k < 3.5 ? 1.3 + 0.9 * s : k < 4.5 ? 0.35 + 1.1 * s * s : k < 5.5 ? 0.6 + 1.3 * s : 3.6 + 2.6 * s; }
float propTop(float k, float s){ float h = propTall(k, s); return k < 1.5 ? h + 1.3 : k < 2.5 ? h * 1.55 + 0.2 : k < 3.5 ? h * 1.7 + 0.2 : k < 4.5 ? h * 1.5 : k < 5.5 ? h * 2.0 + 0.3 : h + 1.5; }
/** Where a ray meets a capsule (below zero: nowhere), and the capsule's face at a point on it. */
float capI(vec3 ro, vec3 rd, vec3 pa, vec3 pb, float r){
  vec3 ba = pb - pa, oa = ro - pa; float baba = dot(ba, ba), bard = dot(ba, rd), baoa = dot(ba, oa), rdoa = dot(rd, oa), oaoa = dot(oa, oa);
  float a = baba - bard * bard, b = baba * rdoa - baoa * bard, c = baba * oaoa - baoa * baoa - r * r * baba, h = b * b - a * c;
  if (h >= 0.0 && a > 1e-6) { float t = (-b - sqrt(h)) / a, y = baoa + t * bard; if (y > 0.0 && y < baba) return t;
    vec3 oc = y <= 0.0 ? oa : ro - pb; b = dot(rd, oc); c = dot(oc, oc) - r * r; h = b * b - c; if (h > 0.0) return -b - sqrt(h); }
  return -1.0;
}
vec3 capN(vec3 p, vec3 a, vec3 b){ vec3 pa = p - a, ba = b - a; return normalize(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
/** How near a ray from o along d (a unit) passes a stretch a..b, and where along the ray. */
float segRay(vec3 o, vec3 d, vec3 a, vec3 b, out float tr){
  vec3 u = b - a, w = o - a; float uu = dot(u, u), ud = dot(u, d), uw = dot(u, w), dw = dot(d, w), den = uu - ud * ud;
  float s = den > 1e-5 ? clamp((uw - ud * dw) / den, 0.0, 1.0) : 0.0; tr = max(dot(a + u * s - o, d), 0.0);
  vec3 q = o + d * tr - a; s = clamp(dot(q, u) / uu, 0.0, 1.0); return length(q - u * s);
}
/** A cabbage tree: its trunk up to the fork f, its arms out to their heads e (one head, at the top, on a young one), the trunk's and the heads' radii. */
struct Tree { vec3 f; vec3 e[3]; int n; float r, R; };
Tree treeOf(vec3 B, float s){
  Tree T; float H = propTall(1.0, s), a0 = s * 91.7; T.n = H < 4.9 ? 1 : 1 + int(3.0 * fract(s * 7.31)); float hf = T.n == 1 ? H : H * (0.5 + 0.18 * fract(s * 13.7));
  vec3 lean = vec3(WIND.x, 0.0, WIND.y) * 0.025 + vec3(fract(s * 5.3) - 0.5, 0.0, fract(s * 9.1) - 0.5) * 0.07;   // (the wind has leant them all a little the one way)
  T.r = 0.085 + 0.015 * H; T.R = 0.95 + 0.35 * fract(s * 3.7); T.f = B + (lean + vec3(0.0, 1.0, 0.0)) * hf;
  for (int i = 0; i < 3; i++) { float a = a0 + float(i) * TAU / float(T.n) + 0.5 * sin(s * 40.0 + float(i) * 2.1), u = fract(s * 17.3 + float(i) * 0.37);
    T.e[i] = T.n == 1 ? T.f : T.f + vec3(cos(a), 0.0, sin(a)) * (0.34 + 0.26 * u) * (H - hf) * 0.6 + vec3(0.0, 1.0, 0.0) * (H - hf) * (0.72 + 0.28 * u); }
  return T;
}
/** Directions on a square and back (an octahedron unfolded), y the pole. */
vec2 octE(vec3 d){ d /= abs(d.x) + abs(d.y) + abs(d.z); vec2 e = d.xz; if (d.y < 0.0) e = (1.0 - abs(e.yx)) * vec2(e.x < 0.0 ? -1.0 : 1.0, e.y < 0.0 ? -1.0 : 1.0); return e; }
vec3 octD(vec2 e){ vec3 d = vec3(e.x, 1.0 - abs(e.x) - abs(e.y), e.y); float t = max(-d.y, 0.0); d.x += d.x >= 0.0 ? -t : t; d.z += d.z >= 0.0 ? -t : t; return normalize(d); }
/** A head of sword leaves about the origin (O is the eye from it), within R: G x G leaves on the lattice of directions, drawn
 *  towards the pole by bias (flax and toetoe rise from the ground: none of theirs point down), each bent by g (its weight, and the
 *  wind; 1/m) and
 *  w0 wide (wider when a pixel is: far off a head closes up into a ball of leaves). A leaf met: where along the ray; how far
 *  along it 0..1; across it -1..1; its own number; how far below the level it left the head 0..1; its face. */
struct Lf { float t, s, v, r, dn; vec3 N; };
float gFern = 0.0;   // 1 while the head asked for is bracken: its leaves are fronds, widest low down, tapering, and cut into pinnae along both edges
bool leaves(vec3 O, vec3 rd, float R, float G, int per, float bias, vec3 g, float w0, float wpx, float seed, float jit, float tMax, out Lf l){
  l.t = 1e9; float b = dot(O, rd), c = dot(O, O) - R * R, h = b * b - c; if (h < 0.0) return false; h = sqrt(h);
  float ta = max(-b - h, 0.0), tb = min(-b + h, tMax); if (tb <= ta) return false;
  float n = clamp(ceil((tb - ta) * G / (R * 1.8)), 3.0, 15.0), dt = (tb - ta) / n, wb = max(w0, 0.6 * wpx); vec2 last = vec2(1e9);
  for (int i = 0; i < 15; i++) { if (float(i) >= n) break;
    vec3 q = O + rd * (ta + (float(i) + jit) * dt); q -= g * dot(q, q); vec3 u = q / max(length(q), 1e-4);
    float lam = bias * u.y + sqrt(max(bias * bias * (u.y * u.y - 1.0) + 1.0, 0.0)); vec3 dl = normalize(u * lam - vec3(0.0, bias, 0.0));
    vec2 cl = floor((octE(dl) * 0.5 + 0.5) * G); if (cl == last) continue; last = cl;
    for (int j = 0; j < 2; j++) { if (j >= per) break;
    vec3 h1 = hash33(vec3(cl + 31.0, floor(seed * 977.0) + 3.0 + float(j) * 57.0)), h2 = hash33(vec3(cl.yx + 7.0, floor(seed * 613.0) + 11.0 + float(j) * 29.0));
    vec3 d0 = octD(((cl + 0.12 + 0.76 * h1.xy) / G) * 2.0 - 1.0), d = normalize(d0 + vec3(0.0, bias, 0.0)); float len = R * (0.6 + 0.4 * h1.z);
    vec3 w = normalize(cross(d, normalize(vec3(h2.x - 0.5, 1.5, h2.y - 0.5)))), e = cross(rd, w), wr = cross(w, rd); float A = dot(e, g), Bq = dot(e, d), K = dot(e, O), s1, s2 = -1.0, wr2 = max(dot(wr, wr), 1e-6);
    if (abs(A) < 1e-5 * abs(Bq) + 1e-9) s1 = K / Bq;
    else { float disc = Bq * Bq + 4.0 * A * K; if (disc < 0.0) continue; disc = sqrt(disc); s1 = (-Bq + disc) / (2.0 * A); s2 = (-Bq - disc) / (2.0 * A); }
    for (int k = 0; k < 2; k++) { float sv = k == 0 ? s1 : s2; if (!(sv > 0.02 && sv < len)) continue;
      vec3 P = d * sv + g * sv * sv; float v = dot(cross(O - P, rd), wr) / wr2, t = dot(P + w * v - O, rd), x = sv / len, W = wb * sqrt(min(x * 7.0, 1.0)) * (1.0 - x * x * x);
      if (gFern > 0.5) W *= (1.12 - x) * mix(0.4 + 0.6 * abs(fract(x * 15.0) * 2.0 - 1.0), 0.75, smoothstep(0.012, 0.045, wpx));
      if (abs(v) < W && t > 0.0 && t < min(tMax, l.t)) { l.t = t; l.s = x; l.v = v / W; l.r = h2.z; l.dn = clamp(0.5 - 0.5 * d0.y, 0.0, 1.0); l.N = normalize(cross(w, d + 2.0 * g * sv) + w * (v / W) * 0.45); } } }
    if (l.t < 1e8) return true;
  }
  return false;
}
/** A rock (papa, come off a face): a block of bedded mudstone, a lump cut by faces that each lie their own way (gRk, set by
 *  rockSet), its edges worn; about its own middle, r its size. */
vec4 gRk[12];
void rockSet(float r, float s){
  for (int i = 0; i < 12; i++) { vec3 h = hash33(vec3(floor(s * 4096.0) + 7.0, float(i) * 13.0 + 3.0, 5.0)); float a = h.x * 6.2832 + float(i) * 2.4, up = i < 2 ? 1.6 + 2.0 * h.y : -0.2 + 1.1 * h.y * h.y;   // a top or two that lie nearly flat; the rest stand, lean in or hang over a little, all round
    gRk[i] = vec4(normalize(vec3(cos(a), up, sin(a))), r * (0.5 + 0.42 * h.z)); }
}
float rockSD(vec3 q, float r, float s){
  float d = (length(q / vec3(1.25, 1.0, 1.15)) - r) * 0.8, k = 0.08 * r;
  for (int i = 0; i < 12; i++) d = -smin(-d, gRk[i].w - dot(q, gRk[i].xyz), k);       // (its edges worn round)
  float hb = dot(q, normalize(vec3(0.3 * sin(s * 50.0), 1.0, 0.3 * cos(s * 50.0)))) / r;
  d += 0.02 * r * smoothstep(0.36, 0.5, abs(fract(hb * 4.3 + s * 3.0) - 0.5));          // its beds: a groove where one lies on the next
  return d - (textureLod(uN3, q * (0.25 / r) + s * 7.0, 0.0).r - 0.55) * 0.14 * r - (textureLod(uN3, q * (1.1 / r) + s * 3.0, 0.0).g - 0.5) * 0.04 * r;
}
// what was met: its material, its own number, its head's radius; its face, its foot, the place about its head or its middle; a leaf's own figures
float gPm = 0.0, gPs = 0.0, gPR = 1.0, gPk = 0.0; vec3 gPN = vec3(0.0, 1.0, 0.0), gPB = vec3(0.0), gPq = vec3(0.0); vec4 gPl = vec4(0.0);
/** Foliage: a shrub, or a tree's crown. A few lumps about its middle (gBl: where each is from the middle and how big; gBn of
 *  them, each flattened by gBy), and in the lumps' skin a spray of leaves or two to every cell of a lattice: a ragged disc turned
 *  its own way, which a ray meets where it crosses the disc's plane. A ray walks the cells it crosses and takes the first spray
 *  in its way; what lies under the skin is dark. The cells are 0.2 m close to and double as a pixel does, so a shrub far off is
 *  drawn in fewer, bigger sprays. The bush's own canopy is drawn the same way close to (bushI): there the lump is all that lies
 *  under a plane and no higher than the canopy's top there (gBn 0, the plane in gBl[0], the top in gBl[1].x), the lattice is the
 *  world's (gBc: where its middle is), and the walk starts no nearer than gBt. */
vec4 gBl[5]; int gBn = 3; float gBy = 1.3, gBs = 0.3, gBt = 0.0; vec3 gBc = vec3(0.0);
float lumpSD(vec3 q){
  if (gBn == 0) return max(dot(q, gBl[0].xyz) + gBl[0].w, q.y - gBl[1].x);
  float d = 1e9; for (int i = 0; i < 5; i++) { if (i >= gBn) break; vec3 e = q - gBl[i].xyz; e.y *= gBy; d = smin(d, length(e) - gBl[i].w, gBs * gBl[i].w); }
  return d / max(gBy, 1.0);
}
/** A shrub's lumps: one in the middle and three against it, the lot pushed over to leeward; some shrubs stand up (manuka) and
 *  some lie low and wide (gorse). Returns how high its middle is. */
float bushSet(float r, float s, vec3 lee){
  gBn = 4; gBy = mix(1.4, 1.0, sq(fract(s * 3.3))); gBs = 0.3;
  for (int i = 0; i < 4; i++) { vec3 h = hash33(vec3(floor(s * 4096.0) + 3.0, float(i) * 7.0 + 1.0, 9.0)); float a = s * 31.0 + float(i) * 2.1 + h.x * 0.9;
    gBl[i] = i == 0 ? vec4(lee * 0.4 + vec3(0.0, 0.12 * r / gBy, 0.0), 0.58 * r) : vec4(vec3(cos(a), 0.0, sin(a)) * r * (0.42 + 0.2 * h.z) + vec3(0.0, (h.y - 0.75) * 0.5 * r / gBy, 0.0) + lee * h.z, r * (0.3 + 0.24 * h.y)); }
  return 0.6 * r / gBy;
}
/** A wind-shaped tree's: flat pads in a wedge, low to windward and rising to leeward. */
void bigSet(float r0, float s, vec3 lw){
  gBn = 5; gBy = 1.55; gBs = 0.2; vec3 cw = vec3(-lw.z, 0.0, lw.x);
  for (int i = 0; i < 5; i++) { vec3 h = hash33(vec3(floor(s * 4096.0) + 5.0, float(i) * 11.0 + 2.0, 3.0)) - 0.5;
    vec3 e = i == 0 ? vec3(0.2, 0.0, 0.0) : i == 1 ? vec3(0.85, 0.5, 0.22) : i == 2 ? vec3(0.8, -0.65, -0.1) : i == 3 ? vec3(-0.65, 0.55, -0.5) : vec3(-0.55, -0.65, -0.72);
    gBl[i] = vec4((lw * (e.x + 0.2 * h.x) + cw * (e.y + 0.3 * h.y) + vec3(0.0, e.z + 0.16 * h.z, 0.0)) * r0, r0 * (i == 0 ? 0.74 : 0.52 + 0.16 * h.z)); }
}
/** Where a ray meets the foliage about c, within R of it (below zero: nowhere): the spray's face is left in gPN, the place about
 *  c in gPq, and in gPl how far out on the spray (2: under the skin), where among its leaves (1 a leaf's middle, less between
 *  leaves), the spray's own number, how deep in the skin 0..1. */
float crownI(vec3 ro, vec3 rd, vec3 c, float R, float s, float wpx, float jit, float tMax){
  vec2 bs = sphere(ro, rd, c, R); if (bs.y < 0.0 || bs.x > tMax) return -1.0;
  float cs = min(0.16 * exp2(clamp(floor(log2(max(wpx / 0.036, 1.0)) + fract(jit * 3.7 + 0.31)), 0.0, 3.0)), max(0.16, 0.2 * R)), skin = 0.8 * cs + 0.06;
  float t = max(bs.x, gBn > 0 ? 0.0 : gBt), tEnd = min(bs.y, tMax), sd = floor(s * 977.0), rag = gBn > 0 ? 0.1 + 0.06 * min(R, 3.0) : 0.17; vec3 o = ro - c;
  if (gBn > 0 && bs.x < 2.5 && fract(jit * 5.3 + 0.17) >= smoothstep(0.5, 1.7, lumpSD(o) - skin - rag)) return -1.0;   // (a crown the camera is in, or right against, thins out to nothing)
  for (int i = 0; i < 9; i++) { float d = lumpSD(o + rd * t) - skin - 0.9 * cs - rag; if (d < 0.02) break; t += d; if (t > tEnd) return -1.0; }
  vec3 dz = mix(rd, vec3(1e-6), lessThan(abs(rd), vec3(1e-6))), inv = 1.0 / dz, fwd = step(0.0, dz); float best = 1e9, holes = 0.5 * (1.0 - smoothstep(0.005, 0.016, wpx)), dP = 1e9, tP = t, core = -1.2 * cs - 0.08;
  float lod = log2(max(wpx * 0.2 / cs * 512.0, 1.0));                 // (the sprays' own pattern, no finer than a pixel can show)
  for (int i = 0; i < 30; i++) {
    if (best < t - 0.45 * cs) break;                                    // (a spray reaches out of its cell by that much: the next cell's may yet stand in front)
    vec3 q = o + dz * (t + 0.004 * cs), cl = floor(q / cs), ex = ((cl + fwd) * cs - o) * inv, clw = cl + floor(gBc / cs + 0.5); float tF = min(ex.x, min(ex.y, ex.z));
    float dq = lumpSD(q) + (textureLod(uN3, (q + gBc) * 0.3 + sd * 0.137, 2.0).r - 0.55) * 2.6 * rag;   // (knots of sprays standing out of the crown, and hollows in it, half a metre across)
    if (dq < core) { float tc = i == 0 ? t : mix(tP, t, clamp((dP - core) / max(dP - dq, 1e-4), 0.0, 1.0)); if (tc < best) { best = tc; gPN = -rd; gPq = o + dz * tc; gPl = vec4(2.0, 0.5, 0.5, 0.0); } break; }   // under the skin: the dark of the crown, met where the ray goes under and not at the cell's wall
    dP = dq; tP = t;
    if (dq < (skin + cs) * mix(1.0, 0.4, smoothstep(0.08, 0.2, wpx / cs))) {   // (far off, only the sprays near the crown's face: those further out stood alone, a halo of dots on a lattice)
      vec3 h1 = hash33(clw + vec3(sd, 37.0, 91.0)), h2 = hash33(clw.zxy + vec3(11.0, sd + 5.0, 53.0));
      for (int j = 0; j < 2; j++) {
        vec3 ha = j == 0 ? h1 : h2.yzx, hb = j == 0 ? h2 : h1.zxy;
        vec3 pc = (cl + 0.2 + 0.6 * ha) * cs, n = normalize((gBn > 0 ? normalize(pc + vec3(0.0, 0.3 * R, 0.0)) : gBl[0].xyz) * 0.8 + (hb - 0.5) * 1.6); float tt = dot(pc - o, n) / dot(dz, n);
        if (gBn == 0 && pc.y > gBl[1].x - 0.15 * cs) continue;          // (the bush: no spray stands over the top it is capped at, or past a crest it floats in the sky)
        if (!(tt > t - 0.45 * cs && tt < tF + 0.45 * cs && tt < best && tt < tEnd)) continue;
        vec3 hp = o + dz * tt - pc, ax = normalize(cross(n, vec3(0.37, 0.61, 0.7) + (ha.zxy - 0.5))); vec2 uv = vec2(dot(hp, ax), dot(hp, cross(n, ax)));   // a spray: longer than it is wide, and lying its own way
        float rl = cs * (0.44 + 0.36 * hb.z), rr = (uv.x * uv.x + 2.4 * uv.y * uv.y) / (rl * rl); if (rr > 1.0) continue;
        vec4 nz = textureLod(uN2, uv * (0.2 / cs) + ha.xy * 9.0, lod);
        if (nz.r < 0.26 + 0.44 * rr) continue;                          // its own outline, in lobes
        if (nz.b < holes) continue;                                     // and close to, the gaps between its leaves
        best = tt; gPN = n; gPq = hp + pc; gPl = vec4(rr, nz.b, ha.z, clamp((dq - core) / (skin + cs - core), 0.0, 1.0));
      }
    }
    if (tF >= tEnd) break;
    t = tF;
  }
  return best < 1e8 ? best : -1.0;
}
/** The bush close to. Where a ray comes to its canopy tAt along it (where it met it, or cleared a crest of it by little) the
 *  canopy's skin is sprays of leaves like a shrub's, on a lattice that is the same for every pixel; thereabouts the canopy is as
 *  good as a plane, which is laid through it a little under its top, so that sprays stand out of it and the dark shows between
 *  them. Below zero: no spray in the way short of tMax (and the canopy is drawn as the smooth thing it is from far off). */
const float BUSH0 = 32.0, BUSH1 = 52.0;
float bushI(vec3 ro, vec3 rd, float tAt, float tMax, float footK, float jit){
  vec3 p0 = ro + rd * tAt; vec2 g0 = gG(p0.xz); float c0 = canopy(g0.y, p0.xz); if (c0 < 0.3) return -1.0;
  const float e = 0.7; vec2 px = p0.xz + vec2(e, 0.0), pz = p0.xz + vec2(0.0, e), gx = gG(px), gz = gG(pz); float h0 = g0.x + c0;
  vec2 gr = vec2(gx.x + canopy(gx.y, px) - h0, gz.x + canopy(gz.y, pz) - h0) / e; gr *= min(1.0, 1.3 / max(length(gr), 1e-4));   // (no steeper than a bank: a plane that stood up like the bush's edge would carry its sprays on up into the sky)
  vec3 n = normalize(vec3(-gr.x, 1.0, -gr.y)); float fa = dot(rd, n); if (fa > -0.08) n = normalize(n - rd * (fa + 0.08));          // (and one the ray comes down on to, however little)
  vec3 c = floor(p0 / 5.12 + 0.5) * 5.12, pS = vec3(p0.x, h0 - 0.3 - 0.6 * (1.0 - smoothstep(0.3, 1.1, c0)), p0.z);                    // (where the bush thins out to nothing its sprays sink into the ground)
  vec4 was = gBl[0], was1 = gBl[1]; int wn = gBn; gBn = 0; gBc = c; gBt = max(tAt - 4.0, 0.6); gBl[0] = vec4(n, dot(n, c - pS)); gBl[1].x = h0 + 0.3 - c.y;
  float t = crownI(ro, rd, c, 7.0, 0.37, tAt * footK, jit, tMax); gBc = vec3(0.0);
  if (t < 0.0) { gBl[0] = was; gBl[1] = was1; gBn = wn; return -1.0; }
  gPq += c; gBl[0].w = -dot(n, pS); gBl[1].x = h0 + 0.3;              // (for the light: the place in the world, and the plane with it)
  gPm = 58.0; gPR = 1e-3; gPk = 6.0; gPs = 0.37; gPB = vec3(p0.x, g0.x, p0.z);
  return t;
}
void propTest(vec3 ro, vec3 rd, vec4 pr, float footK, float jit, inout float best){
  vec2 oc = ro.xz - pr.xy; float a = dot(rd.xz, rd.xz), b = dot(oc, rd.xz), c = dot(oc, oc) - 9.6;
  if (b * b - a * c < 0.0 || (a < 1e-7 && c > 0.0)) return;
  float kind = floor(pr.b), s = fract(pr.b), t, was = best; vec3 B = vec3(pr.x, pr.a, pr.y), up = vec3(0.0, 1.0, 0.0); float wpx = length(B - ro) * footK; Lf l;
  vec2 sway = WIND * (0.03 + 0.2 * gustAt(B.xz) + 0.03 * sin(uTime * 1.9 + s * 50.0)) * uLandK.w;   // the wind in its leaves
  if (kind < 1.5) {
    Tree T = treeOf(B, s); vec3 foot = B - up * 0.5; t = capI(ro, rd, foot, T.f, T.r);
    if (t > 0.0 && t < best) { best = t; gPm = 50.0; gPN = capN(ro + rd * t, foot, T.f); }
    for (int i = 0; i < 3; i++) { if (i >= T.n) break;
      if (T.n > 1) { t = capI(ro, rd, T.f, T.e[i], T.r * 0.62); if (t > 0.0 && t < best) { best = t; gPm = 50.0; gPN = capN(ro + rd * t, T.f, T.e[i]); } }
      if (leaves(ro - T.e[i], rd, T.R, 14.0, 1, 0.34, vec3(sway.x, -0.42, sway.y), 0.042, wpx, s + float(i) * 0.31, jit, best, l)) { best = l.t; gPm = 51.0; gPN = l.N; gPl = vec4(l.s, l.v, l.r, l.dn); gPq = ro + rd * l.t - T.e[i]; gPR = T.R; } }
  } else if (kind < 2.5) {
    float H = propTall(2.0, s); vec3 c0 = B + up * 0.05;
    if (leaves(ro - c0, rd, H * 1.1, 13.0, 1, 0.82, vec3(sway.x * 0.5, -0.1, sway.y * 0.5), 0.07, wpx, s, jit, best, l)) { best = l.t; gPm = 52.0; gPN = l.N; gPl = vec4(l.s, l.v, l.r, l.dn); gPq = ro + rd * l.t - c0; gPR = H * 1.1; }
    int ns = int(3.0 * fract(s * 23.1));                                              // its flower stalks (korari), with last summer's pods on them
    for (int k = 0; k < 2; k++) { if (k >= ns) break; float a2 = s * 57.0 + float(k) * 2.4; vec3 dir = normalize(vec3(cos(a2) * 0.3, 1.0, sin(a2) * 0.3)), top = c0 + dir * H * 1.5;
      float rr = 0.017, rw = max(rr, 0.5 * wpx);
      if (fract(jit * 7.31 + float(k) * 0.37) <= rr / rw) { t = capI(ro, rd, c0, top, rw); if (t > 0.0 && t < best) { best = t; gPm = 55.0; gPN = capN(ro + rd * t, c0, top); } }
      if (wpx < 0.03) for (int m = 0; m < 6; m++) { float am = a2 + float(m) * 2.4; vec3 pa = c0 + dir * H * 1.5 * (0.56 + 0.075 * float(m)), pb = pa + vec3(cos(am), 0.0, sin(am)) * 0.14 + up * 0.11;
        t = capI(ro, rd, pa, pb, 0.021); if (t > 0.0 && t < best) { best = t; gPm = 56.0; gPN = capN(ro + rd * t, pa, pb); } } }
  } else if (kind < 3.5) {
    float H = propTall(3.0, s); vec3 c0 = B + up * 0.08;
    if (leaves(ro - c0, rd, H * 1.25, 16.0, 2, 0.84, vec3(sway.x, -0.22, sway.y), 0.03, wpx, s, jit, best, l)) { best = l.t; gPm = 53.0; gPN = l.N; gPl = vec4(l.s, l.v, l.r, l.dn); gPq = ro + rd * l.t - c0; gPR = H * 1.25; }
    int np = 1 + int(3.0 * fract(s * 31.7));                                          // its plumes, on their canes: feathers of fine hairs that hang to leeward
    for (int k = 0; k < 3; k++) { if (k >= np) break; float a2 = s * 71.0 + float(k) * 2.2, u = fract(s * 13.0 + float(k) * 0.41); vec3 dir = normalize(vec3(cos(a2) * 0.24, 1.0, sin(a2) * 0.24)), top = c0 + dir * H * (1.25 + 0.3 * u);
      float rr = 0.009, rw = max(rr, 0.5 * wpx);
      if (fract(jit * 7.31 + float(k) * 0.37) <= rr / rw) { t = capI(ro, rd, c0, top + dir * 0.2, rw); if (t > 0.0 && t < best) { best = t; gPm = 55.0; gPN = capN(ro + rd * t, c0, top); } }
      vec2 lee = WIND * (0.9 + 0.5 * gustAt(B.xz) + 0.25 * sin(uTime * 2.3 + s * 40.0 + float(k) * 2.0)) * (0.4 + 0.6 * uLandK.w);
      vec3 sq3 = vec3(3.0, 1.0, 3.0), ds = rd * sq3; float ls = length(ds);                // (a feather, long and narrow: the head squeezed about its cane)
      if (leaves((ro - top) * sq3, ds / ls, 0.8, 9.0, 2, 0.9, vec3(lee.x * 2.2, -0.75, lee.y * 2.2), 0.045, wpx * 3.0, s + 0.17 * float(k + 1), jit, best * ls, l)) { best = l.t / ls; gPm = 54.0; gPN = l.N; gPl = vec4(l.s, l.v, l.r, l.dn); gPq = (ro + rd * best - top); gPR = 0.8; } }
  } else if (kind > 4.5 && kind < 5.5) {
    float r = propTall(5.0, s); if (sphere(ro, rd, B + up * 0.5 * r, 1.55 * r + 0.7).y < 0.0) return;
    float hm = bushSet(r, s, vec3(WIND.x, -0.1, WIND.y) * r * 0.16); vec3 c0 = B + up * hm + vec3(sway.x, 0.0, sway.y) * r * 0.15;
    t = crownI(ro, rd, c0, 1.32 * r + 0.5, s, wpx, jit, best); if (t > 0.0) { best = t; gPm = 58.0; gPR = r; }
  } else if (kind > 5.5) {
    float H = propTall(6.0, s), r0 = 1.05 + 0.03 * H, ra = 0.075 + 0.011 * H; vec3 lw = vec3(WIND.x, 0.0, WIND.y), top = B + up * (H - 0.6) + lw * H * 0.08 + vec3(sway.x, 0.0, sway.y) * H * 0.05, foot = B - up * 0.4;
    if (sphere(ro, rd, B + up * 0.5 * H, 0.5 * H + 2.6).y < 0.0) return;
    vec3 off = lw * 0.2 * r0 - up * 0.2 * r0, cc = top + off; bigSet(r0, s, lw); for (int i = 0; i < 5; i++) gBl[i].xyz -= off;   // (about the middle of the whole crown)
    int ns = 2 + int(2.0 * fract(s * 7.3));                           // its stems: two or three from the one foot, each bent to leeward under its own pad, and a bough from a stem's knee to every other pad
    for (int k = 0; k < 5; k++) { int st = k < ns ? k : k - ns; float a = s * 23.0 + float(st) * 2.2; vec3 out1 = vec3(cos(a), 0.0, sin(a));
      vec3 a0 = foot + out1 * 0.16, e0 = cc + gBl[st].xyz - up * 0.12, a1 = mix(a0, e0, 0.5) - lw * H * 0.07 + up * H * 0.04 + out1 * 0.25;
      if (k < ns) { t = capI(ro, rd, a0, a1, ra); if (t > 0.0 && t < best) { best = t; gPm = 50.0; gPN = capN(ro + rd * t, a0, a1); }
        t = capI(ro, rd, a1, e0, ra * 0.68); if (t > 0.0 && t < best) { best = t; gPm = 50.0; gPN = capN(ro + rd * t, a1, e0); } }
      else { vec3 e1 = cc + gBl[k].xyz - up * 0.1; t = capI(ro, rd, mix(a1, e0, 0.25), e1, ra * 0.42); if (t > 0.0 && t < best) { best = t; gPm = 50.0; gPN = capN(ro + rd * t, a1, e1); } } }
    t = crownI(ro, rd, cc, 1.75 * r0 + 0.6, s, wpx, jit, best); if (t > 0.0) { best = t; gPm = 58.0; gPR = r0; }
  } else {
    float r = propTall(4.0, s); vec3 c0 = B + up * 0.12 * r; vec2 bs = sphere(ro, rd, c0, r * 1.5);
    if (bs.y > 0.0 && bs.x < best) { t = max(bs.x, 0.0); float ca = cos(s * 37.0), sa = sin(s * 37.0); mat2 rm = mat2(ca, -sa, sa, ca); vec3 lo = ro - c0, ld = rd; lo.xz = rm * lo.xz; ld.xz = rm * ld.xz; rockSet(r, s);
      for (int i = 0; i < 40; i++) { float d = rockSD(lo + ld * t, r, s);
        if (d < 0.0008 * t + 0.002) { if (t < best) { best = t; gPm = 57.0; vec3 q = lo + ld * t; vec2 e = vec2(1.0, -1.0) * (0.01 * r + 0.0008 * t);
          vec3 N = normalize(e.xyy * rockSD(q + e.xyy, r, s) + e.yyx * rockSD(q + e.yyx, r, s) + e.yxy * rockSD(q + e.yxy, r, s) + e.xxx * rockSD(q + e.xxx, r, s)); gPq = q; N.xz = N.xz * rm; gPN = N; gPR = r; } break; }
        t += d * 0.6; if (t > min(bs.y, best)) break; } }
  }
  if (best < was) { gPs = s; gPB = B; gPk = kind; }
}
/** Tussock, sedge and rushes in the pasture: a clump to a cell of TG wherever a number of the cell's own says so. How thick they
 *  stand about a cell by the pasture alone (0..1: a clump in every cell): in knots of a few cells, thick where the pasture is
 *  rank and hardly at all where it is grazed short. */
const float TG = 1.7, TUFT0 = 56.0, TUFT1 = 90.0;
float tuftD(vec2 c, vec2 bx){
  float rank = smoothstep(-0.05, 0.45, sin(bx.x * 0.047 + 1.7 * sin(bx.y * 0.031 + 0.4)) * sin(bx.y * 0.041 + 1.3 * sin(bx.x * 0.027 + 2.1))), knot = step(0.5, hash33(vec3(floor(c * 0.5) + 977.0, 3.0)).x);
  return 0.012 + rank * rank * (0.1 + 0.9 * knot);   // (hardly any on grazed ground; where the pasture is rank, in knots, nearly every cell)
}
/** Whether clumps grow on the ground at a place at all (not on the shore, a cliff, in the bush or on the earthworks), and how
 *  damp it lies there (rushes, and more of everything). */
vec2 tuftOk(vec2 bx, vec4 L){
  float ok = step(3.0, L.r) * step(20.0, L.g) * step(-0.4, L.b) * (1.0 - smoothstep(0.1, 0.5, L.b)) * step(-0.3, L.a) * inLand(bx);   // (nor on a hump's worn crest)
  if (uPadW.x < 1e5) { vec2 q = rot(uPadW.w) * (bx - uPadW.xz) + vec2(30.0, 6.0); ok *= smoothstep(1.2, 1.5, length(q / vec2(78.0, 50.0))); }
  return vec2(ok, smoothstep(0.5, 0.7, L.a));
}
/** A clump's own figures from its cell's numbers: how long its leaves are, and whether it would be rushes on damp ground. */
float tuftR(vec3 h, out bool rushC){ float big = fract(h.y * 5.7); rushC = h.x > 0.72; return rushC ? 0.5 + 0.4 * big : 0.28 + 0.82 * big * big * big; }   // (most of them small, a few a stride across)
/** The clumps a ray meets between t0 and tEnd along it (below zero: none), each a small head of leaves; what was met is left
 *  where propCol reads it. Where the ray ends on the ground tG along it, closing on it at a metres a metre, a clump the ray is
 *  still too high over is passed by unasked; and so is one lower than hMin, which the ray never comes under. */
float gTuftB = -1.0;   // what grows where the stretch asked of tuftsOn ends, when its caller has it to hand (below zero: not known)
float tuftsOn(vec3 ro, vec3 rd, float t0, float tEnd, float tG, float a, float hMin, float footK, float jit){
  vec2 dz = mix(rd.xz, vec2(1e-6), lessThan(abs(rd.xz), vec2(1e-6))), inv = 1.0 / dz, fwd = step(0.0, dz); float t = max(t0, 0.0), best = tEnd; Lf l;
  // by the bush, bracken: it stands in the cells of the same lattice along the scrub's foot, waist high and thick, thinning out over
  // the few metres where the map's figure for what grows falls away (the rules slow a bike there by the same figure)
  // (asked for only where either end of the stretch lies in that margin: not out on the pasture, and not on the canopy well inside)
  float b0 = landAt(ro.xz + dz * t).b, b1 = gTuftB > -0.5 ? gTuftB : max(landAt(ro.xz + dz * tEnd).b, 0.0); gTuftB = -1.0;
  bool mg = (b0 > 0.02 && b0 < 1.5) || (b1 > 0.02 && b1 < 1.5);
  for (int i = 0; i < 22; i++) {
    if (t >= tEnd) break;
    vec2 q = ro.xz + dz * (t + 0.004), c = floor(q / TG), ex = ((c + fwd) * TG - ro.xz) * inv; float tF = min(ex.x, ex.y);
    vec3 h = hash33(vec3(c + 4111.0, 7.0)); bool rushC; float R = tuftR(h, rushC);
    vec2 bx = (c + 0.3 + 0.4 * h.xy) * TG; float D = tuftD(c, bx);
    bool pre = h.z < D * 1.4, fpre = mg && h.z < 0.85;
    if ((pre || fpre) && max(hMin, a * (tG - min(tF, tEnd))) < (fpre ? 1.15 : (rushC ? 0.95 : 0.74) * R + 0.05)) { vec4 L = landAt(bx); vec2 dn = tuftOk(bx, L);
      bool fern = fpre && h.z < 0.85 * smoothstep(0.05, 0.4, L.b) * (1.0 - smoothstep(1.05, 1.3, L.b)) * step(3.0, L.r) * step(20.0, L.g) * inLand(bx);
      if (fern) { R = 0.6 + 0.6 * fract(h.y * 3.1); rushC = false; }
      if (fern || (pre && h.z < D * dn.x * (1.0 + 0.4 * dn.y))) { bool rush = !fern && rushC && dn.y > 0.5; if (rushC && !rush) R *= 0.8; R *= smoothstep(0.5, 1.6, length(bx - uBike.xz));   // (the wheels press down what they pass over)
        vec3 B = vec3(bx.x, level(bx, L.r) - drop(bx) - 0.03, bx.y); float wpx = length(B - ro) * footK; vec2 sway = WIND * (0.06 + 0.3 * gustAt(bx) + 0.04 * sin(uTime * 2.4 + h.x * 40.0)) * uLandK.w / max(R, 0.3);
        gFern = fern ? 1.0 : 0.0;
        if (R > 0.15 && sphere(ro, rd, B + vec3(0.0, (rush ? 0.5 : fern ? 0.4 : 0.25) * R, 0.0), (rush ? 0.6 : fern ? 0.95 : 0.83) * R).y > 0.0 && leaves(ro - B, rd, R, rush ? 9.0 : fern ? 6.0 : 10.0, fern || wpx < 0.022 + 0.02 * jit ? 2 : 1, rush ? 2.3 : fern ? 0.8 : 1.3, vec3(sway.x, (rush ? -0.07 : fern ? -0.5 : -0.32) / R, sway.y), rush ? 0.007 : fern ? 0.1 * R : 0.011, wpx, h.y + 0.123, jit, best, l)) {
          best = l.t; gPm = 59.0; gPN = l.N; gPl = vec4(l.s, l.v, l.r, l.dn); gPq = ro + rd * l.t - B; gPR = R; gPs = h.y; gPB = B; gPk = fern ? 10.0 : rush ? 8.0 : fract(h.y * 7.3) < 0.14 ? 9.0 : 7.0; }
        gFern = 0.0; } }
    if (best < tEnd) break;
    t = tF;
  }
  return best < tEnd ? best : -1.0;
}
/** Those in the way of a ray that ends on the ground tHit along it (N the ground's face there): its last stretch, where it is low
 *  enough to touch one. */
float tufts(vec3 ro, vec3 rd, vec3 N, float tHit, float tStop, float footK, float jit){
  vec2 Gd = -N.xz / max(N.y, 0.25); float a = max(-(rd.y - dot(rd.xz, Gd)), 0.03);
  return tuftsOn(ro, rd, tHit - min(0.9 / a, min(tHit, 28.0)), min(tHit, tStop), tHit, a, 0.0, footK, jit);
}
/** Further off than its leaves are drawn a clump is a fleck, pale where the sun is on it, with its shade laid beside it: how
 *  much of the ground's colour gives way to the clump's, how much of the sun its shade takes, and which kind it is. */
vec3 tuftFar(vec2 xz, vec4 L, float foot){
  vec2 c = floor(xz / TG); vec3 h = hash33(vec3(c + 4111.0, 7.0)); vec2 bx = (c + 0.3 + 0.4 * h.xy) * TG, dn = tuftOk(xz, L); if (h.z >= tuftD(c, bx) * dn.x * (1.0 + 0.4 * dn.y)) return vec3(0.0);
  bool rushC; float R = 0.6 * tuftR(h, rushC), r = max(R, foot * 0.55), fade = min(1.0, sq(R / r)); bool rush = rushC && dn.y > 0.5;
  vec2 d = xz - bx, sd = normalize(uSun.xz + 1e-5); float len = min(R * 0.7 / max(uSun.y, 0.1), 1.1);
  return vec3((1.0 - smoothstep(r * 0.45, r, length(d))) * fade, (1.0 - smoothstep(r * 0.35, r * 0.95, length(d + sd * clamp(dot(d, -sd), 0.0, len)))) * fade, rush ? 8.0 : fract(h.y * 7.3) < 0.14 ? 9.0 : 7.0);
}
/** The long shadows the clumps throw with the sun this low, on a point of the ground: the cells towards the sun are walked for
 *  a clump (the same ones tuftsOn and tuftFar draw), and each lays a streak away from the sun as long as its height makes it. */
float tuftShade(vec2 xz, vec4 L){
  vec2 dn = tuftOk(xz, L); if (dn.x <= 0.0 || uSun.y < 0.004) return 1.0;
  vec2 sd = normalize(uSun.xz + 1e-5), dz = mix(sd, vec2(1e-6), lessThan(abs(sd), vec2(1e-6))), inv = 1.0 / dz, fwd = step(0.0, dz), pp = vec2(-sd.y, sd.x);
  float s = 1.0, t = 0.0, sl = 1.0 / max(uSun.y, 0.035);
  for (int i = 0; i < 5; i++) {
    vec2 c = floor((xz + dz * (t + 0.004)) / TG), ex = ((c + fwd) * TG - xz) * inv;
    vec3 h = hash33(vec3(c + 4111.0, 7.0)); vec2 bx = (c + 0.3 + 0.4 * h.xy) * TG;
    if (h.z < tuftD(c, bx) * dn.x * (1.0 + 0.4 * dn.y)) { bool rushC; float R = tuftR(h, rushC) * smoothstep(0.5, 1.6, length(bx - uBike.xz)), H = (rushC ? 0.95 : 0.74) * R;
      vec2 d = xz - bx; float al = dot(d, -sd), ac = abs(dot(d, pp)), len = min(H * sl, 4.0 * TG);
      s *= 1.0 - 0.55 * smoothstep(-0.15 * R, 0.1 * R, al) * (1.0 - smoothstep(0.25 * R, 0.55 * R + 0.03 * al, ac)) * (1.0 - smoothstep(0.45 * len, len, al)); }
    t = min(ex.x, ex.y); if (t > 4.0 * TG) break;
  }
  return s;
}
/** What a ray meets of what stands on the land, short of tMax (1e9: nothing): it walks the cells it crosses, a hundred metres at
 *  a stride where nothing in them stands as high as the ray. Past PROP0 they thin out, a pixel at a time. */
float props(vec3 ro, vec3 rd, float tMax, float jit, float jit2, float footK){
  float tEnd = min(tMax, mix(PROP0, PROP1, jit2) * (0.55 + 0.45 * uLandK.z)), t = 0.0, tC = -1.0, best = tMax;
  vec2 dz = mix(rd.xz, vec2(1e-6), lessThan(abs(rd.xz), vec2(1e-6))), inv = 1.0 / dz, org = ro.xz - uLandB.xy, fwd = step(0.0, dz);
  for (int i = 0; i < 96; i++) {
    if (t >= tEnd) break;
    vec2 q = org + dz * (t + 0.01);
    if (t >= tC) { vec2 cc = floor(q / PCC), ex = ((cc + fwd) * PCC - org) * inv; tC = min(ex.x, ex.y);
      float top = all(greaterThanEqual(cc, vec2(0.0))) && all(lessThan(cc, vec2(textureSize(uPropC, 0)))) ? texelFetch(uPropC, ivec2(cc), 0).r : -1e4;
      if (top < min(ro.y + rd.y * t, ro.y + rd.y * min(tC, tEnd))) { t = tC; continue; } }
    vec2 fc = floor(q / PC), ex = ((fc + fwd) * PC - org) * inv; float tF = min(ex.x, ex.y); vec4 pr = texelFetch(uPropT, ivec2(fc), 0);
    if (pr.a > -1e3 && pr.a + propTop(floor(pr.b), fract(pr.b)) > min(ro.y + rd.y * t, ro.y + rd.y * tF) - 0.5) propTest(ro, rd, pr, footK, jit, best);
    if (best < tMax) break;
    t = tF;
  }
  return best < tMax ? best : 1e9;
}
/** The shade one prop throws on a point: its trunk's line, its heads' dapple; soft, and softer the further it falls. */
float shadeOne(vec3 p, vec4 pr){
  float kind = floor(pr.b), s = fract(pr.b), k = 1.0, tr; vec3 B = vec3(pr.x, pr.a, pr.y);
  float al = dot(B.xz - p.xz, uSun.xz) / max(dot(uSun.xz, uSun.xz), 1e-4); if (al < -3.5 || p.y + uSun.y * max(al - 3.0, 0.0) > B.y + propTop(kind, s)) return 1.0;
  float soft = 0.025 + 0.011 * max(al, 0.0);
  if (kind < 1.5) { Tree T = treeOf(B, s);
    float d = segRay(p, uSun, B - vec3(0.0, 0.5, 0.0), T.f, tr); k *= smoothstep(T.r * 0.55 - soft, T.r * 1.1 + soft, d);
    for (int i = 0; i < 3; i++) { if (i >= T.n) break;
      if (T.n > 1) { d = segRay(p, uSun, T.f, T.e[i], tr); k *= smoothstep(T.r * 0.3 - soft, T.r * 0.7 + soft, d); }
      vec3 c = T.e[i] - p; float a2 = dot(c, uSun); if (a2 < 0.0) continue; vec3 off = c - uSun * a2;
      float spk = 0.7 + 0.5 * n2(vec2(atan(off.y, dot(off.xz, vec2(-uSun.z, uSun.x))) * 1.6 + s * 9.0, s * 3.0 + float(i)));   // its leaves stand out of it: a ragged edge
      k *= 1.0 - 0.88 * (1.0 - smoothstep(0.3 * T.R, 0.92 * T.R * spk + soft, length(off))); }
  } else if (kind < 3.5) { float H = propTall(kind, s); vec3 c = B + vec3(0.0, 0.4 * H, 0.0) - p; float a2 = dot(c, uSun);
    if (a2 > 0.0) k = 1.0 - 0.82 * (1.0 - smoothstep(0.26 * H, 0.66 * H + soft, length(c - uSun * a2)));
  } else if (kind > 4.5) { bool big = kind > 5.5; float H = propTall(kind, s), r = big ? 1.05 + 0.03 * H : H; vec3 lw = vec3(WIND.x, 0.0, WIND.y), top = big ? B + vec3(0.0, H - 0.6, 0.0) + lw * H * 0.08 : B + vec3(0.0, 0.45 * r, 0.0);
    if (big) { float d = segRay(p, uSun, B - vec3(0.0, 0.4, 0.0), top, tr); k *= smoothstep(0.08 - soft, 0.2 + soft, d); top += lw * r * 0.2 - vec3(0.0, 0.25 * r, 0.0); }
    vec3 c = top - p; float a2 = dot(c, uSun); vec3 off = c - uSun * a2; off.y *= big ? 1.8 : 1.2; float rc = big ? 1.5 * r : 0.9 * r;
    if (a2 > 0.0 && length(off) < 1.35 * rc + soft) {
      float rag = 0.8 + 0.4 * n2(vec2(atan(off.y, dot(off.xz, vec2(-uSun.z, uSun.x))) * 1.3 + s * 9.0, s * 3.0));
      k *= 1.0 - 0.9 * (1.0 - smoothstep(0.55 * rc, 1.1 * rc * rag + soft, length(off))) * mix(1.0, 0.72 + 0.28 * step(0.42, n2(p.xz * 0.37 + s * 5.0)), big ? 1.0 : 0.4); }
  } else { float r = propTall(4.0, s); vec3 c = B + vec3(0.0, 0.2 * r, 0.0) - p; float a2 = dot(c, uSun);
    if (a2 > 0.0) k = smoothstep(0.7 * r - soft, 0.95 * r + soft, length(c - uSun * a2)); }
  return k;
}
/** The shade of all that stands between a point and the sun (self: the foot of the prop the point is on, which casts none here). */
float propShade(vec3 p, vec2 self){
  float tEnd = min(96.0, 9.5 / max(uSun.y, 0.02)), t = 0.0, tC = -1.0, sh = 1.0; if (uSun.y < 0.004) return 1.0;
  vec2 dz = mix(uSun.xz, vec2(1e-6), lessThan(abs(uSun.xz), vec2(1e-6))), inv = 1.0 / dz, org = p.xz - uLandB.xy, fwd = step(0.0, dz);
  for (int i = 0; i < 22; i++) {
    if (t >= tEnd || sh < 0.03) break;
    vec2 q = org + dz * (t + 0.01);
    if (t >= tC) { vec2 cc = floor(q / PCC), ex = ((cc + fwd) * PCC - org) * inv; tC = min(ex.x, ex.y);
      float top = all(greaterThanEqual(cc, vec2(0.0))) && all(lessThan(cc, vec2(textureSize(uPropC, 0)))) ? texelFetch(uPropC, ivec2(cc), 0).r : -1e4;
      if (top < p.y + uSun.y * t) { t = tC; continue; } }
    vec2 fc = floor(q / PC), ex = ((fc + fwd) * PC - org) * inv; vec4 pr = texelFetch(uPropT, ivec2(fc), 0);
    if (pr.a > -1e3 && any(notEqual(pr.xy, self))) sh *= shadeOne(p, pr);
    t = min(ex.x, ex.y);
  }
  return sh;
}
/** What was met, in the evening's light. */
vec3 propCol(vec3 p, vec3 rd, vec3 pk){
  vec3 V = -rd, N = gPN, B = gPB; float s = gPs, m = gPm, y = p.y - B.y;
  float sh = sunAt(vec3(p.x, max(p.y, B.y + 0.25), p.z), 2.5) * cloudLit(pk) * propShade(p, B.xz);
  if (m < 50.5 || (m > 54.5 && m < 56.5)) {
    // bark: corky, fissured up and down, grey with lichen; a stalk or a pod: dark and dry
    float ang = atan(N.z, N.x) / 6.2832, lb = log2(max(length(p - uCam) * 2.0 * uTan / uRes.y * 600.0, 1.0));   // (round the trunk in whole turns of the pattern, so it meets itself; and no finer than a pixel shows)
    float fis = textureLod(uN2, vec2(ang + s * 9.0, y * 0.13), lb).r * 0.6 + textureLod(uN2, vec2(ang * 2.0, y * 0.31 + s * 4.0), lb + 1.0).g * 0.4, fine = textureLod(uN2, vec2(ang * 5.0, y * 0.7 + s), lb + 2.0).g;
    vec3 alb = mix(vec3(0.1, 0.088, 0.07), vec3(0.3, 0.27, 0.22), smoothstep(0.3, 0.7, fis * 0.6 + fine * 0.4));
    alb = mix(alb, vec3(0.2, 0.225, 0.14), 0.35 * smoothstep(0.55, 0.8, textureLod(uN2, vec2(ang + 0.3, y * 0.21 + 0.3), lb).g));
    float ao = mix(0.4, 1.0, smoothstep(0.0, 0.9, y)) * (0.55 + 0.45 * smoothstep(0.3, 0.6, fis));
    if (m > 54.5) { alb = m > 55.5 ? vec3(0.045, 0.035, 0.03) : gPk < 2.5 ? vec3(0.085, 0.055, 0.04) : vec3(0.3, 0.26, 0.15); ao = 1.0; }
    else N = normalize(N + vec3(-N.z, 0.0, N.x) * (fis - 0.5) * 1.3 + vec3(0.0, 1.0, 0.0) * (fine - 0.5) * 0.5);
    gRingG = 0.5; vec3 bark = lit(alb, N, V, 0.9, 0.03, sh, ao); gRingG = 0.0;                                     // (pale bark in the dusk's violet reads as paint: half of it greyed)
    return bark + mix(alb, vec3(0.3, 0.28, 0.24), 0.3) / PI * sunCol() * sh * rimK(gPN, V, rd) * 1.4;   // (and its edge against a low sun)
  }
  if (m < 54.5 || m > 58.5) {
    float x = gPl.x, v = gPl.y, r = gPl.z, R = gPR; vec3 q = gPq; if (dot(N, rd) > 0.0) N = -N; float ndl = dot(N, uSun);
    // the head's own shade: how much of it stands between this leaf and the sun, and how deep in it the leaf is
    float bq = dot(q, uSun), far = -bq + sqrt(max(bq * bq - dot(q, q) + R * R * 0.7, 0.0)), occ = exp(-1.5 * far / R), ao = mix(0.28, 1.0, smoothstep(0.12, 0.8, length(q) / R));
    vec3 alb;
    if (m < 51.5) { alb = mix(vec3(0.06, 0.105, 0.028), vec3(0.15, 0.19, 0.05), x) * (0.72 + 0.56 * r);
      alb = mix(alb, vec3(0.21, 0.155, 0.085) * (0.7 + 0.5 * r), smoothstep(0.3, 0.62, gPl.w + (r - 0.5) * 0.3)); }   // the old leaves hang under the head, dead and brown: its skirt
    else if (m < 52.5) { alb = mix(vec3(0.03, 0.078, 0.034), vec3(0.085, 0.145, 0.05), x) * (0.72 + 0.56 * r);
      alb = mix(alb, vec3(0.25, 0.09, 0.03), 0.65 * smoothstep(0.78, 0.97, abs(v)));                                  // (harakeke's red-brown edge)
      alb = mix(alb, vec3(0.2, 0.175, 0.12), step(fract(r * 5.3), 0.13)); }
    else if (m < 53.5) alb = mix(vec3(0.09, 0.13, 0.05), vec3(0.31, 0.275, 0.13), smoothstep(0.15, 0.9, x + (r - 0.5) * 0.5));
    else if (m > 58.5) { alb = gPk > 9.5 ? mix(mix(vec3(0.04, 0.08, 0.02), vec3(0.12, 0.155, 0.04), x), vec3(0.25, 0.135, 0.05), step(0.72, r) * smoothstep(0.1, 0.5, x)) * (0.7 + 0.6 * r) * (0.78 + 0.22 * abs(fract(x * 15.0) * 2.0 - 1.0))   // bracken: the frond yellower to its tip, last year's dead and rust, each pinna its own shade
      : gPk > 8.5 ? mix(vec3(0.07, 0.085, 0.035), vec3(0.28, 0.195, 0.115), smoothstep(0.15, 0.8, x + (r - 0.5) * 0.5)) * (0.75 + 0.5 * r)      // sedge: bronze to its tips
      : gPk > 7.5 ? mix(vec3(0.028, 0.06, 0.026), vec3(0.08, 0.125, 0.045), x) * (0.7 + 0.6 * r) * mix(vec3(1.0), vec3(2.2, 1.5, 0.8), smoothstep(0.8, 0.9, x) * (1.0 - smoothstep(0.93, 0.97, x)) * step(0.4, r))   // rushes: dark round stems, a brown head below the tip of some
      : mix(vec3(0.06, 0.085, 0.03), vec3(0.3, 0.25, 0.1), smoothstep(0.12, 0.8, x + (r - 0.5) * 0.6)) * (0.75 + 0.5 * r);                                            // tussock: green at the heart, straw to the tips
      occ = mix(occ, 1.0, 0.5); ao = mix(ao, 1.0, 0.45); }
    else { alb = vec3(0.6, 0.54, 0.4) * (0.8 + 0.4 * r); occ = mix(occ, 1.0, 0.7); ao = mix(ao, 1.0, 0.6); }   // a plume: down and seed, which the low sun sets alight from behind
    alb *= 1.0 - 0.2 * smoothstep(0.3, 0.0, abs(v));
    vec3 col = lit(alb, N, V, m < 52.5 ? 0.3 : 0.7, m < 52.5 ? 0.9 : 0.15, sh * occ * step(0.0, ndl), ao);
    return col + alb * vec3(1.25, 1.1, 0.4) / PI * sunCol() * sh * mix(occ, 1.0, 0.25) * max(-ndl, 0.0) * (0.7 + 0.9 * sq(max(dot(rd, uSun), 0.0)));   // and the sun through the leaf
  }
  if (m > 57.5) {
    // foliage, a spray at a time: small leaves, dark in the hollows of the crown and under its skin; manuka and kanuka grey-green, gorse and manuka in flower here and there
    vec3 q = gPq; float R = gPR, rr = gPl.x, lf = gPl.y, own = gPl.z, dep = gPl.w, fl = fract(s * 7.7); bool core = rr > 1.5, gorse = gPk < 5.5 && fl < 0.3, bloom = gPk < 5.5 && fl > 0.84;
    if (dot(N, rd) > 0.0) N = -N;
    N = normalize(N + vec3(lf - 0.6, 0.0, own - 0.5) * 0.7); float tone = textureLod(uN3, q * 0.11 + s * 5.0, 0.0).b, ndl = dot(N, uSun), leaf = smoothstep(0.3, 0.75, lf);
    vec3 alb = (gorse ? mix(vec3(0.018, 0.033, 0.011), vec3(0.06, 0.1, 0.026), dep) : mix(vec3(0.022, 0.032, 0.017), vec3(0.075, 0.1, 0.05), dep)) * (0.6 + 0.45 * own) * (0.6 + 0.6 * leaf) * (0.75 + 0.5 * tone);   // (small dark leaves: manuka, kanuka; each lighter along its middle)
    alb = mix(alb, alb * vec3(1.4, 1.32, 0.8), smoothstep(0.5, 0.95, dep) * smoothstep(0.6, 0.15, rr) * step(0.45, own));                       // new growth at the tips of the outermost sprays
    if (gorse) alb = mix(alb, vec3(0.66, 0.48, 0.03), smoothstep(0.76, 0.84, lf) * smoothstep(0.35, 0.8, dep) * step(0.3, own));          // gorse flowers
    if (bloom) alb = mix(alb, vec3(0.62, 0.6, 0.52), smoothstep(0.8, 0.87, lf) * smoothstep(0.45, 0.9, dep));                         // manuka in flower: white stars along the sprays
    float thick = 0.0; for (int i = 0; i < 3; i++) thick += max(0.12 - lumpSD(q + uSun * (0.25 + 0.45 * float(i))), 0.0);               // how much of the crown stands between the spray and the sun
    float occ = exp(-3.0 * thick), ao = core ? 0.14 : mix(0.25, 1.0, dep * dep) * mix(0.55, 1.0, smoothstep(-0.4, 0.5, q.y / R));
    if (core) alb *= 0.45; else alb *= 0.72 + 0.4 * rr;
    vec3 col = lit(alb, N, V, 0.7, 0.12, sh * occ * step(0.0, ndl), ao);
    col += alb * vec3(1.2, 1.1, 0.5) / PI * sunCol() * sh * mix(occ, 1.0, 0.5) * rimK(normalize(q), V, rd) * 1.3 * dep;                              // the crown's outline against a low sun: the sprays round its edge, lit through
    return col + alb * vec3(1.2, 1.1, 0.4) / PI * sunCol() * sh * mix(occ, 1.0, 0.2) * max(-ndl, 0.0) * (0.6 + 0.8 * sq(max(dot(rd, uSun), 0.0)));   // and the sun through the leaves
  }
  // rock: pale mudstone in thin beds, lichen in rounds on what faces the sky, moss and damp at its foot
  vec3 q = gPq; float R = gPR; vec3 ax = normalize(vec3(0.3 * sin(s * 50.0), 1.0, 0.3 * cos(s * 50.0)));
  float hb = dot(q, ax) / R, bed = n2(vec2(hb * 1.7 + s * 5.0, 0.4)), thin = n2g(vec2(hb * 11.0, s * 3.0 + 0.2));
  float n1 = textureLod(uN3, q * 0.9 + s * 3.0, 0.0).r, cell = textureLod(uN3, q * 1.7 + s, 0.0).b, nf = textureLod(uN3, q * 6.0, 0.0).g, top = smoothstep(0.15, 0.75, N.y);
  vec3 alb = mix(vec3(0.17, 0.165, 0.15), vec3(0.285, 0.27, 0.235), smoothstep(0.3, 0.7, bed * 0.5 + n1 * 0.5)) * (0.84 + 0.32 * thin) * (0.82 + 0.36 * nf);
  alb = mix(alb, vec3(0.36, 0.355, 0.31), 0.55 * top * smoothstep(0.58, 0.72, cell) * smoothstep(0.35, 0.6, n1));
  alb = mix(alb, vec3(0.4, 0.27, 0.06), 0.6 * top * smoothstep(0.74, 0.8, cell) * step(0.5, fract(n1 * 9.0)));
  alb = mix(alb, vec3(0.06, 0.08, 0.035), 0.55 * smoothstep(0.45, 0.0, y / R) * smoothstep(0.35, 0.6, nf));
  alb *= mix(0.5, 1.0, smoothstep(0.0, 0.3, y)) * (0.7 + 0.3 * smoothstep(0.3, 0.55, nf + 0.3 * thin));
  N = normalize(N + ax * (thin - 0.5) * 0.55 + (vec3(n1, nf, cell) - 0.5) * 0.3);
  return lit(alb, N, V, 0.85, 0.05, sh, mix(0.4, 1.0, smoothstep(0.0, 0.45, y)));
}
`;

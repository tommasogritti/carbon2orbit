// Builds src/survey/land.json, the real southern tip of the Māhia Peninsula for the open-world telling of
// "Go Find the Launch Site" (spec §10.30): 6.4 km square, from the hills of Onenui Station down to the headland
// where Launch Complex 1 was later built, with the country round it for the horizon.
//
// Sources, fetched once into a cache folder and then read from it:
//   - the ground's height: the LINZ NZ 8 m Digital Elevation Model (2012), CC BY 4.0, through the OpenTopoData API,
//     sampled every 25 m (the model is interpolated from 20 m contours, so there is no more in it);
//   - the coastline, cliffs, bush, streams and farm tracks: OpenStreetMap, © OpenStreetMap contributors, ODbL 1.0,
//     through the Overpass API. What this script writes is a derived database and is under the ODbL too
//     (see src/survey/README.md);
//   - the far country (the rest of the peninsula, Portland Island, the mainland across Hawke Bay): the 300 m grid the
//     drive already carries in src/drive/stages.json, from the same LINZ model.
//
// Usage: node scripts/survey-data.mjs [--cache <folder>]   (default cache: .drive-cache, which git ignores)
// With a full cache nothing is fetched. Fetching keeps to the public APIs' limits (one request a second): about 12 min.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const CACHE = args.includes('--cache') ? args[args.indexOf('--cache') + 1] : '.drive-cache';
const OUT = 'src/survey/land.json';
fs.mkdirSync(CACHE, { recursive: true }); fs.mkdirSync(path.dirname(OUT), { recursive: true });
const UA = { 'User-Agent': 'survey-data-script' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The pad of Launch Complex 1 (the drive's END): the world's origin. Metres east (x) and south (z) of it. */
const PAD = [-39.2615, 177.8652];
/** The square: its north-west corner, and its size. 256 samples at 25 m. */
const N = 256, STEP = 25, NW = [-39.2125, 177.845];
const R = 6371000, RAD = Math.PI / 180, COS0 = Math.cos(PAD[0] * RAD);
const X = (lat, lon) => [(lon - PAD[1]) * RAD * R * COS0, -(lat - PAD[0]) * RAD * R];
const LL = (x, z) => [PAD[0] - z / (RAD * R), PAD[1] + x / (RAD * R * COS0)];
const [X0, Z0] = X(NW[0], NW[1]).map(Math.round);

async function cached(name, fn) {
  const f = path.join(CACHE, name);
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const v = await fn(); fs.writeFileSync(f, JSON.stringify(v)); return v;
}
async function overpass(q) {
  for (let i = 0; i < 8; i++) {
    try {
      const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) });
      if (r.ok) return (await r.json()).elements;
    } catch { /* retry */ }
    await sleep(8000 * (i + 1));
  }
  throw new Error('Overpass would not answer');
}
/** Heights for a list of [lat, lon], 100 a request, one request a second; what is already fetched is kept if the run is cut short. */
async function elevations(pts, partFile) {
  const out = fs.existsSync(partFile) ? JSON.parse(fs.readFileSync(partFile, 'utf8')) : [];
  for (let i = out.length; i < pts.length; i += 100) {
    const url = 'https://api.opentopodata.org/v1/nzdem8m?locations=' + pts.slice(i, i + 100).map(([a, b]) => `${a.toFixed(6)},${b.toFixed(6)}`).join('|');
    for (let k = 0; ; k++) {
      try { const r = await fetch(url, { headers: UA }); if (r.ok) { out.push(...(await r.json()).results.map((x) => x.elevation ?? 0)); break; } } catch { /* retry */ }
      if (k > 8) throw new Error('OpenTopoData would not answer'); await sleep(4000);
    }
    if ((i / 100) % 20 === 0) { fs.writeFileSync(partFile, JSON.stringify(out)); process.stdout.write(`\r  heights ${out.length}/${pts.length}`); }
    await sleep(1050);
  }
  process.stdout.write('\n');
  return out;
}

// ------------------------------------------------------------------ the ground
const dem = await cached('dem-survey.json', async () => {
  const pts = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) pts.push(LL(X0 + i * STEP, Z0 + j * STEP));
  const el = await elevations(pts, path.join(CACHE, 'dem-survey.part.json'));
  return { x0: X0, z0: Z0, step: STEP, n: N, el };
});

// ------------------------------------------------------------------ what the map holds
const [sLat, wLon] = LL(X0 - 600, Z0 + N * STEP + 600), [nLat, eLon] = LL(X0 + N * STEP + 600, Z0 - 600);
const bb = `(${sLat.toFixed(5)},${wLon.toFixed(5)},${nLat.toFixed(5)},${eLon.toFixed(5)})`;
const feats = await cached('feats-survey.json', () => overpass(`[out:json][timeout:120];(way["natural"]${bb};way["landuse"]${bb};way["waterway"]${bb};way["highway"]${bb};way["building"]${bb};way["barrier"]${bb};way["man_made"]${bb};node["man_made"]${bb};node["natural"]${bb};way["aeroway"]${bb};relation["natural"]${bb};);out geom tags;`));
const line = (g) => g.flatMap((p) => X(p.lat, p.lon).map(Math.round));
const pick = (test) => feats.filter((e) => e.type === 'way' && e.geometry && test(e.tags || {})).map((e) => line(e.geometry));
const rel = (test) => feats.filter((e) => e.type === 'relation' && test(e.tags || {})).flatMap((e) => (e.members || []).filter((m) => m.geometry && m.role !== 'inner').map((m) => line(m.geometry)));
const map = {
  coast: pick((t) => t.natural === 'coastline'),
  cliff: pick((t) => t.natural === 'cliff'),
  bush: [...pick((t) => t.natural === 'wood' || t.landuse === 'forest'), ...rel((t) => t.natural === 'wood')],
  scrub: [...pick((t) => t.natural === 'scrub'), ...rel((t) => t.natural === 'scrub')],
  beach: pick((t) => t.natural === 'beach' || t.natural === 'sand' || t.natural === 'shingle'),
  rock: pick((t) => t.natural === 'bare_rock' || t.natural === 'reef' || t.natural === 'shoal'),
  stream: pick((t) => !!t.waterway),
  track: pick((t) => !!t.highway),
  building: pick((t) => !!t.building),
};

// ------------------------------------------------------------------ the far country, from the drive's 300 m grid
const stages = JSON.parse(fs.readFileSync('src/drive/stages.json', 'utf8'));
const reg = stages.region, rh = new Int16Array(new Uint8Array(Buffer.from(reg.h, 'base64')).buffer);
const [dox, doz] = X(stages.origin[0], stages.origin[1]); // the drive's origin (Wairoa's lighthouse) in this frame
const FN = 128, FS = 300, FX0 = Math.round(-FN * FS * 0.55), FZ0 = Math.round(-FN * FS * 0.78); // 38 km square, the tip towards its south
const far = new Int16Array(FN * FN);
for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) {
  const u = (FX0 + i * FS - dox - reg.x0) / reg.step, v = (FZ0 + j * FS - doz - reg.z0) / reg.step, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv;
  const at = (a, b) => (a < 0 || b < 0 || a >= reg.nx || b >= reg.nz ? -32768 : rh[b * reg.nx + a]);
  const c = [at(iu, iv), at(iu + 1, iv), at(iu, iv + 1), at(iu + 1, iv + 1)].map((h) => (h === -32768 ? 0 : h));
  far[j * FN + i] = Math.round((c[0] * (1 - fu) + c[1] * fu) * (1 - fv) + (c[2] * (1 - fu) + c[3] * fu) * fv);
}
const b64 = (a) => Buffer.from(a.buffer).toString('base64');
const h = new Int16Array(N * N); dem.el.forEach((e, k) => (h[k] = Math.round((e ?? 0) * 10)));
const out = {
  credit: 'Coastline, cliffs, bush, streams and tracks: © OpenStreetMap contributors (ODbL, openstreetmap.org/copyright). Ground: sourced from the LINZ Data Service (NZ 8 m DEM, 2012) and licensed for reuse under CC BY 4.0, via OpenTopoData.',
  pad: PAD, x0: X0, z0: Z0, step: STEP, n: N, h: b64(h),          // heights in decimetres, row by row from the north-west corner
  far: { x0: FX0, z0: FZ0, step: FS, n: FN, h: b64(far) },          // the same, coarser and wider (the drive's units: decimetres)
  map,
};
fs.writeFileSync(OUT, JSON.stringify(out));
const land = dem.el.filter((e) => e > 0.5).length;
console.log(`${OUT}: ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB · ${N}×${N} at ${STEP} m from (${X0}, ${Z0}) · ${(land / (N * N) * 100).toFixed(0)}% land, highest ${Math.max(...dem.el).toFixed(0)} m · coast ${map.coast.length} ways, cliffs ${map.cliff.length}, bush ${map.bush.length}, scrub ${map.scrub.length}, streams ${map.stream.length}, tracks ${map.track.length}, buildings ${map.building.length}`);

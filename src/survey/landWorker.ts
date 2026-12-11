// Lays out a land (land.ts, buildLand) off the page's own thread, so what the page shows while the open ride loads keeps
// moving (scenes/surveyLoad.ts). It is handed the raw data and the places to keep clear, and hands back the land, its tables
// moved rather than copied.
import { buildLand, type Raw, type Clear } from './land';

const me = self as unknown as { onmessage: (e: MessageEvent<{ raw: Raw; clear: Clear[] }>) => void; postMessage(m: unknown, t: Transferable[]): void };
me.onmessage = (e) => {
  const L = buildLand(e.data.raw, e.data.clear), bufs = new Set<ArrayBuffer>();
  for (const v of Object.values(L)) if (ArrayBuffer.isView(v)) bufs.add(v.buffer as ArrayBuffer);
  me.postMessage(L, [...bufs]);
};

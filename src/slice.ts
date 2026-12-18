// Long work cut into pieces: a generator that yields between them, run either to its end at once or a few milliseconds a frame.
// No Phaser here: the sims run it in Node.
/** Work cut into pieces (a generator that yields between them) run to its end at once: for where nothing waits on the screen (the sims, a fallback). */
export function runAll<T>(g: Generator<unknown, T>): T { for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The same work, a few milliseconds of it a frame, so what is on the screen (a loading card) keeps moving. In a tab that is
 *  not shown, where frames do not come, it goes on every 50 ms. */
export async function runSliced<T>(g: Generator<unknown, T>, ms = 9): Promise<T> {
  let t = performance.now();
  for (;;) {
    const r = g.next(); if (r.done) return r.value;
    if (performance.now() - t > ms) { await new Promise<void>((ok) => { const id = setTimeout(ok, 50); requestAnimationFrame(() => { clearTimeout(id); ok(); }); }); t = performance.now(); }
  }
}

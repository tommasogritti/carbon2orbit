/**
 * The on-screen pad on a touch screen (index.html `#touch`): a D-pad on the left, and A, B (and C) on the right.
 *
 * Each side is one touch area, not a row of separate buttons, because a finger on iOS stays with the element it first
 * touched: with one button per arrow, rolling the thumb from ◀ onto ▲ did nothing until it was lifted. Here the area
 * follows each finger and works out what is under it, so the thumb can slide between directions (diagonals included)
 * and roll from B onto A, and a finger between two action buttons holds both.
 *
 * A scene shows only the keys it reads (TOUCH_KEYS), so a level played with ◀ ▶ and A has nothing else in the way.
 */
export type Key = 'left' | 'right' | 'up' | 'down' | 'a' | 'b' | 'c';
type Pad = Record<Key, boolean>;

const DIRS = ['left', 'right', 'up', 'down'] as const;
const ALL: Key[] = ['left', 'right', 'up', 'down', 'a', 'b'];
/**
 * The keys each scene reads with held() and just(), by its scene key. A scene not listed gets ◀ ▶ ▲ ▼, B and A.
 * In developer mode core.ts warns in the console when a scene reads a key its list leaves out.
 * A scene may show fewer than it reads: its own `touchKeys()` gives the buttons to show (Platform drops ▲, a second
 * jump key that a thumb running sideways pressed by mistake), and `touchStick = true` makes the D-pad a stick (Survey).
 */
export const TOUCH_KEYS: Record<string, Key[]> = {
  Title: ['a', 'b'],
  Hotfire: ['a'],
  OrbitRaise: ['a'],
  OrbitOps: ['a', 'b'],
  Sprint: ['left', 'right', 'a'],
  Splashdown: ['left', 'right', 'a'],
  DualCount: ['left', 'right', 'down'],
  CountdownRace: ['up', 'down', 'a', 'b'],
  Catch: ['left', 'right', 'up', 'down'],
  Heli: ['left', 'right', 'up', 'down'],
  Cruise: ['left', 'right', 'up', 'down', 'a'],
  Descent: ['left', 'right', 'up', 'down', 'a'],
  Platform: ['left', 'right', 'up', 'a', 'b'],
  XmasCall: ['a', 'b'],
  Sandbar: ['left', 'right', 'up', 'a', 'b'],
  Ride: ['left', 'right', 'up', 'a'],
  Survey: ['left', 'right', 'up', 'down', 'a', 'b', 'c'],
  Floor: ['left', 'right', 'up', 'down', 'a'],
  Hover: ['left', 'right', 'up', 'down', 'a', 'b', 'c'],
};
export const touchKeys = (scene: string): Key[] => TOUCH_KEYS[scene] || ALL;

/** A finger this close to the D-pad's centre (as a share of its radius) presses nothing. */
const DEAD = 0.18;
/** As a stick, a finger this far from the centre line (in radii) presses that axis's arrow. */
const STICK_DEAD = 0.2;
/** tan 67.5°: a finger within 67.5° of an arrow's line presses it, so the diagonals between two arrows press both. */
const SLOPE = Math.tan((67.5 * Math.PI) / 180);

export function initTouch(pad: Pad, latch: Pad) {
  const root = document.getElementById('touch');
  if (!root) return { show: (_: Key[], __?: boolean) => {}, release: () => {}, stick: () => null as { x: number; y: number } | null };
  const dpad = root.querySelector<HTMLElement>('#dpad')!, acts = root.querySelector<HTMLElement>('#acts')!;
  const arms = new Map<Key, HTMLElement>(), btns = new Map<Key, HTMLElement>();
  dpad.querySelectorAll<HTMLElement>('[data-k]').forEach((e) => arms.set(e.dataset.k as Key, e));
  acts.querySelectorAll<HTMLElement>('[data-k]').forEach((e) => btns.set(e.dataset.k as Key, e));
  let shown = new Set<Key>(ALL);
  const mine: Pad = { left: false, right: false, up: false, down: false, a: false, b: false, c: false };   // what the fingers hold, apart from the keyboard

  const set = (k: Key, on: boolean) => {
    if (mine[k] === on) return;
    mine[k] = on; pad[k] = on; if (on) latch[k] = true;   // latch: a tap shorter than a game step still counts
    (arms.get(k) || btns.get(k))?.classList.toggle('on', on);
  };

  /** One touch area: the fingers on it, and how a finger's place turns into keys. */
  function area(el: HTMLElement, keys: readonly Key[], under: (x: number, y: number, r: DOMRect) => Key[]) {
    const fingers = new Map<number, [number, number]>();
    const update = () => {
      const r = el.getBoundingClientRect(), on = new Set<Key>();
      for (const [x, y] of fingers.values()) for (const k of under(x, y, r)) if (shown.has(k)) on.add(k);
      for (const k of keys) set(k, on.has(k));
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      fingers.set(e.pointerId, [e.clientX, e.clientY]); update();
    });
    el.addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) { fingers.set(e.pointerId, [e.clientX, e.clientY]); update(); } });
    const lift = (e: PointerEvent) => { if (fingers.delete(e.pointerId)) update(); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(ev, lift);
    // iOS: no long-press callout, text selection, double-tap zoom or page scroll from a finger on the pad
    el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    return { drop: () => { fingers.clear(); update(); }, fingers };
  }

  /** Where a finger is on the D-pad, from its centre, in radii (x to the right, y down). */
  const offset = (x: number, y: number, r: DOMRect) => { const R = r.width / 2; return [(x - r.left - R) / R, (y - r.top - r.height / 2) / R]; };
  let stickMode = false;
  const dp = area(dpad, DIRS, (x, y, r) => {
    const [dx, dy] = offset(x, y, r);
    // As a stick (stickMode, for a ride) the two axes are apart: the top half is throttle wherever the thumb is across,
    // so steering never lets go of it, and the middle band is steering alone.
    if (stickMode) { const out: Key[] = []; if (Math.abs(dx) > STICK_DEAD) out.push(dx < 0 ? 'left' : 'right'); if (dy < -STICK_DEAD) out.push('up'); else if (dy > STICK_DEAD * 1.4) out.push('down'); return out; }
    if (Math.hypot(dx, dy) < DEAD) return [];
    const h = shown.has('up') || shown.has('down'), w = shown.has('left') || shown.has('right'), out: Key[] = [];
    // With only one axis in use, the whole of each half of the pad is that arrow.
    if (Math.abs(dx) > DEAD * 0.6 && (!h || Math.abs(dx) * SLOPE > Math.abs(dy))) out.push(dx < 0 ? 'left' : 'right');
    if (Math.abs(dy) > DEAD * 0.6 && (!w || Math.abs(dy) * SLOPE > Math.abs(dx))) out.push(dy < 0 ? 'up' : 'down');
    return out;
  });
  const ac = area(acts, ['a', 'b', 'c'], (x, y) => {
    // A button is pressed by a finger on it or just past its rim; between two buttons both rims reach, so both are held.
    // A finger elsewhere on the area takes the nearest button, so a thumb that lands a little off still counts.
    let best: Key | undefined, bestD = Infinity; const out: Key[] = [];
    for (const [k, b] of btns) {
      if (!shown.has(k)) continue;
      const q = b.getBoundingClientRect(), R = q.width / 2, d = Math.hypot(x - q.left - R, y - q.top - q.height / 2) / R;
      if (d < 1.25) out.push(k);
      if (d < bestD) { bestD = d; best = k; }
    }
    return out.length ? out : best && bestD < 1.9 ? [best] : [];
  });

  const release = () => { dp.drop(); ac.drop(); };
  /** The D-pad's first finger, from the centre in radii, each axis clamped to ±1; null with no finger on it. */
  const stick = (): { x: number; y: number } | null => {
    const f = dp.fingers.values().next(); if (f.done) return null;
    const [dx, dy] = offset(f.value[0], f.value[1], dpad.getBoundingClientRect());
    return { x: Math.max(-1, Math.min(1, dx)), y: Math.max(-1, Math.min(1, dy)) };
  };
  /** Show the keys a scene reads, and let go of any that go away; `asStick` makes the D-pad a stick (see above). */
  const show = (keys: Key[], asStick = false) => {
    const next = new Set(keys);
    if (asStick !== stickMode) { stickMode = asStick; dpad.classList.toggle('stick', asStick); }
    if ([...next].every((k) => shown.has(k)) && next.size === shown.size) return;
    shown = next;
    for (const k of Object.keys(mine) as Key[]) if (!next.has(k)) set(k, false);
    for (const [k, e] of [...arms, ...btns]) e.hidden = !next.has(k);
    const dirs = DIRS.filter((k) => next.has(k));
    dpad.hidden = !dirs.length;
    dpad.classList.toggle('row', dirs.every((k) => k === 'left' || k === 'right'));   // ◀ ▶ alone: a wide pill
    dpad.classList.toggle('col', dirs.every((k) => k === 'up' || k === 'down'));      // ▲ ▼ alone: a tall one
    acts.hidden = !['a', 'b', 'c'].some((k) => next.has(k as Key));
    acts.dataset.n = String(['a', 'b', 'c'].filter((k) => next.has(k as Key)).length);
  };
  return { show, release, stick };
}

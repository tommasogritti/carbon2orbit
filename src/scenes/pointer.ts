import Phaser from 'phaser';
import { D } from '../art';
import type { Tip } from './pen';

/**
 * A mouse, a trackpad, a finger or a pencil on a surface where the player draws or cuts (the whiteboard's marker, the
 * napkin's pen, the hat's scissors), alongside the arrows and Space. One path for all of them: Pointer Events on the game's
 * canvas. Whichever moved last drives the tool: an arrow hands it to the keys (`keys`), and the pointer takes it back the
 * moment it moves or presses. The pointer's place is in the scene's units (the canvas through the letterbox and the
 * scene's fixed camera, `cam()` in core.ts: everything these scenes draw is laid out in those units, the XG whiteboard's
 * ink included, which lies exactly on the 3D board).
 *
 * Fair either way: the tool is not put where the pointer is. It is steered towards it (`aim`) through the same smoothing
 * and top speed as the arrows (pen.ts `steerTip`), so ink, faults and accuracy are judged as they are for the keys.
 * The left button, a finger or the pencil in contact is Space held (`down`); a press is also Space pressed (`tap`).
 *
 * Made for the phase that draws or cuts, and let go when it ends (`destroy`, or the scene's shutdown): only then does the
 * canvas take `touch-action: none` and lose the long-press callout and text selection, so the page does not scroll, zoom or
 * rubber-band under a finger, and every other phase and the map leave the pointer alone. Only the first finger counts; a
 * second is ignored. The on-screen arrows and A/B (core.ts, `#touch`) are buttons over the canvas, so a finger on them never
 * reaches it, and a finger on the drawing never presses them.
 */
export class PointerTool {
  /** Where the pointer is, in the scene's units. */ x = 0; y = 0;
  /** Pressed: the left button, or a finger or pencil touching. */ down = false;
  /** The pointer moved or pressed after the arrows did: it drives the tool. */ on = false;
  private id = -1; private pressed = false; private gone = false; private saved: [string, string][] = [];
  private readonly cv: HTMLCanvasElement;
  constructor(private sc: Phaser.Scene) {
    const cv = (this.cv = sc.game.canvas), st = cv.style as CSSStyleDeclaration & Record<string, string>;
    for (const [k, v] of [['touchAction', 'none'], ['userSelect', 'none'], ['webkitUserSelect', 'none'], ['webkitTouchCallout', 'none']] as [string, string][]) { this.saved.push([k, st[k] ?? '']); st[k] = v; }
    cv.addEventListener('pointerdown', this.press); window.addEventListener('pointermove', this.move); window.addEventListener('pointerup', this.lift); window.addEventListener('pointercancel', this.lift);
    cv.addEventListener('contextmenu', this.menu);
    sc.events.once('shutdown', () => this.destroy()); sc.events.once('destroy', () => this.destroy());
  }
  private at(e: PointerEvent) { const s = this.sc.scale; this.x = s.transformX(e.pageX) / D; this.y = s.transformY(e.pageY) / D; }
  private press = (e: PointerEvent) => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || (this.id !== -1 && e.pointerId !== this.id)) return; // the first finger only, the left button only
    this.id = e.pointerId; this.at(e); this.down = this.on = this.pressed = true;
    e.preventDefault(); // no synthetic mouse events after a touch, no text selection, no focus change
    try { this.cv.setPointerCapture(e.pointerId); } catch { /* not every browser captures every pointer */ }
  };
  private move = (e: PointerEvent) => {
    if (this.id !== -1 ? e.pointerId !== this.id : !e.isPrimary || e.pointerType === 'touch') return; // a finger counts only while touching; a mouse or pencil also hovering
    if (this.id === -1 && e.target !== this.cv) return; // hovering over the page's buttons is not aiming
    this.at(e); this.on = true;
  };
  private lift = (e: PointerEvent) => { if (e.pointerId !== this.id) return; this.id = -1; this.down = false; };
  private menu = (e: Event) => e.preventDefault(); // a right click or a long press on the drawing opens no menu
  /** The arrows this step: any of them hands the tool to the keys until the pointer moves again. */
  keys(ix: number, iy: number) { if (ix || iy) this.on = false; }
  /** A press since the last call: Space pressed. */
  tap() { const t = this.pressed; this.pressed = false; return t; }
  /** The arrows that steer a tip at `speed` units a second towards the pointer, slowing as it gets there (for `steerTip`). */
  aim(m: Tip, speed: number): [number, number] {
    const dx = this.x - m.x, dy = this.y - m.y, d = Math.hypot(dx, dy); if (d < 0.05) return [0, 0];
    const k = Math.min(1, (d * 6) / speed) / d; return [dx * k, dy * k];
  }
  destroy() {
    if (this.gone) return; this.gone = true; this.down = this.on = false;
    const cv = this.cv, st = cv.style as CSSStyleDeclaration & Record<string, string>; for (const [k, v] of this.saved) st[k] = v;
    cv.removeEventListener('pointerdown', this.press); window.removeEventListener('pointermove', this.move); window.removeEventListener('pointerup', this.lift); window.removeEventListener('pointercancel', this.lift);
    cv.removeEventListener('contextmenu', this.menu);
  }
}

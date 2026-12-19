import Phaser from 'phaser';
import { snowfall } from '../xmas';
import { sleighTexture } from '../xmasOrbit';
import { W, H, T, just, img, cam, hotkeys, overlayOpen, free, save, xgOn, TOUCH_SCREEN } from '../core';
import { freePlay, openLevel } from './Map';
import { SEASONAL, inSeason, LevelDef } from '../content';
import { receiveGift, Gift } from '../gift';
import { S } from '../art';
import { music, stopLoops, snd } from '../audio';
import { VERSION, SEASON } from '../version';
import { tally, showBoard } from '../leaderboard';
import { showCredits } from '../contributors';
import { hifi, HiFi } from '../hifi';
import { LOOKS } from '../hifiLooks';
import { Title3D } from './title3d';

/** The holiday special that Start opens: the one in season, until it has been finished. Free play goes to the regular game at any time. */
const holidayStart = (): LevelDef | undefined => (free.on ? undefined : SEASONAL.find((d) => inSeason(d) && !save.done[d.id]));

/** The title screen: the whole canvas, an Electron climbing past the Earth's limb, and the way in. In XG the climb is drawn in 3D under the words (title3d.ts), coming up over the stars once the renderer is ready. */
export class TitleScene extends Phaser.Scene {
  rocket?: Phaser.GameObjects.Container; flame?: Phaser.GameObjects.Particles.ParticleEmitter; smoke?: Phaser.GameObjects.Particles.ParticleEmitter; t = 0; leaving = false; hf?: HiFi; x3?: Title3D;
  /** In SD and HD, the rocket's body, and what the hi-fi look redraws or lights (world()). */
  body?: Phaser.GameObjects.Image; tags?: Record<string, Phaser.GameObjects.GameObject>;
  /** In XG, what stands in for the 3D picture until it is up (night()). */
  wait?: Phaser.GameObjects.Image[];
  constructor() { super('Title'); }
  create(data?: { gift?: Gift }) {
    cam(this); this.t = 0; this.leaving = false;
    this.hf = this.rocket = this.flame = this.smoke = this.body = this.tags = this.wait = undefined; // Phaser keeps the scene between starts: nothing of the last picture (G from HD to XG) may be left
    stopLoops(); music.play(SEASONAL.some((d) => inSeason(d)) ? 'xmas' : 'map'); // in December, Jingle Bells
    this.x3 = xgOn() && !Title3D.broken ? this.make3d() : undefined;
    if (!this.x3) this.world(); else { this.night(); this.star(); }
    this.words();
    if (data?.gift) receiveGift(this, data.gift);
  }
  /** The 3D title, or nothing if the renderer cannot start here (then the title is the HD one). */
  make3d() { try { return new Title3D(this, (ms) => this.dawn(ms)); } catch (e) { console.error(e); return undefined; } }
  /**
   * In XG, while the 3D picture is not up yet (its programs compile: title3d.ts): the stars, over the night the picture
   * comes up from. Nothing here costs a moment to make, so the words are there from the start.
   */
  night() {
    const stars = img(this, 0, 0, 'stars').setOrigin(0).setAlpha(0.9);
    this.tweens.add({ targets: stars, alpha: 0.65, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.wait = [stars];
  }
  /** The 3D picture is coming up under the words, over ms: the night that stood in for it goes. */
  dawn(ms: number) {
    const w = this.wait; this.wait = undefined; if (!w) return;
    for (const o of w) { this.tweens.killTweensOf(o); this.tweens.add({ targets: o, alpha: 0, duration: ms, ease: 'Sine.easeInOut', onComplete: () => o.destroy() }); }
  }
  /** The picture, in SD and HD: space, the Earth's limb, the Humanity Star and the rocket. */
  world() {
    const hf = (this.hf = hifi(this, LOOKS.title)), K = (k: string) => (hf ? hf.key(k) : k); // the hi-fi look (looks/title.ts) redraws space and lights the rocket
    const sky = img(this, 0, 0, K('sky_night')).setOrigin(0);
    const stars = img(this, 0, 0, K('stars')).setOrigin(0);
    this.tweens.add({ targets: stars, alpha: 0.72, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // a soft glow behind the name, and the Earth's limb along the bottom
    img(this, W / 2 + 6, 62, 'puff').setScale(S * 22, S * 9).setTint(0x3f7fd0).setAlpha(0.3).setBlendMode('ADD');
    const earth = img(this, W / 2, 118, K('earthlimb')).setOrigin(0.5, 0);
    this.tweens.add({ targets: earth, x: W / 2 - 14, duration: 30000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const hs = this.star();
    // an Electron on its way up: smoke trail, flame, and a rim of light so the carbon black reads against the night
    this.smoke = this.add.particles(0, 0, 'puff', { speed: { min: 6, max: 20 }, angle: { min: 96, max: 132 }, lifespan: { min: 2200, max: 3800 }, scale: { start: S * 0.7, end: S * 4.2 }, alpha: { start: 0.34, end: 0 }, tint: 0xb8c6e6, frequency: 26 });
    this.flame = this.add.particles(0, 0, 'puff', { speed: { min: 60, max: 120 }, angle: { min: 108, max: 120 }, lifespan: { min: 260, max: 520 }, scale: { start: S * 0.85, end: S * 0.15 }, color: [0xffffff, 0xfff0b0, 0xffb347, 0xff5a1f, 0x7a2408], alpha: { start: 1, end: 0 }, blendMode: 'ADD', frequency: 8, quantity: 2 });
    const rim = img(this, 0, -40, 'puff').setScale(S * 2.6, S * 6).setTint(0x7fb4ff).setAlpha(0.32).setBlendMode('ADD');
    const body = img(this, 0, 0, 'electron_full').setOrigin(0.5, 1);
    this.rocket = this.add.container(0, 0, [rim, body]).setRotation(24 * Math.PI / 180);
    this.fly();
    this.body = body; this.tags = { sky, stars, earth, star: hs, smoke: this.smoke, flame: this.flame, rocket: this.rocket };
  }
  /** The Humanity Star, flashing across the top, over either picture. */
  star() {
    const hs = img(this, -12, 26, 'puff').setScale(S * 0.5).setBlendMode('ADD');
    this.tweens.add({ targets: hs, x: W + 12, y: 12, duration: 11000, repeat: -1, repeatDelay: 5000 });
    this.tweens.add({ targets: hs, alpha: 0.1, duration: 280, yoyo: true, repeat: -1 });
    return hs;
  }
  /** The words and marks, over whichever picture: in hi-fi they go to the HUD camera. */
  words() {
    const hf = this.hf, worldN = this.children.length;
    // the name
    T(this, W / 2, 30, 'AN UNOFFICIAL ROCKET LAB FAN GAME', '#ffe98a', 6, '700').setOrigin(0.5).setLetterSpacing(1.6).setShadow(0, 1, '#000000', 4);
    const name = T(this, W / 2, 55, 'CARBON TO ORBIT', '#ffffff', 31, '700').setOrigin(0.5).setLetterSpacing(1).setShadow(0, 2, '#020409', 10);
    const grad = name.context.createLinearGradient(0, 0, 0, name.height);
    grad.addColorStop(0.15, '#ffffff'); grad.addColorStop(0.6, '#ffe98a'); grad.addColorStop(1, '#ff8a3c');
    name.setFill(grad as unknown as string);
    name.setAlpha(0).setScale(1.06); this.tweens.add({ targets: name, alpha: 1, scale: 1, duration: 900, ease: 'Cubic.easeOut' });
    const arc = this.add.graphics(); const AR = 520, a0 = -Math.PI / 2 - 0.2, a1 = -Math.PI / 2 + 0.2; arc.lineStyle(0.7, 0xffe98a, 0.85).beginPath().arc(W / 2, 73 + AR, AR, a0, a1).strokePath(); arc.fillStyle(0xffffff).fillCircle(W / 2 + AR * Math.cos(a1), 73 + AR + AR * Math.sin(a1), 1.5);
    T(this, W / 2, 92, 'The story of Rocket Lab, one level at a time', '#ffffff', 8.6, '600').setOrigin(0.5).setShadow(0, 1, '#000000', 4);
    T(this, W / 2, 102.5, 'From a rocket bike in a Dunedin workshop to the hundredth Electron, and on to Neutron', '#b8c6e6', 5.4).setOrigin(0.5).setShadow(0, 1, '#000000', 3);
    // what is inside
    const kinds: [string, string][] = [['n_platform', 'PLATFORM'], ['n_launch', 'LAUNCH CONTROL'], ['n_minigame', 'MINI-GAMES'], ['n_card', 'STORY']];
    let x = 62;
    for (const [key, label] of kinds) { img(this, x, 117, key).setScale(S * 0.8); const l = T(this, x + 8, 117, label, '#dfe6f7', 5.2, '700').setOrigin(0, 0.5).setShadow(0, 1, '#000000', 3); x += 8 + l.width + 12; }
    // the way in
    const t = tally(), first = holidayStart(), press = TOUCH_SCREEN ? 'TAP' : 'PRESS ENTER';
    const go = T(this, W / 2, 139, first ? `${press} TO START CHRISTMAS` : t.levels ? `${press} TO CONTINUE` : `${press} TO START`, '#ffffff', 11.5, '700').setOrigin(0.5).setLetterSpacing(0.6).setShadow(0, 1, '#000000', 5);
    this.tweens.add({ targets: go, alpha: 0.25, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    T(this, W / 2, 151, first ? `Holiday special: ${first.title}` : t.levels ? `${t.levels} of ${t.of} levels played · ${t.score.toLocaleString('en-NZ')} points` : `${t.of} levels across thirty years`, '#ffe98a', 6).setOrigin(0.5).setShadow(0, 1, '#000000', 3);
    T(this, 6, H - 5, `v${VERSION} · season ${SEASON}`, '#8fa3c8', 4.8, '700').setOrigin(0, 1).setShadow(0, 1, '#000000', 3);
    T(this, W / 2, H - 5, 'H controls   L leaderboard   C credits   F full screen   M sound', '#b8c6e6', 4.8, '700').setOrigin(0.5, 1).setShadow(0, 1, '#000000', 3);
    T(this, W - 6, H - 5, 'Not affiliated with Rocket Lab', '#8fa3c8', 4.8, '700').setOrigin(1, 1).setShadow(0, 1, '#000000', 3);
    // in its month, a holiday special is what Start opens until it is finished; this line is then the way to the regular game, and afterwards the way back to the special
    const special = SEASONAL.find((d) => inSeason(d));
    if (special) {
      snowfall(this, 50, 20);
      const open = () => { if (!overlayOpen()) { snd.select(); openLevel(this, special); } };
      const s = T(this, W / 2, 162, first ? `REGULAR GAME: FREE PLAY · ${TOUCH_SCREEN ? 'TAP HERE' : 'PRESS P'}` : `HOLIDAY SPECIAL: ${special.title.toUpperCase()} · ${TOUCH_SCREEN ? 'TAP HERE' : 'PRESS X'}`, '#ffd36a', 6.2, '700').setOrigin(0.5).setLetterSpacing(0.6).setShadow(0, 1, '#000000', 4);
      s.setInteractive({ hitArea: new Phaser.Geom.Rectangle(-s.height, -s.height, s.width + 2 * s.height, 3 * s.height), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true }); // a thumb needs more than the line's own height
      s.on('pointerdown', first ? () => freePlay(this.game) : open);
      this.tweens.add({ targets: s, scale: 1.05, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      hotkeys.KeyX = open;
      // how long until Christmas, by the player's own calendar
      const day = new Date().getDate(), left = 25 - day;
      T(this, W / 2, 20, left > 1 ? `${left} SLEEPS TO CHRISTMAS` : left === 1 ? '1 SLEEP TO CHRISTMAS' : left === 0 ? 'MERRY CHRISTMAS!' : 'STILL CHRISTMAS UNTIL THE 31ST', left === 0 ? '#ffd36a' : '#ff8a8a', 5.4, '700').setOrigin(0.5).setLetterSpacing(0.6).setShadow(0, 1, '#000000', 3);
      // and Father Christmas crosses the top of the sky now and then, clear of the lines that say what the game is
      const fc = this.add.image(-160, -14, sleighTexture(this)).setOrigin(0).setScale(0.32).setDepth(2);
      this.tweens.add({ targets: fc, x: { from: -160, to: W + 20 }, y: { from: -14, to: -16 }, duration: 14000, repeat: -1, repeatDelay: 9000, delay: 2500, onRepeat: () => snd.sleigh(), onStart: () => snd.sleigh() });
    }
    hotkeys.KeyL = () => showBoard();
    hotkeys.KeyC = () => showCredits(this.game);
    hotkeys.KeyP = () => freePlay(this.game);
    this.events.once('shutdown', () => { hotkeys.KeyL = undefined; hotkeys.KeyC = undefined; hotkeys.KeyP = undefined; hotkeys.KeyX = undefined; });
    this.input.on('pointerdown', (_p: unknown, over: unknown[]) => { if (!over.length) this.start(); }); // a click on the holiday line opens that instead
    if (hf) { hf.shade(this.body!, 4, 2); hf.tag(this.tags!); hf.set({ x: this.rocket!.x, y: this.rocket!.y, on: 0 }); hf.ready({ hud: this.children.list.slice(worldN) }); }
  }
  /** One climb, bottom-left to top-right, then again after a pause. */
  fly() {
    if (!this.rocket) return;
    this.rocket.setPosition(20, H + 86).setAlpha(1);
    this.tweens.add({ targets: this.rocket, x: 152, y: -30, duration: 15000, ease: 'Quad.easeIn', onComplete: () => this.time.delayedCall(3500, () => this.fly()) });
  }
  help() { return { title: 'Title screen', rows: [['Enter', holidayStart() ? 'Play the holiday special. Once it is finished, this starts the regular game' : 'Start, or carry on where you left off'], ['P', 'Free play: pick any level from a list. Nothing is scored'], ['L', 'Your score and the leaderboard'], ['C', 'Who made the game, and its source'], ['F', 'Full screen on or off']] as [string, string][] }; }
  start() {
    if (this.leaving || overlayOpen()) return;
    const first = holidayStart();
    if (first) { snd.select(); return openLevel(this, first); }
    this.leaving = true; snd.select();
    for (const c of this.cameras.cameras) c.fadeOut(350, 5, 6, 12); // the HUD camera too, when the hi-fi layer has made one
    this.time.delayedCall(360, () => this.scene.start('Map', free.on ? { title: false, pick: true } : { title: tally().levels === 0 }));
  }
  update() {
    const r = this.rocket;
    if (r && this.flame && this.smoke) { const on = r.y > -20 && r.y < H + 70; this.flame.setPosition(r.x, r.y); this.smoke.setPosition(r.x, r.y); this.flame.emitting = on; this.smoke.emitting = on; this.hf?.set({ x: r.x, y: r.y, on: on ? 1 : 0 }); }
    if (just('a') || just('b')) this.start();
  }
}

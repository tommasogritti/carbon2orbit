import Phaser from 'phaser';
import { W, H, T, just, save, persist, DEV, free, setFree, showCard, closeCard, overlayOpen, toast, srcLinks, watchLink, patchImg, cardPhoto, KIND_LABEL, SCENE_FOR, img, panel, hero, hotkeys, xgOn, gfxMode } from '../core';
import { D, S, MAPW, MAPH, BUSTS, DIAGRAMS } from '../art';
import { LEVELS, BONUS, PEOPLE, SEASONAL, CHARACTERS, LevelDef, eggsIn, inSeason } from '../content';
import { sleighTexture } from '../xmasOrbit';
import { snd, music, stopLoops } from '../audio';
import { tally, showBoard } from '../leaderboard';
import { count } from '../stats';
import { showCredits } from '../contributors';
import { hifi, HiFi } from '../hifi';
import { LOOKS } from '../hifiLooks';
import { can3d } from '../gfx3d/engine';
import { tiers, tierNames } from '../gfxTiers';
import { Map3D, Painter, Still, map3dReady, prepare3d, cover, foldIn } from './map3d';

const ZOOM = 2.5; // the map is shown wider than gameplay scenes so the geography reads at a glance
/** How far below the marker the flat map's camera looks (it follows the marker), in map units. */
const FOLLOW = 26;
/** Only announced things are locked. A chapter that is still unfolding (in-progress) can be played up to where the story has got to. */
const playable = (d: LevelDef) => d.status !== 'announced';
/** A node is open when every earlier flown node is done (Super Mario World style linear path). */
export const isOpen = (i: number) => DEV || free.on || LEVELS.slice(0, i).every((d) => !playable(d) || save.done[d.id]);
/** Secret nodes appear once their blueprint has been found. */
const found = () => BONUS.filter((b) => DEV || free.on || save.unlocks[b.id]);
/** People stand beside the path once you have reached the node they branch from. */
const folk = () => PEOPLE.filter((p) => isOpen(LEVELS.findIndex((l) => l.id === p.parent)));
/** Holiday specials hang off their node in their month, once that node is open (developer mode: always). Never scored. */
const festive = () => SEASONAL.filter((d) => isOpen(LEVELS.findIndex((l) => l.id === d.parent)) && (DEV || inSeason(d)));
const isFestive = (d: LevelDef) => SEASONAL.includes(d);
const branches = () => [...found(), ...folk(), ...festive()];
const nodes = () => [...LEVELS, ...branches()];
const parentOf = (b: LevelDef) => LEVELS.find((l) => l.id === b.parent)!;

export function openLevel(scene: Phaser.Scene, def: LevelDef) {
  const locked = !playable(def);
  const kind = locked ? 'locked' : def.kind;
  const head = `${patchImg(def.id)}<div class="kicker">${free.on ? '<span class="badge k-free">FREE PLAY</span>' : ''}${isFestive(def) ? '<span class="badge k-holiday">HOLIDAY SPECIAL</span>' : ''}<span class="badge k-${kind}">${locked ? 'COMING ' + def.date.toUpperCase() : KIND_LABEL[def.kind]}</span>${def.status === 'in-progress' ? '<span class="badge k-locked">STORY STILL UNFOLDING</span>' : ''}${def.date} · ${def.place}</div><h1>${def.title}</h1><p>${def.intro}</p><p class="fact"><b>Did you know?</b> ${def.fact}</p>`;
  const back = scene.scene.key !== 'Title' ? { label: 'Back to map', fn: () => {}, alt: true } // a holiday special opened from the title screen: the regular game is one button away
    : save.done[def.id] || free.on ? { label: 'Back', fn: () => {}, alt: true } : { label: 'Regular game (free play)', fn: () => freePlay(scene.game), alt: true };
  if (def.kind === 'person') { // meeting someone: facts and a picture, never invented speech
    const pic = def.photo || (def.portrait !== undefined ? { file: '', page: '', src: BUSTS[def.portrait], caption: def.title + ', as drawn in the game.', credit: def.portraitCredit || 'Likeness from the photo on Rocket Lab’s team page; no freely licensed photo is available.' } : undefined);
    showCard(head + srcLinks(def.sources), [{ label: 'Good to meet you', fn: () => { if (free.on) return; save.met[def.id] = true; save.done[def.id] = 3; persist(); scene.scene.restart({ title: false }); } }], pic);
    return;
  }
  const diagram = def.diagram ? `<figure class="diagram"><img src="${DIAGRAMS[def.diagram.key]}" alt="${def.kind === 'card' ? 'Drawing for this story' : 'Labelled diagram'}"><figcaption>${def.diagram.caption}</figcaption></figure>` : '';
  if (def.kind === 'card' || locked) {
    showCard(head + diagram + watchLink(def) + srcLinks(def.sources), [{ label: locked ? 'Back to map' : 'Continue', fn: () => { if (!locked && !free.on) { save.done[def.id] = 3; persist(); scene.scene.restart({ title: false }); } } }], cardPhoto(def));
  } else {
    const lead = CHARACTERS.find((c) => c.id === def.hero); // a level played as someone other than Peter says so up front
    const cast = lead ? `<div class="cast"><img class="toon" src="${BUSTS[lead.pre]}" alt="Cartoon of ${lead.name}"><div><b>In this level you play ${lead.name}</b>, ${lead.role}. ${lead.likeness}<br><span class="src">${lead.fictional ? 'A made-up character for the holiday special: nobody real.' : 'Drawn likeness; no freely licensed photo is available.'}</span></div></div>` : '';
    const mate = CHARACTERS.find((c) => c.id === def.params?.buddy && c.id !== 'peter'); // a running mate from the story is introduced too
    const mateCast = mate ? `<div class="cast"><img class="toon" src="${BUSTS[mate.pre]}" alt="Cartoon of ${mate.name}"><div><b>Running mate: ${mate.name}.</b> ${mate.note || mate.role} ${mate.likeness}<br><span class="src">Drawn likeness; no photo is used.</span></div></div>` : '';
    const skip = { label: 'Skip (dev)', alt: true, fn: () => { save.done[def.id] = save.done[def.id] || 1; save.at = def.id; persist(); scene.scene.restart({ title: false }); } };
    // a level told in 3D in XG graphics shows its fallback's controls when the 3D telling will not run (SD, HD, no WebGL2)
    const how = def.params?.walkHow && !(xgOn() && can3d()) ? def.params.walkHow : def.how;
    showCard(head + cast + mateCast + diagram + `<p class="how">How to play: ${how}</p>` + watchLink(def) + srcLinks(def.sources), [{ label: 'Start', fn: () => { if (!DEV) count('start', def.id, { free: free.on, gfx: gfxMode() }); scene.scene.start(SCENE_FOR[def.mechanic!], { def }); } }, back, ...(DEV ? [skip] : [])], cardPhoto(def));
  }
}

/**
 * Free play, from wherever the player is (P, or the footer button): the title screen and the map go to the map with
 * the list open. A level in progress is left alone, since that run may still count.
 */
export function freePlay(game: Phaser.Game) {
  if (overlayOpen()) return;
  const sc = game.scene.getScenes(true)[0] as any;
  if (!sc) return;
  if (sc.def) return toast(free.on ? 'Press Esc for the map, then P to pick another level' : 'Free play starts from the map: finish this level, or press Esc');
  if (sc.scene.key === 'Map') { if (sc.moving) return; if (free.on) return showPicker(sc); }
  setFree(true); snd.select(); toast('Free play: every level open, nothing scored');
  sc.scene.start('Map', { title: false, pick: true });
}

/**
 * When a node happened, as a sortable number: the first year in its date, then month and day when given
 * ('2018-01-21', '2024-08', '1995–2000', 'about 2015', 'no earlier than 2027'). A bare year sorts at the start of it.
 */
export const when = (d: LevelDef) => {
  const m = d.date.match(/(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/);
  return m ? +m[1] * 10000 + +(m[2] || 0) * 100 + +(m[3] || 0) : Infinity;
};
/** How the free-play list is laid out: by kind (story order inside each) or as one timeline. Kept for the session only. */
let pickOrder: 'kind' | 'date' = 'kind';

/** The free-play list: every node on the map, by kind or by date. Picking one moves the marker there and opens its card. */
export function showPicker(scene: MapScene) {
  if (overlayOpen()) return;
  snd.select();
  const year = (d: LevelDef) => d.date.match(/\d{4}/)?.[0] ?? d.date;
  const chip = (d: LevelDef, sub: string) => {
    const locked = !playable(d), seen = save.done[d.id] || save.met[d.id];
    const t = locked ? undefined : tiers(d), gfx = t ? tierNames(t) : [];
    const tags = gfx.length ? `<span class="gfx" title="Graphics: ${gfx.join(', ')}">${gfx.map((g) => `<em class="g-${g.toLowerCase()}">${g}</em>`).join('')}</span>` : '';
    return `<button class="pick" data-id="${d.id}"${locked ? ' disabled' : ''}><i class="k-${locked ? 'locked' : d.kind}"></i><b>${d.title}</b><small><span>${locked ? 'coming ' + d.date : sub}${seen ? ' · ✓' : ''}</span>${tags}</small></button>`;
  };
  const byKind = (): [string, LevelDef[]][] => [
    ['Platform levels', LEVELS.filter((d) => d.kind === 'platform')], ['Launch control', LEVELS.filter((d) => d.kind === 'launch')],
    ['Mini-games', LEVELS.filter((d) => d.kind === 'minigame')], ['Story cards', LEVELS.filter((d) => d.kind === 'card')],
    ['Secrets', BONUS], ['People to meet', PEOPLE], ...(festive().length ? [['Holiday special', festive()] as [string, LevelDef[]]] : []),
  ];
  const byDate = (): [string, LevelDef[]][] => { // one timeline, a heading per year; same-date nodes keep story order
    const all = [...LEVELS, ...BONUS, ...PEOPLE, ...festive()].sort((a, b) => when(a) - when(b)), out: [string, LevelDef[]][] = [];
    for (const d of all) { const y = year(d); if (out.at(-1)?.[0] === y) out.at(-1)![1].push(d); else out.push([y, [d]]); }
    return out;
  };
  const kindName = (d: LevelDef) => (BONUS.includes(d) ? 'secret' : isFestive(d) ? 'holiday special' : KIND_LABEL[d.kind].toLowerCase());
  const list = () => (pickOrder === 'kind' ? byKind() : byDate())
    .map(([name, ds]) => `<h2>${name}</h2><div class="picks">${ds.map((d) => chip(d, pickOrder === 'kind' ? year(d) : kindName(d))).join('')}</div>`).join('');
  const seg = (o: typeof pickOrder, label: string) => `<button class="sort${pickOrder === o ? ' on' : ''}" data-order="${o}" aria-pressed="${pickOrder === o}">${label}</button>`;
  showCard(
    `<div class="kicker"><span class="badge k-free">FREE PLAY</span>NOTHING IS SCORED</div><h1>Pick a level</h1>` +
    `<p>Every level, story card and person is open, in any order. Stars, points and secrets are not kept, and your story save stays as it was. ✓ marks what you have already played. SD, HD and XG are the graphics each level has (G switches them): HD adds light, depth and reflections; XG draws it in 3D.</p>` +
    `<div class="sorts" role="group" aria-label="Sort the list">Sort: ${seg('kind', 'By kind')}${seg('date', 'By date')}</div>` +
    `<div class="picker">${list()}</div>`,
    [{ label: 'Back to the map', fn: () => {} }, { label: 'Leave free play', alt: true, fn: () => { setFree(false); scene.scene.restart({ title: false }); } }],
  );
  const wire = () => document.querySelectorAll<HTMLButtonElement>('#overlay button.pick').forEach((b) => b.addEventListener('click', () => {
    const d = nodes().find((n) => n.id === b.dataset.id); if (!d) return;
    closeCard(); scene.jump(d); snd.select(); openLevel(scene, d);
  }));
  wire();
  document.querySelectorAll<HTMLButtonElement>('#overlay button.sort').forEach((b) => b.addEventListener('click', () => {
    const o = b.dataset.order as typeof pickOrder; if (o === pickOrder) return;
    pickOrder = o; snd.select();
    document.querySelectorAll<HTMLButtonElement>('#overlay button.sort').forEach((s) => { const on = s.dataset.order === o; s.classList.toggle('on', on); s.setAttribute('aria-pressed', String(on)); });
    document.querySelector('#overlay .picker')!.innerHTML = list(); wire();
  }));
}

/** Paths between nodes are gentle arcs; long ocean crossings bow more. */
function arc(a: { x: number; y: number }, b: { x: number; y: number }, t: number) {
  const dx = b.x - a.x, dy = b.y - a.y, bow = Math.min(40, Math.hypot(dx, dy) * 0.14);
  const mx = (a.x + b.x) / 2 + (dy / (Math.hypot(dx, dy) || 1)) * bow, my = (a.y + b.y) / 2 - (Math.abs(dx) / (Math.hypot(dx, dy) || 1)) * bow;
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * mx + t * t * b.x, y: u * u * a.y + 2 * u * t * my + t * t * b.y };
}

/**
 * The map as it was last drawn, held over the new one while it starts: the HD map, opened by the 3D one's intro
 * (MapScene.later3d, Map3D.intro), or (fold) the 3D map, closed in on the marker by the flat one (Map3D.leave, foldIn).
 */
let still: (Still & { say: boolean; fold?: boolean }) | undefined;

export class MapScene extends Phaser.Scene {
  cur: LevelDef = LEVELS[0]; pre = ''; lastStep = 0; tag!: Phaser.GameObjects.Container; marker!: Phaser.GameObjects.Image; ring!: Phaser.GameObjects.Image; moving = false; hf?: HiFi; x3?: Map3D; banner!: Phaser.GameObjects.Text; sub!: Phaser.GameObjects.Text; badge!: Phaser.GameObjects.Image;
  constructor() { super('Map'); }
  create(data: { title?: boolean; pick?: boolean }) {
    this.moving = false;
    stopLoops(); music.play('map');
    const cam = this.cameras.main; cam.setZoom(ZOOM).setBounds(0, 0, MAPW, MAPH);
    // XG graphics: the 3D renderer draws the land, the sea, the air and the cloud from orbit (map3d.ts), and the trails are painted on its chart.
    // The first time, its land is not worked out yet: the map is the HD one until it is (later3d()).
    const want3d = xgOn() && can3d(), x3 = this.x3 = want3d && map3dReady() ? this.make3d() : undefined, lift = <G extends Phaser.GameObjects.GameObject>(o: G, dy: number) => (x3?.lift(o, dy), o); // lift: how far above its node a thing stands on the screen
    // the hi-fi look (looks/map.ts) redraws the map and the clouds, and lights what the scene tags; the HUD camera below is the scene's own
    const hf = (this.hf = x3 ? undefined : hifi(this, LOOKS.map, { LW: MAPW, ownHud: true })), K = (k: string) => (hf ? hf.key(k) : k);
    if (!x3) {
      const map = img(this, 0, 0, K('map')).setOrigin(0); hf?.tag({ map });
      // drifting clouds and their shadows on the sea
      for (let i = 0; i < 7; i++) {
        const y = 170 + ((i * 97) % 240), x0 = (i * 173) % MAPW;
        const c = img(this, x0, y, K('cloud' + (1 + (i % 3)))).setAlpha(0.55).setDepth(8); hf?.tag({ ['cloud' + i]: c });
        this.tweens.add({ targets: c, x: x0 + 140, duration: 60000 + i * 9000, yoyo: true, repeat: -1 });
      }
    }
    // path
    const lit = hf ? this.add.graphics().setBlendMode('ADD') : undefined, gfx = x3 ? undefined : this.add.graphics(), pg: Painter = x3 ? x3.painter() : gfx!; // hi-fi: a soft light under every open trail
    LEVELS.forEach((d, i) => {
      if (!i) return; const a = LEVELS[i - 1].map, b = d.map, open = isOpen(i);
      if (x3?.skyTrail(a, b, open ? 0xffe98a : 0x8fa3c8, open ? 1 : 0.7)) return; // XG: a trail to a node in the sky rises into it (map3d.ts)
      const n = Math.ceil(Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y) / 5);
      for (let k = 1; k < n; k++) { const p = arc(a, b, k / n); pg.fillStyle(0x0b0c12, 0.5).fillCircle(p.x, p.y + 0.5, 1.3); pg.fillStyle(open ? 0xffe98a : 0x8fa3c8, open ? 1 : 0.7).fillCircle(p.x, p.y, 0.95); if (open) lit?.fillStyle(0xffc84a, 0.11).fillCircle(p.x, p.y, 2); }
    });
    LEVELS.forEach((d, i) => {
      const open = isOpen(i);
      const n = img(this, d.map.x, d.map.y, playable(d) ? 'n_' + d.kind : 'n_locked').setDepth(3);
      if (!open) n.setTint(0x8f9bb5).setAlpha(0.85); else hf?.glow(n, 0xbfdcff, 2.3, 0.2);
      if (save.done[d.id]) lift(img(this, d.map.x + 6.5, d.map.y - 6.5, 'check').setDepth(4), -6.5);
    });
    for (const b of found()) { // secret branches: a blue trail off the parent node, and a glow
      const a = parentOf(b).map, n = Math.ceil(Phaser.Math.Distance.Between(a.x, a.y, b.map.x, b.map.y) / 5);
      if (!x3?.skyTrail(a, b.map, 0x7fd0ff, 1)) for (let k = 1; k < n; k++) { const p = arc(a, b.map, k / n); pg.fillStyle(0x0b0c12, 0.5).fillCircle(p.x, p.y + 0.5, 1.3); pg.fillStyle(0x7fd0ff).fillCircle(p.x, p.y, 0.95); lit?.fillStyle(0x4aa8ff, 0.14).fillCircle(p.x, p.y, 2); }
      const glow = img(this, b.map.x, b.map.y, 'puff').setScale(S * 2.2).setTint(0x7fd0ff).setBlendMode('ADD').setDepth(2);
      this.tweens.add({ targets: glow, alpha: 0.35, scale: S * 2.8, duration: 900, yoyo: true, repeat: -1 });
      img(this, b.map.x, b.map.y, 'n_' + b.kind).setDepth(3);
      if (save.done[b.id]) lift(img(this, b.map.x + 6.5, b.map.y - 6.5, 'check').setDepth(4), -6.5);
      else lift(T(this, b.map.x, b.map.y + 13, 'SECRET', '#bfe9ff', 5, '700').setOrigin(0.5).setDepth(4).setShadow(0, 1, '#000', 2), 13);
    }
    for (const f of festive()) { // holiday specials: a red-and-green trail, a gold glow, and no stars to the leaderboard
      const a = parentOf(f).map, n = Math.ceil(Phaser.Math.Distance.Between(a.x, a.y, f.map.x, f.map.y) / 5);
      if (!x3?.skyTrail(a, f.map, 0xe8414a, 1)) for (let k = 1; k < n; k++) { const q = arc(a, f.map, k / n), c = k % 2 ? 0xe8414a : 0x4fc46a; pg.fillStyle(0x0b0c12, 0.5).fillCircle(q.x, q.y + 0.5, 1.3); pg.fillStyle(c).fillCircle(q.x, q.y, 0.95); lit?.fillStyle(c, 0.14).fillCircle(q.x, q.y, 2); }
      const glow = img(this, f.map.x, f.map.y, 'puff').setScale(S * 2.2).setTint(0xffd36a).setBlendMode('ADD').setDepth(2);
      this.tweens.add({ targets: glow, alpha: 0.35, scale: S * 2.8, duration: 700, yoyo: true, repeat: -1 });
      const bb = img(this, f.map.x, f.map.y - 12, 'xmas_bauble').setOrigin(0.5, 0.1).setScale(S * 1.25).setDepth(3); // the stop is a bauble, swinging
      this.tweens.add({ targets: bb, angle: { from: -7, to: 7 }, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      if (save.done[f.id]) lift(img(this, f.map.x + 6.5, f.map.y - 6.5, 'check').setDepth(4), -6.5);
      else lift(T(this, f.map.x, f.map.y + 13, 'HOLIDAY SPECIAL', '#ffd9d9', 5, '700').setOrigin(0.5).setDepth(4).setShadow(0, 1, '#000', 2), 13);
    }
    if (festive().length) { // and Father Christmas crosses the view now and then
      const fc = this.add.image(0, 0, sleighTexture(this)).setOrigin(0).setScale(0.32).setDepth(5).setVisible(false);
      const fly = () => { const v = this.cameras.main.worldView; fc.setPosition(v.x - 110, v.y + v.height * 0.3).setVisible(true); snd.sleigh(); this.tweens.add({ targets: fc, x: v.right + 10, y: v.y + v.height * 0.2, duration: 11000, onComplete: () => fc.setVisible(false) }); };
      this.time.addEvent({ delay: 25000, startAt: 21000, loop: true, callback: fly });
    }
    for (const p of folk()) { // people: a violet trail and a small figure
      const a = parentOf(p).map, n = Math.ceil(Phaser.Math.Distance.Between(a.x, a.y, p.map.x, p.map.y) / 5);
      if (!x3?.skyTrail(a, p.map, 0xc9a8ff, 0.9, 0.75)) for (let k = 1; k < n; k++) { const q = arc(a, p.map, k / n); pg.fillStyle(0x0b0c12, 0.4).fillCircle(q.x, q.y + 0.5, 1.1); pg.fillStyle(0xc9a8ff, 0.9).fillCircle(q.x, q.y, 0.75); lit?.fillStyle(0x9a6aff, 0.12).fillCircle(q.x, q.y, 1.8); }
      if (p.portrait !== undefined) img(this, p.map.x, p.map.y, p.portrait + 'peter_chip').setScale(S * 0.62).setDepth(3); else img(this, p.map.x, p.map.y, 'n_person').setDepth(3);
      if (save.met[p.id]) lift(img(this, p.map.x + 6.5, p.map.y - 6.5, 'check').setDepth(4), -6.5);
    }
    // The trails are thousands of dots, which cost a good part of a frame every time they are drawn, so they are drawn
    // once, into a texture at three times the map's units (the camera shows 2.5 screen pixels per unit, so they stay sharp).
    if (gfx) for (const g of lit ? [lit, gfx] : [gfx]) {
      const rt = this.add.renderTexture(0, 0, MAPW * 3, MAPH * 3).setOrigin(0).setScale(1 / 3); if (g === lit) rt.setBlendMode('ADD');
      rt.draw(g.setScale(3)); g.destroy();
    }
    this.cur = nodes().find((d) => d.id === ((free.on && free.at) || save.at)) || LEVELS[0];
    const m = this.cur.map;
    this.ring = lift(img(this, m.x, m.y - 0.5, 'ring').setDepth(2), -0.5);
    this.tweens.add({ targets: this.ring, scale: S * 1.25, alpha: 0.25, duration: 700, yoyo: true, repeat: -1 });
    const me = hero(); this.pre = me.pre;
    this.marker = lift(img(this, m.x, m.y - 5, me.pre + 'peter0').setOrigin(0.5, 1).setScale(S * 1.05).setDepth(6), -5);
    this.tweens.add({ targets: this.marker, scaleY: S * 1.0, duration: 420, yoyo: true, repeat: -1 });
    const tg = this.add.graphics(); tg.fillStyle(0x0b0e18, 0.85).fillRoundedRect(-21, -5.5, 42, 11, 5.5); tg.lineStyle(0.5, 0xffffff, 0.4).strokeRoundedRect(-21, -5.5, 42, 11, 5.5);
    this.tag = lift(this.add.container(m.x, m.y - 48, [tg, T(this, 0, 0, me.name, '#ffffff', 6.4, '700').setOrigin(0.5)]).setDepth(7), -48);
    if (x3) cam.removeBounds().centerOn((W * D) / 2 / ZOOM, (H * D) / 2 / ZOOM); // XG: the main camera stands still, and map3d.ts puts each thing where it is seen
    else cam.startFollow(this.marker, false, 0.12, 0.12, 0, -FOLLOW);
    hf?.tag({ marker: this.marker, ring: this.ring });
    if (save.done['still-testing']) { // the Humanity Star crosses the sky once you have put it there
      const hs = img(this, -10, 126, 'puff').setScale(S * 0.5).setBlendMode('ADD');
      this.tweens.add({ targets: hs, x: MAPW + 10, y: 92, duration: 14000, repeat: -1, repeatDelay: 3000 });
      this.tweens.add({ targets: hs, alpha: 0.15, duration: 330, yoyo: true, repeat: -1 });
    }
    // HUD lives on its own fixed camera, so the map camera can zoom and scroll freely
    const hud: Phaser.GameObjects.GameObject[] = [];
    const h = <G extends Phaser.GameObjects.GameObject>(o: G) => { hud.push(o); return o; };
    h(panel(this, 4, H - 36, W - 8, 32, 0.86));
    this.badge = h(img(this, 17, H - 20, 'n_card')).setScale(S * 1.25);
    this.banner = h(T(this, 30, H - 33, '', '#ffffff', 11, '700'));
    this.sub = h(T(this, 30, H - 18, '', '#ffe98a', 6.5));
    const eggs = Object.keys(save.eggs).length, total = LEVELS.reduce((n, d) => n + eggsIn(d), 0);
    h(panel(this, 4, 4, 82, 14)); h(T(this, 9, 6.5, 'CARBON TO ORBIT', '#ffffff', 7.5, '700'));
    const tl = tally();
    h(panel(this, W - 196, 4, 154, 23)); h(T(this, W - 47, 17, free.on ? 'FREE PLAY · NOT SCORED   ·   P pick a level' : `SCORE ${tl.score.toLocaleString('en-NZ')}   ·   L leaderboard`, free.on ? '#d9c4ff' : '#ffffff', 5.6, '700')).setOrigin(1, 0);
    h(T(this, W - 47, 7, `EGGS ${eggs}/${total}   SECRETS ${Object.keys(save.unlocks).length}/${BONUS.length}   PEOPLE ${Object.keys(save.met).length}/${PEOPLE.length}`, '#ffe98a', 6)).setOrigin(1, 0);
    h(T(this, 9, 21, '←↑↓→ move   ⏎ open   ' + (free.on ? 'P list' : 'N next   P free play') + '   H controls' + (DEV ? '   K skip' : ''), '#dfe6f7', 5, '700')).setShadow(0, 1, '#000', 3);
    // the level to play next wears a bouncing tag, and N walks straight to it
    const nxt = this.nextUp();
    if (nxt) {
      const tagN = lift(T(this, nxt.map.x, nxt.map.y - 12, 'NEXT ▼', '#ffe98a', 5.4, '700').setOrigin(0.5, 1).setDepth(5).setShadow(0, 1, '#000', 3), -12);
      this.tweens.add({ targets: tagN, y: tagN.y - 3, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const halo = img(this, nxt.map.x, nxt.map.y, 'puff').setScale(S * 1.8).setTint(0xffe98a).setBlendMode('ADD').setDepth(2).setAlpha(0.7);
      this.tweens.add({ targets: halo, alpha: 0.2, scale: S * 2.5, duration: 800, yoyo: true, repeat: -1 });
    }
    hotkeys.KeyL = () => showBoard();
    hotkeys.KeyC = () => showCredits(this.game);
    hotkeys.KeyN = () => { const n = this.nextUp(); if (n && n !== this.cur && !this.moving && !this.x3?.xo) this.walkTo(n); };
    hotkeys.KeyP = () => freePlay(this.game);
    this.events.once('shutdown', () => { hotkeys.KeyN = undefined; hotkeys.KeyL = undefined; hotkeys.KeyC = undefined; hotkeys.KeyP = undefined; });
    hf?.set({ moving: 0 }); hf?.ready();
    cam.ignore(hud);
    this.cameras.add(0, 0, W * D, H * D).setZoom(D).centerOn(W / 2, H / 2).ignore(this.children.list.filter((o) => !hud.includes(o))); // everything that is not HUD is the map's
    x3?.ready(this.children.list.filter((o) => !hud.includes(o)));
    if (want3d && !x3 && !map3dReady()) this.later3d();
    if (still) { // the map as it was, held over this one as it starts: the 3D map comes in from the HD one, the flat map folds the 3D one away, or (if neither came) it fades
      const s = still; still = undefined;
      if (x3 && !s.fold) { x3.intro(s); if (s.say) toast('Graphics: XG · the map in 3D, G to change'); }
      else if (s.fold && !x3) foldIn(this, s);
      else { s.pic.style.opacity = '0'; setTimeout(() => s.pic.remove(), 900); }
    }
    this.refresh();
    if (data?.title) this.titleCard();
    else if (data?.pick) showPicker(this);
  }
  /**
   * XG graphics, from the HD map: the first time the map is shown in XG, or G pressed on it. The 3D map's land takes
   * about half a second to work out the first time, so the HD map is shown, and can be walked, while it is worked out
   * between its frames. Once it is ready, and the marker stands still with nothing open over the map, the scene starts
   * again in 3D under a picture of the HD map and where its camera was, and comes in from it (Map3D.intro).
   * `say`: tell the player what happened (G already did).
   */
  later3d(say = true) {
    let ready = false;
    const tick = () => {
      if (!ready) { ready = prepare3d(6); return; } // about 6 ms of it after each step of the game
      if (this.moving || overlayOpen()) return;
      this.game.events.off('poststep', tick);
      const v = this.cameras.main.worldView, from = { x: v.centerX, y: v.centerY }, at = { x: (this.marker.x - v.x) / v.width, y: (this.marker.y - 7 - v.y) / v.height }; // at: the marker, as a share of the picture
      this.game.renderer.snapshot((shot) => {
        if (!this.scene.isActive()) return;
        const pic = shot as HTMLImageElement; cover(this.game, pic); still = { pic, from, at, say };
        this.scene.restart({});
      });
    };
    this.game.events.on('poststep', tick);
    this.events.once('shutdown', () => this.game.events.off('poststep', tick)); // into a level first: the work goes on the next time the map is shown
  }
  /**
   * G on the map: into XG from the HD map by its intro (later3d); out of XG by the 3D map's climb back up to where the
   * flat map is seen from (Map3D.leave), then the flat map closing its picture in on the marker (foldIn); anything else
   * by starting again.
   */
  regfx() {
    if (this.x3) return this.x3.leave(!xgOn(), (pic) => { cover(this.game, pic); still = { pic, ...this.flatView(), say: false, fold: true }; this.scene.restart({}); });
    if (xgOn() && this.hf) return this.later3d(false);
    this.scene.restart({ title: false });
  }
  /** Where the flat map's camera looks with the marker where it is (from, the middle of its view), and where the marker is in its picture (at, a share of it). */
  flatView() {
    const hw = (W * D) / ZOOM / 2, hh = (H * D) / ZOOM / 2, m = this.marker, from = { x: Phaser.Math.Clamp(m.x, hw, MAPW - hw), y: Phaser.Math.Clamp(m.y + FOLLOW, hh, MAPH - hh) };
    return { from, at: { x: (m.x - from.x + hw) / (2 * hw), y: (m.y - 7 - from.y + hh) / (2 * hh) } };
  }
  /** The 3D map, or nothing if the renderer cannot start here (then the map is the HD one). */
  make3d() {
    try { const at = (nodes().find((d) => d.id === ((free.on && free.at) || save.at)) || LEVELS[0]).map; return new Map3D(this, { x: at.x, y: at.y }); }
    catch (e) { console.error(e); return undefined; }
  }
  titleCard() {
    showCard(
      `<div class="kicker">AN UNOFFICIAL FAN GAME</div><h1>Carbon to Orbit</h1><p>The story of Rocket Lab, one level at a time: from a rocket bike in a New Zealand workshop to the hundredth Electron and on to Neutron.</p><div class="cast"><img class="toon" src="${BUSTS['']}" alt="Cartoon of Peter Beck"><img class="real" src="assets/photos/beck_knzm.jpg" alt="Sir Peter Beck"><div><b>You play as Sir Peter Beck</b>, the founder and CEO of Rocket Lab: the one with the curls. He appears as a younger apprentice in the first level. Now and then someone else from the story takes a level of their own, or runs alongside as a power-up.<br><span class="src">Photo: New Zealand Government, Office of the Governor-General, CC0</span></div></div><p>Walk the map with the arrow keys and press Enter on a node. Sound is on: press M or the speaker button to mute. <span class="badge k-platform">PLATFORM</span><span class="badge k-launch">LAUNCH</span><span class="badge k-minigame">MINI-GAME</span><span class="badge k-card">STORY</span></p><p class="src">Fan project, not affiliated with Rocket Lab. Every level links its sources; photos are freely licensed and credited.</p>`,
      [{ label: 'Play', fn: () => {} }],
    );
  }
  refresh() {
    const d = this.cur;
    const stars = save.done[d.id] && d.kind !== 'card' ? '   ' + '★'.repeat(save.done[d.id]) + '☆'.repeat(3 - save.done[d.id]) : '';
    this.banner.setText(d.title).setFontSize(d.title.length > 30 ? 8.5 : 11);
    this.badge.setTexture(d.kind === 'person' ? (d.portrait !== undefined ? d.portrait + 'peter_chip' : 'n_person') : playable(d) ? 'n_' + d.kind : 'n_locked').setScale(d.kind === 'person' && d.portrait !== undefined ? S * 0.8 : S * 1.25);
    this.sub.setText(`${d.date.slice(0, 24)}  ·  ${d.place}  ·  ${d.kind === 'person' ? (save.met[d.id] ? 'MET' : 'SOMEONE TO MEET') : (isFestive(d) ? 'HOLIDAY ' : d.parent ? 'SECRET ' : '') + (playable(d) ? KIND_LABEL[d.kind] : 'LOCKED')}${d.kind === 'person' ? '' : stars}`);
    this.ring.setPosition(d.map.x, d.map.y - 0.5);
  }
  /** Developer mode: mark the node under the marker as done without playing it. */
  devSkip() {
    const d = this.cur; if (this.moving || !playable(d)) return;
    save.done[d.id] = save.done[d.id] || (d.kind === 'card' || d.kind === 'person' ? 3 : 1); if (d.kind === 'person') save.met[d.id] = true;
    persist(); snd.select(); this.scene.restart({ title: false });
  }
  /** Free play: put the marker straight on a node picked from the list. */
  jump(d: LevelDef) {
    this.cur = d; free.at = d.id;
    this.marker.setPosition(d.map.x, d.map.y - 5).setTexture(this.pre + 'peter0').setFlipX(false);
    this.ring.setVisible(true); this.refresh();
  }
  /** The first level on the story path that is open and not finished yet. */
  nextUp() { return free.on ? undefined : LEVELS.find((d, i) => playable(d) && !save.done[d.id] && isOpen(i)); }
  /**
   * Which node an arrow press means: the nearest one in that direction, among every node you may stand on.
   * Close and well-aligned beats far and well-aligned; anything more than about 70° off the arrow is ignored.
   */
  pick(dx: number, dy: number): LevelDef | undefined {
    const l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, cur = this.cur;
    const score = (n: LevelDef) => { const vx = n.map.x - cur.map.x, vy = n.map.y - cur.map.y, d = Math.hypot(vx, vy) || 1, c = (vx * ux + vy * uy) / d; return c < 0.34 ? Infinity : d / (c * c); };
    const best = (list: LevelDef[]) => list.filter((n) => n !== cur).map((n) => ({ n, sc: score(n) })).filter((x) => x.sc < Infinity).sort((p, q) => p.sc - q.sc)[0];
    const open = best([...LEVELS.filter((_, i) => isOpen(i)), ...branches()]), locked = best(LEVELS.filter((_, i) => !isOpen(i)));
    if (locked && (!open || locked.sc < open.sc * 0.5)) { // the arrow points at a level that is not open yet: say what opens it
      const need = this.nextUp(); snd.deny(); this.sub.setText(need === cur ? `“${locked.n.title}” is locked. Play this level first: press Enter` : need ? `“${locked.n.title}” is locked. Play “${need.title}” first: press N to go there` : `“${locked.n.title}” is not open yet`);
      return undefined;
    }
    return open?.n;
  }
  /** The trail from one node to another: back to the story path if you are on a branch, along it, then out to a branch. */
  route(a: LevelDef, b: LevelDef) {
    const main = (n: LevelDef) => LEVELS.indexOf(n.parent ? parentOf(n) : n), pts: { x: number; y: number }[] = [];
    const seg = (p: { x: number; y: number }, q: { x: number; y: number }, fwd: boolean) => { for (let k = 0; k <= 12; k++) pts.push(arc(p, q, fwd ? k / 12 : 1 - k / 12)); }; // trails are drawn from p to q
    if (a.parent) seg(parentOf(a).map, a.map, false);
    let i = main(a); const j = main(b);
    while (i < j) { seg(LEVELS[i].map, LEVELS[i + 1].map, true); i++; }
    while (i > j) { seg(LEVELS[i - 1].map, LEVELS[i].map, false); i--; }
    if (b.parent) seg(parentOf(b).map, b.map, true);
    return pts;
  }
  walkTo(dest: LevelDef) {
    // Follow the trails to a neighbour, or past one stop. A longer way (N to the next level, often far off), or one
    // that wanders far round (the story path zigzags across the map by date), is walked straight to the node instead
    // of rushing through every stop in between; and a long walk takes longer, up to 3.6 s, rather than going faster.
    let pts = this.route(this.cur, dest);
    const direct = Phaser.Math.Distance.Between(this.cur.map.x, this.cur.map.y, dest.map.x, dest.map.y), legs = Math.round(pts.length / 13); // route() lays 13 points a leg
    let trail = 0; for (let k = 1; k < pts.length; k++) trail += Phaser.Math.Distance.Between(pts[k - 1].x, pts[k - 1].y, pts[k].x, pts[k].y);
    if (legs > 2 || trail > Math.max(direct * 2.5, direct + 60)) { pts = []; for (let k = 0; k <= 16; k++) pts.push(arc(this.cur.map, dest.map, k / 16)); }
    const len = [0];
    for (let k = 1; k < pts.length; k++) len.push(len[k - 1] + Phaser.Math.Distance.Between(pts[k - 1].x, pts[k - 1].y, pts[k].x, pts[k].y));
    const total = len[len.length - 1] || 1, o = { t: 0 };
    this.moving = true; snd.move(); this.ring.setVisible(false);
    this.tweens.add({
      targets: o, t: 1, duration: Phaser.Math.Clamp(260 + total * 5, 320, 3600), ease: 'Sine.easeInOut',
      onUpdate: () => {
        if (this.time.now - this.lastStep > 190) { this.lastStep = this.time.now; snd.step(); }
        const at = o.t * total; let k = 1; while (k < len.length - 1 && len[k] < at) k++;
        const f = (at - len[k - 1]) / (len[k] - len[k - 1] || 1), x = pts[k - 1].x + (pts[k].x - pts[k - 1].x) * f, y = pts[k - 1].y + (pts[k].y - pts[k - 1].y) * f;
        if (Math.abs(x - this.marker.x) > 0.05) this.marker.setFlipX(x < this.marker.x);
        this.marker.setPosition(x, y - 5).setTexture(this.pre + 'peterw' + (Math.floor(this.time.now / 90) % 6));
      },
      onComplete: () => { this.marker.setTexture(this.pre + 'peter0'); this.cur = dest; this.moving = false; if (free.on) free.at = dest.id; else { save.at = dest.id; persist(); } this.ring.setVisible(true); this.refresh(); },
    });
  }
  update() {
    this.tag.setPosition(this.marker.x, this.marker.y - 43); this.hf?.set({ moving: this.moving ? 1 : 0 });
    if (this.moving || this.x3?.xo) return; // walking, or on the way out of XG
    const dx = (just('right') ? 1 : 0) - (just('left') ? 1 : 0), dy = (just('down') ? 1 : 0) - (just('up') ? 1 : 0);
    if (dx || dy) { const to = this.pick(dx, dy); if (to) this.walkTo(to); }
    else if (just('b') || just('a')) { snd.select(); openLevel(this, this.cur); }
  }
}

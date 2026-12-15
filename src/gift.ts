// The holiday special's gift link (docs/research/christmas-special.md, Act 3). After Sleigh Stage the player picks one of
// the presents, writes a short message and shares a link. Whoever opens the link watches the launch flown by the level's
// own bot, then the present unwraps with the message. No server: everything is in the link's fragment (#gift=…), which a
// browser never sends to the host, nor to the analytics. The message is the sender's own text, so it is only ever put on
// the page with textContent: no HTML, no links.
import Phaser from 'phaser';
import { showCard, toast, hooks, watchAt, TOUCH_SCREEN, SCENE_FOR } from './core';
import { byId, LevelDef } from './content';
import { openLevel } from './scenes/Map';
import { music, stopLoops, snd } from './audio';

/** The presents, in the order Sleigh Stage hands them out (its `deploy` list). `a`: the present with its article, for sentences. */
export const GIFTS: Record<string, { name: string; a: string; box: string; ribbon: string }> = {
  pavlova: { name: 'Pavlova', a: 'a pavlova', box: '#f4f1ea', ribbon: '#e8414a' },
  marmite: { name: 'Marmite', a: 'a jar of Marmite', box: '#e9b23a', ribbon: '#7a3b12' },
  jandals: { name: 'Jandals', a: 'a pair of jandals', box: '#2f8fd8', ribbon: '#ffd36a' },
  rutherford: { name: 'Toy Rutherford', a: 'a toy Rutherford engine', box: '#20242e', ribbon: '#ff8a3c' },
  jersey: { name: 'Jersey', a: 'a woolly jersey', box: '#3f9a5a', ribbon: '#e8414a' },
  socks: { name: 'Socks', a: 'a pair of socks', box: '#c8102e', ribbon: '#ffffff' },
};
export const MSG_MAX = 90, FROM_MAX = 20;
export interface Gift { v: 1; g: string; m: string; f: string; s: number }

/** Control characters and the bidirectional overrides that can make text read differently from what was typed. */
const clean = (s: unknown, max: number) => (typeof s === 'string' ? s : '').replace(/[\u0000-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const b64url = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export function encodeGift(g: Gift) { return b64url(JSON.stringify({ v: 1, g: g.g, m: clean(g.m, MSG_MAX), f: clean(g.f, FROM_MAX), s: g.s })); }
/** The gift in a link's fragment, or undefined if there is none or it does not read as one. */
export function decodeGift(hash: string): Gift | undefined {
  const m = /(?:^#|&)gift=([A-Za-z0-9_-]{1,800})(?:&|$)/.exec(hash);
  if (!m) return undefined;
  try {
    const o = JSON.parse(unb64url(m[1]));
    if (!o || o.v !== 1 || typeof o.g !== 'string' || !Object.prototype.hasOwnProperty.call(GIFTS, o.g)) return undefined;
    const s = Math.round(Number(o.s));
    return { v: 1, g: o.g, m: clean(o.m, MSG_MAX), f: clean(o.f, FROM_MAX), s: s >= 1 && s <= 3 ? s : 1 };
  } catch { return undefined; }
}
export const giftUrl = (g: Gift) => `${location.origin}${location.pathname}#gift=${encodeGift(g)}`;

/** A present, drawn in code: a box in the gift's colours with a ribbon and a bow. */
function presentPic(id: string) {
  const g = GIFTS[id], c = document.createElement('canvas'); c.width = c.height = 160;
  const x = c.getContext('2d')!;
  x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.ellipse(80, 146, 56, 8, 0, 0, Math.PI * 2); x.fill();
  const box = (y: number, h: number, w: number, shade: number) => { const gr = x.createLinearGradient(80 - w / 2, 0, 80 + w / 2, 0); gr.addColorStop(0, g.box); gr.addColorStop(1, `rgba(0,0,0,${shade})`); x.fillStyle = g.box; x.fillRect(80 - w / 2, y, w, h); x.fillStyle = gr; x.globalAlpha = 0.35; x.fillRect(80 - w / 2, y, w, h); x.globalAlpha = 1; x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 2; x.strokeRect(80 - w / 2, y, w, h); };
  box(70, 74, 96, 0.5); box(56, 18, 108, 0.4); // the box and its lid
  x.fillStyle = g.ribbon; x.fillRect(72, 56, 16, 88); x.fillRect(26, 62, 108, 8); x.fillRect(32, 100, 96, 10);
  const loop = (dir: number) => { x.beginPath(); x.moveTo(80, 56); x.bezierCurveTo(80 + dir * 44, 18, 80 + dir * 40, 60, 80, 56); x.fill(); x.strokeStyle = 'rgba(0,0,0,.35)'; x.stroke(); };
  loop(-1); loop(1); x.beginPath(); x.arc(80, 55, 7, 0, Math.PI * 2); x.fill();
  return c.toDataURL();
}

/** The full Sleigh Stage level, for its intro card and for "send one back". */
const sleigh = () => byId('sleigh-stage');
/** The level as the recipient watches it: the one present aboard, flown by the bot. */
function giftDef(g: Gift): LevelDef {
  const d = sleigh(), act = d.params.then; // the launch is the level's second act
  return { ...d, mechanic: act.mechanic, how: act.how, _gift: g, params: { ...act.params, payload: GIFTS[g.g].name + ' · a present', deploy: [GIFTS[g.g].name + ' · for you'], sail: undefined, sailNote: undefined } };
}
const clearHash = () => history.replaceState(null, '', location.pathname + location.search);
let skipBtn: HTMLButtonElement | undefined;
const dropSkip = () => { skipBtn?.remove(); skipBtn = undefined; };

/** Someone opened a gift link: say who it is from, then fly it to them. A click first, so the sound can start. */
export function receiveGift(scene: Phaser.Scene, g: Gift) {
  showCard(`<div class="kicker"><span class="badge k-holiday">HOLIDAY SPECIAL</span>A PRESENT IS ON ITS WAY</div><h1><span class="gift-from"></span> launched you something</h1><p>It is going up on an Electron from Launch Complex 1, Māhia, and the kick stage will hand it to you in orbit. Watch it fly, or skip straight to the unwrapping.</p><p class="src">Carbon to Orbit is an unofficial fan game: nothing in this special happened.</p>`,
    [{ label: 'Watch the launch', fn: () => watchGift(scene, g) }, { label: 'Skip to the present', alt: true, fn: () => giftArrived(scene, g) }]);
  document.querySelector('#overlay .gift-from')!.textContent = g.f || 'Someone';
}
function watchGift(scene: Phaser.Scene, g: Gift) {
  watchAt(4); // the bot flies it at ×4: about a minute to orbit
  scene.scene.start(SCENE_FOR.launch, { def: giftDef(g) });
  dropSkip();
  skipBtn = document.createElement('button');
  skipBtn.id = 'gift-skip'; skipBtn.textContent = 'Skip to the present ⏭';
  skipBtn.onclick = () => { const sc = scene.game.scene.getScenes(true)[0] ?? scene; sc.scene.pause(); giftArrived(sc, g); };
  document.getElementById('stage')!.appendChild(skipBtn);
}

/** The present arrives (the bot has flown it, or the skip button was pressed): unwrap it, with the message. */
export function giftArrived(scene: Phaser.Scene, g: Gift) {
  watchAt(0); dropSkip(); stopLoops(); music.stop(0.3); snd.win();
  const gift = GIFTS[g.g];
  showCard(`<div class="gift"><img src="${presentPic(g.g)}" alt="A wrapped present"><div><div class="kicker"><span class="badge k-holiday">HOLIDAY SPECIAL</span>DELIVERED FROM ORBIT</div><h1>${gift.a[0].toUpperCase() + gift.a.slice(1)}, for you</h1><p class="gift-msg"></p><p class="src">From <span class="gift-from"></span> · flown with ${'★'.repeat(g.s)}${'☆'.repeat(3 - g.s)}</p></div></div><p class="src">A present from Carbon to Orbit's holiday special, an unofficial fan game. Nothing in the special happened; the facts on its cards did.</p>`,
    [{ label: 'Send one back', fn: () => { clearHash(); scene.scene.start('Map', { title: false }); scene.game.events.once('poststep', () => openLevel(scene.game.scene.getScene('Map'), sleigh())); } },
      { label: 'Play the game', alt: true, fn: () => { clearHash(); scene.scene.start('Title'); } }]);
  const msg = document.querySelector('#overlay .gift-msg')!, from = document.querySelector('#overlay .gift-from')!;
  msg.textContent = g.m ? `“${g.m}”` : 'No message: just the present.';
  from.textContent = g.f || 'someone';
}

/** After Sleigh Stage: pick a present, write a message, and share the link. */
export function sendGiftCard(scene: Phaser.Scene, stars: number, back: () => void) {
  const st: Gift = { v: 1, g: 'pavlova', m: '', f: '', s: Math.max(1, Math.min(3, stars || 1)) };
  const chips = Object.entries(GIFTS).map(([id, g]) => `<button class="pick gift-pick${id === st.g ? ' on' : ''}" data-g="${id}" aria-pressed="${id === st.g}"><img src="${presentPic(id)}" alt=""><b>${g.name}</b></button>`).join('');
  showCard(`<div class="kicker"><span class="badge k-holiday">HOLIDAY SPECIAL</span>SEND A PRESENT</div><h1>Launch one to someone</h1><p>Pick a present and write a message. You get a link: whoever opens it watches the present fly from Māhia and unwrap with your message.</p><div class="gift-picks">${chips}</div><p class="lb-name"><label>Message <input id="gift-m" maxlength="${MSG_MAX}" autocomplete="off" placeholder="Meri Kirihimete!"></label></p><p class="lb-name"><label>From <input id="gift-f" maxlength="${FROM_MAX}" autocomplete="off" placeholder="your name (optional)"></label></p><p class="src">Anyone with the link can read the message. It is kept in the link itself: nothing is sent to us.</p>`,
    [{ label: 'Share the link', fn: () => shareGift(scene, st, back) }, { label: 'Back to map', alt: true, fn: back }]);
  const o = document.getElementById('overlay')!;
  o.querySelectorAll<HTMLButtonElement>('.gift-pick').forEach((b) => b.addEventListener('click', () => {
    st.g = b.dataset.g!; snd.select();
    o.querySelectorAll<HTMLButtonElement>('.gift-pick').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
  }));
  o.querySelector<HTMLInputElement>('#gift-m')!.addEventListener('input', (e) => { st.m = (e.target as HTMLInputElement).value; });
  o.querySelector<HTMLInputElement>('#gift-f')!.addEventListener('input', (e) => { st.f = (e.target as HTMLInputElement).value; });
}
async function shareGift(scene: Phaser.Scene, g: Gift, back: () => void) {
  const url = giftUrl(g), text = `I launched you ${GIFTS[g.g].a} to orbit 🎁🚀`;
  let how = '';
  if (TOUCH_SCREEN && navigator.share) { try { await navigator.share({ title: 'A present from orbit', text, url }); how = 'shared'; } catch { /* closed, or not allowed: offer the link below */ } }
  if (!how) { try { await navigator.clipboard.writeText(`${text} ${url}`); how = 'copied'; } catch { /* no clipboard: the link is on the card */ } }
  showCard(`<div class="kicker"><span class="badge k-holiday">HOLIDAY SPECIAL</span>${how === 'shared' ? 'SENT' : 'YOUR LINK'}</div><h1>${how === 'copied' ? 'Link copied' : how === 'shared' ? 'On its way' : 'Here is your link'}</h1><p>${how === 'copied' ? 'Paste it to whoever the present is for.' : how === 'shared' ? 'Send another, or head back to the map.' : 'Copy it and send it to whoever the present is for.'}</p><p class="lb-name"><input id="gift-url" readonly></p>`,
    [{ label: 'Back to map', fn: back }, { label: 'Send another', alt: true, fn: () => sendGiftCard(scene, g.s, back) }]);
  const el = document.querySelector<HTMLInputElement>('#overlay #gift-url')!; el.value = url; el.addEventListener('focus', () => el.select());
  if (how === 'copied') toast('Link copied');
}

/** Wire the special into the shared end-of-level flow (core.finish), without core importing this module. */
hooks.giftArrived = giftArrived;
hooks.sendGift = sendGiftCard;
/** On boot: the gift in the link, if it has one; the title screen then opens on its card (Title.create). A link that does not read as a gift is cleared, and the game starts as if there were none. */
export function giftAtBoot() {
  const g = decodeGift(location.hash);
  if (!g && /gift=/.test(location.hash)) clearHash();
  return g;
}

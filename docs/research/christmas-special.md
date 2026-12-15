# Christmas special: "Sleigh Stage" (design, 15 Dec 2026)

A seasonal bonus level in three parts: a summer-Christmas run at Māhia, a gift-delivery launch where the kick stage is the sleigh, and a link that sends a gift to a friend. Status: **steps 1 to 3 built (15 Dec 2026); steps 4 and 5 to do.** Target: live on carbon2orbit.com by 20 December.

## 1. What it is, and what it is not

**It is not a chapter.** The add-level rule is that every chapter tells something that really happened. This one doesn't. It is a holiday special: a `SEASONAL` node (not `BONUS`) that is on the map only in December, with a label on the intro card that says so:

> A holiday special. Nothing in it happened: the facts on the cards did.

Everything it *states* is still sourced (X4): Christmas falls in summer in Aotearoa, the pōhutukawa flowers in December, Launch Complex 1 is on the Māhia Peninsula, and Curie is the kick stage's engine, among others. Everything it *shows* is plainly the game's own: Santa, the gifts, the chimneys.

**What the player does here that they do in no other level:** send what they launched to a real person, who sees it arrive.

## 2. The three acts

Built as one level using `params.then` (one act hands off to the next; nothing is saved until the last act ends).

### Act 1: Christmas at Māhia (`platform`, theme `mahia-xmas`), built 15 Dec 2026

- **Who plays:** the crew elf (character `elf`, prefix `e`). It is made up, and its intro card says so: "A made-up character for the holiday special: nobody real." It wears a red elf hat, pointed ears, an orange hi-vis vest over a green tee, khaki shorts and jandals, and is drawn in `src/xmas.ts`. `Character.fictional` switches the card's likeness line.
- **Setting:** Road to Māhia's land and layout (the bot already knows it), on a still Christmas Eve evening.
  - **HD:** its own look, `src/looks/xmas.ts`, which redraws `mahiaFar` and `mahiaMid` in golden-hour light. It has a clear sky going to apricot, the sun low over a calm bay with a path of light, pink streaks of cloud, a lapping sea in the gaps, and pollen in the air. The Māhia look's rain and squalls are gone. It reuses Road to Māhia's tiles.
  - **SD:** the plain Māhia layers.
  - **XG:** Māhia has no 3D set, so XG shows the HD look.
  - **Props** (`signs`): a "MERRY CHRISTMAS · Meri Kirihimete" board, a barbecue, a chilly bin, three pōhutukawa in flower, beach cricket stumps and a bat, a snowman made of sand in a Santa hat, and Onenui Station's sign.
- **Collect:** five presents, drawn as boxes in their own colours (`parts` may now name a texture as a fourth element): jandals, a toy Rutherford, a jersey, socks and, last, the pavlova. The goal is the sleigh: the gold-wrapped kick stage on a red sledge, with Curie's nozzle, a bow and a sack.
- **The pavlova melts** (`params.melt`, new in `Platform.ts`). Once you lift it the HUD counts down 15 s. If it reaches 0, "The pavlova has gone soft!", and Act 1 is capped at two stars; the result line says whether it went aboard firm. It is placed last, near the sleigh.
- **Trouble:** gulls and rams, as on Road to Māhia, and one sheep that bumps. Onenui is sheep and beef country, and the karoro is the gull already drawn for it. The sprinkler idea was dropped: the platform scene's cycling hazard is drawn as a rocket test stand. A blue crab was considered and dropped too: the one already drawn is a Chesapeake crab, which does not belong at Māhia.
- **Egg:** a jar of New Zealand Marmite and "Marmageddon", from Wikipedia's Marmite (New Zealand) page: Sanitarium shut its only line, in Christchurch, in November 2011 after the 22 February 2011 earthquake cracked a cooling tower; stocks ran out in March 2012; Marmite was back in the shops on 20 March 2013. The egg is shown on the result card but never saved (`keepEgg` in `core.finish`), because the score counts every saved egg.
- **Result card:** for a holiday special it says the run "is not scored, and it does not count toward the leaderboard", in place of the points line. The level's `after` adds the sourced pavlova fact: it is named after Anna Pavlova, and Australia and New Zealand dispute it.

### Act 2: Sleigh Stage (`launch` + `kick-stage` + `deploy`)

**Dressed for Christmas (built 15 Dec 2026, on the owner's request after step 3).** The Act 2 launch has its own Christmas dressing, all of it switched on by `params.gifts`, in every graphics tier:

- **The pad.**
  - **SD and HD:** `dressSite` in `src/xmas.ts` lays a drawing over the site and moves it with the ground. The drawing holds a decorated tree with presents under it, stars on the two lightning masts with strings of lights down to the ground, a light string up the strongback with a Santa hat on top, a wreath and a "MERI KIRIHIMETE" banner on the hangar, a pile of presents and tinsel on the fence. The bulbs are two layers that twinkle in turn.
  - **XG:** the shader's `uXmas` adds a tree with twinkling bulbs, a star and presents, a wreath on the hangar, light strings from the lamp masts, bulbs up the strongback and lights along the hangar's eaves (`mapPad`, `xmasGlow`).
- **The payload.**
  - **SD and HD:** the kick stage carries a stack of wrapped presents (`xmas_curie0..6`), and the stack goes down by one at each release.
  - **XG:** the stage carries six wrapped boxes with ribbons and bows (`gifts()` in the shader), and the one let go drifts off as a box.
- **Re-entry** (`src/xmasOrbit.ts`, drawn with the canvas API so it serves both renderers: a canvas texture in 2D, the console canvas in XG).
  - Each released present falls away on the orbit picture and glows as it comes into the air.
  - After the last one, a 7 s "gift cam" follows every present down through re-entry in a sheath of fire, slowing in the air, to a red-and-white parachute over the night side, each one labelled with its town.
  - A gift link plays the same cam for its one present.
- **Father Christmas** crosses the screen on his sleigh as the deploy starts. Four reindeer pull it, with no names and no red nose. He waves, and the subtitle reads "Father Christmas is on the same orbit tonight. Give him a wave!". The gift cam waits until he and the falling presents have gone by.
- **Bots:** three stars in SD, HD and XG through both acts, and the gift link still plays. It's Business Time in XG is unchanged. Launch physics are untouched.
- **Checking it:** `?level=sleigh-stage&act=2` starts straight at the launch, a dev shortcut added in `main.ts`.

- **Launch:** Electron from LC-1, a night flight on Christmas Eve, with a red-and-white fairing decal that is an original design (no Rocket Lab logo, no fake mission patch). Launch control is unchanged and keeps its real vocabulary.
- **Kick stage:** circularise as normal. The deploy list is the gifts collected in Act 1: `deploy: ['Pavlova', 'Marmite', 'Jandals', …]`. Each tag names a heading, and you turn and release as the deploy step already works. **This needs no new code.**
- **New, and the only new mechanic work: chimney windows.** An optional `over` on each deploy entry gives a town and a release window. A strip under the HUD scrolls the ground track, and a release while the town is in the window scores a "down the chimney". The towns are Gisborne, Wairoa, Dunedin, Auckland, Long Beach, Wallops Island and the North Pole: real Rocket Lab places, plus one joke.
  - Fallback if time runs out: ship without `over`. The level still works, using the plain deploy.
- **Running gag:** the last gift, the North Pole, is always a little short. The result card says the reindeer will handle the last mile.
- **Three stars:** orbit reached, every gift released on its heading, and at least 5 of 7 down a chimney.

### Act 3: Send it to someone (new, small, no server)

After the result card, a **"Send a gift"** card appears:

1. Pick one of the gifts you delivered.
2. Type a message (90 characters at most) and, if you like, a "from" name (20 characters at most).
3. The card shows a line: *Anyone with this link can read your message.*
4. Press **Share**. On phones this opens `navigator.share`, with the text "I launched you a pavlova to orbit 🎁🚀" and the link. Elsewhere it copies the link to the clipboard.

**The link:** `https://carbon2orbit.com/#gift=<base64url JSON>`

```json
{ "v": 1, "g": "pavlova", "m": "Merry Christmas Mum", "f": "Sam", "s": 3, "c": 6 }
```
`g` is the gift id, from a fixed list. `m` and `f` are the message and the from-name, `s` the stars and `c` the chimneys hit.

- It goes in the **fragment** (`#`), which browsers never send to the server or to Cloudflare Web Analytics, so the message stays between the two people.
- **When the recipient opens the link,** boot sees `#gift=` and opens the title screen with a card on it: *Sam launched you something.* Then it plays the same launch with the gift as the payload, flown by the level's own bot (`auto`) at double speed with a skip button, so there's no need to record or replay inputs. The kick stage releases the gift over the recipient's chimney, it unwraps, and the message appears.
- The recipient gets two buttons: **Send one back** (the map, opened on Sleigh Stage's intro card) and **Play the game** (the title screen). Both clear the fragment.
- **Safety:** the message is shown with `textContent` only, so no HTML and no links. Control characters are stripped and the length is clamped on decode. A malformed or unknown payload falls back to the title screen. No real person is named or depicted in any gift.

## 3. What makes people share it

- The share text names the gift: "I launched you a pavlova to orbit" is funnier than "check out this game".
- The recipient's first screen is about them (their present, their message), and the game comes second.
- "Send one back" gives the recipient a reason to share in turn.
- **Link preview:** the fragment is invisible to link crawlers, so every gift link previews the same way. Swap in a festive `og:image` and description for December (open decision D3).
- **Stretch:** a 6-second clip of the delivery, from the `captureStream` recording path that `main.ts` already has for `?rec`. Only if Acts 1–3 are done.

## 4. Where it sits

- **List:** `SEASONAL` in `src/content.ts` (with `inSeason()` and the level's `season: 12`), parent `its-business-time`, at map (275, 255), at sea east of Māhia and at least 17 units from every other node. `byId` finds it, so `?level=sleigh-stage` works. It is left out of `ALL()`.
- **When it shows:** from 1 to 31 December (local date), and only once `its-business-time` is open. A new player would not reach it for several levels, so in December the title screen has a line, "HOLIDAY SPECIAL: SLEIGH STAGE · PRESS X" (click or X), that opens its intro card. It always shows in developer mode and always opens with `?level=sleigh-stage`. Outside December the node is hidden, but gift links still open, so late opens work.
- **On the map** (`src/scenes/Map.ts`, `festive()`): a red-and-green trail, a gold glow and a HOLIDAY SPECIAL label. It has its own entry in the free-play list, a HOLIDAY SPECIAL badge on the intro card (`.k-holiday` in `src/style.css`), and "HOLIDAY LAUNCH CONTROL" on the node's line.
- **Graphics:** in HD the LC-1 evening look `lc1-desert` (`EVE_LOOK` in `src/gfxTiers.ts`, flown as `dusk`); in XG the 3D site at dusk.
- **Sources** for the intro and fact cards: Te Ara or Wikipedia on the pōhutukawa, the existing LC-1 and Curie sources, and one December fact already sourced in `content.ts`, "Running Out Of Fingers", Electron's 10th flight, in December 2019.

## 5. Build order (each step ends playable)

1. ~~Level def, the December gate, and Act 2 with gifts as plain deploys.~~ **Done 15 Dec 2026.** The bot finishes with three stars in SD and in XG (`?level=sleigh-stage&auto=1&fast=8`), and `its-business-time` still gets three. `npm run build` and `npm run readme -- --check` pass. Act 2 is the whole level for now. Act 1 is chained in front with `params.then` in step 3.
2. ~~Gift link encode and decode, the recipient view (bot flight plus unwrap card), and share or copy.~~ **Done 15 Dec 2026**, in `src/gift.ts`:
   - **Link.** `#gift=` + base64url JSON `{ v, g, m, f, s }`. The chimney count `c` is left for step 4. Gift ids follow the level's deploy list: pavlova, marmite, jandals, rutherford, jersey, socks.
   - **Wiring.** Core reaches the gift code through `hooks` in `src/core.ts`, so it never imports `gift.ts`. `finish()` ends a watched flight (`def._gift`) on the unwrap card, saving and counting nothing. A level with `params.gifts` offers **Send a present** first on its result card.
   - **Watching.** The launch bot runs whenever `def._gift` is set (`AUTO` in `Launch.ts`), at ×4 through `watchAt()`, which is not saved. A **Skip to the present** button sits over the flight.
   - **Sharing.** On touch screens it uses `navigator.share`; elsewhere it copies to the clipboard. If both fail, the link is on the card to copy.
   - **Presents.** Each one is drawn in code (`presentPic`).
   - **Tested** in a hidden Browser pane with `fast`:
     - send, then open the link, watch, unwrap and send one back, in SD; watch in XG; and skip during the flight;
     - a message with HTML and a U+202E override, which comes out as plain text with the override gone;
     - out-of-range stars (clamped) and a broken payload (the title screen, with the fragment cleared);
     - the bots for Sleigh Stage and It's Business Time: three stars each, and It's Business Time has no send button.
   - **Not yet tested:** a real phone's share sheet, and how long the flight takes to watch at ×4 in a visible tab (estimated at under a minute).
3. ~~Act 1, the `mahia-xmas` theme: re-dressed layers, props, and the seagull and pavlova.~~ **Done 15 Dec 2026** (see Act 1 above). The level is now `kind: 'platform'`, with the launch as `params.then`, and gift links fly the second act straight away. Bots: three stars through both acts in SD, HD and XG, with the egg found. A forced soft pavlova gives two stars in Act 1. Road to Māhia's walk still gets three stars, and a gift link still plays. Not yet looked at in a visible tab at real speed, nor on a phone.
4. Chimney windows (`over`) in the deploy step, with `npm run sim` checked.
5. The festive OG image and the bells music variant. The clip export is a stretch.

Checks, as always: `npm run build`, `npm run readme -- --check`, the bot at `?level=sleigh-stage&auto=1` finishing with three stars, `npm run sim` for step 4, and a cold read (the goal, the verdicts and the controls on screen in each act). In addition: open a gift link in a clean profile, on a phone, and with a broken payload.

## 6. Decisions (taken 15 Dec 2026)

- **D1: who plays Act 1.** An unnamed launch-crew "elf". No real person is put in an invented scene.
- **D2: scoring.** Out of scoring entirely: it is in `SEASONAL`, not `BONUS`, and left out of `ALL()`. So it needs no season bump, and the secrets count stays as it is. Finishing it still saves its stars locally, which gives the map's check mark. It has no easter egg: `tally()` counts every saved egg key, so an egg here would leak into the score. Act 1's egg in step 3 must either be left unsaved or `tally()` must count only the eggs of `ALL()`.
- **D3: December link preview.** A festive `og:image` and description site-wide in December (step 5).
- **D4: after Christmas.** Hidden after 31 December, and back every December.

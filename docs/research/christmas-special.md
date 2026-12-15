# Christmas special: "Sleigh Stage" (design, 15 Dec 2026)

A seasonal bonus level in three parts: a summer-Christmas run at Māhia, a gift-delivery launch where the kick stage is the sleigh, and a link that sends a gift to a friend. Status: **steps 1 and 2 built (15 Dec 2026); steps 3–5 to do.** Target: live on carbon2orbit.com by 20 December.

## 1. What it is, and what it is not

**It is not a chapter.** The add-level rule is that every chapter tells something that really happened. This one doesn't. It is a holiday special: a `SEASONAL` node (not `BONUS`) that is on the map only in December, with a label on the intro card that says so:

> A holiday special. Nothing in it happened: the facts on the cards did.

Everything it *states* is still sourced (X4): Christmas falls in summer in Aotearoa, the pōhutukawa flowers in December, Launch Complex 1 is on the Māhia Peninsula, and Curie is the kick stage's engine, among others. Everything it *shows* is plainly the game's own: Santa, the gifts, the chimneys.

**What the player does here that they do in no other level:** send what they launched to a real person, who sees it arrive.

## 2. The three acts

Built as one level using `params.then` (one act hands off to the next; nothing is saved until the last act ends).

### Act 1: Christmas at Māhia (`platform`, new theme `mahia-xmas`)

- **Setting:** the existing `mahia` theme and its HD look, re-dressed for 25 December in summer: pōhutukawa in red bloom along the cliffs, a beach cricket match, jandals on the path, tinsel on the security fence, and a barbecue at the gate. Daylight and hot. **No snow, except one joke:** a snowman made of sand.
- **Collect:** the gift sack's contents, each of them a collectible (`parts`): a pavlova, a jar of Marmite, a pair of jandals, a tiny Rutherford engine and a jersey. The sixth part is the sleigh: a kick stage with a bow on it, which is the goal prop.
- **Hazards and enemies** (chapter rules: none are real people; each has its reason):
  - `pav`: the pavlova sags in the heat, so the clock on it is the only timer in the act. Pick it up last or lose a star.
  - `seagull`: swoops at anything you carry, like the gulls at every Kiwi beach barbecue. Stomp it to see it off.
  - `sprinkler`: a lawn sprinkler on a cycle (reusing `fires`), dressed as a summer chore.
- **Egg:** a pōhutukawa card, with the source: it flowers in December and is called New Zealand's Christmas tree.
- **Who plays:** see open decision D1.

### Act 2: Sleigh Stage (`launch` + `kick-stage` + `deploy`)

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
3. Act 1, the `mahia-xmas` theme: re-dressed layers, props, and the seagull and pavlova.
4. Chimney windows (`over`) in the deploy step, with `npm run sim` checked.
5. The festive OG image and the bells music variant. The clip export is a stretch.

Checks, as always: `npm run build`, `npm run readme -- --check`, the bot at `?level=sleigh-stage&auto=1` finishing with three stars, `npm run sim` for step 4, and a cold read (the goal, the verdicts and the controls on screen in each act). In addition: open a gift link in a clean profile, on a phone, and with a broken payload.

## 6. Decisions (taken 15 Dec 2026)

- **D1: who plays Act 1.** An unnamed launch-crew "elf". No real person is put in an invented scene.
- **D2: scoring.** Out of scoring entirely: it is in `SEASONAL`, not `BONUS`, and left out of `ALL()`. So it needs no season bump, and the secrets count stays as it is. Finishing it still saves its stars locally, which gives the map's check mark. It has no easter egg: `tally()` counts every saved egg key, so an egg here would leak into the score. Act 1's egg in step 3 must either be left unsaved or `tally()` must count only the eggs of `ALL()`.
- **D3: December link preview.** A festive `og:image` and description site-wide in December (step 5).
- **D4: after Christmas.** Hidden after 31 December, and back every December.

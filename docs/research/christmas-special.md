# Christmas special: "Sleigh Stage" (design, 15 Dec 2026)

A seasonal bonus level in three parts: a summer-Christmas run at Māhia, a gift-delivery launch where the kick stage is the sleigh, and a link that sends a gift to a friend. Status: **all built (16 Dec 2026).** The story changed on 16 Dec: the presents now fly to Father Christmas at the North Pole (see "The emergency delivery" below), and the special has no XG. Where an older section says otherwise, the later one wins. Target: live on carbon2orbit.com by 20 December.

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
- **Collect:** five presents, drawn as boxes in their own colours (`parts` may now name a texture as a fourth element): jandals, a toy Rutherford, the pavlova (halfway along, since the review of 15 Dec), socks and a jersey. The goal is the sleigh: the gold-wrapped kick stage on a red sledge, with Curie's nozzle, a bow and a sack.
- **The pavlova melts** (`params.melt`, new in `Platform.ts`). Once you lift it the HUD counts down 10 s (15 s until the review: with the pavlova by the sleigh it had no bite), so from there you run for the sleigh. If it reaches 0, "The pavlova has gone soft!", and Act 1 is capped at two stars; the result line says whether it went aboard firm. It is placed last, near the sleigh.
- **Trouble:** gulls and rams, as on Road to Māhia, and one sheep that bumps. Onenui is sheep and beef country, and the karoro is the gull already drawn for it. The sprinkler idea was dropped: the platform scene's cycling hazard is drawn as a rocket test stand. A blue crab was considered and dropped too: the one already drawn is a Chesapeake crab, which does not belong at Māhia.
- **Egg:** a jar of New Zealand Marmite and "Marmageddon", from Wikipedia's Marmite (New Zealand) page: Sanitarium shut its only line, in Christchurch, in November 2011 after the 22 February 2011 earthquake cracked a cooling tower; stocks ran out in March 2012; Marmite was back in the shops on 20 March 2013. The egg is shown on the result card but never saved (`keepEgg` in `core.finish`), because the score counts every saved egg.
- **Result card:** for a holiday special it says the run "is not scored, and it does not count toward the leaderboard", in place of the points line. The level's `after` adds the sourced pavlova fact: it is named after Anna Pavlova, and Australia and New Zealand dispute it.

### Act 2: Sleigh Stage (`launch` + `kick-stage` + `deploy`)

*Superseded in part by "The emergency delivery (16 Dec 2026)": the presents now land at Father Christmas's igloo at the North Pole, the gift cam is 13.5 s, there is no XG and no 3D site, and Father Christmas no longer crosses the screen.*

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
- **Graphics:** in HD the LC-1 evening look `lc1-desert` (`EVE_LOOK` in `src/gfxTiers.ts`, flown as `dusk`). (XG was removed on 16 Dec 2026: with XG chosen it plays HD.)
- **Sources** for the intro and fact cards: Te Ara or Wikipedia on the pōhutukawa, the existing LC-1 and Curie sources, and one December fact already sourced in `content.ts`, "Running Out Of Fingers", Electron's 10th flight, in December 2019.

## 5. Build order (each step ends playable)

1. ~~Level def, the December gate, and Act 2 with gifts as plain deploys.~~ **Done 15 Dec 2026.** The bot finishes with three stars in SD and in XG (`?level=sleigh-stage&auto=1&fast=8`), and `its-business-time` still gets three. `npm run build` and `npm run readme -- --check` pass. Act 2 is the whole level for now. Act 1 is chained in front with `params.then` in step 3.
2. ~~Gift link encode and decode, the recipient view (bot flight plus unwrap card), and share or copy.~~ **Done 15 Dec 2026**, in `src/gift.ts`:
   - **Link.** `#gift=` + base64url JSON `{ v, g, m, f, s }`, and an optional `t`, who it is for (added 15 Dec: it shows on the card and the parachute's label). The chimney count `c` is left for step 4. Gift ids follow the level's deploy list: pavlova, marmite, jandals, rutherford, jersey, socks.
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

## Review fixes (15 Dec 2026)

An outside review of steps 1 to 3 led to these changes:
- **Watching a gift:** the climb runs at ×8 and the deploy at ×1. The keys do nothing while the bot flies. Leaving the launch in any way resets the speed and removes the skip button and the link. A gift link pasted into an open tab reloads the game.
- **The map:** a seasonal level no longer moves the map marker, since its node can be hidden. `&act=2` works only on the dev server.
- **The orbit overlay (2D):** it is painted once per shown frame and only while something is on it, at half size on touch screens, and freed when the scene ends. The gift cam's still backdrop is drawn once.
- **The gift cam:** the presents and labels are bigger and the horizon is higher. Space or a tap skips it after 2 s. A present let go off the line lands "on the roof". A single gift comes down large and centred.
- **One table for the presents:** `GIFT_TABLE` in `xmas.ts`. The XG stack shows only the presents still aboard, in the same colours as 2D. The XG mast lights are round bulbs, and the HD bulbs are dimmer under bloom.

## Going overboard (15 Dec 2026)

The owner asked for three rounds of ideas from an outside designer to make the special "the ultimate Rocket Lab Christmas
experience", with accuracy no longer a rule. The project's other rules stand: no Rocket Lab logos, no invented speech
for real people, nothing trademarked (no named or red-nosed reindeer), carols only as public-domain melodies, and
everything made in code.

### Round 1, built

- **Carols, in `audio.ts`, written with `tune()` and played on bells and sleigh bells (a new `jingle` layer):**
  - `xmas`: Jingle Bells, for Act 1 and the title in December.
  - `xmas-launch`: Deck the Halls, for the launch.
  - `xmas-space`: Joy to the World, for orbit.
  - The result and unwrap cards play `snd.carol()` (We Wish You a Merry Christmas) in place of the win jingle.
  - New effects: `snd.hoho`, `snd.sleigh` and `snd.cracker`.
- **Snow, in a New Zealand summer:** `snowfall()` in `xmas.ts` falls over Act 1, the launch (gone by 6 km) and the title. It is fixed to the camera and offset for its ×4 zoom.
- **The candy-cane Electron:**
  - In 2D, `candyRocket()` repaints the rocket's textures as `xmas_electron_*`, with a holly sprig on the fairing.
  - In XG, stripes wind round the body in `shadeVeh` when `uXmas` is on.
  - The fairing comes off as a Christmas cracker: a snap, red and gold halves, confetti and a paper crown.
- **Wave back:** while Father Christmas passes, ↑ (or a tap) makes him loop the loop, shout "HO HO HO! MERRY CHRISTMAS!" and shower stars. The bot and a watched gift wave for you.

### Round 2, built

- **Act 3, the Chimney Run** (`mechanic: 'chimney-run'`, `src/scenes/ChimneyRun.ts`, chained as the launch act's `then`):
  - Father Christmas has scooped up the parachutes, and the elf rides at the back of his sleigh over a snowy town at night.
  - Space or a tap throws a present forward. It falls on a parabola, and the dotted path and gold ring show where it will land.
  - **The chimneys are the tune.** Jingle Bells' chorus (`JINGLE_BELLS` in `audio.ts`) has one chimney per note of a quarter or longer, and a short note joins the chimney before it. That makes 43 chimneys in about 40 s.
  - The geometry makes a throw on the beat land on the beat: the town goes by at 60 u/s, a present is tossed at 60 u/s and falls at 292 u/s² from y 50 to the chimney tops at 126.
  - A hit (within 5 units, or 9 "in off the rim") rings the chimney's notes on bells, lights the house and puffs smoke. A miss lands on the roof.
  - The scene plays its own backing from its own clock (sleigh bells every beat, the bar's bass), so the game's speed cannot pull the music and the chimneys apart.
  - **Scoring:** a strip of dots shows the tune as played. Three stars for 85% of the chimneys, two for 55%. It never fails.
  - **Ending:** fireworks, every house lights, "MERRY CHRISTMAS, MĀHIA!". The bot hits all 43.
  - `?act=3` on the dev server starts it directly.
- **A Christmas climb:**
  - The poll's stations become COCOA, TINSEL, ELVES, REINDEER and SNOW, with festive NO-GO reasons.
  - Launch control's callouts gain a festive version (`XSAY` in `Launch.ts`). The HUD keeps the real event names, since the level teaches them.
  - In 2D a trail of red, green and gold glitter follows the plume.
- **The gift cam** points on to the last mile. In SD, Father Christmas's pass is lower, so it clears the captions.

### Round 3, built

- **The Chimney Run becomes a rhythm game:**
  - A present now falls for exactly one beat (`TF = 4·SX`, and the fall's G follows from it). A throw on the beat lands on the next beat, and the hint says so.
  - **The sack:** one present a chimney plus 12 spares (`SACK n` on the HUD), so hammering the button runs it dry.
  - **Aiming:** the ring is bigger (14 × 5) and swells on each beat. A bobbing gold arrow marks the next chimney still to ring.
  - **A hit:** the house jumps (scaleY ×1.07), the present drops into the flue, and sparks fly.
  - A second present into a lit chimney goes down quietly instead of breaking the streak.
  - **The town:** unlit houses have dim blue windows and their bulb strings at 35%. Christmas trees fill the two long-note gaps in the street.
  - A clean run says "A PERFECT CAROL!" with twice the fireworks.
  - **Input:** two-thumb tapping (`addPointer(2)`) and the mouse both throw. The sleigh's canvas is redrawn at half size on phones.
  - The scene has its own help panel, and the last card's button says "Play the Chimney Run again".
- **"Your carol, as played":**
  - The Chimney Run keeps its hits (`carol` in `xmas.ts`), and a gift link sent afterwards carries them as `c`: 8 base64url characters, one bit per chimney, validated on decode.
  - The unwrap card shows the sender's 43 dots, "Tom rang 37 of 43 chimneys on the way to you.", and **▶ Play their carol**, which rings the chimneys they hit at the tune's own spacing.
  - A watched gift drops the launch act's `then`, so the recipient's show ends at the unwrap.
- **The unwrap ritual:** the present starts wrapped, "TAP TO UNWRAP · 3". Each tap shakes it with a cracker snap, and the third opens it and plays the carol sting. The message is on a kraft-paper tag.
- **Holiday cards:**
  - Every card with the HOLIDAY SPECIAL badge gets a candy-cane border, a deep green and slow CSS snow (still under `prefers-reduced-motion`).
  - The act and result cards of the special carry the badge and a cracker joke from the crew elf (`XMAS_JOKES` in `content.ts`, original jokes, a fictional teller).
  - The result card notes that the stars are the fewest of the three acts.
- **Title:** a "n SLEEPS TO CHRISTMAS" line (MERRY CHRISTMAS! on the 25th, STILL CHRISTMAS UNTIL THE 31ST after), and Father Christmas's sleigh crosses the sky every 23 s with sleigh bells.
- **Act 1 in costume:** gulls wear Santa hats, and sheep and rams wear felt antlers with a gold bell (`costumes()` in `xmas.ts`, kept on their heads each frame).
### Round 4: the leftovers, built

- **Act 1:** fairy lights hang between neighbouring props on the same stretch of ground (`lightString()` in `xmas.ts`, a bulb every 6 units in red, green, gold and blue, twinkling in two sets). The presents you pick up follow you in a line (`conga()`), each a few steps behind the one before, and the pavlova wobbles.
- **The climb, 2D only:** above 80 km, an aurora in three ribbons (green, blue, pink) sways behind the rocket. Once the fairing is off, a Christmas tree drawn in fifteen stars with faint constellation lines fades in between the left panels and the rocket (`climbSky()`).
- **The map:** the holiday special's stop is a red bauble with a gold cap, swinging. Father Christmas's sleigh crosses the view every 25 s (`sleighTexture()` in `xmasOrbit.ts`, shared with the title).
- **Link preview:** crawlers read `index.html`'s tags and run no script, so the `holiday-preview` plugin in `vite.config.ts` swaps them in a build made in December. `XMAS=1` forces the swap and `XMAS=0` turns it off. The preview is `public/og-xmas.jpg` (1200 × 630, from the Chimney Run, retaken with the dev recorder). The next build after December swaps back, so deploy once in January.

### Round 5 (Fable round A: fun and memorable), built

- **The fifth reindeer, a running gag:** a sheep in felt antlers.
  - At the end of Act 1 it trots up and hops onto the sleigh ("Baa?"). The result text: "A sheep in antlers got aboard. Nobody checked."
  - The poll's REINDEER NO-GO is "that reindeer is a sheep", and in 2D a sheep in antlers trots across the pad (`sheepOnPad` in `Launch.ts`).
  - It flies at the front of Father Christmas's team (`sleigh(…, sheep)` in `xmasOrbit.ts`), in orbit and over the town. In orbit "…baa." follows his greeting, and in the Chimney Run it baas on every 8-streak.
  - The final card says "Pulled by four reindeer and one sheep", and the unwrap card "Delivered by four reindeer and one sheep."
- **Act 1's payoff** (`loadSleigh` and `sag` in `Platform.ts`):
  - At the sleigh, the presents in the line hop into the sack one by one with bells, and the sleigh squashes on each.
  - A pavlova that went soft sags and drips behind you, and lands in the sack with "…squelch.".
- **An elf asleep in the fairing** (`sleepyElf`, 2D): after the ELVES NO-GO always, otherwise one flight in three. He tumbles out of the cracker fairing ("z z") and drifts down under a red parachute. The callout: "ELVES · found him. He is fine. He has a parachute."
- **The secret present, a lump of coal:** emptying the sack in the Chimney Run throws one last box, the coal (`COAL` in `xmas.ts`, colour 6 in the XG shader). From then on it is in the send picker (`localStorage c2o_coal`); a link always opens it. The unwrap says "Pure carbon. In this game, that is the highest compliment."
- **The Chimney Run:**
  - A present that crosses chimney height at a town tree lands under it ("UNDER THE TREE!"), keeping the streak. All of them: "EVERY TREE IN TOWN!".
  - **The finale**, on the scene's own clock (`sched`, so game speed cannot cut it short):
    1. The town stops scrolling, with seven more houses at the end of the street.
    2. Your carol plays back as fast one-oscillator chimes (`snd.ting`) while the dots pulse in step; missed chimneys stay silent.
    3. The rest of the street lights up.
    4. The sleigh climbs away, then crosses the moon in silhouette.
    5. Fireworks, plus a gold burst on the moon for a perfect run.
- **"Out-ring them":** a gift link carrying a carol offers "Out-ring Tom: play the Chimney Run". It starts the third act alone, with the sender's count on the HUD and "ONE UP ON TOM!" when you pass it. Its end card can send a present back with your own carol.
- **Fixes:**
  - the town's doors (a line lost behind a comment);
  - the carol is cleared at each run's start;
  - the wave hint clears once he has gone by;
  - on touch, only a tap in the upper half waves;
  - the per-frame listeners of `costumes()` and `conga()` are removed when the scene shuts down (a restarted scene keeps its listeners).

### Round 6 (Fable round B: sound, feel, XG, the first and last ten seconds), built

- **A cold open for Act 1** (`coldOpen` in `Platform.ts`):
  - for 1.8 s only the sea plays;
  - sleigh bells, and the sleigh (sheep in front) crosses the sky;
  - "HO HO HO" at 1 s;
  - the line "Christmas Eve. Five presents, one sleigh, one pavlova.";
  - then Jingle Bells.
  - The controls are live from the first frame, so nothing is charged to the player.
- **Comic silence at the sleigh:**
  - The band stops as you reach it.
  - Each present lands with a bell and a small shake; the sheep trots up on six ticks, hops aboard, and its "Baa?" lands in quiet.
  - A held beat before the card.
- **The band joins in** (Chimney Run):
  - A count-in over the lead-in bells (D, D, D, G: "3, 2, 1, THROW!").
  - At an 8-streak the chord's third and fifth come in on the off-beats; at 16 a soft bass drum (`snd.kick`) and fuller bells.
  - A miss sends it back to bells alone.
  - A dead-centre hit adds a sparkle an octave up and a tiny shake; a present on a roof knocks snow off.
- **One tune at a time in the finale:**
  - The scene no longer plays the carol itself; the card does, after it.
  - Fewer fireworks, after the replay.
  - A bell chord (G) and "HO HO HO" as the silhouette crosses the moon, then a baa, then quiet.
  - The call moves below the moon, and the "SPACE on the beat" hint goes.
- **Your carol on the send card:**
  - "Your carol goes with it: you rang k of 43 chimneys.", the dots, and "▶ Hear your carol".
  - The result button reads "Send a present · with your carol".
  - A coal found this run comes preselected.
- **Out-ring, paid off:**
  - "LEVEL WITH TOM!".
  - The result names the outcome: "You out-rang Tom, 39 to 37." / "A dead heat with Tom at 37: ring again." / "Tom keeps the bells, 37 to 35. Send one back.".
  - The name is HTML-escaped there.
  - The single act no longer claims "the fewest of the three acts".
- **XG:** the sheep in felt antlers stands by the pad's tree, bobbing (`shaders.ts`, wool material 26.8), so the NO-GO line pays off in 3D too. (Removed on 16 Dec with the rest of the special's XG.)
- **Fixes from the review:**
  - The presents now reach the sack: they leave the line before they fly, where the line had kept pulling them back.
  - The pavlova's drip timer stops.
  - The coal reveal is short and holds for 2.4 s, unoverwritten.
  - The pad sheep baas after the alarm, not under it, and walks between the side panels.
  - The sleepy elf and his parachute are larger.
  - "N presents still missing" at the sleigh, not "parts".
  - The title's and map's sleigh carry the sheep too.
- **Left for another year:** the elf, aurora and star tree on XG's HUD canvas; a sleigh-bell flourish on the share confirmation.

## The emergency delivery (16 Dec 2026)

The owner asked for two changes: drop XG from the special, and give the launch a reason. Fable 5.2 planned it, and it was built the same day.

- **The story.** Father Christmas is five presents short on Christmas Eve, and his sleigh leaves tonight. Only a rocket can get them there in time, so the crew at Māhia put the kick stage on a sledge, the Sleigh Stage.
  - Act 1 loads the presents into it.
  - In Act 2, Electron flies them to a polar orbit and the kick stage drops all six at his igloo at the North Pole.
  - In Act 3, he flies them back down to Māhia with the elf aboard.
  - The six towns (Gisborne, Wairoa, Dunedin, Auckland, Long Beach, Wallops Island) are gone.
  - Father Christmas no longer passes on the same orbit. He waits at the Pole, and the wave moved to the gift cam.
- **The orbit picture.** A North Pole marker sits on top of the Earth: an igloo and a striped pole (`xmas_pole`, in `xmas.ts`). Every present released curves round to it, never straight down.
- **The gift cam** (`xmasOrbit.ts`) is now a ground view of the North Pole at night.
  - **Backdrop, drawn once:** an aurora drawn as sharp strips, ice ridges, snow, the igloo, the Pole with its sign, and the sleigh parked with its four reindeer (`sleigh()` takes `parked` and `driver: false`).
  - **The presents:** each comes in through the air in a sheath of fire. Then each comes down under a parachute into two rows on the snow, with a bell on each landing.
  - **Father Christmas** stands by the door on foot (`fatherChristmas()`). He cheers each landing in, and the player can wave to him (↑, or a tap on the sky; a tap low skips).
  - **The sheep:** the stowaway comes down last on a green parachute to the front of the team. It baas, and "That is not a reindeer." follows.
  - **A present released off the line** lands on the igloo's roof.
  - **Timing:** the cam runs 12 s for the level's six presents and 7.6 s for a gift link's one.
- **The cold open** of Act 1 is now the call from the Pole: "North Pole calling Māhia: five presents short. The sleigh leaves tonight." The sleigh no longer flies across, since he is at the Pole. A "NORTH POLE · Express · tonight" board stands before the goal.
- **The copy** changed on the intro, how-to-play, after and result cards of all three acts, on the gift-link cards ("FROM ORBIT, VIA THE NORTH POLE"), in the NO-GO poll ("a snowdrift across the igloo’s door") and in the callouts. There are three new cracker jokes.
- **New stated facts:**
  - It's Business Time's orbit was inclined 85°, so it passed within five degrees of latitude of the North Pole on each lap. The inclination is on the Rocket Lab mission page; the highest latitude reached equals the inclination (Wikipedia, Orbital inclination).
  - There is no land at the North Pole, only drifting sea ice (Wikipedia, North Pole).
  - Both sources were added to the level.
- **XG removed.** The special's launch plays in HD when XG is chosen (`gfxTiers.ts`, `Launch.ts`). The Christmas shader code (the pad's tree, lights, wreath, sheep, the candy-cane Electron and the presents on the stage) is deleted. `shaders.ts`, `engine.ts` and `launch3d.ts` are back to what they were before the special.
- **Checks:**
  - The three-act bot gets three stars with SD, HD and XG chosen, and XG plays the HD look.
  - It's Business Time in XG still gets three stars in 3D.
  - A gift link plays to the unwrap card.
  - Build and readme check pass.

## The phone call, and smoother fire (16 Dec 2026)

- **The phone call** (`src/scenes/XmasCall.ts`). Before Act 1, Father Christmas rings Peter Beck from the North Pole and asks for help.
  - **The screen** is split. On the left is the inside of the igloo, with the nice list, an aurora through a round window, an empty sack tagged "5 MISSING", and Father Christmas on a red telephone. On the right is an office in Auckland on a summer evening, with Electron on the pad at Māhia on a screen and Peter Beck (the game's portrait) on the phone.
  - **The call** plays as eleven subtitled lines. The one who is not talking is dimmed.
  - **Controls:** Space or a tap moves on (a press while a line types finishes it), and Enter, B, or a tap on SKIP at the bottom right, skips. The map tune and the sea are silent during the call. The bot lets it play at double pace.
  - It plays once a page load. The Platform scene launches it over itself, paused, so Act 1's clock does not run during the call.
  - **The owner's exception.** The owner asked for this on 16 Dec 2026, as the special's one exception to the rule that real people are given no invented speech. The words are made up and the level's `after` says so. The one real thing in the call is the hat: Beck ate an Electron cap on video in March 2021, as the going-public level tells. Nothing in the call is unkind or puts a claim about the company in his mouth.
- **The fire on the gift cam** was a stack of hard triangles and looked blocky. `plasma()` now draws a tail of soft overlapping glows that cools from white through gold to red and wobbles. It has a hot bow in front and short spark streaks along it. It respects the cam's fade.

## Fable review round C, and the last chimney (16 Dec 2026)

A third Fable review, all fixed:
- **Bugs.** The cold open's line ran off the screen; after the call it is now "Five presents. One Sleigh Stage. Go!", and on a replay the long line on two lines. The call's skip zone now sits under its SKIP label (bottom right), its words are Phaser text so they stay sharp on a phone, and a press mid-line finishes the line. No map tune or sea under the call. The gift cam runs 13.5 s, the reindeer line sits clear of the wave's greeting, and no wave after the sheep lands. Skipping the cam no longer plays every remaining sound at once. The gift cam's skip hint moved to the bottom bar, clear of the page's corner buttons. Out-ring (a gift link's Chimney Run alone) saves nothing, counts nothing and has its own short closing line. The fairy lights around the NORTH POLE board are strung once.
- **Story.** Act 2's intro explains the sixth present (a jar of Marmite nobody will own up to packing). Father Christmas harnesses the sheep "after a long look", since he said "That is not a reindeer." It is "his sack" in Act 3. The pad sheep trots back aboard the rocket.
- **The call.** A fixed tag, "A MADE-UP CALL · HOLIDAY SPECIAL". The kick-stage claim is Father Christmas's question, not Peter Beck's promise ("A polar orbit goes right past it. We can try."). The hat line reads "Last time I said never, I ate my hat. So: yes." The Neutron video is in the level's sources. The closing card is shorter and starts "None of it."
- **The last chimney is Launch Complex 1.** The final note of Jingle Bells goes down a stovepipe on the LC-1 hangar (snow on the roof, a MERI KIRIHIMETE · LC-1 banner, a wreath), with Electron in its strongback beside it and a Santa hat on the strongback: "ONE FOR THE CREW!". The final card owns the round trip: "The presents left Māhia at dusk and were back by midnight, by way of orbit and the North Pole. Nobody suggested the road."

## No holds, a real laugh and a music-box carol (16 Dec 2026)

- **No holds.** On the owner's request the special's launch never holds: no station goes NO-GO and Enter does not call a hold, so "HOLD HOLD HOLD" never shows. The festive NO-GO reasons are gone; the sheep in antlers still trots round the pad at T-7, without the alarm.
- **"Ho ho ho"** (`laugh` in `src/audio.ts`) is now a sung voice instead of a filtered sawtooth buzz: a glottal pulse through the formants of a deep "o", a breathy "h" before each syllable, a pitch that falls through the laugh, vibrato, jitter, a chest resonance and a short room, then sleigh bells.
- **The closing carol** (`snd.carol`, played with the result card) is arranged: the tune on a music box, a waltz bass and chords under it, sleigh bells on the beat, and a rolled C major chord with a low C and a last shake of bells to end.

## A quicker climb, and no second look at the stage (16 Dec 2026)

- **Fairing to SECO** runs at ×32 in the special (`warpFor` in `Launch.ts`), slowing to ×6 while the hot-swap is due, ×3 in the last 260 m/s and real time in the last 90 m/s. With the bot it went from 48.6 s to 13.9 s, and SECO still lands on the 500 km apogee.
- **After the gift cam** the act used to fade back to the kick stage in orbit for about two seconds before the card. Now the cam keeps its last picture (`XmasOrbit.hold`) and the card follows in a quarter of a second.
- **The flash at the end of the gift cam.** The cam faded out over its last half second, so the kick stage in orbit showed through before the card. The cam now holds from the start of the act (`hold` set in `deployStart`) and never fades out.

## The crew elf rides to the Pole (16 Dec 2026)

On the owner's request the crew elf is the seventh and last payload (`ELF` in `src/xmas.ts`, last in the Act 2 `deploy` list). It rides beside the presents on the kick stage (the `xmas_curie<n>e` textures, on the orbit picture and the deploy dial), is released like a present, falls to the Pole on the orbit picture, and on the gift cam comes down under a green parachute and lands by Father Christmas at the igloo door, where it waves. So the elf who rides the sleigh in Act 3 got there the same way the presents did. The cam's caption is "SIX PRESENTS AND AN ELF", and the copy of Acts 2 and 3 says seven parachutes. A gift link still carries one present and no elf.

## Fable review round D (16 Dec 2026)

A fourth Fable review, all fixed:
- **SECO a person can hit.** The quicker climb cut the "ENTER · SECO" prompt to half a second, still at ×4 at the cut. Now the warp is ×10 from 900 m/s to go, ×3 from 420 and ×1 from 260, and in the special the prompt shows from 900 m/s to go. Fairing to SECO is about 20 s (51 s originally).
- **Holds, gone everywhere.** The count says "Every station is GO for Christmas", and the help panel has its own Sleigh Stage page with no hold row. The reindeer cracker joke lost its set-up and was replaced.
- **The last chimney.** "ONE FOR THE CREW!" stands for 1.1 s before the finale's call, with sleigh bells; the one laugh is the one over the moon.
- **Sound.** The laugh is turned down to sit with the bells and the baa. The result card's carol has its own gain (`stopCarol` in `src/audio.ts`): it fades when a tune starts, the loops stop, or a gift card plays a carol of its own. Its beat bells stop at the last chord.
- **The elf.** The sleepy elf from the fairing is tinted and says "wrong elf. The crew elf is still aboard." The crew elf is bigger on the gift cam, lands left of Father Christmas with its label on its left, keeps a small green canopy as it folds, and lands clear of the presents when rushed. The launch's name card calls it "Payload 7 of 7 · riding the kick stage", and the result says "All six presents, and then the crew elf, released…".
- **Story.** Act 3 opens with eight parachutes (the sheep's counts), and "Hop on, elf" comes before the flight. The footer says "at the igloo" when any present landed on it.
- **Phone.** The gift cam's header, caption, footer and hints are Phaser text, sharp at the half-size overlay. The call's "A MADE-UP CALL" tag is 4.6 and fully opaque.
- **Cost.** The held last picture is painted once, not every frame under the card, and the PAYLOAD DEPLOYED banner is no longer drawn beneath it.


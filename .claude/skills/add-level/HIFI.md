# Give a level the hi-fi look

The hi-fi layer is a cinematic look any level can opt into: deep parallax with haze, Light2D lighting with generated normal maps, reflections, particles, shader-drawn sprites (a rocket plume, a re-entry shock layer, an electric arc) and one post pass (bloom, grade, vignette, grain, heat shimmer and, where the look asks, light shafts, a lens streak, pressure waves and shake). How it works is "The hi-fi layer" in [docs/ARCHITECTURE.md](../../../docs/ARCHITECTURE.md). Read it, and the worked example for your kind of scene, before step 1:

| Scene | Worked example | Look |
| --- | --- | --- |
| Platform | `going-public` (indoors, dawn), `workshop` (indoors, night), `lc-1` (outdoors, storm), `factory` (indoors, a bright hall by day), `no-time-toulouse` (a night street with the Moon, then lit rooms and a dark gallery) | `listing` in `src/hifiLooks.ts`, `src/looks/workshop.ts`, `src/looks/mahia.ts`, `src/looks/factory.ts`, `src/looks/control.ts` |
| Launch control | `atea-1` (its own site), `its-a-test` (a site shared by many flights: one drawing, a `Day` of light per flight) | `src/looks/mercury.ts`, `src/looks/lc1.ts`; the way up is shared in `src/looks/flight.ts` |
| A single-screen mini-game | `rutherford`; `return-to-sender` (one fall through three lights: the look moves its own grade and ambient with the altitude) | `src/looks/stand.ts`, `src/looks/reentry.ts` |
| A scene that is all interface | `pics-or-it-didnt-happen` (panels and graphs stay in the world and glow; words go to the HUD), `four-channels` (the same, with a room lit by its own lamps and faces kept on the HUD), `seven-diaries` (a window that keeps the level's clock), `outback-delivery` (a map: its light is the day and night of the real hour), act two of `paschens-law` (a plot made an instrument; its arc is a shader sprite, with the plain zigzag as the stand-in) | `src/looks/groundtrack.ts`, `src/looks/review.ts`, `src/looks/edit.ts`, `src/looks/diary.ts`, `src/looks/lab.ts` |
| A pad seen on a console, round the clock | `two-hemispheres` (two pictures, each under its own local time; the room is a bezel laid over them), `victus-haze` (one picture, a winter day from before dawn to a night launch) | `src/looks/twopads.ts`, `src/looks/haze.ts`; the pad picture is shared in `src/looks/padview.ts` |
| A single-screen scene in two rooms, one look per act | `eat-the-hat` (a bright factory hall for the walk; a dark stage, lit ribs and blue floor lights for the table), `return-on-investment` (one afternoon twice: a yard from the side with the sun in frame, then the same water from above, where the light shows as shadows, glitter and wind on the surface) | `src/looks/hat.ts`, `src/looks/yard.ts` |
| Ride | `find-the-launch-site` | `src/looks/farm.ts` |
| The title screen | `Title.ts` (space redrawn, the rocket lit by Light2D, every word on the HUD camera) | `src/looks/title.ts` |
| The world map | `Map.ts` (sea and land on separate layers, both computed point by point from the plain map's coastlines to look like a satellite picture; names, pins, nodes and tags untouched) | `src/looks/map.ts` |
| Launch control after sunset | `lc-2` (dusk), `haste` (night), act one of `paschens-law` (dusk at Māhia): the site's plain drawing in the dark under its own lamps, a sky for the hour | `src/looks/evening.ts` (shared), `src/looks/wallops.ts`, `src/looks/lc1.ts`; named in `EVE_LOOK` in `Launch.ts` |
| Platform, outdoors by day, with things that light up on a cycle | `archimedes` | `src/looks/stennis.ts` |
| A single-screen scene over one scrolling tile | `street-sprint` (the tile taken apart so the buildings pass more slowly than the kerb) | `src/looks/sprint.ts` |

The look changes how a level looks, never what it says or how it plays.

## Steps

1. **Take the before shots.** Start the dev server, open `?level=<id>` in a visible Chrome tab and capture the game canvas at three fixed moments (start, middle, the level's set piece) with `__g2o.game.renderer.snapshot`, posted to `/__rec?ext=jpg&name=hifi-before-<id>-<moment>`. Done when the three files are in `recordings/`.

2. **Choose the light.** Pick a time of day and weather the chapter really had (`going-public` is dawn because the bell rang at 9:30 a.m. New York, 6:30 a.m. in Long Beach). Done when the choice has a source or follows from one.

3. **Write the look.** Write it in `src/looks/<name>.ts`, list it in `LOOKS` (`src/hifiLooks.ts`) and name it from the scene (a platform or ride theme's `hifi: '<name>'`; `SITE_LOOK`, `LEVEL_LOOK` or `EVE_LOOK` in `src/gfxTiers.ts`; `LOOK` in `Hotfire.ts`, `FaultFinder.ts`, `DualCount.ts` or `CountdownRace.ts`; a theme's `hifi: '<name>'` in `EditBay.ts` or `SlotFinder.ts`). Build the backdrop from the same drawing code as the plain one, so every object and word stays: give the plain function a `part` argument with `parts()` (`art.ts`) and draw its shell, its things and its lights separately, back to front. Keep text-bearing layers in front of light shafts. If the mechanic had no look before, set its rule to `hd: true` in `src/gfxTiers.ts` and run `npm run readme`, so the free-play list and the README show HD. Done when the level's plain objects and text all appear in the after shot and the console has no warning from `hifi()`.

   **A scene the layer has not met yet** opts in with a few lines, never a second engine: call `hifi(this, LOOKS[…])` first in `create()`; ask for each backdrop texture through `hf.key()` so the look can redraw it; `hf.tag()` the objects a look needs to slot its own between; `hf.set()` the numbers the look animates from, each step; end `create()` with `hf.ready({ hud: [...] })`, naming everything that must stay crisp. Then add the scene to the table in the architecture doc.

4. **Prove it plays the same.** Run `?level=<id>&auto=1` and read `window.__g2o.last`: three stars, as before. Run one other level of the same mechanic the same way and confirm it is unchanged with no hi-fi objects alive. Done when both bots finish with three stars and `npm run build` passes.

5. **Prove it runs.** Measure `game.loop.actualFps` (or frame intervals) over 20 s or more with the player moving, with the look on and with `?hifi=0`. Done when the look holds the display's refresh rate, and the numbers are in your report.

6. **Check the fallbacks.** Press `G` (standard graphics) and restart the level, or open `?hifi=0`: it must look exactly like the plain theme. Compare a shot with your before shot: a plain backdrop function that gained a `part` argument is the usual way to break this (`tex()` passes the width as the second argument, so register it as `(c) => fn(c)`). Open `?renderer=canvas`: layers and animation stay, lighting and the post pass are skipped, nothing breaks. Done when both are checked.

7. **Show it.** Take the after shots at the same three moments (`hifi-after-<id>-<moment>`) and put each pair in front of the owner. Commit with a message that names the level.

## XG: a platform theme's set in 3D

A platform theme can also have its place drawn by the 3D renderer in XG graphics, under the play (Archimedes, theme `stennis`, is the worked example). How it fits together is "Platform levels in XG" in [docs/ARCHITECTURE.md](../../../docs/ARCHITECTURE.md). The theme needs its HD look first: XG keeps the look's lighting of the sprites.

1. **Look at the real places first.** Find photographs of what the level shows (a search in Chrome is enough; keep the captures in the scratchpad, never in the repo, since only mission patches may be committed) and have them reviewed against the game's shots by an art director: Archimedes' set was rebuilt from such a review (the sideways-firing engine became a silver engine with a blue bell, a Mach disk and an orange tail; LC-3's water tower is navy, not white). Say on screen and in the code where the game stylises.
2. **Lay the set out from the plain backdrop.** Every landmark and word of the theme's plain layers gets a place in depth. A thing that should pass as it does on the HD layer `w` units wide stands at the depth where its parallax matches: the layer scrolls `w − 320` units over the level, so its factor is `k = (w − 320) · 0.08 / (level width in metres − 25.6)`, its depth `z = −BACK · (1/k − 1)`, and a point at `X` on the layer goes at `x = (0.08 X − 12.8) / k + 12.8` metres, `0.08 / k` metres to each of the layer's units. Nearer or farther is fine where it reads better (Stennis puts the A-3 stand across the water).
3. **Write it.** A set number in `PLATFORM_3D` (`src/gfxTiers.ts`); its boards and lettering in `SIGNS` and its light, weather and exposure in `SETS` (`src/scenes/platform3d.ts`); its groups' boxes in `plGroups()` and a `pl<Set>(p, best)` in `src/gfx3d/platform.ts`, each group behind its own `NEAR(...)` box, called from `plSD()` for its set. Then `npm run readme`. Done when the level opens in XG with no shader error in the console and every plain object and word is in the picture.
4. **Check it** in a visible tab, or add `&fast=2` to the address so the game keeps stepping in a hidden one: `window.__plat3d.shot()` for pictures at the start, the middle and the set piece; `window.__platDbg` to time its parts; the bot's three stars in SD, HD and XG; and the cost at the engine's starting scale (`eng.scale = 0.72`), which should stay near the drive's.

## Rules

- **Everything is drawn in code.** No downloaded images, textures or fonts.
- **Never scale or move a physics body** for an effect; animate a stand-in or rotate. That keeps the bot's run identical. Shake with `hf.shake()`, which moves the picture and not the camera.
- **A shader sprite needs a stand-in.** `hf.fx()` gives nothing without WebGL: keep the plain sprites it replaces and hide them only when it is there.
- **The HUD stays crisp:** anything with scroll factor 0 goes to the HUD camera via `ready()`; a single-screen scene names its HUD in `ready({ hud })`.
- **Looks read `hf.state`, not the scene.** If a look needs a number, the scene hands it over with `hf.set()`.
- **A quality bar, not a copy.** Aim for the polish of a modern big-budget game; use no other game's logos, fonts, characters, interface or recognisable art.

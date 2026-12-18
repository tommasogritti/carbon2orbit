# Run the factory floor: research note and recommendation (14 Dec 2026)

For the level idea in `PROJECT_SPEC.md` §17, "run the factory floor". No game code was written for this note.
Part 1 is what the two videos show, with timestamps. Part 2 is what this game can draw and what it costs. Part 3 is what comparable games teach. Part 4 is the recommendation. Everything in part 4 is a proposal; whatever the videos do not show is marked **game's own**.

## Sources and how they were read

- **RL**: Rocket Lab, "Working At Rocket Lab | Factory Tour with Peter Beck", 47:44, published 2 Dec 2026 (US Pacific): https://www.youtube.com/watch?v=VOqsEHfkqOI. The uploader's caption track was read in full (412 segments, in the Browser pane's transcript panel) and about 35 frames were looked at in the player at the timestamps below. It was not watched end to end frame by frame, so "not seen" below means "not in the captions and not in the sampled frames".
- **SRC**: Sourcery with Molly O'Shea, "RKLB Factory Tour: Satellites, Spacecraft & Mission Control", 24:49, published 26 Aug 2026: https://www.youtube.com/watch?v=RTcF6jqrTYs. Auto-captions read in full (217 segments), 8 frames looked at. Its description calls it tour 1 of 2 (tour 2, propulsion and engines, was not looked at).
- Nothing was downloaded; no frame, caption file or logo is stored. Speech is paraphrased throughout. Captions are imperfect (RL's own track has mis-hearings), so any wording that would go on screen must be re-checked by ear.
- Repo: `docs/ARCHITECTURE.md`, the add-level skill (`SKILL.md`, `NEW-MECHANIC.md`, `HIFI.md`), `src/gfxTiers.ts`, `src/gfx3d/` (`engine.ts`, `hull.ts`, `platformIndoor.ts` headers), `src/content.ts` (`factory`), spec §2, §6, §9, §10.8, §15, §17, and the owner's memory notes on cold reads and XG performance.
- Comparable games (part 3) are discussed from general knowledge of them, not from new research for this note.

## 1. What the videos show

### 1.1 RL: the Auckland Production Complex (the "original facility", RL 2:40)

Stops in the order the tour makes them. The tour is not a straight walk down the line: it starts upstairs, comes down to the floor at about 27:00, and the cut between stops hides the route. **The plan positions of the stations relative to each other are therefore not established by the video**, apart from the few "over there" remarks noted.

| Time | Place | What is said (paraphrased) and seen |
| --- | --- | --- |
| 0:14–0:27 | Mezzanine behind full-height glass, looking down the hall | Beck points out mechanical production (pre-production of valves and small parts) "over there" and the main Electron production line "in the distance". Seen: a long white hall, steel portal frames, a grid of round high-bay LED lights, silver ducting along the left wall, a row of glass-fronted rooms under a white mezzanine slab on the left, dense benches and racks on the right, large black panels with white lettering high on the far wall, hanging national flags (a US flag is clear at 43:10). |
| 1:24–3:54 | Employee entrance and lobby | Flown hardware on show: the first recovered Electron stage (splashed down, not caught); a frame of the remove-before-flight tags of flight one, taken home by an employee and given back mounted. Beck says the black walls, logos, pictures and flight hardware are meant to be the same at every site, and puts the company's factories at about 13 acres in all. |
| 4:35–7:24 | Engineering floor (upstairs offices) | A model of the CAPSTONE spacecraft built by the composites team and stood in the middle of the engineering floor during the project; a Rutherford vacuum engine, an early serial with a welded nozzle extension (newer ones are a one-piece print). |
| 10:51–13:22 | Same area | The blender and hat (Eating the Hat); two plaques matching ones on the ESCAPADE spacecraft; the flight-one termination paperwork with its two tick boxes. |
| 13:22–13:35 | A white door with a "Fire action" notice | They leave for the shop floor. |
| 14:49 | Looking down at the floor | The host points out a reaction wheels room below. |
| 19:04 | Mezzanine | Beck looks out at the launch vehicles on the line (not shown closely in the sampled frames). |
| 21:06 | Meeting table | Printed meeting rules, a set on every table. |
| 22:50 | Corridor, charcoal wall | The Electron mission wall: one framed poster per mission, nearly full. |
| 23:51 | (said) | On a launch day as many of the team as fit go into mission control to watch. |
| 27:08–28:06 | Floor: a white wall board | Titled "Auckland Production Complex Visual Management Board" (27:17, also legible on the board). Its content is blurred in the video. Said to carry every vehicle's production status. Under it a row of small black holders and a red tray; beside it a glass room with a large ring on a red wheeled stand. |
| 29:33 | Floor | A door marked as a Space Systems room: not entered, not shown. |
| 33:47 | Floor: bench | A shadow tool board, white with red and blue handled tools, headed "VI - S2L4 LOWER", every tool with its outline; wash bottles on a black bench top. |
| 34:36–38:15 | Floor: a kick-stage stand in front of a grey roller door | "Stage three" for an undisclosed customer: a white round deck with a gold edge band, Kapton tape on a honeycomb panel, torque stripes, red harness ties. A big red tube-steel ring fixture behind; shelves of clear lidded bins. |
| 38:15–38:54 | Composites area: Rosie | A long gloss-black carbon stage lying horizontal on a low wheeled cart, beside a glass enclosure, on a red floor; grey roller doors behind; silver extraction ducting. Close-up of a spindle with a white cutter working the black tube inside a white enclosure. Beck: Rosie does the trimming, riveting and sanding nobody likes; the hand lay-up is "over to this side". |
| 39:03–40:33 | Composite laminate room | A room behind white walls and glass doors, entered past a wall-mounted vacuum cleaner and brooms on a shadow board; blue tacky mats at the doors; a door lettered "MOULD PREP"; green exit signs. Inside (through the door): people in dark blue coats at a long mould on a red-and-yellow stand. Said: raw carbon is laid into moulds by hand; fibre is strong only along its direction, so the lay direction matters. |
| 41:58–42:23 | Glass room off the red aisle | Small valves, pipes and tubes are built here and go "over to the main integration area". The manifold with nine outlets to the engines is nicknamed the "nonopus"; a valve goes in its side, it is insulated, then it goes to final assembly. Seen: a long straight aisle with a glossy red floor, glass rooms on the left, black cabinets and bin racks on the right, a wire parts cage, a black wall with white lettering at the far end. |
| 43:21 | Stores | Fasteners, washers, O-rings and seals; tall dark racks of bins (first seen behind them at 27:15). |
| 45:06–45:25 | Outside a glass room, upstairs gallery | Reaction wheels each ship in their own foam-lined box. |

Not in the captions or the sampled frames: a cure oven or autoclave, engine assembly (the existing `factory` level's sources put Rutherford build in California), a fairing, tank welding, a test cell, a clean room for spacecraft. The oven of the 2019 level has its own sources there.

**Look of the place (RL).** White walls and white steel; a pale, glossy sealed floor that mirrors the lights; **red** for walkways and aisles (solid red lanes, a darker edge line), for every jig, trolley, stand and ring fixture, and for column guards; black for feature walls, cabinets, bench tops and the rockets themselves; clear plastic bins on dark shelving; silver spiral ducting; yellow only on wheel guards and hazard corners; blue tacky mats at clean-room doors. Staff in black T-shirts on the open floor, dark coats in the laminate room. Even, shadowless LED light from a grid of round high-bay fittings, long recessed panels in the glass rooms; no daylight seen on the floor except behind the lobby. Signage: wide sans-serif capitals, white on black for walls, black on white for doors and boards. Scale cues: the stage on Rosie's cart is several people long and about waist-to-head high on its cart; the hall is two storeys with a mezzanine walkway behind glass.

### 1.2 SRC: Long Beach headquarters

| Time | Place | What is said and seen |
| --- | --- | --- |
| 1:00–1:44, 15:11 | Lobby | A dark room: charcoal walls, a black ceiling with points of light, red light strips along angular benches and soffits, a floor inlaid with pale orbit lines, a company timeline along one wall, lit display cases. |
| 15:11–16:23 | Mission control | One of five; mostly satellite operations. ESCAPADE and CAPSTONE were run from here, handing over to New Zealand round the clock. A CAPSTONE engineering unit stands behind them. |
| 16:50–18:36 | Satellite manufacturing, seen from an aisle through glass and red-framed partitions | Beck calls it a production line: a spacecraft starts at one end and moves to the other. Several buses for one customer in the background; a small tent is the electric-propulsion integration and test area. Open-plan desks with red dividers stand right beside the glass. |
| 19:26 | Aisle | A vending machine for build consumables (tape and the like), so nobody queues at a store room. |
| 20:04–20:41 | Aisle | A thermal model of a customer spacecraft with aluminium blocks for thermal masses, behind red rope; vibration, shock, environmental and functional testing are all done in this building (not entered: gowning takes too long). |
| 21:53 | Clean room, through glass | LOXSAT for NASA: a silver foil-wrapped sphere of liquid oxygen on top of a bus with dark solar panels on gold foil; people in white coats and hoods; a perforated roller door; mission emblems on the wall; a white grid ceiling of light panels. |

SRC shows a second, different floor (white, colder, people gowned, the work behind glass). It is the natural second theme for the mechanic, not part of this level.

### 1.3 Open points

- The RL host is addressed by a first name in the captions; no source read here gives her full name or role. Under CH4 she would need opt-in. Until then: an unnamed visitor, or left out.
- Which Electron was on the line on the day of filming, the filming date, and the floor plan are not given.
- RL blurs the board's content and one object by Rosie (38:26). The game should not guess at either.

## 2. What this game can draw, and at what cost

- **SD** (plain): Canvas 2D textures drawn in code in 320 × 180 units, flat fills, gradients, thin outlines. Cheap everywhere. A single-screen scene is the cheapest case.
- **HD** (hi-fi layer, `hifi.ts`): Light2D with generated normal maps, shadows, mirror strips, glows, one post pass (bloom, grade, vignette, grain). Indoor bright halls already exist as looks (`looks/factory.ts`, `looks/hat.ts`, `looks/bay.ts`). Words and markers go to the HUD camera and stay crisp.
- **XG** (`src/gfx3d`): everything ray-marched from signed-distance shapes, no meshes; temporal anti-aliasing with upsampling, bloom, lens, ACES. `Engine.adapt()` moves the marched resolution (from 0.72, down to 0.28) and the step counts to hold about 11 ms; on iPhones, with no GPU timer, by frame gaps.
- **What XG does well and cheaply here:** a still camera. Quiet the Hull (`hull.ts`) uses an **oblique parallel view**, so every HUD box lands on its place on a chosen plane and the temporal filter reprojects exactly; it measured 7–9 ms at full scale. Rooms already have a kit (`platformIndoor.ts`): floors that reflect the last frame, soft shadows, lamps with glow scaled to exposure, glass, boards and lettering, materials. The 2019 Auckland hall is set 3 of that kit, seen side-on; carbon tows with a sheen along the fibre are in `hull.ts`.
- **What costs:** many separate props in one distance field (each needs a bounding group; a factory floor is the worst case for this), moving cameras over cluttered scenes, volumetrics, and long start-up work (slice it behind a loading card, `slice.ts` and `loadCard.ts`). Known traps from the owner's notes: no `isnan`/`isinf` in shaders (tripled frame time); never set a canvas blur filter across many fills; test with the GPU timer hidden for the iPhone path.
- The engine has no depth-of-field pass and no path that renders a still scene once and reuses it (checked by search in `engine.ts`). Both appear in the recommendation as new work.

## 3. What comparable games teach (for a level of a few minutes)

- **Overcooked**: the fun of a three-minute round is one body, one thing in the hands, several timers running, and the moment you learn to start the slow thing first. Direct control of a figure reads at once; nobody needs the rules explained.
- **Mini Metro / Mini Motorways**: the whole system on one screen, no scrolling, and a state you can read from across the room. The run ends with the system visibly complete, and the replay of its growth is the reward.
- **Factorio / Satisfactory / Shapez**: the pleasure is watching things you set up run by themselves, and the look of a floor that is busy and in order. Their depth comes from hours of building; that part does not fit a short level, and their research and money layers are what §15 rules out.
- **Opus Magnum**: a finished machine played back as a loop is its own trophy.

What carries over: one avatar and one action; parallel timers as the only source of difficulty; the whole floor always in view; a physical object that grows as the score; a replay at the end.

## 4. Recommendation: "Feed the Line"

One screen, one shift, one Electron. You drive a parts tug around the Auckland floor and bring every station what it asks for, while the rocket takes shape on the line across the middle of the picture. Seen from the mezzanine, as RL's tour first sees it.

In one sentence, what the player does here and nowhere else: **keeps five stations busy at once by carrying the right part to the right place, so that a full-size Electron is put together in front of them.**

### 4.1 Setting

- **Site and date:** the Auckland Production Complex as filmed for RL, published 2 Dec 2026. That makes it a different place in time from Rosie the Robot (2019, side-on, run and jump), and it sits after the 100th Electron (14 Nov 2026) on the map.
- **Player:** a production technician, a game role and nobody real (the precedent is Catch The Stranger's operators). Peter Beck and a visitor can walk the tour's stops in the video's order as figures on the floor, with no words; whether the visitor is drawn waits on 1.3.
- **Sourced:** the stations that exist (stores, laminate room, Rosie, mechanical production, the kick-stage stand, the Electron line, the board), what each does, the nonopus, the look of the place. **Game's own:** the plan layout, every duration, the routes, the tug, what one shift produces, and the hour of day.

### 4.2 Camera and picture

One fixed, high three-quarter view from the mezzanine corner, **the same oblique parallel projection in all three tiers**, so the rules, the HUD markers and the bot are identical and the floor plane lines up exactly (the Quiet the Hull method). The hall is drawn roofless on the camera's side, like a cut-away. The §17 note says "seen from above"; a true plan view would hide what makes the place recognisable (the black rocket, the red jigs, the glass rooms), so the view is from above and to one side.

- **SD:** the floor as a clean drawn diorama: pale floor, red lanes, white rooms with glass fronts, black rocket on red cradles, small figures. Station tags and the route line carry the play.
- **HD:** the same drawing lit: pools from the high-bay grid, the lights and the red jigs mirrored in the sealed floor (the floor's gloss is the place's signature), soft shadows under everything, glow from the glass rooms, bloom on the black-and-white wall lettering kept low.
- **XG:** the hall as a real space under the same HUD. Three things would make it the best-looking level in the game:
  1. **Light in layers, baked once.** The camera and the building never move, so the static hall can be ray-marched once at full quality behind the loading card (sliced), as two or three separate light layers: the high-bay lamps, the glass rooms' own light, daylight through the roller door. Light adds, so each frame is a weighted sum of stored layers plus the few moving things (tug, people, the growing rocket, Rosie's head) marched live against stored depth. That gives soft shadows and a true floor reflection at a phone's cost, and makes the next two points nearly free.
  2. **The scale of the rocket.** Electron is 18 m long. Lying on the line it should span about a third of the screen, with people beside it no taller than its diameter and a bit. The line starts as empty red cradles and ends as a gloss-black rocket with its lettering, built only from parts the player delivered.
  3. **The ending.** When the last part is on, the roller door goes up, daylight comes across the floor (the daylight layer fades in), the rocket rolls out, and then the camera holds while **the player's own shift is replayed as a ten-second time-lapse**: the tug's recorded path streaking round the lanes, stations lighting and going quiet, the rocket assembling. A miniature (tilt-shift) blur top and bottom would sell the model-railway look; it is new engine work and optional.
- **Opening shot:** start close behind the mezzanine glass at eye level, as RL 0:14 does, and pull up and back to the play view while the job card reads. In 2D tiers the same move is a zoom on the drawing.
- **People:** two or three figures per station who work while it is fed and stand back when it waits; that makes station state readable without a word, and makes the floor feel alive.

### 4.3 The loop

Arrows drive the tug along the lanes; **A** picks up or sets down at a bay. Nothing else. The tug carries one thing.

Chains, each taken from what RL says goes where (durations are the game's own):

1. Stores → carbon roll → **laminate room** (lays up, slow) → raw tube → **Rosie** (trims, medium) → finished stage → **the line**. Twice: stage one and stage two.
2. Stores → fittings → **mechanical production** (builds the nonopus, medium) → **the line**.
3. **Dock** → engine crate → **the line** (no wait; a long drive). RL does not show engines being built here, so they arrive.
4. **Kick-stage stand** asks for a harness kit from stores, then releases the kick stage → **the line**.
5. The line accepts parts in build order and shows the next two it wants.

The play is the overlap: a serial player walks each chain end to end and runs out of shift; a good one starts both lay-ups first and does the short runs while they cook. A stage on the tug is long, slow and wide in the turns, so the two stage moves are the level's set pieces and the moment its size is felt.

No money, no buying, no upgrades, no research, nothing kept between plays: a fixed floor, a fixed parts list, a clock. That is how it stays clear of §15's tycoon and economy layer. The board's "cost of delays" (RL 27:29) stays out for the same reason.

### 4.4 Reading it cold (hard requirement)

On the play screen at all times, built on `guide.ts` (`showJob`, `stepLine`, `Check`):

- **The job, one line, top:** "Build one Electron before the shift ends. Bring each station what it asks for."
- **Every station wears a tag in words, with the part's picture:** WANTS carbon roll · WORKING 0:12 · READY: collect stage one · FULL: take this away first. A tag flashes once when its verdict changes.
- **What you carry is named on the tug**, and every bay that will take it lights; bays that will not stay dark.
- **A line on the floor** from the tug to the suggested next stop for the whole first chain, then only after five idle seconds (and always if the coach is on).
- **A strip of steps** along the bottom that is also the rocket's parts list: stage one, stage two, nonopus, nine engines, kick stage; done ones ticked (RL shows no fairing, so the level builds none unless a source for it is added). The same parts appear on the real rocket.
- **The shift clock** as a bar with the two- and three-star marks on it.
- **A guided first minute:** the first chain is done with the line shown and nothing else asking.
- Add the memory note's check to the reviews: an agent that has never seen the level, given only three screenshots, must say what the job is, what to do next and which key does it.

### 4.5 Difficulty and stars

- Minute 1: one chain, guided. Minute 2: two stations ask at once; the tag FULL appears if a finished part is left on a bay. Minutes 3–4: everything is open, the long loads move, and the tour party crosses an aisle once (the tug waits, as it would).
- No fail state during the shift; the only loss is time.
- **One star:** the rocket rolls out, however late. **Two:** before the shift ends. **Three:** with time to spare, set so that it needs two things running in parallel most of the shift (tune it from the model: bot time plus a margin, and a serial player must land on two).
- Target length 4 to 5 minutes at ×1.

### 4.6 The bot

Rules in a Phaser-free model (`src/floor/model.ts`, as `hover` and `hull` do): stations, timers, the lane graph, the parts list, stars, and `plan()`. `plan()` is a greedy scheduler: of the moves available, take the one that starts the longest remaining process soonest, tie-break on drive time; drive by shortest path on the lane graph. Everything is deterministic (fixed timers, the tour party on a fixed timetable). A node script (`npm run floor`) proves three stars for the bot and two for a serial player, so the star line means something.

### 4.7 New work and reuse

| Part | New or reuse |
| --- | --- |
| Mechanic `floor` (scene, model, sim script, theme table) | **New.** Closest scenes to model on: `Hover.ts` + `src/hover/` (model, 2D view, 3D view under the HUD), `CountdownRace.ts` (jobs with dependencies; 147 lines) |
| Job card, step strip, verdict lines, coach | Reuse `guide.ts` |
| Oblique parallel camera with HUD landing on a plane | Reuse the method of `hull.ts` / `hull3d.ts` |
| Hall materials, glass, lamps, floor reflection, lettering atlas | Reuse the indoor kit's code and set 3's shapes where the new camera allows; the set itself is new |
| Carbon sheen on the stages | Reuse from `hull.ts` |
| Loading card and sliced start-up | Reuse `loadCard.ts`, `slice.ts` |
| Baked light layers with live things composited by depth | **New engine work**, the main risk |
| Time-lapse replay | **New**, small once the layers exist (replay recorded state at 30× with the light weights moving) |
| Tilt-shift blur | **New**, optional |
| Second theme (Long Beach spacecraft line, from SRC) | Params and art only, if the mechanic is built to the reusable rule; it is also the throwaway second level NEW-MECHANIC.md asks for |

**Rough cost, in this repo's terms:** about the size of A Different Kind of Flight. Rules, SD and bot first (small: one screen, no physics); HD look (medium); XG set and baking (large, and where the review rounds will go).

### 4.8 Risks

- **Baking is unproven here.** Fallback inside XG: march the hall live as the indoor kit does, with the still camera's exact reprojection; it will look good but cost more and lose the cheap time-lapse. Prototype the bake on one room before committing the look to it.
- **Clutter versus legibility.** A real floor is busy; a readable one is not. Draw the dense benches and racks as quiet mass, and keep saturated red for lanes, jigs and whatever the player must act on.
- **A fetch quest.** If the timers do not overlap, it is errands. The model's serial-versus-parallel gap is the test: if a serial player still gets three stars, the level has no game.
- **Phone size.** Station tags must hold at 320 × 180 units with five stations; test the words on a phone-sized canvas before any art.
- **Layout honesty.** The plan is the game's; say so in `fact` or the result card, and keep each station's look to what RL shows.
- **People.** No speech for anyone; the visitor waits on opt-in.

### 4.9 How §15 reads against XG

§15 lists "3D" as out of scope, and §2 fixes the art as 2D illustration. Yet XG has shipped since late November 2026, is the default where it runs, and §10.19 onward and `gfxTiers.ts` treat it as normal. Taken together, the rule that is actually applied is: no 3D asset pipeline (no meshes, models or textures from files) and no level that exists only in 3D; a level is its rules, playable in SD, and XG is a way of drawing it. This proposal fits that reading: one set of rules on a 2D floor plane, three drawings of it. §15's wording is out of date and worth one line from the owner.

### 4.10 The one alternative: "Draw the Lanes"

The same floor and picture, but the player lays the routes instead of driving them: join stations with lanes (the pen of `pen.ts`), small tugs then run them without help, and the player rebalances as stations ask. It delivers the watch-it-run pleasure of the flow games and a fuller, busier time-lapse. It is second choice because it needs a pointer (weak on the touch pad's buttons and on keys), its state is harder to read cold (the owner's known trouble), a bot for it is harder to make convincing, and with nothing in the hands the scale of the rocket is watched, not felt.

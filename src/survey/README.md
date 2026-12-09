# The tip of the Māhia Peninsula: data

`land.json` is the ground that "Go Find the Launch Site" is ridden over in XG graphics (`src/scenes/Survey.ts`, `src/survey/model.ts`, `src/gfx3d/survey.ts`): a square 6.4 km on a side, from the hills of Onenui Station down to the headland where Launch Complex 1 was later built, with the country round it for the horizon. `scripts/survey-data.mjs` makes it; run it again with `node scripts/survey-data.mjs` (it caches what it downloads in `.drive-cache/`, which git ignores). `land.ts` turns it into the textures the picture and the bike's wheels both read. The rest of the folder is the game's: `model.ts` (the rules, the stars and the bot), `props.ts` (what stands on the land), `track.ts` (how the picture stands the bike on its tyres, and the marks they leave), `thrown.ts` (a spill as the picture shows it, and what the back tyre throws up), `engine.ts` (the bike's engine, as sound) and `score.ts` (the level's music in XG).

## Where it comes from

- **The ground's height:** the LINZ NZ 8 m Digital Elevation Model (2012), released by Toitū Te Whenua Land Information New Zealand under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), through [OpenTopoData](https://www.opentopodata.org/datasets/nzdem/), sampled every 25 m (the model is interpolated from 20 m contours, so there is no more in it).
- **The coastline, the cliff lines, bush and scrub, the reefs that dry at low water, streams and farm tracks:** [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap contributors, through the Overpass API. (The farm tracks are in the file but not drawn: near the tip they are today's roads to the pad.)
- **The far country** (the rest of the peninsula, Portland Island, the mainland across Hawke Bay): the 300 m grid the drive already carries (`src/drive/stages.json`), from the same LINZ model.

## Licence

`land.json` is a derived database of OpenStreetMap data and is made available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The heights in it are LINZ's (CC BY 4.0). The rest of this folder is the game's code (MIT).

## What is not from the map

The ground between the model's 25 m samples (smoothed, with a little roughness added so it does not read as facets), the humps and banks and their worn tops (282 of them, raised by `raise` in `land.ts` so there is something to jump off: the real land is smoother than that), the cliffs' faces (the elevation model has none: the ground is cut away seaward of each mapped cliff line, by a depth the game chooses from the fall it finds there), the sea bed and the depth of the water over the reef platform, how wet the ground lies (worked out from the slopes and the streams), the scrub in the gullies beyond the map's outlines, the pasture, its colours and its grass, the tussock, the cabbage trees, kānuka, shrubs, flax, toetoe and rocks and where each stands (`props.ts`, laid out by the ground: trees in groves and along the gullies, flax on damp ground and the cliff tops, shrubs thick on the steeper faces and round the bush), the sheep and their tracks, the survey marks and the places they stand, the shipping container, the trail bike and its rider, the tracks its tyres leave, the rule that scrub, trunks and rocks stop a bike and that shrubs, flax and toetoe give way, the ledges the cliffs are stepped into, the sunset and its weather, and the launch pad and rocket of the last shot (the game's pad from the launch levels, stood where the real one is) are drawn and placed by the game.

## How true the ground is

Measured on 9 December 2026 against a laser survey of the same ground: the Hawke's Bay LiDAR 1m DEM (2020-2021), flown between November 2020 and January 2021 by Ocean Infinity for Hawke's Bay Regional Council, hosted by Toitū Te Whenua Land Information New Zealand and released under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (LINZ's open store: `https://nz-elevation.s3-ap-southeast-2.amazonaws.com/hawkes-bay/hawkes-bay_2020-2021/dem_1m/2193/`, tiles `BJ42_10000_0205`, `BJ42_10000_0305`, `BJ43_10000_0201`, `BJ43_10000_0202` and `BJ43_10000_0301`, 67 MB, read at 2 m). The survey is not in the game or in this repository; neither are the scripts that made the comparison.

How: every point of the game's ground (its own 6.25 m lattice, read with `at()`, the reading the wheels make) is turned back into latitude and longitude the way `scripts/survey-data.mjs` asked for it, then into NZTM2000, and the survey is read there. Land is where both say more than 1 m; of what either calls land, both do for 98.9 %. Differences are the game minus the survey.

| | points | median | nine tenths within | mean | RMS |
|---|---|---|---|---|---|
| LINZ's 8 m model at the file's own 25 m samples | 27,485 | 4.1 m | 9.3 m | +3.1 m | 6.1 m |
| The game's open ground (no hump, no cut cliff, off the rim): 13.7 km² | 351,660 | 4.0 m | 9.1 m | +3.0 m | 5.7 m |
| On and round the humps | 16,425 | 4.1 m | 8.9 m | +2.1 m | 5.5 m |
| Where the cliffs are cut | 30,405 | 9.7 m | 27.2 m | -7.9 m | 15.9 m |
| The rim (the outer 290 m, which fades into the far country's 300 m grid) | 40,640 | 4.9 m | 11.9 m | +2.1 m | 7.5 m |
| All the land in the square: 17.2 km² | 439,130 | 4.2 m | 10.2 m | +2.1 m | 7.1 m |

- **The shape is right.** Over all the land the game's heights and the survey's run together with a correlation of 0.994 (0.996 at the model's own samples), on ground that climbs from the sea to 314 m. No sideways shift shows: the fit is best with the model moved 5 m or less.
- **The error is the elevation model's.** On open ground the game moves the model by a median of 0.4 m (99 % of it by less than 2.2 m: the smoothing between samples, the roughness, the stream gullies), so its 4 m is the model's 4 m. The model was drawn from 20 m contours, and it stands about 3 m above the survey on average (the two use different height datums, which is a few decimetres of that at most).
- **The real ground is rougher.** The median slope over 25 m is 0.39 in the survey and 0.32 in the game (the steepest tenth: 0.74 and 0.63); slope for slope the two agree with a correlation of 0.83. Small gullies and spurs between the contours are not in the model.
- **The cliffs are a guess.** The model has no cliffs (left uncut it is a median of 5.5 m out there), so the game cuts its own seaward of each mapped cliff line, and its cut is a median of 9.7 m from the real face, on average 7.9 m too low.
- **Places.** The pad: the game 101.2 m, the survey 97.6 m (the survey is of the ground after the pad was built on it). The start: 226.9 and 223.8 m. The five marks: 0.2 m under, 6.8 m over, 0.2 m under, 12.2 m over and 3.4 m over. The highest ground in the square is 313.2 m in the model and 313.9 m in the survey, 28 m apart; it is on the rim, where the game shows 301.6 m.
- **A game metre** comes from a sphere of 6,371 km: it is 0.9984 of a true metre north to south and 1.0025 east to west, so the square is 6.39 by 6.42 km on the ground.
- Along straight lines from the start through the marks to the site (4.0 km) the two differ by a median of 5.3 m and at most by 25 m, where the game has carved a stream's gully deeper than the real one.

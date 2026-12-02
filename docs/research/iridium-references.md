# Reference sheet: The space application equation (`iridium`)

What the level draws, and what it must look like, read from Rocket Lab's announcement video, "UPDATE | Rocket Lab's Latest Acquisition" (https://www.youtube.com/watch?v=K3KtOZeORW8, 29 June 2026, 3 min 25 s), at 1080p. Each capture is named by its moment in the video (`m:ss`). The captures stay out of the repository (the add-level skill's REFERENCES.md): they were taken in the session's scratchpad as `refs/iridium-NN-*`, and any frame can be taken again at its time.

The video has three places. The level uses only the first. The others are listed so nothing is drawn from them by mistake.

| Place | Where in the video | In the level |
| --- | --- | --- |
| The factory bay with the whiteboard | 0:00 to about 1:45 | Yes: the whole level |
| A title card with the two companies' logos | about 1:50 | No (logos stay out) |
| A dark room with consoles and a wall of screens | about 2:00 to 2:55 | No: the sum is done at the board, in the bay (game's choice, already in the level) |
| An Earth with Iridium's constellation round it | about 3:00 | No: the board's sketch is the game's own drawing |

## The bay

**Layout** (0:01, 0:09, 1:44). A high, deep hall seen from low down, looking along a row of large white cylinders on the left that recede into the distance. The whiteboard stands at the right, side-on to the camera at about 30°, and Peter Beck stands between the cylinders and the board. Behind, across the back of the hall:

- a band of offices with long glass windows, lit white inside, under a white fascia lettered **VEHICLE INTEGRATION** (0:02);
- strip lights in rows in the ceiling;
- a dark gantry or banner high up that carries a Rocket Lab logo, which the game leaves out;
- red cables hanging in long diagonals from the roof to the cylinders;
- to the right, dark steel racking and a few blue-lit points of equipment.

The video does not say which factory this is. The game does not say either.

**The cylinders** (0:02, 1:44). These are the big round things on the left.

- *Body.* Each is a long white or very light grey cylinder lying on its side, its axis running along the hall. Each is about as tall as a person, or a little more, and sits on a low dark cradle.
- *End face.* The end towards the camera is closed by a dark navy face, slightly domed, with a ring of small bolts round its rim, a pale round emblem near the edge (not legible; the game leaves it off), and a central hub with fittings and spring-loaded rods standing out of it.
- *Hose.* A red hose lies coiled on top of the nearest one.

The faces have no red rings: the red in the picture is the hose and the hanging cables. What the cylinders are is not said in the video and is open: the game draws them plain and does not name them.

**The floor** (0:01, 1:44). Polished grey, slightly blue, a soft mirror of the cylinders and the bright back wall. Darker in the foreground.

**The light** (all bay shots).

- *Hall.* An indoor light with no hour to it. The back of the hall is bright: white windows and ceiling strips, slightly warm. The foreground is dimmer and cool, blue-grey: the cylinders' white bodies read pale grey-blue, and their faces nearly black.
- *Presenter.* Peter Beck is lit by a soft, slightly warm key from in front and a little to camera left, with no hard shadow, which lifts him off the cool hall.
- *Overall.* Low contrast in the hall, a shallow focus that softens the back wall, and a little haze in the air in front of the lights.

## The whiteboard (0:35, 0:48, 1:44)

- *Board.* A standard mobile whiteboard: a white, glossy face in a thin aluminium frame with rounded corners, a pen tray along the bottom edge, and two aluminium legs on a wheeled base.
- *Heading.* Handwritten across the top in thin black marker, in capitals: THE SPACE APPLICATION EQUATION.
- *Terms.* Printed in bold black capitals on white paper strips stuck to the board, each strip with a faint edge and shadow: APPLICATIONS, LAUNCH, SPACECRAFT on the left; SPECTRUM, LONG TIME TO INFRASTRUCTURE, LONG TIME TO CASH on the right.
- *Gloss.* The face shows a broad, soft reflection of the bright back of the hall across its upper half.

The game draws the board face-on (its plain drawing), not side-on: a game choice, so the marker can move over it.

## Peter Beck's dress (0:09, 0:20, 1:20)

- *Blazer.* A royal-blue blazer with a slight texture, the one from the Neutron announcement (the video says so at 0:06). It is pulled on at the start and sits visibly tight across the back and the arms (0:09, 0:13).
- *Shirt.* White, open at the neck, with no tie and a small embroidered mark on the chest. A clip-on microphone is on the placket.
- *Below.* A black belt and dark trousers. Curly hair.

The drawing (`drawPeter`, `tight`) keeps the blue blazer, the white open-necked shirt and the dark trousers. It leaves out the chest mark and the microphone.

## The marker

The video does not show the marker in use; the board's words are already up. The game's blue felt-tip, with red for the sum, is its own choice.

## What each tier takes from this sheet

- **SD** (the plain `bay()` in `src/scenes/Whiteboard.ts`):
  - the hall, the cylinders receding on the left, the polished floor, the board on its stand;
  - **to correct:** the faces' red rim rings (none in the video), and the even bright hall (the foreground is dimmer and cooler than the back);
  - **to add:** the VEHICLE INTEGRATION fascia, the red hose and the hanging red cables.
- **HD:** the light above. A bright, slightly warm back wall that the bloom catches; a cool, dim foreground; the floor's mirror; haze in front of the lights; a soft warm key on Peter; the back wall's reflection in the board's gloss.
- **XG:** still to do. The cylinders' real proportions and fittings need a second search, starting with what they are.

## Open

- What the white cylinders are, and which factory the bay is in.

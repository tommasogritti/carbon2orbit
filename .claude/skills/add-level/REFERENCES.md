# Look at the real thing

Every level is drawn from photographs of what it shows, whatever its graphics: the facts say what was there, the photographs say what it looked like. The result is a **reference sheet**: one entry per thing the level will draw, each tied to a capture or a source. SD, HD and XG all draw from the same sheet; they differ only in how much of it each can show.

## Steps

1. **List what the level will show.** One line per place (wide views for the layout), object (machines, vehicles, rockets, tools, signs), person's dress for that day, and the light (the hour, the season, the weather, the Moon). Take the list from the chapter's facts and from the plain backdrop if there is one. Done when nothing the level draws is missing from the list.

2. **Search for each line.** Use Claude in Chrome (its `chrome-browser` skill covers the tools): an image search per subject (`https://www.google.com/search?tbm=isch&q=…`, the subject plus the place and the year), and a screenshot of the results grid, which shows many angles of one subject at once. Open a source page when a detail matters (a colour, a marking, how a part joins) and screenshot that too, noting its address. For the light, look the hour up (sunrise, twilight and Moon times for the place and date; the weather on the day where a source has it). Done when every line has at least one capture, or a note that none could be found.

3. **Keep the captures out of the repository.** Each Chrome screenshot is saved in the session's `tool-results` folder as `mcp-claude-in-chrome-blob-*.jpg`; copy it into the scratchpad as `refs/<level>-<NN>-<subject>.jpg`. Only official mission patches are ever committed. Done when every capture has a name that says what it shows.

4. **Write the reference sheet.** For each line: what the drawing must keep (shape and proportions, colours, markings, materials, layout, what stands around it), the capture's file and the source address. Where a subject has no capture, draw it generic and plain, and say less about it. Done when the sheet covers the whole list.

## How each tier uses the sheet

- **SD** draws the sheet's things with the canvas helpers: the same layout, silhouettes, colours and markings, simplified.
- **HD** keeps those drawings and lights them as the captures are lit, for the sheet's hour.
- **XG** builds them in depth at their real proportions and materials, with what a flat layer leaves out (fittings, the view through windows, what stands in front), then has the result reviewed against the captures ([ART-REVIEW.md](ART-REVIEW.md)).

Every tier stays true to the sheet: a tier simplifies what the photographs show, and draws nothing they contradict. Where the game stylises or departs from them (a colour, a scale, a thing moved for the play), say so in a code comment, and on the level's card when it could mislead.

# Art review

Every XG set gets an art director's read against the reference captures before it is done (an HD look may take the same review). Run it as a separate, read-only agent on Fable 5.2 (`model: "fable"`), so the read is not anchored on your own: hand it the captures, the shots and the code, never your conclusions.

## Before you brief it

The review needs shots at four to six positions from start to end, so it sees every part of the set, and the cost per frame at those positions (for XG, step 5 of the XG section in [HIFI.md](HIFI.md) gives both). Put the shots beside the reference captures in the scratchpad.

## The brief

Fill in the bracketed parts:

> You are an art director reviewing [the XG sets of levels …] in Carbon to Orbit, an unofficial Rocket Lab fan game (this repository). Read-only: edit nothing, run nothing, commit nothing. The quality bar is "stunning, cinematic, like a modern big-budget game": a bar for quality only; copy nothing from any game.
>
> How it is drawn: [the camera, the play's plane, what Phaser draws on top: from "Platform levels in XG" in docs/ARCHITECTURE.md]. Units and conventions: [metres, axes, the back wall's depth, the camera's height and field of view; emissive values are multiples of SUN].
>
> Read: the shots [scratchpad path, what each number means]; the reference captures [scratchpad path]; the level's HD shots [path], which show what the layout means; the set's code [files]; the plain backdrop that says what the place contains and every word allowed [function in src/backdrops.ts].
>
> Constraints: each set now costs [ms] a frame at eng.scale 0.72, against a budget of about 20 ms, so flag anything expensive and prefer cheap wins; every word drawn must be one the plain backdrop shows; no logos, trademarks or photos; no identifiable real people (anonymous silhouettes are fine); sprites, gameplay, the camera and the ground layout stay as they are.
>
> Report, for each set, the 5 to 8 changes that would raise it most toward the bar, ranked by visual impact per cost: what is wrong (name the shot), why it matters (realism against the captures, readability of the play, composition, light), and how to fix it (the function or line, with concrete colours, intensities, positions and sizes). Then the problems all sets share that belong in the shared code. Concrete and specific; no praise.

## After it reports

Apply every change in the same session. Where one cannot be applied as written, apply its intent another way, or skip it with the reason (an opaque glass pane, for one, would hide the view it was meant to reflect). Then shoot the same positions, time them at the same canvas size as before, and run the bots again. Done when every change is applied or listed as skipped with its reason, the cost is still within budget, and every bot finishes with three stars.

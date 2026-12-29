// Which graphics each level has, of the three the player picks from with G (`src/core.ts`): SD, HD and XG. The
// free-play list (`scenes/Map.ts`) and the README's level table (`scripts/readme-levels.mjs`) show them. No Phaser
// here, so the README script can bundle this with `content.ts`.
//
// Every level plays in SD, the plain look. HD is the hi-fi layer (`hifi.ts`): an act has it when its scene names a look.
// XG is the 3D renderer (`src/gfx3d`): a level has it when an act is told in 3D. The scenes name their own looks
// (docs/ARCHITECTURE.md, "The hi-fi layer"), except launch control, whose looks are named here. In development
// `hifi()` warns in the console when a scene's look and its rule below disagree: change both together.
import type { LevelDef } from './content';
import { VEHICLES } from './launchSim';

export type Mechanic = NonNullable<LevelDef['mechanic']>;
export interface Tiers { hd: boolean; xg: boolean }
/** One act of a level: the level's id, and the act's mechanic and params. */
export interface Act { id: string; mechanic?: string; params?: any }

/** Launch sites drawn in 3D in XG graphics: `SITES_3D` (`scenes/launch3d.ts`) holds how each is drawn. */
export const SITES_3D_AT = ['mahia', 'wallops'] as const;
/** Platform themes drawn in 3D in XG graphics, and which set of `gfx3d/platform.ts` each is (its `uPlatK.y`); `scenes/platform3d.ts` draws them. */
export const PLATFORM_3D: Record<string, number> = { stennis: 1, workshop: 2, factory: 3, listing: 4, control: 5 };
/** Whiteboard themes whose bay the 3D renderer draws in XG graphics, and which set of `gfx3d/platformIndoor.ts` each is; `scenes/whiteboard3d.ts` draws them. */
export const WHITEBOARD_3D: Record<string, number> = { iridium: 6 };
/** The hat trick's themes drawn in 3D in XG: theme → indoor set (gfx3d/platformIndoor.ts; scenes/hatset3d.ts). */
export const HAT_3D: Record<string, number> = { neutron: 7 };
/** Launch sites with a hi-fi look: the day sky, the site, the clouds and space are redrawn, and the consoles move to the HUD camera. */
const SITE_LOOK: Record<string, string> = { island: 'mercury' };
/** A flight with its own light at a shared site: Launch Complex 1 on the day and at the hour each mission flew (looks/lc1.ts). */
const LEVEL_LOOK: Record<string, string> = {
  'its-a-test': 'lc1-test', 'still-testing': 'lc1-still', 'its-business-time': 'lc1-business',
  'paschens-law': 'lc1-moongod',
  'beginning-of-the-swarm': 'lc1-swarm',
  'the-mountain-god-rises': 'lc1-hundred',
};
/** Flights that left after sunset, each with the evening it had (looks/evening.ts); any other dusk or night flight keeps the plain look. */
const EVE_LOOK: Record<string, string> = {
  'lc-2': 'wallops-dusk',
  haste: 'wallops-night',
  'paschens-law': 'lc1-desert',
  'sleigh-stage': 'lc1-desert', // the holiday special: a midsummer evening at LC-1
};
/** The hi-fi look a launch takes (a key of `LOOKS`), or undefined for the plain look. */
export function launchLook(id: string, p: { site?: string; night?: boolean; dusk?: boolean }) {
  return p.night || p.dusk ? EVE_LOOK[id] : LEVEL_LOOK[id] || SITE_LOOK[p.site || ''];
}

type Rule = { hd: boolean | ((a: Act) => boolean); xg?: boolean | ((a: Act) => boolean) };
/** A level told in 3D: XG, and in SD and HD it plays as `params.fallback` (with `params.walk` as that act's params, if given). */
const told3d: Rule = { hd: (a) => !!a.params?.fallback && actTiers({ id: a.id, mechanic: a.params.fallback, params: a.params.walk ?? a.params }).hd, xg: true };
const RULES: Record<Mechanic, Rule> = {
  // a look in every theme of the scene's THEMES, or a look of the scene's own (its LOOK); a platform theme in PLATFORM_3D is drawn in 3D in XG
  platform: { hd: true, xg: (a) => !!PLATFORM_3D[a.params?.theme] }, ride: { hd: true }, 'edit-bay': { hd: true }, 'slot-finder': { hd: true }, 'hat-trick': { hd: true, xg: (a) => !!HAT_3D[a.params?.theme] }, 'fit-out': { hd: true, xg: (a) => a.params?.theme === 'amelia' },
  'dual-count': { hd: true }, hotfire: { hd: true }, 'heli-catch': { hd: true }, 'orbit-raise': { hd: true }, sprint: { hd: true },
  'fault-finder': { hd: true }, splashdown: { hd: true }, cruise: { hd: true }, 'countdown-race': { hd: true }, 'arc-lab': { hd: true }, 'road-trip': { hd: true },
  // no look yet
  sandbar: { hd: false }, 'chill-down': { hd: false }, 'chimney-run': { hd: false },
  // a look, and in XG the scene draws itself in 3D in its place
  launch: { hd: (a) => !!launchLook(a.id, a.params || {}), xg: (a) => !a.params?.gifts && !VEHICLES[a.params?.vehicle]?.unguided && (SITES_3D_AT as readonly string[]).includes(a.params?.site) },
  'orbit-ops': { hd: true, xg: true }, whiteboard: { hd: true, xg: (a) => !!WHITEBOARD_3D[a.params?.theme] },
  // a level of its own in 3D
  descent: told3d, catch: told3d, drive: told3d, survey: told3d,
  // the plain instruments in SD and HD; in XG the two spacecraft over the Earth, with the instruments over them
  pursuit: { hd: false, xg: true },
  // a look in 2D, and in XG the whole level drawn in 3D under the HUD
  eyes: { hd: true, xg: true },
  hover: { hd: true, xg: true },
  // one picture of the hall from the same solids in every tier: flat with ink in SD, lit in HD, path-traced and live in XG
  floor: { hd: true, xg: true },
  // a look in 2D (the shed, the corridor and the bench), and in XG the hull and the bench in 3D under the HUD
  resonance: { hd: true, xg: true },
  // a look in 2D (the lab, the test cell and the stand), and in XG all three in 3D under the HUD and the grain's section
  grain: { hd: true, xg: true },
};

/** The graphics of one act. */
export function actTiers(a: Act): Tiers {
  const r = RULES[a.mechanic as Mechanic];
  if (!r) throw new Error(`src/gfxTiers.ts: add a rule for the mechanic "${a.mechanic}"`);
  const on = (v: Rule['hd'] | undefined) => (typeof v === 'function' ? v(a) : !!v);
  return { hd: on(r.hd), xg: on(r.xg) };
}

/** The graphics a level has: what any of its acts (`params.then`) has. Undefined for a story card or a person. */
export function tiers(def: LevelDef): Tiers | undefined {
  if (!def.mechanic) return undefined;
  const t: Tiers = { hd: false, xg: false };
  for (let a: Act | undefined = def; a; a = a.params?.then && { id: def.id, ...a.params.then }) { const u = actTiers(a); t.hd ||= u.hd; t.xg ||= u.xg; }
  return t;
}

/** The tier names a level has, plainest first, e.g. ['SD', 'HD', 'XG']. */
export const tierNames = (t: Tiers) => ['SD', ...(t.hd ? ['HD'] : []), ...(t.xg ? ['XG'] : [])];

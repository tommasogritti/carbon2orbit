// A small 3D renderer of its own, used by the levels that are one continuous shot in three dimensions (scenes/Descent.ts).
// It shares nothing with Phaser: its own WebGL2 context on its own canvas, laid over the game's. Every pixel is ray-marched:
// a planet with a real atmosphere, volumetric clouds, a sea, and the vehicle as signed-distance geometry (shaders.ts).
// Frame: scene at reduced size, jittered, in HDR -> temporal upsampling -> bloom chain -> lens and film.
import { STOCK_N, STOCK_ROWS } from '../survey/stockPose';
import { VERT, GEN_N3, GEN_WX, GEN_N2, SCENE, TAA, DOWN, UP, POST } from './shaders';
import { DRIVE } from './drive';
import { MAP } from './map';
import { PLAT } from './platform';
import { platIndoor } from './platformIndoor';
import { PURSUIT } from './pursuit';
import { EYES } from './eyes';
import { HOVER } from './hover';
import { HULL } from './hull';
import { FLOOR, FLOOR_BAKE } from './floor';
import { GRAIN } from './grain';
import { FITOUT } from './fitout';
import { SURVEY, SURVEY_SUN } from './survey';

export type V3 = [number, number, number];
/** What the scene hands the renderer for one frame. Lengths in metres from the vehicle unless said otherwise. */
export interface Frame {
  time: number;                // seconds, the scene's own clock
  cam: V3; look: V3; fov: number; // camera position, what it looks at, vertical field of view in degrees
  roll: number; shake: number;
  alt: number;                 // vehicle altitude, km
  travel: [number, number];    // how far the vehicle has gone over the planet, km
  drop: number;                // metres per second the world rises past the vehicle (for the temporal filter)
  speed: [number, number];     // km per second over the planet (same)
  sun: V3; body: number[]; vel: V3;
  hot: number; scorch: number; glow: number; rcs: [number, number, number, number];
  chuteAxis: V3; drogue: number; main: number;
  splash: number; s2: [number, number, number, number]; ship: V3 | null;
  exposure: number; flash: number;
  /** The look of the picture: vignette, saturation, split tone, sharpening. Omitted: (0.34, 1.06, 1, 0.35). */
  grade?: [number, number, number, number];
  /** The temporal filter: the clamp's width (in deviations of the neighbourhood's colours) and the new frame's share. Omitted: (1.35, 0.1). */
  taa?: [number, number];
  /** The drive's own grade: shadow tint (rgb) and lift, highlight tint (rgb) and the bloom's share. Omitted: the default split tone. */
  tone?: [number[], number[]];
  /** The drive's lens: motion blur (the share of a frame the shutter is open), focus distance (m), depth-of-field strength; 1 for a flat lens (no barrel or fringing: the whiteboard). */
  lens?: [number, number, number, number];
  /** The camera's axes (right, up, forward; nine numbers) in place of the look-at, for a camera that may look straight down (the eyes level). */
  camM?: number[];
  /** Eyes over the hill (scenes/eyes3d.ts): hill country with a scrub fire, in the land's own metres; `cam` is in them, `alt` is 0. */
  eyes?: {
    fire: [number, number, number, number];  // the fire's centre (x, z), the scene's seconds, 0
    smoke: Float32Array;                      // eight vec4s: where the smoke comes from (x, ground height, z) and how much
    wind: [number, number, number, number];   // the smoke's direction (x, z), the wind's speed, how thick the smoke is drawn
    tube: [number, number, number, number]; tubeD: [number, number, number, number]; // the tube's base and whether it is held; its axis and the muzzle flash
    rocket: [number, number, number, number]; trail: [number, number, number, number]; // the rocket and its exhaust; the trail's start and its age (negative: none)
    crew: [number, number, number, number];   // the appliance: x, z, heading; 1 while the crew stand by it
    k: [number, number, number, number];      // 0 on the hill, 1 under the parachute; quality (set here); grass over the lens on landing; the camera's height over the ground
    plume: [number[], number[]];              // the box the drawn smoke can be in: min (x, y, z, 0), max (x, y, z, 0)
    chute: [number, number, number, number];  // the canopy, for its shadow; 1 under it
    spent: [number, number, number, number];  // the spent rocket falling away; 1 while in sight
    fence: [number, number, number, number];  // a fence on the hill: a point on it and its direction (x, z); zero for none
    fireB: [number, number, number, number];  // the box round the burning ground: half-width round the fire's centre, lowest and highest y of its wisps
  };
  /** A first flight in an eVTOL (scenes/hover3d.ts): a California valley in the land's own metres; `cam` is in them, `alt` is 0. */
  hover?: {
    craft: [number, number, number, number];   // the aircraft: the middle under its skids, and its props' angle
    craftM: number[];                            // its body to the world (columns: right, up, ahead)
    craftK: [number, number, number, number];   // the motors' speed; the downwash on the ground; the skids' height over the ground; 0 (quality, set here)
    craft2: [number, number, number, number];   // the parked aircraft: x, y, z, heading
    mats: [number, number, number, number]; matK: [number, number, number, number];   // the mats' middles; their heights, the landing ring lit, the scene's seconds
    gate: Float32Array; gateH: Float32Array; gateY: Float32Array;   // eight vec4s each (see gfx3d/hover.ts)
    pole: Float32Array; cow: Float32Array; cowA: Float32Array;      // 28, 20 and 20 vec4s
    camp: Float32Array; tank: [number, number, number, number]; egg: [number, number, number, number]; fence: Float32Array;
    bale: Float32Array;                          // the hay bales: twelve vec4s, x, y, z, heading (over 50: none)
    sock: [number, number, number, number];      // the windsock's pole: x, ground y, z, its height
    trail: Float32Array;                         // the grass it flattened: sixteen vec4s, x, z, how flat still, radius
    wind: [number, number, number, number]; dust: [number, number, number, number]; nav: [number, number, number, number];
    veh: V3;                                     // the aircraft's position, for taking its going off its pixels
  };
  /** Return On Investment's yard (scenes/fitout3d.ts): one world for both acts, in the scene's act-one units. Its own program (gfx3d/fitout.ts); its paint and lettering come through setPlat(). */
  fitout?: {
    k: [number, number, number, number];      // 0 the lift, 1 the trial; 0 (quality, set here); the hull's trim (rad, bow down); the gantry's east leg (x)
    barge: [number, number, number, number];  // the barge's middle (x), its deck (y), its middle (z), its heading (rad)
    name: [number, number, number, number];   // how strongly the old and the new name show on its side; 0; 0
  };
  /** Go Find the Launch Site (scenes/Survey.ts): the tip of the Māhia Peninsula, in metres from where the pad was later built (x east, z south); `cam` is the camera in that world. Its own program (gfx3d/survey.ts). */
  survey?: {
    bike: [number, number, number, number];   // the bike on the ground (x, y, z), its heading (rad from north, clockwise); x > 1e5: none
    bikeK: [number, number, number, number];  // lean, pitch, the wheels' turn, steering (rad)
    tyre: [number, number, number, number];   // where the tyres meet the ground: the back one (x, z), the front one (x, z)
    track: [number, number, number, number];  // the square of ground their marks are kept for (setSurveyTrack): 1 / its side (per m), its middle (x, z), half its side (m)
    ride: [number, number, number, number];   // 1 with its rider, 2 with him thrown from it (fall), 0 without; up on the pegs 0..1; dust 0..1; speed (m/s)
    fall?: [number, number, number, number];  // the rider thrown in a spill: his middle (x, y, z), the way he faces (rad). On the bike: how far its springs are down (m), how far he crouches 0..1, how far he is stretched out behind it 0..1
    fallK?: [number, number, number, number]; // and how far he has turned head over heels and rolled (rad), how far his arms and legs have waved (rad), how far he has come to rest 0..1
    clods?: { at: Float32Array; was: Float32Array; n: number; ball: [number, number, number, number] };   // what the back tyre throws up (survey/thrown.ts): the first n of 64 x (x, y, z, size) and 64 x (to its other end, what it is), and the ball that holds them
    marks: Float32Array;                      // 7 x (x, ground y, z, 0 waiting / 1 found / 2 the stake / 3 the tripod at the site); x > 1e5: none
    crabG?: Float32Array; prints?: [number, number, number, number]; stock: Float32Array; stockG: Float32Array;   // the sheep and cattle to draw: their rows (survey/stockPose.ts; survey.ts, uStockT), and their groups (uStockG); and in the rows after theirs the crabs, with the ring that holds them (uCrabG), and the square of sand their prints are kept for (setSurveyPrints)
    birds?: Float32Array; birdK?: Float32Array;   // 5 x (x, y, z, heading) and 5 x (kind, beat, bank, glide) (src/survey/birds.ts); left out: none
    shade?: number;                           // 1 while the sun is on the bearing handed to setSurveySun: the land's shadows are then read from its table
    pad: [number, number, number, number];    // the flash-forward's pad: its deck and heading; x > 1e5 until it stands
    veh: [number, number, number, number];    // the rocket's origin (the middle of stage one); 1 when shown
    box?: [number, number, number, number];   // the old shipping container: the middle of its floor (x, y, z) and its heading; left out: none
    star?: [number, number, number, number];  // the Humanity Star on the shore (an easter egg): its middle (x, y, z), how much of it is in sight from the camera 0..1; left out: none
    wake?: Float32Array; wakeB?: [number, number, number, number];   // rings on the water where the tyres went through it: 24 x (x, z, when on `time`, how hard; 0: none); a circle that holds them all (x, z, radius; 0: none), and how much mist the back tyre leaves in the air 0..1
    plume: [number, number, number, number];  // throttle, spread, 0, brightness
    smoke: number; tilt: number; frost: number;   // seconds since ignition (negative: none); the strongback's lean (rad); frost on the tanks 0..1
    sky: [number, number, number, number];    // cirrus, sun shafts, stars, how far the night sky has turned (rad)
    wx: [number, number, number, number]; wxh: [number, number, number, number];   // the cloud: cover, how far it overrides the weather map, towers, 0; the gap towards the sun (km wide, how clear), 0, 0
    wind: number;
  };
  /** Feed the Line (scenes/floor3d.ts): the factory hall, its still light baked in layers (bakeFloor()), with what moves traced live. Its own programs (gfx3d/floor.ts). */
  floor?: {
    dyn: Float32Array; n: number;             // the solids that move, packed as the hall's are (scenes/floor3d.ts pack()), and how many groups
    k: [number, number, number, number];      // how bright: the high-bays, the daylight, the rooms; how far the door is up 0..1
    room: V3; zoom: V3; lp: Float32Array; lc: Float32Array; // each room's lamps; the small lights: place and reach, colour (eight of each)
  };
  /** Quiet the hull (scenes/hull3d.ts): act one's hull in its shed, seen obliquely and without perspective so that it lines up with the HUD, or act two's bench. Its own program (gfx3d/hull.ts). */
  hull?: {
    k: [number, number, number, number];     // 0 the hull, 1 the bench; 0 (quality, set here); the engine's speed 0..1; how hard it shakes the hull 0..1
    c: [number, number, number, number];     // act one's view: the screen's centre (x, y, m), half its height (m), the depth that lines up with the HUD
    rect: Float32Array; ring: Float32Array;  // six vec4s each: the panels' boxes (x, y, w, h on that plane); how hard each rings, its stiffeners and tiles, 1 under the accelerometer
    sens: [number, number, number, number];  // the accelerometer on that plane (x, y), 0, 1 when shown
    fix: [number, number, number, number];   // the mounts (0 bolted down), the generator's speed, 0, 0
    plate: [number, number, number, number]; // the bench: the top ply's angle (rad), how hard it rings 0..1, the squeal 0..1, the plies
    patch: [number, number, number, number]; // the patch (u, v), 1 with the loop on, its gain 0..1
  };
  /** The grey bar (scenes/grain3d.ts): the lab, the test cell or the stand, each from a camera that never moves. Its own program (gfx3d/grain.ts), which says what each number is. */
  grain?: { k: [number, number, number, number]; s: [number, number, number, number]; a: [number, number, number, number]; b: [number, number, number, number]; c: [number, number, number, number]; d?: [number, number, number, number] };
  /** A helicopter: where it is, its axes (nose, up, starboard), where its hook hangs, and the rotor's angle. */
  heli?: { pos: V3; m: number[]; hook: V3; rotor: number };
  /** The drogue still flying above the main chute, 0 to 1. */
  trail?: number;
  /** A rocket going up, in place of a stage coming down. The vehicle's origin is the middle of stage one as it sits in the stack. */
  launch?: {
    s1: V3 | null;             // stage one: metres from its place in the stack, or null once it is out of sight
    fairing: number;           // seconds since the fairing went, negative while it is on
    plume: [number, number, number]; // throttle; spread (0 sea level, 1 vacuum); 1 for the vacuum engine
    pad: V3;                   // the pad's deck, metres from the vehicle
    site: number; padKm: number; lamps: number; smoke: number; // 1 headland, 2 flat coast; the pad's height, km; floodlights 0..1; seconds since ignition or -1
    boom: number;              // seconds since the vehicle broke up, or -1
    frost?: number; tilt?: number; // frost on the cold tanks, 0..1; the strongback's lean, radians
    pay?: number;              // the kind of payload: 0 one satellite, 1 CubeSats on a dispenser, 3 a radar satellite, 4 three microsatellites, 5 a re-entry capsule (on a spacecraft with solar wings)
    kick?: [number, number];   // the kick stage alone: 1 with its payload, 2 without; and how far the last payload released has drifted, m (or -1)
    /** 2: not a rocket but a capsule coming down over land (site 3). `pad` is then where it lands, and `north` how far north of the range that is, km. */
    mode?: number; north?: number;
  };
  /** A drive along a road, at ground level (scenes/Drive.ts): the world is the stage's, in metres from its origin; `cam` is from the truck. */
  /** The world map from orbit (scenes/map3d.ts): the camera's frame in the planet's, and how the chart lies on it. `cam` is 0: the camera is where the map's frame starts. */
  map?: {
    globe: number[];                   // the camera's east, up and south in the planet's frame, nine numbers
    chart: [number, number, number, number]; // the chart point at longitude and latitude 0 (u, v), chart units to the radian, km to the chart unit
    size: [number, number, number, number];  // the chart's width and height in units, the highest ground (km), how much steeper the light makes the slopes
    paint: [number, number, number, number]; // how brightly what is painted on the chart glows of itself
    wx: [number, number, number, number];    // the weather, as the drive has it: cloud cover, how far that overrides the weather map, towering cloud, rain
  };
  /** The pursuit (scenes/pursuit3d.ts): Pioneer at the origin (its axes are `body`), the target, metres from it, and its axes; the target's kind, thruster and wings' angle; Pioneer's gas (the way it goes, and how hard: above 1 the main burn). */
  pursuit?: { tgt: V3; tm: number[]; tk: [number, number, number, number]; jet: [number, number, number, number] };
  /** A platform level's set (scenes/platform3d.ts): the world is the level's, in metres; `cam` is where the camera stands in it. */
  plat?: {
    ground: Float32Array; plats: Float32Array; fire: Float32Array;   // 8, 12 and 2 vec4s: the ground, the platforms, the test positions
    signA: Float32Array; signB: Float32Array; signUV: Float32Array; // 16 vec4s each: the boards and the lettering
    signBox: Float32Array;                                          // 2 vec4s: the box the boards stand in (middle, half size)
    pipe: [number, number, number, number];                         // the overhead cryogenic line the ice drops from: x of each (1e6: none), its height
    hero: [number, number, number, number];                         // the hero, for its shadow: x, the feet's height (m), 1 when there is one (the whiteboard's bay: x and z on the floor)
    moon?: [number, number, number, number];                        // the Moon: its direction, and how bright its light is (indoor sets)
    k: [number, number, number, number];                            // the level's length (m), the set, the atlas's width and height
    wx: [number, number, number, number]; sky: [number, number, number, number]; // the weather, as the drive has it
  };
  drive?: {
    truck: V3; m: number[];            // where the truck stands, and its axes (right, up, forward) as nine numbers
    drv: [number, number, number, number]; // steering angle, wheel turn, brake lights, how far the load has shifted
    sheep: Float32Array;               // six vec4s: x, z, heading, step (x > 1e5: none)
    pad: [number, number, number, number]; bridge: [number, number, number, number]; bridgeB: [number, number, number, number]; look: [number, number, number, number];
    /** The weather: cloud cover the stretch has (0..1), how far it overrides the weather map, towering cloud 0..1, rain under the cloud 0..1. */
    wx: [number, number, number, number];
    /** The sky: how wide the gap in the cloud towards the sun is (km) and how clear, sun shafts 0..1, rain falling at the camera 0..1. */
    sky: [number, number, number, number];
    /** The high air and the evening: cirrus 0..1; the pad's floodlights 0..1; 1 when the camera is in the cab. */
    air: [number, number, number, number];
    cars: Float32Array;                // four vec4s: x, y, z, heading + 8 × paint (x > 1e5: none)
    /** A stretch of bridge rail the truck has gone through: s from, s to, side (+1 right, -1 left; 0 none). And where it went in: x, y, z, seconds since (< 0 none; + 100 on dry ground). */
    gap: [number, number, number, number]; splash: [number, number, number, number];
  };
}
/** The eyes level's land, laid out by src/eyes/land.ts: n x n over its square (`box`: x0, z0, size). */
const NONE4 = [0, 0, 0, 0], NO_CLODS = new Float32Array(64 * 4), NO_WAKE = new Float32Array(24 * 4), NO_BIRDS = new Float32Array(5 * 4);
/** The survey level's land, laid out by src/survey/land.ts: n x n over its square and fn x fn over the far country (`box`: x0, z0, size). */
export interface SurveyTex { n: number; land: Float32Array; box: [number, number, number]; fn: number; far: Float32Array; fbox: [number, number, number]; hmax: number; top: number; sea?: Float32Array }   // (sea: how open each cell is to the swell, n x n)
export interface HoverTex { n: number; land: Float32Array; cover: Uint8Array; aux: Float32Array; oak: Float32Array; gn: number; box: [number, number, number]; top: number; oak0: [number, number]; oakY: [number, number]; path: Float32Array }
export interface EyesTex { n: number; land: Float32Array; cover: Uint8Array; road: Float32Array; box: [number, number, number]; hmax: number; top: number }
/** The textures of one stretch of road, laid out by src/drive/world.ts. */
/** The map's textures, laid out by scenes/map3d.ts from the HD look's land (looks/map.ts). */
export interface MapTex {
  w: number; h: number; alb: Uint8ClampedArray; hgt: Float32Array;   // w x h: colour (RGBA), and height and lakes (two floats a texel)
  cw: number; ch: number; coast: Uint8Array;                         // cw x ch: the coasts' near and far fields (two bytes a texel)
  paint: TexImageSource;                                             // w x h, what is painted on the chart
}
export interface DriveTex {
  road: Float32Array; mask: Uint8Array; mask2: Uint8Array; occ: Uint8Array; n: number; hmax: number; // n x n over the stage's box; the highest ground or thing
  prof: Float32Array; rows: number;                                         // per 4 m of road
  grid: Float32Array; cells: number;                                        // (cells * 2) x cells, four indices a texel
  objs: Float32Array; objRows: number;                                      // 4096 x objRows
  region?: { h: Float32Array; nx: number; nz: number };
  atlas?: TexImageSource;
  line: Float32Array;                                                       // rows x 1: the road's centre line, x and z
  box: [number, number, number, number]; profU: [number, number, number, number]; gridU: [number, number, number, number]; reg: [number, number, number, number];
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

let supported: boolean | undefined;
/** True when this browser can run the renderer: WebGL2 with float render targets. */
export function can3d() {
  if (supported !== undefined) return supported;
  try { const gl = document.createElement('canvas').getContext('webgl2'); supported = !!(gl && gl.getExtension('EXT_color_buffer_float')); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { supported = false; }
  return supported;
}

interface Target { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }
interface Prog { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
/** A program handed to the graphics card to compile and link, not yet asked whether it did. */
interface Building { name: string; p: WebGLProgram; sh: WebGLShader[] }

export class Engine {
  canvas = document.createElement('canvas');
  gl: WebGL2RenderingContext;
  private progs: Record<string, Prog> = {};
  private n3!: WebGLTexture; private wx!: WebGLTexture; private n2!: WebGLTexture;
  private sceneT?: Target; private hist: Target[] = []; private bloom: Target[] = [];
  private zoom0?: V3;   // the floor's closer look, a frame ago
  private frame = 0; private prev?: { m: number[]; cam: V3; eye?: V3; tan?: number }; private prevBike?: V3; private reset = true; private last = -1;
  private timer: any; private query: WebGLQuery | null = null; private pending: WebGLQuery | null = null;
  /** Share of the canvas's pixels the scene is ray-marched at; the engine moves it to hold the frame time. */
  scale = 0.72; gpuMs = 0; quality = 1; lost = false;
  /** True once the programs are built and the noise worked out: the engine can draw. */
  ready = false;
  /** Why the build failed, if it did (getEngine() then makes a new engine, which throws it again). */
  failed?: unknown;
  /** When the engine was started (performance.now(), ms): how long its programs take to compile says whether the browser had them in its cache. */
  started = performance.now();
  /** The programs still compiling (lazy engines), and the browser's way of asking whether they are done without waiting for them. */
  private building: Building[] = []; private par: any;
  /**
   * `lazy`: hand the programs to the graphics card and return at once; finish() completes the build once compiled() says
   * they are, so the page goes on drawing meanwhile (the title). Otherwise the engine is built before the constructor returns.
   */
  constructor(lazy = false) {
    const gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false })!;
    this.gl = gl; gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
    this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.par = gl.getExtension('KHR_parallel_shader_compile'); // asked for before compiling: it lets the browser compile off the page's thread
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    for (const [k, fs] of Object.entries({ n3: GEN_N3, wx: GEN_WX, n2: GEN_N2, scene: SCENE, taa: TAA, down: DOWN, up: UP, post: POST })) this.building.push(this.begin(fs, k));
    // the drive's program is big, and only one level uses it: it is built the first time that level asks (drive())
    gl.bindVertexArray(gl.createVertexArray());
    if (!lazy) this.finish();
  }
  /**
   * For a lazy engine: true once its programs are compiled, asked without waiting, so finish() then waits for nothing.
   * Always true where the browser cannot say (no KHR_parallel_shader_compile): finish() then waits for them.
   */
  compiled() {
    const gl = this.gl;
    return this.ready || !this.par || gl.isContextLost() || this.building.every((b) => gl.getProgramParameter(b.p, this.par.COMPLETION_STATUS_KHR));
  }
  /** Finish the build now, waiting for whatever is still compiling: check the programs (it throws if one did not compile), and work out the noise. */
  finish() {
    if (this.ready) return;
    if (this.failed) throw this.failed;
    try { for (const b of this.building) this.progs[b.name] = this.end(b); this.building = []; this.noise(); this.ready = true; }
    catch (e) { this.failed = e; throw e; }
  }
  /** Hand a program to the graphics card to compile and link, without waiting to hear how it went (end()). */
  private begin(fs: string, name: string): Building {
    const gl = this.gl, p = gl.createProgram()!, sh: WebGLShader[] = [];
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fs]] as [number, string][]) {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); sh.push(s);
    }
    gl.linkProgram(p);
    return { name, p, sh };
  }
  /** The program, once it is linked (this waits for it), with where each of its uniforms is. */
  private end({ name, p, sh }: Building): Prog {
    const gl = this.gl;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      for (const s of sh) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`gfx3d shader "${name}": ${gl.getShaderInfoLog(s)}`);
      throw new Error(`gfx3d program "${name}": ${gl.getProgramInfoLog(p)}`);
    }
    const u: Prog['u'] = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i)!; u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  private program(fs: string, name: string): Prog { return this.end(this.begin(fs, name)); }
  /**
   * A check that turns true once the graphics card has finished all it has been asked so far. The first draw with a
   * program can keep the card busy for a while after the page has moved on (it is still preparing the program), so a
   * picture is shown only once its first frame is really drawn.
   */
  drawn(): () => boolean {
    const gl = this.gl, s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    let ok = !s;
    return () => { if (!ok && (gl.isContextLost() || gl.getSyncParameter(s!, gl.SYNC_STATUS) === gl.SIGNALED)) { ok = true; gl.deleteSync(s); } return ok; };
  }
  /** Use a program and set its uniforms: numbers, vectors by length, 3x3 matrices as nine numbers, textures as [texture, unit, 3D?]. */
  private use(name: string, vals: Record<string, number | number[] | Float32Array | [WebGLTexture, number, boolean?]>, ints: string[] = []) {
    const gl = this.gl, pr = this.progs[name]; gl.useProgram(pr.p);
    for (const [k, v] of Object.entries(vals)) {
      const loc = pr.u[k]; if (!loc) continue;
      if (typeof v === 'number') { if (ints.includes(k)) gl.uniform1i(loc, v); else gl.uniform1f(loc, v); }
      else if (v instanceof Float32Array) gl.uniform4fv(loc, v);
      else if (v[0] instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + (v[1] as number)); gl.bindTexture(v[2] ? gl.TEXTURE_3D : gl.TEXTURE_2D, v[0]); gl.uniform1i(loc, v[1] as number); }
      else if (v.length === 2) gl.uniform2fv(loc, v as number[]); else if (v.length === 3) gl.uniform3fv(loc, v as number[]); else if (v.length === 4) gl.uniform4fv(loc, v as number[]); else gl.uniformMatrix3fv(loc, false, v as number[]);
    }
  }
  private target(w: number, h: number, half = true, mip = false): Target {
    const gl = this.gl, tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex);
    if (half) gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h); else gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = half ? gl.CLAMP_TO_EDGE : gl.REPEAT; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    const fb = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fb, tex, w, h };
  }
  private free(t?: Target) { if (t) { this.gl.deleteFramebuffer(t.fb); this.gl.deleteTexture(t.tex); } }
  private draw(t: Target | null, w?: number, h?: number) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : w!, t ? t.h : h!); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  /** The noise everything is made of, worked out once on the graphics card: a cloud volume, a weather map, and a sheet for the sea. */
  private noise() {
    const gl = this.gl, N = 96;
    this.n3 = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_3D, this.n3); gl.texStorage3D(gl.TEXTURE_3D, 7, gl.RGBA8, N, N, N);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const fb = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, N, N);
    for (let z = 0; z < N; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.n3, 0, z); this.use('n3', { uZ: (z + 0.5) / N }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.deleteFramebuffer(fb); gl.bindTexture(gl.TEXTURE_3D, this.n3); gl.generateMipmap(gl.TEXTURE_3D);
    const wx = this.target(1024, 1024, false, true); this.use('wx', {}); this.draw(wx); this.wx = wx.tex; gl.bindTexture(gl.TEXTURE_2D, wx.tex); gl.generateMipmap(gl.TEXTURE_2D); gl.deleteFramebuffer(wx.fb);
    const n2 = this.target(512, 512, false, true); this.use('n2', {}); this.draw(n2); this.n2 = n2.tex; gl.bindTexture(gl.TEXTURE_2D, n2.tex); gl.generateMipmap(gl.TEXTURE_2D); gl.deleteFramebuffer(n2.fb);
  }
  private patch: WebGLTexture | null = null; private patchA = 0;
  /** The mission patch a launch carries on its fairing, or null for none. */
  setPatch(img: TexImageSource | null) {
    const gl = this.gl; if (this.patch) gl.deleteTexture(this.patch); this.patch = null; this.patchA = 0; if (!img) return;
    const w = (img as any).naturalWidth || (img as any).width, h = (img as any).naturalHeight || (img as any).height; if (!w || !h) return;
    this.patch = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.patch);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); this.patchA = h / w;
  }
  private dt: Record<string, WebGLTexture> = {}; private du?: DriveTex;
  /** Build the drive's program (once: it takes a moment), so the level can say so while it waits. */
  drive() { if (!this.progs.drive) this.progs.drive = this.program(DRIVE, 'drive'); }
  private signT: WebGLTexture | null = null;
  /** Build a platform set's program (once each: it takes a moment); it throws if the program does not compile. Set 1 is Stennis to Wallops (platform.ts), the rest indoors (platformIndoor.ts). */
  plat(set = 1) { const key = 'plat' + set; if (!this.progs[key]) this.progs[key] = this.program(set === 1 ? PLAT : platIndoor(set), key); }
  /** Hand the platform set the faces of its boards and its lettering, one canvas. */
  setPlat(atlas: TexImageSource) {
    const gl = this.gl; if (this.signT) gl.deleteTexture(this.signT);
    const t = (this.signT = gl.createTexture()!); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, atlas); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.reset = true;
  }
  /** Build the pursuit's program (once). */
  pursuit() { if (!this.progs.pursuit) this.progs.pursuit = this.program(PURSUIT, 'pursuit'); }
  private et: Record<string, WebGLTexture> = {}; private eu?: EyesTex; private ht: Record<string, WebGLTexture> = {}; private hu?: HoverTex;
  private vt: Record<string, WebGLTexture> = {}; private vu?: SurveyTex; private vtN = 0;
  /** Build the eyes level's program (once; it throws if it does not compile). */
  eyes() { if (!this.progs.eyes) this.progs.eyes = this.program(EYES, 'eyes'); }
  /** Build the hover level's program (once; it throws if it does not compile). */
  hover() { if (!this.progs.hover) this.progs.hover = this.program(HOVER, 'hover'); }
  private svB?: Building;
  /** Hand the survey level's program to the graphics card and return at once: it is a big one, and the level lays out its land
   *  meanwhile. surveyReady() says, without waiting, whether survey() would now return at once (always true where the browser cannot say). */
  surveyStart() { if (!this.progs.survey && !this.svB) this.svB = this.begin(SURVEY, 'survey'); }
  surveyReady() { return !!this.progs.survey || !this.svB || !this.par || this.gl.isContextLost() || !!this.gl.getProgramParameter(this.svB.p, this.par.COMPLETION_STATUS_KHR); }
  /** Build the survey level's program (once; it throws if it does not compile), and hand it its land. */
  survey() { if (!this.progs.survey) { this.progs.survey = this.svB ? this.end(this.svB) : this.program(SURVEY, 'survey'); this.svB = undefined; } }
  setSurvey(d: SurveyTex) {
    const gl = this.gl;
    // the land is read between its texels, and it is a float texture: a card that cannot do that would show a flat, empty sea
    if (!gl.getExtension('OES_texture_float_linear')) throw new Error('gfx3d: no smoothed float textures (OES_texture_float_linear), which the survey land needs');
    this.survey(); this.vu = d;
    const tex = (key: string, n: number, fmt: number, ifmt: number, data: Float32Array) => {
      if (this.vt[key]) gl.deleteTexture(this.vt[key]);
      const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, n, n, 0, fmt, gl.FLOAT, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.vt[key] = t;
    };
    tex('land', d.n, gl.RGBA, gl.RGBA32F, d.land); tex('far', d.fn, gl.RED, gl.R32F, d.far);
    if (d.sea) tex('sea', d.n, gl.RED, gl.R16F, d.sea); else tex('sea', 1, gl.RED, gl.R16F, new Float32Array([1]));   // (without it, all the sea is open)
    if (!this.vt.prop) { tex('prop', 1, gl.RGBA, gl.RGBA32F, new Float32Array([0, 0, 0, -1e4])); tex('propC', 1, gl.RED, gl.R32F, new Float32Array([-1e4])); }   // (until setSurveyProps: bare land)
    if (!this.vt.print) this.setSurveyPrints(1, new Uint8Array([128, 0]));
    if (!this.vt.track) this.setSurveyTrack(1, new Uint8Array([0, 128, 128, 0]), []);   // (until the bike has ridden: unmarked ground)
    tex('sun', 1, gl.RGBA, gl.RGBA32F, new Float32Array([0, 1, 0, 1])); this.sunOn = false;   // (until setSurveySun: the shadows are marched)
    this.reset = true;
  }
  private sunOn = false;
  /** Work out, for the land handed to setSurvey and a bearing of the sun (a unit vector over the ground: x east, z south), how
   *  high the land stands toward the sun from every place (SURVEY_SUN): once, on the graphics card. While the sun keeps to that
   *  bearing a frame may say so (`survey.shade`), and the land's shadows are then read from the table and not marched. */
  setSurveySun(dir: [number, number]) {
    const gl = this.gl, d = this.vu; if (!d || !this.vt.land) return;
    if (!this.progs.svSun) this.progs.svSun = this.program(SURVEY_SUN, 'svSun');
    const t = this.target(d.n, d.n); gl.deleteTexture(this.vt.sun); this.vt.sun = t.tex;
    this.use('svSun', { uLandT: [this.vt.land, 4], uFarT: [this.vt.far, 5], uLandB: [d.box[0], d.box[1], 1 / d.box[2], d.box[2]], uFarB: [d.fbox[0], d.fbox[1], 1 / d.fbox[2], d.fbox[2]], uDir: dir });
    this.draw(t); gl.deleteFramebuffer(t.fb); this.sunOn = true; this.reset = true;
  }
  /** Hand the survey level what stands on its land (survey/props.ts): a table read cell by cell, never between cells. */
  setSurveyProps(d: { n: number; data: Float32Array; cn: number; coarse: Float32Array }) {
    const gl = this.gl;
    const tex = (key: string, n: number, fmt: number, ifmt: number, data: Float32Array) => {
      if (this.vt[key]) gl.deleteTexture(this.vt[key]);
      const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, n, n, 0, fmt, gl.FLOAT, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.vt[key] = t;
    };
    tex('prop', d.n, gl.RGBA, gl.RGBA32F, d.data); tex('propC', d.cn, gl.RED, gl.R32F, d.coarse);
    this.reset = true;
  }
  /** Hand the survey level the marks its bike's tyres have left (survey/track.ts): a square of n texels a side that wraps round,
   *  and the parts of it that changed since it was last handed over (the first time, all of it). */
  setSurveyTrack(n: number, buf: Uint8Array, patches: [x: number, y: number, w: number, h: number][]) {
    const gl = this.gl; let t = this.vt.track;
    if (!t || this.vtN !== n) {
      if (t) gl.deleteTexture(t);
      t = this.vt.track = gl.createTexture()!; this.vtN = n; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.generateMipmap(gl.TEXTURE_2D);   // (its small sizes say, in one lookup, whether a tyre has been anywhere near a place)
      return;
    }
    if (!patches.length) return;
    gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, n);
    for (const [x, y, w, h] of patches) { gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf); }
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  /** The prints the crabs have left in the sand (survey/prints.ts): the whole of its square as a ride begins, and then the parts that have changed. */
  setSurveyPrints(n: number, buf: Uint8Array, patches?: [x: number, y: number, w: number, h: number][]) {
    const gl = this.gl; let t = this.vt.print; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (!t || !patches) {
      if (t) gl.deleteTexture(t); t = this.vt.print = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, n, n, 0, gl.RG, gl.UNSIGNED_BYTE, buf);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return;
    }
    gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, n);
    for (const [x, y, w, h] of patches) { gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RG, gl.UNSIGNED_BYTE, buf); }
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
  }
  /** The survey's stock as they stand this frame (survey.ts, uStockT). */
  private setSurveyStock(data: Float32Array) {
    const gl = this.gl, n = STOCK_N, h = STOCK_ROWS; let t = this.vt.stock; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (t) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, h, gl.RGBA, gl.FLOAT, data); return t; }
    t = this.vt.stock = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, n, h, 0, gl.RGBA, gl.FLOAT, data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t;
  }
  /** Build the fit-out level's program (once; it throws if it does not compile). */
  fitout() { if (!this.progs.fitout) this.progs.fitout = this.program(FITOUT, 'fitout'); }
  /** Build Feed the Line's two programs (once; it throws if one does not compile). */
  floor() { if (!this.progs.floorBake) this.progs.floorBake = this.program(FLOOR_BAKE, 'floorBake'); if (!this.progs.floor) this.progs.floor = this.program(FLOOR, 'floor'); }
  private fl?: { stat: WebGLTexture; dyn: WebGLTexture; n: number; lanes: Float32Array; lay: Target[]; took: number[] };
  private data32(d: Float32Array | null) {   // four numbers to a texel, 1024 texels to a row
    const gl = this.gl, t = gl.createTexture()!, h = d ? d.length / 4096 : 4; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1024, h, 0, gl.RGBA, gl.FLOAT, d);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST); return t;
  }
  /** Hand Feed the Line its hall (packed: scenes/floor3d.ts) and its lanes, and start its light afresh at a size in pixels. */
  setFloor(stat: Float32Array, n: number, lanes: Float32Array, w: number, h: number, seed = 0): object {   // seed: how many samples the light already gathered at another size counts for, stretched to this one
    this.floor(); const old = seed > 0 ? this.fl : undefined; if (!old) this.dropFloor(); const gl = this.gl; w = Math.round(w); h = Math.round(h);
    this.fl = { stat: this.data32(stat), dyn: this.data32(null), n, lanes, lay: [0, 1, 2, 3, 4].map(() => this.target(w, h)), took: [0, 0, 0] };
    for (const l of this.fl.lay) { gl.bindFramebuffer(gl.FRAMEBUFFER, l.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    if (old) { for (let i = 0; i < 3; i++) { const a = old.lay[i], b = this.fl.lay[i]; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b.fb); gl.blitFramebuffer(0, 0, a.w, a.h, 0, 0, b.w, b.h, gl.COLOR_BUFFER_BIT, gl.LINEAR); this.fl.took[i] = Math.min(seed, old.took[i]); } this.freeFloor(old); }
    this.bakePass(10, this.fl.lay[3], 0); this.bakePass(11, this.fl.lay[4], 0); this.reset = true; return this.fl;
  }
  /** Let the hall's textures go (they are big). */
  dropFloor(mine?: object) { if (!this.fl || (mine && mine !== this.fl)) return; this.freeFloor(this.fl); this.fl = undefined; }   // mine: what setFloor() gave back, so that a load given up late does not drop the next one's hall
  private freeFloor(f: NonNullable<Engine['fl']>) { this.gl.deleteTexture(f.stat); this.gl.deleteTexture(f.dyn); f.lay.forEach((t) => this.free(t)); }
  private bakePass(layer: number, t: Target, i: number) {
    const f = this.fl!; this.use('floorBake', { uRes: [t.w, t.h], uLayer: layer, uFrame: i, uStatT: [f.stat, 0], uSignT: [this.signT || this.n2, 1], uN2: [this.n2, 2], uStatN: [f.n, 0], uLane: f.lanes }); this.draw(t);
  }
  /** One more sample of a layer of the hall's light (0 the high-bays, 1 the daylight, 2 the rooms), averaged into what is there: all of it, or one band of `of` across the picture (0 first), so that a big picture's sample is spread over frames. Returns how many it has. */
  bakeFloor(layer: number, band = 0, of = 1) {
    const f = this.fl, gl = this.gl; if (!f || this.lost) return 1e9; const i = f.took[layer], h = f.lay[layer].h, y = Math.floor((h * band) / of); if (band === of - 1) f.took[layer]++;
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, f.lay[layer].w, Math.floor((h * (band + 1)) / of) - y); gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, 1 / (i + 1)); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); this.bakePass(layer, f.lay[layer], i); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); return f.took[layer];
  }
  /** Wait until the graphics card has done what it was asked (for timing the bake). */
  sync() { const gl = this.gl; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.HALF_FLOAT, new Uint16Array(4)); }
  /** Build the hull level's program (once; it throws if it does not compile). */
  hull() { if (!this.progs.hull) this.progs.hull = this.program(HULL, 'hull'); }
  /** Build the grey bar's program (once; it throws if it does not compile). */
  grain() { if (!this.progs.grain) this.progs.grain = this.program(GRAIN, 'grain'); }
  /** Hand the hover level its land and its oaks. */
  setHover(d: HoverTex) {
    const gl = this.gl; this.hover(); this.hu = d;
    const tex = (key: string, w: number, h: number, fmt: number, ifmt: number, type: number, data: ArrayBufferView, filter: number) => {
      if (this.ht[key]) gl.deleteTexture(this.ht[key]);
      const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.ht[key] = t;
    };
    tex('land', d.n, d.n, gl.RGBA, gl.RGBA32F, gl.FLOAT, d.land, gl.LINEAR);
    tex('cover', d.n, d.n, gl.RGBA, gl.RGBA8, gl.UNSIGNED_BYTE, d.cover, gl.LINEAR);
    tex('aux', d.n, d.n, gl.RGBA, gl.RGBA32F, gl.FLOAT, d.aux, gl.LINEAR);
    tex('oak', d.gn * 2, d.gn, gl.RGBA, gl.RGBA32F, gl.FLOAT, d.oak, gl.NEAREST);
    this.reset = true;
  }
  /** Hand the eyes level its land. */
  setEyes(d: EyesTex) {
    const gl = this.gl; this.eyes(); this.eu = d;
    const tex = (key: string, w: number, h: number, fmt: number, ifmt: number, type: number, data: ArrayBufferView, wrap: number) => {
      if (this.et[key]) gl.deleteTexture(this.et[key]);
      const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.et[key] = t;
    };
    tex('land', d.n, d.n, gl.RGBA, gl.RGBA32F, gl.FLOAT, d.land, gl.CLAMP_TO_EDGE);
    tex('cover', d.n, d.n, gl.RGBA, gl.RGBA8, gl.UNSIGNED_BYTE, d.cover, gl.CLAMP_TO_EDGE);
    tex('road', d.n, d.n, gl.RED, gl.R32F, gl.FLOAT, d.road, gl.CLAMP_TO_EDGE);
    tex('fire', 180, 1, gl.RED, gl.R32F, gl.FLOAT, new Float32Array(180), gl.REPEAT);
    this.reset = true;
  }
  /** The fire's edge this frame: its radius every 2° round its centre (180 numbers). */
  setEyesFire(r: Float32Array) { const gl = this.gl, t = this.et.fire; if (!t) return; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 180, 1, gl.RED, gl.FLOAT, r); }
  private mt: Record<string, WebGLTexture> = {};
  /** Build the map's program (once), and hand it the chart's textures. */
  setMap(m: MapTex) {
    const gl = this.gl; if (!this.progs.map) this.progs.map = this.program(MAP, 'map');
    const tex = (key: string, mip: boolean, up: () => void) => {
      if (this.mt[key]) gl.deleteTexture(this.mt[key]);
      const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); up();
      if (mip) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.mt[key] = t;
    };
    tex('alb', true, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, m.w, m.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, m.alb));
    tex('hgt', false, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, m.w, m.h, 0, gl.RG, gl.FLOAT, m.hgt));
    tex('coast', false, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, m.cw, m.ch, 0, gl.RG, gl.UNSIGNED_BYTE, m.coast));
    tex('paint', true, () => { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, m.paint); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); });
    this.reset = true;
  }
  /** Hand the engine the textures of the stretch of road being driven. */
  setDrive(d: DriveTex) {
    const gl = this.gl; this.drive(); this.du = d;
    const tex = (key: string, w: number, h: number, fmt: number, ifmt: number, type: number, data: ArrayBufferView | null, lin: boolean) => {
      if (this.dt[key]) gl.deleteTexture(this.dt[key]);
      const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
      const f = lin ? gl.LINEAR : gl.NEAREST; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.dt[key] = t;
    };
    tex('road', d.n, d.n, gl.RGBA, gl.RGBA32F, gl.FLOAT, d.road, true);
    tex('mask', d.n, d.n, gl.RGBA, gl.RGBA8, gl.UNSIGNED_BYTE, d.mask, true);
    tex('mask2', d.n, d.n, gl.RGBA, gl.RGBA8, gl.UNSIGNED_BYTE, d.mask2, true);
    tex('occ', d.n, d.n, gl.RGBA, gl.RGBA8, gl.UNSIGNED_BYTE, d.occ, true);
    tex('prof', d.rows, 1, gl.RGBA, gl.RGBA32F, gl.FLOAT, d.prof, true);
    tex('line', d.rows, 1, gl.RGBA, gl.RGBA32F, gl.FLOAT, d.line, false);
    tex('grid', d.cells * 2, d.cells, gl.RGBA, gl.RGBA32F, gl.FLOAT, d.grid, false);
    tex('objs', 4096, d.objRows, gl.RGBA, gl.RGBA32F, gl.FLOAT, d.objs, false);
    if (d.region) tex('reg', d.region.nx, d.region.nz, gl.RED, gl.R32F, gl.FLOAT, d.region.h, true);
    if (d.atlas) { if (this.dt.atlas) gl.deleteTexture(this.dt.atlas); const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, d.atlas); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); this.dt.atlas = t; }
    this.reset = true;
  }
  /** Size the canvas in device pixels; the targets follow at the next frame. */
  resize(w: number, h: number) { w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h)); if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; this.reset = true; } }
  private targets(cap = 1.1e6) {
    const W = this.canvas.width, H = this.canvas.height; this.scale = Math.min(this.scale, Math.sqrt(cap / (W * H)));   // never ray-march more than about a million pixels: a 4K canvas is filled from a smaller picture over time
    const exact = cap > 1.1e6 && this.scale > 0.999, sw = exact ? W : Math.max(8, Math.round(W * this.scale / 2) * 2), sh = exact ? H : Math.max(8, Math.round(H * this.scale / 2) * 2);
    if (!this.sceneT || this.sceneT.w !== sw || this.sceneT.h !== sh) { this.free(this.sceneT); this.sceneT = this.target(sw, sh); }
    if (!this.hist[0] || this.hist[0].w !== W || this.hist[0].h !== H) {
      this.hist.forEach((t) => this.free(t)); this.bloom.forEach((t) => this.free(t));
      this.hist = [this.target(W, H), this.target(W, H)]; this.bloom = [];
      for (let i = 0, w = W >> 1, h = H >> 1; i < 7 && w > 4 && h > 4; i++, w >>= 1, h >>= 1) this.bloom.push(this.target(w, h));
      this.reset = true;
    }
  }
  render(f: Frame) {
    const gl = this.gl; if (this.lost) return;
    this.finish(); // a lazy engine drawn before it was built: wait for it
    this.targets(f.floor ? 2.1e6 : undefined);   // (the factory hall is mostly read from its baked light: it can afford twice the pixels)
    const st = this.sceneT!, W = this.canvas.width, H = this.canvas.height;
    // the camera: a look-at with a little roll, and a shake that is all rotation
    const sk = f.shake, t = f.time;
    const look: V3 = [f.look[0] + sk * 0.5 * Math.sin(t * 37.1), f.look[1] + sk * 0.5 * Math.sin(t * 41.7 + 1), f.look[2] + sk * 0.5 * Math.sin(t * 29.3 + 2)];
    const fw = norm(sub(look, f.cam)); let rt = norm(cross(fw, [0, 1, 0])); let up = cross(rt, fw);
    const rr = f.roll + sk * 0.012 * Math.sin(t * 23.7), cr = Math.cos(rr), sr = Math.sin(rr);
    [rt, up] = [[rt[0] * cr + up[0] * sr, rt[1] * cr + up[1] * sr, rt[2] * cr + up[2] * sr], [up[0] * cr - rt[0] * sr, up[1] * cr - rt[1] * sr, up[2] * cr - rt[2] * sr]];
    const m = f.camM || [...rt, ...up, ...fw], tan = Math.tan((f.fov * Math.PI) / 360);
    const hal = (i: number, b: number) => { let r = 0, k = 1 / b; for (; i > 0; i = Math.floor(i / b), k /= b) r += k * (i % b); return r; };
    const jit = f.floor && st.w >= W - 1 ? [0, 0] : [hal((this.frame % 16) + 1, 2) - 0.5, hal((this.frame % 16) + 1, 3) - 0.5];   // (the factory hall, at full size, is smooth already: a shift and back would only blur it)
    const camAlt = f.alt + f.cam[1] / 1000, camXZ = [f.travel[0] + f.cam[0] / 1000 + 600, f.travel[1] + f.cam[2] / 1000 + 900];
    if (this.timer && !this.pending && !this.query) { this.query = gl.createQuery(); gl.beginQuery(this.timer.TIME_ELAPSED_EXT, this.query!); }
    const at = performance.now(), gap = at - this.shown; this.shown = at; if (gap > 2 && gap < 250) this.gaps.push(gap);
    if (!this.timer) this.adaptByGaps(); else if (this.gaps.length > 600) this.gaps.splice(0, 300);   // (the timer's readings come in late, and may not come at all)
    const [h0, h1] = this.frame % 2 ? [this.hist[0], this.hist[1]] : [this.hist[1], this.hist[0]], pv = this.prev || { m, cam: f.cam }, dt = this.last < 0 || this.reset ? 1 / 60 : Math.min(Math.max(f.time - this.last, 0), 0.1); // the scene's own clock: the display may refresh at 60, 120 or anything else
    const dv = f.drive, du = this.du, D = this.dt;
    const eye: V3 = dv ? [dv.truck[0] + f.cam[0], dv.truck[1] + f.cam[1], dv.truck[2] + f.cam[2]] : f.cam;
    const mp = f.map, MT = this.mt;
    if (mp && this.progs.map) this.use('map', {
      uRes: [st.w, st.h], uJit: jit, uTime: f.time, uFrame: this.frame % 1024, uCam: f.cam, uCamM: m, uTan: tan, uAlt: camAlt, uXZ: camXZ, uWave: [f.travel[0] * 1000 + f.cam[0], f.travel[1] * 1000 + f.cam[2]], uSun: f.sun,
      uMode: 0, uSite: [0, 0, 0, -1], uSplash: -1, uShip: [1e6, 0, 0], uSea: f.alt * 1000,
      uCloudN: Math.round(40 + 32 * this.quality), uAtmN: Math.round(12 + 12 * this.quality), uN3: [this.n3, 0, true], uWx: [this.wx, 1], uN2: [this.n2, 2],
      uMAlbT: [MT.alb, 4], uMHgtT: [MT.hgt, 5], uMCoastT: [MT.coast, 6], uMPaintT: [MT.paint, 7], uGlobe: mp.globe, uChart: mp.chart, uChartS: mp.size, uPaint: mp.paint, uWxK: mp.wx,
    }, ['uCloudN', 'uAtmN', 'uMode']);
    else if (f.pursuit && this.progs.pursuit) { const q = f.pursuit; this.use('pursuit', {
      uRes: [st.w, st.h], uJit: jit, uTime: f.time, uFrame: this.frame % 1024, uCam: f.cam, uCamM: m, uTan: tan, uAlt: camAlt, uXZ: camXZ, uWave: [f.travel[0] * 1000 + f.cam[0], f.travel[1] * 1000 + f.cam[2]], uSun: f.sun,
      uMode: 0, uSite: [0, 0, 0, -1], uSplash: -1, uShip: [1e6, 0, 0], uSea: f.alt * 1000, uBody: f.body,
      uCloudN: Math.round(36 + 28 * this.quality), uAtmN: Math.round(12 + 10 * this.quality), uN3: [this.n3, 0, true], uWx: [this.wx, 1], uN2: [this.n2, 2],
      uTgt: q.tgt, uTgtM: q.tm, uTgtK: q.tk, uJet: q.jet,
    }, ['uCloudN', 'uAtmN', 'uMode']); }
    else if (f.plat && this.progs['plat' + f.plat.k[1]] && this.signT) { const pl = f.plat; this.use('plat' + pl.k[1], {
      uRes: [st.w, st.h], uJit: jit, uTime: f.time, uFrame: this.frame % 1024, uCam: f.cam, uCamM: m, uTan: tan, uAlt: camAlt, uXZ: camXZ, uWave: [f.travel[0] * 1000 + f.cam[0], f.travel[1] * 1000 + f.cam[2]], uSun: f.sun,
      uMode: 0, uSite: [0, 0, 0, -1], uSplash: -1, uShip: [1e6, 0, 0], uSea: 0,
      uCloudN: Math.round(28 + 28 * this.quality), uAtmN: Math.round(10 + 8 * this.quality), uN3: [this.n3, 0, true], uWx: [this.wx, 1], uN2: [this.n2, 2],
      uGround: pl.ground, uPlats: pl.plats, uFire: pl.fire, uSignA: pl.signA, uSignB: pl.signB, uSignUV: pl.signUV, uSignBox: pl.signBox, uSignT: [this.signT, 4], uPlatK: pl.k, uWxK: pl.wx, uWxH: pl.sky, uPipe: pl.pipe, uHero: pl.hero, uMoon: pl.moon || [0, 1, 0, 0], uDbg: (window as any).__platDbg || 0,
      uPrevT: [h0.tex, 14], uPrevCM: pv.m, uPrevEye: pv.eye || eye, uPrevTan: pv.tan || tan, uPrevOk: this.reset || !this.prev ? 0 : 1,
    }, ['uCloudN', 'uAtmN', 'uMode']); }
    else if (f.hover && this.progs.hover && this.hu) { const hv = f.hover, E = this.ht, hu = this.hu; this.use('hover', {
      uRes: [st.w, st.h], uJit: jit, uTime: f.time, uFrame: this.frame % 1024, uCam: f.cam, uCamM: m, uTan: tan, uAlt: camAlt, uXZ: camXZ, uWave: [f.cam[0], f.cam[2]], uSun: f.sun,
      uMode: 0, uSite: [0, 0, 0, -1], uSplash: -1, uShip: [1e6, 0, 0], uSea: 0,
      uCloudN: Math.round(24 + 24 * this.quality), uAtmN: Math.round(8 + 8 * this.quality), uN3: [this.n3, 0, true], uWx: [this.wx, 1], uN2: [this.n2, 2],
      uWxK: [0.3, 1, 0.05, 0], uWxH: [0, 0, 0, 0], uAir: [0, 0, 0, 0],
      uLandT: [E.land, 4], uCoverT: [E.cover, 5], uAuxT: [E.aux, 6], uOakT: [E.oak, 7], uLandB: [hu.box[0], hu.box[1], 1 / hu.box[2], hu.box[2]], uLandK: [hu.top, hu.oak0[0], hu.oak0[1], hu.gn], uOakK: [hu.oakY[0], hu.oakY[1], 0, 0], uPath: hu.path,
      uCraft: hv.craft, uCraftM: hv.craftM, uCraftK: [hv.craftK[0], hv.craftK[1], hv.craftK[2], this.quality], uDbg: (window as any).__hvDbg || 0, uCraft2: hv.craft2, uMats: hv.mats, uMatK: hv.matK,
      uGate: hv.gate, uGateH: hv.gateH, uGateY: hv.gateY, uPole: hv.pole, uCow: hv.cow, uCowA: hv.cowA, uCamp: hv.camp, uWake: hv.trail, uTank: hv.tank, uBale: hv.bale, uSock: hv.sock, uEgg: hv.egg, uFence: hv.fence, uWind: hv.wind, uDust: hv.dust, uNav: hv.nav,
    }, ['uCloudN', 'uAtmN', 'uMode']); }
    else if (f.eyes && this.progs.eyes && this.eu) { const ey = f.eyes, E = this.et, eu = this.eu; this.use('eyes', {
      uRes: [st.w, st.h], uJit: jit, uTime: f.time, uFrame: this.frame % 1024, uCam: f.cam, uCamM: m, uTan: tan, uAlt: camAlt, uXZ: camXZ, uWave: [f.cam[0], f.cam[2]], uSun: f.sun,
      uMode: 0, uSite: [0, 0, 0, -1], uSplash: -1, uShip: [1e6, 0, 0], uSea: 0,
      uCloudN: Math.round(24 + 24 * this.quality), uAtmN: Math.round(8 + 8 * this.quality), uN3: [this.n3, 0, true], uWx: [this.wx, 1], uN2: [this.n2, 2],
      uWxK: [0.14, 1, 0.05, 0], uWxH: [0, 0, 0, 0], uAir: [0, 0, 0, 0],
      uLandT: [E.land, 4], uCoverT: [E.cover, 5], uRoadT: [E.road, 6], uFireT: [E.fire, 7], uLandB: [eu.box[0], eu.box[1], 1 / eu.box[2], eu.box[2]], uLandK: [eu.hmax, eu.top, 0, 0],
      uFireC: ey.fire, uSmoke: ey.smoke, uWind: ey.wind, uTube: ey.tube, uTubeD: ey.tubeD, uRocket: ey.rocket, uSmokeTrail: ey.trail, uCrew: ey.crew, uEyesK: [ey.k[0], this.quality, ey.k[2], ey.k[3]], uPlumeA: ey.plume[0], uPlumeB: ey.plume[1], uChute: ey.chute, uSpent: ey.spent, uFence: ey.fence, uFireB: ey.fireB,
    }, ['uCloudN', 'uAtmN', 'uMode']); }
    else if (f.fitout && this.progs.fitout && this.signT) { const fo = f.fitout; this.use('fitout', {
      uRes: [st.w, st.h], uJit: jit, uTime: f.time, uFrame: this.frame % 1024, uCam: f.cam, uCamM: m, uTan: tan, uSun: f.sun, uN2: [this.n2, 2], uSignT: [this.signT, 4],
      uFitK: [fo.k[0], this.quality, fo.k[2], fo.k[3]], uBarge: fo.barge, uName: fo.name,
    }); }
    else if (f.hull && this.progs.hull) { const hl = f.hull; this.use('hull', {
      uRes: [st.w, st.h], uJit: jit, uTime: f.time, uFrame: this.frame % 1024, uCam: f.cam, uCamM: m, uTan: tan, uN2: [this.n2, 2],
      uHullK: [hl.k[0], this.quality, hl.k[2], hl.k[3]], uHullC: hl.c, uPanR: hl.rect, uPanK: hl.ring, uSens: hl.sens, uFix: hl.fix, uPlate: hl.plate, uPatch: hl.patch,
    }); }
    else if (f.floor && this.progs.floor && this.fl) { const fr = f.floor, F = this.fl;
      gl.bindTexture(gl.TEXTURE_2D, F.dyn); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, fr.dyn.length / 4096, gl.RGBA, gl.FLOAT, fr.dyn);
      this.use('floor', {
        uRes: [st.w, st.h], uJit: jit, uTime: f.time, uFrame: this.frame % 1024, uN2: [this.n2, 2], uStatT: [F.stat, 0], uDynT: [F.dyn, 1], uSignT: [this.signT || this.n2, 3], uStatN: [F.n, 0], uDynN: [fr.n, 0], uLane: F.lanes,
        uL0: [F.lay[0].tex, 4], uL1: [F.lay[1].tex, 5], uL2: [F.lay[2].tex, 6], uG0: [F.lay[3].tex, 7], uG1: [F.lay[4].tex, 8], uLitK: fr.k, uZoom: fr.zoom, uRoomK: fr.room, uLitP: fr.lp, uLitC: fr.lc,
      }); }
    else if (f.survey && this.progs.survey && this.vu) { const sv = f.survey, S = this.vt, su = this.vu; this.use('survey', {
      uRes: [st.w, st.h], uJit: jit, uTime: f.time, uFrame: this.frame % 1024, uCam: f.cam, uCamM: m, uTan: tan, uAlt: camAlt, uXZ: camXZ, uWave: [f.cam[0], f.cam[2]], uSun: f.sun,
      uMode: 1, uSite: [0, Math.max(sv.pad[1], 0) / 1000, 0, sv.smoke], uSplash: -1, uShip: [1e6, 0, 0], uSea: 0, uHeli: [1e6, 0, 0],
      uBody: [1, 0, 0, 0, 1, 0, 0, 0, 1], uVel: [0, 1, 0], uS1: [0, 0, 0], uFair: -1, uKick: [0, -1], uPay: 0, uFrost: sv.frost, uTilt: sv.tilt, uPlume: sv.plume, uBoom: -1, uPatchA: 0, uPatchT: [this.n2, 3],
      uPad: [sv.pad[0] - sv.veh[0], sv.pad[1] - sv.veh[1], sv.pad[2] - sv.veh[2]], uPadK: [0, 0],
      uCloudN: Math.round(16 + 16 * this.quality), uAtmN: Math.round(8 + 6 * this.quality), uN3: [this.n3, 0, true], uWx: [this.wx, 1], uN2: [this.n2, 2],
      uWxK: sv.wx, uWxH: sv.wxh, uAir: [0, 0, 0, 0],
      uLandT: [S.land, 4], uFarT: [S.far, 5], uPropT: [S.prop, 6], uPropC: [S.propC, 7], uTrackT: [S.track, 8], uSunT: [S.sun, 9], uSeaT: [S.sea, 10], uShade: this.sunOn && sv.shade ? 1 : 0, uTrackB: sv.track, uTyre: sv.tyre, uLandB: [su.box[0], su.box[1], 1 / su.box[2], su.box[2]], uFarB: [su.fbox[0], su.fbox[1], 1 / su.fbox[2], su.fbox[2]], uLandK: [su.hmax, su.top, this.quality, sv.wind],
      uBike: sv.bike, uBikeK: sv.bikeK, uRide: sv.ride, uFall: sv.fall || NONE4, uFallK: sv.fallK || NONE4, uClod: sv.clods?.at || NO_CLODS, uClodV: sv.clods?.was || NO_CLODS, uClodB: sv.clods?.ball || NONE4, uClodN: sv.clods?.n || 0, uMarks: sv.marks, uStockT: [this.setSurveyStock(sv.stock), 11], uStockG: sv.stockG, uCrabG: sv.crabG || NONE4, uPrintT: [S.print, 12], uPrintB: sv.prints || NONE4, uBird: sv.birds || NO_BIRDS, uBirdK: sv.birdK || NO_BIRDS, uPadW: sv.pad, uBox: sv.box || [1e6, 0, 0, 0], uStar: sv.star || [1e6, 0, 0, 0], uWake: sv.wake || NO_WAKE, uWakeB: sv.wakeB || NONE4, uVeh: sv.veh, uSky: sv.sky,
    }, ['uCloudN', 'uAtmN', 'uMode']); }
    else if (f.grain && this.progs.grain) { const gr = f.grain; this.use('grain', {
      uRes: [st.w, st.h], uJit: jit, uTime: f.time, uFrame: this.frame % 1024, uCam: f.cam, uCamM: m, uTan: tan, uN2: [this.n2, 2],
      uGrK: [gr.k[0], this.quality, gr.k[2], gr.k[3]], uGrS: gr.s, uGrA: gr.a, uGrB: gr.b, uGrC: gr.c, uGrD: gr.d || [0, 0, 0, 0],
    }); }
    else if (dv && du) this.use('drive', {
      uRes: [st.w, st.h], uJit: jit, uTime: f.time, uFrame: this.frame % 1024, uCam: f.cam, uCamM: m, uTan: tan, uAlt: camAlt, uXZ: camXZ, uWave: [f.travel[0] * 1000 + f.cam[0], f.travel[1] * 1000 + f.cam[2]], uSun: f.sun,
      uMode: 3, uSite: [0, 0, 0, -1], uTilt: 0, uPlume: [0, 0, 0, 0], uS1: [1e6, 0, 0], uKick: [0, -1], uPad: [0, 0, 0],
      uCloudN: Math.round(28 + 28 * this.quality), uAtmN: Math.round(10 + 8 * this.quality), uN3: [this.n3, 0, true], uWx: [this.wx, 1], uN2: [this.n2, 2],
      uRoadT: [D.road, 4], uProfT: [D.prof, 5], uMaskT: [D.mask, 6], uMask2T: [D.mask2, 7], uGridT: [D.grid, 8], uObjT: [D.objs, 9], uRegT: [D.reg || D.road, 10], uAtlasT: [D.atlas || this.n2, 11], uOccT: [D.occ, 12], uLineT: [D.line, 13], uHmax: du.hmax, uDbg: (window as any).__drvDbg || 0,
      uBox: du.box, uProf: du.profU, uGrid: du.gridU, uReg: du.reg, uTruckP: dv.truck, uTruckM: dv.m, uDrv: dv.drv, uSheep: dv.sheep, uPadP: dv.pad, uBridge: dv.bridge, uBridgeB: dv.bridgeB, uLook: dv.look, uSea0: 0, uWxK: dv.wx, uWxH: dv.sky, uAir: dv.air, uCars: dv.cars, uGap: dv.gap, uPlunge: dv.splash,
      uPrevT: [h0.tex, 14], uPrevCM: pv.m, uPrevEye: pv.eye || eye, uPrevTan: pv.tan || tan, uPrevOk: this.reset || !this.prev ? 0 : 1,
    }, ['uCloudN', 'uAtmN', 'uMode']);
    else this.use('scene', {
      uRes: [st.w, st.h], uJit: jit, uTime: f.time, uFrame: this.frame % 1024, uCam: f.cam, uCamM: m, uTan: tan, uAlt: camAlt, uXZ: camXZ,
      uWave: [f.travel[0] * 1000 + f.cam[0], f.travel[1] * 1000 + f.cam[2]], uSun: f.sun, uBody: f.body, uVel: f.vel, uHot: f.hot, uScorch: f.scorch, uGlow: f.glow, uRcs: f.rcs,
      uChA: f.chuteAxis, uDrogue: f.drogue, uMain: f.main, uSea: f.alt * 1000, uSplash: f.splash, uS2: f.s2, uShip: f.ship || [1e6, 0, 0], uHeli: f.heli ? f.heli.pos : [1e6, 0, 0], uHeliM: f.heli ? f.heli.m : [1, 0, 0, 0, 1, 0, 0, 0, 1], uHook: f.heli ? f.heli.hook : [1e6, -30, 0], uRotor: f.heli ? f.heli.rotor : 0, uTrail: f.trail || 0,
      ...(f.launch ? { uMode: f.launch.mode || 1, uS1: f.launch.s1 || [1e6, 0, 0], uFair: f.launch.fairing, uPlume: [...f.launch.plume, Math.min(1, 0.4 / f.exposure)], uPad: f.launch.pad, uPadK: [(f.launch.pad[0] - f.cam[0]) / 1000, (f.launch.pad[2] - f.cam[2]) / 1000], uSite: [f.launch.site, f.launch.padKm, f.launch.lamps, f.launch.smoke], uBoom: f.launch.boom, uKick: f.launch.kick || [0, -1], uPay: f.launch.pay || 0, uFrost: f.launch.frost || 0, uTilt: f.launch.tilt || f.launch.north || 0 } : { uMode: 0, uS1: [0, 0, 0], uFair: -1, uPlume: [0, 0, 0, 0], uPad: [0, 0, 0], uPadK: [0, 0], uSite: [0, 0, 0, -1], uBoom: -1, uKick: [0, -1], uFrost: 0, uTilt: 0, uPay: 0 }),
      uCloudN: Math.round(40 + 32 * this.quality), uAtmN: Math.round(12 + 12 * this.quality), uN3: [this.n3, 0, true], uWx: [this.wx, 1], uN2: [this.n2, 2], uPatchT: [this.patch || this.n2, 3], uPatchA: f.launch && this.patch ? this.patchA : 0,
    }, ['uCloudN', 'uAtmN', 'uMode']);
    this.draw(st);
    // gather it at full size over time
    this.last = f.time;
    const camD = sub(f.cam, pv.cam), worldD: V3 = [camD[0] + f.speed[0] * 1000 * dt, camD[1] - f.drop * dt, camD[2] + f.speed[1] * 1000 * dt];
    // the survey's bike goes through the world with the camera after it: how far it went since the last frame drawn, so TAA and the
    // lens take that off its pixels (none after a cut, or a jump of more than 4 m: it was put somewhere new)
    const sb = f.survey && f.survey.bike[0] < 1e5 ? f.survey.bike : f.hover ? f.hover.veh : undefined, pb = this.prevBike;
    let vehD = [0, 0, 0, f.survey || f.hover ? 1 : 0];
    if (sb && pb && !this.reset) { const d = [sb[0] - pb[0], sb[1] - pb[1], sb[2] - pb[2]]; if (Math.hypot(d[0], d[1], d[2]) < 4) vehD = [d[0], d[1], d[2], 1]; }
    const z1 = f.floor?.zoom, z0 = this.zoom0 || z1, zk = z1 && z0 ? z0[2] / z1[2] : 1, crop = z1 && z0 ? [z0[0] * (1 - z0[2]) + z1[0] * (z0[2] - zk), z0[1] * (1 - z0[2]) + z1[1] * (z0[2] - zk), zk] : [0, 0, 1]; this.zoom0 = z1;
    this.use('taa', { uCrop: crop, uCur: [st.tex, 0], uHist: [h0.tex, 1], uCurRes: [st.w, st.h], uJit: jit, uCamM: m, uPrevM: pv.m, uCamD: camD, uWorldD: worldD, uTan: tan, uAspect: W / H, uReset: this.reset ? 1 : 0, uVehD: vehD, uTaaK: f.taa || [1.35, 0.1] });
    this.draw(h1); this.prev = { m, cam: f.cam, eye, tan }; this.prevBike = sb ? [sb[0], sb[1], sb[2]] : undefined; this.reset = false;
    // bloom: down the chain and back up
    let src = h1;
    this.bloom.forEach((b, i) => { this.use('down', { uTex: [src.tex, 0], uPx: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1, uKnee: 1.1 / Math.max(f.exposure, 0.01) }); this.draw(b); src = b; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.bloom.length - 1; i > 0; i--) { const s = this.bloom[i]; this.use('up', { uTex: [s.tex, 0], uPx: [1 / s.w, 1 / s.h] }); this.draw(this.bloom[i - 1]); }
    gl.disable(gl.BLEND);
    this.use('post', { uTex: [h1.tex, 0], uBloom: [this.bloom[0].tex, 1], uBloomS: [this.bloom[Math.min(3, this.bloom.length - 1)].tex, 2], uPx: [1 / W, 1 / H], uExp: f.exposure, uTime: f.time, uShake: f.shake, uFlash: f.flash, uAspect: W / H, uGhost: (f.launch || f.drive || f.plat || f.eyes || f.hover || f.hull || f.grain || f.fitout || f.survey || f.floor ? 1e4 : 1.6) / Math.max(f.exposure, 0.01), uGrade: f.grade || [0.34, 1.06, 1, 0.35], uRain: dv ? dv.sky[3] : 0, uToneS: f.tone ? f.tone[0] : [0, 0, 0, 0], uToneH: f.tone ? f.tone[1] : [0, 0, 0, 0],
      uDepth: [st.tex, 3], uCamM: m, uPrevM: pv.m, uCamD: camD, uWorldD: worldD, uTan: tan, uLens: f.lens || [0, 0, 0, 0], uVehD: vehD });
    this.draw(null, W, H);
    if (this.query) { gl.endQuery(this.timer.TIME_ELAPSED_EXT); this.pending = this.query; this.query = null; }
    else if (this.pending && gl.getQueryParameter(this.pending, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(this.timer.GPU_DISJOINT_EXT)) { this.took.push(gl.getQueryParameter(this.pending, gl.QUERY_RESULT) / 1e6); this.adapt(); }
      gl.deleteQuery(this.pending); this.pending = null;
    }
    this.frame++;
  }
  /** Hold about 11 ms of graphics-card time a frame by changing how many pixels are ray-marched, then how many steps.
   *  The timer alone is not believed: in Chrome on Apple silicon most of its readings are about twice what a frame takes (measured 8 Dec 2026 at
   *  120 Hz: frames arriving every 8.3 ms read as 12 to 14 ms, and only the lowest readings matched the frame's real time), and their mean held
   *  every level at the lowest scale and quality. So a frame's time is the second lowest of twelve readings, and never more than the mean time
   *  from one frame to the next over the same stretch: a card that delivers a frame every 8 ms is not spending 14 on each. */
  private took: number[] = []; private gaps: number[] = []; private shown = 0;
  /** Set while work that will soon be over (the factory hall's light being gathered) shares the frame: the scale is not judged by it. */
  hold = false;
  private adapt() {
    if (this.hold) { this.took.length = this.gaps.length = 0; return; }
    if (this.took.length < 12) return;
    let ms = this.took.sort((a, b) => a - b)[1]; this.took.length = 0;
    if (this.gaps.length >= 12) ms = Math.min(ms, this.gaps.reduce((a, b) => a + b, 0) / this.gaps.length);
    this.gaps.length = 0; this.gpuMs = ms;
    if (ms > 12.5) { if (this.scale > 0.28) this.scale = Math.max(0.28, this.scale * Math.max(0.7, Math.sqrt(11 / ms))); else this.quality = Math.max(0, this.quality - 0.25); }
    else if (ms < 7.5) { if (this.quality < 1) this.quality = Math.min(1, this.quality + 0.25); else if (this.scale < 1) this.scale = Math.min(1, this.scale * 1.08); }
  }
  /** Where there is no graphics-card timer (Safari, and so every browser on an iPhone or iPad), the time from one frame to the
   *  next is the only measure, and it stops at the screen's refresh: it shows a card that is falling behind, but not how much
   *  room one has to spare. So the scale (then the quality) comes down when frames come late, and goes up only after a run of
   *  frames on time (4 to 16 s), waiting twice as long after a raise that brought late frames within 4 s. A phone that heats
   *  up slows its graphics card after some minutes: without this it kept the same load, and its frame rate fell.
   *  Late frames are judged by the mean time of a block of 30 (without its two slowest), which grows with the share of
   *  refreshes missed; the middle time would not, since a card that misses one in three still shows the refresh there.
   *  A change is judged a block later (the next block still has it settling in). A step down that brings no gain means the
   *  time goes elsewhere (the game's own code, another tab): fewer pixels would only blur the picture, so it is taken back,
   *  and tried again later. `beat` is the screen's refresh: the shortest middle time of a block seen so far.
   *  A block is late past 1.1 of the refresh (1.2 until 13 Dec 2026, which let a 60 Hz phone miss one frame in five unanswered: 50 fps).
   *  Measured headless on an M4 Pro with the timer hidden (Dec 2026): four times the ride's GPU work drops it from 0.65 to
   *  0.28 in 10 s and lifts 28 fps to 90; 25 ms of extra script per frame leaves it where it was; both return in about 80 s. */
  private beat = 0; private onTime = 0; private calm = 4; private raised = 0; private stepped = 0; private futile = 0; private before: [number, number] = [0, 0]; private settle = 0;
  private adaptByGaps() {
    if (this.gaps.length < 30) return;
    const g = this.gaps.sort((a, b) => a - b), mid = g[15];
    let slow = 0; for (let i = 0; i < 28; i++) slow += g[i]; slow /= 28;   // the mean, without the two slowest (a hitch is not a trend)
    this.gaps.length = 0;
    this.beat = Math.min(Math.max(this.beat ? Math.min(this.beat, mid) : mid, 6.5), 17.5);
    this.gpuMs = slow;
    if (this.raised) this.raised++;
    if (this.settle > 0) { this.settle--; return; }   // the block after a change still has the change in it (new targets, frames in flight)
    if (this.futile > 0) { this.futile--; return; }
    if (slow > this.beat * 1.1) {
      if (this.stepped && slow > this.stepped * 0.93) { [this.scale, this.quality] = this.before; this.stepped = 0; this.futile = 40; return; }   // the last step down did not help: take it back, and hold for a while
      this.before = [this.scale, this.quality];
      if (this.scale > 0.28) this.scale = Math.max(0.28, this.scale * Math.max(0.75, Math.sqrt(this.beat / slow)));
      else if (this.quality > 0) this.quality = Math.max(0, this.quality - 0.25);
      else return;
      if (this.raised && this.raised * 30 * this.beat < 4000) this.calm = Math.min(this.calm * 2, 16);   // the last raise was too much: wait longer before the next
      this.raised = 0; this.onTime = 0; this.stepped = slow; this.settle = 1;
    } else {
      this.stepped = 0;
      if (slow < this.beat * 1.06 && ++this.onTime * 30 * this.beat > this.calm * 1000) {
        this.onTime = 0; if (this.raised) this.calm = Math.max(4, this.calm / 2);   // the last raise held: the next may come sooner
        this.settle = 1;
        if (this.quality < 1) { this.quality = Math.min(1, this.quality + 0.25); this.raised = 1; }
        else if (this.scale < 1) { this.scale = Math.min(1, this.scale * 1.1); this.raised = 1; }
      }
    }
  }
  /** Start the history again: after a cut, so nothing of the last shot ghosts into the next. */
  cut() { this.reset = true; }
}

let engine: Engine | undefined;
/** One engine for the whole visit: the shaders and the noise are built the first time a 3D level starts (or the title began it: then it is finished now). */
export function getEngine() { if (!engine || engine.lost || engine.failed) engine = new Engine(); else engine.finish(); return engine; }
/** The same engine, without waiting for it to be built: for the title, which shows its words while the programs compile (Engine.compiled()). */
export function startEngine() { if (!engine || engine.lost || engine.failed) engine = new Engine(true); return engine; }

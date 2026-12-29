// Ember Ice — Curling Clash: shared constants for the sheet, teams and physics.
// The play field is a fixed 1280x720 logical canvas; the renderer scales it to
// whatever window it is given, so every coordinate below is in logical pixels.

export const VIEW = { w: 1280, h: 720 };

// The sheet runs vertically: hack (delivery) at the bottom, house at the top.
// Distances follow real curling proportions at roughly 16 px per foot:
// house radius 6 ft, tee-to-hog-line 21 ft, stone diameter about 1 ft.
export const SHEET = {
  left: 452, right: 828, top: 24, bottom: 696,
  centerX: 640,
  houseX: 640, houseY: 158,
  houseR: 96, ringR: [96, 64, 36, 15],
  hogY: 494,          // far hog line: a stone stopping short of it is removed
  backY: 62,          // back line behind the house
  teeY: 158,
  hackY: 652,         // delivery point
  guardY: 330,        // a good centre guard sits around here
};
SHEET.width = SHEET.right - SHEET.left;

export const STONE_R = 15;
export const STONES_PER_END = 8;

export const TEAMS = [
  { id: 0, name: 'Ember', short: 'EMB', handle: '#e4572e', handleDark: '#a83a1c', glow: '#ffb59d' },
  { id: 1, name: 'Teal', short: 'TEA', handle: '#12808a', handleDark: '#0a565e', glow: '#9fe3e8' },
];

// Physics, tuned so a draw to the button is a mid-range throw:
// distance hack->button is 494 px, v = sqrt(2 * friction * d) ~= 248 px/s.
export const PHYS = {
  friction: 62,        // px/s^2 of deceleration on plain ice
  sweepFriction: 54,   // while sweeping hard the stone glides ~15% further
  curlAccel: 26,       // max lateral acceleration at full spin, scaled by speed
  sweepCurlScale: 0.45,
  restitution: 0.93,   // stone-on-stone bounciness
  stopSpeed: 4,        // below this a stone is considered stopped
  minSpeed: 130,       // power 0
  maxSpeed: 430,       // power 100: a firm takeout weight
  spinDecay: 0.12,     // spin bleeds off slowly as the stone travels
};

// Power (0..100) that, with no curl and no sweeping, stops on the button.
export const DRAW_POWER = Math.round(
  ((Math.sqrt(2 * PHYS.friction * (SHEET.hackY - SHEET.houseY)) - PHYS.minSpeed) /
    (PHYS.maxSpeed - PHYS.minSpeed)) * 100,
);

export const powerToSpeed = (power) =>
  PHYS.minSpeed + (Math.max(0, Math.min(100, power)) / 100) * (PHYS.maxSpeed - PHYS.minSpeed);

export const speedToPower = (speed) =>
  ((speed - PHYS.minSpeed) / (PHYS.maxSpeed - PHYS.minSpeed)) * 100;

// Speed needed to stop exactly at a target distance from the hack.
export const speedForDistance = (dist, friction = PHYS.friction) =>
  Math.sqrt(2 * friction * Math.max(0, dist));

export const COLORS = {
  bg: '#0d1622', panel: '#16222f', panelEdge: '#2a3c4e',
  ink: '#eef4f8', dim: '#9db4c4', faint: '#63798c',
  ice: '#dcebf2', iceEdge: '#a9c6d4',
  houseBlue: '#2e6da8', houseWhite: '#f4f8fa', houseRed: '#c73e3a',
  gold: '#f2b134', good: '#57c785', bad: '#e4572e',
};

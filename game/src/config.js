// Tumbleworks — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Gravity, in pixels per second squared. */
export const GRAVITY = 1500;

/** Substeps per fixed step, and constraint solver passes per substep. Four
 *  substeps (1/240 s each) keep a stiff cart on a stiff bridge stable at
 *  full motor speed; two were too coarse and let a wheel tunnel at the lip. */
export const SUBSTEPS = 4;
export const ITERATIONS = 8;

/** Velocity kept each substep (1 = no air drag). */
export const AIR_DAMPING = 0.9995;

/** Hard cap on live nodes, so a wild sandbox cannot grow without bound. */
export const MAX_NODES = 420;
export const MAX_LINKS = 520;

/** Impact speed (px/s) that counts as a thud, and one that shakes the camera. */
export const THUD_SPEED = 320;
export const SHAKE_SPEED = 620;

/** A wrecking ball closing on a beam faster than this smashes straight
 *  through it instead of bouncing off: the beam breaks and the ball keeps
 *  its speed, so a good swing ploughs through a tower. */
export const BALL_BREAK_SPEED = 200;

export const PALETTE = {
  skyTop: '#6fb1e8',
  skyMid: '#a8d4f0',
  horizon: '#ffe9bd',
  sun: '#ffd76a',
  sunGlow: '#ffedb0',
  hillFar: '#8fb98a',
  hillNear: '#6da368',
  cloud: '#ffffff',
  dirt: '#8a5a33',
  dirtDark: '#6f4525',
  dirtLight: '#a06b3e',
  grass: '#58a34a',
  grassDark: '#3f7d38',
  wood: '#b07a3e',
  woodDark: '#7d5527',
  woodLight: '#d29a58',
  steel: '#9aa7b5',
  steelDark: '#5f6d7c',
  steelLight: '#d4dde6',
  rope: '#c9a86a',
  ropeDark: '#8f7440',
  tire: '#2b2f36',
  hub: '#e8b64c',
  ball: '#e5534b',
  ballDark: '#a8322b',
  rocketBody: '#e8e8ec',
  rocketFin: '#e5534b',
  flame: '#ff9a2e',
  flameCore: '#ffe066',
  smoke: '#cfd4da',
  dust: '#cbb59a',
  panel: '#1d2733',
  panelEdge: '#31445a',
  text: '#f2f5f8',
  muted: '#aab6c2',
  gold: '#f2c94c',
  danger: '#e5534b',
  water: '#3f8fbf',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

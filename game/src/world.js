// The world: missions, terrain, the demo structures, goals, score and
// particles. It owns the physics engine and turns its events (a beam snapping,
// a hard landing) into dust, splinters, score and shake. It knows nothing
// about drawing or input: the renderer paints it, the builder edits it.

import { FIELD, STEP } from './config.js';
import { createEngine } from './physics.js';
import { BALL_SPEC, ROCKET_SPEC, WHEEL_SPEC } from './parts.js';
import { range, rangeInt } from './random.js';

export const MODE_BUILD = 'build';
export const MODE_PLAY = 'play';

const GROUND_Y = 640;
const GAP_LEFT = 560;
const GAP_RIGHT = 820;
const PIT_Y = 700;
const FLAG_X = 1150;
const STAR = { x: 320, y: 150 };

export const MISSIONS = [
  { id: 'bridge', name: 'Gap Bridge', budget: 16, objective: 'Bridge the gap so the cart reaches the flag.' },
  { id: 'tower', name: 'Star Tower', budget: 18, objective: 'Build a tower tall enough to touch the star.' },
  { id: 'wreck', name: 'Wrecking Crew', budget: 6, objective: 'Knock the old tower flat — displace 70% of it.' },
  { id: 'free', name: 'Free Play', budget: 0, objective: 'No budget, no goal. Build whatever holds together.' },
];

export function missionById(id) {
  return MISSIONS.find((m) => m.id === id) ?? MISSIONS[0];
}

function flatGround() {
  return [{ x1: 0, y1: GROUND_Y, x2: FIELD.width, y2: GROUND_Y, fric: 1 }];
}

function gapTerrain() {
  return [
    { x1: 0, y1: GROUND_Y, x2: GAP_LEFT, y2: GROUND_Y, fric: 1 },
    { x1: GAP_LEFT, y1: GROUND_Y, x2: GAP_LEFT, y2: PIT_Y, fric: 1 },
    { x1: GAP_LEFT, y1: PIT_Y, x2: GAP_RIGHT, y2: PIT_Y, fric: 1 },
    { x1: GAP_RIGHT, y1: PIT_Y, x2: GAP_RIGHT, y2: GROUND_Y, fric: 1 },
    { x1: GAP_RIGHT, y1: GROUND_Y, x2: FIELD.width, y2: GROUND_Y, fric: 1 },
  ];
}

export function createWorld(random) {
  const engine = createEngine();
  const particles = [];
  const state = {
    mission: MISSIONS[0],
    mode: MODE_BUILD,
    score: 0,
    stars: 0,
    won: false,
    winHold: 0,
    elapsed: 0,
    playTime: 0,
    partsUsed: 0,
    message: '',
    trauma: 0,
    thrust: false,
  };
  let terrain = gapTerrain();
  let cart = null;
  let towerNodes = [];
  let towerHome = [];
  let crown = null;
  let wreckBall = null;
  let speckles = [];
  let onEvent = null;

  // ---- particles ----

  function spawnParticle(p) {
    if (particles.length > 420) particles.shift();
    particles.push(p);
  }

  function burstDust(x, y, power) {
    const count = Math.min(8, 2 + Math.floor(power / 160));
    for (let i = 0; i < count; i += 1) {
      spawnParticle({
        x, y: y - 4, vx: range(random, -70, 70), vy: range(random, -90, -10),
        life: range(random, 0.4, 0.9), maxLife: 0.9, size: range(random, 5, 12),
        color: '#cbb59a', kind: 'dust', rot: 0, vr: 0,
      });
    }
  }

  function burstSplinters(x, y, mat) {
    const color = mat === 'steel' ? '#9aa7b5' : mat === 'rope' ? '#c9a86a' : '#b07a3e';
    for (let i = 0; i < 9; i += 1) {
      spawnParticle({
        x, y, vx: range(random, -220, 220), vy: range(random, -260, 40),
        life: range(random, 0.5, 1.1), maxLife: 1.1, size: range(random, 3, 7),
        color, kind: 'chip', rot: range(random, 0, 6.28), vr: range(random, -9, 9),
      });
    }
  }

  function burstFlame(x, y, angle) {
    const back = angle + Math.PI;
    spawnParticle({
      x: x + Math.cos(back) * 16, y: y + Math.sin(back) * 16,
      vx: Math.cos(back) * range(random, 180, 320) + range(random, -30, 30),
      vy: Math.sin(back) * range(random, 180, 320) + range(random, -30, 30),
      life: range(random, 0.18, 0.34), maxLife: 0.34, size: range(random, 6, 11),
      color: random() < 0.5 ? '#ff9a2e' : '#ffe066', kind: 'flame', rot: 0, vr: 0,
    });
    if (random() < 0.4) {
      spawnParticle({
        x: x + Math.cos(back) * 22, y: y + Math.sin(back) * 22,
        vx: Math.cos(back) * 60, vy: Math.sin(back) * 60 - 30,
        life: range(random, 0.7, 1.3), maxLife: 1.3, size: range(random, 6, 10),
        color: '#cfd4da', kind: 'smoke', rot: 0, vr: 0,
      });
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += (p.kind === 'smoke' ? -40 : 500) * dt;
      p.vx *= 0.99;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.y > GROUND_Y + 40) {
        p.y = GROUND_Y + 40;
        p.vy = 0;
      }
    }
  }

  // ---- demo structures ----

  /** A two-wheeled cart with a rocket on its rear, at ground level. */
  function buildCartAt(x, withRocket) {
    const ground = GROUND_Y;
    const a = engine.addNode(x, ground - 52, { inv: 0.8, tag: 'cart' });
    const b = engine.addNode(x + 96, ground - 52, { inv: 0.8, tag: 'cart' });
    engine.addLink(a, b, { mat: 'steel', stiff: 1, breakStrain: 0.3, seed: random() });
    const w1 = engine.addWheel(x + 10, ground - 22, { radius: WHEEL_SPEC.radius, motor: WHEEL_SPEC.motor, inv: WHEEL_SPEC.inv });
    const w2 = engine.addWheel(x + 86, ground - 22, { radius: WHEEL_SPEC.radius, motor: WHEEL_SPEC.motor, inv: WHEEL_SPEC.inv });
    engine.addLink(a, w1.node, { mat: 'steel', stiff: 1, breakStrain: 0.6, seed: random() });
    engine.addLink(b, w2.node, { mat: 'steel', stiff: 1, breakStrain: 0.6, seed: random() });
    // Cross-brace: with both diagonals the cart is one rigid truss, so the
    // chassis cannot swing down like a pendulum and drag a wheel underground.
    engine.addLink(a, w2.node, { mat: 'steel', stiff: 1, breakStrain: 0.6, seed: random() });
    engine.addLink(b, w1.node, { mat: 'steel', stiff: 1, breakStrain: 0.6, seed: random() });
    let rocket = null;
    if (withRocket) {
      // One small booster on each chassis joint, so the thrust does not pitch the cart.
      engine.addRocket(a, -0.05, { fuel: ROCKET_SPEC.fuel, thrust: 300 });
      rocket = engine.addRocket(b, -0.05, { fuel: ROCKET_SPEC.fuel, thrust: 300 });
    }
    cart = { a, b, w1, w2, rocket };
    return cart;
  }

  /** A beam bridge across the gap, the way a player might build it: a flat
   *  deck the cart can roll along, held up by a pier in the pit with struts
   *  below the deck. Nothing stands above the deck line, so a wheel rolling
   *  along it never meets a beam in its path. The deck sits 6 px below ground
   *  level, so its top is flush with the ground and a wheel rolls onto it
   *  instead of tripping on a lip. */
  function buildBridgeDemo() {
    const deckY = GROUND_Y + 6;
    const deckXs = [GAP_LEFT - 24, 620, 700, 780, GAP_RIGHT + 24];
    const deck = deckXs.map((x) => engine.addNode(x, deckY, { inv: 0.9, tag: 'bridge' }));
    deck[0].pinned = true;
    deck[0].inv = 0;
    deck[deck.length - 1].pinned = true;
    deck[deck.length - 1].inv = 0;
    for (let i = 0; i < deck.length - 1; i += 1) {
      engine.addLink(deck[i], deck[i + 1], { mat: 'wood', stiff: 1, breakStrain: 0.22, seed: random() });
    }
    // A pier standing on the pit floor, with a fan of struts up to the deck.
    const pier = engine.addNode(690, PIT_Y - 3, { inv: 0.9, pinned: true, tag: 'bridge' });
    for (let i = 1; i < deck.length - 1; i += 1) {
      engine.addLink(pier, deck[i], { mat: 'wood', stiff: 1, breakStrain: 0.22, seed: random() });
    }
    return { deck, pier };
  }

  /** A zig-zag wooden tower climbing toward the star. */
  function buildTowerDemo() {
    const baseX = STAR.x;
    let left = engine.addNode(baseX - 55, GROUND_Y, { inv: 0.9, pinned: true, tag: 'tower' });
    let right = engine.addNode(baseX + 55, GROUND_Y, { inv: 0.9, pinned: true, tag: 'tower' });
    const levels = 6;
    const stepY = 62;
    for (let level = 0; level < levels; level += 1) {
      const y = GROUND_Y - (level + 1) * stepY;
      const narrow = level * 7;
      const nextLeft = engine.addNode(baseX - 55 + narrow, y, { inv: 0.9, tag: 'tower' });
      const nextRight = engine.addNode(baseX + 55 - narrow, y, { inv: 0.9, tag: 'tower' });
      engine.addLink(left, nextLeft, { mat: 'wood', stiff: 1, breakStrain: 0.22, seed: random() });
      engine.addLink(right, nextRight, { mat: 'wood', stiff: 1, breakStrain: 0.22, seed: random() });
      engine.addLink(left, nextRight, { mat: 'wood', stiff: 1, breakStrain: 0.22, seed: random() });
      engine.addLink(right, nextLeft, { mat: 'wood', stiff: 1, breakStrain: 0.22, seed: random() });
      engine.addLink(nextLeft, nextRight, { mat: 'wood', stiff: 1, breakStrain: 0.22, seed: random() });
      left = nextLeft;
      right = nextRight;
    }
    return { topLeft: left, topRight: right };
  }

  /** The old tower the wrecking crew must flatten, with a gold crown on top. */
  function buildWreckTower() {
    towerNodes = [];
    towerHome = [];
    const cols = 4;
    const rows = 5;
    const x0 = 880;
    const dx = 46;
    const dy = 52;
    const grid = [];
    for (let row = 0; row < rows; row += 1) {
      grid[row] = [];
      for (let col = 0; col < cols; col += 1) {
        const node = engine.addNode(x0 + col * dx, GROUND_Y - 8 - row * dy, { inv: 0.9, tag: 'tower' });
        grid[row][col] = node;
        towerNodes.push(node);
        towerHome.push({ x: node.x, y: node.y });
      }
    }
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        if (col + 1 < cols) engine.addLink(grid[row][col], grid[row][col + 1], { mat: 'wood', stiff: 1, breakStrain: 0.05, seed: random() });
        if (row + 1 < rows) {
          engine.addLink(grid[row][col], grid[row + 1][col], { mat: 'wood', stiff: 1, breakStrain: 0.05, seed: random() });
          if (col + 1 < cols) engine.addLink(grid[row][col], grid[row + 1][col + 1], { mat: 'wood', stiff: 1, breakStrain: 0.05, seed: random() });
        }
      }
    }
    crown = engine.addNode(x0 + 1.5 * dx, GROUND_Y - 8 - rows * dy - 14, { inv: 0.5, r: 16, kind: 'ball', rest: 0.3, tag: 'crown' });
    engine.addLink(grid[rows - 1][1], crown, { mat: 'rope', rope: true, stiff: 1, breakStrain: 0.5, seed: random() });
    engine.addLink(grid[rows - 1][2], crown, { mat: 'rope', rope: true, stiff: 1, breakStrain: 0.5, seed: random() });
    return { grid, crown };
  }

  /** A wrecking ball on a long rope from a pinned crane hook, pulled back ready to swing. */
  function buildWreckBall() {
    const hook = engine.addNode(700, 60, { pinned: true, tag: 'hook' });
    const ball = engine.addNode(356, 301, { inv: BALL_SPEC.inv, r: BALL_SPEC.radius, kind: 'ball', rest: BALL_SPEC.rest, tag: 'wreckball' });
    engine.addLink(hook, ball, { mat: 'rope', rope: true, stiff: 1, breakStrain: 0.9, seed: random() });
    wreckBall = { hook, ball };
    return wreckBall;
  }

  // ---- missions ----

  function decorateTerrain() {
    speckles = [];
    for (const seg of terrain) {
      const len = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
      const count = Math.floor(len / 34);
      for (let i = 0; i < count; i += 1) {
        const t = random();
        speckles.push({
          x: seg.x1 + (seg.x2 - seg.x1) * t + range(random, -4, 4),
          y: seg.y1 + (seg.y2 - seg.y1) * t + range(random, 4, 26),
          r: range(random, 1.5, 3.5),
        });
      }
    }
  }

  function reset() {
    engine.clear();
    particles.length = 0;
    cart = null;
    towerNodes = [];
    towerHome = [];
    crown = null;
    wreckBall = null;
    state.mode = MODE_BUILD;
    state.score = 0;
    state.stars = 0;
    state.won = false;
    state.winHold = 0;
    state.elapsed = 0;
    state.playTime = 0;
    state.partsUsed = 0;
    state.message = '';
    state.trauma = 0;
    state.thrust = false;
    const id = state.mission.id;
    if (id === 'bridge') {
      terrain = gapTerrain();
      buildCartAt(300, true);
    } else if (id === 'tower') {
      terrain = flatGround();
    } else if (id === 'wreck') {
      terrain = flatGround();
      buildWreckTower();
      buildWreckBall();
    } else {
      terrain = [
        { x1: 0, y1: GROUND_Y, x2: 640, y2: GROUND_Y, fric: 1 },
        { x1: 640, y1: GROUND_Y, x2: 840, y2: 540, fric: 1 },
        { x1: 840, y1: 540, x2: 1040, y2: GROUND_Y, fric: 1 },
        { x1: 1040, y1: GROUND_Y, x2: FIELD.width, y2: GROUND_Y, fric: 1 },
      ];
      buildCartAt(180, false);
    }
    decorateTerrain();
  }

  function loadMission(id) {
    state.mission = missionById(id);
    reset();
  }

  function budgetLeft() {
    const budget = state.mission.budget;
    return budget === 0 ? Infinity : budget - state.partsUsed;
  }

  // ---- goals ----

  function wreckDisplaced() {
    if (towerNodes.length === 0) return 0;
    let displaced = 0;
    for (let i = 0; i < towerNodes.length; i += 1) {
      const n = towerNodes[i];
      const home = towerHome[i];
      if (Math.hypot(n.x - home.x, n.y - home.y) > 60) displaced += 1;
    }
    if (crown && Math.hypot(crown.x - (880 + 69), crown.y - (GROUND_Y - 8 - 5 * 52 - 14)) > 120) displaced += 2;
    return displaced / (towerNodes.length + 2);
  }

  function checkGoals(dt) {
    if (state.won || state.mode !== MODE_PLAY) return;
    const id = state.mission.id;
    if (id === 'bridge' && cart) {
      const frontX = Math.max(cart.w1.node.x, cart.w2.node.x);
      if (frontX > FLAG_X - 60 && cart.w1.node.grounded) {
        state.won = true;
        state.stars = state.playTime < 25 ? 3 : state.playTime < 45 ? 2 : 1;
        state.score += 100;
        state.message = `Flag reached in ${state.playTime.toFixed(1)}s — ${state.stars} star${state.stars > 1 ? 's' : ''}!`;
        if (onEvent) onEvent({ type: 'win' });
      }
    } else if (id === 'tower') {
      const near = engine.nodes.some((n) => !n.pinned && Math.hypot(n.x - STAR.x, n.y - STAR.y) < 70);
      if (near) {
        state.winHold += dt;
        if (state.winHold > 2.5) {
          state.won = true;
          state.stars = state.partsUsed <= 10 ? 3 : state.partsUsed <= 14 ? 2 : 1;
          state.score += 100;
          state.message = `Star touched and held — ${state.stars} star${state.stars > 1 ? 's' : ''}!`;
          if (onEvent) onEvent({ type: 'win' });
        }
      } else {
        state.winHold = 0;
      }
    } else if (id === 'wreck') {
      if (wreckDisplaced() >= 0.7) {
        state.won = true;
        state.stars = state.playTime < 20 ? 3 : state.playTime < 35 ? 2 : 1;
        state.score += 100;
        state.message = `Tower flattened — ${state.stars} star${state.stars > 1 ? 's' : ''}!`;
        if (onEvent) onEvent({ type: 'win' });
      }
    }
  }

  // ---- step ----

  function handleEvents(events) {
    for (const evt of events) {
      if (evt.type === 'break') {
        burstSplinters(evt.x, evt.y, evt.mat);
        state.score += 5;
        state.trauma = Math.min(1, state.trauma + 0.25);
        if (onEvent) onEvent(evt);
      } else if (evt.type === 'impact') {
        burstDust(evt.x, evt.y, evt.power);
        state.score += Math.min(10, Math.floor(evt.power / 200));
        if (evt.shake) state.trauma = Math.min(1, state.trauma + 0.3);
        if (onEvent) onEvent(evt);
      }
    }
  }

  function step(dt) {
    state.elapsed += dt;
    state.trauma = Math.max(0, state.trauma - dt * 1.6);
    if (state.mode === MODE_PLAY) {
      state.playTime += dt;
      for (const wheel of engine.wheels) wheel.powered = true;
      for (const rocket of engine.rockets) rocket.firing = state.thrust && rocket.fuel > 0;
      const events = engine.step(dt, terrain);
      handleEvents(events);
      for (const rocket of engine.rockets) {
        if (rocket.firing) burstFlame(rocket.node.x, rocket.node.y, rocket.angle);
      }
      checkGoals(dt);
    } else {
      for (const wheel of engine.wheels) wheel.powered = false;
      for (const rocket of engine.rockets) rocket.firing = false;
    }
    updateParticles(dt);
  }

  reset();

  return {
    state, engine, particles, terrain: () => terrain, speckles: () => speckles,
    cart: () => cart, crown: () => crown, wreckBall: () => wreckBall,
    star: STAR, flagX: FLAG_X, gap: { left: GAP_LEFT, right: GAP_RIGHT, pitY: PIT_Y },
    groundY: GROUND_Y,
    loadMission, reset, step, budgetLeft, wreckDisplaced,
    buildCartAt, buildBridgeDemo, buildTowerDemo, buildWreckTower, buildWreckBall,
    set onEvent(fn) { onEvent = fn; },
  };
}

// The physics engine: a verlet point-mass simulation. Bodies are points with
// mass; beams and ropes are distance links between points; wheels are points
// with a rolling radius and a motor; rockets push one point along an angle.
// No rigid-body solver, no library: the whole engine is this file, and it is
// stable because every constraint is solved several times per substep and
// links snap (with an event) instead of stretching forever.
//
// A node carries its position and its previous position; velocity is the
// difference, so forces change the previous position and collisions rewrite
// it. Events (breaks, hard impacts) are collected per step for the world to
// turn into particles, sound and score.

import { AIR_DAMPING, BALL_BREAK_SPEED, GRAVITY, ITERATIONS, SHAKE_SPEED, SUBSTEPS, THUD_SPEED } from './config.js';

export const EVENT_BREAK = 'break';
export const EVENT_IMPACT = 'impact';

/** Create a node. `opts`: inv (inverse mass), pinned, r (collision radius), rest (bounciness), fric, tag. */
function makeNode(x, y, opts) {
  return {
    x, y, px: x, py: y,
    inv: opts.pinned ? 0 : (opts.inv ?? 1),
    pinned: !!opts.pinned,
    r: opts.r ?? 3,
    rest: opts.rest ?? 0,
    fric: opts.fric ?? 0.35,
    tag: opts.tag ?? '',
    kind: opts.kind ?? 'point',
    // Per-step scratch, reset in step(): did this node touch terrain, and how hard.
    grounded: false,
    hitPower: 0,
  };
}

export function createEngine() {
  const nodes = [];
  const links = [];
  const wheels = [];
  const rockets = [];
  const events = [];

  function addNode(x, y, opts = {}) {
    const node = makeNode(x, y, opts);
    nodes.push(node);
    return node;
  }

  function addLink(a, b, opts = {}) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const link = {
      a, b,
      rest: opts.rest ?? Math.hypot(dx, dy),
      stiff: opts.stiff ?? 1,
      breakStrain: opts.breakStrain ?? Infinity,
      rope: !!opts.rope,
      mat: opts.mat ?? 'wood',
      dead: false,
      seed: opts.seed ?? 0,
    };
    links.push(link);
    return link;
  }

  function addWheel(x, y, opts = {}) {
    // A wheel rolls: almost no tangential friction, or the ground would brake
    // it faster than its motor can drive it. The motor sets its speed.
    const node = addNode(x, y, { r: opts.radius ?? 22, inv: opts.inv ?? 0.6, rest: 0.15, fric: 0.05, kind: 'wheel' });
    const wheel = {
      node,
      radius: opts.radius ?? 22,
      motor: opts.motor ?? 0,
      dir: opts.dir ?? 1,
      grounded: false,
      spin: 0,
      powered: false,
    };
    wheels.push(wheel);
    return wheel;
  }

  function addRocket(node, angle, opts = {}) {
    const rocket = {
      node,
      angle,
      fuel: opts.fuel ?? 3,
      maxFuel: opts.fuel ?? 3,
      thrust: opts.thrust ?? 2600,
      firing: false,
    };
    rockets.push(rocket);
    return rocket;
  }

  function detach(node) {
    for (let i = links.length - 1; i >= 0; i -= 1) {
      if (links[i].a === node || links[i].b === node) links.splice(i, 1);
    }
    for (let i = wheels.length - 1; i >= 0; i -= 1) {
      if (wheels[i].node === node) wheels.splice(i, 1);
    }
    for (let i = rockets.length - 1; i >= 0; i -= 1) {
      if (rockets[i].node === node) rockets.splice(i, 1);
    }
    const at = nodes.indexOf(node);
    if (at !== -1) nodes.splice(at, 1);
  }

  function removeLink(link) {
    const at = links.indexOf(link);
    if (at !== -1) links.splice(at, 1);
  }

  function nearestNode(x, y, maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (const node of nodes) {
      const d = Math.hypot(node.x - x, node.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  function nearestLink(x, y, maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (const link of links) {
      if (link.dead) continue;
      const mx = (link.a.x + link.b.x) / 2;
      const my = (link.a.y + link.b.y) / 2;
      const d = Math.hypot(mx - x, my - y);
      if (d < bestDist) {
        bestDist = d;
        best = link;
      }
    }
    return best;
  }

  function clear() {
    nodes.length = 0;
    links.length = 0;
    wheels.length = 0;
    rockets.length = 0;
    events.length = 0;
  }

  // ---- one substep ----

  function integrate(dt, gravityScale) {
    const g = GRAVITY * gravityScale * dt * dt;
    for (const node of nodes) {
      if (node.pinned || node.inv === 0) {
        node.px = node.x;
        node.py = node.y;
        continue;
      }
      const vx = (node.x - node.px) * AIR_DAMPING;
      const vy = (node.y - node.py) * AIR_DAMPING;
      node.px = node.x;
      node.py = node.y;
      node.x += vx;
      node.y += vy + g;
      node.grounded = false;
      node.hitPower = 0;
    }
    for (const rocket of rockets) {
      if (!rocket.firing || rocket.fuel <= 0) continue;
      rocket.fuel = Math.max(0, rocket.fuel - dt);
      const node = rocket.node;
      if (node.pinned || node.inv === 0) continue;
      // Acceleration changes the previous position, so the next step gains speed.
      node.px -= Math.cos(rocket.angle) * rocket.thrust * node.inv * dt * dt;
      node.py -= Math.sin(rocket.angle) * rocket.thrust * node.inv * dt * dt;
    }
  }

  function solveLinks() {
    for (const link of links) {
      if (link.dead) continue;
      const { a, b } = link;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0) continue;
      // A rope only pulls, never pushes.
      if (link.rope && dist <= link.rest) continue;
      const strain = Math.abs(dist - link.rest) / link.rest;
      if (strain > link.breakStrain) {
        link.dead = true;
        events.push({ type: EVENT_BREAK, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, mat: link.mat, power: strain });
        continue;
      }
      const w = a.inv + b.inv;
      if (w === 0) continue;
      const diff = ((dist - link.rest) / dist) * link.stiff;
      const wa = (a.inv / w) * diff;
      const wb = (b.inv / w) * diff;
      const ax = dx * wa;
      const ay = dy * wa;
      const bx = dx * wb;
      const by = dy * wb;
      a.x += ax;
      a.y += ay;
      b.x -= bx;
      b.y -= by;
      // Beams keep the plain correction: removing velocity along the beam is
      // what keeps a tower standing. Ropes get their velocity handled
      // separately (solveRopeVelocities), so the position correction here
      // must not also move the previous position.
      // A rope only: its correction also moves the previous position, so it
      // changes where the node is without inventing velocity. A rope that
      // pulls a swinging ball back onto its circle must not fling the ball
      // inward — with the previous position untouched, each correction added
      // an inward kick and the swing died. Beams keep the plain correction:
      // removing velocity along the beam is what keeps a tower standing.
    }
    // Dead links are swept at the end of the step, not mid-solve.
  }

  /** Push a node out of one terrain segment and bounce / grip it. The velocity
   *  is read BEFORE the positional push-out: the push is a correction, not a
   *  velocity, and reading it after would turn a deep correction into a
   *  launch. The push goes back to the side the node came from (its previous
   *  position): a node the solver shoved through a segment is put back above
   *  it, never ejected out the far side. */
  function collideSegment(node, seg, dt) {
    const dx = seg.x2 - seg.x1;
    const dy = seg.y2 - seg.y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return;
    const len = Math.sqrt(lenSq);
    // One of the segment's two unit normals.
    const nx0 = -dy / len;
    const ny0 = dx / len;
    let t = ((node.x - seg.x1) * dx + (node.y - seg.y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = seg.x1 + dx * t;
    const cy = seg.y1 + dy * t;
    let nx = node.x - cx;
    let ny = node.y - cy;
    const dist = Math.hypot(nx, ny);
    if (dist >= node.r || dist === 0) return;
    // Which side of the line the node came from.
    const dNow = (node.x - seg.x1) * nx0 + (node.y - seg.y1) * ny0;
    const dPrev = (node.px - seg.x1) * nx0 + (node.py - seg.y1) * ny0;
    if ((dNow > 0) !== (dPrev > 0) && dPrev !== 0) {
      // It crossed the line this substep: push back to the side it came from.
      const side = dPrev > 0 ? 1 : -1;
      nx = nx0 * side;
      ny = ny0 * side;
    } else {
      nx /= dist;
      ny /= dist;
    }
    // Velocity before the push, in px/s.
    let vx = (node.x - node.px) / dt;
    let vy = (node.y - node.py) / dt;
    node.x = cx + nx * node.r;
    node.y = cy + ny * node.r;
    const vn = vx * nx + vy * ny;
    if (vn < 0) {
      const power = -vn;
      if (power > THUD_SPEED) {
        node.hitPower = Math.max(node.hitPower, power);
        events.push({ type: EVENT_IMPACT, x: node.x, y: node.y, power, shake: power > SHAKE_SPEED });
      }
      vx -= (1 + node.rest) * vn * nx;
      vy -= (1 + node.rest) * vn * ny;
    }
    // Tangential friction grips the surface.
    const tx = -ny;
    const ty = nx;
    const vt = vx * tx + vy * ty;
    const grip = node.fric * (seg.fric ?? 1);
    vx -= vt * grip * tx;
    vy -= vt * grip * ty;
    node.px = node.x - vx * dt;
    node.py = node.y - vy * dt;
    if (ny < -0.5) node.grounded = true;
  }

  function collideTerrain(terrain, dt) {
    for (const node of nodes) {
      if (node.pinned || node.inv === 0 || node.r <= 0) continue;
      for (const seg of terrain) collideSegment(node, seg, dt);
    }
    collideLinks(dt);
    // Balls and wheels also bounce off each other, lightly.
    for (let i = 0; i < nodes.length; i += 1) {
      const a = nodes[i];
      if (a.kind === 'point') continue;
      for (let j = i + 1; j < nodes.length; j += 1) {
        const b = nodes[j];
        if (b.kind === 'point') continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = a.r + b.r;
        if (dist === 0 || dist >= min) continue;
        const push = (min - dist) / dist / 2;
        const w = a.inv + b.inv || 1;
        a.x -= dx * push * (a.inv / w) * 2;
        a.y -= dy * push * (a.inv / w) * 2;
        b.x += dx * push * (b.inv / w) * 2;
        b.y += dy * push * (b.inv / w) * 2;
      }
    }
  }

  /**
   * Wheels, balls and loose joints rest on beams, not just on terrain: treat
   * every beam as a thin solid segment. A node never collides with a beam it
   * is an endpoint of (its own joint), and ropes are too thin to stand on.
   * A wrecking ball arriving fast smashes the beam instead of bouncing off
   * it, so a good swing ploughs through a tower rather than rebounding
   * from a rigid wall.
   */
  function collideLinks(dt) {
    for (const node of nodes) {
      if (node.pinned || node.inv === 0 || node.r <= 0) continue;
      for (const link of links) {
        if (link.dead || link.rope) continue;
        if (link.a === node || link.b === node) continue;
        const half = link.mat === 'steel' ? 4 : 5;
        const seg = {
          x1: link.a.x, y1: link.a.y, x2: link.b.x, y2: link.b.y,
          fric: 0.6,
        };
        const savedR = node.r;
        node.r = savedR + half;
        // A fast ball smashes the beam; skip the ordinary bounce so the
        // ball keeps its speed and ploughs on through the wreckage.
        const smashed = node.kind === 'ball' && smashBeam(node, link, seg, dt);
        if (!smashed) collideSegment(node, seg, dt);
        node.r = savedR;
        if (node.grounded) break;
      }
    }
  }

  /**
   * True when a ball is touching a beam and closing on it fast enough to
   * smash it. Marks the beam dead and reports the break (power is how far
   * past the break speed the hit was). The caller skips the ordinary
   * segment collision, so the ball keeps its speed through the break.
   */
  function smashBeam(node, link, seg, dt) {
    const dx = seg.x2 - seg.x1;
    const dy = seg.y2 - seg.y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return false;
    let t = ((node.x - seg.x1) * dx + (node.y - seg.y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = seg.x1 + dx * t;
    const cy = seg.y1 + dy * t;
    const dist = Math.hypot(node.x - cx, node.y - cy);
    if (dist >= node.r || dist === 0) return false;
    // Closing speed along the beam's outward normal (positive = arriving).
    const nx = (node.x - cx) / dist;
    const ny = (node.y - cy) / dist;
    const vx = (node.x - node.px) / dt;
    const vy = (node.y - node.py) / dt;
    const closing = -(vx * nx + vy * ny);
    if (closing < BALL_BREAK_SPEED) return false;
    link.dead = true;
    events.push({
      type: EVENT_BREAK,
      x: cx, y: cy, mat: link.mat, power: closing / BALL_BREAK_SPEED,
    });
    return true;
  }

  /**
   * Ropes, after the position solve: remove any velocity along the rope.
   * The position correction can leave a spurious inward kick (the swing's
   * curvature makes the ball drift outward, the correction shoves it back,
   * and that shove becomes inward speed, so the ball falls off its circle
   * and the swing dies). Removing the radial velocity — split by inverse
   * mass, by moving the previous positions — leaves the swing purely
   * tangential, so a pendulum keeps swinging instead of sagging to a stop.
   * Work is in px per substep, so no dt is needed.
   */
  function solveRopeVelocities() {
    for (const link of links) {
      if (!link.rope || link.dead) continue;
      const { a, b } = link;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0) continue;
      const ux = dx / dist;
      const uy = dy / dist;
      const w = a.inv + b.inv;
      if (w === 0) continue;
      const relX = (b.x - b.px) - (a.x - a.px);
      const relY = (b.y - b.py) - (a.y - a.py);
      const radial = relX * ux + relY * uy;
      if (radial === 0) continue;
      const wa = a.inv / w;
      const wb = b.inv / w;
      a.px -= radial * wa * ux;
      a.py -= radial * wa * uy;
      b.px += radial * wb * ux;
      b.py += radial * wb * uy;
    }
  }

  function driveWheels(dt) {
    for (const wheel of wheels) {
      const node = wheel.node;
      wheel.grounded = node.grounded;
      if (!wheel.powered || wheel.motor === 0 || !wheel.grounded) continue;
      const vx = (node.x - node.px) / dt;
      const target = wheel.motor * wheel.dir;
      const next = vx + (target - vx) * 0.22;
      node.px = node.x - next * dt;
      wheel.spin += (next / wheel.radius) * dt;
    }
  }

  /**
   * Advance the world by `dt` seconds over `terrain` (segments {x1,y1,x2,y2,fric}).
   * Returns the events of this step; the array is reused, so read it before the next step.
   */
  function step(dt, terrain, gravityScale = 1) {
    events.length = 0;
    const sub = dt / SUBSTEPS;
    for (let s = 0; s < SUBSTEPS; s += 1) {
      integrate(sub, gravityScale);
      for (let i = 0; i < ITERATIONS; i += 1) solveLinks();
      solveRopeVelocities();
      collideTerrain(terrain, sub);
      driveWheels(sub);
    }
    for (let i = links.length - 1; i >= 0; i -= 1) {
      if (links[i].dead) links.splice(i, 1);
    }
    return events;
  }

  return {
    nodes, links, wheels, rockets, events,
    addNode, addLink, addWheel, addRocket, detach, removeLink,
    nearestNode, nearestLink, clear, step,
  };
}

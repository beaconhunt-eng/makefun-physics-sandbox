// The screenshot scenes behind ?shot=cover|collapse|tower|build (plus two
// cover variants for the duel). Each one plays the real rules forward from a
// fresh world for a fixed number of fixed steps, so the frame is what a short
// game really looks like and the same seed always gives the same frame.
// Nothing here draws a fake scene: every pixel comes from the game itself.

import { STEP } from './config.js';
import { MODE_PLAY } from './world.js';
import { SCREEN_GAME } from './render.js';

/**
 * Run the world in play mode for `seconds` with the thrust held as given,
 * in fixed steps. Returns nothing; the world holds the result.
 */
function runPlay(world, seconds, thrust) {
  world.state.mode = MODE_PLAY;
  world.state.thrust = thrust;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP);
  world.state.thrust = false;
}

/** Stage `name` on a fresh world and return the screen to draw over it. */
export function stageShot(name, world, builder) {
  if (name === 'cover') {
    // The cart crosses a player-built truss bridge, rocket lit, mid-gap.
    world.loadMission('bridge');
    world.buildBridgeDemo();
    world.state.mode = MODE_PLAY;
    world.state.thrust = true;
    runPlay(world, 1.15, true);
    builder.setTool('wood');
    return { screen: SCREEN_GAME };
  }
  if (name === 'coverB') {
    // Demolition close-up: the wrecking ball has just smashed the tower.
    world.loadMission('wreck');
    world.state.mode = MODE_PLAY;
    runPlay(world, 3.0, false);
    builder.setTool('ball');
    return { screen: SCREEN_GAME };
  }
  if (name === 'coverC') {
    // A rocket cart flies off the hill toward the flag, airborne.
    world.loadMission('free');
    world.state.mode = MODE_PLAY;
    world.state.thrust = true;
    runPlay(world, 2.9, true);
    builder.setTool('rocket');
    return { screen: SCREEN_GAME };
  }
  if (name === 'collapse') {
    // The tower mid-collapse: ball through the middle, beams and dust flying.
    world.loadMission('wreck');
    world.state.mode = MODE_PLAY;
    runPlay(world, 3.0, false);
    builder.setTool('ball');
    return { screen: SCREEN_GAME };
  }
  if (name === 'tower') {
    // A tall wooden tower reaches for the star, rope crane on top.
    world.loadMission('tower');
    const top = world.buildTowerDemo();
    const engine = world.engine;
    const hook = engine.addNode(top.topLeft.x, top.topLeft.y - 10, { inv: 0.9, tag: 'tower' });
    engine.addLink(top.topLeft, hook, { mat: 'rope', rope: true, stiff: 1, breakStrain: 0.5, seed: 0.4 });
    engine.addLink(top.topRight, hook, { mat: 'rope', rope: true, stiff: 1, breakStrain: 0.5, seed: 0.6 });
    world.state.mode = MODE_PLAY;
    runPlay(world, 1.2, false);
    builder.setTool('wood');
    return { screen: SCREEN_GAME };
  }
  // 'build': build mode, a half-finished bridge and a ghost beam in hand.
  world.loadMission('bridge');
  const demo = world.buildBridgeDemo();
  // Remove the right half, so the bridge is visibly half-built.
  const engine = world.engine;
  for (const link of [...engine.links]) {
    if (link.a.x > 700 || link.b.x > 700) engine.removeLink(link);
  }
  for (const node of [...engine.nodes]) {
    if (node.tag === 'bridge' && node.x > 700 && !node.pinned) engine.detach(node);
  }
  void demo;
  builder.setTool('wood');
  builder.state.ghost = {
    kind: 'beam', mat: 'wood',
    x1: 700, y1: 646, x2: 780, y2: 646, valid: true,
  };
  return { screen: SCREEN_GAME };
}

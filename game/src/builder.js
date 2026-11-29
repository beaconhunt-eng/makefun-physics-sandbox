// Build mode: what the mouse does with a tool in hand. Beams and ropes are
// dragged from one point to another; wheels, balls and rockets are clicked
// into place; anchors pin joints; grab drags joints; erase removes parts.
// Endpoints snap to nearby joints first, then to a 10 px grid, so a player
// can place precisely and beams join into one structure instead of floating.

import { MAX_LINKS, MAX_NODES } from './config.js';
import { BALL_SPEC, ROCKET_SPEC, WHEEL_SPEC, beamSpec, toolById } from './parts.js';
import { MODE_BUILD } from './world.js';

const SNAP_NODE = 18;
const SNAP_GRID = 10;
const ERASE_DIST = 24;

export function createBuilder(world) {
  const engine = world.engine;
  const state = {
    tool: 'wood',
    dragStart: null,
    dragCurrent: null,
    dragNode: null,
    rocketNode: null,
    rocketAngle: 0,
    ghost: null,
    hint: '',
  };

  function snapPoint(x, y) {
    const node = engine.nearestNode(x, y, SNAP_NODE);
    if (node) return { x: node.x, y: node.y, node };
    return {
      x: Math.round(x / SNAP_GRID) * SNAP_GRID,
      y: Math.round(y / SNAP_GRID) * SNAP_GRID,
      node: null,
    };
  }

  function canAfford(cost) {
    return world.budgetLeft() >= cost;
  }

  function nodeFor(point, opts) {
    if (point.node) return point.node;
    if (engine.nodes.length >= MAX_NODES) return null;
    return engine.addNode(point.x, point.y, opts);
  }

  function placeBeam(start, end, toolId) {
    const spec = beamSpec(toolId);
    const len = Math.hypot(end.x - start.x, end.y - start.y);
    if (len < spec.minLen || len > spec.maxLen) return false;
    if (!canAfford(spec.cost)) return false;
    if (engine.links.length >= MAX_LINKS) return false;
    const a = nodeFor(start, { inv: 0.9, tag: 'player' });
    const b = nodeFor(end, { inv: 0.9, tag: 'player' });
    if (!a || !b || a === b) return false;
    engine.addLink(a, b, {
      mat: spec.mat, stiff: spec.stiff, breakStrain: spec.breakStrain,
      rope: !!spec.rope, seed: Math.random(),
    });
    world.state.partsUsed += spec.cost;
    return true;
  }

  function placeWheel(point) {
    if (!canAfford(WHEEL_SPEC.cost)) return false;
    const near = engine.nearestNode(point.x, point.y, 46);
    const wheel = engine.addWheel(point.x, point.y, { radius: WHEEL_SPEC.radius, motor: WHEEL_SPEC.motor, inv: WHEEL_SPEC.inv });
    if (near) engine.addLink(near, wheel.node, { mat: 'steel', stiff: 1, breakStrain: 0.3, seed: Math.random() });
    world.state.partsUsed += WHEEL_SPEC.cost;
    return true;
  }

  function placeBall(point) {
    if (!canAfford(BALL_SPEC.cost)) return false;
    engine.addNode(point.x, point.y, { inv: BALL_SPEC.inv, r: BALL_SPEC.radius, kind: 'ball', rest: BALL_SPEC.rest, tag: 'player' });
    world.state.partsUsed += BALL_SPEC.cost;
    return true;
  }

  function attachRocket(node, angle) {
    if (!node || !canAfford(ROCKET_SPEC.cost)) return false;
    engine.addRocket(node, angle, { fuel: ROCKET_SPEC.fuel, thrust: ROCKET_SPEC.thrust });
    world.state.partsUsed += ROCKET_SPEC.cost;
    return true;
  }

  function eraseAt(x, y) {
    const node = engine.nearestNode(x, y, ERASE_DIST);
    if (node && !node.pinned) {
      engine.detach(node);
      return true;
    }
    const link = engine.nearestLink(x, y, ERASE_DIST);
    if (link) {
      engine.removeLink(link);
      return true;
    }
    return false;
  }

  function setTool(id) {
    state.tool = toolById(id).id;
    state.dragStart = null;
    state.dragNode = null;
    state.rocketNode = null;
    state.ghost = null;
    state.hint = toolById(id).hint;
  }

  function handleDown(x, y, button) {
    if (world.state.mode !== MODE_BUILD) return false;
    if (button === 2) {
      eraseAt(x, y);
      return true;
    }
    const tool = toolById(state.tool);
    if (tool.kind === 'beam') {
      state.dragStart = snapPoint(x, y);
      state.dragCurrent = { ...state.dragStart };
      return true;
    }
    if (tool.kind === 'wheel') return placeWheel({ x, y });
    if (tool.kind === 'ball') return placeBall({ x, y });
    if (tool.kind === 'rocket') {
      const node = engine.nearestNode(x, y, 30);
      if (node) {
        state.rocketNode = node;
        state.rocketAngle = Math.atan2(y - node.y, x - node.x);
        return true;
      }
      return false;
    }
    if (tool.kind === 'anchor') {
      const node = engine.nearestNode(x, y, 20);
      if (node) {
        node.pinned = !node.pinned;
        node.inv = node.pinned ? 0 : 0.9;
        return true;
      }
      return false;
    }
    if (tool.kind === 'grab') {
      const node = engine.nearestNode(x, y, 20);
      if (node && !node.pinned) {
        state.dragNode = node;
        return true;
      }
      return false;
    }
    if (tool.kind === 'erase') return eraseAt(x, y);
    return false;
  }

  function handleMove(x, y) {
    if (state.dragStart) {
      state.dragCurrent = snapPoint(x, y);
      const spec = beamSpec(state.tool);
      const len = Math.hypot(state.dragCurrent.x - state.dragStart.x, state.dragCurrent.y - state.dragStart.y);
      state.ghost = {
        kind: 'beam', mat: spec.mat,
        x1: state.dragStart.x, y1: state.dragStart.y,
        x2: state.dragCurrent.x, y2: state.dragCurrent.y,
        valid: len >= spec.minLen && len <= spec.maxLen && canAfford(spec.cost),
      };
      return;
    }
    if (state.dragNode) {
      state.dragNode.x = x;
      state.dragNode.y = y;
      state.dragNode.px = x;
      state.dragNode.py = y;
      return;
    }
    if (state.rocketNode) {
      state.rocketAngle = Math.atan2(y - state.rocketNode.y, x - state.rocketNode.x);
      state.ghost = {
        kind: 'rocket', x1: state.rocketNode.x, y1: state.rocketNode.y,
        angle: state.rocketAngle, valid: canAfford(ROCKET_SPEC.cost),
      };
      return;
    }
    // Hover preview for click tools.
    const tool = toolById(state.tool);
    if (tool.kind === 'wheel') {
      state.ghost = { kind: 'wheel', x1: x, y1: y, valid: canAfford(WHEEL_SPEC.cost) };
    } else if (tool.kind === 'ball') {
      state.ghost = { kind: 'ball', x1: x, y1: y, valid: canAfford(BALL_SPEC.cost) };
    } else if (tool.kind === 'anchor') {
      const node = engine.nearestNode(x, y, 20);
      state.ghost = node ? { kind: 'anchor', x1: node.x, y1: node.y, valid: true } : null;
    } else {
      state.ghost = null;
    }
  }

  function handleUp(x, y) {
    if (state.dragStart) {
      const end = snapPoint(x, y);
      const ok = placeBeam(state.dragStart, end, state.tool);
      state.dragStart = null;
      state.dragCurrent = null;
      state.ghost = null;
      return ok;
    }
    if (state.dragNode) {
      state.dragNode = null;
      return true;
    }
    if (state.rocketNode) {
      const ok = attachRocket(state.rocketNode, state.rocketAngle);
      state.rocketNode = null;
      state.ghost = null;
      return ok;
    }
    return false;
  }

  function cancel() {
    state.dragStart = null;
    state.dragNode = null;
    state.rocketNode = null;
    state.ghost = null;
  }

  setTool('wood');

  return { state, setTool, handleDown, handleMove, handleUp, cancel };
}

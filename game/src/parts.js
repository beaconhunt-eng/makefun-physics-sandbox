// The build catalogue: every part the player can place, with its cost, its
// physics (beam strength, wheel motor, rocket thrust) and its toolbar entry.
// A part's cost is charged against the mission's budget; free play has none.

export const BEAM = {
  wood: {
    mat: 'wood',
    stiff: 1,
    breakStrain: 0.22,
    maxLen: 240,
    minLen: 24,
    cost: 1,
    width: 10,
  },
  steel: {
    mat: 'steel',
    stiff: 1,
    breakStrain: 0.12,
    maxLen: 200,
    minLen: 24,
    cost: 3,
    width: 8,
  },
  rope: {
    mat: 'rope',
    stiff: 1,
    breakStrain: 0.3,
    maxLen: 320,
    minLen: 20,
    cost: 1,
    width: 3,
    rope: true,
  },
};

export const WHEEL_SPEC = { radius: 22, motor: 420, cost: 2, inv: 0.55 };
export const ROCKET_SPEC = { fuel: 3, thrust: 3400, cost: 4 };
export const BALL_SPEC = { radius: 18, cost: 2, inv: 0.3, rest: 0.45 };

/**
 * Toolbar tools, in the order they show. `kind` is what the builder does with
 * a drag or a click; `key` is the keyboard shortcut; `cost` is per part.
 */
export const TOOLS = [
  { id: 'wood', name: 'Wood Beam', kind: 'beam', key: '1', cost: 1, hint: 'Drag to lay a wooden beam. Snaps to joints.' },
  { id: 'steel', name: 'Steel Beam', kind: 'beam', key: '2', cost: 3, hint: 'Drag to lay a stiff steel beam. Strong, pricey.' },
  { id: 'rope', name: 'Rope', kind: 'beam', key: '3', cost: 1, hint: 'Drag to hang a rope. Pulls only, never pushes.' },
  { id: 'wheel', name: 'Wheel', kind: 'wheel', key: '4', cost: 2, hint: 'Click to drop a motor wheel. It rolls when you press Play.' },
  { id: 'rocket', name: 'Rocket', kind: 'rocket', key: '5', cost: 4, hint: 'Click a joint to bolt on a rocket. Drag to aim it.' },
  { id: 'ball', name: 'Wreck Ball', kind: 'ball', key: '6', cost: 2, hint: 'Click to drop a heavy bouncy ball.' },
  { id: 'anchor', name: 'Anchor', kind: 'anchor', key: '7', cost: 0, hint: 'Click a joint to pin it in place, or free it.' },
  { id: 'grab', name: 'Grab', kind: 'grab', key: '8', cost: 0, hint: 'Drag joints around to reshape your build.' },
  { id: 'erase', name: 'Erase', kind: 'erase', key: '9', cost: 0, hint: 'Click a part to remove it.' },
];

export function toolById(id) {
  return TOOLS.find((tool) => tool.id === id) ?? TOOLS[0];
}

export function beamSpec(id) {
  return BEAM[id] ?? BEAM.wood;
}

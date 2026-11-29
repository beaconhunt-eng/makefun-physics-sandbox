// Keyboard and mouse state for the canvas. Keys are tracked by code so the
// game can tell a held key from one just pressed; the mouse reports canvas
// pixels, and the renderer converts them to world coordinates.

export const ACTION = {
  PLAY: 'play',
  RESET: 'reset',
  BUILD: 'build',
  MUTE: 'mute',
};

export function createInput(canvas) {
  const keys = new Set();
  const justPressed = new Set();
  const mouse = { x: 0, y: 0, down: false, rightDown: false };

  function keyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    justPressed.add(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  }

  function keyUp(event) {
    keys.delete(event.code);
  }

  function updateMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }

  function mouseDown(event) {
    updateMouse(event);
    if (event.button === 0) mouse.down = true;
    if (event.button === 2) mouse.rightDown = true;
  }

  function mouseUp(event) {
    if (event.button === 0) mouse.down = false;
    if (event.button === 2) mouse.rightDown = false;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('mousemove', updateMouse);
  canvas.addEventListener('mousedown', mouseDown);
  window.addEventListener('mouseup', mouseUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function held(code) {
    return keys.has(code);
  }

  /** True once for the frame in which the key went down. */
  function pressed(code) {
    return justPressed.has(code);
  }

  /** Clear the just-pressed set; call once per frame, after reading it. */
  function endFrame() {
    justPressed.clear();
  }

  return { keys, mouse, held, pressed, endFrame };
}

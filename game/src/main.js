// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between a title screen and
// the sandbox itself, in build or play mode.
//
// ?seed=N fixes the random stream. ?shot=cover|coverB|coverC|collapse|tower|build
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.

import { FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, MODE_BUILD, MODE_PLAY, MISSIONS } from './world.js';
import { createBuilder } from './builder.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_GAME, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { TOOLS } from './parts.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const toolbar = document.getElementById('toolbar');
const missionBar = document.getElementById('missions');
const scoreLabel = document.getElementById('score');
const playButton = document.getElementById('btn-play');
const resetButton = document.getElementById('btn-reset');
const soundButton = document.getElementById('btn-sound');

const world = createWorld(createRandom(seed));
const builder = createBuilder(world);
const renderer = createRenderer(canvas);
const audio = createAudio();

world.onEvent = (event) => {
  if (event.type === 'break') audio.snap();
  else if (event.type === 'impact') audio.thud(event.power);
  else if (event.type === 'win') audio.win();
};

/** Build the toolbar buttons from the part catalogue, and the mission tabs. */
function buildChrome() {
  for (const tool of TOOLS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tool';
    button.dataset.tool = tool.id;
    button.innerHTML = `<span class="tool-name">${tool.name}</span><span class="tool-cost">${tool.cost === 0 ? 'free' : tool.cost + ' pt'}</span><span class="tool-key">${tool.key}</span>`;
    button.addEventListener('click', () => {
      audio.resume();
      audio.click();
      builder.setTool(tool.id);
      syncChrome();
    });
    toolbar.appendChild(button);
  }
  for (const mission of MISSIONS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mission';
    button.dataset.mission = mission.id;
    button.textContent = mission.name;
    button.addEventListener('click', () => {
      audio.resume();
      audio.click();
      world.loadMission(mission.id);
      builder.cancel();
      setScreen(SCREEN_GAME);
      syncChrome();
    });
    missionBar.appendChild(button);
  }
}

function syncChrome() {
  for (const button of toolbar.querySelectorAll('.tool')) {
    button.classList.toggle('active', button.dataset.tool === builder.state.tool);
  }
  for (const button of missionBar.querySelectorAll('.mission')) {
    button.classList.toggle('active', button.dataset.mission === world.state.mission.id);
  }
  playButton.textContent = world.state.mode === MODE_PLAY ? '⏸ Pause' : '▶ Play';
  playButton.classList.toggle('playing', world.state.mode === MODE_PLAY);
  scoreLabel.textContent = `Score ${world.state.score}`;
  document.getElementById('hint').textContent = builder.state.hint || world.state.mission.objective;
}

function setMode(mode) {
  world.state.mode = mode;
  if (mode === MODE_BUILD) {
    world.state.thrust = false;
    audio.setRocket(false);
  }
  syncChrome();
}

let screen = SCREEN_TITLE;
function setScreen(next) {
  screen = next;
}

function runShot(name) {
  const scene = stageShot(name, world, builder);
  setScreen(scene.screen);
  syncChrome();
  let painted = 0;
  function paint() {
    renderer.draw(world, builder, screen, performance.now());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let wasDown = false;

  buildChrome();
  syncChrome();

  function togglePlay() {
    audio.resume();
    if (world.state.mode === MODE_PLAY) setMode(MODE_BUILD);
    else setMode(MODE_PLAY);
  }

  playButton.addEventListener('click', togglePlay);
  resetButton.addEventListener('click', () => {
    audio.resume();
    audio.click();
    world.reset();
    builder.cancel();
    syncChrome();
  });
  soundButton.addEventListener('click', () => {
    audio.resume();
    const muted = audio.toggleMute();
    soundButton.textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
  });

  function handleKeys() {
    if (input.pressed('Space')) {
      if (screen === SCREEN_TITLE) setScreen(SCREEN_GAME);
      else togglePlay();
    }
    if (input.pressed('KeyR')) {
      world.reset();
      builder.cancel();
    }
    if (input.pressed('KeyB')) setMode(MODE_BUILD);
    if (input.pressed('KeyM')) {
      const muted = audio.toggleMute();
      soundButton.textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
    }
    for (const tool of TOOLS) {
      if (input.pressed(`Digit${tool.key}`)) {
        builder.setTool(tool.id);
        syncChrome();
      }
    }
  }

  function handleMouse() {
    const point = renderer.toWorld(input.mouse.x, input.mouse.y);
    if (point.x < 0 || point.x > FIELD.width || point.y < 0 || point.y > FIELD.height) return;
    if (screen === SCREEN_TITLE) {
      if (input.mouse.down && !wasDown) {
        audio.resume();
        setScreen(SCREEN_GAME);
      }
      wasDown = input.mouse.down;
      return;
    }
    if (world.state.mode === MODE_PLAY) {
      // Holding the mouse fires every rocket.
      world.state.thrust = input.mouse.down;
      audio.setRocket(input.mouse.down);
      wasDown = input.mouse.down;
      return;
    }
    builder.handleMove(point.x, point.y);
    if (input.mouse.down && !wasDown) {
      audio.resume();
      if (builder.handleDown(point.x, point.y, 0)) audio.place();
    } else if (input.mouse.rightDown && !wasDown) {
      builder.handleDown(point.x, point.y, 2);
    }
    if (!input.mouse.down && wasDown) {
      if (builder.handleUp(point.x, point.y)) audio.place();
    }
    wasDown = input.mouse.down;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleKeys();
    handleMouse();
    while (accumulator >= STEP) {
      world.step(STEP);
      accumulator -= STEP;
    }
    renderer.draw(world, builder, screen, now);
    syncChrome();
    input.endFrame();
  }

  requestAnimationFrame(frame);
}

if (shot) {
  buildChrome();
  runShot(shot);
} else {
  runGame();
}

// A handle for scripted playtests: the world, builder and renderer, read-only
// from the page's own console. Used by the maker's own test scripts.
window.__tumble = { world, builder, renderer };

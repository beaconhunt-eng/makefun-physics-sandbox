// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 field is scaled to fit the canvas and centred. Materials are
// textured in code — wood grain, steel rivets, sagging rope, spinning wheels,
// rocket flame — so the scene looks built, not dumped. No images are loaded.

import { FIELD, FONT, PALETTE } from './config.js';
import { MODE_PLAY } from './world.js';
import { createRandom, range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_GAME = 'game';

const CLOUD_COUNT = 6;

function starPath(ctx, x, y, r, points = 5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? r : r * 0.45;
    const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, w: 0, h: 0 };
  const cloudRandom = createRandom(7);
  const clouds = [];
  for (let i = 0; i < CLOUD_COUNT; i += 1) {
    clouds.push({
      x: range(cloudRandom, 0, FIELD.width),
      y: range(cloudRandom, 40, 220),
      s: range(cloudRandom, 0.7, 1.5),
      speed: range(cloudRandom, 4, 10),
    });
  }
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    view.w = canvas.width;
    view.h = canvas.height;
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  function toWorld(cx, cy) {
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (cx * ratio - view.x) / view.scale,
      y: (cy * ratio - view.y) / view.scale,
    };
  }

  function text(value, x, y, size, color, align = 'left', weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`.trim());
    ctx.font = fonts.get(key);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function drawBackground(time) {
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.horizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun with a soft glow, top right.
    const sunX = 1090;
    const sunY = 110;
    const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 120);
    glow.addColorStop(0, PALETTE.sunGlow);
    glow.addColorStop(1, 'rgba(255, 237, 176, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 120, sunY - 120, 240, 240);
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = PALETTE.cloud;
    for (const cloud of clouds) {
      const cx = (cloud.x + (time / 1000) * cloud.speed) % (FIELD.width + 240) - 120;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(cx, cloud.y, 22 * cloud.s, 0, Math.PI * 2);
      ctx.arc(cx + 26 * cloud.s, cloud.y + 6 * cloud.s, 16 * cloud.s, 0, Math.PI * 2);
      ctx.arc(cx - 26 * cloud.s, cloud.y + 8 * cloud.s, 14 * cloud.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Two hill layers for depth.
    ctx.fillStyle = PALETTE.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, 640);
    ctx.quadraticCurveTo(240, 520, 520, 620);
    ctx.quadraticCurveTo(820, 700, 1280, 560);
    ctx.lineTo(1280, 720);
    ctx.lineTo(0, 720);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, 640);
    ctx.quadraticCurveTo(360, 580, 700, 640);
    ctx.quadraticCurveTo(1020, 690, 1280, 610);
    ctx.lineTo(1280, 720);
    ctx.lineTo(0, 720);
    ctx.closePath();
    ctx.fill();
  }

  function drawTerrain(world) {
    const terrain = world.terrain();
    // Dirt body: the polyline closed down to the bottom of the field.
    ctx.fillStyle = PALETTE.dirt;
    ctx.beginPath();
    ctx.moveTo(terrain[0].x1, terrain[0].y1);
    for (const seg of terrain) ctx.lineTo(seg.x2, seg.y2);
    ctx.lineTo(FIELD.width, FIELD.height);
    ctx.lineTo(0, FIELD.height);
    ctx.closePath();
    ctx.fill();
    // Speckles for texture.
    ctx.fillStyle = PALETTE.dirtDark;
    for (const s of world.speckles()) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Grass cap on every segment.
    ctx.strokeStyle = PALETTE.grass;
    ctx.lineCap = 'round';
    for (const seg of terrain) {
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1 - 3);
      ctx.lineTo(seg.x2, seg.y2 - 3);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.grassDark;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1 + 2);
      ctx.lineTo(seg.x2, seg.y2 + 2);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.grass;
    }
    // Water at the bottom of the gap (bridge mission only).
    if (world.state.mission.id === 'bridge') {
      const gap = world.gap;
      ctx.fillStyle = PALETTE.water;
      ctx.fillRect(gap.left + 4, gap.pitY - 8, gap.right - gap.left - 8, FIELD.height - gap.pitY + 8);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(gap.left + 4, gap.pitY - 8, gap.right - gap.left - 8, 3);
    }
  }

  function drawFlag(world) {
    const x = world.flagX;
    const y = world.groundY;
    ctx.strokeStyle = '#5f6d7c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 92);
    ctx.stroke();
    // A waving flag: the tip swings with time.
    const wave = Math.sin(world.state.elapsed * 4) * 5;
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.moveTo(x, y - 92);
    ctx.lineTo(x + 52, y - 80 + wave);
    ctx.lineTo(x, y - 66);
    ctx.closePath();
    ctx.fill();
    text('FLAG', x + 26, y - 100, 15, PALETTE.text, 'center', 'bold');
  }

  function drawStar(world) {
    const star = world.star;
    const pulse = 1 + Math.sin(world.state.elapsed * 3) * 0.12;
    const glow = ctx.createRadialGradient(star.x, star.y, 4, star.x, star.y, 60 * pulse);
    glow.addColorStop(0, 'rgba(242, 201, 76, 0.55)');
    glow.addColorStop(1, 'rgba(242, 201, 76, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(star.x - 60, star.y - 60, 120, 120);
    ctx.fillStyle = PALETTE.gold;
    starPath(ctx, star.x, star.y, 26 * pulse);
    ctx.fill();
    ctx.fillStyle = '#fff6cf';
    starPath(ctx, star.x, star.y, 12 * pulse);
    ctx.fill();
  }

  function drawLink(link) {
    const { a, b } = link;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) return;
    const nx = -dy / len;
    const ny = dx / len;
    if (link.mat === 'rope') {
      const sag = Math.min(16, len * 0.07);
      const mx = (a.x + b.x) / 2 + nx * 0;
      const my = (a.y + b.y) / 2 + sag;
      ctx.strokeStyle = PALETTE.ropeDark;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.rope;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();
      return;
    }
    const width = link.mat === 'steel' ? 8 : 10;
    const base = link.mat === 'steel' ? PALETTE.steel : PALETTE.wood;
    const dark = link.mat === 'steel' ? PALETTE.steelDark : PALETTE.woodDark;
    const light = link.mat === 'steel' ? PALETTE.steelLight : PALETTE.woodLight;
    ctx.strokeStyle = base;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    // Grain: two offset lines that follow the beam.
    const wobble = (link.seed - 0.5) * 4;
    ctx.strokeStyle = dark;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * 2 + wobble * 0.4, a.y + ny * 2);
    ctx.lineTo(b.x + nx * 2 + wobble * 0.4, b.y + ny * 2);
    ctx.stroke();
    ctx.strokeStyle = light;
    ctx.beginPath();
    ctx.moveTo(a.x - nx * 2.5, a.y - ny * 2.5);
    ctx.lineTo(b.x - nx * 2.5, b.y - ny * 2.5);
    ctx.stroke();
    // Bolts at both ends.
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(a.x, a.y, 3, 0, Math.PI * 2);
    ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawNode(node) {
    if (node.kind !== 'point') return;
    ctx.fillStyle = node.pinned ? PALETTE.gold : PALETTE.woodDark;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.pinned ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (node.pinned) {
      ctx.strokeStyle = PALETTE.panel;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(node.x, node.y, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawWheel(wheel, time) {
    const node = wheel.node;
    ctx.fillStyle = PALETTE.tire;
    ctx.beginPath();
    ctx.arc(node.x, node.y, wheel.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#454c57';
    ctx.beginPath();
    ctx.arc(node.x, node.y, wheel.radius - 6, 0, Math.PI * 2);
    ctx.fill();
    // Spokes rotate with the roll.
    ctx.strokeStyle = PALETTE.hub;
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i += 1) {
      const angle = wheel.spin + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(node.x, node.y);
      ctx.lineTo(node.x + Math.cos(angle) * (wheel.radius - 7), node.y + Math.sin(angle) * (wheel.radius - 7));
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.hub;
    ctx.beginPath();
    ctx.arc(node.x, node.y, 5, 0, Math.PI * 2);
    ctx.fill();
    void time;
  }

  function drawRocket(rocket, time) {
    const node = rocket.node;
    const angle = rocket.angle;
    const flicker = rocket.firing ? Math.sin(time / 28) * 4 : 0;
    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.rotate(angle);
    if (rocket.firing) {
      ctx.fillStyle = PALETTE.flame;
      ctx.beginPath();
      ctx.moveTo(-8, -7);
      ctx.lineTo(-30 - flicker, 0);
      ctx.lineTo(-8, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.flameCore;
      ctx.beginPath();
      ctx.moveTo(-8, -4);
      ctx.lineTo(-22 - flicker, 0);
      ctx.lineTo(-8, 4);
      ctx.closePath();
      ctx.fill();
    }
    // Body: a cone pointing along the thrust direction.
    ctx.fillStyle = PALETTE.rocketBody;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.rocketFin;
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.lineTo(-14, -13);
    ctx.lineTo(-12, -6);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-8, 8);
    ctx.lineTo(-14, 13);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
    // Fuel gauge tucked under the body, so it reads as part of the rocket
    // instead of a bar floating above the vehicle.
    const frac = rocket.fuel / rocket.maxFuel;
    ctx.fillStyle = 'rgba(20, 30, 40, 0.55)';
    ctx.fillRect(-8, 11, 24, 4);
    ctx.fillStyle = frac > 0.3 ? PALETTE.gold : PALETTE.danger;
    ctx.fillRect(-8, 11, 24 * frac, 4);
    ctx.restore();
  }

  function drawBall(node) {
    const grad = ctx.createRadialGradient(node.x - 6, node.y - 7, 2, node.x, node.y, node.r + 2);
    grad.addColorStop(0, '#ff8a80');
    grad.addColorStop(1, PALETTE.ballDark);
    ctx.fillStyle = node.tag === 'crown' ? PALETTE.gold : grad;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.r - 1, 0, Math.PI * 2);
    ctx.stroke();
    if (node.tag === 'crown') {
      ctx.fillStyle = '#fff6cf';
      starPath(ctx, node.x, node.y, 9);
      ctx.fill();
    }
  }

  function drawParticles(world) {
    for (const p of world.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha * (p.kind === 'smoke' || p.kind === 'dust' ? 0.7 : 1);
      ctx.fillStyle = p.color;
      if (p.kind === 'chip') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.kind === 'dust' || p.kind === 'smoke' ? 1 + (1 - alpha) : 1), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawGhost(builder) {
    const ghost = builder.state.ghost;
    if (!ghost) return;
    ctx.save();
    ctx.globalAlpha = 0.65;
    if (ghost.kind === 'beam') {
      ctx.strokeStyle = ghost.valid ? '#ffffff' : PALETTE.danger;
      ctx.lineWidth = ghost.mat === 'steel' ? 8 : 10;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(ghost.x1, ghost.y1);
      ctx.lineTo(ghost.x2, ghost.y2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (!ghost.valid) {
        text('Too long / too far', (ghost.x1 + ghost.x2) / 2, (ghost.y1 + ghost.y2) / 2 - 16, 15, PALETTE.danger, 'center', 'bold');
      }
    } else if (ghost.kind === 'wheel') {
      ctx.strokeStyle = ghost.valid ? '#ffffff' : PALETTE.danger;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ghost.x1, ghost.y1, 22, 0, Math.PI * 2);
      ctx.stroke();
    } else if (ghost.kind === 'ball') {
      ctx.strokeStyle = ghost.valid ? '#ffffff' : PALETTE.danger;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ghost.x1, ghost.y1, 18, 0, Math.PI * 2);
      ctx.stroke();
    } else if (ghost.kind === 'rocket') {
      ctx.save();
      ctx.translate(ghost.x1, ghost.y1);
      ctx.rotate(ghost.angle);
      ctx.strokeStyle = ghost.valid ? '#ffffff' : PALETTE.danger;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    } else if (ghost.kind === 'anchor') {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ghost.x1, ghost.y1, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHud(world) {
    const state = world.state;
    const mission = state.mission;
    // Top bar: score left, mission centre, budget right.
    ctx.fillStyle = 'rgba(20, 30, 40, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, 52);
    text(`SCORE ${state.score}`, 18, 34, 24, PALETTE.text, 'left', 'bold');
    text(mission.name, FIELD.width / 2, 26, 22, PALETTE.text, 'center', 'bold');
    text(mission.objective, FIELD.width / 2, 46, 14, PALETTE.muted, 'center');
    const budget = mission.budget === 0 ? 'FREE PLAY' : `PARTS ${state.partsUsed}/${mission.budget}`;
    text(budget, FIELD.width - 18, 26, 20, state.partsUsed > mission.budget ? PALETTE.danger : PALETTE.gold, 'right', 'bold');
    text(state.mode === MODE_PLAY ? '▶ PLAYING — hold mouse to fire rockets' : '✎ BUILD — drag parts, Space to play', FIELD.width - 18, 46, 14, PALETTE.muted, 'right');
    if (state.mode === MODE_PLAY && state.mission.id === 'wreck') {
      const frac = Math.round(world.wreckDisplaced() * 100);
      text(`TOWER DOWN ${frac}% / 70%`, 18, 84, 20, PALETTE.gold, 'left', 'bold');
    }
    if (state.mode === MODE_PLAY && state.mission.id === 'tower' && state.winHold > 0) {
      text(`HOLDING THE STAR ${state.winHold.toFixed(1)}s / 2.5s`, 18, 84, 20, PALETTE.gold, 'left', 'bold');
    }
    if (state.won) {
      ctx.fillStyle = 'rgba(20, 30, 40, 0.72)';
      const w = 520;
      const h = 150;
      ctx.fillRect((FIELD.width - w) / 2, 200, w, h);
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.strokeRect((FIELD.width - w) / 2, 200, w, h);
      text('MISSION COMPLETE!', FIELD.width / 2, 258, 36, PALETTE.gold, 'center', 'bold');
      text(state.message, FIELD.width / 2, 296, 20, PALETTE.text, 'center');
      text('Press R to rebuild, or try another mission', FIELD.width / 2, 326, 16, PALETTE.muted, 'center');
    }
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(20, 30, 40, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.panel;
    const w = 640;
    const h = 380;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    text('TUMBLEWORKS', FIELD.width / 2, y + 78, 56, PALETTE.gold, 'center', 'bold');
    text('a physics sandbox — build it, break it, rebuild it', FIELD.width / 2, y + 116, 20, PALETTE.text, 'center');
    const lines = [
      'Pick a mission, then build with the toolbar below.',
      'Wood and steel beams, ropes, wheels, rockets, wrecking balls.',
      'Press Space to run the physics. Hold the mouse to fire rockets.',
      'Bridges collapse. Towers topple. That is the fun.',
    ];
    lines.forEach((line, i) => text(line, FIELD.width / 2, y + 168 + i * 30, 18, PALETTE.muted, 'center'));
    text('Click or press Space to start', FIELD.width / 2, y + h - 36, 22, PALETTE.gold, 'center', 'bold');
    void world;
  }

  /** Paint one frame. `screen` is 'title' or 'game'. */
  function draw(world, builder, screen, time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const trauma = world.state.trauma;
    const shake = trauma * trauma * 14;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x + sx * view.scale, view.y + sy * view.scale);
    drawBackground(time);
    drawTerrain(world);
    if (world.state.mission.id === 'bridge') drawFlag(world);
    if (world.state.mission.id === 'tower') drawStar(world);
    const engine = world.engine;
    for (const link of engine.links) drawLink(link);
    for (const node of engine.nodes) drawNode(node);
    for (const wheel of engine.wheels) drawWheel(wheel, time);
    for (const rocket of engine.rockets) drawRocket(rocket, time);
    for (const node of engine.nodes) {
      if (node.kind === 'ball') drawBall(node);
    }
    drawParticles(world);
    if (screen === SCREEN_GAME && world.state.mode !== MODE_PLAY) drawGhost(builder);
    drawHud(world);
    if (screen === SCREEN_TITLE) drawTitle(world);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, resize, toWorld, view };
}

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/beaconhunt-eng/makefun-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/beaconhunt-eng/makefun-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

# Tumbleworks — a physics sandbox

Build it, break it, rebuild it. Tumbleworks is an original 2D physics sandbox
game that runs offline in a desktop browser from static files — no network
requests, no libraries, no build step. Its physics engine is hand-written
(verlet point masses, distance links, motor wheels, rockets) in
`game/src/physics.js`.

## How to play

Serve `game/` with any static server (`node serve.ts`, then open
http://localhost:8080) and play with keyboard and mouse:

- **Build** with the toolbar: wood and steel beams, rope, motor wheels,
  rockets, wrecking balls, anchors. Drag beams between joints — they snap to
  nearby joints and to a grid, so structures join up precisely.
- **Play**: press Space (or the Play button). Gravity, collisions, snapping
  beams, rolling wheels and rocket thrust all run live. Hold the mouse to
  fire every rocket.
- **Missions**: Gap Bridge (bridge the gap so the cart reaches the flag),
  Star Tower (build tall enough to touch the star and hold it), Wrecking
  Crew (flatten the old tower), and Free Play with no budget and no goal.
- **Reset** with R, switch to build mode with B, mute with M.

## Layout

- `game/index.html` — page, HUD and toolbar chrome
- `game/src/config.js` — tuning numbers and palette
- `game/src/random.js` — seeded random generator
- `game/src/physics.js` — the verlet physics engine
- `game/src/parts.js` — the build catalogue (parts, costs, tools)
- `game/src/world.js` — missions, terrain, goals, score, particles
- `game/src/builder.js` — build-mode mouse interaction
- `game/src/input.js` — keyboard and mouse state
- `game/src/audio.js` — synthesized WebAudio sounds (no audio files)
- `game/src/render.js` — canvas drawing, textured materials, HUD
- `game/src/shots.js` — deterministic staged screenshot scenes
- `game/src/main.js` — boot and the game loop
- `main.ts` — the entry program (copies `game/` + `screenshots/`, writes the dossier)
- `serve.ts` — local static server for development

## Screenshots

The four screenshots in `screenshots/` are real renders of the game itself,
staged deterministically with `?shot=…&seed=7` (see `shots.json`): the rocket
cart crossing a player-built bridge, the old tower mid-collapse, the star
tower, and build mode with a ghost beam in hand.

## License

MIT — see `LICENSE`.

# Technical Drift Racer — Night Touge

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/ehzugzvn/racing-driftline/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/ehzugzvn/racing-driftline/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

Top-down circuit racing on a lantern-lit mountain pass. A velocity/grip physics
model means the handbrake genuinely breaks rear traction: flick in, counter-steer,
and hold long slides to build a drift chain up to **x5**. Clip the amber apex
line and near-miss rivals for bonuses across **3 laps against 5 AI drivers**
who follow the racing line and drift the hairpins themselves.

## How to play

- **↑ / W** accelerate · **↓ / S** brake/reverse · **← → / A D** steer
- **SPACE / SHIFT** handbrake — start and hold the drift, counter-steer to chain corners
- **P** pause · **R** restart · **ENTER** start

Drift score = angle × speed × chain multiplier. The chain survives 2.6 s between
slides, so linking corners banks far more than single drifts. Dirt runoff kills
grip and speed — the fast line is the amber ribbon.

## Structure

Static, offline, no dependencies. `game/index.html` loads ES modules from
`game/src/`: `track.js` (spline circuit, scenery), `car-physics.js` (grip model),
`drift.js` (scoring, smoke, skid marks), `rivals.js` (AI), `hud.js`, `audio.js`
(WebAudio engine/skid), `game.js` (race orchestration). Demo modes: `#demo`,
`#hairpin`, `#chain`, `#end`.

## Run

Serve `game/` with any static server, or build the make.fun entry with
`MAKEFUN_OUTPUT_DIR=out node main.ts`.

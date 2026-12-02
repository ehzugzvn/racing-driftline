// game.js — race orchestration: states, camera, laps, checkpoints, collisions, demo modes.
// One job: glue track + physics + drift + rivals + HUD into a complete 3-lap race.

import { SAMPLES, ROAD_HALF, drawTrack, nearestSample, pointAt } from './track.js';
import { makeCar, stepCar, drawCar } from './car-physics.js';
import { makeDriftState, updateDrift, drawDriftFx, drawPopups, addPopup } from './drift.js';
import { makeRivals, stepRival, aiInput } from './rivals.js';
import { drawHud, drawTitle, drawCountdown, drawPaused, drawResults } from './hud.js';
import { startAudio, updateAudio, chime, beepGo } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 800, N = SAMPLES.length, LAPS = 3;
const keys = {};
let state = 'title'; // title | countdown | race | paused | finish
let player, rivals, drift, raceTime, lapStart, bestLap, countdownT, message, messageT;
let nearMisses, demoMode = null, camX = 0, camY = 0, shake = 0;

function place(car, sampleIdx, lateral, progress) {
  const p = pointAt(sampleIdx, lateral);
  car.x = p.x; car.y = p.y; car.angle = p.angle;
  car.vx = Math.cos(p.angle) * 10; car.vy = Math.sin(p.angle) * 10;
  car.sample = ((sampleIdx % N) + N) % N; car.progress = progress;
  car.lap = Math.max(1, Math.floor(progress / N) + 1); car.finished = false;
}
function reset(demo = null) {
  demoMode = demo;
  player = makeCar(0, 0, 0, '#ffd23e', 'YOU');
  player.skill = .985; player.lane = 0; player.wobble = 0;
  place(player, -8, 30, -8);
  rivals = makeRivals();
  drift = makeDriftState();
  raceTime = 0; lapStart = 0; bestLap = Infinity; nearMisses = 0;
  message = ''; messageT = 0; shake = 0;
  if (demo === 'demo' || demo === 'hairpin' || demo === 'chain') setupDemo(demo);
  if (demo === 'end') {
    setupDemo('demo');
    state = 'finish'; raceTime = 214.6; bestLap = 68.4;
    drift.score = 48210; drift.bestChain = 12480; nearMisses = 7;
    player.progress = N * 3 + 40; rivals.forEach((r, i) => r.progress = N * 3 - 30 - i * 60);
    return;
  }
  state = demo ? 'race' : 'title';
  camX = player.x; camY = player.y;
}
function setupDemo(kind) {
  // Start mid-race on lap 2, approaching a hairpin, rivals in frame, chain already hot.
  let hairpin = 0, worst = 0;
  SAMPLES.forEach((p, i) => { if (Math.abs(p.curve) > worst) { worst = Math.abs(p.curve); hairpin = i; } });
  const start = hairpin - (kind === 'hairpin' ? 26 : 52);
  place(player, start, SAMPLES[((start % N) + N) % N].line, N + start);
  player.vx = Math.cos(player.angle) * 430; player.vy = Math.sin(player.angle) * 430;
  rivals.forEach((r, i) => {
    const idx = start + [26, 14, -16, -30, 40][i];
    place(r, idx, [-34, 36, -30, 34, -8][i], N + idx);
    r.vx = Math.cos(r.angle) * 400; r.vy = Math.sin(r.angle) * 400;
  });
  drift.score = kind === 'chain' ? 31540 : 18920;
  drift.chain = 7.2; drift.multiplier = 4; drift.chainPoints = 6840; drift.chainTimer = 2.6;
  drift.bestChain = 9120; raceTime = 96.4; bestLap = 71.2; lapStart = 25.2; nearMisses = 4;
  // Pre-lay skid marks + smoke so the first frame already reads as a drift.
  for (let k = 0; k < 26; k++) {
    const p = pointAt(start - k, SAMPLES[((start - k) % N + N) % N].line + k * .7);
    drift.skids.push({ x1: p.x - 14, y1: p.y, x2: p.x + 14, y2: p.y + 6 });
    if (k % 2 === 0) drift.smoke.push({ x: p.x + (k % 5 - 2) * 9, y: p.y + (k % 3 - 1) * 10, vx: 0, vy: 0, r: 16 + k, life: 1.4 });
  }
  addPopup(drift, player.x, player.y - 70, 'CHAIN x4  +6,840', '#ff7a3c', true);
}

function playerInput() {
  if (demoMode) { const ai = aiInput(player, 1 / 60, 1.02); ai.handbrake = ai.handbrake || Math.abs(SAMPLES[player.sample].curve) > .2; return ai; }
  return {
    throttle: (keys.ArrowUp || keys.KeyW) ? 1 : (keys.ArrowDown || keys.KeyS) ? -1 : 0,
    steer: ((keys.ArrowRight || keys.KeyD) ? 1 : 0) - ((keys.ArrowLeft || keys.KeyA) ? 1 : 0),
    handbrake: !!(keys.Space || keys.ShiftLeft || keys.ShiftRight),
  };
}

function updateProgress(car) {
  const near = nearestSample(car.x, car.y, car.sample);
  let delta = near.index - car.sample;
  if (delta > N / 2) delta -= N; if (delta < -N / 2) delta += N;
  const prevLap = Math.floor(car.progress / N);
  car.progress += delta; car.sample = near.index; car.lateral = near.lateral;
  car.lap = Math.max(1, Math.floor(car.progress / N) + 1);
  car.checkpoint = Math.floor((((car.progress % N) + N) % N) / (N / 4)) + 1;
  return { near, crossedLap: Math.floor(car.progress / N) > prevLap && car.progress > 0 };
}

function collide(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  if (d > 0 && d < 46) {
    const push = (46 - d) / 2, ux = dx / d, uy = dy / d;
    a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
    a.vx -= ux * 26; a.vy -= uy * 26; b.vx += ux * 26; b.vy += uy * 26;
    if (a === player) shake = Math.min(8, shake + 3);
  }
}

function position() {
  const all = [player, ...rivals].slice().sort((a, b) =>
    (b.finished - a.finished) || (a.finished && b.finished ? a.finishTime - b.finishTime : b.progress - a.progress));
  return all.indexOf(player) + 1;
}

function step(dt) {
  if (state === 'countdown') {
    countdownT -= dt;
    if (countdownT <= 0) { state = 'race'; message = 'GO!'; messageT = 1.1; beepGo(); }
    return;
  }
  if (state !== 'race') return;
  raceTime += dt; messageT -= dt; if (messageT <= 0) message = '';
  const input = playerInput();
  const pNear0 = nearestSample(player.x, player.y, player.sample);
  const surface = Math.abs(pNear0.lateral) > ROAD_HALF + 8 ? .45 : 1;
  stepCar(player, input, dt, surface);
  const res = updateProgress(player);
  if (res.crossedLap) {
    const lapTime = raceTime - lapStart; lapStart = raceTime;
    if (player.progress < N * LAPS) {
      bestLap = Math.min(bestLap, lapTime);
      message = player.lap >= LAPS ? 'FINAL LAP!' : 'LAP ' + player.lap + '  •  ' + lapTime.toFixed(1) + 's';
      messageT = 2.2; chime(880, .2);
    }
  }
  const onLine = Math.abs(player.lateral - res.near.point.line) < 26 && Math.abs(res.near.point.curve) > .1;
  updateDrift(drift, player, dt, onLine);
  for (const r of rivals) {
    const rn = nearestSample(r.x, r.y, r.sample);
    stepRival(r, dt, Math.abs(rn.lateral) > ROAD_HALF + 8 ? .5 : 1);
    updateProgress(r);
    if (!r.finished && r.progress >= N * LAPS) { r.finished = true; r.finishTime = raceTime; }
    // Near-miss bonus: fast, close, no contact.
    r.nearMissCool -= dt;
    const d = Math.hypot(r.x - player.x, r.y - player.y);
    if (d > 48 && d < 92 && player.speed > 330 && r.nearMissCool <= 0) {
      r.nearMissCool = 4; nearMisses++;
      const pts = 250 * drift.multiplier; drift.score += pts;
      addPopup(drift, player.x, player.y - 58, 'NEAR MISS +' + pts, '#7dd8ff');
      chime(1240, .12, .08);
    }
    collide(player, r);
  }
  for (let i = 0; i < rivals.length; i++) for (let j = i + 1; j < rivals.length; j++) collide(rivals[i], rivals[j]);
  if (!player.finished && player.progress >= N * LAPS) {
    player.finished = true; player.finishTime = raceTime;
    bestLap = Math.min(bestLap, raceTime - lapStart);
    drift.bestChain = Math.max(drift.bestChain, Math.round(drift.chainPoints));
    state = 'finish'; chime(990, .35, .16);
  }
  updateAudio(player.speed, player.drifting, true);
}

function render() {
  const zoom = state === 'title' ? .62 : Math.max(.7, 1.04 - player.speed / 1500);
  const lookX = player.x + player.vx * .34, lookY = player.y + player.vy * .34;
  camX += (lookX - camX) * .08; camY += (lookY - camY) * .08;
  shake *= .88;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0d1826'; ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2 + (Math.random() - .5) * shake, H / 2 + (Math.random() - .5) * shake);
  ctx.scale(zoom, zoom); ctx.translate(-camX, -camY);
  drawTrack(ctx, { x: camX, y: camY }, W / zoom * .75, H / zoom * .75);
  drawDriftFx(ctx, drift);
  // Checkpoint gate ahead of the player.
  const gateIdx = (Math.floor(player.progress / (N / 4)) + 1) * Math.floor(N / 4);
  const gp = SAMPLES[((gateIdx % N) + N) % N];
  ctx.strokeStyle = 'rgba(139,226,139,0.85)'; ctx.lineWidth = 7; ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.moveTo(gp.x - gp.nx * ROAD_HALF, gp.y - gp.ny * ROAD_HALF);
  ctx.lineTo(gp.x + gp.nx * ROAD_HALF, gp.y + gp.ny * ROAD_HALF); ctx.stroke(); ctx.setLineDash([]);
  for (const r of rivals) drawCar(ctx, r, false);
  drawCar(ctx, player, true);
  drawPopups(ctx, drift);
  // Night vignette.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * .42, W / 2, H / 2, H * .95);
  vg.addColorStop(0, 'rgba(4,8,18,0)'); vg.addColorStop(1, 'rgba(4,8,18,0.5)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

  if (state === 'title') { drawTitle(ctx, W, H); return; }
  drawHud(ctx, W, H, {
    position: position(), lap: player.lap, raceTime, bestLap,
    speedKmh: player.speed * .36, driftScore: drift.score, multiplier: drift.multiplier,
    chainFrac: drift.chainTimer / 2.6, drifting: player.drifting,
    driftDeg: Math.abs(player.driftAngle) * 57.3, message,
    checkpointLabel: 'CHECKPOINT ' + player.checkpoint + ' / 4',
    samples: SAMPLES, cars: [{ ...player, isPlayer: true }, ...rivals],
  });
  if (state === 'countdown') drawCountdown(ctx, W, H, Math.ceil(countdownT));
  if (state === 'paused') drawPaused(ctx, W, H);
  if (state === 'finish') drawResults(ctx, W, H, {
    position: position(), raceTime, bestLap, driftScore: drift.score,
    bestChain: drift.bestChain, nearMisses,
  });
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(.033, (now - last) / 1000); last = now;
  if (state !== 'paused') { step(dt); if (state === 'title' || state === 'finish') updateAudio(0, false, false); }
  render();
  requestAnimationFrame(frame);
}

addEventListener('keydown', e => {
  keys[e.code] = true; startAudio();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if ((e.code === 'Enter' || e.code === 'Space') && state === 'title') { reset(); state = 'countdown'; countdownT = 3.2; }
  else if (e.code === 'Enter' && state === 'finish') { reset(); state = 'countdown'; countdownT = 3.2; }
  else if (e.code === 'KeyP' && (state === 'race' || state === 'paused')) state = state === 'race' ? 'paused' : 'race';
  else if (e.code === 'KeyR' && state !== 'title') { reset(); state = 'countdown'; countdownT = 3.2; }
});
addEventListener('keyup', e => { keys[e.code] = false; });
canvas.addEventListener('pointerdown', () => {
  startAudio();
  if (state === 'title' || state === 'finish') { reset(); state = 'countdown'; countdownT = 3.2; }
});

const hash = location.hash.replace('#', '');
reset(['demo', 'hairpin', 'chain', 'end'].includes(hash) ? hash : null);
window.__game = { get state() { return state; }, get player() { return player; }, get drift() { return drift; },
  reset, start: () => { reset(); state = 'countdown'; countdownT = .1; } };
document.getElementById('status').textContent = 'Technical Drift Racer loaded. Press Enter to race.';
requestAnimationFrame(frame);

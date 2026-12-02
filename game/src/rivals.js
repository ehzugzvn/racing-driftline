// rivals.js — AI drivers following the racing line. One job: believable opposition.
// Each rival targets a point ahead on the line, brakes for curvature, drifts hairpins.

import { SAMPLES, pointAt } from './track.js';
import { makeCar, stepCar } from './car-physics.js';

export const RIVAL_DEFS = [
  { name: 'KENJI', color: '#d8402e', skill: .97, lane: -14 },
  { name: 'MIRA', color: '#2e7fd8', skill: .95, lane: 16 },
  { name: 'SORA', color: '#e8e2d4', skill: .93, lane: -26 },
  { name: 'REN', color: '#3fae5a', skill: .91, lane: 26 },
  { name: 'YUKI', color: '#8a5fd6', skill: .89, lane: 0 },
];

export function makeRivals() {
  return RIVAL_DEFS.map((def, i) => {
    const slot = pointAt(-14 - i * 9, (i % 2 ? 30 : -30));
    const car = makeCar(slot.x, slot.y, slot.angle, def.color, def.name);
    car.sample = (( -14 - i * 9) % SAMPLES.length + SAMPLES.length) % SAMPLES.length;
    car.progress = -14 - i * 9;
    car.skill = def.skill; car.lane = def.lane; car.wobble = i * 1.7;
    return car;
  });
}

// Steering toward a lookahead point on the racing line; returns physics input.
export function aiInput(car, dt, aggression = 1) {
  const look = Math.round(16 + car.speed / 22);
  const idx = car.sample + look;
  const p = SAMPLES[((idx % SAMPLES.length) + SAMPLES.length) % SAMPLES.length];
  const lane = (car.lane || 0) + Math.sin(car.progress * .01 + (car.wobble || 0)) * 8;
  const tx = p.x + p.nx * (p.line * .82 + lane * .4);
  const ty = p.y + p.ny * (p.line * .82 + lane * .4);
  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  // Brake for the tightest curve in the next stretch.
  let worst = 0;
  for (let k = 4; k < 44; k += 4) {
    const q = SAMPLES[((car.sample + k) % SAMPLES.length + SAMPLES.length) % SAMPLES.length];
    worst = Math.max(worst, Math.abs(q.curve));
  }
  const targetSpeed = (640 - Math.min(430, worst * 1150)) * (car.skill || .95) * aggression;
  const throttle = car.speed < targetSpeed ? 1 : (car.speed > targetSpeed + 70 ? -0.85 : 0.25);
  const handbrake = worst > .34 && car.speed > 300 && Math.abs(diff) > .28;
  return { throttle, steer: Math.max(-1, Math.min(1, diff * 2.4)), handbrake };
}

export function stepRival(car, dt, surface) {
  return stepCar(car, aiInput(car, dt), dt, surface);
}

// car-physics.js — velocity/grip drift model. One job: move a car convincingly.
// Forward velocity is kept, lateral velocity is killed by grip; the handbrake
// drops rear grip so the car rotates and slides — counter-steer to hold the drift.

export function makeCar(x, y, angle, color, name) {
  return {
    x, y, angle, vx: 0, vy: 0, steerVis: 0, color, name,
    sample: 0, lateral: 0, progress: 0, lap: 1, checkpoint: 0,
    drifting: false, driftAngle: 0, speed: 0, finished: false, finishTime: 0,
    skidL: null, skidR: null, nearMissCool: 0,
  };
}

// input: {throttle -1..1, steer -1..1, handbrake bool}; surface: grip multiplier (offroad < 1)
export function stepCar(car, input, dt, surface = 1) {
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const rx = -fy, ry = fx;
  let fwd = car.vx * fx + car.vy * fy;
  let lat = car.vx * rx + car.vy * ry;

  const maxSpeed = 620, accel = 430, brake = 640;
  if (input.throttle > 0) fwd += accel * input.throttle * dt * (1 - Math.max(0, fwd) / (maxSpeed * 1.15));
  else if (input.throttle < 0) fwd += (fwd > 12 ? -brake : -190) * -input.throttle * dt;
  if (input.handbrake) fwd -= fwd * 1.15 * dt;               // handbrake drag
  fwd -= fwd * 0.32 * dt;                                     // rolling drag
  if (surface < 1) fwd -= fwd * 1.5 * dt;                     // dirt slows you hard

  // Steering authority grows with speed, then softens; handbrake makes rotation eager.
  const speedFac = Math.min(1, Math.abs(fwd) / 130) * (1 - Math.min(.45, Math.abs(fwd) / 1600));
  const turnRate = 2.55 * speedFac * (input.handbrake ? 1.55 : 1) * Math.sign(fwd || 1);
  car.angle += input.steer * turnRate * dt;
  car.steerVis += (input.steer - car.steerVis) * Math.min(1, dt * 10);

  // Grip: lateral velocity decays fast normally, slowly while handbraking (the slide).
  const grip = (input.handbrake ? 1.35 : 7.5) * surface;
  lat *= Math.exp(-grip * dt);
  // Drifting bleeds speed through the tires.
  if (Math.abs(lat) > 60) fwd -= Math.sign(fwd) * Math.abs(lat) * 0.16 * dt;

  const nfx = Math.cos(car.angle), nfy = Math.sin(car.angle);
  car.vx = nfx * fwd + -nfy * lat;
  car.vy = nfy * fwd + nfx * lat;
  car.x += car.vx * dt; car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.driftAngle = car.speed > 40 ? Math.atan2(lat, Math.abs(fwd) + 1) : 0;
  car.drifting = Math.abs(car.driftAngle) > 0.21 && car.speed > 150;
  return car;
}

export function drawCar(ctx, car, isPlayer) {
  // Headlight cone first (under body, over road).
  ctx.save(); ctx.translate(car.x, car.y); ctx.rotate(car.angle);
  const beam = ctx.createLinearGradient(24, 0, 300, 0);
  beam.addColorStop(0, 'rgba(255,226,160,0.34)'); beam.addColorStop(1, 'rgba(255,226,160,0)');
  ctx.fillStyle = beam; ctx.beginPath();
  ctx.moveTo(22, -13); ctx.lineTo(300, -86); ctx.lineTo(300, 86); ctx.lineTo(22, 13);
  ctx.closePath(); ctx.fill();
  // Shadow + body (rounded coupe silhouette, nose to +x).
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(4, 6, 30, 16, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.moveTo(30, 0); ctx.quadraticCurveTo(28, -13, 12, -15); ctx.lineTo(-18, -15);
  ctx.quadraticCurveTo(-30, -13, -30, 0); ctx.quadraticCurveTo(-30, 13, -18, 15);
  ctx.lineTo(12, 15); ctx.quadraticCurveTo(28, 13, 30, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  // Cabin glass, roof stripe, spoiler, wheels.
  ctx.fillStyle = '#101722';
  ctx.beginPath(); ctx.moveTo(10, -11); ctx.lineTo(-12, -11); ctx.lineTo(-16, 11); ctx.lineTo(6, 11);
  ctx.quadraticCurveTo(14, 0, 10, -11); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(-14, -3, 30, 6);
  ctx.fillStyle = '#14161c'; ctx.fillRect(-31, -16, 7, 32);
  ctx.fillStyle = '#0b0c10';
  for (const [wx, wy, front] of [[17, -15, 1], [17, 15, 1], [-19, -15, 0], [-19, 15, 0]]) {
    ctx.save(); ctx.translate(wx, wy); if (front) ctx.rotate(car.steerVis * .5);
    ctx.fillRect(-7, -4, 14, 8); ctx.restore();
  }
  ctx.fillStyle = '#ffe9b0'; ctx.fillRect(27, -12, 4, 6); ctx.fillRect(27, 6, 4, 6);
  ctx.fillStyle = '#ff3b30'; ctx.fillRect(-30, -12, 3, 6); ctx.fillRect(-30, 6, 3, 6);
  ctx.restore();
  if (isPlayer) { // player marker chevron
    ctx.fillStyle = '#ffd23e'; ctx.strokeStyle = '#14161c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(car.x, car.y - 34); ctx.lineTo(car.x - 11, car.y - 50); ctx.lineTo(car.x + 11, car.y - 50);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,12,18,0.75)'; ctx.fillText(car.name, car.x + 1, car.y - 27);
    ctx.fillStyle = '#f2eee2'; ctx.fillText(car.name, car.x, car.y - 28);
  }
}

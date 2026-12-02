// drift.js — drift scoring: angle x speed, chain multiplier x1-x5, bonuses, particles.
// One job: reward committed slides and make them visible (smoke, skid marks, popups).

export function makeDriftState() {
  return {
    score: 0, chain: 0, multiplier: 1, chainTimer: 0, bestChain: 0,
    chainPoints: 0, popups: [], smoke: [], skids: [], lineBonusCool: 0,
  };
}

export function addPopup(d, x, y, text, color = '#ffd23e', big = false) {
  d.popups.push({ x, y, text, color, big, life: 1.6 });
  if (d.popups.length > 8) d.popups.shift();
}

// Called each frame for the player. Returns points gained this frame.
export function updateDrift(d, car, dt, onLine) {
  let gained = 0;
  if (car.drifting) {
    const angleDeg = Math.abs(car.driftAngle) * 57.3;
    const rate = angleDeg * (car.speed / 9) * d.multiplier;
    gained = rate * dt;
    d.score += gained; d.chainPoints += gained;
    d.chainTimer = 2.6; // keep the chain alive between corners
    d.chain += dt;
    d.multiplier = Math.min(5, 1 + Math.floor(d.chain / 2.2));
    if (onLine && d.lineBonusCool <= 0) {
      d.score += 150 * d.multiplier; d.chainPoints += 150 * d.multiplier;
      addPopup(d, car.x, car.y - 56, 'APEX LINE +' + 150 * d.multiplier, '#ffb042');
      d.lineBonusCool = 1.4;
    }
    spawnSmoke(d, car);
    laySkid(d, car);
  } else {
    car.skidL = car.skidR = null;
    if (d.chainTimer > 0) {
      d.chainTimer -= dt;
      if (d.chainTimer <= 0 && d.chainPoints > 40) {
        d.bestChain = Math.max(d.bestChain, Math.round(d.chainPoints));
        addPopup(d, car.x, car.y - 64, 'CHAIN BANKED +' + Math.round(d.chainPoints), '#8be28b', true);
        d.chain = 0; d.chainPoints = 0; d.multiplier = 1;
      }
    }
  }
  d.lineBonusCool -= dt;
  for (const p of d.popups) { p.life -= dt; p.y -= 34 * dt; }
  d.popups = d.popups.filter(p => p.life > 0);
  for (const s of d.smoke) { s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.r += 26 * dt; }
  d.smoke = d.smoke.filter(s => s.life > 0);
  if (d.skids.length > 900) d.skids.splice(0, d.skids.length - 900);
  return gained;
}

function rearWheels(car) {
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  return [
    { x: car.x - fx * 19 - fy * -14, y: car.y - fy * 19 + fx * -14 },
    { x: car.x - fx * 19 - fy * 14, y: car.y - fy * 19 + fx * 14 },
  ];
}
function spawnSmoke(d, car) {
  for (const w of rearWheels(car)) {
    d.smoke.push({ x: w.x, y: w.y, vx: -car.vx * .12 + (Math.random() - .5) * 30,
      vy: -car.vy * .12 + (Math.random() - .5) * 30, r: 9 + Math.random() * 8, life: .8 + Math.random() * .5 });
  }
  if (d.smoke.length > 260) d.smoke.splice(0, d.smoke.length - 260);
}
function laySkid(d, car) {
  const [l, r] = rearWheels(car);
  if (car.skidL) d.skids.push({ x1: car.skidL.x, y1: car.skidL.y, x2: l.x, y2: l.y });
  if (car.skidR) d.skids.push({ x1: car.skidR.x, y1: car.skidR.y, x2: r.x, y2: r.y });
  car.skidL = l; car.skidR = r;
}

export function drawDriftFx(ctx, d) {
  ctx.strokeStyle = 'rgba(12,12,16,0.72)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath();
  for (const s of d.skids) { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); }
  ctx.stroke();
  for (const s of d.smoke) {
    ctx.fillStyle = `rgba(225,228,235,${Math.min(.4, s.life * .45)})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
  }
}
export function drawPopups(ctx, d) {
  ctx.textAlign = 'center';
  for (const p of d.popups) {
    ctx.font = `900 ${p.big ? 34 : 24}px system-ui, sans-serif`;
    ctx.globalAlpha = Math.min(1, p.life);
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(8,10,16,0.9)';
    ctx.strokeText(p.text, p.x, p.y); ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

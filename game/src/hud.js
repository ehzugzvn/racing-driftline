// hud.js — big readable race HUD and screens. One job: tell the driver everything at a glance.

export const fmtTime = s => {
  if (!isFinite(s) || s <= 0) return '--:--.-';
  const m = Math.floor(s / 60), sec = s - m * 60;
  return m + ':' + sec.toFixed(1).padStart(4, '0');
};
const panel = (ctx, x, y, w, h) => {
  ctx.fillStyle = 'rgba(8,12,20,0.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,62,0.5)'; ctx.lineWidth = 2; ctx.stroke();
};
const text = (ctx, str, x, y, size, color = '#f2eee2', align = 'left', weight = 900) => {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`; ctx.textAlign = align;
  ctx.lineWidth = Math.max(3, size / 9); ctx.strokeStyle = 'rgba(5,7,12,0.9)';
  ctx.strokeText(str, x, y); ctx.fillStyle = color; ctx.fillText(str, x, y);
};

export function drawHud(ctx, W, H, s) {
  // Top-left: position + lap (the two numbers that matter most, huge).
  panel(ctx, 22, 20, 330, 118);
  text(ctx, 'P' + s.position + ' / 6', 42, 92, 66, '#ffd23e');
  text(ctx, 'LAP ' + Math.min(s.lap, 3) + ' / 3', 232, 62, 34);
  text(ctx, s.checkpointLabel, 232, 104, 21, '#9fd8a8', 'left', 700);
  // Top-right: timer + best lap.
  panel(ctx, W - 352, 20, 330, 118);
  text(ctx, fmtTime(s.raceTime), W - 42, 78, 50, '#f2eee2', 'right');
  text(ctx, 'BEST LAP  ' + fmtTime(s.bestLap), W - 42, 116, 23, '#ffb042', 'right', 700);
  // Bottom-right: speedometer.
  panel(ctx, W - 300, H - 158, 278, 136);
  text(ctx, String(Math.round(s.speedKmh)), W - 120, H - 52, 84, '#ffffff', 'right');
  text(ctx, 'km/h', W - 44, H - 52, 26, '#ffb042', 'right', 700);
  // Bottom-left: drift score + chain multiplier with draining chain bar.
  panel(ctx, 22, H - 178, 380, 156);
  text(ctx, 'DRIFT SCORE', 42, H - 138, 22, '#9fb4c8', 'left', 700);
  text(ctx, Math.round(s.driftScore).toLocaleString('en-US'), 42, H - 82, 56, '#ffd23e');
  const multColor = s.multiplier >= 4 ? '#ff7a3c' : s.multiplier >= 2 ? '#ffd23e' : '#9fb4c8';
  text(ctx, 'CHAIN  x' + s.multiplier, 42, H - 38, 34, multColor);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(238, H - 58, 142, 14);
  ctx.fillStyle = multColor; ctx.fillRect(238, H - 58, 142 * Math.max(0, Math.min(1, s.chainFrac)), 14);
  if (s.drifting) text(ctx, 'DRIFTING ' + Math.round(s.driftDeg) + '°', W / 2, 84, 40, '#ff7a3c', 'center');
  if (s.message) text(ctx, s.message, W / 2, 140, 44, '#ffffff', 'center');
  drawMinimap(ctx, W, s);
}

function drawMinimap(ctx, W, s) {
  const x0 = W / 2 - 120, y0 = 18, w = 240, h = 132;
  panel(ctx, x0 - 10, y0 - 6, w + 20, h + 16);
  const px = p => x0 + (p.x + 1750) / 3500 * w, py = p => y0 + (p.y + 1600) / 3200 * h;
  ctx.strokeStyle = 'rgba(240,230,200,0.8)'; ctx.lineWidth = 4; ctx.beginPath();
  s.samples.forEach((p, i) => i % 4 ? ctx.lineTo(px(p), py(p)) : (i ? ctx.lineTo(px(p), py(p)) : ctx.moveTo(px(p), py(p))));
  ctx.closePath(); ctx.stroke();
  for (const c of s.cars) {
    ctx.fillStyle = c.isPlayer ? '#ffd23e' : c.color;
    ctx.beginPath(); ctx.arc(px(c), py(c), c.isPlayer ? 7 : 5, 0, 6.283); ctx.fill();
    ctx.strokeStyle = '#0a0c12'; ctx.lineWidth = 2; ctx.stroke();
  }
}

export function drawTitle(ctx, W, H) {
  ctx.fillStyle = 'rgba(6,9,16,0.55)'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'TECHNICAL', W / 2, 196, 92, '#f2eee2', 'center');
  text(ctx, 'DRIFT RACER', W / 2, 292, 118, '#ffd23e', 'center');
  text(ctx, 'NIGHT TOUGE  •  3 LAPS  •  5 RIVALS  •  CHAIN YOUR DRIFTS', W / 2, 344, 27, '#ffb042', 'center', 700);
  panel(ctx, W / 2 - 430, 386, 860, 238);
  const lines = [
    ['↑ / W', 'accelerate'], ['↓ / S', 'brake / reverse'], ['← → / A D', 'steer + counter-steer'],
    ['SPACE / SHIFT', 'handbrake — break rear grip, start the slide'],
    ['P', 'pause        R  restart'],
  ];
  lines.forEach(([k, v], i) => {
    text(ctx, k, W / 2 - 390, 438 + i * 40, 26, '#ffd23e', 'left');
    text(ctx, v, W / 2 - 110, 438 + i * 40, 26, '#f2eee2', 'left', 600);
  });
  text(ctx, 'Hold long drifts to build CHAIN x5. Clip apexes, near-miss rivals, win the mountain.', W / 2, 668, 25, '#9fd8a8', 'center', 700);
  text(ctx, 'PRESS ENTER TO RACE', W / 2, 728, 42, '#ffffff', 'center');
}

export function drawCountdown(ctx, W, H, n) {
  text(ctx, n > 0 ? String(n) : 'GO!', W / 2, H / 2 + 60, 170, n > 0 ? '#ffd23e' : '#8be28b', 'center');
}
export function drawPaused(ctx, W, H) {
  ctx.fillStyle = 'rgba(6,9,16,0.6)'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', W / 2, H / 2, 84, '#ffffff', 'center');
  text(ctx, 'P resume  •  R restart', W / 2, H / 2 + 64, 30, '#ffb042', 'center', 700);
}

export function drawResults(ctx, W, H, r) {
  ctx.fillStyle = 'rgba(6,9,16,0.72)'; ctx.fillRect(0, 0, W, H);
  text(ctx, r.position === 1 ? '🏆 YOU WIN THE TOUGE!' : 'FINISH  P' + r.position + ' / 6', W / 2, 168, 76, '#ffd23e', 'center');
  panel(ctx, W / 2 - 400, 216, 800, 400);
  const rows = [
    ['Race time', fmtTime(r.raceTime)], ['Best lap', fmtTime(r.bestLap)],
    ['Drift score', Math.round(r.driftScore).toLocaleString('en-US')],
    ['Best chain', Math.round(r.bestChain).toLocaleString('en-US') + ' pts'],
    ['Near misses', String(r.nearMisses)],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, W / 2 - 350, 292 + i * 66, 34, '#9fb4c8', 'left', 700);
    text(ctx, v, W / 2 + 350, 292 + i * 66, 40, '#ffffff', 'right');
  });
  text(ctx, 'ENTER / R — RACE AGAIN', W / 2, 692, 40, '#8be28b', 'center');
}

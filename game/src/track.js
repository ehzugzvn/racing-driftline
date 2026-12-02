// track.js — night mountain touge circuit: closed spline, samples, scenery, drawing.
// One job: everything about the road itself. No cars, no scoring here.

export const ROAD_HALF = 86; // half road width in world px

// Hand-shaped control loop: fast sweeper, double hairpin, esses, long climb home.
const CONTROL = [
  [0, -1500], [700, -1450], [1250, -1150], [1400, -650], [1050, -350],
  [1250, 50], [1650, 350], [1500, 850], [950, 950], [700, 600],
  [250, 750], [150, 1200], [-350, 1350], [-800, 1050], [-650, 550],
  [-1100, 250], [-1500, 450], [-1650, -50], [-1250, -450], [-1400, -1000],
  [-900, -1350], [-400, -1150],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1].map(i => 0.5 * ((2 * p1[i]) + (-p0[i] + p2[i]) * t +
    (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
    (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3));
}

// Sampled centerline with tangent, normal, curvature and a smoothed racing-line offset.
export const SAMPLES = (() => {
  const pts = [];
  const n = CONTROL.length, per = 26;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) pts.push(catmull(p0, p1, p2, p3, j / per));
  }
  const m = pts.length, out = [];
  let length = 0;
  for (let i = 0; i < m; i++) {
    const [x, y] = pts[i], [nx, ny] = pts[(i + 1) % m], [px, py] = pts[(i - 1 + m) % m];
    let tx = nx - px, ty = ny - py; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    length += Math.hypot(nx - x, ny - y);
    out.push({ x, y, tx, ty, nx: -ty, ny: tx, s: length, curve: 0, line: 0 });
  }
  for (let i = 0; i < m; i++) {
    const a = out[(i - 6 + m) % m], b = out[(i + 6) % m];
    out[i].curve = Math.atan2(a.tx * b.ty - a.ty * b.tx, a.tx * b.tx + a.ty * b.ty);
  }
  // Racing line: hug inside of upcoming bend, smoothed both ways (outside-in-outside feel).
  for (let i = 0; i < m; i++) {
    let sum = 0;
    for (let k = -14; k <= 22; k++) sum += out[(i + k + m) % m].curve;
    out[i].line = Math.max(-52, Math.min(52, -sum * 26));
  }
  for (let pass = 0; pass < 3; pass++) {
    const prev = out.map(p => p.line);
    for (let i = 0; i < m; i++) out[i].line = (prev[(i - 2 + m) % m] + prev[i] * 2 + prev[(i + 2) % m]) / 4;
  }
  return out;
})();
export const TRACK_LENGTH = SAMPLES[SAMPLES.length - 1].s;

// Nearest sample to a point, searching near a hint index first (cars move continuously).
export function nearestSample(x, y, hint = 0) {
  const m = SAMPLES.length; let best = hint, bd = Infinity;
  for (let k = -40; k <= 40; k++) {
    const i = ((hint + k) % m + m) % m, p = SAMPLES[i];
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  if (bd > 420 * 420) { // teleported / lost: full scan
    for (let i = 0; i < m; i++) {
      const p = SAMPLES[i], d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
  }
  const p = SAMPLES[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: best, point: p, lateral, dist: Math.sqrt(bd) };
}
export function pointAt(index, lateral = 0) {
  const m = SAMPLES.length, p = SAMPLES[((index % m) + m) % m];
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, angle: Math.atan2(p.ty, p.tx), point: p };
}

// Deterministic scenery: pines, rocks, lanterns, guard posts — seeded, never random per frame.
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const SCENERY = (() => {
  const rnd = mulberry(20261202), items = [];
  for (let i = 0; i < SAMPLES.length; i += 3) {
    const p = SAMPLES[i];
    for (const side of [-1, 1]) {
      const r = rnd();
      const off = ROAD_HALF + 46 + rnd() * 330;
      const x = p.x + p.nx * side * off + (rnd() - .5) * 60;
      const y = p.y + p.ny * side * off + (rnd() - .5) * 60;
      if (nearestSample(x, y, i).dist < ROAD_HALF + 34) continue;
      items.push({ x, y, kind: r < .62 ? 'pine' : r < .8 ? 'rock' : r < .92 ? 'lantern' : 'shrine', s: .7 + rnd() * .9, rot: rnd() * 6.28 });
    }
    if (i % 18 === 0) for (const side of [-1, 1]) {
      items.push({ x: p.x + p.nx * side * (ROAD_HALF + 16), y: p.y + p.ny * side * (ROAD_HALF + 16), kind: 'post', s: 1, rot: Math.atan2(p.ty, p.tx) });
    }
  }
  return items;
})();

function pathBand(ctx, half, style) {
  ctx.beginPath();
  SAMPLES.forEach((p, i) => { const x = p.x + p.nx * half, y = p.y + p.ny * half; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.closePath();
  for (let i = SAMPLES.length - 1; i >= 0; i--) { const p = SAMPLES[i]; ctx.lineTo(p.x - p.nx * half, p.y - p.ny * half); }
  ctx.closePath(); ctx.fillStyle = style; ctx.fill('evenodd');
}

export function drawTrack(ctx, cam, viewW, viewH) {
  // Mountain night ground with contour rings.
  ctx.fillStyle = '#16241c'; ctx.fillRect(cam.x - viewW, cam.y - viewH, viewW * 2, viewH * 2);
  ctx.strokeStyle = 'rgba(120,170,130,0.10)'; ctx.lineWidth = 26;
  for (let r = 500; r < 3400; r += 420) { ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.stroke(); }
  pathBand(ctx, ROAD_HALF + 42, '#3d3428');            // dirt runoff
  pathBand(ctx, ROAD_HALF + 14, '#7a2e22');            // curb base (red)
  // White curb dashes over the red edge.
  ctx.fillStyle = '#e8e2d4';
  for (let i = 0; i < SAMPLES.length; i += 4) {
    if ((i / 4) % 2) continue; const p = SAMPLES[i], q = SAMPLES[(i + 4) % SAMPLES.length];
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x + p.nx * side * ROAD_HALF, p.y + p.ny * side * ROAD_HALF);
      ctx.lineTo(q.x + q.nx * side * ROAD_HALF, q.y + q.ny * side * ROAD_HALF);
      ctx.lineTo(q.x + q.nx * side * (ROAD_HALF + 14), q.y + q.ny * side * (ROAD_HALF + 14));
      ctx.lineTo(p.x + p.nx * side * (ROAD_HALF + 14), p.y + p.ny * side * (ROAD_HALF + 14));
      ctx.closePath(); ctx.fill();
    }
  }
  pathBand(ctx, ROAD_HALF, '#2b2f38');                 // asphalt
  // Center dashes.
  ctx.strokeStyle = 'rgba(240,230,200,0.55)'; ctx.lineWidth = 5; ctx.setLineDash([34, 40]);
  ctx.beginPath(); SAMPLES.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
  // Racing-line ribbon: faint amber, brighter apex dots.
  ctx.strokeStyle = 'rgba(255,176,66,0.30)'; ctx.lineWidth = 9; ctx.beginPath();
  SAMPLES.forEach((p, i) => { const x = p.x + p.nx * p.line, y = p.y + p.ny * p.line; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.closePath(); ctx.stroke();
  ctx.fillStyle = '#ffb042';
  for (let i = 0; i < SAMPLES.length; i += 26) {
    const p = SAMPLES[i]; if (Math.abs(p.curve) < .16) continue;
    ctx.beginPath(); ctx.arc(p.x + p.nx * p.line, p.y + p.ny * p.line, 9, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(p.x + p.nx * p.line, p.y + p.ny * p.line, 4, 0, 6.283); ctx.fill(); ctx.fillStyle = '#ffb042';
  }
  // Start/finish chequer band at sample 0 + torii-style gantry posts.
  const p0 = SAMPLES[0];
  for (let row = 0; row < 2; row++) for (let col = 0; col < 10; col++) {
    ctx.fillStyle = (row + col) % 2 ? '#14161c' : '#f2eee2';
    const lat = -ROAD_HALF + col * (ROAD_HALF * 2 / 10), along = row * 17;
    ctx.save(); ctx.translate(p0.x + p0.nx * lat + p0.tx * along, p0.y + p0.ny * lat + p0.ty * along);
    ctx.rotate(Math.atan2(p0.ty, p0.tx)); ctx.fillRect(0, 0, 17, ROAD_HALF * 2 / 10); ctx.restore();
  }
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#a33327';
    ctx.beginPath(); ctx.arc(p0.x + p0.nx * side * (ROAD_HALF + 30), p0.y + p0.ny * side * (ROAD_HALF + 30), 15, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(p0.x + p0.nx * side * (ROAD_HALF + 30), p0.y + p0.ny * side * (ROAD_HALF + 30), 7, 0, 6.283); ctx.fill();
  }
  drawScenery(ctx, cam, viewW, viewH);
}

function drawScenery(ctx, cam, viewW, viewH) {
  for (const it of SCENERY) {
    if (Math.abs(it.x - cam.x) > viewW || Math.abs(it.y - cam.y) > viewH) continue;
    ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.rot); ctx.scale(it.s, it.s);
    if (it.kind === 'pine') {
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(8, 10, 30, 20, 0, 0, 6.283); ctx.fill();
      for (const [r, c] of [[30, '#1d3a28'], [22, '#265034'], [14, '#2f6b42']]) {
        ctx.fillStyle = c; ctx.beginPath();
        for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#4a3421'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, 6.283); ctx.fill();
    } else if (it.kind === 'rock') {
      ctx.fillStyle = '#4c5158'; ctx.beginPath();
      ctx.moveTo(-20, 12); ctx.lineTo(-8, -16); ctx.lineTo(14, -12); ctx.lineTo(22, 10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#666d76'; ctx.beginPath(); ctx.moveTo(-8, -16); ctx.lineTo(14, -12); ctx.lineTo(4, 4); ctx.closePath(); ctx.fill();
    } else if (it.kind === 'lantern') {
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 64);
      g.addColorStop(0, 'rgba(255,190,90,0.55)'); g.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 64, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#5a4632'; ctx.fillRect(-3, -3, 6, 6);
      ctx.fillStyle = '#ffcf7d'; ctx.fillRect(-7, -7, 14, 14);
      ctx.strokeStyle = '#33241a'; ctx.lineWidth = 2; ctx.strokeRect(-7, -7, 14, 14);
    } else if (it.kind === 'shrine') {
      ctx.fillStyle = '#8c2f24'; ctx.fillRect(-26, -5, 52, 10); ctx.fillRect(-20, 8, 40, 7);
      ctx.fillRect(-20, -5, 8, 30); ctx.fillRect(12, -5, 8, 30);
    } else { // guard post with reflector
      ctx.fillStyle = '#d8d2c2'; ctx.fillRect(-4, -4, 8, 8);
      ctx.fillStyle = '#e2483a'; ctx.fillRect(-4, -4, 8, 3);
    }
    ctx.restore();
  }
}

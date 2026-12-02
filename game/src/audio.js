// audio.js — WebAudio engine, skid and chimes. One job: sound, started on first input.

let ctx = null, engineOsc = null, engineGain = null, skidGain = null;

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 70;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 720;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination); engineOsc.start();
    // Skid: filtered noise loop, gain follows drift.
    const len = ctx.sampleRate, buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = .8;
    skidGain = ctx.createGain(); skidGain.gain.value = 0;
    noise.connect(bp).connect(skidGain).connect(ctx.destination); noise.start();
  } catch { ctx = null; }
}

export function updateAudio(speed, drifting, racing) {
  if (!ctx) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(62 + speed * .34, t, .06);
  engineGain.gain.setTargetAtTime(racing ? .045 + Math.min(.05, speed / 9000) : 0, t, .1);
  skidGain.gain.setTargetAtTime(drifting ? .11 : 0, t, .05);
}

export function chime(freq = 880, dur = .16, vol = .12) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.type = 'triangle'; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
}
export const beepGo = () => { chime(660, .14); setTimeout(() => chime(990, .3, .16), 160); };

// Little synthesized sounds, so there are no audio files to load.
let ctx;
// Browsers only allow sound after a tap.
addEventListener('pointerdown', () => { try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); } catch { /* no audio here */ } });

function tone(freq, at, length, { type = 'sine', volume = .18, to = freq, wobble = 0 } = {}) {
  const t = ctx.currentTime + at, osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.linearRampToValueAtTime(to, t + length);
  if (wobble) {
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = 6; depth.gain.value = wobble;
    lfo.connect(depth).connect(osc.frequency); lfo.start(t); lfo.stop(t + length);
  }
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + .015);
  gain.gain.exponentialRampToValueAtTime(.0001, t + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t); osc.stop(t + length);
}
const SOUNDS = {
  half: () => tone(1047, 0, .5),
  star: () => { tone(1047, 0, .35); tone(1568, .1, .7); },
  super: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * .09, .6)),
  strike: () => [[311, 0, .32], [294, .32, .32], [277, .64, .32], [262, .96, 1.1]].forEach(([f, at, len], i) => tone(f, at, len, { type: 'sawtooth', volume: .09, to: f * (i === 3 ? .92 : .98), wobble: i === 3 ? 7 : 0 })),
  gavel: () => [0, .26].forEach(at => { tone(190, at, .14, { type: 'square', volume: .2, to: 60 }); tone(900, at, .04, { type: 'square', volume: .1, to: 200 }); }),
  reward: () => [[523, 0], [659, .12], [784, .24], [1047, .38]].forEach(([f, at]) => tone(f, at, .7, { type: 'triangle', volume: .22 })),
};
export const play = name => { if (ctx?.state === 'running') SOUNDS[name]?.(); };

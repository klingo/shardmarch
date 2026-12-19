/** All sound is synthesised; there are no audio files. */

let context: AudioContext | null = null;
let master: GainNode;
let musicGain: GainNode;
let musicTimer = 0;
let nextNote = 0;
let beat = 0;
const lastPlayed: Record<string, number> = {};

export const audioSettings = { sound: true, music: true };

/** Browsers only allow audio after a click, so this is called from one. */
export function startAudio() {
  if (!context) {
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.5;
    master.connect(context.destination);
    musicGain = context.createGain();
    musicGain.gain.value = 0.35;
    musicGain.connect(master);
    nextNote = context.currentTime;
    musicTimer = window.setInterval(scheduleMusic, 100);
  }
  void context.resume();
}

export function stopAudio() {
  window.clearInterval(musicTimer);
  void context?.close();
  context = null;
}

function tone(freq: number, length: number, type: OscillatorType, volume: number, slide = 0, at = 0, out: AudioNode = master) {
  if (!context) return;
  const start = context.currentTime + at;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), start + length);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  osc.connect(gain).connect(out);
  osc.start(start);
  osc.stop(start + length);
}

function noise(length: number, volume: number, cutoff: number, at = 0) {
  if (!context) return;
  const start = context.currentTime + at;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * length), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(master);
  source.start(start);
}

const EFFECTS = {
  melee: () => noise(0.05, 0.12, 2600),
  shot: () => tone(700, 0.07, 'triangle', 0.05, -400),
  death: () => tone(220, 0.14, 'square', 0.05, -160),
  heal: () => tone(660, 0.16, 'sine', 0.05, 330),
  build: () => {
    noise(0.12, 0.25, 900);
    tone(180, 0.15, 'square', 0.12, -60, 0.08);
  },
  destroyed: () => {
    noise(0.6, 0.5, 700);
    tone(110, 0.5, 'sawtooth', 0.12, -70);
  },
  levelup: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.14, 'square', 0.08, 0, i * 0.08)),
  meteor: () => {
    tone(600, 0.8, 'sawtooth', 0.08, -520);
    noise(0.9, 0.7, 500, 0.75);
  },
  healRain: () => [784, 988, 1175].forEach((f, i) => tone(f, 0.4, 'sine', 0.07, 0, i * 0.12)),
  frostNova: () => [1400, 1100, 900].forEach((f, i) => tone(f, 0.25, 'triangle', 0.08, -300, i * 0.07)),
  horn: () => {
    tone(196, 0.5, 'sawtooth', 0.1);
    tone(294, 0.5, 'sawtooth', 0.08, 0, 0.12);
  },
  colossus: () => {
    tone(55, 1.6, 'sawtooth', 0.22, 60);
    noise(1.4, 0.8, 300);
    [147, 175, 220, 294].forEach((f, i) => tone(f, 0.7, 'square', 0.1, 0, 0.3 + i * 0.18));
  },
  slam: () => {
    noise(0.35, 0.6, 400);
    tone(80, 0.3, 'sine', 0.25, -40);
  },
  click: () => tone(440, 0.05, 'square', 0.05),
  deny: () => tone(150, 0.12, 'square', 0.08, -40),
  win: () => [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'square', 0.12, 0, i * 0.16)),
  lose: () => [392, 370, 330, 262].forEach((f, i) => tone(f, 0.45, 'triangle', 0.15, 0, i * 0.3)),
};

export type Effect = keyof typeof EFFECTS;

/** Plays an effect, skipping repeats that would only turn into noise. */
export function play(effect: Effect) {
  if (!context || !audioSettings.sound) return;
  const now = context.currentTime;
  const gap = effect === 'melee' || effect === 'shot' || effect === 'death' || effect === 'heal' ? 0.09 : 0.03;
  if (now - (lastPlayed[effect] ?? -1) < gap) return;
  lastPlayed[effect] = now;
  EFFECTS[effect]();
}

// A marching loop in D minor: chord roots, then an arpeggio over each.
const CHORDS = [
  [146.8, 174.6, 220],
  [116.5, 146.8, 174.6],
  [130.8, 164.8, 196],
  [110, 138.6, 164.8],
];
const STEP = 0.24;

function scheduleMusic() {
  if (!context) return;
  while (nextNote < context.currentTime + 0.3) {
    if (audioSettings.music) {
      const chord = CHORDS[Math.floor(beat / 16) % CHORDS.length];
      const at = Math.max(0, nextNote - context.currentTime);
      if (beat % 4 === 0) tone(chord[0] / 2, 0.4, 'triangle', 0.35, 0, at, musicGain);
      if (beat % 4 === 2) tone(chord[0] / 2, 0.2, 'triangle', 0.2, 0, at, musicGain);
      const arp = [0, 1, 2, 1][beat % 4];
      tone(chord[arp] * 2, 0.18, 'square', 0.07, 0, at, musicGain);
      if (beat % 32 >= 16 && beat % 8 === 0) tone(chord[2] * 4, 0.7, 'square', 0.05, 0, at, musicGain);
    }
    nextNote += STEP;
    beat++;
  }
}

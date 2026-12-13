// Renders the two music-box loops to WAV files in public/audio/music/.
// Both compositions are in the public domain: "Silent Night" (Franz Gruber,
// 1818) and "The Internationale" (Pierre De Geyter, 1888).
// Usage: npm run render:music
import { mkdirSync, writeFileSync } from 'node:fs';

const RATE = 22050;
const OUT = 'public/audio/music';

/** [note, beats]; null is a rest. */
const SILENT_NIGHT = [
  ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
  ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
  ['D5', 2], ['D5', 1], ['B4', 3],
  ['C5', 2], ['C5', 1], ['G4', 3],
  ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', 0.5], ['A4', 1],
  ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
  ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', 0.5], ['A4', 1],
  ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
  ['D5', 2], ['D5', 1], ['F5', 1.5], ['D5', 0.5], ['B4', 1],
  ['C5', 3], ['E5', 3],
  ['C5', 1.5], ['G4', 0.5], ['E4', 1], ['G4', 1.5], ['F4', 0.5], ['D4', 1],
  ['C4', 6],
];

const INTERNATIONALE = [
  ['G4', 1],
  ['C5', 1.5], ['B4', 0.5], ['D5', 1], ['C5', 1],
  ['G4', 1], ['E4', 1], ['A4', 2],
  ['F4', 2], [null, 1], ['A4', 1],
  ['D5', 1.5], ['C5', 0.5], ['B4', 1], ['A4', 1],
  ['G4', 1], ['F4', 1], ['E4', 2],
  [null, 1], ['G4', 1],
  ['C5', 1.5], ['B4', 0.5], ['D5', 1], ['C5', 1],
  ['G4', 1], ['E4', 1], ['A4', 2],
  ['F4', 1.5], ['A4', 0.5], ['D5', 1], ['C5', 1],
  ['B4', 1], ['D5', 1], ['F5', 1], ['E5', 1],
  ['C5', 3], [null, 1],
];

const TUNES = {
  carol: { notes: SILENT_NIGHT, bpm: 100 },
  internationale: { notes: INTERNATIONALE, bpm: 112 },
};

const SEMITONES = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };

function frequency(note) {
  const m = /^([A-G])(#|b)?(\d)$/.exec(note);
  if (!m) throw new Error(`Bad note ${note}`);
  const semis = SEMITONES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * 2 ** (semis / 12);
}

/**
 * One loop of the tune. Each note is a music-box "pling": a sine with two
 * quiet overtones and a quick exponential decay. Note tails that run past
 * the end wrap around to the start, so the file loops without a click.
 */
function render({ notes, bpm }) {
  const beat = 60 / bpm;
  const beats = notes.reduce((sum, [, b]) => sum + b, 0) + 1; // + a breath before repeating
  const length = Math.round(beats * beat * RATE);
  const buf = new Float64Array(length);
  let t = 0;
  for (const [name, b] of notes) {
    if (name) {
      const f = frequency(name);
      const start = Math.round(t * RATE);
      for (const [mult, level, decay] of [[1, 0.5, 1.4], [2, 0.14, 0.7], [3, 0.06, 0.45]]) {
        const tail = Math.round(decay * 4 * RATE);
        for (let i = 0; i < tail; i++) {
          const s = i / RATE;
          const attack = Math.min(1, s / 0.005);
          buf[(start + i) % length] += level * attack * Math.exp(-s / (decay / 3)) * Math.sin(2 * Math.PI * f * mult * s);
        }
      }
    }
    t += b * beat;
  }
  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v));
  const gain = 0.8 / peak;
  const pcm = new Int16Array(length);
  for (let i = 0; i < length; i++) pcm[i] = Math.round(buf[i] * gain * 32767);
  return pcm;
}

/** 16-bit mono PCM WAV. */
function wav(pcm) {
  const data = Buffer.from(pcm.buffer);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(RATE, 24);
  h.writeUInt32LE(RATE * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

mkdirSync(OUT, { recursive: true });
for (const [name, tune] of Object.entries(TUNES)) {
  const pcm = render(tune);
  writeFileSync(`${OUT}/${name}.wav`, wav(pcm));
  console.log(`${OUT}/${name}.wav  ${(pcm.length / RATE).toFixed(1)} s`);
}
